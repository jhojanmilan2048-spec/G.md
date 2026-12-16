/** C10 (investigación de compañía): ánimo/carisma según clima, hora e interacción. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, mkdtempSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const animos = require('../main/persona/animos.js');
const meteo = require('../main/operadora/meteo.js');

test('regla lluvia: el día lluvioso multiplica con alfa 1.10', () => {
    //10 interacciones ×0.10 ×1.10 =1.10 exacto
    assert.equal(animos.carisma({ clima: 'lluvia', eventosHoy: 10, horasSinTocar: 0 }), 1.10);
    assert.equal(animos.carisma({ clima: 'tormenta', eventosHoy: 10, horasSinTocar: 0 }), 1.10);
    // sin lluvia: alfa1
    assert.equal(animos.carisma({ clima: 'nublado', eventosHoy: 10, horasSinTocar: 0 }), 1.00);
    assert.equal(animos.carisma({ clima: 'desconocido', eventosHoy: 10, horasSinTocar: 0 }), 1.00);
});

test('regla soleado: sin tocarla24 h → carisma +0.10 (no se castiga el descuido)', () => {
    assert.equal(animos.carisma({ clima: 'soleado', eventosHoy: 0, horasSinTocar: 24 }), 0.10);
    assert.equal(animos.carisma({ clima: 'soleado', eventosHoy: 0, horasSinTocar: 48 }), 0.10);
    assert.equal(animos.carisma({ clima: 'soleado', eventosHoy: 0, horasSinTocar: Infinity }), 0.10);
    // pero solo con soleado: sin ese sol no hay consuelo
    assert.equal(animos.carisma({ clima: 'nublado', eventosHoy: 0, horasSinTocar: 48 }), 0);
    // tocada hace2 h: no hay bonus
    assert.equal(animos.carisma({ clima: 'soleado', eventosHoy: 3, horasSinTocar: 2 }), 0.30);
});

test('regla amanecer: los eventos de ayer no heredan (reinicio a piso cero)', () => {
    const ahora = Date.now();
    const ayer = ahora - 26 * 3600 * 1000;
    // evento de HOY calculado desde la medianoche (no relativo a la hora:
    // a las00:30 «hace1 h» caería ayer y el test parpadearía)
    const ts = [ayer, ayer - 1000, animos.medianoche(ahora) + 60000];
    const hoy = animos.eventosDeHoy(ts, ahora);
    assert.equal(hoy.length, 1, 'squeda el evento de hoy; los de ayer fuera');
    assert.equal(animos.carisma({ clima: 'nublado', eventosHoy: hoy.length, horasSinTocar: 1 }), 0.10);
    const cero = animos.carisma({ clima: 'nublado', eventosHoy: animos.eventosDeHoy([ayer], ahora).length, horasSinTocar: 1 });
    assert.equal(cero, 0, 'amaneció sin nada → piso cero');
});

test('piso cero: jamás carisma negativo', () => {
    assert.equal(animos.carisma({ clima: 'lluvia', eventosHoy: -5, horasSinTocar: -10 }), 0);
    assert.equal(animos.carisma(null), 0);
    assert.equal(animos.carisma(), 0);
    assert.equal(animos.estadoDeAnimo(-3, { eventosHoy: 2 }).carisma, 0);
});

test('sin nada hoy: «todo tranquilo», no un drama', () => {
    const a = animos.estadoDeAnimo(0, { eventosHoy: 0 });
    assert.equal(a.animo, 'todo tranquilo');
    assert.equal(animos.estadoDeAnimo(0.10, { eventosHoy: 0 }).animo, 'todo tranquilo');
    assert.equal(animos.estadoDeAnimo(0.10, { eventosHoy: 1 }).animo, 'quietecita');
    assert.equal(animos.estadoDeAnimo(0.5, { eventosHoy: 3 }).animo, 'bien');
    assert.equal(animos.estadoDeAnimo(1.1, { eventosHoy: 10 }).animo, 'de maravilla');
});

test('horasSinTocar: Infinity si nunca, si no desde el último contacto', () => {
    assert.equal(animos.horasSinTocar([], Date.now()), Infinity);
    const ahora = Date.now();
    assert.equal(animos.horasSinTocar([ahora - 2 * 3600 * 1000], ahora), 2);
    assert.ok(animos.horasSinTocar([null, 'x', ahora - 3600 * 1000], ahora) >= 1);
});

test('clima: wttr.in se etiqueta en español (fixture, sin red)', () => {
    assert.equal(meteo.etiquetar('Patchy rain nearby'), 'lluvia');
    assert.equal(meteo.etiquetar('Thundery outbreaks possible'), 'lluvia');
    assert.equal(meteo.etiquetar('Sunny'), 'soleado');
    assert.equal(meteo.etiquetar('Clear'), 'soleado');
    assert.equal(meteo.etiquetar('Partly cloudy'), 'nublado');
    assert.equal(meteo.etiquetar(''), 'desconocido');
    const fixture = { current_condition: [{ weatherDesc: [{ value: 'Light rain shower' }] }] };
    assert.equal(meteo.deRespuesta(fixture), 'lluvia');
    assert.equal(meteo.deRespuesta({}), 'desconocido');
});

test('meteo: caché de6 h — sin red si está fresca; fallo = degradación honesta', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'meteo-'));
    let llamadas = 0;
    const fake = async () => {
        llamadas++;
        return { ok: true, json: async () => ({ current_condition: [{ weatherDesc: [{ value: 'Sunny' }] }] }) };
    };
    const ahora = Date.now();
    const primero = await meteo.obtenerClima(dir, { ahoraMs: ahora, fetchFn: fake });
    assert.equal(primero, 'soleado');
    assert.equal(llamadas, 1);
    const segundo = await meteo.obtenerClima(dir, { ahoraMs: ahora + 1000, fetchFn: fake });
    assert.equal(segundo, 'soleado', 'caché fresca');
    assert.equal(llamadas, 1, 'no vuelve a la red dentro de6 h');
    // caché vieja → reintenta; si la red muere, conserva lo último bueno
    const viejo = await meteo.obtenerClima(dir, { ahoraMs: ahora + meteo.TTL + 1, fetchFn: async () => { llamadas++; throw new Error('sin red'); } });
    assert.equal(viejo, 'soleado', 'fallo de red → caché vieja, nunca inventa');
    assert.equal(llamadas, 2);
    // sin dirDatos → desconocido, sin red
    assert.equal(await meteo.obtenerClima(null, { fetchFn: fake }), 'desconocido');
    assert.ok(existsSync(path.join(dir, 'meteo.json')), 'caché en disco');
});

test('guardián: el ánimo viaja al pulso y el clima entra por meteo', () => {
    const main = readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    assert.ok(main.includes('meteo.obtenerClima'), 'clima ausente del reloj del pulso');
    assert.ok(main.includes('persona.animosDelDia'), 'ánimo ausente del reloj del pulso');
    const pulso = readFileSync(new URL('../main/mente/pulso.js', import.meta.url), 'utf8');
    assert.ok(pulso.includes('ESTADO DE ÁNIMO'), 'encargo sin línea de ánimo');
    assert.ok(pulso.includes('todo tranquilo'), 'regla anti-drama ausente del sistema');
    const estado = readFileSync(new URL('../main/persona/estado.js', import.meta.url), 'utf8');
    assert.ok(estado.includes('function animosDelDia'), 'animosDelDia ausente');
});
