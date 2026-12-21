/**
 * Allowlist aprendida (el «/approve always» de Hermes a nuestra manera):
 * cuando pido confirmación y respondes «siempre», esa CLASE de acción no
 * vuelve a preguntar; «nunca» la bloquea. Se consulta ANTES de cualquier
 * LLM (capa determinista) y se edita por chat.
 *
 * Persistencia: <dirDatos>/operadora/permisos.json
 */
'use strict';

const fs = require('fs');
const path = require('path');

const CLASES = Object.freeze({
    ABRIR_APP: 'abrir aplicaciones',
    CERRAR_APP: 'cerrar ventanas',
    MOVER_VENTANA: 'mover y organizar ventanas',
    TECLADO: 'teclear, pulsar teclas y desplazar (manos directas)',
    RECETA: 'ejecutar recetas',
    MISION: 'misiones con ojos (mouse y teclado reales)',
    ESCRIBIR_ARCHIVO: 'escribir y borrar archivos'
});

/** Veredicto por defecto cuando el dueño nunca opino (P5): cerrado. */
const DEFAULTS = Object.freeze({ ESCRIBIR_ARCHIVO: 'nunca' });

function rutaPermisos(dirDatos) {
    return path.join(dirDatos, 'operadora', 'permisos.json');
}

function leerTodos(dirDatos) {
    try {
        return JSON.parse(fs.readFileSync(rutaPermisos(dirDatos), 'utf8')) || {};
    } catch (_e) { return {}; }
}

/** Veredicto para una clase: 'preguntar' (defecto) | 'siempre' | 'nunca'. */
function decidir(dirDatos, clase) {
    // A4: lookup de prototipo: DEFAULTS['__proto__'] devolvía Object.prototype
    // (truthy) en vez del veredicto por defecto 'preguntar'.
    const todos = leerTodos(dirDatos);
    const v = Object.hasOwn(todos, clase) ? todos[clase] : undefined;
    if (v === 'siempre' || v === 'nunca') return v;
    const d = Object.hasOwn(DEFAULTS, clase) ? DEFAULTS[clase] : undefined;
    return d || 'preguntar';
}

function registrar(dirDatos, clase, veredicto) {
    if (!Object.hasOwn(CLASES, clase)) return false;
    if (!['siempre', 'nunca', 'preguntar'].includes(veredicto)) return false;
    const todos = leerTodos(dirDatos);
    if (veredicto === 'preguntar') delete todos[clase];
    else todos[clase] = veredicto;
    const ruta = rutaPermisos(dirDatos);
    fs.mkdirSync(path.dirname(ruta), { recursive: true });
    fs.writeFileSync(ruta, JSON.stringify(todos, null, 2) + '\n', 'utf8');
    return true;
}

/** Texto legible del estado de permisos. */
function describir(dirDatos) {
    const todos = leerTodos(dirDatos);
    const lineas = Object.entries(CLASES).map(([clase, nombre]) => {
        const veredicto = decidir(dirDatos, clase); // respeta DEFAULTS (P5)
        const v = veredicto === 'siempre' ? 'siempre (sin preguntar)'
                : veredicto === 'nunca' ? 'NUNCA (bloqueado)'
                : 'preguntar cada vez';
        return '• ' + nombre + ': ' + v;
    });
    return 'Mis permisos contigo:\n' + lineas.join('\n') +
           '\nCuando te pida confirmación, responde «siempre» o «nunca» para cambiarlos.';
}

module.exports = { CLASES, decidir, registrar, describir };
