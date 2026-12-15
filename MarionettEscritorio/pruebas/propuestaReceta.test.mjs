/** P13 (plan de mejora): propuesta de receta tras3 repeticiones — tu mano. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const propuestas = require('../main/operadora/propuestas.js');
const recetas = require('../main/operadora/recetas.js');

function dirTemporal() {
    return mkdtempSync(join(tmpdir(), 'marionett-propuestas-'));
}

const PASOS = [
    { tipo: 'ABRIR', app: 'spotify' },
    { tipo: 'MOVER', objetivo: 'Spotify', disposicion: 'derecha' }
];
const HOY = Date.now();
const OTRO_DIA = HOY + 48 * 60 * 60 * 1000;

test('a la tercera vez idéntica propone; antes y después, silencio', () => {
    const dir = dirTemporal();
    assert.equal(propuestas.observar(dir, PASOS, HOY), null, '1a vez: nada');
    assert.equal(propuestas.observar(dir, PASOS, HOY), null, '2a vez: nada');
    const texto = propuestas.observar(dir, PASOS, HOY);
    assert.ok(texto, '3a vez: propone');
    assert.match(texto, /guárdala/);
    assert.match(texto, /CUARENTENA/);
    assert.ok(propuestas.pendiente(dir), 'queda pendiente hasta tu respuesta');
    assert.equal(propuestas.observar(dir, PASOS, HOY), null, '4a vez: no repite la propuesta');
});

test('máximo2 propuestas por día; un día nuevo limpia contadores', () => {
    const dir = dirTemporal();
    const otro = [{ tipo: 'CERRAR', objetivo: 'chrome' }];
    for (let i = 0; i < 3; i++) propuestas.observar(dir, PASOS, HOY);
    // responder para poder proponer de nuevo
    propuestas.responder(dir, 'no la guardes', HOY);
    for (let i = 0; i < 3; i++) propuestas.observar(dir, otro, HOY);
    assert.ok(propuestas.pendiente(dir), '2a propuesta del día');
    propuestas.responder(dir, 'no la guardes', HOY);
    const tercera = [{ tipo: 'TECLEAR', texto: 'hola' }];
    for (let i = 0; i < 3; i++) propuestas.observar(dir, tercera, HOY);
    assert.equal(propuestas.pendiente(dir), null, 'cupó diario agotado (2)');

    // Día nuevo: contadores y cupo se reinician (determinista).
    let prop = null;
    for (let i = 0; i < 3; i++) prop = propuestas.observar(dir, tercera, OTRO_DIA);
    assert.ok(prop, 'día nuevo vuelve a haber cupo');
});

test('«guárdala» guarda en CUARENTENA; «no la guardes» olvida; ajeno = null', () => {
    const dir = dirTemporal();
    for (let i = 0; i < 3; i++) propuestas.observar(dir, PASOS, HOY);

    assert.equal(propuestas.responder(dir, 'abre spotify', HOY), null,
        'frases ajenas no tocan la propuesta');

    const ok = propuestas.responder(dir, 'guárdala', HOY);
    assert.match(ok, /guardada/);
    assert.equal(propuestas.pendiente(dir), null, 'propuesta consumida');

    const receta = recetas.listar(dir).find((r) => /spotify/i.test(r.nombre));
    assert.ok(receta, 'la receta existe en el almacén');
    assert.equal(receta.estado, 'cuarentena', 'nunca se activa sola');
    assert.deepEqual(receta.pasos, PASOS);

    // y ya no hay pendiente: «no la guardes» ahora es ajeno
    assert.equal(propuestas.responder(dir, 'no la guardes', HOY), null);
});

test('el nombre sugerido es determinista y derivado de los pasos', () => {
    assert.equal(propuestas.sugerirNombre(PASOS), propuestas.sugerirNombre(PASOS));
    assert.match(propuestas.sugerirNombre(PASOS), /spotify/i);
    assert.ok(propuestas.sugerirNombre(PASOS).length <= 48);
});

test('seguridad: observar sin pasos o de tareas ajenas no propone', () => {
    const dir = dirTemporal();
    assert.equal(propuestas.observar(dir, [], HOY), null);
    assert.equal(propuestas.observar(dir, null, HOY), null);
    assert.equal(existsSync(join(dir, 'operadora', 'propuestas.json')), false,
        'sin actividad no se crea estado');
});
