/**
 * Órdenes programadas: el cron en lenguaje natural de Hermes, acotado a
 * nuestras órdenes deterministas (HERMES_IDEAS §2.3).
 *
 *   «cada noche a las 10 ordena mis descargas»
 *   «todos los días a las 8 am ordena mis archivos»
 *
 * Cada tarea corre con contexto fresco (sin arrastrar el chat), dispara a
 * lo sumo una vez al día y persiste en <dirDatos>/operadora/programadas.json.
 */
'use strict';

const fs = require('fs');
const path = require('path');

function normalizar(texto) {
    return String(texto || '').toLowerCase()
        .replace(/[áà]/g, 'a').replace(/[éè]/g, 'e').replace(/[íì]/g, 'i')
        .replace(/[óò]/g, 'o').replace(/[úù]/g, 'u').replace(/ñ/g, 'n')
        .replace(/[¿?¡!]/g, '').replace(/\s+/g, ' ').trim();
}

/**
 * Intenta leer una tarea programada del mensaje (puro, testeable).
 * @returns {null|{horaMin:number, orden:string, descripcionHora:string}}
 */
function parsear(texto) {
    const t = normalizar(texto);
    const m = /^(?:cada|todas? las?|todos los)\s+(dia|dias|noche|noches|manana|mananas|tarde|tardes)\s+a\s+las?\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s+(.+)$/.exec(t);
    if (!m) return null;

    const periodo = m[1];
    let hora = parseInt(m[2], 10);
    const minuto = m[3] ? parseInt(m[3], 10) : 0;
    const sufijo = m[4] || '';
    if (hora > 23 || minuto > 59) return null;

    // am/pm explícito manda; si no, el período desambigua: noche/tarde → pm.
    if (sufijo === 'pm' && hora < 12) hora += 12;
    else if (sufijo === 'am' && hora === 12) hora = 0;
    else if (!sufijo && hora <= 11 && /^(noche|tarde)/.test(periodo)) hora += 12;

    const orden = m[5].trim();
    if (orden.length < 4) return null;

    const hh = String(hora).padStart(2, '0'), mm = String(minuto).padStart(2, '0');
    return { horaMin: hora * 60 + minuto, orden, descripcionHora: hh + ':' + mm };
}

/* ------------------------------------------------------------------ */
/* Persistencia                                                        */
/* ------------------------------------------------------------------ */

function rutaTareas(dirDatos) {
    return path.join(dirDatos, 'operadora', 'programadas.json');
}

function listar(dirDatos) {
    try { return JSON.parse(fs.readFileSync(rutaTareas(dirDatos), 'utf8')) || []; }
    catch (_e) { return []; }
}

function escribir(dirDatos, tareas) {
    const ruta = rutaTareas(dirDatos);
    fs.mkdirSync(path.dirname(ruta), { recursive: true });
    fs.writeFileSync(ruta, JSON.stringify(tareas, null, 2) + '\n', 'utf8');
}

function agregar(dirDatos, tarea, ahoraMs) {
    const tareas = listar(dirDatos);
    const id = tareas.reduce((mx, t) => Math.max(mx, t.id || 0), 0) + 1;
    tareas.push({ id, horaMin: tarea.horaMin, orden: tarea.orden, creadaMs: ahoraMs, ultimoDia: '' });
    escribir(dirDatos, tareas);
    return id;
}

/** Cancela por número o por texto contenido en la orden. Devuelve cuántas. */
function cancelar(dirDatos, criterio) {
    const tareas = listar(dirDatos);
    const n = parseInt(criterio, 10);
    const aguja = normalizar(criterio);
    const vivas = tareas.filter((t) =>
        Number.isFinite(n) && String(n) === String(criterio).trim()
            ? t.id !== n
            : !normalizar(t.orden).includes(aguja));
    if (vivas.length === tareas.length) return 0;
    escribir(dirDatos, vivas);
    return tareas.length - vivas.length;
}

/* ------------------------------------------------------------------ */
/* Disparo                                                             */
/* ------------------------------------------------------------------ */

function diaDe(ahoraMs) {
    const f = new Date(ahoraMs);
    return f.getFullYear() + '-' + String(f.getMonth() + 1).padStart(2, '0') + '-' +
           String(f.getDate()).padStart(2, '0');
}

/**
 * ¿Toca disparar esta tarea? (puro): la hora del día ya pasó, y hoy aún no
 * se disparó. Ventana generosa: cualquier momento DESPUÉS de la hora, el
 * mismo día (si la PC estaba apagada a las 10, corre al prenderla).
 */
function tocaDisparar(tarea, ahoraMs) {
    const f = new Date(ahoraMs);
    const minutosDeHoy = f.getHours() * 60 + f.getMinutes();
    return minutosDeHoy >= tarea.horaMin && tarea.ultimoDia !== diaDe(ahoraMs);
}

/** Tareas que tocan ahora; las marca como disparadas hoy y las devuelve. */
function reclamarVencidas(dirDatos, ahoraMs) {
    const tareas = listar(dirDatos);
    const vencidas = tareas.filter((t) => tocaDisparar(t, ahoraMs));
    if (!vencidas.length) return [];
    for (const t of vencidas) t.ultimoDia = diaDe(ahoraMs);
    escribir(dirDatos, tareas);
    return vencidas;
}

function hhmm(horaMin) {
    return String(Math.floor(horaMin / 60)).padStart(2, '0') + ':' +
           String(horaMin % 60).padStart(2, '0');
}

/** Texto legible de las tareas. */
function describir(dirDatos) {
    const tareas = listar(dirDatos);
    if (!tareas.length) {
        return 'No tengo tareas programadas. Dime «cada noche a las 10 ordena mis descargas» y lo agendo.';
    }
    return 'Mis tareas programadas:\n' + tareas.map((t) =>
        '• [' + t.id + '] todos los días a las ' + hhmm(t.horaMin) + ' → «' + t.orden + '»'
    ).join('\n') + '\n«Cancela la tarea N» la elimina.';
}

module.exports = { parsear, listar, agregar, cancelar, tocaDisparar, reclamarVencidas, describir, diaDe };
