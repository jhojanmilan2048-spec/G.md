/** Pruebas de main/catalogo.js — espejo de la clasificación de VrmaLibrary.kt. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { categoria, etiqueta, construirCatalogo } = require('../main/catalogo.js');

test('categorías por nombre, igual que en Android', () => {
    assert.equal(categoria('Dance50-boombastic.vrma'), 'Bailes');
    assert.equal(categoria('Idle03_breath.vrma'), 'Reposos');
    assert.equal(categoria('Sit_floor.vrma'), 'Sentarse');
    assert.equal(categoria('Combat_slash.vrma'), 'Acciones');
    assert.equal(categoria('Tutorial_point.vrma'), 'Explicación');
    assert.equal(categoria('Misterio.vrma'), 'Otros');
});

test('los saludos mandan sobre el idle (Idle16_WaveHands)', () => {
    assert.equal(categoria('Idle16_WaveHands.vrma'), 'Saludos');
    assert.equal(categoria('greeting_bow.vrma'), 'Saludos');
    assert.equal(categoria('curtsy_v2.vrma'), 'Saludos');
});

test('etiqueta legible sin extensión ni guiones', () => {
    assert.equal(etiqueta('Dance50-boombastic.vrma'), 'Dance50 boombastic');
    assert.equal(etiqueta('idle_03_suave.VRMA'), 'Idle 03 suave');
    assert.equal(etiqueta(''), '');
});

test('el catálogo apunta a clips:// con nombres codificados', () => {
    const lista = construirCatalogo(['Idle 01 ñandú.vrma', 'Dance01.vrma']);
    assert.equal(lista.length, 2);
    assert.equal(lista[0].ruta, 'clips://' + encodeURIComponent('Idle 01 ñandú.vrma'));
    assert.equal(lista[0].categoria, 'Reposos');
    assert.equal(lista[1].categoria, 'Bailes');
});

test('lista vacía o ausente no revienta', () => {
    assert.deepEqual(construirCatalogo([]), []);
    assert.deepEqual(construirCatalogo(null), []);
});
