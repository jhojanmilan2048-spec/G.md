/**
 * Pruebas de la CRONISTA (E11b): diario determinista, perfil automático
 * con correa (validación, dedupe, tope) y silencio ante charla trivial.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const cronista = require('../main/mente/cronista');
const memoria = require('../main/memoria/memoria');

const dirTmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cronista-'));
const DIA = 24 * 60 * 60 * 1000;

test('diario: anota temas del día; saludos y monosílabos no ensucian', () => {
    const dir = dirTmp();
    const ahora = Date.now();
    assert.equal(cronista.anotarTema(dir, 'busca la erupción del volcán Ubinas', ahora), true);
    assert.equal(cronista.anotarTema(dir, 'hola', ahora), false);
    assert.equal(cronista.anotarTema(dir, 'jajaja', ahora), false);
    assert.equal(cronista.anotarTema(dir, 'busca la erupción del volcán Ubinas', ahora), false, 'sin repetidos');
    const dias = cronista.leerDiario(dir);
    assert.equal(dias.length, 1);
    assert.equal(dias[0].temas.length, 1);
});

test('diario: topes de 10 temas/día y 14 días se respetan', () => {
    const dir = dirTmp();
    const ahora = Date.now();
    for (let i = 0; i < 13; i++) cronista.anotarTema(dir, 'tema número ' + i + ' con cuerpo suficiente', ahora);
    assert.equal(cronista.leerDiario(dir)[0].temas.length, cronista.TOPE_TEMAS_DIA);
    for (let d = 20; d >= 1; d--) cronista.anotarTema(dir, 'lo que pasó hace ' + d + ' días exactos', ahora - d * DIA);
    const dias = cronista.leerDiario(dir);
    assert.ok(dias.length <= cronista.TOPE_DIAS);
    assert.ok(dias[0].fecha < dias[dias.length - 1].fecha, 'ordenado por fecha');
});

test('resumenReciente: ayer y hoy, legible para el Pulso', () => {
    const dir = dirTmp();
    const ahora = Date.now();
    cronista.anotarTema(dir, 'mi examen de geología del viernes', ahora - DIA);
    cronista.anotarTema(dir, 'busca hoteles baratos en Arequipa', ahora);
    const r = cronista.resumenReciente(dir, ahora);
    assert.ok(r.includes('AYER') && r.includes('geología'));
    assert.ok(r.includes('HOY') && r.includes('Arequipa'));
    assert.equal(cronista.resumenReciente(dirTmp(), ahora), '', 'sin diario, vacío honesto');
});

test('guardarHechos: valida largo, deduplica (incluso contención) y aguanta basura', () => {
    const dir = dirTmp();
    assert.equal(cronista.guardarHechos(dir, ['Le gusta el lofi para estudiar.', 'corto', 42]), 1);
    assert.equal(cronista.guardarHechos(dir, ['le gusta el lofi para estudiar']), 0, 'duplicado normalizado');
    assert.equal(cronista.guardarHechos(dir, ['x'.repeat(141)]), 0, 'tope 140');
    assert.equal(cronista.guardarHechos(dir, 'no soy lista'), 0);
    assert.equal(memoria.leer(dir, 'USUARIO').length, 1);
});

test('observar: sin pistas personales el LLM NI SE ENTERA; con pistas guarda', async () => {
    const dir = dirTmp();
    let llamadas = 0;
    const io = { consultar: async () => { llamadas++; return { ok: true, texto: '{"hechos":["Su perro se llama Rocko y es un pastor alemán."]}' }; } };
    cronista.observar(dir, 'busca el precio del dólar hoy', 'ok', io, Date.now());
    await cronista.esperarTarea();
    assert.equal(llamadas, 0, 'consulta de datos ≠ dato personal');
    cronista.observar(dir, 'mi perro Rocko se comió mi cuaderno jaja', 'jaja pobre cuaderno', io, Date.now());
    await cronista.esperarTarea();
    assert.equal(llamadas, 1);
    assert.ok(memoria.leer(dir, 'USUARIO')[0].includes('Rocko'));
});

test('observar: JSON roto o cerebro caído → silencio, jamás lanza', async () => {
    const dir = dirTmp();
    cronista.observar(dir, 'me gusta el ceviche picante', 'rico', { consultar: async () => ({ ok: true, texto: 'ni idea' }) }, Date.now());
    await cronista.esperarTarea();
    cronista.observar(dir, 'me gusta el ceviche picante', 'rico', { consultar: async () => { throw new Error('x'); } }, Date.now());
    await cronista.esperarTarea();
    assert.equal(memoria.leer(dir, 'USUARIO').length, 0);
});

test('guardianes: la puerta única observa cada intercambio sin frenar la respuesta', async () => {
    const fsn = await import('node:fs');
    const src = fsn.readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    assert.ok(src.includes('const atenderYObservar'), 'existe la envoltura');
    assert.ok(src.includes('atenderDesdeFuera = atenderYObservar'), 'la puerta pública observa');
    assert.ok(src.includes("ipcMain.handle('chat:enviar'") && src.includes('await atenderYObservar(texto)'), 'el chat entra por la envoltura');
    assert.ok(src.includes('await atenderYObservar(res.orden)'), 'la voz también');
    assert.ok(src.indexOf('cronista.observar') > src.indexOf('await atenderChat(texto)'), 'observa DESPUÉS de responder');
});
