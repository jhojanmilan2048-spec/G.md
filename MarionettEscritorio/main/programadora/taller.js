/**
 * El TALLER: la carpeta jaula de la Programadora y la ejecución vigilada.
 *  - Todo proyecto vive en <dirDatos>/taller/<nombre>-<fecha>/
 *  - Solo se ejecutan node y python, con cwd en la jaula, 60 s de tope
 *    y salida acotada. Nada se escribe fuera de la jaula (doble candado:
 *    rutaSegura en el plan + verificación del destino aquí).
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

/** Escribe los archivos del plan en una jaula nueva. {ok, carpeta}. */
function escribir(dirDatos, nombre, archivos) {
    try {
        const sello = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
        const carpeta = path.join(dirDatos, 'taller', nombre + '-' + sello);
        const raiz = path.resolve(carpeta) + path.sep;
        for (const a of archivos) {
            const destino = path.resolve(path.join(carpeta, a.ruta));
            if (!destino.startsWith(raiz.slice(0, -1))) {
                return { ok: false, detalle: 'ruta fuera de la jaula: ' + a.ruta };
            }
            fs.mkdirSync(path.dirname(destino), { recursive: true });
            fs.writeFileSync(destino, a.contenido, 'utf8');
        }
        return { ok: true, carpeta };
    } catch (e) {
        return { ok: false, detalle: String(e.message || e).slice(0, 140) };
    }
}

/** Corre `node x.js` | `python x.py` DENTRO de la jaula. Nunca rechaza. */
function ejecutar(carpeta, orden) {
    return new Promise((resolver) => {
        const partes = String(orden || '').split(/\s+/);
        const interprete = partes.shift();
        const archivo = partes.join(' ');
        if (!['node', 'python'].includes(interprete) || !archivo) {
            return resolver({ ok: true, codigo: 1, stdout: '', stderr: 'orden no permitida: ' + orden });
        }
        execFile(interprete, [archivo], {
            cwd: carpeta, timeout: 60000, windowsHide: true, maxBuffer: 1024 * 1024
        }, (error, stdout, stderr) => resolver({
            ok: true,
            codigo: error ? (typeof error.code === 'number' ? error.code : 1) : 0,
            stdout: String(stdout || ''),
            stderr: String(stderr || '') +
                (error && error.killed ? '\n(tiempo agotado: 60 s — ¿se quedó esperando entrada?)' : '') +
                (error && !stderr && /ENOENT/.test(String(error.message)) ? '\n(no encuentro «' + interprete + '» en esta PC)' : '')
        }));
    });
}

/* ------------- memoria de errores (lecciones entre encargos) ------------- */

const MAX_LECCIONES = 30;

function rutaMemoria(dirDatos) {
    return path.join(dirDatos, 'taller', 'memoria-errores.json');
}

/** Lecciones aprendidas (máx 30, las más viejas se van). */
function cargarMemoria(dirDatos) {
    try {
        const j = JSON.parse(fs.readFileSync(rutaMemoria(dirDatos), 'utf8'));
        return Array.isArray(j) ? j : [];
    } catch (_e) { return []; }
}

function guardarLeccion(dirDatos, leccion) {
    try {
        const lista = cargarMemoria(dirDatos);
        lista.push(Object.assign({ fecha: new Date().toISOString().slice(0, 10) }, leccion));
        while (lista.length > MAX_LECCIONES) lista.shift();
        fs.mkdirSync(path.dirname(rutaMemoria(dirDatos)), { recursive: true });
        fs.writeFileSync(rutaMemoria(dirDatos), JSON.stringify(lista, null, 1), 'utf8');
        return { ok: true };
    } catch (e) { return { ok: false, detalle: String(e.message || e).slice(0, 100) }; }
}

/** El reasoning trace del equipo, legible, dentro de la jaula. */
function escribirBitacora(carpeta, texto) {
    try {
        fs.writeFileSync(path.join(carpeta, '_bitacora.md'), texto, 'utf8');
        return { ok: true };
    } catch (e) { return { ok: false, detalle: String(e.message || e).slice(0, 100) }; }
}

module.exports = { escribir, ejecutar, cargarMemoria, guardarLeccion, escribirBitacora, MAX_LECCIONES };
