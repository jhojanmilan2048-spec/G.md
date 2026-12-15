/** P12 (plan de mejora): «busca en tu memoria X» — determinista, cero LLM. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const memoria = require('../main/memoria/memoria.js');
const buscar = require('../main/memoria/buscar.js');

function dirTemporal() {
    const dir = mkdtempSync(join(tmpdir(), 'marionett-busmem-'));
    mkdirSync(join(dir, 'memorias'), { recursive: true });
    return dir;
}

function sembrar(dir) {
    writeFileSync(join(dir, 'memorias', 'MEMORIA.md'),
        'la PC tiene Spotify\n§\nlos proyectos viven en D:\\app\n', 'utf8');
    writeFileSync(join(dir, 'memorias', 'USUARIO.md'),
        'le gusta el té por la mañana\n§\ntrabaja en la oficina los lunes\n', 'utf8');
    writeFileSync(join(dir, 'memorias', 'diario.json'), JSON.stringify([
        { fecha: '2026-02-05', temas: ['hablamos de Spotify y la playlist nueva'] },
        { fecha: '2026-02-06', temas: ['compró té verde'] }
    ]), 'utf8');
}

test('buscar: halla en MEMORIA, USUARIO y diario con su origen', () => {
    const dir = dirTemporal();
    sembrar(dir);

    const hitsSpotify = buscar.buscar(dir, 'busca en tu memoria spotify');
    assert.ok(hitsSpotify.length >= 2, 'debería hallar nota + tema de diario');
    assert.ok(hitsSpotify.some((h) => h.origen === 'MEMORIA'));
    assert.ok(hitsSpotify.some((h) => h.origen.startsWith('diario ')));
    assert.equal(hitsSpotify[0].origen, 'MEMORIA', 'orden fijo: MEMORIA primero');

    const hitsTe = buscar.buscar(dir, '¿qué tienes en memoria sobre té?');
    assert.ok(hitsTe.some((h) => h.origen === 'USUARIO'));
    assert.ok(hitsTe.some((h) => h.origen.startsWith('diario ')));
});

test('buscar: sin coincidencias devuelve vacío; mismo dato = mismo resultado', () => {
    const dir = dirTemporal();
    sembrar(dir);
    assert.deepEqual(buscar.buscar(dir, 'busca en tu memoria cohete lunar'), []);

    const a = buscar.buscar(dir, 'busca en tu memoria spotify');
    const b = buscar.buscar(dir, 'busca en tu memoria SPOTIFY'); // sin tildes ni caso
    assert.deepEqual(a, b, 'determinismo: normaliza igual');
});

test('buscar: respeta el tope de 5 resultados', () => {
    const dir = dirTemporal();
    const temas = Array.from({ length: 8 }, (_, i) => 'tema rep ' + i);
    writeFileSync(join(dir, 'memorias', 'diario.json'), JSON.stringify([
        { fecha: '2026-02-01', temas }
    ]), 'utf8');
    const hits = buscar.buscar(dir, 'busca en tu memoria rep');
    assert.equal(hits.length, buscar.TOPE_RESULTADOS);
    assert.equal(buscar.TOPE_RESULTADOS, 5);
});

test('chat: «busca en tu memoria» responde con los fragmentos citando origen', () => {
    const dir = dirTemporal();
    sembrar(dir);

    const sinNada = memoria.procesarMensaje(dir, 'busca en tu memoria cohete lunar');
    assert.match(sinNada, /No tengo nada/);

    const conNada = memoria.procesarMensaje(dir, 'busca en tu memoria Spotify');
    assert.match(conNada, /Encontré/);
    assert.match(conNada, /\[MEMORIA\]/);
    assert.match(conNada, /\[diario 2026-02-05\]/);
});
