/**
 * E5b — La VOZ de Marionett (oído local, cero nube).
 *
 * El audio del micrófono se transcribe EN TU PC con faster-whisper
 * (voz/servidor_voz.py, puerto 8777). Ni un byte de sonido sale de tu
 * computadora: esta es la misma promesa que los ojos (E4) y el cerebro
 * local (E5a).
 *
 * Este módulo es la parte PURA y testeable:
 *  - hablar con el servidor local (salud / transcribir), fetch inyectable;
 *  - detectar la palabra de activación («Marionett» y sus variantes,
 *    porque Whisper escribe «marioneta», «mario net»…);
 *  - la máquina de estados pasivo → atenta (15 s) → atender;
 *  - filtrar las ALUCINACIONES clásicas de Whisper con silencio
 *    («Subtítulos realizados por…», «Gracias.»);
 *  - entender las órdenes de chat («activa la voz», «apaga la voz»…).
 */
'use strict';

const PUERTO_DEF = 8777;
const VENTANA_ATENTA_MS = 15000;

/* ------------------------------------------------------------------ */
/* Texto                                                               */
/* ------------------------------------------------------------------ */

function normalizar(t) {
    return String(t || '').toLowerCase()
        .replace(/[áà]/g, 'a').replace(/[éè]/g, 'e').replace(/[íì]/g, 'i')
        .replace(/[óò]/g, 'o').replace(/[úù]/g, 'u')
        .replace(/[¿?¡!.,;:]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Frases que Whisper INVENTA cuando solo hay silencio o ruido. */
const FANTASMAS = [
    /^subtitulos (realizados|creados) por/,
    /amara\.org/,
    /^gracias( por ver)?$/,
    /^suscribete( al canal)?$/,
    /^(eh|mmm|ah|uh|hmm)$/,
    /^¡?musica!?$/
];

function esFantasma(texto) {
    const t = normalizar(texto);
    if (!t) return true;
    return FANTASMAS.some((rx) => rx.test(t));
}

/**
 * ¿El texto llama a Marionett? Whisper transcribe el nombre de mil
 * formas: marionett, marioneta, marionet, mario net, marionete…
 * Devuelve { llamada, resto } — resto = lo dicho DESPUÉS del nombre
 * («marionett limpia el disco» → «limpia el disco»).
 */
function detectarLlamado(texto) {
    const t = normalizar(texto);
    const rx = /\b(?:oye |hola |ok )?(marionet+[ae]?s?|mario\s?net+[ae]?)\b/;
    const m = rx.exec(t);
    if (!m) return { llamada: false, resto: '' };
    const resto = t.slice(m.index + m[0].length).replace(/^[\s,]+/, '').trim();
    return { llamada: true, resto };
}

/* ------------------------------------------------------------------ */
/* Máquina de estados del oído                                         */
/* ------------------------------------------------------------------ */

/**
 * @param {string} texto   transcripción recibida.
 * @param {{modo:string, hasta?:number}} estado  {modo:'pasivo'} o {modo:'atenta', hasta}.
 * @param {number} ahoraMs reloj inyectado.
 * @param {string} [vozModo] 'auto' (default, con llamado) | 'manual' (C7:
 *   solo se graba tras pulsar el micro, así TODO lo oído está dirigido a
 *   ella — lección de AnataSekai: en su modo manual no hace falta el
 *   nombre; su modo automático es el único que no deja interrumpir).
 * @returns {{accion:'ignorar'|'despertar'|'atender', orden?:string, estado:object}}
 */
function procesarTranscripcion(texto, estado, ahoraMs, vozModo) {
    const e = estado && estado.modo ? estado : { modo: 'pasivo' };
    if (esFantasma(texto)) return { accion: 'ignorar', estado: e };

    // C7: modo manual → lo que llegue se atiende directo (el usuario solo
    // grabó con el botón en la mano). La ventana de atención no aplica.
    if (vozModo === 'manual') {
        return { accion: 'atender', orden: normalizar(texto), estado: { modo: 'pasivo' } };
    }

    const { llamada, resto } = detectarLlamado(texto);
    if (llamada) {
        if (resto.length >= 3) {
            return { accion: 'atender', orden: resto, estado: { modo: 'pasivo' } };
        }
        return { accion: 'despertar', estado: { modo: 'atenta', hasta: ahoraMs + VENTANA_ATENTA_MS } };
    }
    if (e.modo === 'atenta' && ahoraMs <= e.hasta) {
        return { accion: 'atender', orden: normalizar(texto), estado: { modo: 'pasivo' } };
    }
    return { accion: 'ignorar', estado: { modo: 'pasivo' } };
}

/* ------------------------------------------------------------------ */
/* Órdenes de chat sobre la voz                                        */
/* ------------------------------------------------------------------ */

/** → 'activar' | 'desactivar' | 'estado' | null */
function interpretarOrdenVoz(texto) {
    const t0 = normalizar(texto);
    if (/^(repara|arregla|cura) (el |tu |mi )?(oido|microfono|micro|voz)$/.test(t0)) return 'reparar';
    if (/^(que |cuales )?(piezas|versiones) (tiene|hay en|de) (tu |mi |el )?(oido|voz|microfono|micro)\??$/.test(t0)) return 'piezas';
    const t = normalizar(texto);
    if (/^(activa|enciende|prende|despierta) (la |el |tu |tus )?(voz|microfono|oido|oidos|escucha)$/.test(t) ||
        /^escuchame$/.test(t)) return 'activar';
    if (/^(desactiva|apaga|duerme|silencia) (la |el |tu |tus )?(voz|microfono|oido|oidos|escucha)$/.test(t) ||
        /^deja de escuchar(me)?$/.test(t)) return 'desactivar';
    if (/^(estado de (la|tu) voz|me escuchas|tienes oidos)$/.test(t)) return 'estado';
    // C7: modo del micrófono (manual = botón; automático = VAD + nombre).
    if (/^(modo (del |de |tu )?)?(mic|microfono|voz|oido) (a )?manual$/.test(t) || /^mic manual$/.test(t)) return 'modomanual';
    if (/^(modo (del |de |tu )?)?(mic|microfono|voz|oido) (a )?automatico$/.test(t) || /^mic automatico$/.test(t)) return 'modauto';
    if (/^(prueba|proba|testea) (el |la |tu )?(microfono|micro|voz|oido)$/.test(t)) return 'probar';
    return null;
}

/* ------------------------------------------------------------------ */
/* Servidor local (fetch inyectable)                                   */
/* ------------------------------------------------------------------ */

function baseUrl(config) {
    return 'http://127.0.0.1:' + ((config && config.vozPuerto) || PUERTO_DEF);
}

/** → { vivo, listo, dispositivo, modelo } (nunca lanza). */
async function salud(config, fetchImpl) {
    const hacerFetch = fetchImpl || fetch;
    try {
        const r = await hacerFetch(baseUrl(config) + '/salud', { signal: AbortSignal.timeout(3000) });
        if (!r.ok) return { vivo: false, listo: false, dispositivo: '', modelo: '' };
        const j = await r.json();
        return {
            vivo: true,
            listo: !!j.listo,
            dispositivo: j.dispositivo || '',
            modelo: j.modelo || ''
        };
    } catch (_e) {
        return { vivo: false, listo: false, dispositivo: '', modelo: '' };
    }
}

/** → { ok, texto, demoraMs } (nunca lanza). */
async function transcribir(config, audioBase64, formato, fetchImpl) {
    const hacerFetch = fetchImpl || fetch;
    try {
        const r = await hacerFetch(baseUrl(config) + '/transcribir', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audio_base64: audioBase64, formato: formato || 'webm' }),
            signal: AbortSignal.timeout(30000)
        });
        if (!r.ok) {
            let detalle = 'HTTP ' + r.status;
            try {
                const je = await r.json();
                if (je && je.error) detalle = String(je.error);
            } catch (_e) { /* cuerpo no-JSON: queda el HTTP */ }
            return { ok: false, texto: '', demoraMs: 0, error: detalle };
        }
        const j = await r.json();
        if (!j.ok) return { ok: false, texto: '', demoraMs: 0, error: String(j.error || 'el servidor dijo ok:false') };
        return { ok: true, texto: String(j.texto || ''), demoraMs: j.demora_ms || 0 };
    } catch (e) {
        return { ok: false, texto: '', demoraMs: 0, error: String((e && e.message) || e) };
    }
}

/**
 * E6c Editora: audio → segmentos CON TIEMPOS para el .srt.
 * Timeout de 10 minutos: un video largo en CPU se toma su tiempo y aquí
 * nadie espera en vivo (el aviso llega por burbuja).
 */
async function subtitular(config, audioBase64, formato, fetchImpl) {
    const hacerFetch = fetchImpl || fetch;
    try {
        const r = await hacerFetch(baseUrl(config) + '/subtitular', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audio_base64: audioBase64, formato: formato || 'wav' }),
            signal: AbortSignal.timeout(600000)
        });
        if (!r.ok) {
            let detalle = 'HTTP ' + r.status;
            try {
                const je = await r.json();
                if (je && je.error) detalle = String(je.error);
            } catch (_e) { /* cuerpo no-JSON: queda el HTTP */ }
            return { ok: false, segmentos: [], error: detalle };
        }
        const j = await r.json();
        if (!j.ok) return { ok: false, segmentos: [], error: String(j.error || 'el servidor dijo ok:false') };
        return { ok: true, segmentos: j.segmentos || [], demoraMs: j.demora_ms || 0 };
    } catch (e) {
        return { ok: false, segmentos: [], error: String((e && e.message) || e) };
    }
}

module.exports = {
    PUERTO_DEF, VENTANA_ATENTA_MS, FANTASMAS,
    normalizar, esFantasma, detectarLlamado, procesarTranscripcion,
    interpretarOrdenVoz, salud, transcribir, subtitular, baseUrl
};
