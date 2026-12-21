/**
 * P1 — El HABLA de Marionett: por fin VOZ DE VERDAD, 100% local.
 *
 * Motor: Piper TTS (rhasspy), el binario oficial precompilado de Windows
 * (piper.exe + onnxruntime + espeak-ng-data, autocontenido: cero Python,
 * cero DLLs que cazar). Voz por defecto: es_AR-daniela-high — femenina,
 * español latino, calidad alta. Patrón oido.exe repetido a propósito:
 * Marionett se lo descarga e instala ELLA; el usuario jamás compila.
 *
 * Reparto (puro y testeable, io inyectado):
 *  - URLs FIJADAS (versión y voz pineadas, nada de «latest» sorpresa);
 *  - interpretarOrdenHabla: «instala tu voz», «habla en voz alta»,
 *    «modo mudo», «prueba tu voz», «¿tienes voz?»;
 *  - limpiarTextoParaHablar: lo que se LEE no es lo que se ESCRIBE —
 *    fuera *gestos tsundere*, emojis, markdown y URLs kilométricas;
 *  - argsPiper: args EN ARRAY (cero shell, regla de la casa);
 *  - instalar(): descarga binario + modelo con avisos honestos;
 *  - hablar(): texto → wav temporal, listo para los parlantes;
 *  - duracionWavMs(): cuánto dura el wav (para mover la boca del avatar).
 */
'use strict';

const path = require('path');

/** Versión FIJADA del Piper oficial (último binario Windows publicado;
 *  el repo quedó archivado pero el exe es sólido y autocontenido). */
const VERSION_PIPER = '2023.11.14-2';
const URL_ZIP = 'https://github.com/rhasspy/piper/releases/download/' +
    VERSION_PIPER + '/piper_windows_amd64.zip';
/** Voz por defecto: Daniela (es_AR, femenina, high — ~115 MB). */
const VOZ_DEF = 'es_AR-daniela-high';
/** Dónde vive cada voz dentro del HF oficial rhasspy/piper-voices. */
const RUTAS_VOCES = {
    'es_AR-daniela-high': 'es/es_AR/daniela/high',
    'es_ES-sharvard-medium': 'es/es_ES/sharvard/medium',
    'es_MX-claude-high': 'es/es_MX/claude/high'
};

function urlVoz(nombre, extension) {
    const carpeta = RUTAS_VOCES[nombre];
    if (!carpeta) return null;
    return 'https://huggingface.co/rhasspy/piper-voices/resolve/main/' +
        carpeta + '/' + nombre + '.onnx' + (extension === 'json' ? '.json' : '');
}

/** Carpeta del habla: en datos, hermana de oido/ (sobrevive a cada zip). */
function carpeta(dirDatos) {
    return path.join(dirDatos, 'habla');
}

/* ------------------------------------------------------------------ */
/* Órdenes de chat                                                     */
/* ------------------------------------------------------------------ */

/** → 'instalar' | 'activar' | 'desactivar' | 'probar' | 'estado' | null
 *  OJO: «activa la voz» es del OÍDO (micrófono). El habla usa palabras
 *  propias para que nadie encienda lo que no quería. */
function interpretarOrdenHabla(llano) {
    const t = String(llano || '').trim();
    if (/^instala(me)? (tu|la|una) voz( hablada)?$/.test(t) ||
        /^instala(me)? (tu|el) habla$/.test(t)) return 'instalar';
    if (/^(habla|hablame) en voz alta$/.test(t) ||
        /^activa (tu|el) habla$/.test(t) ||
        /^ponte a hablar$/.test(t)) return 'activar';
    if (/^modo mudo$/.test(t) ||
        /^(ya )?no hables( mas)?( en voz alta)?$/.test(t) ||
        /^deja de hablar( en voz alta)?$/.test(t) ||
        /^desactiva (tu|el) habla$/.test(t)) return 'desactivar';
    if (/^(prueba|proba|testea) tu voz( hablada)?$/.test(t) ||
        /^di algo( en voz alta)?$/.test(t)) return 'probar';
    if (/^(tienes voz|puedes hablar|sabes hablar)\??$/.test(t) ||
        /^estado de(l| tu) habla$/.test(t)) return 'estado';
    return null;
}

/* ------------------------------------------------------------------ */
/* Lo que se lee NO es lo que se escribe                               */
/* ------------------------------------------------------------------ */

/** Tope honesto: más de esto se dice el comienzo y se avisa. */
const MAX_HABLADO = 600;
const COLETILLA = ' El resto te lo dejé por escrito.';

function limpiarTextoParaHablar(texto) {
    let t = String(texto || '');
    // A2: \s*\n+\s* era cuadrático con rachas de espacios (581 ms).
    t = t.replace(/\s{256,}/g, ' ');
    // *gestos tsundere* y (acotaciones): se actúan, no se recitan.
    t = t.replace(/\*[^*\n]{1,80}\*/g, ' ');
    // Bloques y marcas de código/markdown.
    t = t.replace(/```[\s\S]*?```/g, ' código aparte. ');
    t = t.replace(/[`#>*_|]+/g, ' ');
    // URLs y rutas de disco: nadie quiere oír letra por letra.
    t = t.replace(/https?:\/\/\S+/g, 'el enlace que te escribí');
    t = t.replace(/[A-Z]:\\\S+/g, 'la ruta que te escribí');
    // Emojis y símbolos fuera del habla (BMP alto + planos astrales).
    t = t.replace(/[\u2190-\u2BFF\u2E00-\u2E7F]|[\uD800-\uDBFF][\uDC00-\uDFFF]/g, ' ');
    // Viñetas y saltos → pausas naturales.
    t = t.replace(/^\s*[-•·]\s*/gm, ' ');
    t = t.replace(/\s*\n+\s*/g, '. ').replace(/\.\s*\./g, '.');
    t = t.replace(/\s{2,}/g, ' ').trim();
    if (t.length > MAX_HABLADO) {
        const corte = t.lastIndexOf(' ', MAX_HABLADO);
        t = t.slice(0, corte > 200 ? corte : MAX_HABLADO).trim() + '.' + COLETILLA;
    }
    return t;
}

/* ------------------------------------------------------------------ */
/* Piper: args EN ARRAY                                                */
/* ------------------------------------------------------------------ */

/** Args para spawn (el texto viaja por stdin, jamás por argumento). */
function argsPiper(config, salidaWav) {
    const cfg = config || {};
    const modelo = path.join(path.dirname(cfg.hablaExe || ''), (cfg.hablaModelo || VOZ_DEF) + '.onnx');
    const args = ['-m', modelo, '-f', salidaWav, '--sentence_silence', '0.25'];
    // sharvard trae dos hablantes: la femenina es la 1.
    if ((cfg.hablaModelo || VOZ_DEF) === 'es_ES-sharvard-medium') args.push('--speaker', '1');
    return args;
}

/* ------------------------------------------------------------------ */
/* Instalación (misma coreografía honesta que oido.exe)                */
/* ------------------------------------------------------------------ */

/**
 * io = { crearCarpeta, existe, descargar(url, destino, alAvanzar),
 *        correrPS(guion, ms), buscarExe(carpeta, nombre), avisar }
 * → { ok:true, exe, modelo } | { ok:false, error }
 */
async function instalar(dirDatos, config, io) {
    const dir = carpeta(dirDatos);
    io.crearCarpeta(dir);
    const voz = (config && config.hablaModelo) || VOZ_DEF;
    if (!RUTAS_VOCES[voz]) {
        return { ok: false, error: 'no conozco la voz «' + voz + '» — las que sé: ' + Object.keys(RUTAS_VOCES).join(', ') + '.' };
    }

    // 1) piper.exe oficial (si ya está, no se baja dos veces).
    let exe = io.buscarExe(dir, 'piper.exe');
    if (!exe) {
        io.avisar('Voz, paso 1/2: bajando Piper ' + VERSION_PIPER + ' OFICIAL ya compilado ' +
            '(~23 MB, autocontenido)… nada que compilar, como siempre.');
        const zip = path.join(dir, 'piper_windows_amd64.zip');
        const bytes = await io.descargar(URL_ZIP, zip, null);
        if (!bytes) {
            return { ok: false, error: 'no pude bajar ' + URL_ZIP + ' — ¿hay internet? Repíteme luego: «instala tu voz».' };
        }
        const salida = await io.correrPS(
            "Expand-Archive -LiteralPath '" + zip.replace(/'/g, "''") + "' -DestinationPath '" +
            dir.replace(/'/g, "''") + "' -Force; Write-Output LISTO", 180000);
        if (salida === null || !/LISTO/.test(salida)) {
            return { ok: false, error: 'el zip bajó pero no pude descomprimirlo; quedó en ' + zip + '.' };
        }
        exe = io.buscarExe(dir, 'piper.exe');
        if (!exe) {
            return { ok: false, error: 'descomprimí el zip oficial pero no apareció piper.exe — el formato del release cambió; avísale al desarrollador.' };
        }
    }

    // 2) La voz (.onnx + .onnx.json, junto al exe).
    const base = path.join(path.dirname(exe), voz);
    if (!io.existe(base + '.onnx')) {
        io.avisar('Paso 2/2: bajando mi voz (' + voz + ', ~115 MB, una sola vez). Te aviso…');
        const b1 = await io.descargar(urlVoz(voz), base + '.onnx',
            (pct) => io.avisar('Mi voz: ' + pct + ' % bajada…'));
        if (!b1) {
            return { ok: false, error: 'piper.exe quedó listo pero la voz no bajó. Repíteme luego: «instala tu voz» — retomo donde quedé.' };
        }
    }
    if (!io.existe(base + '.onnx.json')) {
        const b2 = await io.descargar(urlVoz(voz, 'json'), base + '.onnx.json', null);
        if (!b2) {
            return { ok: false, error: 'faltó la ficha de la voz (.onnx.json). Repíteme: «instala tu voz».' };
        }
    }
    return { ok: true, exe, modelo: voz };
}

/* ------------------------------------------------------------------ */
/* Hablar                                                              */
/* ------------------------------------------------------------------ */

/**
 * Texto → wav en disco. io = { dirTmp, correrPiper(exe, args, textoStdin,
 * timeoutMs) → {codigo}, existe, ahora? }
 * → { ok:true, wav, texto } | { ok:false, error } (nunca lanza).
 */
async function hablar(config, texto, io) {
    try {
        const limpio = limpiarTextoParaHablar(texto);
        if (!limpio) return { ok: false, error: 'nada que decir tras limpiar el texto' };
        const cfg = config || {};
        if (!cfg.hablaExe) return { ok: false, error: 'sin piper.exe: di «instala tu voz»' };
        const wav = path.join(io.dirTmp, 'habla-' + ((io.ahora || Date.now)()) + '.wav');
        const r = await io.correrPiper(cfg.hablaExe, argsPiper(cfg, wav), limpio, 30000);
        if (!r || r.codigo !== 0) {
            return { ok: false, error: 'piper salió con código ' + (r && r.codigo) };
        }
        if (!io.existe(wav)) return { ok: false, error: 'piper terminó pero no dejó el wav' };
        return { ok: true, wav, texto: limpio };
    } catch (e) {
        return { ok: false, error: String((e && e.message) || e) };
    }
}

/** Duración estimada de un wav PCM 16-bit mono 22050 Hz (los de Piper). */
function duracionWavMs(bytes) {
    const datos = Math.max(0, (bytes || 0) - 44);   // cabecera RIFF fuera
    return Math.round((datos / (22050 * 2)) * 1000);
}

module.exports = {
    VERSION_PIPER, URL_ZIP, VOZ_DEF, RUTAS_VOCES, MAX_HABLADO,
    urlVoz, carpeta, interpretarOrdenHabla, limpiarTextoParaHablar,
    argsPiper, instalar, hablar, duracionWavMs
};
