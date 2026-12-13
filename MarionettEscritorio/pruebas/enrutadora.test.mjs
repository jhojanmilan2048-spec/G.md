/**
 * Pruebas de la ENRUTADORA (E11a): prefiltro, JSON blindado, validación
 * paranoica y — la joya — tests CRUZADOS: cada orden canónica debe
 * despertar DE VERDAD al módulo destino.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const enr = require('../main/mente/enrutadora');
const buscadora = require('../main/navegante/buscadora');
const lector = require('../main/navegante/lector');
const piloto = require('../main/navegante/piloto');
const oficinista = require('../main/oficina/oficinista');
const recordatorios = require('../main/mascota/recordatorios');
const webera = require('../main/oficina/webera');

test('prefiltro: la charla pura no paga LLM; los pedidos reales sí pasan', () => {
    for (const no of ['hola', 'jaja ok', 'te quiero', 'si', 'gracias']) {
        assert.equal(enr.parecePedido(no), false, no);
    }
    for (const si of ['oye no me acuerdo cuándo erupcionó el Ubinas, ¿puedes ver?',
        'necesito un informe en word de la cultura nazca',
        'pon lofi en youtube porfa', '¿a cuánto está el dólar hoy?']) {
        assert.equal(enr.parecePedido(si), true, si);
    }
});

test('extraerJson: aguanta ruido alrededor y llaves dentro de cadenas', () => {
    assert.deepEqual(enr.extraerJson('Claro: {"herramienta":"buscar","argumentos":{"consulta":"a {b}"}} listo'),
        { herramienta: 'buscar', argumentos: { consulta: 'a {b}' } });
    assert.equal(enr.extraerJson('sin json aquí'), null);
    assert.equal(enr.extraerJson('{"rota": '), null);
});

test('validar: herramienta desconocida, arg faltante, URL fea o sitio raro → null', () => {
    assert.equal(enr.validar({ herramienta: 'formatear_disco', argumentos: {} }), null);
    assert.equal(enr.validar({ herramienta: 'charlar', argumentos: {} }), null);
    assert.equal(enr.validar({ herramienta: 'buscar', argumentos: {} }), null);
    assert.equal(enr.validar({ herramienta: 'buscar', argumentos: { consulta: '   ' } }), null);
    assert.equal(enr.validar({ herramienta: 'leer_pagina', argumentos: { url: 'javascript:alert(1)' } }), null);
    assert.equal(enr.validar({ herramienta: 'app_web', argumentos: { sitio: 'youtube; rm -rf' } }), null);
    assert.equal(enr.validar({ herramienta: 'documento', argumentos: { formato: 'papiro', tema: 'x' } }), null);
    assert.equal(enr.validar({ herramienta: 'buscar', argumentos: { consulta: 'x'.repeat(301) } }), null, 'tope 300');
});

test('validar: elecciones sanas → orden canónica; pptx/powerpoint se normalizan', () => {
    assert.equal(enr.validar({ herramienta: 'buscar', argumentos: { consulta: 'erupción del Ubinas' } }).orden,
        'busca erupción del Ubinas');
    assert.equal(enr.validar({ herramienta: 'documento', argumentos: { formato: 'PowerPoint', tema: 'los incas' } }).orden,
        'hazme una presentacion sobre los incas');
});

/* ---------- LA JOYA: plantillas cruzadas contra los módulos reales --- */

test('CRUZADO: cada orden canónica despierta al módulo destino de verdad', () => {
    const casos = [
        [{ herramienta: 'buscar', argumentos: { consulta: 'precio del cobre hoy' } },
            (orden) => buscadora.interpretar(orden) !== null, 'buscadora'],
        [{ herramienta: 'leer_pagina', argumentos: { url: 'https://es.wikipedia.org/wiki/Misti' } },
            (orden) => lector.interpretar(orden) !== null, 'lector'],
        [{ herramienta: 'leer_pagina', argumentos: { url: 'https://gob.pe/x', pregunta: 'cuándo vence el plazo' } },
            (orden) => (lector.interpretar(orden) || {}).pregunta !== null, 'lector con pregunta'],
        [{ herramienta: 'app_web', argumentos: { sitio: 'youtube', busqueda: 'lofi para estudiar' } },
            (orden) => (piloto.interpretar(orden) || {}).busqueda === 'lofi para estudiar', 'piloto'],
        [{ herramienta: 'app_web', argumentos: { sitio: 'spotify' } },
            (orden) => (piloto.interpretar(orden) || {}).accion === 'abrir', 'piloto sin búsqueda'],
        [{ herramienta: 'documento', argumentos: { formato: 'word', tema: 'la cultura nazca' } },
            (orden) => (oficinista.interpretar(orden) || {}).tipo === 'crear', 'oficinista word'],
        [{ herramienta: 'documento', argumentos: { formato: 'excel', tema: 'el PIB del Perú' } },
            (orden) => (oficinista.interpretar(orden) || {}).tipo === 'crear', 'oficinista excel'],
        [{ herramienta: 'documento', argumentos: { formato: 'presentacion', tema: 'los volcanes del Perú' } },
            (orden) => (oficinista.interpretar(orden) || {}).tipo === 'crear', 'oficinista pptx'],
        [{ herramienta: 'recordatorio', argumentos: { que: 'sacar el pan', cuando: 'en 20 minutos' } },
            (orden) => recordatorios.parsear(orden, Date.now()) !== null, 'recordatorios'],
        [{ herramienta: 'pagina_web', argumentos: { tema: 'la muralla china' } },
            (orden) => webera.interpretar(orden) !== null, 'webera'],
        [{ herramienta: 'pagina_web', argumentos: { tema: 'ti' } },
            (orden) => (webera.interpretar(orden) || { tema: '' }).tema.includes('Marionett'), 'webera sobre ti']
    ];
    for (const [eleccion, despierta, quien] of casos) {
        const v = enr.validar(eleccion);
        assert.ok(v && v.orden, 'validar aceptó: ' + quien);
        assert.ok(despierta(v.orden), quien + ' NO despertó con: «' + v.orden + '»');
    }
});

/* ---------- decidir() con cerebro fake ------------------------------ */

test('decidir: el cerebro elige, la orden sale canónica; charlar y basura → null', async () => {
    const io = { consultar: async () => ({ ok: true, texto: '{"herramienta":"buscar","argumentos":{"consulta":"erupción del volcán Ubinas"}}' }) };
    const r = await enr.decidir('oye no me acuerdo cuándo erupcionó el Ubinas, ¿puedes ver?', io);
    assert.equal(r.orden, 'busca erupción del volcán Ubinas');

    const charla = { consultar: async () => ({ ok: true, texto: '{"herramienta":"charlar","argumentos":{}}' }) };
    assert.equal(await enr.decidir('¿tú qué piensas del amor? dime', charla), null);

    const rota = { consultar: async () => ({ ok: true, texto: 'no sé, ¿tú qué crees?' }) };
    assert.equal(await enr.decidir('busca algo del cobre hoy', rota), null);

    const muerta = { consultar: async () => { throw new Error('nube caída'); } };
    assert.equal(await enr.decidir('busca algo del cobre hoy', muerta), null, 'nunca lanza');

    let llamadas = 0;
    const contador = { consultar: async () => { llamadas++; return { ok: true, texto: '{}' }; } };
    assert.equal(await enr.decidir('hola', contador), null);
    assert.equal(llamadas, 0, 'la charla corta no paga LLM');
});

test('guardianes: main.js enruta solo UNA vez y antes del chat pelado', async () => {
    const fs = await import('node:fs');
    const src = fs.readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    const a = src.indexOf('enrutadora.decidir');
    const b = src.indexOf('cerebro.responder(leerConfig(dirDatos), historial');
    assert.ok(a > 0 && b > 0 && a < b, 'la enrutadora decide ANTES del chat pelado');
    assert.ok(src.includes('atenderChat = async (texto, yaEnrutado)'), 'la puerta acepta la marca anti-bucle');
    assert.ok(src.includes('atenderChat(eleccion.orden, true)'), 'la reentrada viaja marcada');
    assert.ok(/if \(!yaEnrutado\)/.test(src), 'la marca se respeta');
});
