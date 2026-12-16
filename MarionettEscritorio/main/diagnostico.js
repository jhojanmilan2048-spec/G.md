/**
 * E17 — CONSOLA DE DIAGNÓSTICO: la terminal de errores.
 *
 * El usuario reporta «muchas funciones dan errores» y antes no había
 * dónde verlos: los relojes se tragaban las excepciones con comentarios
 * tipo «un latido fallido no es noticia». Este módulo guarda TODO en un
 * anillo de últimos500 registros y lo expone en una ventana aparte con
 * su propio icono de bandeja.
 *
 * Puro y testeable: registrar/leer/resumen/limpiar no tocan Electron.
 * La suscripción a eventos globales vive en main.js.
 */
'use strict';

const TOPE = 500;          // anillo: últimos N registros
const DEDUPE_MS = 2000;    // mismo fallo en2 s =1 entrada con contador
const MENSAJE_TOPE = 500;  // caracteres por mensaje
const DETALLE_TOPE = 1500; // caracteres por detalle (stack)

let entradas = [];         // cronológico: [0] = la más vieja
const oyentes = [];        // LOGCAT: callbacks en vivo (main → ventana)

/** Limpia cualquier texto: control, basura y emojis; tope duro. */
function limpiarTexto(s, tope) {
    let t = String(s == null ? '' : s)
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ')
        .replace(/\p{Extended_Pictographic}/gu, '')
        .replace(/\s+/g, ' ')
        .trim();
    if (t.length > tope) t = t.slice(0, tope - 1) + '…';
    return t;
}

/**
 * Registra un fallo. Dedupe: si el MISMO área+mensaje llega dentro de
 * DEDUPE_MS, sube el contador en la entrada existente (una tormenta de
 * errores iguales no llena la terminal de ruido).
 */
function notificar(entrada) {
    for (const fn of oyentes) {
        try { fn(entrada); } catch (_e) { /* un oyente roto no apaga el log */ }
    }
}

/** LOGCAT en tiempo real: se suscribe quien quiera ver cada línea al nacer. */
function alRegistrar(fn) {
    if (typeof fn === 'function') oyentes.push(fn);
}

/**
 * Nivel estilo logcat: 'E' error (defecto), 'W' aviso, 'I' info.
 * Cualquier otra cosa se normaliza a 'E'.
 */
function normalizarNivel(n) {
    const s = String(n || '').toUpperCase();
    return s === 'I' || s === 'W' ? s : 'E';
}

function reg(area, mensaje, detalle, nivel) {
    const a = limpiarTexto(area, 40) || 'general';
    const m = limpiarTexto(mensaje, MENSAJE_TOPE) || '(sin mensaje)';
    const d = detalle == null ? '' : limpiarTexto(detalle, DETALLE_TOPE);
    const n = normalizarNivel(nivel);
    const ahora = Date.now();
    const ultima = entradas[entradas.length - 1];
    if (ultima && ultima.area === a && ultima.mensaje === m &&
            ahora - ultima.ms < DEDUPE_MS) {
        ultima.veces += 1;
        ultima.ms = ahora;
        if (d && !ultima.detalle) ultima.detalle = d;
        notificar(ultima);
        return ultima;
    }
    const entrada = { ms: ahora, area: a, mensaje: m, detalle: d, veces: 1, nivel: n };
    entradas.push(entrada);
    if (entradas.length > TOPE) entradas = entradas.slice(-TOPE);
    notificar(entrada);
    return entrada;
}

/** Copia cronológica de las entradas (la UI las revierte). */
function leer() { return entradas.map((e) => ({ ...e })); }

/** «Qué está fallando»: conteos por área, de más a menos. */
function resumen() {
    const porArea = new Map();
    for (const e of entradas) {
        const r = porArea.get(e.area) || { area: e.area, veces: 0, ultimaMs: 0 };
        r.veces += e.veces;
        r.ultimaMs = Math.max(r.ultimaMs, e.ms);
        porArea.set(e.area, r);
    }
    return [...porArea.values()].sort((x, y) =>
        (y.veces - x.veces) || (y.ultimaMs - x.ultimaMs));
}

function limpiar() { entradas = []; }

/** Cuántas veces ha fallado un área en lo que queda en el anillo. */
function contar(area) {
    const a = limpiarTexto(area, 40);
    return entradas.reduce((n, e) => n + (e.area === a ? e.veces : 0), 0);
}

/** Solo para pruebas: arranque limpio. */
function _reiniciar() { entradas = []; }

module.exports = { reg, leer, resumen, limpiar, contar, limpiarTexto, alRegistrar,
    normalizarNivel, _reiniciar, TOPE, DEDUPE_MS };
