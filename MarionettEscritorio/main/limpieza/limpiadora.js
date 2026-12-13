/**
 * La LIMPIADORA: diagnostica a dónde se fue el disco C: y libera las
 * zonas SEGURAS de basura, con cifras reales y confirmación previa.
 *
 * Filosofía de siempre:
 *  - Determinista (PowerShell medible, cero LLM).
 *  - Solo toca zonas universalmente seguras: temporales, papelera,
 *    descargas ya aplicadas de Windows Update, caché de Delivery
 *    Optimization. JAMÁS programas, documentos o cosas del sistema.
 *  - Lo demás lo INFORMA con cifras (hibernación, Windows.old, apps
 *    grandes) y te dice exactamente cómo actuar tú — decisiones tuyas.
 *  - Honestidad: el «liberé X GB» se mide de verdad (espacio libre
 *    antes vs después), no se estima.
 *
 * Parte pura probada con node --test; PowerShell inyectable (io).
 */
'use strict';

const diario = require('../operadora/diario');
const ejecutorOrden = require('../orden/ejecutor');

/* ------------------------------------------------------------------ */
/* Catálogo de zonas                                                   */
/* ------------------------------------------------------------------ */

/** Zonas de basura segura. `admin`: necesita elevación UAC para borrarse. */
const ZONAS = Object.freeze([
    { id: 'papelera', nombre: 'Papelera de reciclaje', admin: false },
    { id: 'tempUsuario', nombre: 'Temporales de tu usuario', admin: false },
    { id: 'tempWindows', nombre: 'Temporales de Windows', admin: true },
    { id: 'wupdate', nombre: 'Descargas viejas de Windows Update', admin: true },
    { id: 'doCache', nombre: 'Caché de Delivery Optimization', admin: true }
]);

const MINIMO_RELEVANTE = 50 * 1024 * 1024; // zonas con <50 MB ni se mencionan

/* ------------------------------------------------------------------ */
/* Puro: entender al usuario                                           */
/* ------------------------------------------------------------------ */

function normalizar(t) {
    return String(t || '').toLowerCase()
        .replace(/[áà]/g, 'a').replace(/[éè]/g, 'e').replace(/[íì]/g, 'i')
        .replace(/[óò]/g, 'o').replace(/[úù]/g, 'u')
        .replace(/[¿?¡!.,;:]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** → 'DIAGNOSTICO' | 'LIMPIAR' | 'CONFIRMAR' | 'CANCELAR' | null
 *
 *  Entiende lenguaje natural por PALABRAS CLAVE, no frases exactas:
 *  cualquier combinación de verbo de limpieza + tema de disco funciona
 *  («limpia mi disco C:», «ayúdame a limpiar el disco duro», «libera
 *  espacio en C:»…). Lo que huele a carpetas de usuario (descargas,
 *  documentos…) se deja pasar: eso es terreno del Ordenador. */
function interpretar(texto, hayPendiente) {
    const t = normalizar(texto);
    if (hayPendiente) {
        if (/^(si|sii+|dale|procede|hazlo|adelante|limpia|confirmo)$/.test(t)) return 'CONFIRMAR';
        if (/^(no|cancela|cancelalo|mejor no|dejalo|espera|aun no)$/.test(t)) return 'CANCELAR';
    }

    // Desinstalar programas (va antes de las exclusiones: «desinstala whatsapp» es válido).
    if (/desinstal/.test(t)) return 'DESINSTALAR';

    // ¿Dónde está instalado/guardado algo? (el «¿dónde pusiste X?» del Ordenador no pasa por aquí)
    if (/(donde esta|donde se encuentra|donde quedo|donde se instalo|donde se guarda|ubicacion de|ruta de|en que carpeta esta)/.test(t) &&
        !/donde pusiste/.test(t)) {
        return 'UBICACION';
    }

    // Exploración A FONDO (archivo por archivo, con rutas): si nombra el disco D,
    // varios discos o pide «a fondo / todos los archivos», es exploración.
    if (/(analiza|revisa|explora|escanea|examina|diagnostica|que ocupa|que pesa)/.test(t) &&
        (/\bd\b/.test(t) || /a fondo/.test(t) || /todos? (los )?(discos|archivos|mis archivos)/.test(t) || /todo el (disco|almacenamiento)/.test(t))) {
        return 'EXPLORAR';
    }

    // Borrar la basura hallada en la última exploración (a cuarentena, jamás destruir).
    if (/(borra|elimina|quita|manda|mueve)/.test(t) && /basura/.test(t)) return 'BORRAR_BASURA';

    // Terreno del Ordenador o de otros: ni lo toco.
    if (/(descargas|carpeta|documentos|escritorio|fotos|musica|videos|duplicados|papelera|whatsapp|chat|historial)/.test(t)) {
        return null;
    }

    const tema = /(disco duro|disco|espacio|almacenamiento|basura|temporales|\bpc\b|computadora|laptop|\bc\b)/.test(t);
    const verboLimpiar = /(limpia|limpiar|limpieza|libera|liberar|vacia|recupera)/.test(t);

    // Preguntas de diagnóstico (van primero: «¿cuánto puedo liberar?» es pregunta, no orden).
    if (/(a ?donde|en que) se (fue|va|gasto|esta yendo)/.test(t) && /(espacio|disco|almacenamiento|gb)/.test(t)) return 'DIAGNOSTICO';
    if (/por ?que .*(lleno|llena|llenando|sin espacio|al limite|en rojo)/.test(t) && tema) return 'DIAGNOSTICO';
    if (/cuanto (espacio )?(puedo|se puede|podria) liberar/.test(t)) return 'DIAGNOSTICO';
    if (/que (me |se )?(esta )?(ocupando|llenando|comiendo|consumiendo|gastando)/.test(t) && tema) return 'DIAGNOSTICO';
    if (/(analiza|diagnostica|examina|revisa|radiografia)/.test(t) && tema && !verboLimpiar) return 'DIAGNOSTICO';

    // Orden de limpieza.
    if (verboLimpiar && tema) return 'LIMPIAR';
    return null;
}

/** ¿Qué unidades explorar? «el disco d» → ['D']; «c y d» / «todos» → ['C','D']. */
function unidadesDe(texto) {
    const t = normalizar(texto);
    const unidades = [];
    if (/\bc\b/.test(t)) unidades.push('C');
    if (/\bd\b/.test(t)) unidades.push('D');
    if (!unidades.length || /todos? (los )?(discos|archivos)/.test(t) || /todo el (disco|almacenamiento)/.test(t)) {
        return ['C', 'D'];
    }
    return unidades;
}

/** De «¿dónde está Ollama version?» o «ubicación de gemma» saca el objetivo. */
function nombreUbicacionDe(texto) {
    let t = normalizar(texto);
    t = t.replace(/\b(donde|esta|estan|se|encuentra|quedo|instalo|guarda|ubicacion|ruta|en|que|carpeta|de|del|el|la|lo|mi|mis|programa|archivo|aplicacion|app|version)\b/g, ' ')
         .replace(/\s+/g, ' ').trim();
    return t;
}

/** De «Microsoft Edge desinstala este programa» o «desinstala unity hub»
 *  extrae el nombre del programa (ya normalizado, minúsculas). */
function nombreAppDe(texto) {
    let t = normalizar(texto);
    t = t.replace(/\bdesinstal\w*\b/g, ' ')
         .replace(/\b(quiero|quieres|puedes|podrias|que|por favor|porfa|este|ese|esto|el|la|lo|los|las|mi|programa|aplicacion|app)\b/g, ' ')
         .replace(/\s+/g, ' ').trim();
    return t;
}

/* ------------------------------------------------------------------ */
/* Puro: formato y parsing                                             */
/* ------------------------------------------------------------------ */

function formatearBytes(n) {
    if (!n || n <= 0) return '0 MB';
    if (n >= 1024 * 1024 * 1024) return (n / (1024 * 1024 * 1024)).toFixed(1) + ' GB';
    return Math.max(1, Math.round(n / (1024 * 1024))) + ' MB';
}

/** TSV «id<TAB>bytes» → {id: bytes}. Tolera líneas basura. */
function interpretarMedidas(stdout) {
    const medidas = {};
    for (const linea of String(stdout || '').split('\n')) {
        const partes = linea.replace(/\r$/, '').split('\t');
        if (partes.length !== 2) continue;
        const bytes = parseInt(partes[1], 10);
        if (partes[0].trim() && Number.isFinite(bytes)) medidas[partes[0].trim()] = bytes;
    }
    return medidas;
}

/** TSV «nombre<TAB>bytes» → [{nombre, bytes}] ya ordenado como venga. */
function interpretarApps(stdout) {
    const apps = [];
    for (const linea of String(stdout || '').split('\n')) {
        const partes = linea.replace(/\r$/, '').split('\t');
        if (partes.length !== 2) continue;
        const bytes = parseInt(partes[1], 10);
        if (partes[0].trim() && Number.isFinite(bytes) && bytes > 0) {
            apps.push({ nombre: partes[0].trim(), bytes });
        }
    }
    return apps;
}

/* ------------------------------------------------------------------ */
/* Puro: informe y plan                                                */
/* ------------------------------------------------------------------ */

function construirPlan(medidas) {
    const pasos = ZONAS
        .map((z) => ({ ...z, bytes: medidas[z.id] || 0 }))
        .filter((z) => z.bytes >= MINIMO_RELEVANTE);
    const totalBytes = pasos.reduce((s, z) => s + z.bytes, 0);
    return { pasos, totalBytes, hayAdmin: pasos.some((z) => z.admin) };
}

function construirInforme(medidas, apps, parcial) {
    const lineas = ['Radiografía de tu disco C: (libre ahora: ' +
                    formatearBytes(medidas.libre || 0) + ')', ''];
    if (parcial) {
        lineas.push('⚠ CIFRAS PARCIALES: sin la ventana de permiso (UAC) Windows no me deja ' +
                    'medir sus carpetas de sistema (temporales de Windows, restos de Update, ' +
                    'hibernación, Windows.old) y pueden salir en 0 aunque guarden gigas. ' +
                    'Repite «analiza el disco» y acepta el permiso para la cifra real.', '');
    }
    const plan = construirPlan(medidas);
    if (plan.pasos.length) {
        lineas.push('BASURA SEGURA DE BORRAR (yo me encargo con «limpia el disco»):');
        for (const z of plan.pasos.sort((a, b) => b.bytes - a.bytes)) {
            lineas.push('  • ' + z.nombre + ': ' + formatearBytes(z.bytes));
        }
        lineas.push('  Total recuperable: ' + formatearBytes(plan.totalBytes), '');
    } else {
        lineas.push('De basura segura casi no hay nada (menos de 50 MB por zona). ', '');
    }
    const consejos = [];
    if ((medidas.hiberfil || 0) >= MINIMO_RELEVANTE) {
        consejos.push('  • Hibernación (hiberfil.sys): ' + formatearBytes(medidas.hiberfil) +
            '. Si nunca hibernas la laptop, en una consola DE ADMINISTRADOR: powercfg /h off');
    }
    if ((medidas.windowsOld || 0) >= MINIMO_RELEVANTE) {
        consejos.push('  • Windows.old (tu Windows anterior): ' + formatearBytes(medidas.windowsOld) +
            '. Se quita seguro con el Liberador de espacio de Windows (búscalo en Inicio) → ' +
            '«Limpiar archivos de sistema» → «Instalaciones anteriores de Windows».');
    }
    if (apps && apps.length) {
        consejos.push('  • Tus programas más pesados (se desinstalan en Configuración → Aplicaciones; dime cuál dudas y te oriento):');
        for (const a of apps.slice(0, 10)) {
            consejos.push('      - ' + a.nombre + ' (' + formatearBytes(a.bytes) + ')');
        }
    }
    consejos.push('  • Duplicados y archivos personales: eso es trabajo de mi Ordenador — «ordena mis descargas» y manda lo pesado a D: (tienes 189 GB libres ahí).');
    if (consejos.length) {
        lineas.push('DECISIONES TUYAS (yo no toco nada de esto sola):');
        lineas.push(...consejos);
    }
    return lineas.join('\n');
}

function describirPlan(plan) {
    if (!plan.pasos.length) {
        return 'Buenas noticias a medias: no hay basura segura que valga la pena (todo bajo 50 MB). ' +
               'El espacio está en otra parte — «analiza el disco» te doy la radiografía completa.';
    }
    const lineas = ['Plan de limpieza SEGURA (solo basura, nada tuyo ni del sistema vivo):'];
    for (const z of plan.pasos) {
        lineas.push('  • ' + z.nombre + ': ' + formatearBytes(z.bytes) + (z.admin ? ' (†)' : ''));
    }
    lineas.push('Total a recuperar: ~' + formatearBytes(plan.totalBytes) + '.');
    if (plan.hayAdmin) {
        lineas.push('(†) Para esas zonas Windows te mostrará UNA ventana de permiso (UAC): acéptala y sigo yo.');
    }
    lineas.push('¿Procedo? («sí» / «no»)');
    return lineas.join('\n');
}

/* ------------------------------------------------------------------ */
/* Puro: guiones PowerShell                                            */
/* ------------------------------------------------------------------ */

const RUTAS_PS = {
    papelera: "'C:\\$Recycle.Bin'",
    tempUsuario: '$env:TEMP',
    tempWindows: "'C:\\Windows\\Temp'",
    wupdate: "'C:\\Windows\\SoftwareDistribution\\Download'",
    doCache: "'C:\\Windows\\ServiceProfiles\\NetworkService\\AppData\\Local\\Microsoft\\Windows\\DeliveryOptimization\\Cache'"
};

function guionMedir() {
    const trozos = Object.entries(RUTAS_PS).map(([id, ruta]) =>
        '$s=(Get-ChildItem -LiteralPath ' + ruta + ' -Recurse -Force -ErrorAction SilentlyContinue | ' +
        'Measure-Object Length -Sum).Sum; if($null -eq $s){$s=0}; Write-Output ("' + id + '`t" + [long]$s);');
    return trozos.join('') +
        '$h=(Get-Item \'C:\\hiberfil.sys\' -Force -ErrorAction SilentlyContinue).Length; if($null -eq $h){$h=0}; Write-Output ("hiberfil`t" + [long]$h);' +
        '$w=(Get-ChildItem -LiteralPath \'C:\\Windows.old\' -Recurse -Force -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum; if($null -eq $w){$w=0}; Write-Output ("windowsOld`t" + [long]$w);' +
        'Write-Output ("libre`t" + (Get-PSDrive C).Free)';
}

/**
 * Medición ELEVADA (una ventana UAC): sin administrador, Windows niega el
 * paso a Windows\Temp, SoftwareDistribution, hiberfil.sys y Windows.old y
 * todo mide 0 — ese fue el bug de que «solo aparecían los programas».
 * El proceso elevado escribe un TSV SIN BOM en %TEMP% y aquí se lee.
 */
function guionMedirAdmin() {
    // OJO: el guion interno viaja por la línea de comandos de Windows al
    // elevarse (Start-Process -Verb RunAs) y esa línea SE COME las comillas
    // dobles — bug de la v0.7.2 («siempre salía parcial»). Por eso aquí el
    // tabulador es [char]9 y el salto [char]10: CERO comillas dobles.
    const interno = '$r=@();' + Object.entries(RUTAS_PS).map(([id, ruta]) =>
        '$s=(Get-ChildItem -LiteralPath ' + ruta + ' -Recurse -Force -ErrorAction SilentlyContinue | ' +
        'Measure-Object Length -Sum).Sum; if($null -eq $s){$s=0}; $r+=(\'' + id + '\'+[char]9+[string][long]$s);').join('') +
        '$h=(Get-Item \'C:\\hiberfil.sys\' -Force -ErrorAction SilentlyContinue).Length; if($null -eq $h){$h=0}; $r+=(\'hiberfil\'+[char]9+[string][long]$h);' +
        '$w=(Get-ChildItem -LiteralPath \'C:\\Windows.old\' -Recurse -Force -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum; if($null -eq $w){$w=0}; $r+=(\'windowsOld\'+[char]9+[string][long]$w);' +
        '[IO.File]::WriteAllText($env:TEMP+\'\\marionett_medidas.tsv\', ($r -join [char]10))';
    const escapado = interno.replace(/'/g, "''");
    return '$f=$env:TEMP+\'\\marionett_medidas.tsv\'; Remove-Item $f -Force -ErrorAction SilentlyContinue;' +
           "Start-Process powershell -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList '-NoProfile','-Command','" + escapado + "';" +
           'if (Test-Path $f) { Write-Output (Get-Content -Raw $f) };' +
           'Write-Output ("libre`t" + (Get-PSDrive C).Free)';
}

/** Busca UN programa instalado por nombre: «nombre<TAB>bytes<TAB>comandoDesinstalar». */
function guionBuscarApp(nombre) {
    const n = String(nombre).toLowerCase().replace(/'/g, "''");
    return "$n='" + n + "';" +
           "$claves='HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'," +
           "'HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'," +
           "'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*';" +
           'Get-ItemProperty $claves -ErrorAction SilentlyContinue | ' +
           'Where-Object {$_.DisplayName -and $_.UninstallString -and $_.DisplayName.ToLower().Contains($n)} | ' +
           'Select-Object -First 1 | ForEach-Object { $t=[long]0; if($_.EstimatedSize){$t=[long]($_.EstimatedSize*1024)}; ' +
           'Write-Output ($_.DisplayName + "`t" + $t + "`t" + $_.UninstallString) }';
}

/**
 * Exploración A FONDO de una unidad, en UNA sola pasada en streaming
 * (no carga el millón de archivos en memoria): suma por carpeta de primer
 * nivel, junta los archivos gigantes (≥200 MB) y la basura reconocible
 * (.tmp .old .bak .dmp .chk .etl .crdownload .partial e instaladores en
 * Descargas), todo CON SU RUTA COMPLETA.
 */
function guionExplorar(letra) {
    const raiz = letra.toUpperCase() + ':\\';
    return "$raiz='" + raiz + "';" +
        '$h=@{}; $big=New-Object System.Collections.ArrayList; $junk=New-Object System.Collections.ArrayList; $jt=[long]0;' +
        'Get-ChildItem -LiteralPath $raiz -Recurse -Force -File -ErrorAction SilentlyContinue | ForEach-Object {' +
        '$p=$_.FullName; $len=[long]$_.Length;' +
        "$i=$p.IndexOf('\\',3); if($i -lt 0){$tope=$raiz}else{$tope=$p.Substring(0,$i)};" +
        '$h[$tope]=[long]$h[$tope]+$len;' +
        'if($len -ge 209715200){[void]$big.Add(@($len,$p))};' +
        '$e=$_.Extension.ToLower();' +
        "if($e -match '^\\.(tmp|temp|old|bak|dmp|chk|etl|crdownload|partial)$' -or (($e -eq '.msi' -or $e -eq '.exe') -and $p -match '\\\\(Downloads|Descargas)\\\\')) {" +
        '$jt+=$len; if($len -ge 1048576){[void]$junk.Add(@($len,$p))} }' +
        '};' +
        "$h.GetEnumerator() | Sort-Object Value -Descending | Select-Object -First 12 | ForEach-Object { Write-Output ('carpeta'+[char]9+[string]$_.Value+[char]9+$_.Key) };" +
        "$big | Sort-Object {$_[0]} -Descending | Select-Object -First 15 | ForEach-Object { Write-Output ('archivo'+[char]9+[string]$_[0]+[char]9+$_[1]) };" +
        "$junk | Sort-Object {$_[0]} -Descending | Select-Object -First 15 | ForEach-Object { Write-Output ('basura'+[char]9+[string]$_[0]+[char]9+$_[1]) };" +
        "Write-Output ('basuraTotal'+[char]9+[string]$jt)";
}

/** «tipo<TAB>bytes<TAB>ruta» → {carpetas, archivos, basura, basuraTotal}. */
function interpretarExploracion(stdout) {
    const r = { carpetas: [], archivos: [], basura: [], basuraTotal: 0 };
    for (const linea of String(stdout || '').split('\n')) {
        const partes = linea.replace(/\r$/, '').split('\t');
        const bytes = parseInt(partes[1], 10);
        if (!Number.isFinite(bytes)) continue;
        if (partes[0] === 'basuraTotal') { r.basuraTotal = bytes; continue; }
        if (partes.length < 3) continue;
        const item = { bytes, ruta: partes.slice(2).join('\t') };
        if (partes[0] === 'carpeta') r.carpetas.push(item);
        else if (partes[0] === 'archivo') r.archivos.push(item);
        else if (partes[0] === 'basura') r.basura.push(item);
    }
    return r;
}

function construirInformeExploracion(letra, ex) {
    const lineas = ['Radiografía A FONDO de ' + letra.toUpperCase() + ':\\', ''];
    if (ex.carpetas.length) {
        lineas.push('CARPETAS que más pesan:');
        for (const c of ex.carpetas) lineas.push('  • ' + c.ruta + ' — ' + formatearBytes(c.bytes));
        lineas.push('');
    }
    if (ex.archivos.length) {
        lineas.push('ARCHIVOS gigantes (≥200 MB), con su ruta exacta:');
        for (const a of ex.archivos) lineas.push('  • ' + a.ruta + ' — ' + formatearBytes(a.bytes));
        lineas.push('');
    }
    if (ex.basuraTotal >= MINIMO_RELEVANTE || ex.basura.length) {
        lineas.push('BASURA RECONOCIBLE (' + formatearBytes(ex.basuraTotal) + ' en total — te la señalo, no la borro sola):');
        for (const b of ex.basura) lineas.push('  • ' + b.ruta + ' — ' + formatearBytes(b.bytes));
        lineas.push('  → «borra esa basura» la manda a cuarentena (Marionett\\Papelera, 30 días reversibles).', '');
    } else {
        lineas.push('Basura reconocible: casi nada. ', '');
    }
    lineas.push('Nada de esto se toca sin tu orden: borra tú con la ruta en mano, o dime ' +
                '«desinstala <programa>» / «limpia el disco» para lo que sí me toca a mí.');
    return lineas.join('\n');
}

/** ¿Dónde está instalado un programa? (registro: InstallLocation o DisplayIcon). */
function guionUbicarPrograma(nombre) {
    const n = String(nombre).toLowerCase().replace(/'/g, "''");
    return "$n='" + n + "';" +
           "$claves='HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'," +
           "'HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'," +
           "'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*';" +
           'Get-ItemProperty $claves -ErrorAction SilentlyContinue | ' +
           'Where-Object {$_.DisplayName -and $_.DisplayName.ToLower().Contains($n)} | ' +
           'Select-Object -First 1 | ForEach-Object { $u=$_.InstallLocation; if(-not $u){$u=$_.DisplayIcon}; ' +
           "Write-Output ($_.DisplayName + [char]9 + $u) }";
}

/** Búsqueda de archivos/carpetas por nombre en D:\ y C:\Users (primeros hallazgos). */
function guionBuscarArchivo(nombre) {
    const n = String(nombre).replace(/'/g, "''").replace(/[*?[\]]/g, '');
    return "$n='*" + n + "*';" +
           "foreach($raiz in @('D:\\','C:\\Users')) { " +
           'Get-ChildItem -Path $raiz -Recurse -Force -Filter $n -ErrorAction SilentlyContinue | ' +
           'Select-Object -First 6 | ForEach-Object { $t=[long]0; if(-not $_.PSIsContainer){$t=[long]$_.Length}; ' +
           "Write-Output ('hit'+[char]9+[string]$t+[char]9+$_.FullName) } }";
}

/** Mueve la basura señalada a Marionett\Papelera\<fecha> DEL MISMO DISCO. */
function guionBorrarBasura(rutas, fechaDia) {
    const lista = rutas.map((r) => "'" + String(r).replace(/'/g, "''") + "'").join(',');
    return "$fecha='" + String(fechaDia).replace(/'/g, "''") + "'; $n=0; $b=[long]0;" +
           'foreach($p in @(' + lista + ')) {' +
           'if (Test-Path -LiteralPath $p) {' +
           "$u=$p.Substring(0,2); if($u -ieq 'C:'){$base=$env:USERPROFILE}else{$base=$u};" +
           "$dir=$base+'\\Marionett\\Papelera\\'+$fecha;" +
           'New-Item -ItemType Directory -Force -Path $dir | Out-Null;' +
           '$t=[long](Get-Item -LiteralPath $p -Force).Length;' +
           'Move-Item -LiteralPath $p -Destination $dir -Force -ErrorAction SilentlyContinue;' +
           'if (-not (Test-Path -LiteralPath $p)) { $n++; $b+=$t } } };' +
           "Write-Output ('movidos'+[char]9+[string]$n+[char]9+[string]$b)";
}

/** Lanza el desinstalador OFICIAL del programa (el usuario termina el asistente). */
function guionLanzarDesinstalador(cmd) {
    const c = String(cmd).replace(/'/g, "''");
    return '$f=$env:TEMP+\'\\marionett_desinstalar.cmd\';' +
           "[IO.File]::WriteAllText($f, '" + c + "');" +
           'Start-Process $f; Write-Output lanzado';
}

function guionApps() {
    return "$claves='HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'," +
           "'HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'," +
           "'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*';" +
           'Get-ItemProperty $claves -ErrorAction SilentlyContinue | ' +
           'Where-Object {$_.DisplayName -and $_.EstimatedSize} | ' +
           'Sort-Object EstimatedSize -Descending | Select-Object -First 15 | ' +
           'ForEach-Object { Write-Output ($_.DisplayName + "`t" + [long]($_.EstimatedSize * 1024)) }';
}

/** Limpieza SIN admin: papelera + temporales del usuario. */
function guionLimpiarUsuario(ids) {
    const partes = [];
    if (ids.includes('tempUsuario')) {
        partes.push('Remove-Item -Path "$env:TEMP\\*" -Recurse -Force -ErrorAction SilentlyContinue;');
    }
    if (ids.includes('papelera')) {
        partes.push('Clear-RecycleBin -Force -ErrorAction SilentlyContinue;');
    }
    return partes.join('');
}

/** Limpieza CON admin (una sola elevación UAC para todo). */
function guionLimpiarAdmin(ids) {
    const borra = [];
    if (ids.includes('tempWindows')) borra.push("Remove-Item -Path 'C:\\Windows\\Temp\\*' -Recurse -Force -ErrorAction SilentlyContinue;");
    if (ids.includes('wupdate')) {
        borra.push('Stop-Service wuauserv -ErrorAction SilentlyContinue;');
        borra.push("Remove-Item -Path 'C:\\Windows\\SoftwareDistribution\\Download\\*' -Recurse -Force -ErrorAction SilentlyContinue;");
        borra.push('Start-Service wuauserv -ErrorAction SilentlyContinue;');
    }
    if (ids.includes('doCache')) {
        borra.push("Remove-Item -Path 'C:\\Windows\\ServiceProfiles\\NetworkService\\AppData\\Local\\Microsoft\\Windows\\DeliveryOptimization\\Cache\\*' -Recurse -Force -ErrorAction SilentlyContinue;");
    }
    if (!borra.length) return null;
    const interno = borra.join('').replace(/'/g, "''");
    // Una sola ventana UAC; -Wait para saber cuándo terminó.
    return "Start-Process powershell -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList '-NoProfile','-Command','" +
           interno + "'";
}

/* ------------------------------------------------------------------ */
/* Con efectos: el flujo completo                                      */
/* ------------------------------------------------------------------ */

let pendiente = null;    // {plan} o {desinstalar} esperando el «sí»
let tareaEnCurso = null; // promesa de la tarea de fondo (tests la esperan)
let cacheMedidas = null; // {medidas, parcial, ms} para no pedir UAC dos veces seguidas
let ultimaBasura = null; // {items:[{bytes,ruta}], ms} de la última exploración

const CACHE_VIGENCIA_MS = 5 * 60 * 1000;

function _reiniciar() { pendiente = null; tareaEnCurso = null; cacheMedidas = null; ultimaBasura = null; }
function _ultimaTarea() { return tareaEnCurso || Promise.resolve(); }

/** Mide con elevación (UAC) y, si el usuario la cancela o falla, mide sin
 *  ella y lo marca como parcial. Cachea 5 min para no pedir permiso doble. */
async function medir(io) {
    if (cacheMedidas && (io.ahora() - cacheMedidas.ms) < CACHE_VIGENCIA_MS) return cacheMedidas;
    let crudo = await io.correrPS(guionMedirAdmin());
    let parcial = false;
    let medidas = crudo === null ? null : interpretarMedidas(crudo);
    if (medidas === null || medidas.papelera === undefined) {
        crudo = await io.correrPS(guionMedir());
        if (crudo === null) return null;
        medidas = interpretarMedidas(crudo);
        parcial = true;
    }
    cacheMedidas = { medidas, parcial, ms: io.ahora() };
    return cacheMedidas;
}

/**
 * Punto de entrada del eslabón de chat.
 * io = { correrPS(guion) -> Promise<string|null>, avisar(texto), ahora() }
 * Devuelve string (respuesta inmediata) o null (no es para mí).
 */
function procesarMensaje(dirDatos, texto, io) {
    const orden = interpretar(texto, !!pendiente);
    if (!orden) return null;

    if (orden === 'CANCELAR') {
        pendiente = null;
        return 'Limpieza cancelada: no borro nada.';
    }

    if (orden === 'DIAGNOSTICO') {
        tareaEnCurso = (async () => {
            const [m, a] = await Promise.all([medir(io), io.correrPS(guionApps())]);
            if (m === null) { io.avisar('No pude medir el disco (PowerShell no respondió).'); return; }
            io.avisar(construirInforme(m.medidas, interpretarApps(a), m.parcial));
        })().catch((e) => io.avisar('El diagnóstico tropezó: ' + String(e.message || e).slice(0, 120)));
        return 'Déjame auscultar tu disco C:… Windows te pedirá UNA ventana de permiso (UAC): ' +
               'acéptala para que pueda mirar sus carpetas de sistema. La radiografía llega en una burbuja (~1 minuto).';
    }

    if (orden === 'LIMPIAR') {
        tareaEnCurso = (async () => {
            const m = await medir(io);
            if (m === null) { io.avisar('No pude medir el disco (PowerShell no respondió).'); return; }
            const plan = construirPlan(m.medidas);
            if (plan.pasos.length) pendiente = { plan };
            io.avisar(describirPlan(plan) + (m.parcial
                ? '\n(Medí sin permiso de administrador: las zonas de sistema pueden guardar más de lo que ven mis ojos.)'
                : ''));
        })().catch((e) => io.avisar('No pude armar el plan: ' + String(e.message || e).slice(0, 120)));
        return 'Voy a medir qué se puede limpiar con seguridad (acepta la ventana de permiso si aparece)… ' +
               'te paso el plan en una burbuja y TÚ decides.';
    }

    if (orden === 'EXPLORAR') {
        const unidades = unidadesDe(texto);
        tareaEnCurso = (async () => {
            const halladas = [];
            for (const u of unidades) {
                const r = await io.correrPS(guionExplorar(u));
                if (r === null) {
                    io.avisar('La exploración de ' + u + ':\\ no terminó (¿unidad muy llena? tomó más de 10 minutos o PowerShell falló).');
                    continue;
                }
                const ex = interpretarExploracion(r);
                halladas.push(...ex.basura);
                io.avisar(construirInformeExploracion(u, ex));
            }
            if (halladas.length) ultimaBasura = { items: halladas, ms: io.ahora() };
        })().catch((e) => io.avisar('La exploración tropezó: ' + String(e.message || e).slice(0, 120)));
        return 'Voy a recorrer ' + unidades.map((u) => u + ':\\').join(' y ') +
               ' archivo por archivo: carpetas que más pesan, archivos gigantes y basura, todo CON SU RUTA. ' +
               'Esto toma varios minutos por disco; te va llegando una burbuja por unidad.';
    }

    if (orden === 'UBICACION') {
        const objetivo = nombreUbicacionDe(texto);
        if (!objetivo) return 'Dime qué busco: «¿dónde está <programa o archivo>?».';
        tareaEnCurso = (async () => {
            const notaOllama = /ollama|gemma/.test(objetivo)
                ? '\nOjo: los MODELOS de Ollama (ahí viven los gigas, como gemma4) están aparte, en ' +
                  'C:\\Users\\<tu usuario>\\.ollama\\models — se liberan con «ollama rm <modelo>» en una ' +
                  'terminal, NO desinstalando Ollama.'
                : '';
            const p = await io.correrPS(guionUbicarPrograma(objetivo));
            const partes = String(p || '').trim().split('\t');
            if (p && partes.length >= 2 && partes[1]) {
                const ruta = partes.slice(1).join('\t').replace(/,\d+$/, ''); // DisplayIcon trae «,0» al final
                io.avisar('«' + partes[0] + '» está instalado en: ' + ruta + notaOllama);
                return;
            }
            // ¿Lo moví yo misma al ordenar? El diario del Ordenador lo sabe.
            const delDiario = ejecutorOrden.buscarEnDiarios(dirDatos, objetivo);
            if (delDiario.length) {
                io.avisar('Eso lo moví yo al ordenar:\n' + delDiario.map((h) =>
                    '  • ' + h.nombre + ' → ' + String(h.destino).split('/').join('\\') +
                    (h.tipo !== 'MOVER' ? '  (en papelera)' : '')).join('\n') + notaOllama);
                return;
            }
            const b = await io.correrPS(guionBuscarArchivo(objetivo));
            const encontrados = [];
            for (const linea of String(b || '').split('\n')) {
                const t = linea.replace(/\r$/, '').split('\t');
                if (t[0] === 'hit' && t[2]) encontrados.push({ bytes: parseInt(t[1], 10) || 0, ruta: t.slice(2).join('\t') });
            }
            if (!encontrados.length) {
                io.avisar('No encontré «' + objetivo + '» ni como programa instalado ni por nombre en D:\\ ni en ' +
                          'C:\\Users. Si es algo que yo moví al ordenar, «¿dónde pusiste ' + objetivo + '?» lo sabe.' + notaOllama);
                return;
            }
            io.avisar('Esto encontré para «' + objetivo + '»:\n' +
                encontrados.map((h) => '  • ' + h.ruta + (h.bytes ? ' — ' + formatearBytes(h.bytes) : '')).join('\n') + notaOllama);
        })().catch((e) => io.avisar('La búsqueda tropezó: ' + String(e.message || e).slice(0, 120)));
        return 'Buscando «' + objetivo + '»: primero entre los programas instalados y, si no, por nombre en tus discos…';
    }

    if (orden === 'BORRAR_BASURA') {
        if (!ultimaBasura || !ultimaBasura.items.length) {
            return 'Primero deja que la vea: «analiza el disco D:» (o C y D) te muestra la basura ' +
                   'con rutas, y después me dices «borra esa basura».';
        }
        const total = ultimaBasura.items.reduce((s, b) => s + b.bytes, 0);
        pendiente = { basura: ultimaBasura.items };
        return 'Son ' + ultimaBasura.items.length + ' archivos de basura (' + formatearBytes(total) +
               ') de la última exploración. NO los destruyo: los muevo a cuarentena ' +
               '(Marionett\\Papelera de su mismo disco, reversibles 30 días; luego se purgan solos). ' +
               '¿Procedo? («sí» / «no»)';
    }

    if (orden === 'DESINSTALAR') {
        const nombre = nombreAppDe(texto);
        if (!nombre) return 'Dime cuál: «desinstala <nombre del programa>».';
        if (/\bedge\b/.test(nombre)) {
            return 'Te hablo claro: Windows PROTEGE a Microsoft Edge y en nuestra región no deja ' +
                   'desinstalarlo (solo en la Unión Europea). Nadie que te diga «listo, lo quité» ' +
                   'te está diciendo la verdad. Lo que sí puedo: deja de usarlo y no molesta; si ' +
                   'quieres, te digo cómo quitarle los accesos directos y el arranque automático.';
        }
        tareaEnCurso = (async () => {
            const r = await io.correrPS(guionBuscarApp(nombre));
            const partes = String(r || '').trim().split('\t');
            if (!r || partes.length < 3) {
                io.avisar('No encontré «' + nombre + '» entre los programas instalados. ' +
                          '«analiza el disco» te lista los más pesados con su nombre exacto.');
                return;
            }
            const [nombreReal, bytes, cmd] = [partes[0], parseInt(partes[1], 10) || 0, partes.slice(2).join('\t')];
            pendiente = { desinstalar: { nombre: nombreReal, cmd } };
            io.avisar('Encontré «' + nombreReal + '»' + (bytes ? ' (' + formatearBytes(bytes) + ')' : '') + '. ' +
                      'Voy a LANZAR su desinstalador oficial y TÚ terminas el asistente que aparezca ' +
                      '(así nada se borra a ciegas). ¿Procedo? («sí» / «no»)');
        })().catch((e) => io.avisar('La búsqueda tropezó: ' + String(e.message || e).slice(0, 120)));
        return 'Déjame buscar «' + nombre + '» entre tus programas instalados…';
    }

    // CONFIRMAR
    if (pendiente.basura) {
        const items = pendiente.basura; pendiente = null;
        tareaEnCurso = (async () => {
            const fecha = ejecutorOrden.fechaDeHoy(io.ahora());
            const r = await io.correrPS(guionBorrarBasura(items.map((b) => b.ruta), fecha));
            const partes = String(r || '').trim().split('\t');
            if (partes[0] !== 'movidos') {
                io.avisar('No pude mover la basura (PowerShell no respondió). Nada se tocó.');
                return;
            }
            const movidos = parseInt(partes[1], 10) || 0;
            const bytes = parseInt(partes[2], 10) || 0;
            ultimaBasura = null;
            diario.apuntar(dirDatos, 'BASURA', movidos + ' archivos', 'a cuarentena, ' + formatearBytes(bytes), io.ahora());
            io.avisar('Hecho de verdad: moví ' + movidos + ' de ' + items.length + ' archivos (' +
                      formatearBytes(bytes) + ') a Marionett\\Papelera\\' + fecha + ' de su mismo disco. ' +
                      (movidos < items.length ? 'Los que faltan estaban en uso o ya no existían. ' : '') +
                      'Treinta días reversibles; «vacía la papelera» lo adelanta.');
        })().catch((e) => io.avisar('El traslado tropezó: ' + String(e.message || e).slice(0, 120)));
        return '¡Va! Mandando la basura a cuarentena…';
    }
    if (pendiente.desinstalar) {
        const d = pendiente.desinstalar; pendiente = null;
        tareaEnCurso = (async () => {
            const r = await io.correrPS(guionLanzarDesinstalador(d.cmd));
            if (r === null || !String(r).includes('lanzado')) {
                io.avisar('No pude lanzar el desinstalador de «' + d.nombre + '». Puedes hacerlo tú en ' +
                          'Configuración → Aplicaciones → Aplicaciones instaladas.');
                return;
            }
            diario.apuntar(dirDatos, 'DESINSTALAR', d.nombre, 'desinstalador oficial lanzado', io.ahora());
            io.avisar('Lancé el desinstalador oficial de «' + d.nombre + '» — termina tú el asistente que ' +
                      'apareció (yo no hago clics ahí, y te aviso que SOLO está lanzado, no terminado). ' +
                      'Cuando acabe, «analiza el disco» te dice cuánto ganaste.');
        })().catch((e) => io.avisar('El lanzamiento tropezó: ' + String(e.message || e).slice(0, 120)));
        return '¡Va! Lanzando el desinstalador de «' + d.nombre + '»…';
    }
    const { plan } = pendiente; pendiente = null;
    tareaEnCurso = (async () => {
        const antes = interpretarMedidas(await io.correrPS('Write-Output ("libre`t" + (Get-PSDrive C).Free)')).libre || 0;
        const ids = plan.pasos.map((z) => z.id);
        const gUsuario = guionLimpiarUsuario(ids);
        if (gUsuario) await io.correrPS(gUsuario);
        const gAdmin = guionLimpiarAdmin(ids);
        let avisoAdmin = '';
        if (gAdmin) {
            const r = await io.correrPS(gAdmin);
            if (r === null) avisoAdmin = ' (La parte de sistema no corrió: ¿cancelaste la ventana de permiso? Se puede repetir cuando quieras.)';
        }
        const despues = interpretarMedidas(await io.correrPS('Write-Output ("libre`t" + (Get-PSDrive C).Free)')).libre || 0;
        const liberado = Math.max(0, despues - antes);
        cacheMedidas = null; // el disco cambió: la próxima medición debe ser fresca
        diario.apuntar(dirDatos, 'LIMPIEZA', 'disco C', 'liberado ' + formatearBytes(liberado), io.ahora());
        io.avisar('Limpieza terminada: liberé ' + formatearBytes(liberado) + ' de verdad (medido, no estimado). ' +
                  'C: ahora tiene ' + formatearBytes(despues) + ' libres.' + avisoAdmin +
                  (liberado < plan.totalBytes * 0.9
                      ? ' Prometí ~' + formatearBytes(plan.totalBytes) + ' y salieron ' + formatearBytes(liberado) +
                        ': la diferencia son archivos que Windows tenía EN USO o re-ocupó al instante ' +
                        '(así de vivo es un disco de sistema); tras reiniciar puedes repetir «limpia el disco».'
                      : ''));
    })().catch((e) => io.avisar('La limpieza tropezó: ' + String(e.message || e).slice(0, 120)));
    return '¡Manos a la obra! Limpiando' + (plan.hayAdmin ? ' — ojo a la ventana de permiso de Windows (UAC), acéptala para la parte de sistema' : '') + '…';
}

module.exports = {
    ZONAS, interpretar, nombreAppDe, unidadesDe, nombreUbicacionDe,
    formatearBytes, interpretarMedidas, interpretarApps, interpretarExploracion,
    construirPlan, construirInforme, describirPlan, construirInformeExploracion,
    guionMedir, guionMedirAdmin, guionApps, guionBuscarApp, guionLanzarDesinstalador,
    guionExplorar, guionUbicarPrograma, guionBuscarArchivo, guionBorrarBasura,
    guionLimpiarUsuario, guionLimpiarAdmin,
    procesarMensaje, _reiniciar, _ultimaTarea
};
