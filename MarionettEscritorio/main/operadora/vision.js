/**
 * Cliente de los OJOS: habla con el servidor local de OmniParser
 * (vision/servidor_vision.py) por HTTP en 127.0.0.1.
 *
 * La imagen viaja SOLO dentro de tu PC. Lo que luego ve Groq son los
 * TEXTOS de los elementos (descripciones y posiciones), nunca píxeles.
 */
'use strict';

/** ¿El servidor de visión está vivo? */
async function salud(puerto) {
    try {
        const r = await fetch('http://127.0.0.1:' + puerto + '/salud', { signal: AbortSignal.timeout(2000) });
        const j = await r.json();
        return j && j.ok ? { ok: true, dispositivo: j.dispositivo } : { ok: false };
    } catch (_e) { return { ok: false }; }
}

/** Captura PNG (Buffer) → elementos de pantalla. */
async function analizar(puerto, pngBuffer) {
    try {
        const r = await fetch('http://127.0.0.1:' + puerto + '/parse', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ png_base64: pngBuffer.toString('base64') }),
            signal: AbortSignal.timeout(90000)
        });
        const j = await r.json();
        if (!j || !j.ok) return { ok: false, error: (j && j.error) || 'respuesta inválida' };
        return { ok: true, elementos: j.elementos, ancho: j.ancho, alto: j.alto, ms: j.ms };
    } catch (e) {
        return { ok: false, error: String(e.message || e).slice(0, 160) };
    }
}

/* ------------------------------------------------------------------ */
/* Parte pura (testeable)                                              */
/* ------------------------------------------------------------------ */

/** Lista compacta de elementos para el prompt: «[id] descripción @ x,y». */
function compactarElementos(elementos, max) {
    return (elementos || []).slice(0, max || 60).map((e) =>
        '[' + e.id + '] ' + (e.descripcion || 'sin descripción') + ' @ ' + e.x + ',' + e.y
    ).join('\n');
}

function elementoPorId(elementos, id) {
    return (elementos || []).find((e) => e.id === id) || null;
}

function normalizar(s) {
    return String(s || '').toLowerCase()
        .replace(/[áà]/g, 'a').replace(/[éè]/g, 'e').replace(/[íì]/g, 'i')
        .replace(/[óò]/g, 'o').replace(/[úù]/g, 'u').replace(/\s+/g, ' ').trim();
}

/**
 * Busca el elemento cuya descripción más se parece a la buscada
 * (para repetir recetas de visión sin Groq). null si nada convence.
 */
function elementoPorDescripcion(elementos, descripcion) {
    const aguja = normalizar(descripcion);
    if (!aguja) return null;
    let mejor = null, mejorPuntos = 0;
    for (const e of elementos || []) {
        const d = normalizar(e.descripcion);
        if (!d) continue;
        let puntos = 0;
        if (d === aguja) puntos = 3;
        else if (d.includes(aguja) || aguja.includes(d)) puntos = 2;
        else {
            const palabras = aguja.split(' ').filter((p) => p.length > 2);
            const aciertos = palabras.filter((p) => d.includes(p)).length;
            if (palabras.length && aciertos / palabras.length >= 0.6) puntos = 1;
        }
        if (puntos > mejorPuntos) { mejorPuntos = puntos; mejor = e; }
    }
    return mejor;
}

module.exports = { salud, analizar, compactarElementos, elementoPorId, elementoPorDescripcion };
