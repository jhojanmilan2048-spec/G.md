/**
 * BARRIDO UNIVERSAL: carga TODOS los módulos de main/ (con Electron
 * emulado) y llama cada exportación con una batería de entradas
 * hostiles. Reporta CADA lanzamiento — es el cazador de bugs; el test
 * en pruebas/universal.test.mjs congela lo triado.
 *
 * Uso: node herramientas/barrido-universal.js [--ruidoso]
 */
'use strict';
const Module = require('module');
const fs = require('fs');
const path = require('path');
const os = require('os');

//1. Aislar escrituras: todo lo que cree archivos, a un tmp
const dirTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'barrido-'));
process.chdir(dirTmp);

//2. Electron emulado para los pocos módulos que lo requieren
const rutaMock = path.join(__dirname, 'electron-mock.js');
const cargaOriginal = Module._load;
Module._load = function (request, ...resto) {
    if (request === 'electron') return cargaOriginal.call(this, rutaMock, ...resto);
    return cargaOriginal.call(this, request, ...resto);
};

const raiz = path.join(__dirname, '..', 'main');
const EXCLUIR = new Set(['main.js']);   // main.js se ejercita en arranque-simulado

function listarJs(dir, fuera = []) {
    for (const nombre of fs.readdirSync(dir)) {
        const ruta = path.join(dir, nombre);
        const st = fs.statSync(ruta);
        if (st.isDirectory()) listarJs(ruta, fuera);
        else if (nombre.endsWith('.js')) fuera.push(ruta);
    }
    return fuera;
}

const BATERIA = [
    undefined, null, false, true, 0, -1, NaN, Infinity, '',
    'x', 'x'.repeat(50000), 'SELECT1; DROP', '\u0000\u001b[31m',
    {}, [], { toString: () => { throw new Error('toString hostil'); } },
    () => {}, () => { throw new Error('función hostil'); }
];

const hallazgos = [];
const ruidoso = process.argv.includes('--ruidoso');
let funcionesProbadas = 0;
let modulosCargados = 0;
let modulosRotos = [];

(async () => {
    for (const ruta of listarJs(raiz)) {
        const rel = path.relative(raiz, ruta);
        if (EXCLUIR.has(rel)) continue;
        let mod;
        try {
            mod = require(ruta);
            modulosCargados++;
        } catch (e) {
            modulosRotos.push(rel + ' → ' + (e.message || e));
            continue;
        }
        if (!mod || typeof mod !== 'object') continue;
        for (const [nombre, fn] of Object.entries(mod)) {
            if (typeof fn !== 'function') continue;
            if (typeof fn === 'function' && fn.toString().startsWith('class ')) continue;
            funcionesProbadas++;
            if (ruidoso) process.stdout.write('  .. ' + rel + '::' + nombre + '\n');
            for (const arg of BATERIA) {
                try {
                    const r = fn(arg);
                    if (r && typeof r.then === 'function') {
                        // promesa: no debe rechazar jamás
                        r.then(null, (e) => {
                            hallazgos.push({
                                modulo: rel, fn: nombre,
                                arg: describe(arg),
                                tipo: 'promesa-rechazada',
                                error: String((e && e.message) || e).slice(0, 200)
                            });
                        });
                    }
                } catch (e) {
                    // Solo cuenta como hallazgo si ES un error nuestro:
                    // TypeError/ReferenceError por entradas hostiles = bug defensivo.
                    hallazgos.push({
                        modulo: rel, fn: nombre,
                        arg: describe(arg),
                        tipo: (e && e.constructor && e.constructor.name) || 'Error',
                        error: String((e && e.message) || e).slice(0, 200)
                    });
                }
            }
            // también con TODOS los argumentos hostiles a la vez
            try {
                const r = fn(...BATERIA);
                if (r && typeof r.then === 'function') r.then(null, () => { });
            } catch (e) {
                hallazgos.push({
                    modulo: rel, fn: nombre, arg: 'TODOS',
                    tipo: (e && e.constructor && e.constructor.name) || 'Error',
                    error: String((e && e.message) || e).slice(0, 200)
                });
            }
        }
    }

    // ---- reporte ----
    console.log('módulos cargados:', modulosCargados, '| rotos:', modulosRotos.length);
    for (const r of modulosRotos) console.log('  MODULO ROTO:', r);
    console.log('funciones probadas:', funcionesProbadas);
    console.log('lanzamientos hostiles:', hallazgos.length);

    // agrupar por módulo.función
    const porFn = new Map();
    for (const h of hallazgos) {
        const k = h.modulo + '::' + h.fn;
        if (!porFn.has(k)) porFn.set(k, []);
        porFn.get(k).push(h);
    }
    const orden = [...porFn.entries()].sort((a, b) => b[1].length - a[1].length);
    for (const [k, lista] of orden) {
        console.log('\n' + k + '  (' + lista.length + ' lanzamientos)');
        if (ruidoso) {
            for (const h of lista.slice(0, 30)) {
                console.log('   [' + h.tipo + '] arg=' + h.arg + ' → ' + h.error);
            }
        } else {
            const muestra = lista.slice(0, 3);
            for (const h of muestra) {
                console.log('   [' + h.tipo + '] arg=' + h.arg + ' → ' + h.error);
            }
            if (lista.length > 3) console.log('   … +' + (lista.length - 3) + ' más (--ruidoso)');
        }
    }
    process.exit(0);
})().catch((e) => { console.log('BARRIDO ROTO:', e.stack); process.exit(1); });

function describe(a) {
    try {
        if (a === undefined) return 'undefined';
        if (a === null) return 'null';
        if (typeof a === 'string') return a.length > 12 ? "'x*'" + a.length : JSON.stringify(a);
        if (typeof a === 'function') return 'fn()';
        if (typeof a === 'object') {
            if (Array.isArray(a)) return '[]';
            // el objeto hostil tiene toString que lanza: jamás lo llamamos
            const claves = Object.keys(a);
            if (a.constructor && a.constructor.name === 'Object' && claves.length === 0) return '{}';
            if (a.constructor && a.constructor.name === 'Object' && 'toString' in a) return 'obj-hostil';
            return 'obj:' + (a.constructor && a.constructor.name);
        }
        return String(a);
    } catch (_e) { return 'hostil'; }
}
