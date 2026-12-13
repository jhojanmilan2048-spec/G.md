/**
 * E6e — oido.exe: el OÍDO SIN PYTHON (whisper.cpp oficial precompilado).
 *
 * Por qué existe: el oído Python ya nos mordió dos veces (pins de
 * av==18.1.0, huggingface_hub 0.x…). whisper.cpp publica binarios
 * OFICIALES de Windows ya compilados (whisper-server.exe): Marionett
 * los descarga, descomprime y administra ELLA MISMA. Adiós venv, pip
 * y DLLs de CUDA. Y lección Tauri aplicada: el usuario JAMÁS compila.
 *
 * Reparto del módulo (puro y testeable, io inyectado):
 *  - URLs FIJADAS (versión pineada, nada de «latest» sorpresa).
 *  - interpretarOrdenOido: «instala mi oído nuevo», «usa el oído
 *    nuevo/clásico», «¿qué oído usas?».
 *  - instalar(): la coreografía de descarga (zip oficial + modelo ggml)
 *    con avisos honestos por burbuja.
 *  - transcribir()/subtitular()/salud(): MISMOS contratos de retorno
 *    que main/voz/voz.js, hablando la API real de whisper-server
 *    (multipart /inference; el webm del micrófono pasa antes por el
 *    ffmpeg que la Editora ya sabe encontrar).
 *  - argsServidor(): los args EN ARRAY para el mayordomo (cero shell).
 *
 * El servidor python (voz/servidor_voz.py) NO se toca: queda como oído
 * clásico y se vuelve con «usa el oído clásico».
 */
'use strict';

const path = require('path');

/** Versión FIJADA del whisper.cpp oficial (ggml-org). */
const VERSION_WHISPER = 'v1.8.4';
/** Zip oficial precompilado para Windows x64 (trae whisper-server.exe). */
const URL_ZIP = 'https://github.com/ggml-org/whisper.cpp/releases/download/' +
    VERSION_WHISPER + '/whisper-bin-x64.zip';
/** Modelo por defecto: small cuantizado q5_1 — buen castellano, ~190 MB,
 *  rápido en CPU. (El clásico python seguirá usando tu RTX si vuelves.) */
const MODELO_DEF = 'ggml-small-q5_1.bin';

function urlModelo(nombre) {
    return 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/' + nombre;
}

/** Carpeta del oído nuevo: vive en datos, sobrevive a cada zip de la app. */
function carpeta(dirDatos) {
    return path.join(dirDatos, 'oido');
}

function puertoDe(config) {
    return (config && config.vozPuerto) || 8777;
}

function baseUrl(config) {
    return 'http://127.0.0.1:' + puertoDe(config);
}

/* ------------------------------------------------------------------ */
/* Órdenes de chat                                                     */
/* ------------------------------------------------------------------ */

/** → 'instalar' | 'cpp' | 'python' | 'estado' | null */
function interpretarOrdenOido(texto) {
    const t = String(texto || '').toLowerCase()
        .replace(/[áà]/g, 'a').replace(/[éè]/g, 'e').replace(/[íì]/g, 'i')
        .replace(/[óò]/g, 'o').replace(/[úù]/g, 'u')
        .replace(/[¿?¡!.,;]/g, '').replace(/\s+/g, ' ').trim();
    if (/^instala(me)? (mi|el|tu|un) (nuevo )?oido( nuevo| sin python| cpp|\.exe| exe)?$/.test(t) ||
        /^instala(me)? oido\.?exe$/.test(t)) return 'instalar';
    if (/^usa (el|tu|mi) oido (nuevo|cpp|exe|sin python)$/.test(t)) return 'cpp';
    if (/^usa (el|tu|mi) oido (clasico|viejo|de python|python|de siempre)$/.test(t)) return 'python';
    if (/^(que|cual) oido (usas|tienes|estas usando)$/.test(t)) return 'estado';
    return null;
}

/* ------------------------------------------------------------------ */
/* Mayordomo: cómo se arranca whisper-server.exe                       */
/* ------------------------------------------------------------------ */

/** Args EN ARRAY para spawn (cero shell), listos para el mayordomo. */
function argsServidor(config) {
    const cfg = config || {};
    const modelo = path.join(path.dirname(cfg.oidoExe || ''), cfg.oidoModelo || MODELO_DEF);
    return [
        '-m', modelo,
        '-l', 'es',
        '--host', '127.0.0.1',
        '--port', String(puertoDe(cfg)),
        '--inference-path', '/inference',
        '-t', '4'
    ];
}

/* ------------------------------------------------------------------ */
/* Instalación (coreografía con io inyectado)                          */
/* ------------------------------------------------------------------ */

/**
 * Descarga e instala el oído nuevo. io = {
 *   crearCarpeta(ruta), existe(ruta),
 *   descargar(url, destino, alAvanzar) → bytes | null,
 *   correrPS(guion, timeoutMs) → salida | null,
 *   buscarExe(carpeta, nombre) → ruta | null,
 *   avisar(texto)
 * }
 * → { ok:true, exe, modelo } | { ok:false, error }
 */
async function instalar(dirDatos, config, io) {
    const dir = carpeta(dirDatos);
    io.crearCarpeta(dir);
    const nombreModelo = (config && config.oidoModelo) || MODELO_DEF;

    // 1) El binario oficial (si ya está, no se baja dos veces).
    let exe = io.buscarExe(dir, 'whisper-server.exe');
    if (!exe) {
        io.avisar('Oído nuevo, paso 1/2: bajando whisper.cpp ' + VERSION_WHISPER +
            ' OFICIAL ya compilado (github.com/ggml-org)… nada que compilar, lo prometido.');
        const zip = path.join(dir, 'whisper-bin-x64.zip');
        const bytes = await io.descargar(URL_ZIP, zip, null);
        if (!bytes) {
            return { ok: false, error: 'no pude bajar ' + URL_ZIP + ' — ¿hay internet? Repíteme luego: «instala mi oído nuevo».' };
        }
        // Descomprimir con Expand-Archive (PowerShell con guion, cero cmd).
        const salida = await io.correrPS(
            "Expand-Archive -LiteralPath '" + zip.replace(/'/g, "''") + "' -DestinationPath '" +
            dir.replace(/'/g, "''") + "' -Force; Write-Output LISTO", 180000);
        if (salida === null || !/LISTO/.test(salida)) {
            return { ok: false, error: 'el zip bajó pero no pude descomprimirlo (Expand-Archive falló); el archivo quedó en ' + zip + '.' };
        }
        exe = io.buscarExe(dir, 'whisper-server.exe');
        if (!exe) {
            return { ok: false, error: 'descomprimí el zip oficial pero no apareció whisper-server.exe adentro — el formato del release cambió; avísale al desarrollador.' };
        }
    }

    // 2) El modelo (NO viene en el zip; HF oficial de ggerganov).
    const rutaModelo = path.join(path.dirname(exe), nombreModelo);
    if (!io.existe(rutaModelo)) {
        io.avisar('Paso 2/2: bajando el modelo ' + nombreModelo + ' (~190 MB, una sola vez). Te voy avisando…');
        const bytes = await io.descargar(urlModelo(nombreModelo), rutaModelo,
            (pct) => io.avisar('Modelo del oído nuevo: ' + pct + ' % bajado…'));
        if (!bytes) {
            return { ok: false, error: 'el binario quedó listo pero el modelo no bajó (' + urlModelo(nombreModelo) + '). Repíteme luego: «instala mi oído nuevo» — retomo donde quedé.' };
        }
    }
    return { ok: true, exe, modelo: nombreModelo };
}

/* ------------------------------------------------------------------ */
/* Multipart (a mano y determinista: whisper-server quiere form-data)  */
/* ------------------------------------------------------------------ */

/** Construye un multipart/form-data con campos simples + un archivo. */
function construirMultipart(campos, archivo, frontera) {
    const b = frontera || ('marionett-' + Math.random().toString(16).slice(2));
    const partes = [];
    for (const [nombre, valor] of Object.entries(campos || {})) {
        partes.push(Buffer.from(
            '--' + b + '\r\nContent-Disposition: form-data; name="' + nombre + '"\r\n\r\n' + valor + '\r\n'));
    }
    partes.push(Buffer.from(
        '--' + b + '\r\nContent-Disposition: form-data; name="file"; filename="' +
        (archivo.nombre || 'audio.wav') + '"\r\nContent-Type: audio/wav\r\n\r\n'));
    partes.push(archivo.contenido);
    partes.push(Buffer.from('\r\n--' + b + '--\r\n'));
    return { cuerpo: Buffer.concat(partes), tipo: 'multipart/form-data; boundary=' + b };
}

/* ------------------------------------------------------------------ */
/* SRT → segmentos {inicio, fin, texto} (los que la Editora ya come)   */
/* ------------------------------------------------------------------ */

function tiempoASegundos(hhmmss) {
    const m = /(\d+):(\d+):(\d+)[,.](\d+)/.exec(hhmmss);
    if (!m) return 0;
    return (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]) + (+m[4]) / 1000;
}

function srtASegmentos(srt) {
    const segmentos = [];
    for (const bloque of String(srt || '').split(/\r?\n\r?\n/)) {
        const lineas = bloque.split(/\r?\n/).filter((l) => l.trim());
        const iTiempo = lineas.findIndex((l) => /-->/.test(l));
        if (iTiempo === -1) continue;
        const [ini, fin] = lineas[iTiempo].split('-->');
        const texto = lineas.slice(iTiempo + 1).join(' ').trim();
        if (!texto) continue;
        segmentos.push({ inicio: tiempoASegundos(ini), fin: tiempoASegundos(fin), texto });
    }
    return segmentos;
}

/* ------------------------------------------------------------------ */
/* Hablar con whisper-server (contratos IDÉNTICOS a voz.js)            */
/* ------------------------------------------------------------------ */

/** → { vivo, listo, dispositivo, modelo } (nunca lanza). */
async function salud(config, fetchImpl) {
    const hacerFetch = fetchImpl || fetch;
    try {
        const r = await hacerFetch(baseUrl(config) + '/', { signal: AbortSignal.timeout(3000) });
        return {
            vivo: r.status > 0, listo: r.status > 0,
            dispositivo: 'cpu', // whisper.cpp oficial de Windows corre en CPU: sin DLLs de CUDA, a propósito
            modelo: 'oido.exe ' + (((config || {}).oidoModelo) || MODELO_DEF)
        };
    } catch (_e) {
        return { vivo: false, listo: false, dispositivo: '', modelo: '' };
    }
}

/**
 * Micrófono → texto. El webm/opus del navegador NO lo entiende
 * whisper-server: primero ffmpeg → wav 16 kHz mono (el ffmpeg que la
 * Editora ya sabe encontrar). io = { dirTmp, escribir, leer, borrar,
 * correrFfmpeg(args, ms) → {codigo}, hayFfmpeg() → ruta|null,
 * fetchImpl?, ahora? }
 * → { ok, texto, demoraMs } | { ok:false, error } — MISMO contrato que voz.transcribir.
 */
async function transcribir(config, audioBase64, formato, io) {
    const ahora = io.ahora || (() => Date.now());
    const t0 = ahora();
    try {
        let wav;
        if ((formato || 'webm') === 'wav') {
            wav = Buffer.from(audioBase64, 'base64');
        } else {
            if (!(await io.hayFfmpeg())) {
                return { ok: false, texto: '', demoraMs: 0, error: 'el oído nuevo necesita ffmpeg para el audio del micrófono y no lo encuentro (la Editora tampoco lo ve). Instálalo o di «usa el oído clásico».' };
            }
            const entrada = path.join(io.dirTmp, 'oido-' + t0 + '.' + (formato || 'webm'));
            const salidaWav = path.join(io.dirTmp, 'oido-' + t0 + '.wav');
            io.escribir(entrada, Buffer.from(audioBase64, 'base64'));
            const r = await io.correrFfmpeg(['-y', '-i', entrada, '-ar', '16000', '-ac', '1', salidaWav], 30000);
            if (!r || r.codigo !== 0) {
                io.borrar(entrada);
                return { ok: false, texto: '', demoraMs: 0, error: 'ffmpeg no pudo convertir el audio del micrófono (código ' + (r && r.codigo) + ').' };
            }
            wav = io.leer(salidaWav);
            io.borrar(entrada); io.borrar(salidaWav);
        }
        const m = construirMultipart(
            { temperature: '0.0', temperature_inc: '0.2', response_format: 'json' },
            { nombre: 'audio.wav', contenido: wav });
        const hacerFetch = io.fetchImpl || fetch;
        const r2 = await hacerFetch(baseUrl(config) + '/inference', {
            method: 'POST', headers: { 'Content-Type': m.tipo }, body: m.cuerpo,
            signal: AbortSignal.timeout(30000)
        });
        if (!r2.ok) return { ok: false, texto: '', demoraMs: 0, error: 'oido.exe respondió HTTP ' + r2.status };
        const j = await r2.json();
        if (j.error) return { ok: false, texto: '', demoraMs: 0, error: String(j.error) };
        return { ok: true, texto: String(j.text || '').trim(), demoraMs: ahora() - t0 };
    } catch (e) {
        return { ok: false, texto: '', demoraMs: 0, error: String((e && e.message) || e) };
    }
}

/**
 * Audio → segmentos con tiempos (para el .srt de la Editora): se pide
 * SRT directo a whisper-server y se parsea — formato estable, cero
 * adivinanzas. MISMO contrato que voz.subtitular.
 */
async function subtitular(config, audioBase64, formato, io) {
    const ahora = (io && io.ahora) || (() => Date.now());
    const t0 = ahora();
    try {
        const m = construirMultipart(
            { temperature: '0.0', response_format: 'srt' },
            { nombre: 'audio.' + (formato || 'wav'), contenido: Buffer.from(audioBase64, 'base64') });
        const hacerFetch = (io && io.fetchImpl) || fetch;
        const r = await hacerFetch(baseUrl(config) + '/inference', {
            method: 'POST', headers: { 'Content-Type': m.tipo }, body: m.cuerpo,
            signal: AbortSignal.timeout(600000)
        });
        if (!r.ok) return { ok: false, segmentos: [], error: 'oido.exe respondió HTTP ' + r.status };
        const srt = await r.text();
        return { ok: true, segmentos: srtASegmentos(srt), demoraMs: ahora() - t0 };
    } catch (e) {
        return { ok: false, segmentos: [], error: String((e && e.message) || e) };
    }
}

module.exports = {
    VERSION_WHISPER, URL_ZIP, MODELO_DEF, urlModelo, carpeta, baseUrl,
    interpretarOrdenOido, argsServidor, instalar,
    construirMultipart, srtASegmentos, tiempoASegundos,
    salud, transcribir, subtitular
};
