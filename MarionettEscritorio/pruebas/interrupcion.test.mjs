/** C8+C9 (investigación de compañía): interrupción y «mira esto». */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const interrupcion = require('../main/voz/interrupcion.js');
const mira = require('../main/mascota/mira.js');
const caricia = require('../main/persona/caricia.js');

test('C8: corta SOLO si ella habla y lo tuyo es para atender', () => {
    assert.equal(interrupcion.debeCortar('atender', true), true, 'hablando + orden = corte');
    assert.equal(interrupcion.debeCortar('despertar', true), true, 'hablando + nombre = corte');
    assert.equal(interrupcion.debeCortar('ignorar', true), false,
        'lo que no es para ella (p. ej. su propia voz) NO la corta');
    assert.equal(interrupcion.debeCortar('atender', false), false, 'si no habla, nada que cortar');
    assert.equal(interrupcion.debeCortar(null, true), false);
    assert.equal(interrupcion.debeCortar(undefined, undefined), false);
});

test('C9: política de enfriamiento — nunca dos miradas seguidas', () => {
    assert.equal(mira.puedeMirar(1000, 0, false), true, 'primera mirada libre');
    assert.equal(mira.puedeMirar(2000, 1000, false), false, 'aún no pasan15 s');
    assert.equal(mira.puedeMirar(16000, 1000, false), true, 'pasaron15 s');
    assert.equal(mira.puedeMirar(99999, 1000, true), false, 'si ya está mirando, no');
    assert.equal(mira.puedeMirar(500, null, false), true, 'sin estado previo = libre');
    assert.equal(mira.puedeMirar(1000, 0, false, 0), true, 'enfriamiento configurable');
    // determinismo
    assert.equal(mira.puedeMirar(5000, 1000, false), mira.puedeMirar(5000, 1000, false));
});

test('C9: el encargo lleva elementos, hora local y una sola burbuja', () => {
    const encargo = mira.armarEncargo('[1] botón Guardar @ 10,20\n[2] ventana Terminal @ 0,0',
        'lunes,14:30');
    assert.match(encargo, /doble clic sobre ti/);
    assert.match(encargo, /\[1\] botón Guardar/);
    assert.match(encargo, /HORA LOCAL: lunes,14:30/);
    assert.match(encargo, /máximo35 palabras/);
    assert.ok(!/\p{Extended_Pictographic}/u.test(encargo), 'sin emojis en el encargo');
    const vacio = mira.armarEncargo('', null);
    assert.ok(!vacio.includes('HORA LOCAL'), 'sin hora inventada si no llega');
});

test('C9: el doble clic limpia la racha de caricia (no se mezclan)', () => {
    const d = caricia.crear();
    d.toque(1000);
    d.toque(1100);
    assert.equal(d._tiempos().length, 2);
    d.limpiar();
    assert.equal(d._tiempos().length, 0);
    assert.equal(d.toque(1200), false, 'reiniciada, sigue contando desde cero');
});

test('guardián: el corte y la mirada están cableados en main y preload', () => {
    const main = readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    assert.ok(main.includes('interrupcion.debeCortar'), 'hook C8 ausente');
    assert.ok(main.includes('function cortarHabla'), 'cortarHabla ausente');
    assert.ok(main.includes("ipcMain.on('avatar:dobleToque'"), 'handler C9 ausente');
    assert.ok(main.includes('async function mirarEsto'), 'mirarEsto ausente');
    const preload = readFileSync(new URL('../preload/preload.js', import.meta.url), 'utf8');
    assert.ok(preload.includes("addEventListener('dblclick'"), 'dblclick ausente');
});
