/**
 * P13 (plan de mejora) — PROPOSICIÓN de recetas: «aprendizaje» con tu mano.
 *
 * Hermes convierte lo que funciona en skills; aquí el bucle es:
 *   1. observa secuencias ejecutadas con éxito desde el chat (sin origen:
 *      ni recetas ya guardadas ni tareas programadas — esas no cuentan);
 *   2. a la TERCERA vez idéntica en un día, ella PROPONE en voz alta
 *      (texto determinista, cero LLM): «¿la guardo como receta X?»;
 *   3. solo TÚ la escribes: «guárdala» → nace EN CUARENTENA en recetas.js
 *      (nunca se activa sola); «no la guardes» → se olvida.
 *
 * Reglas: máximo 2 propuestas por día; un día nuevo limpia contadores;
 * jamás borra ni escribe recetas sin tu frase. Determinismo: mismo estado
 * + mismos pasos = misma propuesta.
 *
 * Persistencia: <dirDatos>/operadora/propuestas.json
 */
'use strict';

const fs = require('fs');
const path = require('path');
const recetas = require('./recetas');
const interprete = require('./interprete');

const UMBRAL_REPETICIONES = 3; // veces idénticas antes de proponer
const TOPE_PROPUESTAS_DIA = 2; // propuestas como máximo por día

function rutaEstado(dirDatos) {
    return path.join(dirDatos, 'operadora', 'propuestas.json');
}

function leerEstado(dirDatos) {
    try { return JSON.parse(fs.readFileSync(rutaEstado(dirDatos), 'utf8')) || null; }
    catch (_e) { return null; }
}

function guardarEstado(dirDatos, estado) {
    fs.mkdirSync(path.dirname(rutaEstado(dirDatos)), { recursive: true });
    fs.writeFileSync(rutaEstado(dirDatos), JSON.stringify(estado, null, 2) + '\n', 'utf8');
}

function claveDia(ahoraMs) {
    const d = new Date(ahoraMs);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') +
        '-' + String(d.getDate()).padStart(2, '0');
}

function huella(pasos) {
    return JSON.stringify(pasos);
}

function estadoFresco(dirDatos, ahoraMs) {
    const dia = claveDia(ahoraMs);
    const est = leerEstado(dirDatos);
    if (est && est.dia === dia) return est;
    return { dia, huellas: {}, contador: 0, pendiente: null };
}

/** Nombre sugerido determinista a partir de los pasos (máx. 3). */
function sugerirNombre(pasos) {
    const bruto = pasos.slice(0, 3).map(interprete.describirPaso).join(' y ');
    return bruto.slice(0, 48);
}

/**
 * Observa una secuencia exitosa del chat. Devuelve el texto de PROPOSICIÓN
 * en el tercer hito del día (o null). No propone si ya hay una pendiente
 * o se agotó el cupo diario.
 */
function observar(dirDatos, pasos, ahoraMs) {
    if (!Array.isArray(pasos) || !pasos.length) return null;
    const est = estadoFresco(dirDatos, ahoraMs);
    const fp = huella(pasos);
    est.huellas[fp] = (est.huellas[fp] || 0) + 1;

    if (est.huellas[fp] !== UMBRAL_REPETICIONES || est.pendiente ||
        est.contador >= TOPE_PROPUESTAS_DIA) {
        guardarEstado(dirDatos, est);
        return null;
    }

    const nombre = sugerirNombre(pasos);
    est.pendiente = { nombre, pasos, fp, creadaMs: ahoraMs };
    est.contador += 1;
    guardarEstado(dirDatos, est);
    return 'Oye, esto ya lo has pedido ' + UMBRAL_REPETICIONES + ' veces hoy: ' +
        pasos.map(interprete.describirPaso).join(', ') + '. ' +
        '¿Lo guardo como receta «' + nombre + '»? Di «guárdala» y queda en CUARENTENA ' +
        '(la activas con «aprueba la receta ' + nombre + '»), o «no la guardes» y lo olvido.';
}

/** Estado de la propuesta pendiente (o null) — para tests y transparencia. */
function pendiente(dirDatos) {
    const est = leerEstado(dirDatos);
    return est && est.pendiente ? est.pendiente : null;
}

/**
 * Atiende TU respuesta a la propuesta. Devuelve el texto de confirmación o
 * null si esto no es asunto nuestro (sigue el pipeline del chat).
 */
function responder(dirDatos, textoNormalizado, ahoraMs) {
    const est = leerEstado(dirDatos);
    if (!est || !est.pendiente) return null;
    const t = String(textoNormalizado || '').trim();

    if (/^gu[áa]rdala$/.test(t) || /^si,? gu[áa]rdala$/.test(t)) {
        const p = est.pendiente;
        const r = recetas.guardar(dirDatos, p.nombre, p.pasos, ahoraMs || p.creadaMs);
        est.pendiente = null;
        guardarEstado(dirDatos, est);
        if (!r.ok) return 'No pude guardar la receta: ' + r.motivo + '.';
        return 'Receta «' + r.receta.nombre + '» guardada con ' + r.receta.pasos.length +
            ' paso(s), EN CUARENTENA. Dime «aprueba la receta ' + r.receta.nombre +
            '» cuando quieras que corra sola.';
    }
    if (/^no la guardes$/.test(t) || /^olv[íi]dala$/.test(t)) {
        est.pendiente = null;
        guardarEstado(dirDatos, est);
        return 'Entendido, la olvido. Si cambias de opinión, pídeme «guarda esto como …».';
    }
    return null;
}

module.exports = { observar, pendiente, responder, sugerirNombre,
    UMBRAL_REPETICIONES, TOPE_PROPUESTAS_DIA, _leerEstado: leerEstado };
