/** Pruebas E6b-3: OpenRouter, claves DOBLES con rotación y failover,
 *  modelos gratis probados de verdad, migración one-shot, panel y vínculo. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const nubes = require('../main/nubes.js');
const groq = require('../main/groq.js');
const cerebro = require('../main/cerebro.js');
const config = require('../main/config.js');

const respuestaOk = (texto) => ({
    ok: true, status: 200,
    json: async () => ({ choices: [{ message: { content: texto } }] })
});
const respuestaError = (status) => ({ ok: false, status, text: async () => '' });

test('OpenRouter es una nube de primera: URL, Bearer, modelo por defecto :free', async () => {
    const vistos = [];
    const f = async (url, opts) => { vistos.push({ url, opts }); return respuestaOk('hola'); };
    await nubes.consultar({ openrouterApiKey: 'sk-or-UNO' }, 'openrouter', 's', 'p', f);
    assert.equal(vistos[0].url, 'https://openrouter.ai/api/v1/chat/completions');
    assert.equal(vistos[0].opts.headers.Authorization, 'Bearer sk-or-UNO');
    assert.equal(vistos[0].opts.headers['X-Title'], 'Marionett');
    assert.equal(JSON.parse(vistos[0].opts.body).model, 'qwen/qwen3-coder:free');
    assert.equal(cerebro.interpretarOrdenMotor('usa openrouter'), 'openrouter');
    assert.equal(cerebro.motorDe({ motor: 'openrouter' }), 'openrouter');
    assert.deepEqual(nubes.interpretarOrdenClave('clave openrouter sk-or-123456789'),
        { proveedor: 'openrouter', clave: 'sk-or-123456789' });
});

test('clavesDe: campo clásico + cuentas extra, sin repetidos', () => {
    const cfg = { coarenaApiKey: 'A-111111', coarenaApiKeys: ['A-111111', 'B-222222', ''] };
    assert.deepEqual(nubes.clavesDe(cfg, 'coarena'), ['A-111111', 'B-222222']);
    assert.equal(nubes.claveDe(cfg, 'coarena'), 'A-111111');
    assert.deepEqual(nubes.clavesDe({}, 'coarena'), []);
});

test('DOBLE CUENTA: rotación entre llamadas (velocidad) — cada llamada usa la siguiente', async () => {
    const usadas = [];
    const f = async (_u, opts) => { usadas.push(opts.headers.Authorization); return respuestaOk('ok'); };
    const cfg = { sambanovaApiKey: 'CUENTA-UNO', sambanovaApiKeys: ['CUENTA-DOS'] };
    await nubes.consultar(cfg, 'sambanova', 's', 'p1', f);
    await nubes.consultar(cfg, 'sambanova', 's', 'p2', f);
    assert.notEqual(usadas[0], usadas[1], 'dos llamadas seguidas, dos cuentas distintas');
    assert.deepEqual(new Set(usadas), new Set(['Bearer CUENTA-UNO', 'Bearer CUENTA-DOS']));
});

test('DOBLE CUENTA: failover en la MISMA llamada — la 1ª choca con 429, la 2ª responde', async () => {
    const usadas = [];
    const f = async (_u, opts) => {
        usadas.push(opts.headers.Authorization);
        return usadas.length === 1 ? respuestaError(429) : respuestaOk('salvados');
    };
    const r = await nubes.consultar({ coarenaApiKey: 'K-LLENA', coarenaApiKeys: ['K-FRESCA'] }, 'coarena', 's', 'p', f);
    assert.equal(r.ok, true);
    assert.equal(r.texto, 'salvados');
    assert.equal(usadas.length, 2, 'probó la segunda cuenta sin molestar al usuario');
});

test('todas las cuentas al límite: el 429 final lo confiesa con número de cuentas', async () => {
    const f = async () => respuestaError(429);
    const r = await nubes.consultar({ coarenaApiKey: 'K1-111111', coarenaApiKeys: ['K2-222222'] }, 'coarena', 's', 'p', f);
    assert.equal(r.ok, false);
    assert.ok(r.texto.includes('2 cuentas') && r.texto.includes('429'));
});

test('GROQ también rota entre cuentas (clavesGroq + Authorization alterna)', async () => {
    assert.deepEqual(groq.clavesGroq({ groqApiKey: 'gsk_a', groqApiKeys: ['gsk_a', 'gsk_b'] }), ['gsk_a', 'gsk_b']);
    const usadas = [];
    const f = async (_u, opts) => { usadas.push(opts.headers.Authorization); return respuestaOk('ok'); };
    const cfg = { groqApiKey: 'gsk_a', groqApiKeys: ['gsk_b'], groqModelo: 'openai/gpt-oss-20b' };
    await groq.consultar(cfg, 's', 'p1', f);
    await groq.consultar(cfg, 's', 'p2', f);
    assert.deepEqual(new Set(usadas), new Set(['Bearer gsk_a', 'Bearer gsk_b']));
});

test('modelos gratis de OpenRouter: filtra precio 0 / :free y ordena por contexto', async () => {
    const f = async (url) => {
        assert.ok(url.endsWith('/models'));
        return {
            ok: true, status: 200,
            json: async () => ({ data: [
                { id: 'caro/modelo-pro', context_length: 200000, pricing: { prompt: '0.01', completion: '0.02' } },
                { id: 'deepseek/deepseek-v4-flash:free', context_length: 1048576, pricing: { prompt: '0', completion: '0' } },
                { id: 'qwen/qwen3-coder:free', context_length: 262144, pricing: { prompt: '0', completion: '0' } }
            ] })
        };
    };
    const g = await nubes.modelosGratis({}, 'openrouter', f);
    assert.equal(g.ok, true);
    assert.equal(g.total, 3);
    assert.deepEqual(g.gratis.map((m) => m.id),
        ['deepseek/deepseek-v4-flash:free', 'qwen/qwen3-coder:free'], 'el caro fuera; el de más contexto primero');
});

test('modelos gratis de Coarena: SONDA real 1 token — gratis / de pago / al límite', async () => {
    const f = async (url, opts) => {
        if (url.endsWith('/models')) {
            return { ok: true, status: 200, json: async () => ({ data: [{ id: 'm-gratis' }, { id: 'm-pago' }, { id: 'm-lleno' }] }) };
        }
        const cuerpo = JSON.parse(opts.body);
        assert.equal(cuerpo.max_tokens, 1, 'la sonda gasta 1 token, no un ensayo');
        if (cuerpo.model === 'm-gratis') return respuestaOk('.');
        if (cuerpo.model === 'm-pago') return respuestaError(402);
        return respuestaError(429);
    };
    const g = await nubes.modelosGratis({ coarenaApiKey: 'K-000000' }, 'coarena', f);
    assert.equal(g.ok, true);
    assert.deepEqual(g.gratis.map((m) => m.id), ['m-gratis']);
    assert.deepEqual(g.pago, ['m-pago']);
    assert.equal(g.otros.length, 1);
    assert.ok(g.otros[0].includes('m-lleno') && g.otros[0].includes('429'));
});

test('órdenes nuevas: «modelos gratis de X» y «borra claves de X»', () => {
    assert.deepEqual(nubes.interpretarOrdenNube('Modelos gratis de openrouter'), { tipo: 'GRATIS', proveedor: 'openrouter' });
    assert.deepEqual(nubes.interpretarOrdenNube('modelos gratis de sambanova'), { tipo: 'GRATIS', proveedor: 'sambanova' });
    assert.deepEqual(nubes.interpretarOrdenNube('borra las claves de groq'), { tipo: 'BORRAR', proveedor: 'groq' });
    assert.deepEqual(nubes.interpretarOrdenNube('modelo de openrouter qwen/qwen3-coder:free'),
        { tipo: 'MODELO', proveedor: 'openrouter', modelo: 'qwen/qwen3-coder:free' }, 'los dos puntos de :free sobreviven');
});

test('MIGRACIÓN one-shot: gpt-6-luna y claude-fable-5 pasan a deepseek-v4-1-flash-1017 UNA vez', () => {
    const dir = mkdtempSync(join(tmpdir(), 'marionett-config-'));
    fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ coarenaModelo: 'gpt-6-luna' }), 'utf8');
    const migrada = config.migrarConfig(dir);
    assert.equal(migrada.coarenaModelo, 'deepseek-v4-1-flash-1017', 'el pedido del usuario: de Luna a Flash');
    assert.ok(migrada.migracionesHechas.includes('coarena-flash-1017'));
    // Si DESPUÉS el usuario elige Luna otra vez, nadie se la vuelve a pisar:
    config.guardarConfig(dir, { coarenaModelo: 'gpt-6-luna' });
    const segunda = config.migrarConfig(dir);
    assert.equal(segunda.coarenaModelo, 'gpt-6-luna', 'one-shot de verdad: respeta la elección posterior');
    assert.equal(config.CONFIG_POR_DEFECTO.coarenaModelo, 'deepseek-v4-1-flash-1017');
    assert.equal(config.CONFIG_POR_DEFECTO.openrouterModelo, 'qwen/qwen3-coder:free');
    for (const campo of ['groqApiKeys', 'sambanovaApiKeys', 'coarenaApiKeys', 'openrouterApiKeys']) {
        assert.deepEqual(config.CONFIG_POR_DEFECTO[campo], [], 'listas de cuentas extra nacen vacías: ' + campo);
    }
});

test('GUARDIÁN: el panel de Configuración tiene las 4 empresas y acepta varias claves', () => {
    const html = fs.readFileSync(new URL('../renderer/configuracion.html', import.meta.url), 'utf8');
    for (const id of ['clave-groq', 'clave-sambanova', 'clave-coarena', 'clave-openrouter']) {
        assert.ok(html.includes('id="' + id + '"'), 'campo ' + id);
    }
    assert.ok(html.includes("split(/[\\s,;]+/)"), 'varias claves separadas por coma');
    assert.ok(html.includes("ApiKeys'] = claves"), 'guarda la lista completa (cuentas dobles)');
    assert.ok(/type="password"/.test(html), 'las claves no se muestran en claro');
});

test('GUARDIÁN: claves por teléfono y claves que se SUMAN sin pisarse', () => {
    const vinculo = fs.readFileSync(new URL('../main/vinculo/vinculo.js', import.meta.url), 'utf8');
    assert.ok(vinculo.includes('clave openrouter TU_CLAVE'), 'el teléfono anuncia cómo dar claves');
    const main = fs.readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    assert.ok(main.includes('const lista = actuales.concat(ordenClave.clave)'), '«clave X» AÑADE cuenta, no pisa la anterior');
    assert.ok(main.includes("guardarConfig(dirDatos, { [singular]: lista[0], [singular + 's']: lista })"), 'persiste clásico + lista');
    assert.ok(main.includes('migrarConfig(dirDatos)'), 'la migración corre al arrancar');
    assert.ok(main.includes("on.tipo === 'GRATIS'"), 'modelos gratis cableado');
    assert.ok(main.includes("on.tipo === 'BORRAR'"), 'borrar claves cableado');
});

test('CAMPO 2026-11-21: las TRES frases del usuario encienden el vínculo', () => {
    const vinculo = require('../main/vinculo/vinculo.js');
    // Tal cual las tecleó (ya normalizadas a llano: minúsculas sin tildes):
    assert.equal(vinculo.interpretarOrdenVinculo('vinculo telefono'), 'vincular');
    assert.equal(vinculo.interpretarOrdenVinculo('vincular mi telefono'), 'vincular');
    assert.equal(vinculo.interpretarOrdenVinculo('vincular telefono'), 'vincular');
    // Las clásicas siguen vivas, y las nuevas variantes también:
    assert.equal(vinculo.interpretarOrdenVinculo('vincula mi telefono'), 'vincular');
    assert.equal(vinculo.interpretarOrdenVinculo('conectar el celular'), 'vincular');
    assert.equal(vinculo.interpretarOrdenVinculo('desvincular telefono'), 'desvincular');
    assert.equal(vinculo.interpretarOrdenVinculo('desvincula mi telefono'), 'desvincular');
    // Y lo que NO es la orden no se la roba al chat:
    assert.equal(vinculo.interpretarOrdenVinculo('mi telefono esta lento'), null);
});

test('CAMPO 2026-11-21: Gemma «vacía» con 260 tokens — el texto estaba en thinking/<think>', async () => {
    const ollama = require('../main/ollama.js');
    const cfg = { ollamaModelo: 'gemma4:e2b' };
    const conRespuesta = (message) => async () => ({
        ok: true, status: 200, json: async () => ({ message })
    });
    // 1) content vacío, texto en message.thinking (el caso del registro):
    let r = await ollama.consultar(cfg, 's', 'p', conRespuesta({ content: '', thinking: 'El vínculo se activa así…' }));
    assert.equal(r.ok, true);
    assert.equal(r.texto, 'El vínculo se activa así…');
    // 2) <think> incrustado con respuesta después: se entrega SOLO la respuesta:
    r = await ollama.consultar(cfg, 's', 'p', conRespuesta({ content: '<think>hmm, veamos</think>La respuesta es 42.' }));
    assert.equal(r.ok, true);
    assert.equal(r.texto, 'La respuesta es 42.');
    // 3) TODO dentro de <think> (no quedó nada fuera): mejor eso que «vacía»:
    r = await ollama.consultar(cfg, 's', 'p', conRespuesta({ content: '<think>solo pensé esto</think>' }));
    assert.equal(r.ok, true);
    assert.equal(r.texto, 'solo pensé esto');
    // 4) vacío DE VERDAD sigue confesándose como vacío:
    r = await ollama.consultar(cfg, 's', 'p', conRespuesta({ content: '  ' }));
    assert.equal(r.ok, false);
    assert.ok(r.texto.includes('vacía') || r.texto.includes('vacias') || r.texto.includes('vacías'));
});

test('CAMPO 2026-11-21: el «Thinking Process» del reporte JAMÁS llega a una burbuja', () => {
    const razonamiento = require('../main/razonamiento.js');
    // El texto REAL que se filtró en el escritorio del usuario:
    const fuga = 'Thinking Process:\n\n1.  **Analyze the Request:**\n    *   **Role:** Marionett, assistant ' +
        'with a specific persona…\n2.  **Determine Persona/Tone (Marionett):** Warm, pícaro…\n' +
        '3.  **Draft Potential Comments…';
    assert.equal(razonamiento.esRazonamientoCrudo(fuga), true, 'detectado como monólogo crudo');
    // Un comentario legítimo pasa limpio:
    assert.equal(razonamiento.esRazonamientoCrudo('Ahí estás con tu navegador… ¿otra vez de compras? ' +
            String.fromCodePoint(0x1F440)), false);
    // Y el guardia está cableado donde nace la burbuja espontánea:
    const main = fs.readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    assert.ok(main.includes('razonamiento.esRazonamientoCrudo(texto)) return'), 'si es monólogo, CALLA');
    assert.ok(main.includes("split(/\\s+/).length > 40) return"), 'si es un ensayo, CALLA (pedí 25 palabras)');
});

test('sinMonologo: <think> fuera en Groq y en las nubes (DeepSeek, gpt-oss…)', async () => {
    const razonamiento = require('../main/razonamiento.js');
    assert.equal(razonamiento.sinMonologo('<think>mmm déjame ver</think>¡Lista tu app!'), '¡Lista tu app!');
    assert.equal(razonamiento.sinMonologo('<think>solo pensé</think>'), 'solo pensé', 'todo adentro: mejor eso que nada');
    assert.equal(razonamiento.sinMonologo('sin monólogo'), 'sin monólogo');
    // Vía Groq completa:
    const fG = async () => respuestaOk('<think>reasoning…</think>Hola desde Groq');
    const rG = await groq.consultar({ groqApiKey: 'gsk_x', groqModelo: 'openai/gpt-oss-20b' }, 's', 'p', fG);
    assert.equal(rG.texto, 'Hola desde Groq');
    // Vía nubes completa (DeepSeek en Coarena):
    const fN = async () => respuestaOk('<think>deep thinking</think>Hola desde la nube');
    const rN = await nubes.consultar({ coarenaApiKey: 'K-000000' }, 'coarena', 's', 'p', fN);
    assert.equal(rN.texto, 'Hola desde la nube');
});

test('CAMPO 2026-11-21 (2ª fuga): a Ollama se le pide think:false; si no lo conoce, se adapta', async () => {
    const ollama = require('../main/ollama.js');
    ollama.reiniciarThink();
    const cuerpos = [];
    const fBien = async (_u, opts) => {
        cuerpos.push(JSON.parse(opts.body));
        return { ok: true, status: 200, json: async () => ({ message: { content: 'Hola pues' } }) };
    };
    await ollama.consultar({ ollamaModelo: 'gemma4:e2b' }, 's', 'hola', fBien);
    assert.equal(cuerpos[0].think, false, 'la respuesta, no el ensayo');
    // Ollama viejo que no conoce «think»: error con la palabra → reintenta sin el campo:
    ollama.reiniciarThink();
    const cuerpos2 = [];
    const fViejo = async (_u, opts) => {
        const c = JSON.parse(opts.body);
        cuerpos2.push(c);
        if ('think' in c) return { ok: false, status: 400, text: async () => 'model does not support thinking options' };
        return { ok: true, status: 200, json: async () => ({ message: { content: 'sin think, igual hablo' } }) };
    };
    const r = await ollama.consultar({ ollamaModelo: 'gemma4:e2b' }, 's', 'hola', fViejo);
    assert.equal(r.ok, true);
    assert.equal(r.texto, 'sin think, igual hablo');
    assert.equal(cuerpos2.length, 2, 'un solo reintento, adaptado');
    assert.ok(!('think' in cuerpos2[1]));
    ollama.reiniciarThink();
});

test('CAMPO 2026-11-21 (2ª fuga): el monólogo del «hola» JAMÁS llega a la burbuja', async () => {
    // El texto REAL de la fuga del chat (recortado):
    const fuga = 'Thinking Process:\n\n1.  **Analyze the Request:** The user said "hola" (hello).\n' +
        '2.  **Analyze the Persona (Marionett):**\n    *   **Role:** Assistant with an avatar…\n' +
        '4.  **Draft the Response (Internal Monologue &amp; Refinement):**…';
    // 1) Si viene como message.thinking de Ollama, NO se rescata:
    const ollama = require('../main/ollama.js');
    ollama.reiniciarThink();
    const fThinking = async () => ({ ok: true, status: 200, json: async () => ({ message: { content: '', thinking: fuga } }) });
    const r1 = await ollama.consultar({ ollamaModelo: 'gemma4:e2b' }, 's', 'hola', fThinking);
    assert.equal(r1.ok, false, 'mejor vacía honesta que el monólogo');
    // 2) Si viene como content normal (gpt-oss cortado a media frase), el
    //    GUARDIÁN DE LA BURBUJA en cerebro.responder lo intercepta:
    const fGroq = async () => respuestaOk(fuga);
    const r2 = await cerebro.responder({ motor: 'groq', groqApiKey: 'gsk_x', groqModelo: 'openai/gpt-oss-20b' },
        [{ rol: 'usuario', texto: 'hola' }], fGroq);
    assert.equal(r2.ok, false);
    assert.ok(r2.texto.includes('razonar en voz alta'), 'confiesa qué pasó y qué hacer');
    assert.ok(!r2.texto.includes('Analyze'), 'ni una palabra del monólogo se asoma');
    // 3) Una respuesta normal pasa intacta por el guardián:
    const r3 = await cerebro.responder({ motor: 'groq', groqApiKey: 'gsk_x', groqModelo: 'openai/gpt-oss-20b' },
        [{ rol: 'usuario', texto: 'hola' }], async () => respuestaOk('¡Hola! ¿Qué hacemos hoy?'));
    assert.equal(r3.ok, true);
    assert.equal(r3.texto, '¡Hola! ¿Qué hacemos hoy?');
});

test('gpt-oss en el chat de Groq va con reasoning_effort low (que hable, no que ensaye)', async () => {
    const cuerpos = [];
    const f = async (_u, opts) => { cuerpos.push(JSON.parse(opts.body)); return respuestaOk('¡Hola!'); };
    await groq.responder({ groqApiKey: 'gsk_x', groqModelo: 'openai/gpt-oss-20b' },
        [{ rol: 'usuario', texto: 'hola' }], f);
    assert.equal(cuerpos[0].reasoning_effort, 'low');
    // Y un modelo no-razonador no lleva el campo (no romper nada):
    await groq.responder({ groqApiKey: 'gsk_x', groqModelo: 'llama-3.3-70b-versatile' },
        [{ rol: 'usuario', texto: 'hola' }], f);
    assert.ok(!('reasoning_effort' in cuerpos[1]));
});
