/** Pruebas E6b: nubes potentes (SambaNova/Coarena) — contrato OpenAI,
 *  claves que no se filtran, enrutador a 4 motores. Fetch SIEMPRE falso. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
const nubes = require('../main/nubes.js');
const cerebro = require('../main/cerebro.js');

const respuestaOk = (texto) => ({
    ok: true, status: 200,
    json: async () => ({ choices: [{ message: { content: texto } }] })
});

test('interpretarOrdenClave: capta la clave CRUDA y no confunde otras frases', () => {
    assert.deepEqual(nubes.interpretarOrdenClave('clave sambanova Abc123XYZ-key'),
        { proveedor: 'sambanova', clave: 'Abc123XYZ-key' });
    assert.deepEqual(nubes.interpretarOrdenClave('  Clave COARENA sk-co-99887766  '),
        { proveedor: 'coarena', clave: 'sk-co-99887766' });
    assert.equal(nubes.interpretarOrdenClave('clave sambanova corta'), null, 'mínimo 8 caracteres');
    assert.equal(nubes.interpretarOrdenClave('la clave de mi casa es 1234'), null);
    assert.equal(nubes.interpretarOrdenClave('clave sambanova dos partes aqui'), null);
});

test('enmascarar: una clave jamás se muestra entera', () => {
    const m = nubes.enmascarar('sk-super-secreta-de-51-caracteres-abcdefghijk9f');
    assert.ok(!m.includes('secreta'));
    assert.ok(m.startsWith('sk-s…'));
    assert.equal(nubes.enmascarar('corta'), '(oculta)');
});

test('llamada: URL, Bearer y modelo correctos por proveedor', async () => {
    const vistos = [];
    const fetchFalso = async (url, opts) => { vistos.push({ url, opts }); return respuestaOk('hola'); };
    const cfg = { sambanovaApiKey: 'SN-KEY', coarenaApiKey: 'CO-KEY', coarenaModelo: 'claude-fable-5' };
    await nubes.consultar(cfg, 'sambanova', 'sys', 'hola', fetchFalso);
    await nubes.consultar(cfg, 'coarena', 'sys', 'hola', fetchFalso);
    assert.equal(vistos[0].url, 'https://api.sambanova.ai/v1/chat/completions');
    assert.equal(vistos[0].opts.headers.Authorization, 'Bearer SN-KEY');
    assert.equal(JSON.parse(vistos[0].opts.body).model, 'DeepSeek-V3.1');
    assert.equal(vistos[1].url, 'https://coarena.ai/api/v1/chat/completions');
    assert.equal(JSON.parse(vistos[1].opts.body).model, 'claude-fable-5');
});

test('errores con nombre y apellido: sin clave, 401, 429, modelo malo', async () => {
    const sin = await nubes.consultar({}, 'coarena', 's', 'p', async () => respuestaOk('x'));
    assert.equal(sin.ok, false);
    assert.ok(sin.texto.includes('clave coarena'));
    const f = (status, detalle) => async () => ({ ok: false, status, text: async () => detalle || '' });
    const cfg = { coarenaApiKey: 'CO-KEY' };
    assert.ok((await nubes.consultar(cfg, 'coarena', 's', 'p', f(401))).texto.includes('rechazó la clave'));
    assert.ok((await nubes.consultar(cfg, 'coarena', 's', 'p', f(429))).texto.includes('límite'));
    assert.ok((await nubes.consultar(cfg, 'coarena', 's', 'p', f(404, 'model not found'))).texto.includes('modelos de coarena'));
});

test('cerebro a 4 motores: motorDe, órdenes de chat y despacho', async () => {
    assert.equal(cerebro.motorDe({ motor: 'sambanova' }), 'sambanova');
    assert.equal(cerebro.motorDe({ motor: 'coarena' }), 'coarena');
    assert.equal(cerebro.motorDe({ motor: 'raro' }), 'groq', 'desconocido cae a groq');
    assert.equal(cerebro.interpretarOrdenMotor('usa sambanova'), 'sambanova');
    assert.equal(cerebro.interpretarOrdenMotor('activa coarena'), 'coarena');
    const vistos = [];
    const fetchFalso = async (url) => { vistos.push(url); return respuestaOk('ok'); };
    await cerebro.consultar({ motor: 'coarena', coarenaApiKey: 'K' }, 's', 'p', fetchFalso);
    assert.ok(vistos[0].startsWith('https://coarena.ai/'), 'el despacho llega a la nube correcta');
});

test('procesarOrdenMotor: sin clave pide la clave; con clave activa y persiste', async () => {
    const sin = await cerebro.procesarOrdenMotor('sambanova', { motor: 'groq' }, async () => respuestaOk(''));
    assert.equal(sin.nuevoMotor, undefined);
    assert.ok(sin.texto.includes('clave sambanova'));
    const con = await cerebro.procesarOrdenMotor('sambanova', { motor: 'groq', sambanovaApiKey: 'SN' }, async () => respuestaOk(''));
    assert.equal(con.nuevoMotor, 'sambanova');
    assert.ok(con.texto.includes('SambaNova'));
});

test('CAMPO 2026-11-21: «modelo de coarena  <gpt-6-luna>» (doble espacio y <>) SÍ se entiende', () => {
    // Tal cual lo tecleó el usuario — antes caía al cerebro chico, que
    // fabulaba «Entendido, usaremos gpt-6-luna» SIN guardar nada.
    assert.deepEqual(nubes.interpretarOrdenNube('modelo de coarena  gpt-6-luna'),
        { tipo: 'MODELO', proveedor: 'coarena', modelo: 'gpt-6-luna' });
    assert.deepEqual(nubes.interpretarOrdenNube('modelo de coarena <gpt-6-luna>'),
        { tipo: 'MODELO', proveedor: 'coarena', modelo: 'gpt-6-luna' });
    assert.deepEqual(nubes.interpretarOrdenNube('Modelo de SambaNova «DeepSeek-V3.1»'),
        { tipo: 'MODELO', proveedor: 'sambanova', modelo: 'DeepSeek-V3.1' },
        'conserva las MAYÚSCULAS del modelo (SambaNova es sensible)');
    assert.deepEqual(nubes.interpretarOrdenNube('Modelos de coarena'),
        { tipo: 'LISTAR', proveedor: 'coarena' });
});

test('CAMPO 2026-11-21: 402 dice la VERDAD (modelo de pago), no «no existe»', async () => {
    const f = async () => ({ ok: false, status: 402, text: async () => 'payment required' });
    const r = await nubes.consultar({ coarenaApiKey: 'CO-KEY' }, 'coarena', 's', 'p', f);
    assert.equal(r.ok, false);
    assert.ok(r.texto.includes('402'));
    assert.ok(r.texto.includes('capa gratuita'), 'diagnóstico correcto: es de pago');
    assert.ok(r.texto.includes('modelos gratis de coarena'), 'y da la salida buena: los GRATIS');
    assert.ok(!r.texto.includes('no acepta el modelo'), 'ya no miente con «no existe»');
});

test('interpretarOrdenNube: listar, fijar modelo, estado', () => {
    assert.deepEqual(nubes.interpretarOrdenNube('modelos de coarena'), { tipo: 'LISTAR', proveedor: 'coarena' });
    assert.deepEqual(nubes.interpretarOrdenNube('modelo de sambanova gpt-oss-120b'),
        { tipo: 'MODELO', proveedor: 'sambanova', modelo: 'gpt-oss-120b' });
    assert.deepEqual(nubes.interpretarOrdenNube('estado de nubes'), { tipo: 'ESTADO' });
    assert.equal(nubes.interpretarOrdenNube('modelos de ollama'), null);
});

test('GUARDIÁN anti-fuga: la clave se intercepta ANTES del historial y el ZIP nace limpio', () => {
    const main = fs.readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    const iHistorial = main.indexOf("historial.push({ rol: 'usuario', texto: limpio })");
    const iClave = main.indexOf('nubes.interpretarOrdenClave(limpio)');
    assert.ok(iClave > -1 && iClave < iHistorial, 'la orden con clave muere antes de anotarse');
    assert.ok(main.includes('nubes.enmascarar('), 'la confirmación solo enmascara');
    const { CONFIG_POR_DEFECTO } = require('../main/config.js');
    assert.equal(CONFIG_POR_DEFECTO.sambanovaApiKey, '', 'config por defecto SIN claves');
    assert.equal(CONFIG_POR_DEFECTO.coarenaApiKey, '', 'config por defecto SIN claves');
});
