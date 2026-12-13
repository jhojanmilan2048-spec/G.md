/** Pruebas de la memoria acotada (idea Hermes: tope duro, jamás descarte silencioso). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const memoria = require('../main/memoria/memoria.js');

function dirTemporal() {
    return mkdtempSync(join(tmpdir(), 'marionett-mem-'));
}

test('agregar y leer entradas separadas por §', () => {
    const dir = dirTemporal();
    assert.equal(memoria.agregar(dir, 'MEMORIA', 'la PC tiene Spotify').ok, true);
    assert.equal(memoria.agregar(dir, 'MEMORIA', 'los proyectos viven en D:\\app').ok, true);
    assert.deepEqual(memoria.leer(dir, 'MEMORIA'),
        ['la PC tiene Spotify', 'los proyectos viven en D:\\app']);
});

test('tope duro: la escritura que no cabe FALLA, no recorta en silencio', () => {
    const dir = dirTemporal();
    const grande = 'x'.repeat(1300);
    assert.equal(memoria.agregar(dir, 'USUARIO', grande).ok, true);
    const r = memoria.agregar(dir, 'USUARIO', 'y'.repeat(200));
    assert.equal(r.ok, false);
    assert.equal(r.motivo, 'tope');
    // La tienda quedó intacta: UNA entrada, la original.
    assert.equal(memoria.leer(dir, 'USUARIO').length, 1);
});

test('olvidar borra por coincidencia sin tildes', () => {
    const dir = dirTemporal();
    memoria.agregar(dir, 'MEMORIA', 'la reunión es los lunes');
    memoria.agregar(dir, 'MEMORIA', 'el navegador es Chrome');
    assert.equal(memoria.olvidar(dir, 'MEMORIA', 'REUNION'), 1);
    assert.deepEqual(memoria.leer(dir, 'MEMORIA'), ['el navegador es Chrome']);
});

test('snapshot trae encabezado con porcentaje y las entradas', () => {
    const dir = dirTemporal();
    memoria.agregar(dir, 'MEMORIA', 'nota uno');
    memoria.agregar(dir, 'USUARIO', 'prefiere respuestas cortas');
    const s = memoria.snapshot(dir);
    assert.match(s, /MEMORIA \(mis notas\) \[\d+% — \d+\/2200 caracteres\]/);
    assert.match(s, /PERFIL DEL USUARIO \[\d+% — \d+\/1375 caracteres\]/);
    assert.match(s, /nota uno/);
    assert.match(s, /prefiere respuestas cortas/);
    // Sin nada guardado: snapshot vacío (no ensucia el prompt).
    assert.equal(memoria.snapshot(dirTemporal()), '');
});

test('chat: «recuerda que» enruta a USUARIO o MEMORIA según de quién habla', () => {
    const dir = dirTemporal();
    const r1 = memoria.procesarMensaje(dir, 'Recuerda que prefiero respuestas cortas');
    assert.match(r1, /perfil tuyo/);
    const r2 = memoria.procesarMensaje(dir, 'recuerda que el proyecto está en D:\\app');
    assert.match(r2, /memoria/);
    assert.equal(memoria.leer(dir, 'USUARIO').length, 1);
    assert.equal(memoria.leer(dir, 'MEMORIA').length, 1);
});

test('chat: «qué recuerdas», «olvida lo de» y mensajes ajenos', () => {
    const dir = dirTemporal();
    assert.match(memoria.procesarMensaje(dir, '¿Qué recuerdas?'), /Todavía no/);
    memoria.procesarMensaje(dir, 'recuerda que me gusta el rock');
    assert.match(memoria.procesarMensaje(dir, '¿qué recuerdas de mí?'), /me gusta el rock/);
    assert.match(memoria.procesarMensaje(dir, 'olvida lo de rock'), /borré 1/);
    assert.equal(memoria.procesarMensaje(dir, 'hola, ¿cómo estás?'), null);
    assert.equal(memoria.procesarMensaje(dir, 'ordena mis descargas'), null);
});

test('chat: cuando no cabe, lo confiesa y pide hacer espacio', () => {
    const dir = dirTemporal();
    memoria.agregar(dir, 'MEMORIA', 'z'.repeat(2180));
    const r = memoria.procesarMensaje(dir, 'recuerda que el disco D está casi lleno');
    assert.match(r, /No me cabe/);
    assert.match(r, /olvida lo de/);
});
