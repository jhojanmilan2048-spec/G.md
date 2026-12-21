/**
 * E6d — EL GUARDAESPALDAS: vigilancia honesta, Defender como músculo.
 *
 * HONESTIDAD TÉCNICA (del plan, línea por línea): un antivirus REAL
 * (motor residente, firmas vivas, kernel) NO es terreno de Electron.
 * Esto es un COMPLEMENTO de Windows Defender, jamás su reemplazo:
 *
 *  1. DESCARGAS: cada archivo nuevo pasa por reglas deterministas que
 *     cazan los disfraces clásicos — extensión doble («factura.pdf.exe»),
 *     truco RLO (U+202E invierte el nombre), colchón de espacios,
 *     extensiones raras que un usuario normal jamás descarga (.scr,
 *     .pif, .hta…), y hash SHA-256 contra la base local de firmas
 *     (arranca con EICAR, el archivo de PRUEBA universal: descárgalo
 *     y verás al guardaespaldas ladrar en vivo).
 *  2. ARRANQUE: línea base de Run/RunOnce + carpeta Inicio + tareas
 *     programadas NO-Microsoft. «¿Qué hay nuevo en el arranque?» compara
 *     contra la base; nada se marca «normal» sin tu «acepta el arranque».
 *  3. DEFENDER: estado real (Get-MpComputerStatus), escaneo de archivos
 *     puntuales (MpCmdRun) y amenazas recientes. El músculo es de él.
 *
 * Módulo puro: PowerShell, Defender, disco y avisos entran por `io`.
 */
'use strict';

const fs = require('fs');
const path = require('path');

/* ------------------------------------------------------------------ */
/* Reglas sobre NOMBRES de archivo (deterministas, testeadas)          */
/* ------------------------------------------------------------------ */

const EXT_INOCENTES = 'pdf|docx?|xlsx?|pptx?|jpe?g|png|gif|bmp|mp3|wav|mp4|avi|mkv|txt|csv|zip|rar|7z';
const EXT_EJECUTABLES = 'exe|scr|bat|cmd|vbs|vbe|js|jse|wsf|wsh|msi|com|pif|hta|ps1|jar|reg|lnk';
const EXT_RARAS = ['scr', 'pif', 'hta', 'vbs', 'vbe', 'jse', 'wsf', 'wsh', 'com'];
// M4: no son ejecutables, pero tampoco inocentes (imágenes de disco,
// macros de Office, paquetes): se señalan en vez de pasar desapercibidos.
const EXT_DUDOSAS = ['iso', 'docm', 'xlsm', 'xltm', 'xlsb', 'apk', 'img'];
const RE_DUDOSA = /\.([a-z0-9]{1,12})$/i;   // cualquier final: no vive en RE_EJECUTABLE

const RE_DOBLE = new RegExp('\\.(' + EXT_INOCENTES + ')\\s*\\.(' + EXT_EJECUTABLES + ')$', 'i');
const RE_EJECUTABLE = new RegExp('\\.(' + EXT_EJECUTABLES + ')$', 'i');
const RE_COLCHON = /\s{6,}\.[a-z0-9]{2,4}$/i;

/**
 * Analiza UN nombre de archivo descargado.
 * @returns {{nivel:'alerta'|'aviso', motivo:string}|null} null = nada raro.
 */
function analizarNombre(nombre) {
    const crudo = String(nombre || '');
    if (crudo.includes('\u202E')) {
        return { nivel: 'alerta', motivo: 'tiene el truco RLO (U+202E): el nombre se muestra AL REVÉS para esconder la extensión real. Clásico de malware.' };
    }
    // M4: primero se normaliza lo visible: controles bidi/invisibles
    // (U+2066/69…), espacios y puntos finales, y el flujo ADS «x.exe:stream».
    let ads = false;
    let n = crudo.replace(/[\u202A-\u202D\u2066-\u2069\u200B-\u200D\uFEFF]/g, '').trim();
    // Ojo: «C:\ruta» lleva ':' de unidad — solo es ADS si el dos
    // puntos aparece MÁS allá de la letra (pos >1).
    if (n.indexOf(':') > 1) { ads = true; n = n.split(':')[0]; }
    n = n.replace(/[. ]+$/, '');
    if (!n) return null;
    const doble = RE_DOBLE.exec(n);
    if (doble) {
        return { nivel: 'alerta', motivo: 'extensión DOBLE: se disfraza de .' + doble[1].toLowerCase() + ' pero es un .' + doble[2].toLowerCase() + ' ejecutable. Truco de phishing de manual.' };
    }
    if (RE_COLCHON.test(n)) {
        return { nivel: 'alerta', motivo: 'colchón de espacios antes de la extensión: busca que no veas qué es en realidad.' };
    }
    const dud = RE_DUDOSA.exec(n);
    if (dud && EXT_DUDOSAS.includes(dud[1].toLowerCase())) {
        return { nivel: 'aviso', motivo: 'extensión .' + dud[1].toLowerCase() +
            ': imagen de disco, macros de Office o paquete. Puede llevar código; ábrelo solo si sabes de dónde vino.' };
    }
    const ext = RE_EJECUTABLE.exec(n);
    if (ext && EXT_RARAS.includes(ext[1].toLowerCase())) {
        return { nivel: 'alerta', motivo: 'extensión .' + ext[1].toLowerCase() + ': casi nadie descarga eso a propósito; es vehículo típico de malware.' };
    }
    if (ext) {
        return { nivel: 'aviso', motivo: 'es un .' + ext[1].toLowerCase() + ' ejecutable. Si no lo descargaste TÚ a propósito, no lo abras.' };
    }
    if (ads) {
        return { nivel: 'aviso', motivo: 'tiene dos puntos en el nombre (flujo alternate de NTFS): puede esconder contenido tras la extensión visible.' };
    }
    return null;
}

/* ------------------------------------------------------------------ */
/* Base local de firmas (SHA-256)                                      */
/* ------------------------------------------------------------------ */

/** EICAR: el archivo de PRUEBA antivirus universal (inofensivo). */
const SHA256_EICAR = '275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f';

function rutaFirmas(dirDatos) { return path.join(dirDatos, 'guardia', 'firmas.json'); }

function leerFirmas(dirDatos) {
    try {
        const d = JSON.parse(fs.readFileSync(rutaFirmas(dirDatos), 'utf8'));
        return Array.isArray(d.firmas) ? d.firmas : [];
    } catch (_e) {
        return [{ sha256: SHA256_EICAR, nombre: 'EICAR (archivo de prueba antivirus)' }];
    }
}

function guardarFirmas(dirDatos, firmas) {
    const ruta = rutaFirmas(dirDatos);
    fs.mkdirSync(path.dirname(ruta), { recursive: true });
    fs.writeFileSync(ruta, JSON.stringify({ firmas }, null, 1), 'utf8');
}

/** ¿El hash está en la base local? → la firma, o null. */
function buscarFirma(dirDatos, sha256) {
    return leerFirmas(dirDatos).find((f) => f.sha256 === String(sha256 || '').toLowerCase()) || null;
}

/* ------------------------------------------------------------------ */
/* Guiones PowerShell (puros, exportados para los tests)               */
/* ------------------------------------------------------------------ */

/** Estado REAL de Defender: nada de suponer, se le pregunta. */
function guionEstadoDefender() {
    return '$s=Get-MpComputerStatus -ErrorAction SilentlyContinue;' +
        'if(-not $s){"NODEFENDER"}else{' +
        '"AV`t$($s.AntivirusEnabled)";' +
        '"RT`t$($s.RealTimeProtectionEnabled)";' +
        '"FIRMAS`t$($s.AntivirusSignatureLastUpdated)";' +
        '$n=(Get-MpThreatDetection -ErrorAction SilentlyContinue | Measure-Object).Count;' +
        '"AMENAZAS`t$n"}';
}

/** Foto del ARRANQUE: Run/RunOnce + carpeta Inicio + tareas no-Microsoft. */
function guionArranques() {
    return "$rutas=@('HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'," +
        "'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'," +
        "'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\RunOnce'," +
        "'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\RunOnce');" +
        'foreach($r in $rutas){$p=Get-ItemProperty $r -ErrorAction SilentlyContinue;' +
        "if($p){$p.PSObject.Properties | Where-Object {$_.Name -notmatch '^PS'} | " +
        'ForEach-Object {"R`t$r`t$($_.Name)`t$($_.Value)"}}};' +
        '$ini="$env:APPDATA\\Microsoft\\Windows\\Start Menu\\Programs\\Startup";' +
        'Get-ChildItem $ini -ErrorAction SilentlyContinue | ForEach-Object {"S`tInicio`t$($_.Name)`t$($_.FullName)"};' +
        'Get-ScheduledTask -ErrorAction SilentlyContinue | ' +
        "Where-Object {$_.TaskPath -notmatch '\\\\Microsoft\\\\' -and $_.State -ne 'Disabled'} | " +
        'ForEach-Object {"T`t$($_.TaskPath)`t$($_.TaskName)`t"}';
}

/** Parse de la foto: líneas R/S/T → entradas canónicas comparables. */
function interpretarArranques(salidaPS) {
    const entradas = [];
    for (const linea of String(salidaPS || '').split('\n')) {
        const l = linea.replace(/\r$/, '');
        if (/^[RST]\t/.test(l)) {
            const [tipo, origen, nombre, detalle] = l.split('\t');
            entradas.push({
                tipo: tipo === 'R' ? 'registro' : tipo === 'S' ? 'carpeta Inicio' : 'tarea programada',
                clave: tipo + '|' + origen + '|' + nombre,
                nombre, origen, detalle: (detalle || '').trim()
            });
        }
    }
    return entradas;
}

/** Diff contra la línea base: SOLO lo nuevo (lo quitado no asusta). */
function compararArranque(base, actual) {
    const conocidas = new Set((base || []).map((e) => e.clave));
    return (actual || []).filter((e) => !conocidas.has(e.clave));
}

/* ------------------------------------------------------------------ */
/* Línea base persistida                                               */
/* ------------------------------------------------------------------ */

function rutaBase(dirDatos) { return path.join(dirDatos, 'guardia', 'arranque.json'); }

function leerBase(dirDatos) {
    try { return JSON.parse(fs.readFileSync(rutaBase(dirDatos), 'utf8')); } catch (_e) { return null; }
}

function guardarBase(dirDatos, entradas, ts) {
    const ruta = rutaBase(dirDatos);
    fs.mkdirSync(path.dirname(ruta), { recursive: true });
    const tmp = ruta + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify({ ts, entradas }, null, 1), 'utf8');
    fs.renameSync(tmp, ruta);
}

/* ------------------------------------------------------------------ */
/* Análisis de un archivo descargado (nombre + hash)                   */
/* ------------------------------------------------------------------ */

/**
 * La revisión completa de UN archivo nuevo en Descargas.
 * io.hashear(ruta) → sha256 hex o null (archivos enormes: se salta).
 * @returns {{nivel, texto}|null}
 */
async function revisarDescarga(dirDatos, rutaArchivo, io) {
    const nombre = path.basename(rutaArchivo);
    if (/\.(crdownload|part|tmp|partial)$/i.test(nombre)) return null; // a medio bajar
    const hash = io.hashear ? await io.hashear(rutaArchivo) : null;
    if (hash) {
        const firma = buscarFirma(dirDatos, hash);
        if (firma) {
            return {
                nivel: 'alerta',
                texto: '¡ALTO! «' + nombre + '» coincide EXACTO (SHA-256) con una firma de mi base local: ' +
                       firma.nombre + '. No lo abras. Dime «escanea ' + rutaArchivo + '» y Defender lo revisa ya.'
            };
        }
    }
    const porNombre = analizarNombre(nombre);
    if (!porNombre) return null;
    const cabeza = porNombre.nivel === 'alerta' ? 'OJO con tu descarga «' : 'Vi llegar «';
    return {
        nivel: porNombre.nivel,
        texto: cabeza + nombre + '»: ' + porNombre.motivo +
               ' Dime «escanea ' + rutaArchivo + '» y le echo a Defender encima.' +
               (porNombre.nivel === 'alerta' ? ' (Soy complemento de Defender, no antivirus: ante la duda, bórralo.)' : '')
    };
}

/* ------------------------------------------------------------------ */
/* Órdenes de chat                                                     */
/* ------------------------------------------------------------------ */

function normalizar(t) {
    return String(t || '').toLowerCase()
        .replace(/[áà]/g, 'a').replace(/[éè]/g, 'e').replace(/[íì]/g, 'i')
        .replace(/[óò]/g, 'o').replace(/[úù]/g, 'u')
        .replace(/[¿?¡!,;.]/g, ' ').replace(/\s+/g, ' ').trim();
}

function interpretar(texto) {
    const t = normalizar(texto);
    let m;
    if (/^(que sabes vigilar|guardaespaldas)$/.test(t)) return { tipo: 'ayuda' };
    if (/^estado del guardaespaldas$/.test(t)) return { tipo: 'estado' };
    if (/^(activa|enciende) (el )?guardaespaldas$/.test(t)) return { tipo: 'activar' };
    if (/^(desactiva|apaga) (el )?guardaespaldas$/.test(t)) return { tipo: 'desactivar' };
    if ((m = /^escanea (.+)$/.exec(t))) {
        // Reparto de territorio: «escanea el disco / D / a fondo» es de la
        // LIMPIADORA (exploración de espacio). Lo mío son ARCHIVOS.
        const blanco = m[1].trim();
        if (/(^| )(disco|discos|pc|computadora|laptop|equipo|almacenamiento)( |$)/.test(blanco) ||
            /^[cd]$/.test(blanco) || /a fondo/.test(blanco) ||
            /todos? (los )?(discos|archivos)/.test(blanco)) return null;
        return { tipo: 'escanear', archivo: blanco };
    }
    if (/^analiza (mis )?descargas$/.test(t)) return { tipo: 'barrido' };
    if (/^que hay (de )?nuevo en el arranque$/.test(t)) return { tipo: 'arranque' };
    if (/^acepta el arranque( nuevo)?$/.test(t)) return { tipo: 'aceptar' };
    return null;
}

const AYUDA =
    'Soy tu guardaespaldas digital — COMPLEMENTO de Windows Defender, no su reemplazo (un antivirus real vive en el kernel; yo vigilo lo que él no mira):\n' +
    '  · Vigilo tus DESCARGAS en vivo: extensiones dobles (factura.pdf.exe), nombres con truco RLO, .scr/.hta/.vbs raros, y hash SHA-256 contra mi base local (EICAR incluido para que me pruebes).\n' +
    '  · «analiza mis descargas» — barrido de lo reciente con esas reglas.\n' +
    '  · «escanea <archivo>» — le echo Windows Defender de verdad (MpCmdRun) y te digo su veredicto.\n' +
    '  · «¿qué hay nuevo en el arranque?» — comparo Run/RunOnce, carpeta Inicio y tareas programadas contra la línea base; «acepta el arranque» la actualiza.\n' +
    '  · «estado del guardaespaldas» — Defender al desnudo: antivirus, protección en vivo, fecha de firmas, amenazas recientes.\n' +
    '  · «activa/desactiva el guardaespaldas» — la vigilancia de descargas.';

let tareaEnCurso = null;
function _ultimaTarea() { return tareaEnCurso || Promise.resolve(); }
function _reiniciar() { tareaEnCurso = null; }

/**
 * La puerta. null = no es para el guardaespaldas.
 * io = { correrPS(guion,timeout), escanearDefender(ruta)→{codigo,salida}|null,
 *        buscarArchivo, existe, listarDescargas()→[rutas recientes],
 *        hashear(ruta)→sha256|null, avisar, ahora() }
 */
function procesarMensaje(dirDatos, config, texto, io) {
    const orden = interpretar(texto);
    if (orden === null) return null;
    if (orden.tipo === 'ayuda') return AYUDA;

    if (orden.tipo === 'activar' || orden.tipo === 'desactivar') {
        const encender = orden.tipo === 'activar';
        if (!!config.guardiaActiva === encender) {
            return { texto: encender ? 'Ya estoy vigilando tus descargas.' : 'Ya estaba apagada la vigilancia.', };
        }
        return {
            texto: encender
                ? 'Guardaespaldas ACTIVO: cada descarga nueva pasa por mis reglas y mi base de firmas. Defender sigue siendo el músculo.'
                : 'Vigilancia de descargas APAGADA (Defender sigue en lo suyo, yo solo dejo de mirar la carpeta). «Activa el guardaespaldas» me despierta.',
            nuevaGuardia: encender
        };
    }

    if (orden.tipo === 'estado') {
        tareaEnCurso = (async () => {
            const salida = await io.correrPS(guionEstadoDefender(), 30000);
            if (salida === null) return io.avisar('PowerShell no me respondió para preguntar por Defender.');
            if (salida.includes('NODEFENDER')) return io.avisar('Este Windows no me deja ver Defender (¿otro antivirus instalado?). Mi vigilancia de descargas sigue: ' + (config.guardiaActiva ? 'ACTIVA' : 'apagada') + '.');
            const campo = (k) => { const m = new RegExp('^' + k + '\\t(.*)$', 'm').exec(salida); return m ? m[1].trim() : '?'; };
            const base = leerBase(dirDatos);
            io.avisar('Parte del guardaespaldas:\n' +
                '  Defender antivirus: ' + (campo('AV') === 'True' ? 'ACTIVO' : 'APAGADO') +
                ' · Protección en vivo: ' + (campo('RT') === 'True' ? 'ACTIVA' : 'APAGADA') + '\n' +
                '  Firmas de Defender al: ' + campo('FIRMAS') + ' · Amenazas detectadas por él: ' + campo('AMENAZAS') + '\n' +
                '  Mi vigilancia de descargas: ' + (config.guardiaActiva ? 'ACTIVA' : 'apagada') +
                ' · Firmas locales: ' + leerFirmas(dirDatos).length +
                ' · Línea base del arranque: ' + (base ? base.entradas.length + ' entradas (del ' + new Date(base.ts).toLocaleDateString('es-PE') + ')' : 'AÚN NO TOMADA — dime «¿qué hay nuevo en el arranque?» y la estreno') + '\n' +
                '  Yo vigilo nombres y hashes; el músculo de verdad es Defender.');
        })().catch((e) => io.avisar('El parte tropezó: ' + String((e && e.message) || e).slice(0, 140)));
        return { texto: 'Levantando el parte (le pregunto a Defender de verdad, no de memoria)…' };
    }

    if (orden.tipo === 'escanear') {
        tareaEnCurso = (async () => {
            let ruta = orden.archivo;
            if (!/[:\\/]/.test(ruta)) {
                const res = await io.buscarArchivo(ruta);
                if (!res || !res.rutas.length) return io.avisar('No encontré «' + ruta + '» para escanear. Dame la ruta completa.');
                if (res.rutas.length > 1) return io.avisar('Hay varios «' + ruta + '»:\n' + res.rutas.map((r) => '  ' + r).join('\n') + '\nRepíteme con la ruta completa.');
                ruta = res.rutas[0];
            } else if (!io.existe(ruta)) {
                return io.avisar('No existe «' + ruta + '» (¿ya lo borraste? Mejor así, si era sospechoso).');
            }
            const r = await io.escanearDefender(ruta);
            if (!r) return io.avisar('No pude invocar a Defender (MpCmdRun no respondió). Escanéalo tú: clic derecho → Analizar con Microsoft Defender.');
            if (r.codigo === 0) return io.avisar('Defender revisó ' + ruta + ' y lo declaró LIMPIO. (Ningún antivirus es infalible: si igual te huele mal, no lo abras.)');
            if (r.codigo === 2) return io.avisar('Defender ENCONTRÓ AMENAZA en ' + ruta + ' y ya está actuando (cuarentena). No lo toques. Revisa Seguridad de Windows → Historial de protección.');
            return io.avisar('Defender devolvió código ' + r.codigo + ' (ni limpio ni amenaza): ' + String(r.salida || '').slice(-180));
        })().catch((e) => io.avisar('El escaneo tropezó: ' + String((e && e.message) || e).slice(0, 140)));
        return { texto: 'Le echo Defender de verdad a «' + orden.archivo + '» (MpCmdRun); te traigo su veredicto.' };
    }

    if (orden.tipo === 'barrido') {
        tareaEnCurso = (async () => {
            const rutas = await io.listarDescargas();
            if (!rutas || !rutas.length) return io.avisar('No veo archivos recientes en tus Descargas.');
            const hallazgos = [];
            for (const r of rutas) {
                const v = await revisarDescarga(dirDatos, r, io);
                if (v) hallazgos.push('  ' + path.basename(r) + ' → ' + v.texto.split(' Dime «escanea')[0]);
            }
            io.avisar(hallazgos.length
                ? 'Barrido de ' + rutas.length + ' descargas recientes — ' + hallazgos.length + ' con algo que decir:\n' + hallazgos.join('\n') + '\n«escanea <ruta>» para el veredicto de Defender.'
                : 'Barrido de ' + rutas.length + ' descargas recientes: ninguna pinta rara según mis reglas. (Defender es el juez final, yo soy el portero.)');
        })().catch((e) => io.avisar('El barrido tropezó: ' + String((e && e.message) || e).slice(0, 140)));
        return { texto: 'Barriendo tus descargas recientes con mis reglas (nombres + hashes)…' };
    }

    if (orden.tipo === 'arranque' || orden.tipo === 'aceptar') {
        tareaEnCurso = (async () => {
            const salida = await io.correrPS(guionArranques(), 60000);
            if (salida === null) return io.avisar('PowerShell no me respondió para fotografiar el arranque.');
            const actual = interpretarArranques(salida);
            const base = leerBase(dirDatos);
            if (orden.tipo === 'aceptar' || !base) {
                guardarBase(dirDatos, actual, io.ahora());
                return io.avisar((orden.tipo === 'aceptar' ? 'Línea base del arranque ACTUALIZADA: ' : 'Primera foto del arranque tomada: ') +
                    actual.length + ' entradas (Run/RunOnce, carpeta Inicio, tareas no-Microsoft). ' +
                    'Desde ahora, «¿qué hay nuevo en el arranque?» compara contra esto.');
            }
            const nuevos = compararArranque(base.entradas, actual);
            if (!nuevos.length) return io.avisar('Arranque LIMPIO: nada nuevo desde la línea base del ' + new Date(base.ts).toLocaleDateString('es-PE') + ' (' + base.entradas.length + ' entradas conocidas).');
            io.avisar(nuevos.length + ' entrada' + (nuevos.length === 1 ? '' : 's') + ' NUEVA' + (nuevos.length === 1 ? '' : 'S') + ' en tu arranque desde la línea base:\n' +
                nuevos.map((e) => '  [' + e.tipo + '] ' + e.nombre + (e.detalle ? ' → ' + e.detalle.slice(0, 90) : '')).join('\n') +
                '\nSi TÚ instalaste esto, dime «acepta el arranque» y pasa a ser normal. Si no lo reconoces: Seguridad de Windows → Aplicaciones de inicio, y apágalo.');
        })().catch((e) => io.avisar('La foto del arranque tropezó: ' + String((e && e.message) || e).slice(0, 140)));
        return { texto: orden.tipo === 'aceptar' ? 'Tomando la foto fresca del arranque para marcarla como normal…' : 'Fotografiando tu arranque y comparando contra la línea base…' };
    }

    return null;
}

module.exports = {
    analizarNombre, revisarDescarga, interpretar, procesarMensaje,
    guionEstadoDefender, guionArranques, interpretarArranques, compararArranque,
    leerBase, guardarBase, leerFirmas, guardarFirmas, buscarFirma, SHA256_EICAR,
    AYUDA, _ultimaTarea, _reiniciar
};
