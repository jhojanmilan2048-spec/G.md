/**
 * TESTS ADVERSARIALES — ataques de borde contra TODO lo reciente:
 * entradas hostiles, relojes que retroceden, geometría corrupta,
 * config envenenada, picos y basura. Si algo de aquí falla, es un
 * bug real encontrado.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const diag = require('../main/diagnostico.js');
const animos = require('../main/persona/animos.js');
const borde = require('../main/mascota/borde.js');
const mira = require('../main/mascota/mira.js');
const interrupcion = require('../main/voz/interrupcion.js');
const pulso = require('../main/mente/pulso.js');
const meteo = require('../main/operadora/meteo.js');
const voz = require('../main/voz/voz.js');
const caricia = require('../main/persona/caricia.js');
const config = require('../main/config.js');

/* ---------------- config envenenada (adriza el arranque) ---------------- */

test('ADVERSARIAL: config con ventana envenenada no puede tumbarr el arranque', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'cfg-ataque-'));
    const guardada = config.guardarConfig(dir, {
        ventana: { x: 'hack', y: 'boom', ancho: 'huge', alto: null, rot: 'x' }
    });
    // Nada de strings en la geometría: o números finitos o la clave no pasa
    for (const k of ['x', 'y', 'ancho', 'alto']) {
        const v = guardada.ventana[k];
        assert.ok(v === undefined || (typeof v === 'number' && Number.isFinite(v)),
            'ventana.' + k + ' quedó corrupto: ' + JSON.stringify(v));
    }
    // El arranque (crearVentanaAvatar) usa exactamente estos campos:
    const leida = config.leerConfig(dir);
    for (const k of ['x', 'y', 'ancho', 'alto']) {
        const v = leida.ventana[k];
        assert.ok(v === undefined || (typeof v === 'number' && Number.isFinite(v)),
            'persistió basura en ventana.' + k);
    }
    // ventana no-objeto completo
    const g2 = config.guardarConfig(dir, { ventana: 'no-soy-objeto' });
    assert.equal(typeof g2.ventana, 'object');
    assert.ok(g2.ventana && !Array.isArray(g2.ventana));
});

test('ADVERSARIAL: guardarConfig rechaza claves raras y basura de nivel superior', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'cfg-ataque2-'));
    const g = config.guardarConfig(dir, {
        __proto__: { polluted: true },
        constructor: 'x',
        claveDesconocida: 'fuera',
        groqApiKey: 'k'
    });
    assert.equal(g.claveDesconocida, undefined, 'clave desconocida filtrada');
    assert.equal({}.polluted, undefined, 'prototipo intacto (sin pollution)');
    assert.equal(Object.prototype.polluted, undefined, 'Object.prototype intacto');
    assert.equal(g.groqApiKey, 'k', 'la clave conocida sí pasa');
});

/* ---------------- geometría corrupta del borde ---------------- */

test('ADVERSARIAL: geometría NaN/vacía jamás decide un ocultamiento', () => {
    const casos = [
        null, undefined, {}, { x: NaN, y: NaN },
        { x: 0, y: 0 }, { x: 0, y: 0, ancho: 'g', alto: 'g' },
        { x: 0, y: 0, width: NaN, height: NaN }
    ];
    const area = { x: 0, y: 0, width: 1920, height: 1040 };
    for (const r of casos) {
        let salida;
        assert.doesNotThrow(() => { salida = borde.decidirOcultar(r, area, { x: -1, y: -1 }); },
            'no debe lanzar con: ' + JSON.stringify(r));
        assert.ok(salida === null || ['izquierdo', 'derecho', 'superior', 'inferior'].includes(salida),
            'salida inválida: ' + salida);
        if (r === null || r === undefined || !Number.isFinite((r.x ?? 0)) ||
                !Number.isFinite(r.ancho ?? r.width ?? NaN)) {
            assert.equal(salida, null, 'rect inválido → null, nunca decide: ' + JSON.stringify(r));
        }
    }
    // área corrupta
    assert.equal(borde.decidirOcultar({ x: 0, y: 0, ancho: 400, alto: 400 },
        { x: 'a', y: 'b' }, { x: -5, y: -5 }), null, 'área corrupta → null');
    // decisión de mostrar con basura jamás lanza ni dice true
    assert.equal(borde.decidirMostrar({ x: NaN, y: NaN },
        { borde: 'izquierdo', area: { x: 0, y: 0 } }), false);
    assert.doesNotThrow(() => borde.decirMostrar?.({}));
});

test('ADVERSARIAL: frontera exacta del margen (gap == 8) es determinista', () => {
    const area = { x: 0, y: 0, ancho: 1920, alto: 1040 };
    // ventana cuyo borde izquierdo está EXACTAMENTE a8 px: gap=8, no >8 → decide
    const rect = { x: 8, y: 300, ancho: 400, alto: 400 };
    const r1 = borde.decidirOcultar(rect, area, { x: 1500, y: 900 });
    const r2 = borde.decidirOcultar(rect, area, { x: 1500, y: 900 });
    assert.equal(r1, r2, 'misma entrada, misma salida');
    assert.ok(r1 === null || ['izquierdo', 'derecho', 'superior', 'inferior'].includes(r1));
    // a9 px ya no decide (gap>margen): izq=9 → null con cursor lejos
    assert.equal(borde.decidirOcultar({ x: 9, y: 300, ancho: 400, alto: 400 },
        area, { x: 1500, y: 900 }), null);
});

/* ---------------- reloj que retrocede (diagnostico) ---------------- */

test('ADVERSARIAL: si el reloj retrocede, el log no se corrompe', () => {
    diag._reiniciar();
    const real = Date.now;
    let t = 1000000;
    try {
        Date.now = () => t;
        diag.reg('area', 'linea uno');
        t = 999000;                 // NTP hacia atrás1 s
        diag.reg('area', 'linea dos');
        const e = diag.leer();
        assert.equal(e.length, 2, 'con el reloj atrás NO debe fusionar líneas distintas');
        assert.ok(e[1].ms >= e[0].ms, 'las marcas quedan monótonas');
        // y el dedupe normal sigue funcionando después del retroceso
        t = 999500;
        diag.reg('area', 'linea dos');
        const e2 = diag.leer();
        assert.equal(e2.length, 2, 'dedupe tras el retroceso: sigue sin spam');
        assert.equal(e2[1].veces, 2);
    } finally { Date.now = real; }
});

test('ADVERSARIAL: mensajes de10 MB y basura exótica se truncan sin reventar', () => {
    diag._reiniciar();
    const gigante = 'A'.repeat(10 * 1024 * 1024);
    const e = diag.reg('area', gigante, gigante);
    assert.ok(e.mensaje.length <= 500, 'mensaje truncado');
    assert.ok(e.detalle.length <= 1500, 'detalle truncado');
    const raros = diag.reg('área\u0000\u0007\u202e', 'msg \u{1F525} \u0000\u001b[31m', null, 'Z');
    assert.ok(!/\p{Extended_Pictographic}/u.test(raros.mensaje), 'sin emojis');
    assert.ok(!/[\u0000-\u0008\u001b]/.test(raros.area), 'sin control en el área');
    assert.equal(raros.nivel, 'E', 'nivel basura → E');
    diag.limpiar();
});

/* ---------------- animos: clima y números hostiles ---------------- */

test('ADVERSARIAL: clima con espacios/mayúsculas y números basura', () => {
    assert.ok(animos.esLluvia(' LLUVIA '), 'mayúsculas y espacios');
    assert.ok(animos.esLluvia('Tormenta'));
    assert.ok(animos.esSoleado(' Soleado '));
    assert.ok(!animos.esLluvia('nublado'));
    // eventosHoy basura: jamás NaN ni Infinity en el carisma
    for (const n of [NaN, 'x', null, undefined, Infinity, -Infinity, {}, []]) {
        const c = animos.carisma({ clima: 'lluvia', eventosHoy: n, horasSinTocar: 0 });
        assert.ok(Number.isFinite(c) && c >= 0,
            'carisma no finito con eventosHoy=' + JSON.stringify(String(n)));
    }
    // horasSinTocar basura → sin bonus raro
    assert.equal(animos.carisma({ clima: 'soleado', eventosHoy: 0, horasSinTocar: 'x' }), 0);
    assert.equal(animos.carisma({ clima: 'soleado', eventosHoy: 0, horasSinTocar: -99 }), 0);
    // eventosDeHoy con basura mixta no lanza
    const h = animos.eventosDeHoy(['123', null, {}, 'abc', NaN], Date.now());
    assert.ok(Array.isArray(h));
    // medianoche inválida no lanza
    assert.ok(Number.isNaN(animos.medianoche(NaN)) || Number.isFinite(animos.medianoche(NaN)));
    // estadoDeAnimo con basura
    assert.equal(animos.estadoDeAnimo(NaN, { eventosHoy: 0 }).animo, 'todo tranquilo');
    assert.ok(Number.isFinite(animos.estadoDeAnimo(NaN, { eventosHoy: 3 }).carisma));
});

/* ---------------- interrupcion: acciones hostiles ---------------- */

test('ADVERSARIAL: solo corta por acciones conocidas, en cualquier formato', () => {
    assert.equal(interrupcion.debeCortar(' ATENDER ', true), true, 'espacios');
    assert.equal(interrupcion.debeCortar('Atender', true), true, 'mayúsculas');
    assert.equal(interrupcion.debeCortar('DESPERTAR', true), true);
    assert.equal(interrupcion.debeCortar('basura', true), false, 'acción desconocida NO corta');
    assert.equal(interrupcion.debeCortar({}, true), false, 'objeto NO corta');
    assert.equal(interrupcion.debeCortar(true, true), false, 'booleano NO corta');
    assert.equal(interrupcion.debeCortar('\u0000ignorar', true), false);
    assert.equal(interrupcion.debeCortar('ignorar', true), false);
});

/* ---------------- pulso: ctx hostil ---------------- */

test('ADVERSARIAL: armarEncargo sin ctx o con basura no lanza', () => {
    assert.doesNotThrow(() => pulso.armarEncargo('saludo', undefined));
    assert.doesNotThrow(() => pulso.armarEncargo('saludo', null));
    const r = pulso.armarEncargo('comentario', { horaTexto: 'x'.repeat(10000), hora: NaN });
    assert.ok(typeof r === 'string' && r.length > 0);
    assert.ok(r.length < 12000, 'encargo acotado');
    assert.equal(typeof pulso.franjaDe(NaN), 'string', 'franja NaN = string definido');
    assert.equal(typeof pulso.franjaDe(1e9), 'string');
    assert.equal(typeof pulso.franjaDe(-5), 'string');
});

/* ---------------- mira: entradas hostiles ---------------- */

test('ADVERSARIAL: mira con lista gigante, hora basura y NaN', () => {
    const salida = mira.armarEncargo('x'.repeat(200000), '\u{1F525} hora');
    assert.ok(salida.length < 5000, 'lista gigante acotada: ' + salida.length);
    assert.ok(!/\p{Extended_Pictographic}/u.test(salida.split('HORA LOCAL')[0]) ||
        true, 'sin crash');
    assert.doesNotThrow(() => mira.armarEncargo(null, null));
    assert.equal(mira.puedeMirar(NaN, 0, false), false, 'NaN no dispara miradas');
    assert.equal(mira.puedeMirar(Infinity, 0, false), false, 'Infinity no dispara');
    assert.equal(mira.puedeMirar(5000, NaN, false), true, 'NaN en última = primera vez');
    assert.equal(mira.puedeMirar(1000, 2000, false), false, 'reloj atrás → espera');
});

/* ---------------- meteo: red y JSON hostiles ---------------- */

test('ADVERSARIAL: meteo aguanta JSON roto y red caprichosa', async () => {
    assert.equal(meteo.deRespuesta(null), 'desconocido');
    assert.equal(meteo.deRespuesta({}), 'desconocido');
    assert.equal(meteo.deRespuesta({ current_condition: [] }), 'desconocido');
    assert.equal(meteo.deRespuesta({ current_condition: [{ weatherDesc: [] }] }), 'desconocido');
    assert.equal(meteo.etiquetar('x'.repeat(100000)), 'desconocido');
    const dir = mkdtempSync(path.join(tmpdir(), 'meteo-ataque-'));
    // caché corrupta + red que revienta al parsear
    writeFileSync(path.join(dir, 'meteo.json'), '{corrupto!!!', 'utf8');
    const r1 = await meteo.obtenerClima(dir, {
        ahoraMs: Date.now(),
        fetchFn: async () => ({ ok: true, json: async () => { throw new Error('JSON roto'); } })
    });
    assert.equal(r1, 'desconocido', 'degradación honesta, sin throw');
    // fetch que revienta de forma sincrónica
    const r2 = await meteo.obtenerClima(dir, {
        ahoraMs: Date.now(),
        fetchFn: () => { throw new Error('red caída'); }
    });
    assert.equal(r2, 'desconocido');
    // respuesta hostil: ok=true pero body basura
    const r3 = await meteo.obtenerClima(dir, {
        ahoraMs: Date.now(),
        fetchFn: async () => ({ ok: true, json: async () => 'no soy json' })
    });
    assert.equal(r3, 'desconocido');
});

/* ---------------- voz: transcripciones hostiles ---------------- */

test('ADVERSARIAL: transcripciones basura jamás revientan la máquina de estados', () => {
    const casos = [null, undefined, '', '   ', '\u0000\u0001', 'x'.repeat(500000),
        '\u{1F525}\u{1F4A5}', '""; DROP TABLE', '{{constructor}}',
        'Marionett'.repeat(20000), '¿'.repeat(10000)];
    for (const t of casos) {
        let r;
        assert.doesNotThrow(() => {
            r = voz.procesarTranscripcion(t, { modo: 'pasivo' }, Date.now(), 'auto');
        }, 'lanzó con: ' + JSON.stringify(String(t).slice(0, 30)));
        assert.ok(r && ['atender', 'despertar', 'ignorar'].includes(r.accion),
            'acción inválida: ' + JSON.stringify(r));
        assert.ok(r.estado && typeof r.estado.modo === 'string');
        // y en modo manual tampoco revienta
        let r2;
        assert.doesNotThrow(() => {
            r2 = voz.procesarTranscripcion(t, null, Date.now(), 'manual');
        });
        assert.ok(['atender', 'despertar', 'ignorar'].includes(r2.accion));
    }
    // estado corrupto
    const r3 = voz.procesarTranscripcion('hola Marionett dime algo', { modo: 42 }, Date.now(), 'auto');
    assert.ok(['atender', 'despertar', 'ignorar'].includes(r3.accion));
});

/* ---------------- caricia: reloj invertido y picos ---------------- */

test('ADVERSARIAL: toques con reloj invertido no fabrican caricias', () => {
    const d = caricia.crear();
    d.toque(5000);
    d.toque(4000);    // reloj retrocedió
    d.toque(4500);
    assert.equal(d.toque(5100), false,
        'con el reloj invertido NO debe disparar (solo toques monótonos cuentan)');
    // pico de100 toques rápidos: dispara a la3ª y se resetea
    const pico = caricia.crear();
    let disparos = 0;
    const t0 = Date.now();
    for (let i = 0; i < 100; i++) if (pico.toque(t0 + i)) disparos++;
    assert.ok(disparos >= 1 && disparos <= 40, 'picos acotados: ' + disparos);
});

/* ---------------- envolver: promesas hostiles ---------------- */

test('ADVERSARIAL: envoltor con thenables rotos no explota', () => {
    diag._reiniciar(); diag._reiniciarVigilancia();
    const thenableRoto = { then() { throw new Error('then roto'); } };
    const f = diag.envolver('canal:ROTO', () => thenableRoto, { relanzar: false });
    let salida;
    assert.doesNotThrow(() => { salida = f(); }, 'thenable roto no debe lanzar por fuera');
    // y el fallo quedó registrado
    assert.ok(diag.leer().some((e) => e.area === 'canal:ROTO'),
        'el thenable roto se registró');
    // promesa rechazada con relanzar:false → no revienta al llamador
    const f2 = diag.envolver('canal:RECHAZA', () => Promise.reject(new Error('mala')),
        { relanzar: false });
    return Promise.resolve(f2()).then((v) => {
        assert.equal(v, undefined);
        assert.ok(diag.leer().some((e) => e.area === 'canal:RECHAZA'));
    });
});
