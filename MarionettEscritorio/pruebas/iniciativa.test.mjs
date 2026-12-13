/**
 * Pruebas de la INICIATIVA (E12): reglas frías de los proyectos propios,
 * moldes blindados, bitácora, musa con correa, consciencia honesta y
 * guardianes del cableado. El salto de chatbot a agente.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ini = require('../main/mente/iniciativa');
const buscadora = require('../main/navegante/buscadora');
const oficinista = require('../main/oficina/oficinista');
const webera = require('../main/oficina/webera');

const dirTmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'inicia-'));
const MIN = 60 * 1000;
const HORA = 60 * MIN;

const ctxBase = (extra = {}) => ({
    activo: true, enPausa: false, hora: 15, ultimaCharla: 0,
    hayContexto: true, bitacora: [], ...extra
});

test('tocaProyecto: reglas frías — inactividad, horario, pausa, apagado, contexto', () => {
    const t0 = 1_000_000;
    let e = ini.crearEstado(t0);
    assert.equal(ini.tocaProyecto(e, t0 + 5 * MIN, ctxBase()), false, 'recién arrancada: 20 min de respeto');
    e = ini.crearEstado(t0);
    assert.equal(ini.tocaProyecto(e, t0 + 21 * MIN, ctxBase({ hora: 23 })), false, 'de noche no');
    assert.equal(ini.tocaProyecto(e, t0 + 21 * MIN, ctxBase({ hora: 8 })), false, 'muy temprano no');
    assert.equal(ini.tocaProyecto(e, t0 + 21 * MIN, ctxBase({ enPausa: true })), false, 'pausa total manda');
    assert.equal(ini.tocaProyecto(e, t0 + 21 * MIN, ctxBase({ activo: false })), false, 'apagada por config');
    assert.equal(ini.tocaProyecto(e, t0 + 21 * MIN, ctxBase({ hayContexto: false })), false, 'sin saber nada del usuario, nada que tramar');
    assert.equal(ini.tocaProyecto(e, t0 + 21 * MIN, ctxBase({ ultimaCharla: t0 + 15 * MIN })), false, 'el usuario habló hace 6 min');
    assert.equal(ini.tocaProyecto(e, t0 + 21 * MIN, ctxBase()), true, 'tranquilo, de día, con contexto: adelante');
    assert.equal(ini.tocaProyecto(e, t0 + 30 * MIN, ctxBase()), false, 'un intento cada 45 min');
});

test('tocaProyecto: máximo 2 al día y 3 h entre proyectos (bitácora manda)', () => {
    const t0 = Date.parse('2026-11-25T15:00:00');
    const e = ini.crearEstado(t0 - HORA);
    const hace1h = { fecha: t0 - HORA, titulo: 'a', orden: 'busca x' };
    assert.equal(ini.tocaProyecto(e, t0, ctxBase({ bitacora: [hace1h] })), false, '3 h de respeto entre proyectos');
    const e2 = ini.crearEstado(t0 - 5 * HORA);
    const dosHoy = [{ fecha: t0 - 5 * HORA, titulo: 'a', orden: 'busca x' }, { fecha: t0 - 4 * HORA, titulo: 'b', orden: 'busca y' }];
    assert.equal(ini.tocaProyecto(e2, t0, ctxBase({ bitacora: dosHoy })), false, 'con 2 hoy ya no');
});

test('validarOrden: solo moldes de CREAR; nada destructivo ni raro pasa', () => {
    assert.ok(ini.validarOrden('busca becas de geología en Perú 2026'));
    assert.ok(ini.validarOrden('hazme una presentacion sobre los volcanes del sur'));
    assert.ok(ini.validarOrden('hazme un excel sobre el PIB del Perú'));
    assert.ok(ini.validarOrden('crea una página web sobre el lofi'));
    for (const no of ['borra mis descargas', 'ordena mis archivos', 'abre youtube y busca lofi',
        'lee https://x.io', 'hazme un virus sobre x', 'busca x; rm -rf', 'hazme un word sobre ' + 'x'.repeat(160)]) {
        assert.equal(ini.validarOrden(no), null, no);
    }
});

test('CRUZADO: todo molde permitido despierta a un módulo real (jamás cae al chat)', () => {
    assert.ok(buscadora.interpretar('busca becas de geología en Perú 2026'));
    assert.equal(oficinista.interpretar('hazme una presentacion sobre los volcanes del sur').tipo, 'crear');
    assert.equal(oficinista.interpretar('hazme un excel sobre el PIB del Perú').tipo, 'crear');
    assert.equal(oficinista.interpretar('hazme un word sobre la cultura nazca').tipo, 'crear');
    assert.ok(webera.interpretar('crea una página web sobre el lofi'));
});

test('bitácora: persiste en disco y respeta el tope de 40', () => {
    const dir = dirTmp();
    for (let i = 0; i < 45; i++) ini.anotarProyecto(dir, { fecha: i, titulo: 't' + i, orden: 'busca ' + i });
    const lista = ini.leerBitacora(dir);
    assert.equal(lista.length, ini.TOPE_BITACORA);
    assert.equal(lista[lista.length - 1].titulo, 't44');
});

test('lanzarProyecto: musa sana → anota, avisa y EJECUTA la orden canónica', async () => {
    const dir = dirTmp();
    ini._reiniciar();
    const hechos = [];
    const io = {
        consultar: async (s, p) => {
            assert.equal(s, ini.SISTEMA_MUSA);
            assert.ok(p.includes('PERFIL DEL USUARIO') && p.includes('no repetir'));
            return { ok: true, texto: '{"titulo":"Repaso de geología","razon":"tiene examen de geología mañana","orden":"hazme una presentacion sobre repaso de geología para su examen"}' };
        },
        ejecutar: async (orden) => hechos.push(['ejecutar', orden]),
        avisar: (t) => hechos.push(['avisar', t])
    };
    const p = await ini.lanzarProyecto(dir, { perfil: 'Tiene examen de geología mañana.', diario: '' }, io);
    assert.equal(p.titulo, 'Repaso de geología');
    assert.equal(hechos[0][0], 'avisar');
    assert.ok(hechos[0][1].includes('me puse sola') && hechos[0][1].includes('no inicies proyectos'));
    assert.equal(hechos[1][1], 'hazme una presentacion sobre repaso de geología para su examen');
    assert.equal(ini.leerBitacora(dir).length, 1);
    assert.ok(ini._pensamiento().includes('Repaso de geología'));
});

test('lanzarProyecto: orden fuera de molde, repetida o musa sin ideas → NADA se ejecuta', async () => {
    const dir = dirTmp();
    ini._reiniciar();
    const ejecuciones = [];
    const io = (texto) => ({
        consultar: async () => ({ ok: true, texto }),
        ejecutar: async (o) => ejecuciones.push(o),
        avisar: () => {}
    });
    assert.equal(await ini.lanzarProyecto(dir, {}, io('{"titulo":"x","razon":"y","orden":"borra sus descargas"}')), null);
    assert.ok(ini._pensamiento().includes('descarté'));
    assert.equal(await ini.lanzarProyecto(dir, {}, io('{"orden":null}')), null);
    assert.ok(ini._pensamiento().includes('no se me ocurrió nada'));
    ini.anotarProyecto(dir, { fecha: 1, titulo: 'ya', orden: 'busca el lofi peruano' });
    assert.equal(await ini.lanzarProyecto(dir, {}, io('{"titulo":"ya","razon":"r","orden":"busca el lofi peruano"}')), null, 'duplicado');
    assert.equal(await ini.lanzarProyecto(dir, {}, io('esto no es json')), null);
    assert.equal(ejecuciones.length, 0, 'NADA se ejecutó');
});

test('consciencia honesta: «¿qué estás pensando?» responde del estado real', async () => {
    const dir = dirTmp();
    ini._reiniciar();
    const r0 = ini.procesarMensaje(dir, '¿Qué estás pensando?', Date.now());
    assert.ok(r0.texto.includes('no sé suficiente de ti'), 'sin historia: honesta');
    ini.anotarProyecto(dir, { fecha: Date.now(), titulo: 'Repaso de geología', orden: 'hazme una presentacion sobre x', razon: 'examen' });
    const r1 = ini.procesarMensaje(dir, 'que estas haciendo', Date.now());
    assert.ok(r1.texto.includes('Repaso de geología'));
    assert.ok(r1.texto.includes('estado real'));
    assert.equal(ini.procesarMensaje(dir, '¿qué piensas del amor?', Date.now()), null, 'opiniones son del chat');
});

test('órdenes: apagar, encender y listar proyectos', () => {
    const dir = dirTmp();
    assert.equal(ini.procesarMensaje(dir, 'no inicies proyectos', Date.now()).activar, false);
    assert.equal(ini.procesarMensaje(dir, 'haz proyectos cuando quieras', Date.now()).activar, true);
    assert.ok(ini.procesarMensaje(dir, '¿qué proyectos has hecho?', Date.now()).texto.includes('Todavía no'));
    ini.anotarProyecto(dir, { fecha: Date.now(), titulo: 'Mi primer proyecto', orden: 'busca x', razon: 'porque sí' });
    const lista = ini.procesarMensaje(dir, 'muéstrame tus proyectos', Date.now());
    assert.ok(lista.texto.includes('Mi primer proyecto') && lista.texto.includes('sin que me lo pidieras'));
});

test('guardianes: main.js cablea la iniciativa completa y por la cadena real', async () => {
    const fsn = await import('node:fs');
    const src = fsn.readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    assert.ok(src.includes('iniciarRelojIniciativa()'), 'el reloj arranca');
    assert.ok(src.includes('ejecutarOrdenInterna = (orden) => atenderChat(orden, true)'),
        'los proyectos ejecutan por la MISMA cadena, sin re-enrutar');
    assert.ok(src.includes('iniciativa.procesarMensaje'), 'las órdenes del usuario llegan');
    assert.ok(src.includes('iniciativaPropia: deIniciativa.activar'), 'el apagado persiste');
    assert.ok(src.includes('ultimaCharla: estadoPulso.ultimaCharla'), 'comparte el silencio con el pulso');
    const cfg = fsn.readFileSync(new URL('../main/config.js', import.meta.url), 'utf8');
    assert.ok(/iniciativaPropia:\s*true/.test(cfg), 'la clave vive en CONFIG_POR_DEFECTO');
    const a = src.indexOf('iniciativa.procesarMensaje');
    const b = src.indexOf('memoria.procesarMensaje');
    assert.ok(a > 0 && a < b, 'sus órdenes se atienden temprano en la cadena');
});
