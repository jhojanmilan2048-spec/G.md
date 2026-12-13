/**
 * Bitácora de la Operadora: cada acción sobre apps/ventanas queda apuntada
 * (mismo patrón ganador del diario del Ordenador: TSV plano, append, legible
 * con cualquier cosa). «¿Qué hiciste mientras no estaba?» se responde desde
 * aquí, no desde la memoria del LLM.
 */
'use strict';

const fs = require('fs');
const path = require('path');

function rutaBitacora(dirDatos) {
    return path.join(dirDatos, 'operadora', 'bitacora.tsv');
}

/** Apunta una acción: tipo (ABRIR/CERRAR/MOVER/…), objetivo y detalle. */
function apuntar(dirDatos, tipo, objetivo, detalle, ahoraMs) {
    const ruta = rutaBitacora(dirDatos);
    fs.mkdirSync(path.dirname(ruta), { recursive: true });
    const limpiar = (s) => String(s || '').replace(/[\t\n\r]/g, ' ');
    fs.appendFileSync(ruta,
        [ahoraMs, limpiar(tipo), limpiar(objetivo), limpiar(detalle)].join('\t') + '\n', 'utf8');
}

/** Entradas desde `desdeMs` (más recientes primero). */
function leerDesde(dirDatos, desdeMs) {
    let crudo = '';
    try { crudo = fs.readFileSync(rutaBitacora(dirDatos), 'utf8'); } catch (_e) { return []; }
    const entradas = [];
    for (const linea of crudo.split('\n')) {
        const partes = linea.split('\t');
        if (partes.length < 3) continue;
        const ms = parseInt(partes[0], 10);
        if (!Number.isFinite(ms) || ms < desdeMs) continue;
        entradas.push({ ms, tipo: partes[1], objetivo: partes[2], detalle: partes[3] || '' });
    }
    return entradas.reverse();
}

/** Texto legible de lo hecho (puro, testeable). */
function formatear(entradas, tope) {
    const VERBOS = {
        ABRIR: 'abrí', CERRAR: 'cerré', MOVER: 'moví', MAXIMIZAR: 'maximicé',
        MINIMIZAR: 'minimicé', RECETA: 'ejecuté la receta', TAREA: 'corrí la tarea programada'
    };
    const lineas = [];
    for (const e of entradas.slice(0, tope || 12)) {
        const f = new Date(e.ms);
        const hh = String(f.getHours()).padStart(2, '0');
        const mm = String(f.getMinutes()).padStart(2, '0');
        const verbo = VERBOS[e.tipo] || e.tipo.toLowerCase();
        lineas.push('• ' + hh + ':' + mm + ' — ' + verbo + ' ' + e.objetivo +
            (e.detalle && e.detalle !== e.objetivo ? ' (' + e.detalle + ')' : ''));
    }
    return lineas.join('\n');
}

/** Relato de hoy para el chat. */
function relatar(dirDatos, ahoraMs) {
    const hoy = new Date(ahoraMs);
    const medianoche = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()).getTime();
    const entradas = leerDesde(dirDatos, medianoche);
    if (!entradas.length) return 'Hoy no he tocado ninguna ventana ni app. Todo lo que hago queda en mi bitácora.';
    return 'Esto hice hoy (lo más reciente primero):\n' + formatear(entradas) +
           (entradas.length > 12 ? '\n…y ' + (entradas.length - 12) + ' acciones más.' : '');
}

module.exports = { apuntar, leerDesde, formatear, relatar };
