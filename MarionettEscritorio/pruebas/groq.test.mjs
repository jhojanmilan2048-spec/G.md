/** Pruebas de main/groq.js con fetch simulado (sin red, sin clave real). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { responder, MAX_VUELTAS_CONTEXTO } = require('../main/groq.js');

const CONFIG = { groqApiKey: 'gsk_falsa', groqModelo: 'modelo-de-prueba' };

function fetchFalso(respuesta) {
    const llamadas = [];
    const fn = async (url, opciones) => {
        llamadas.push({ url, cuerpo: JSON.parse(opciones.body) });
        return respuesta;
    };
    fn.llamadas = llamadas;
    return fn;
}

test('sin clave devuelve instrucción amable sin tocar la red', async () => {
    const red = fetchFalso();
    const r = await responder({ groqApiKey: '' }, [], red);
    assert.equal(r.ok, false);
    assert.match(r.texto, /clave de Groq/i);
    assert.equal(red.llamadas.length, 0);
});

test('respuesta feliz: texto recortado y rol correcto', async () => {
    const red = fetchFalso({
        ok: true,
        json: async () => ({ choices: [{ message: { content: '  ¡Hola! ' } }] })
    });
    const r = await responder(CONFIG, [{ rol: 'usuario', texto: 'hola' }], red);
    assert.equal(r.ok, true);
    assert.equal(r.texto, '¡Hola!');
    const cuerpo = red.llamadas[0].cuerpo;
    assert.equal(cuerpo.model, 'modelo-de-prueba');
    assert.equal(cuerpo.messages[0].role, 'system');
    assert.deepEqual(cuerpo.messages[1], { role: 'user', content: 'hola' });
});

test('el contexto se recorta al tope definido', async () => {
    const red = fetchFalso({
        ok: true,
        json: async () => ({ choices: [{ message: { content: 'ok' } }] })
    });
    const historial = [];
    for (let i = 0; i < 50; i++) historial.push({ rol: 'usuario', texto: 'm' + i });
    await responder(CONFIG, historial, red);
    // sistema + tope de vueltas
    assert.equal(red.llamadas[0].cuerpo.messages.length, 1 + MAX_VUELTAS_CONTEXTO);
});

test('401 y 429 se traducen a mensajes entendibles', async () => {
    const r401 = await responder(CONFIG, [], fetchFalso({ ok: false, status: 401, text: async () => '' }));
    assert.match(r401.texto, /rechazó la clave/);
    const r429 = await responder(CONFIG, [], fetchFalso({ ok: false, status: 429, text: async () => '' }));
    assert.match(r429.texto, /muy rápido/);
});

test('caída de red no lanza: vuelve como ok:false', async () => {
    const red = async () => { throw new Error('sin internet'); };
    const r = await responder(CONFIG, [], red);
    assert.equal(r.ok, false);
    assert.match(r.texto, /sin internet/);
});
