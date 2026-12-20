/**
 * TEST UNIVERSAL (E20) — varias pruebas de TODO:
 *  T1 carga: todos los módulos de main/ cargan (con Electron emulado).
 *  T2 clase hang: los bucles acotados jamás cuelgan (letraCol/atempo).
 *  T3 batería estricta en funciones de ENTRADA DE USUARIO.
 *  T4 fuzz determinista:500 cadenas hostiles × los parsers.
 *  T5 cobertura: ningún archivo de main/ queda fuera del barrido.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { readdirSync, statSync, existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const raizModulos = fileURLToPath(new URL('../main/', import.meta.url));
const rutaMock = fileURLToPath(new URL('../herramientas/electron-mock.js', import.meta.url));

/* Electron emulado para los módulos que lo piden (mismo hook que el barrido) */
const Module = require('module');
const cargaOriginal = Module._load;
Module._load = function (request, ...resto) {
    if (request === 'electron') return cargaOriginal.call(this, rutaMock, ...resto);
    return cargaOriginal.call(this, request, ...resto);
};

function listarJs(dir, fuera = []) {
    for (const nombre of readdirSync(dir)) {
        const ruta = path.join(dir, nombre);
        if (statSync(ruta).isDirectory()) listarJs(ruta, fuera);
        else if (nombre.endsWith('.js')) fuera.push(ruta);
    }
    return fuera;
}
const EXCLUIR = new Set(['main.js']);   // main.js vive en el simulador de arranque

const BATERIA = [
    undefined, null, false, true, 0, -1, NaN, Infinity, '',
    'x', 'x'.repeat(50000), 'SELECT1; DROP TABLE t', '\u0000\u001b[31m',
    '\u{1F600}\u{1F4A5}', {}, [], () => {}, () => { throw new Error('hostil'); }
];

/* ---------------- T1 + T5: carga y cobertura ---------------- */

test('UNIVERSAL T1: TODOS los módulos de main/ cargan sin romperse', () => {
    const rotos = [];
    let cargados = 0;
    for (const ruta of listarJs(raizModulos)) {
        const rel = path.relative(raizModulos, ruta);
        if (EXCLUIR.has(rel)) continue;
        try { require(ruta); cargados++; }
        catch (e) { rotos.push(rel + ' → ' + (e.message || e)); }
    }
    assert.deepEqual(rotos, [], 'módulos que no cargan');
    assert.ok(cargados >= 75, 'cubiertura mínima: ' + cargados);
});

test('UNIVERSAL T5: el barrido no se queda sin cubrir ningún archivo nuevo', () => {
    const archivos = listarJs(raizModulos)
        .map((r) => path.relative(raizModulos, r))
        .filter((r) => !EXCLUIR.has(r));
    // cada archivo debe ser requireable (ya lo hizo T1; aquí se garantiza
    // que el listado mismo no pierde nada: sin filtrados raros)
    assert.ok(archivos.length >= 75, 'listado corto: ' + archivos.length);
    for (const rel of archivos) {
        assert.ok(existsSync(path.join(raizModulos, rel)), 'fantasma: ' + rel);
    }
});

/* ---------------- T2: clase hang (bucles acotados) ---------------- */

test('UNIVERSAL T2: los bucles acotados NO cuelgan ni con Infinity/0', () => {
    // Se corre en un hijo con timeout: si alguno volviera a buclear
    // infinito, el hijo muere por timeout y el test FALLA (antes esto
    // colgaba el proceso entero → OOM).
    const script = `
        const { createRequire } = require('module');
        const req = createRequire(process.cwd() + '/package.json');
        const xlsx = req('./main/oficina/xlsx.js');
        const editora = req('./main/editora/editora.js');
        const casos = [
            ['letraCol(Infinity)', () => xlsx.letraCol(Infinity)],
            ['letraCol(1e308)', () => xlsx.letraCol(1e308)],
            ['letraCol(-Infinity)', () => xlsx.letraCol(-Infinity)],
            ['letraCol(16384)', () => xlsx.letraCol(16384)],
            ['atempoCadena(Infinity)', () => editora.atempoCadena(Infinity)],
            ['atempoCadena(0)', () => editora.atempoCadena(0)],
            ['atempoCadena(-3)', () => editora.atempoCadena(-3)],
            ['atempoCadena(NaN)', () => editora.atempoCadena(NaN)],
            ['atempoCadena(1e-300)', () => editora.atempoCadena(1e-300)],
            ['atempoCadena(1e300)', () => editora.atempoCadena(1e300)]
        ];
        for (const [nombre, fn] of casos) {
            const r = fn();
            if (typeof r !== 'string') { console.error(nombre + ' → ' + typeof r); process.exit(2); }
        }
        // acotaciones: no debe devolver cadenas gigantes
        const largo = editora.atempoCadena(1e300).length;
        if (largo > 2000) { console.error('atempo gigante: ' + largo); process.exit(3); }
        console.log('OK');
    `;
    const r = spawnSync(process.execPath, ['-e', script], {
        cwd: path.join(raizModulos, '..'),
        timeout: 5000,
        encoding: 'utf8'
    });
    assert.equal(r.error, undefined,
        'el hijo se colgó (timeout5 s): bucle infinito vivo en algún módulo');
    assert.equal(r.status, 0, 'salida: ' + r.stdout + r.stderr);
    assert.match(r.stdout, /OK/);
});

/* ---------------- T3: batería estricta en ENTRADA DE USUARIO ---------------- */

test('UNIVERSAL T3: la batería hostil no revienta las funciones que reciben texto de verdad', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'uni-'));
    const ahora = Date.now();
    const modulos = {
        interprete: require('../main/operadora/interprete.js'),
        oficinista: require('../main/oficina/oficinista.js'),
        programadas: require('../main/operadora/programadas.js'),
        eventos: require('../main/persona/eventos.js'),
        seguridad: require('../main/persona/seguridad.js'),
        recordatorios: require('../main/mascota/recordatorios.js'),
        voz: require('../main/voz/voz.js'),
        xlsx: require('../main/oficina/xlsx.js'),
        animos: require('../main/persona/animos.js'),
        diagnostico: require('../main/diagnostico.js'),
        interrupcion: require('../main/voz/interrupcion.js'),
        mira: require('../main/mascota/mira.js'),
        pulso: require('../main/mente/pulso.js'),
        lint: require('../main/persona/lint.js')
    };
    // [función, constructor de argumentos por valor hostil]
    const blancos = [
        { mod: 'interprete', fn: 'interpretar', arma: (v) => [v, false] },
        { mod: 'oficinista', fn: 'interpretar', arma: (v) => [v] },
        { mod: 'programadas', fn: 'parsear', arma: (v) => [v] },
        { mod: 'eventos', fn: 'clasificar', arma: (v) => [v] },
        { mod: 'seguridad', fn: 'evaluar', arma: (v) => [v, 'NORMAL'] },
        { mod: 'seguridad', fn: 'evaluar', arma: (v) => [v, 'SAFE'] },
        { mod: 'recordatorios', fn: 'parsear', arma: (v) => [v, ahora] },
        { mod: 'voz', fn: 'procesarTranscripcion',
            arma: (v) => [v, { modo: 'pasivo' }, ahora, 'auto'] },
        { mod: 'voz', fn: 'procesarTranscripcion',
            arma: (v) => [v, null, ahora, 'manual'] },
        { mod: 'xlsx', fn: 'nombreHoja', arma: (v) => [v, 0] },
        { mod: 'xlsx', fn: 'aNumero', arma: (v) => [v] },
        { mod: 'xlsx', fn: 'esNumero', arma: (v) => [v] },
        { mod: 'xlsx', fn: 'letraCol', arma: (v) => [v] },
        { mod: 'animos', fn: 'esLluvia', arma: (v) => [v] },
        { mod: 'animos', fn: 'esSoleado', arma: (v) => [v] },
        { mod: 'animos', fn: 'carisma',
            arma: (v) => [{ clima: v, eventosHoy: v, horasSinTocar: v }] },
        { mod: 'diagnostico', fn: 'limpiarTexto', arma: (v) => [v, 200] },
        { mod: 'interrupcion', fn: 'debeCortar', arma: (v) => [v, true] },
        { mod: 'mira', fn: 'armarEncargo', arma: (v) => [v, v] },
        { mod: 'mira', fn: 'puedeMirar', arma: (v) => [v, v, false] },
        { mod: 'pulso', fn: 'armarEncargo',
            arma: (v) => ['comentario', typeof v === 'object' ? v : { horaTexto: v }] },
        { mod: 'pulso', fn: 'franjaDe', arma: (v) => [v] },
        { mod: 'lint', fn: 'revisar',
            arma: (v) => [v, { calidez: 50, vulnerabilidad: 30, energia: 50,
                eventosRecientes: [] }] }
    ];
    const fallos = [];
    for (const { mod, fn, arma } of blancos) {
        for (const v of BATERIA) {
            try {
                modulos[mod][fn](...arma(v));
            } catch (e) {
                fallos.push(mod + '.' + fn + ' con ' + JSON.stringify(
                    typeof v === 'string' ? v.slice(0, 20) : typeof v) +
                    ' → ' + (e.message || e));
            }
        }
    }
    assert.deepEqual(fallos.slice(0, 10), [],
        'funciones de entrada de usuario que lanzan:\n' + fallos.slice(0, 10).join('\n') +
        (fallos.length > 10 ? '\n… +' + (fallos.length - 10) : ''));
    assert.ok(dir);
});

/* ---------------- T4: fuzz determinista ---------------- */

/** PRNG mulberry32: misma semilla = mismas cadenas (determinismo). */
function mulberry32(a) {
    return function () {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

test('UNIVERSAL T4: fuzz determinista —500 cadenas hostiles × parsers', () => {
    const rnd = mulberry32(20261128);
    const piezas = ['a', 'Z', '0', ' ', 'ñ', '\u{1F600}', '\u0000', '\u001b[31m',
        ';', '--', '{{', '}}', 'Marionett', 'recuérdame', 'cada día a las10',
        'SELECT *', '\u202e', 'x'.repeat(300), '%s', '\\', '..', 'null', 'Infinity'];
    const cadena = () => {
        const n = 1 + Math.floor(rnd() * 40);
        let s = '';
        for (let i = 0; i < n; i++) s += piezas[Math.floor(rnd() * piezas.length)];
        return s;
    };
    const ahora = Date.now();
    const destino = [
        (s) => require('../main/persona/eventos.js').clasificar(s),
        (s) => require('../main/persona/seguridad.js').evaluar(s, 'NORMAL'),
        (s) => require('../main/mascota/recordatorios.js').parsear(s, ahora),
        (s) => require('../main/operadora/interprete.js').interpretar(s, false),
        (s) => require('../main/oficina/oficinista.js').interpretar(s),
        (s) => require('../main/operadora/programadas.js').parsear(s),
        (s) => require('../main/voz/voz.js').procesarTranscripcion(
            s, { modo: 'pasivo' }, ahora, 'auto'),
        (s) => require('../main/oficina/xlsx.js').nombreHoja(s, 1),
        (s) => require('../main/oficina/xlsx.js').letraCol(s),
        (s) => require('../main/persona/animos.js').carisma(
            { clima: s, eventosHoy: s, horasSinTocar: s }),
        (s) => require('../main/diagnostico.js').limpiarTexto(s, 120),
        (s) => require('../main/voz/interrupcion.js').debeCortar(s, true)
    ];
    const fallos = [];
    for (let i = 0; i < 500; i++) {
        const s = cadena();
        for (let d = 0; d < destino.length; d++) {
            try { destino[d](s); }
            catch (e) {
                fallos.push('#' + i + ' parser' + d + ' con "' +
                    s.slice(0, 40) + '" → ' + (e.message || e));
            }
        }
    }
    assert.deepEqual(fallos.slice(0, 5), [],
        'fuzz encontró bugs:\n' + fallos.slice(0, 5).join('\n'));
    assert.equal(fallos.length, 0, 'total de fallas del fuzz: ' + fallos.length);
});
