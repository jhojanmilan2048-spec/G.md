/**
 * Recetas: el learning loop de Hermes a nuestra escala (HERMES_IDEAS §2.2).
 * Un flujo confirmado se graba como pasos deterministas y se repite por
 * nombre SIN LLM: gratis, instantáneo y reproducible.
 *
 * Toda receta nueva nace EN CUARENTENA y solo corre tras «aprueba la
 * receta X» (el write-approval gate de Hermes). Nada se borra solo.
 *
 * Persistencia: <dirDatos>/operadora/recetas/<nombre>.json
 */
'use strict';

const fs = require('fs');
const path = require('path');

function normalizarNombre(nombre) {
    return String(nombre || '').toLowerCase()
        .replace(/[áà]/g, 'a').replace(/[éè]/g, 'e').replace(/[íì]/g, 'i')
        .replace(/[óò]/g, 'o').replace(/[úù]/g, 'u').replace(/ñ/g, 'n')
        .replace(/[^a-z0-9 ]/g, '').trim().replace(/\s+/g, '-').slice(0, 60);
}

function dirRecetas(dirDatos) {
    return path.join(dirDatos, 'operadora', 'recetas');
}

function rutaDe(dirDatos, nombre) {
    return path.join(dirRecetas(dirDatos), normalizarNombre(nombre) + '.json');
}

/** Guarda una receta nueva (estado: cuarentena). */
function guardar(dirDatos, nombre, pasos, ahoraMs) {
    const id = normalizarNombre(nombre);
    if (!id) return { ok: false, motivo: 'nombre vacío' };
    if (!Array.isArray(pasos) || !pasos.length) return { ok: false, motivo: 'sin pasos' };
    fs.mkdirSync(dirRecetas(dirDatos), { recursive: true });
    const receta = { nombre: String(nombre).trim(), id, estado: 'cuarentena', pasos, creadaMs: ahoraMs };
    fs.writeFileSync(rutaDe(dirDatos, nombre), JSON.stringify(receta, null, 2) + '\n', 'utf8');
    return { ok: true, receta };
}

function obtener(dirDatos, nombre) {
    try {
        return JSON.parse(fs.readFileSync(rutaDe(dirDatos, nombre), 'utf8'));
    } catch (_e) { return null; }
}

/** Saca una receta de cuarentena. */
function aprobar(dirDatos, nombre) {
    const receta = obtener(dirDatos, nombre);
    if (!receta) return null;
    receta.estado = 'activa';
    fs.writeFileSync(rutaDe(dirDatos, nombre), JSON.stringify(receta, null, 2) + '\n', 'utf8');
    return receta;
}

function listar(dirDatos) {
    let nombres = [];
    try { nombres = fs.readdirSync(dirRecetas(dirDatos)).filter((n) => n.endsWith('.json')); }
    catch (_e) { return []; }
    const recetas = [];
    for (const n of nombres) {
        try { recetas.push(JSON.parse(fs.readFileSync(path.join(dirRecetas(dirDatos), n), 'utf8'))); }
        catch (_e) { /* archivo roto: se ignora, no se borra */ }
    }
    return recetas.sort((a, b) => a.id.localeCompare(b.id));
}

module.exports = { guardar, obtener, aprobar, listar, normalizarNombre };
