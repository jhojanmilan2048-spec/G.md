/**
 * Manos de la Operadora sobre Windows: PowerShell + cmd, sin módulos
 * nativos (misma filosofía que geometriaVentanas.js de E3a).
 *
 * Todo lo decidible es puro y exportado (comandoDeApp, rectParaDisposicion,
 * interpretarLista, escaparPS); lo que toca el sistema devuelve Promesas y
 * en plataformas que no son win32 resuelve null sin drama.
 */
'use strict';

const { execFile } = require('child_process');

/* ------------------------------------------------------------------ */
/* Parte pura (testeable)                                              */
/* ------------------------------------------------------------------ */

/** Alias español → lo que entiende `cmd /c start` (usa App Paths del registro). */
const ALIAS_APPS = Object.freeze({
    'bloc de notas': 'notepad', 'notas': 'notepad', 'notepad': 'notepad',
    'calculadora': 'calc', 'calc': 'calc',
    'paint': 'mspaint',
    'explorador': 'explorer', 'explorador de archivos': 'explorer', 'archivos': 'explorer',
    'chrome': 'chrome', 'google chrome': 'chrome', 'navegador': 'chrome',
    'edge': 'msedge', 'microsoft edge': 'msedge',
    'firefox': 'firefox',
    'spotify': 'spotify',
    'word': 'winword', 'excel': 'excel', 'powerpoint': 'powerpnt',
    'visual studio code': 'code', 'vscode': 'code', 'vs code': 'code', 'code': 'code',
    'terminal': 'wt', 'cmd': 'cmd', 'powershell': 'powershell',
    'discord': 'discord', 'steam': 'steam', 'whatsapp': 'whatsapp',
    'configuracion': 'ms-settings:', 'ajustes': 'ms-settings:'
});

/** Webs conocidas: «abre youtube» no es una app instalada, es el navegador. */
const WEBS_CONOCIDAS = Object.freeze({
    'youtube': 'https://www.youtube.com',
    'gmail': 'https://mail.google.com',
    'google': 'https://www.google.com',
    'google maps': 'https://maps.google.com', 'maps': 'https://maps.google.com',
    'netflix': 'https://www.netflix.com',
    'facebook': 'https://www.facebook.com',
    'instagram': 'https://www.instagram.com',
    'tiktok': 'https://www.tiktok.com',
    'twitter': 'https://x.com',
    'twitch': 'https://www.twitch.tv',
    'wikipedia': 'https://es.wikipedia.org',
    'drive': 'https://drive.google.com', 'google drive': 'https://drive.google.com',
    'whatsapp web': 'https://web.whatsapp.com'
});

/** Clave de comparación: minúsculas, sin tildes, solo letras y números. */
function claveApp(texto) {
    return String(texto || '').toLowerCase().normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '');
}

/**
 * Elige el mejor acceso directo del Menú Inicio para lo pedido (pura):
 * «vroid» encuentra «VRoidStudio», «vs code» → «Visual Studio Code».
 * Gana el nombre más corto que contenga lo buscado (menos ruido).
 */
function elegirAcceso(nombre, accesos) {
    const buscado = claveApp(nombre);
    if (!buscado) return null;
    const candidatos = (accesos || []).filter((a) => claveApp(a.nombre).includes(buscado));
    if (!candidatos.length) return null;
    candidatos.sort((a, b) => a.nombre.length - b.nombre.length);
    return candidatos[0];
}

/** Nombre hablado → token ejecutable. Desconocido = se intenta tal cual. */
function comandoDeApp(nombre) {
    const n = String(nombre || '').toLowerCase().trim();
    return ALIAS_APPS[n] || n.replace(/\s+/g, '');
}

/**
 * Rectángulo para una disposición dentro del área de trabajo.
 * @param {'izquierda'|'derecha'|'arriba'|'abajo'|'centro'} disposicion
 * @param {{x:number,y:number,ancho:number,alto:number}} area
 */
function rectParaDisposicion(disposicion, area) {
    const mitadAncho = Math.floor(area.ancho / 2);
    const mitadAlto = Math.floor(area.alto / 2);
    switch (disposicion) {
        case 'izquierda': return { x: area.x, y: area.y, ancho: mitadAncho, alto: area.alto };
        case 'derecha': return { x: area.x + mitadAncho, y: area.y, ancho: area.ancho - mitadAncho, alto: area.alto };
        case 'arriba': return { x: area.x, y: area.y, ancho: area.ancho, alto: mitadAlto };
        case 'abajo': return { x: area.x, y: area.y + mitadAlto, ancho: area.ancho, alto: area.alto - mitadAlto };
        case 'centro': {
            const ancho = Math.floor(area.ancho * 0.7), alto = Math.floor(area.alto * 0.7);
            return {
                x: area.x + Math.floor((area.ancho - ancho) / 2),
                y: area.y + Math.floor((area.alto - alto) / 2),
                ancho, alto
            };
        }
        default: return null;
    }
}

/** Neutraliza un texto para meterlo entre comillas simples de PowerShell.
 *  C1: además de la ASCII, las comillas tipográficas Unicode (U+2018/19/
 *  1A/1B) son delimitadores para PowerShell: se normalizan y duplican. */
function escaparPS(texto) {
    return String(texto || '').replace(/[\r\n\t]/g, ' ')
        .replace(/[\u2018\u2019\u201A\u201B]/g, "'").replace(/'/g, "''");
}

/** Parsea la lista `pid \t proceso \t título` de listarVentanas. */
function interpretarLista(salida) {
    const ventanas = [];
    for (const linea of String(salida || '').split('\n')) {
        const partes = linea.replace(/\r$/, '').split('\t');
        if (partes.length < 3) continue;
        const pid = parseInt(partes[0], 10);
        if (!Number.isFinite(pid)) continue;
        const titulo = partes.slice(2).join(' ').trim();
        if (!titulo) continue;
        ventanas.push({ pid, proceso: partes[1].trim(), titulo });
    }
    return ventanas;
}

/* ------------------------------------------------------------------ */
/* Parte con efectos (PowerShell / cmd)                                */
/* ------------------------------------------------------------------ */

function correrPS(guion, timeoutMs) {
    return new Promise((resolver) => {
        if (process.platform !== 'win32') return resolver(null);
        execFile('powershell.exe',
            ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', guion],
            { timeout: timeoutMs || 8000, windowsHide: true },
            (error, salida) => resolver(error ? null : String(salida)));
    });
}

/** Filtro PS: proceso o título contiene el criterio (minúsculas, seguro). */
function filtroPS(criterio) {
    const c = escaparPS(String(criterio).toLowerCase());
    return "$_.MainWindowTitle -ne '' -and ($_.ProcessName.ToLower().Contains('" + c +
           "') -or $_.MainWindowTitle.ToLower().Contains('" + c + "'))";
}

/** Ventanas visibles: [{pid, proceso, titulo}]. */
async function listarVentanas() {
    const salida = await correrPS(
        "Get-Process | Where-Object {$_.MainWindowTitle -ne ''} | " +
        'ForEach-Object {"$($_.Id)`t$($_.ProcessName)`t$($_.MainWindowTitle)"}');
    return salida === null ? null : interpretarLista(salida);
}

/** `cmd /c start` sobre un token/ruta/URL. true si Windows lo aceptó. */
function arrancar(token) {
    return new Promise((resolver) => {
        execFile('cmd.exe', ['/c', 'start', '', token],
            { timeout: 8000, windowsHide: true },
            (error) => resolver(!error));
    });
}

/** Lee TODOS los .lnk del Menú Inicio (sistema + usuario): lo instalado. */
async function listarAccesosDirectos() {
    const salida = await correrPS(
        '$dirs=@("$env:ProgramData\\Microsoft\\Windows\\Start Menu\\Programs",' +
        '"$env:APPDATA\\Microsoft\\Windows\\Start Menu\\Programs");' +
        'Get-ChildItem -Path $dirs -Recurse -Filter *.lnk -ErrorAction SilentlyContinue | ' +
        'ForEach-Object {"$($_.BaseName)`t$($_.FullName)"}', 15000);
    if (salida === null) return null;
    return salida.split('\n').map((l) => l.replace(/\r$/, ''))
        .filter((l) => l.includes('\t'))
        .map((l) => {
            const i = l.indexOf('\t');
            return { nombre: l.slice(0, i).trim(), ruta: l.slice(i + 1).trim() };
        })
        .filter((a) => a.nombre && a.ruta);
}

/**
 * Abre una app por su nombre hablado. Tres intentos, en orden:
 *  1. web conocida («youtube») → navegador por defecto;
 *  2. token de `start` (notepad, calc, code…);
 *  3. el Menú Inicio: ahí está TODO lo instalado (VRoidStudio, Cursor…).
 * (Bug del 2026-11-20 desde el teléfono: «no encontré vroid/vs code/youtube»
 *  porque solo existía el intento 2.)
 */
/** «abre el navegador» no es «abre chrome»: se prueba lo que haya.
 *  (Bug del transcript 2026-11-25: el usuario tenía Brave y el alias
 *  fijo navegador→chrome lo dejó sin nada.) */
const NAVEGADORES = Object.freeze(['brave', 'chrome', 'msedge', 'firefox', 'opera', 'vivaldi']);

async function abrirApp(nombre) {
    if (process.platform !== 'win32') return { ok: false, detalle: 'solo Windows' };
    const n = String(nombre || '').toLowerCase().trim();
    if (/^(el\s+)?(navegador|browser|explorador de internet)$/.test(n)) {
        for (const nav of NAVEGADORES) {
            if (await arrancar(nav)) return { ok: true, detalle: nav };
        }
        const accesosNav = await listarAccesosDirectos();
        for (const nav of NAVEGADORES) {
            const a = elegirAcceso(nav, accesosNav);
            if (a && await arrancar(a.ruta)) return { ok: true, detalle: 'acceso directo «' + a.nombre + '»' };
        }
        return { ok: false, detalle: 'probé ' + NAVEGADORES.join(', ') + ' y ninguno respondió; dime cuál usas («abre brave»)' };
    }
    const web = WEBS_CONOCIDAS[n];
    if (web) {
        return (await arrancar(web))
            ? { ok: true, detalle: 'en tu navegador: ' + web }
            : { ok: false, detalle: 'no pude abrir el navegador para ' + web };
    }
    const token = comandoDeApp(n);
    if (await arrancar(token)) return { ok: true, detalle: token };
    const accesos = await listarAccesosDirectos();
    const acceso = elegirAcceso(n, accesos) || elegirAcceso(token, accesos);
    if (acceso && await arrancar(acceso.ruta)) {
        return { ok: true, detalle: 'acceso directo «' + acceso.nombre + '»' };
    }
    return {
        ok: false,
        detalle: 'no encontré «' + n + '» ni como comando (' + token + ') ni en tu Menú Inicio' +
                 (accesos === null ? ' (PowerShell no respondió)' : '')
    };
}

/** Cierre amable (CloseMainWindow): la app puede preguntar «¿guardar?». */
async function cerrarVentana(criterio) {
    const salida = await correrPS(
        'Get-Process | Where-Object {' + filtroPS(criterio) + '} | ' +
        'ForEach-Object { [void]$_.CloseMainWindow(); $_.ProcessName } | Measure-Object | ' +
        'ForEach-Object { $_.Count }');
    if (salida === null) return { ok: false, cerradas: 0 };
    const n = parseInt(salida.trim(), 10) || 0;
    return { ok: n > 0, cerradas: n };
}

const TIPO_PS_VENTANA = "Add-Type -TypeDefinition 'using System;using System.Runtime.InteropServices;" +
    'public class W{' +
    '[DllImport("user32.dll")]public static extern bool MoveWindow(IntPtr h,int x,int y,int w,int t,bool r);' +
    '[DllImport("user32.dll")]public static extern bool ShowWindow(IntPtr h,int c);' +
    "}';";

/** Mueve/encaja la primera ventana que coincida. 9=restaurar antes de mover. */
async function moverVentana(criterio, rect) {
    const salida = await correrPS(
        TIPO_PS_VENTANA +
        '$p=Get-Process | Where-Object {' + filtroPS(criterio) + '} | Select-Object -First 1;' +
        'if($p){[void][W]::ShowWindow($p.MainWindowHandle,9);' +
        '[void][W]::MoveWindow($p.MainWindowHandle,' + [rect.x, rect.y, rect.ancho, rect.alto].join(',') + ',$true);' +
        "'OK'} else {'NO'}");
    return { ok: salida !== null && salida.includes('OK') };
}

/** 3 = maximizar, 6 = minimizar. */
async function mostrarVentana(criterio, codigo) {
    const salida = await correrPS(
        TIPO_PS_VENTANA +
        '$p=Get-Process | Where-Object {' + filtroPS(criterio) + '} | Select-Object -First 1;' +
        "if($p){[void][W]::ShowWindow($p.MainWindowHandle," + codigo + ");'OK'} else {'NO'}");
    return { ok: salida !== null && salida.includes('OK') };
}

const maximizarVentana = (criterio) => mostrarVentana(criterio, 3);
const minimizarVentana = (criterio) => mostrarVentana(criterio, 6);

/**
 * Busca un archivo por nombre (admite comodines) en las carpetas REALES
 * del usuario. Bug del 21/11: basura.txt estaba EN el Escritorio y no lo
 * encontré — Windows redirige las carpetas conocidas (OneDrive muda el
 * Escritorio a OneDrive\Escritorio) y yo miraba la dirección vieja.
 * Ahora se le pregunta a Windows ([Environment]::GetFolderPath y el
 * registro para Descargas), y si aún no aparece, se rastrea el perfil
 * hasta 4 niveles (sin AppData).
 * Devuelve { rutas, carpetas } o null si PowerShell no respondió.
 */
async function buscarArchivoUsuario(nombre) {
    const n = escaparPS(nombre);
    const guion =
        "$n='" + n + "';" +
        "$conocidas=@([Environment]::GetFolderPath('Desktop'),[Environment]::GetFolderPath('MyDocuments')," +
        "[Environment]::GetFolderPath('MyPictures'),[Environment]::GetFolderPath('MyVideos')," +
        "[Environment]::GetFolderPath('MyMusic'));" +
        "$usf=(Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders' " +
        "-ErrorAction SilentlyContinue).'{374DE290-123F-4565-9164-39C4925E467B}';" +
        'if($usf){$conocidas+=[Environment]::ExpandEnvironmentVariables($usf)};' +
        '$conocidas+="$env:USERPROFILE\\Desktop";$conocidas+="$env:USERPROFILE\\Downloads";' +
        '$conocidas+="$env:USERPROFILE\\Documents";$conocidas+="$env:PUBLIC\\Desktop";' +
        'if($env:OneDrive){$conocidas+="$env:OneDrive\\Escritorio";$conocidas+="$env:OneDrive\\Desktop"};' +
        '$dirs=$conocidas | Where-Object {$_ -and (Test-Path -LiteralPath $_)} | Select-Object -Unique;' +
        '$dirs | ForEach-Object {"D`t$_"};' +
        '$hits=Get-ChildItem -Path $dirs -Filter $n -File -ErrorAction SilentlyContinue | Select-Object -First 5;' +
        'if(-not $hits){$hits=Get-ChildItem -Path $env:USERPROFILE -Recurse -Depth 4 -Filter $n -File ' +
        "-ErrorAction SilentlyContinue | Where-Object {$_.FullName -notlike '*\\AppData\\*'} | Select-Object -First 5};" +
        '$hits | ForEach-Object {"A`t$($_.FullName)"}';
    const salida = await correrPS(guion, 45000);
    if (salida === null) return null;
    const rutas = [], carpetas = [];
    for (const linea of salida.split('\n')) {
        const l = linea.replace(/\r$/, '');
        if (l.startsWith('A\t')) rutas.push(l.slice(2).trim());
        else if (l.startsWith('D\t')) carpetas.push(l.slice(2).trim());
    }
    return { rutas: rutas.filter(Boolean), carpetas: carpetas.filter(Boolean) };
}

/**
 * Guion de la BÚSQUEDA PROFUNDA: todos los discos fijos (C:, D:, …),
 * recursiva, saltando lo que jamás tiene archivos del usuario (Windows,
 * Program Files, AppData, node_modules, papelera). Sin extensión en el
 * nombre, busca «nombre.*». PURO (exportado para el test del guion).
 */
function guionBuscarTodosDiscos(nombre) {
    const crudo = String(nombre || '').trim();
    const patron = /\.[a-z0-9]{2,4}$/i.test(crudo) ? crudo : crudo + '.*';
    const n = escaparPS(patron);
    return "$n='" + n + "';" +
        '$discos=Get-PSDrive -PSProvider FileSystem | Where-Object {$_.Free -ne $null} | ForEach-Object {$_.Root};' +
        '$discos | ForEach-Object {"D`t$_"};' +
        'foreach($d in $discos){' +
        'Get-ChildItem -Path $d -Recurse -Filter $n -File -ErrorAction SilentlyContinue |' +
        " Where-Object {$_.FullName -notmatch '\\\\Windows\\\\|\\\\Program Files|\\\\AppData\\\\|\\\\node_modules\\\\|\\\\\\$Recycle'} |" +
        ' Select-Object -First 10 | ForEach-Object {"A`t$($_.FullName)`t$($_.Length)"}' +
        '}';
}

/**
 * Rastrea TODOS los discos fijos buscando un archivo (lento: minutos en
 * discos grandes — llamar SIEMPRE desde una tarea de fondo con aviso).
 * Devuelve { rutas:[{ruta,bytes}], discos:[] } o null si PS no respondió.
 */
async function buscarArchivoEnTodosLosDiscos(nombre) {
    const salida = await correrPS(guionBuscarTodosDiscos(nombre), 10 * 60 * 1000);
    if (salida === null) return null;
    const rutas = [], discos = [];
    for (const linea of salida.split('\n')) {
        const l = linea.replace(/\r$/, '');
        if (l.startsWith('A\t')) {
            const [, ruta, bytes] = l.split('\t');
            if (ruta) rutas.push({ ruta: ruta.trim(), bytes: parseInt(bytes, 10) || 0 });
        } else if (l.startsWith('D\t')) discos.push(l.slice(2).trim());
    }
    return { rutas: rutas.slice(0, 15), discos: discos.filter(Boolean) };
}

/** Manda un archivo a la PAPELERA (recuperable, no borra definitivo) y
 *  VERIFICA contra el sistema de archivos. {ok, detalle}. */
async function enviarAPapelera(ruta) {
    const r = escaparPS(ruta);
    const salida = await correrPS(
        "if (-not (Test-Path -LiteralPath '" + r + "')) {'NOEXISTE'} else {" +
        'Add-Type -AssemblyName Microsoft.VisualBasic;' +
        "[Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile('" + r + "','OnlyErrorDialogs','SendToRecycleBin');" +
        "if (Test-Path -LiteralPath '" + r + "') {'SIGUE'} else {'FUERA'}}", 20000);
    if (salida === null) return { ok: false, detalle: 'PowerShell no respondió' };
    if (salida.includes('NOEXISTE')) return { ok: false, detalle: 'no existe esa ruta' };
    return salida.includes('FUERA')
        ? { ok: true, detalle: 'verificado contra el disco' }
        : { ok: false, detalle: 'el archivo sigue ahí (¿en uso?)' };
}

module.exports = {
    comandoDeApp, rectParaDisposicion, escaparPS, interpretarLista, ALIAS_APPS, NAVEGADORES,
    WEBS_CONOCIDAS, claveApp, elegirAcceso, listarAccesosDirectos,
    buscarArchivoUsuario, guionBuscarTodosDiscos, buscarArchivoEnTodosLosDiscos, enviarAPapelera,
    listarVentanas, abrirApp, cerrarVentana, moverVentana, maximizarVentana, minimizarVentana,
    correrPS
};
