/** Pruebas E5a: cliente Ollama (fetch falso), enrutador de cerebros y
 *  órdenes por chat para cambiar de motor. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ollama = require('../main/ollama.js');
const cerebro = require('../main/cerebro.js');
const groq = require('../main/groq.js');

function fetchDeChat(respuesta, capturar) {
    return async (url, opts) => {
        if (capturar) capturar.push({ url, cuerpo: opts && opts.body ? JSON.parse(opts.body) : null });
        if (url.endsWith('/api/tags')) {
            return { ok: true, json: async () => respuesta.tags };
        }
        return { ok: true, json: async () => respuesta.chat };
    };
}

/* ------------------------------------------------------------------ */
/* Cliente Ollama                                                      */
/* ------------------------------------------------------------------ */

test('ollama: responder arma system+memoria+historial y lee la respuesta', async () => {
    const capturado = [];
    const f = fetchDeChat({ chat: { message: { content: '  ¡Hola desde Gemma!  ' } } }, capturado);
    const r = await ollama.responder(
        { ollamaModelo: 'gemma4:e2b' },
        [{ rol: 'usuario', texto: 'hola' }, { rol: 'marionett', texto: 'qué tal' }],
        f, 'MEMORIA: le gusta el rock');
    assert.equal(r.ok, true);
    assert.equal(r.texto, '¡Hola desde Gemma!');
    const cuerpo = capturado[0].cuerpo;
    assert.equal(cuerpo.model, 'gemma4:e2b');
    assert.equal(cuerpo.stream, false);
    assert.equal(cuerpo.messages[0].role, 'system');
    assert.ok(cuerpo.messages[0].content.includes(groq.MENSAJE_SISTEMA.slice(0, 30)));
    assert.ok(cuerpo.messages[0].content.includes('le gusta el rock'));
    assert.deepEqual(cuerpo.messages.slice(1).map((m) => m.role), ['user', 'assistant']);
    assert.ok(capturado[0].url.includes('127.0.0.1:11434/api/chat'));
});

test('ollama: consultar manda el encargo con temperatura baja', async () => {
    const capturado = [];
    const f = fetchDeChat({ chat: { message: { content: '{"accion":"esperar"}' } } }, capturado);
    const r = await ollama.consultar({ ollamaPuerto: 12345 }, 'ERES X', 'decide', f);
    assert.equal(r.ok, true);
    assert.ok(capturado[0].url.includes('12345'));
    assert.equal(capturado[0].cuerpo.options.temperature, 0.2);
    assert.equal(capturado[0].cuerpo.messages[0].content, 'ERES X');
});

test('ollama: errores honestos — apagado, modelo ausente, vacío', async () => {
    const caido = await ollama.responder({}, [{ rol: 'usuario', texto: 'hola' }],
        async () => { throw new Error('fetch failed: ECONNREFUSED'); });
    assert.equal(caido.ok, false);
    assert.ok(caido.texto.includes('ollama.com'));

    const sinModelo = await ollama.responder({}, [{ rol: 'usuario', texto: 'hola' }],
        async () => ({ ok: false, status: 404, text: async () => 'model not found' }));
    assert.equal(sinModelo.ok, false);
    assert.ok(sinModelo.texto.includes('ollama pull'));

    const vacio = await ollama.responder({}, [{ rol: 'usuario', texto: 'hola' }],
        fetchDeChat({ chat: { message: { content: '' } } }));
    assert.equal(vacio.ok, false);
});

test('ollama: salud detecta vivo/muerto y si el modelo está', async () => {
    const vivoCon = await ollama.salud({ ollamaModelo: 'gemma4:e2b' },
        fetchDeChat({ tags: { models: [{ name: 'gemma4:e2b' }, { name: 'llama3:8b' }] } }));
    assert.deepEqual([vivoCon.vivo, vivoCon.tieneModelo], [true, true]);

    const vivoSin = await ollama.salud({ ollamaModelo: 'gemma4:12b' },
        fetchDeChat({ tags: { models: [{ name: 'gemma4:e2b' }] } }));
    assert.deepEqual([vivoSin.vivo, vivoSin.tieneModelo], [true, false]);
    assert.deepEqual(vivoSin.modelos, ['gemma4:e2b']);

    const muerto = await ollama.salud({}, async () => { throw new Error('ECONNREFUSED'); });
    assert.equal(muerto.vivo, false);
});

/* ------------------------------------------------------------------ */
/* Enrutador                                                           */
/* ------------------------------------------------------------------ */

test('cerebro: enruta al motor correcto según config.motor', async () => {
    const rutas = [];
    const f = async (url, opts) => {
        rutas.push(url);
        return url.includes('127.0.0.1')
            ? { ok: true, json: async () => ({ message: { content: 'local' } }) }
            : { ok: true, json: async () => ({ choices: [{ message: { content: 'nube' } }] }) };
    };
    const local = await cerebro.responder({ motor: 'ollama' }, [{ rol: 'usuario', texto: 'x' }], f);
    assert.equal(local.texto, 'local');
    const nube = await cerebro.responder({ motor: 'groq', groqApiKey: 'k', groqModelo: 'm' },
        [{ rol: 'usuario', texto: 'x' }], f);
    assert.equal(nube.texto, 'nube');
    assert.ok(rutas[0].includes('127.0.0.1'));
    assert.ok(rutas[1].includes('groq.com'));
    // Sin motor en config → groq (compatibilidad con configs viejas).
    assert.equal(cerebro.motorDe({}), 'groq');
});

/* ------------------------------------------------------------------ */
/* Órdenes por chat                                                    */
/* ------------------------------------------------------------------ */

test('cerebro: las órdenes de motor se entienden con variantes', () => {
    assert.equal(cerebro.interpretarOrdenMotor('usa el cerebro local'), 'ollama');
    assert.equal(cerebro.interpretarOrdenMotor('Usa Ollama'), 'ollama');
    assert.equal(cerebro.interpretarOrdenMotor('cambia a gemma'), 'ollama');
    assert.equal(cerebro.interpretarOrdenMotor('usa groq'), 'groq');
    assert.equal(cerebro.interpretarOrdenMotor('usa la nube'), 'groq');
    assert.equal(cerebro.interpretarOrdenMotor('¿Qué cerebro usas?'), 'estado');
    assert.equal(cerebro.interpretarOrdenMotor('¿qué modelo estás usando?'), 'estado');
    assert.equal(cerebro.interpretarOrdenMotor('usa la cabeza'), null);
    assert.equal(cerebro.interpretarOrdenMotor('hola'), null);
    assert.equal(cerebro.interpretarModeloOllama('usa el modelo gemma4:12b'), 'gemma4:12b');
    assert.equal(cerebro.interpretarModeloOllama('usa el modelo'), null);
});

test('cerebro: cambiar a local exige que Ollama viva y tenga el modelo', async () => {
    // Muerto → no cambia, explica instalación.
    const muerto = await cerebro.procesarOrdenMotor('ollama', { ollamaModelo: 'gemma4:e2b' },
        async () => { throw new Error('ECONNREFUSED'); });
    assert.equal(muerto.nuevoMotor, undefined);
    assert.ok(muerto.texto.includes('ollama.com'));
    assert.ok(muerto.texto.includes('4.6 GB'));

    // Vivo sin modelo → no cambia, da el pull exacto.
    const sinModelo = await cerebro.procesarOrdenMotor('ollama', { ollamaModelo: 'gemma4:e2b' },
        fetchDeChat({ tags: { models: [{ name: 'otro:1b' }] } }));
    assert.equal(sinModelo.nuevoMotor, undefined);
    assert.ok(sinModelo.texto.includes('ollama pull gemma4:e2b'));
    assert.ok(sinModelo.texto.includes('otro:1b'));

    // Vivo con modelo → cambia.
    const listo = await cerebro.procesarOrdenMotor('ollama', { ollamaModelo: 'gemma4:e2b' },
        fetchDeChat({ tags: { models: [{ name: 'gemma4:e2b' }] } }));
    assert.equal(listo.nuevoMotor, 'ollama');
    assert.ok(listo.texto.includes('Cerebro local activado'));

    // Volver a groq siempre se puede, sin red.
    const vuelta = await cerebro.procesarOrdenMotor('groq', { motor: 'ollama' });
    assert.equal(vuelta.nuevoMotor, 'groq');

    // Estado describe el motor vigente.
    const estado = await cerebro.procesarOrdenMotor('estado', { motor: 'ollama', ollamaModelo: 'gemma4:e2b' });
    assert.ok(estado.texto.includes('LOCAL'));
    assert.ok(estado.texto.includes('gemma4:e2b'));
});

/* ------------------------------------------------------------------ */
/* E5a.1: afinado de velocidad local                                   */
/* ------------------------------------------------------------------ */

test('ollama: keep_alive, contexto corto y respuesta acotada en local', async () => {
    const capturado = [];
    const f = fetchDeChat({ chat: { message: { content: 'ok' } } }, capturado);
    const historial = [];
    for (let i = 0; i < 30; i++) historial.push({ rol: i % 2 ? 'marionett' : 'usuario', texto: 'v' + i });
    await ollama.responder({}, historial, f);
    const cuerpo = capturado[0].cuerpo;
    assert.equal(cuerpo.keep_alive, '60m');          // el modelo no se descarga solo
    assert.equal(cuerpo.messages.length, 1 + 10);    // system + 10 vueltas (no 20)
    assert.equal(cuerpo.options.num_predict, 260);   // burbuja, no ensayo
    // keep_alive configurable
    await ollama.responder({ ollamaKeepAlive: '-1' }, historial, f);
    assert.equal(capturado[1].cuerpo.keep_alive, '-1');
});

/* ------------------------------------------------------------------ */
/* Bug 2026-11-15: «no tiene gemma4:e2b» con el modelo YA instalado    */
/* ------------------------------------------------------------------ */

test('ollama: si el chat da 404 muestra el error CRUDO y la lista real, sin asumir', async () => {
    const config = { ollamaModelo: 'gemma4:e2b', ollamaPuerto: 11434 };
    const fetchFalso = async (url) => {
        if (url.endsWith('/api/tags')) {
            return { ok: true, json: async () => ({ models: [{ name: 'gemma4:e2b' }, { name: 'gemma4:12b' }] }) };
        }
        return { ok: false, status: 404, text: async () => 'model "gemma4:e2b" not found' };
    };
    const r = await ollama.responder(config, [{ rol: 'usuario', texto: 'hola' }], fetchFalso);
    assert.equal(r.ok, false);
    assert.ok(r.texto.includes('Error crudo'));
    assert.ok(r.texto.includes('not found'));
    assert.ok(r.texto.includes('gemma4:12b'));            // la lista REAL, con pruebas
    assert.ok(r.texto.includes('usa el modelo'));
    assert.ok(!r.texto.includes('una sola vez'));          // nunca más el mensaje que asumía
});

test('ollama: el match de modelo tolera mayúsculas y espacios colados', async () => {
    const fetchTags = async () => ({ ok: true, json: async () => ({ models: [{ name: 'Gemma4:E2B' }] }) });
    const s = await ollama.salud({ ollamaModelo: ' gemma4:e2b ' }, fetchTags);
    assert.equal(s.vivo, true);
    assert.equal(s.tieneModelo, true);
});

test('cerebro: «¿qué cerebro usas?» reporta la lista real y avisa el desajuste', async () => {
    const config = { motor: 'ollama', ollamaModelo: 'gemma4:e2b' };
    const fetchTags = async () => ({ ok: true, json: async () => ({ models: [{ name: 'gemma4:12b' }] }) });
    const r = await cerebro.procesarOrdenMotor('estado', config, fetchTags);
    assert.ok(r.texto.includes('gemma4:12b'));
    assert.ok(r.texto.includes('NO aparece tal cual'));
    // y cuando sí cuadra, lo dice
    const fetchOk = async () => ({ ok: true, json: async () => ({ models: [{ name: 'gemma4:e2b' }] }) });
    const r2 = await cerebro.procesarOrdenMotor('estado', config, fetchOk);
    assert.ok(r2.texto.includes('todo cuadra'));
});

/* ------------------------------------------------------------------ */
/* 2026-11-15 ronda 2: servidor vivo con lista VACÍA — mirar el DISCO  */
/* ------------------------------------------------------------------ */

import fs2 from 'node:fs';
import os2 from 'node:os';
import path2 from 'node:path';

/** Crea un árbol models/manifests de mentira con los modelos dados. */
function armarDiscoFalso(modelos) {
    const base = fs2.mkdtempSync(path2.join(os2.tmpdir(), 'ollama-disco-'));
    for (const m of modelos) {
        const [nombre, tag] = m.split(':');
        const d = path2.join(base, 'manifests', 'registry.ollama.ai', 'library', nombre, tag);
        fs2.mkdirSync(path2.dirname(d), { recursive: true });
        fs2.writeFileSync(d, '{}');
    }
    return base;
}

test('ollama: modelosEnDisco lee el árbol de manifests tal cual Ollama lo guarda', () => {
    const base = armarDiscoFalso(['gemma4:e2b', 'gemma4:12b']);
    const r = ollama.modelosEnDisco([base]);
    assert.equal(r.length, 1);
    assert.deepEqual(r[0].modelos.sort(), ['gemma4:12b', 'gemma4:e2b']);
    assert.ok(ollama.informeDisco([base]).includes('gemma4:e2b'));
    // Carpeta inexistente: ni truena ni inventa.
    assert.deepEqual(ollama.modelosEnDisco(['/no/existe/jamas']), []);
    assert.equal(ollama.informeDisco(['/no/existe/jamas']), '');
});

test('ollama: 404 con lista vacía + modelos en disco => veredicto DOS OLLAMAS', async () => {
    const base = armarDiscoFalso(['gemma4:e2b']);
    const previo = process.env.OLLAMA_MODELS;
    process.env.OLLAMA_MODELS = base;   // el código lee esta variable, como Ollama real
    try {
        const config = { ollamaModelo: 'gemma4:e2b' };
        const fetchFalso = async (url) => url.endsWith('/api/tags')
            ? { ok: true, json: async () => ({ models: [] }) }
            : { ok: false, status: 404, text: async () => "model 'gemma4:e2b' not found" };
        const r = await ollama.responder(config, [{ rol: 'usuario', texto: 'hola' }], fetchFalso);
        assert.equal(r.ok, false);
        assert.ok(r.texto.includes('En tu disco'));
        assert.ok(r.texto.includes('gemma4:e2b'));
        assert.ok(r.texto.includes('PISTA CLAVE'));
        assert.ok(r.texto.includes('dos Ollamas'));
    } finally {
        if (previo === undefined) delete process.env.OLLAMA_MODELS;
        else process.env.OLLAMA_MODELS = previo;
    }
});

test('cerebro estado: lista vacía + disco con modelos => avisa dos Ollamas y cómo salir', async () => {
    const base = armarDiscoFalso(['gemma4:12b']);
    const previo = process.env.OLLAMA_MODELS;
    process.env.OLLAMA_MODELS = base;
    try {
        const config = { motor: 'ollama', ollamaModelo: 'gemma4:e2b' };
        const fetchVacio = async () => ({ ok: true, json: async () => ({ models: [] }) });
        const r = await cerebro.procesarOrdenMotor('estado', config, fetchVacio);
        assert.ok(r.texto.includes('PISTA CLAVE'));
        assert.ok(r.texto.includes('gemma4:12b'));     // lo que el disco SÍ tiene
        assert.ok(r.texto.includes('Quit'));            // la salida concreta
    } finally {
        if (previo === undefined) delete process.env.OLLAMA_MODELS;
        else process.env.OLLAMA_MODELS = previo;
    }
});

/* ------------------------------------------------------------------ */
/* 2026-11-15 ronda 3: la carpeta REAL de modelos según server.log     */
/* ------------------------------------------------------------------ */

test('ollama: dirModelosSegunLog saca la ÚLTIMA ruta impresa en server.log', () => {
    const dir = fs2.mkdtempSync(path2.join(os2.tmpdir(), 'ollama-log-'));
    const log = path2.join(dir, 'server.log');
    fs2.writeFileSync(log,
        'time=...: config OLLAMA_MODELS:C:\\Users\\yo\\.ollama\\models OLLAMA_HOST:...\n' +
        'otra linea cualquiera\n' +
        'time=...: config OLLAMA_MODELS:D:\\ollama\\models OLLAMA_HOST:...\n');
    assert.equal(ollama.dirModelosSegunLog(log), 'D:\\ollama\\models');
    // Log inexistente: null, sin truenos.
    assert.equal(ollama.dirModelosSegunLog(path2.join(dir, 'no-existe.log')), null);
});

test('mayordomo: su `ollama serve` nace mirando la carpeta donde SÍ hay modelos', async () => {
    const { createRequire } = await import('node:module');
    const req = createRequire(import.meta.url);
    const mayordomoMod2 = req('../main/mayordomo.js');
    const base = armarDiscoFalso(['gemma4:e2b']);
    const previo = process.env.OLLAMA_MODELS;
    delete process.env.OLLAMA_MODELS;
    process.env.OLLAMA_MODELS = base;   // simula modelos reales en una carpeta no estándar
    try {
        const d = mayordomoMod2.definicionesPorDefecto('/raiz', {});
        const c = d.ollama.comando();
        assert.equal(c.env.OLLAMA_MODELS, base);   // el serve hijo hereda la carpeta correcta
    } finally {
        if (previo === undefined) delete process.env.OLLAMA_MODELS;
        else process.env.OLLAMA_MODELS = previo;
    }
});

test('GUARDIÁN: las órdenes de cerebro esperan al mayordomo (nada de «no responde» por impaciencia)', () => {
    const main = fs2.readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    const veces = (main.match(/mayordomo\.asegurar\('ollama'\)/g) || []).length;
    assert.ok(veces >= 2, 'asegurar(ollama) debe estar antes de procesarOrdenMotor Y de cerebro.responder');
});

/* ------------------------------------------------------------------ */
/* 2026-11-15 ronda 4: rastreador profundo de bodegas de Ollama        */
/* ------------------------------------------------------------------ */

test('ollama: buscarModelosProfundo halla una bodega escondida a 3 niveles, con peso', async () => {
    const raiz = fs2.mkdtempSync(path2.join(os2.tmpdir(), 'rastreo-'));
    // Bodega escondida: raiz/juegos/ia/ollama/{manifests,blobs}
    const bodega = path2.join(raiz, 'juegos', 'ia', 'ollama');
    const d = path2.join(bodega, 'manifests', 'registry.ollama.ai', 'library', 'gemma4', 'e2b');
    fs2.mkdirSync(path2.dirname(d), { recursive: true });
    fs2.writeFileSync(d, '{}');
    fs2.mkdirSync(path2.join(bodega, 'blobs'), { recursive: true });
    fs2.writeFileSync(path2.join(bodega, 'blobs', 'sha256-abc'), Buffer.alloc(200000));
    // Señuelos: carpeta podada y carpeta vacía
    fs2.mkdirSync(path2.join(raiz, 'node_modules', 'ollama', 'manifests'), { recursive: true });
    fs2.mkdirSync(path2.join(raiz, 'vacia'), { recursive: true });

    const hallados = await ollama.buscarModelosProfundo([raiz], 6);
    assert.equal(hallados.length, 1);
    assert.equal(hallados[0].dir, bodega);
    assert.deepEqual(hallados[0].modelos, ['gemma4:e2b']);
    assert.equal(typeof hallados[0].pesoGB, 'number');
    // Sin bodegas: lista vacía, sin truenos.
    assert.deepEqual(await ollama.buscarModelosProfundo([path2.join(raiz, 'vacia')], 3), []);
});

test('cerebro estado: servidor vacío + disco vacío => consejo honesto con el rastreador', async () => {
    const previo = process.env.OLLAMA_MODELS;
    process.env.OLLAMA_MODELS = fs2.mkdtempSync(path2.join(os2.tmpdir(), 'sin-nada-'));
    try {
        const config = { motor: 'ollama', ollamaModelo: 'gemma4:e2b' };
        const fetchVacio = async () => ({ ok: true, json: async () => ({ models: [] }) });
        const r = await cerebro.procesarOrdenMotor('estado', config, fetchVacio);
        assert.ok(r.texto.includes('busca mis modelos de ollama'));
        assert.ok(r.texto.includes('ollama pull gemma4:e2b'));
        assert.ok(!r.texto.includes('con uno de los que sí existen'));   // nunca más el consejo imposible
    } finally {
        if (previo === undefined) delete process.env.OLLAMA_MODELS;
        else process.env.OLLAMA_MODELS = previo;
    }
});

test('GUARDIÁN: main.js atiende «busca mis modelos de ollama» en segundo plano', () => {
    const main = fs2.readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    assert.ok(main.includes('ollamaBuscarProfundo'));
    assert.ok(/busca\|rastrea\|encuentra/.test(main));
});

/* ------------------------------------------------------------------ */
/* 2026-11-15 ronda 5: el informe del disco JAMÁS vuelve a mentir      */
/* ------------------------------------------------------------------ */

test('ollama: informeDisco ve la bodega RECORDADA en config (el 15/11 mintió por no mirarla)', () => {
    const base = armarDiscoFalso(['gemma4:e2b', 'gemma4:12b']);
    const config = { ollamaDirModelos: base };
    assert.ok(ollama.informeDisco(undefined, config).includes('gemma4:12b'));
    // Y el mensaje de rechazo del chat también la ve:
    return (async () => {
        const fetchFalso = async (url) => url.endsWith('/api/tags')
            ? { ok: true, json: async () => ({ models: [] }) }
            : { ok: false, status: 404, text: async () => 'not found' };
        const r = await ollama.responder({ ollamaModelo: 'gemma4:e2b', ollamaDirModelos: base },
            [{ rol: 'usuario', texto: 'hola' }], fetchFalso);
        assert.ok(r.texto.includes('En tu disco'));
        assert.ok(r.texto.includes('gemma4:e2b'));
        assert.ok(!r.texto.includes('tampoco encuentro'));
    })();
});

test('cerebro estado: con la bodega en config, el veredicto muestra los modelos del disco', async () => {
    const base = armarDiscoFalso(['gemma4:e2b']);
    const config = { motor: 'ollama', ollamaModelo: 'gemma4:e2b', ollamaDirModelos: base };
    const fetchVacio = async () => ({ ok: true, json: async () => ({ models: [] }) });
    const r = await cerebro.procesarOrdenMotor('estado', config, fetchVacio);
    assert.ok(r.texto.includes('En tu disco'));
    assert.ok(r.texto.includes('gemma4:e2b'));
    assert.ok(r.texto.includes('PISTA CLAVE'));   // servidor vacío + disco lleno
});
