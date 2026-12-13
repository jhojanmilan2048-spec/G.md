/**
 * Pruebas del VÍNCULO teléfono↔PC (E5c): servidor HTTP REAL en un
 * puerto de prueba, fetch real — nada de imitaciones.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const vinculo = require('../main/vinculo/vinculo.js');
const aqui = path.dirname(fileURLToPath(import.meta.url));

test('vínculo: página con token, chat por la única puerta y eventos', async () => {
    const token = vinculo.nuevoToken();
    assert.match(token, /^[0-9a-f]{32}$/);
    const ordenes = [];
    const v = vinculo.crearVinculo({
        puerto: 18951,
        token,
        atender: async (texto) => { ordenes.push(texto); return { texto: 'hecho: ' + texto }; }
    });
    await v.listo;
    const base = 'http://127.0.0.1:18951';

    // Sin token: 403 a secas (ni la página).
    assert.equal((await fetch(base + '/v/tokenfalso')).status, 403);
    assert.equal((await fetch(base + '/')).status, 403);

    // Con token: la página del teléfono, es-PE, con el chat.
    const pag = await fetch(base + '/v/' + token);
    assert.equal(pag.status, 200);
    const html = await pag.text();
    assert.ok(html.includes('Marionett'));
    assert.ok(html.includes('sin nube'));

    // Chat: la orden viaja por la única puerta y vuelve la respuesta.
    const r = await fetch(base + '/api/chat', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, texto: 'limpia el disco' })
    });
    assert.deepEqual(await r.json(), { texto: 'hecho: limpia el disco' });
    assert.deepEqual(ordenes, ['limpia el disco']);

    // Chat con token malo: 403 y la orden NO llega.
    const malo = await fetch(base + '/api/chat', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: 'nope', texto: 'borra todo' })
    });
    assert.equal(malo.status, 403);
    assert.equal(ordenes.length, 1);

    // Eventos: se encolan, se entregan UNA vez y la cola queda limpia.
    v.encolarEvento('Encendí mis ojos yo solita.');
    v.encolarEvento('Misión cumplida.');
    const e1 = await (await fetch(base + '/api/eventos?token=' + token)).json();
    assert.deepEqual(e1.eventos, ['Encendí mis ojos yo solita.', 'Misión cumplida.']);
    const e2 = await (await fetch(base + '/api/eventos?token=' + token)).json();
    assert.deepEqual(e2.eventos, []);
    assert.equal((await fetch(base + '/api/eventos?token=malo')).status, 403);

    await v.cerrar();
});

test('vínculo: órdenes de chat y sus variantes (texto llano)', () => {
    assert.equal(vinculo.interpretarOrdenVinculo('vincula mi telefono'), 'vincular');
    assert.equal(vinculo.interpretarOrdenVinculo('conecta el celular'), 'vincular');
    assert.equal(vinculo.interpretarOrdenVinculo('desvincula mi telefono'), 'desvincular');
    assert.equal(vinculo.interpretarOrdenVinculo('estado del vinculo'), 'estado');
    assert.equal(vinculo.interpretarOrdenVinculo('vincula mi casa'), null);
});

test('vínculo: la cola de eventos no crece sin tope', async () => {
    const token = vinculo.nuevoToken();
    const v = vinculo.crearVinculo({ puerto: 18952, token, atender: async () => ({ texto: '' }) });
    await v.listo;
    for (let i = 0; i < 200; i++) v.encolarEvento('evento ' + i);
    const j = await (await fetch('http://127.0.0.1:18952/api/eventos?token=' + token)).json();
    assert.equal(j.eventos.length, 50);               // tope
    assert.equal(j.eventos[49], 'evento 199');        // se quedan las ÚLTIMAS
    await v.cerrar();
});

test('GUARDIÁN: main.js integra el vínculo completo y config conoce sus claves', () => {
    const main = fs.readFileSync(path.join(aqui, '..', 'main', 'main.js'), 'utf8');
    assert.ok(main.includes('interpretarOrdenVinculo(llano)'), 'órdenes en texto llano');
    assert.ok(main.includes('vinculo.encolarEvento(texto)'), 'las burbujas espontáneas viajan al teléfono');
    assert.ok(main.includes('encenderVinculo().catch'), 'arranque automático con llave guardada');
    assert.ok(main.includes("guardarConfig(dirDatos, { vinculoToken: '' })"), 'desvincular anula la llave');
    const { CONFIG_POR_DEFECTO } = require('../main/config.js');
    assert.ok('vinculoPuerto' in CONFIG_POR_DEFECTO, 'clave oficial (lección de la clave botada)');
    assert.ok('vinculoToken' in CONFIG_POR_DEFECTO);
});

/* ------------------------------------------------------------------ */
/* 2026-11-20: «sin respuesta» en el teléfono — puerta de otro ámbito  */
/* ------------------------------------------------------------------ */

test('GUARDIÁN: el vínculo usa la puerta PUBLICADA, no la const encerrada en registrarIpc', () => {
    const main = fs.readFileSync(path.join(aqui, '..', 'main', 'main.js'), 'utf8');
    // E11: la puerta publicada ahora es la envoltura que OBSERVA (cronista
    // + pulso) y por dentro llama a atenderChat — sigue siendo una sola puerta.
    assert.ok(main.includes('atenderDesdeFuera = atenderYObservar'), 'la puerta debe publicarse al registrar IPC');
    assert.ok(main.includes('const atenderYObservar = async (texto)'), 'y la envoltura existe de verdad');
    assert.ok(main.includes('atender: (texto) => atenderDesdeFuera(texto)'),
        'el vínculo debe llamar a la puerta publicada');
    assert.ok(!main.includes('atender: (texto) => atenderChat(texto)'),
        'PROHIBIDO referenciar la const de otro ámbito (ReferenceError silencioso del 20/11)');
    // Y antes de despertar, respuesta honesta (no un cuelgue).
    assert.ok(main.includes('Aún estoy despertando'));
});

test('GUARDIÁN: la página del teléfono muestra los errores, no «(sin respuesta)» mudo', () => {
    const v = fs.readFileSync(path.join(aqui, '..', 'main', 'vinculo', 'vinculo.js'), 'utf8');
    assert.ok(v.includes('La PC devolvió un error'), 'los 500 se muestran con su detalle');
    assert.ok(!v.includes("'(sin respuesta)'"), 'el texto mudo del 20/11 queda prohibido');
});
