/** Pruebas del cerebro local (ollama.js) con fetch de mentira. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ollama = require('../main/ollama.js');

/* 2026-11-20: gemma muda dos veces desde el teléfono */
test('llamarChat: ante respuesta vacía reintenta UNA vez y luego confiesa', async () => {
    let llamadas = 0;
    const fetchVacio = async () => { llamadas++; return { ok: true, json: async () => ({ message: { content: '' } }) }; };
    const r = await ollama.llamarChat({ ollamaModelo: 'gemma4:e2b' }, [{ role: 'user', content: 'hola' }], fetchVacio);
    assert.equal(llamadas, 2, 'exactamente un reintento');
    assert.equal(r.ok, false);
    assert.match(r.texto, /DOS respuestas vacías/);
    // Y si el reintento SÍ trae texto, se usa:
    let vez = 0;
    const fetchSegunda = async () => ({ ok: true, json: async () => ({ message: { content: (++vez === 2 ? 'ahora sí' : '') } }) });
    const r2 = await ollama.llamarChat({ ollamaModelo: 'gemma4:e2b' }, [{ role: 'user', content: 'hola' }], fetchSegunda);
    assert.deepEqual(r2, { ok: true, texto: 'ahora sí' });
});
