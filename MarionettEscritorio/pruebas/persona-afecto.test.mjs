/**
 * PERSONA V1 — Pruebas del MOTOR AFECTIVO (main/persona/afecto.js).
 * Incluye los 6 invariantes de tests/test_affect.py del diseño original
 * (tsunere-arch) portados a Node, más los contratos propios del port.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const afecto = require('../main/persona/afecto.js');

const H = 3600000; // una hora en ms

test('afecto: nace en el baseline y en régimen TSUNDERE', () => {
    const e = afecto.crear();
    assert.deepEqual(e.ejes, { calidez: 30, afinidad: 50, vulnerabilidad: 15, energia: 50 });
    assert.equal(e.regimen, 'TSUNDERE');
    assert.equal(e.modo, 'NORMAL');
});

test('afecto: INVARIANTE determinismo — misma secuencia, mismo estado', () => {
    const correr = () => {
        const e = afecto.crear();
        let ts = 1000;
        for (const ev of ['compliment', 'insult', 'apology', 'deep_talk', 'task_success']) {
            afecto.decaer(e, 0.5);
            afecto.aplicar(e, ev, (ts += H));
        }
        return afecto.aJson(e);
    };
    assert.equal(correr(), correr());
});

test('afecto: INVARIANTE 0-100 — ni lluvia de insultos saca un eje del rango', () => {
    const e = afecto.crear();
    for (let i = 0; i < 50; i++) afecto.aplicar(e, 'insult', i);
    for (const v of Object.values(e.ejes)) assert.ok(v >= 0 && v <= 100, 'eje fuera de rango: ' + v);
    assert.equal(e.regimen, 'GLACIAL');
    for (let i = 0; i < 200; i++) afecto.aplicar(e, 'vulnerability_share', 100 + i);
    for (const v of Object.values(e.ejes)) assert.ok(v >= 0 && v <= 100);
});

test('afecto: INVARIANTE tope ±12 por turno (racha ×1.5 incluida)', () => {
    const e = afecto.crear();
    afecto.aplicar(e, 'vulnerability_share', 1);
    afecto.aplicar(e, 'vulnerability_share', 2);
    const antes = e.ejes.vulnerabilidad;
    afecto.aplicar(e, 'vulnerability_share', 3); // 10 × 1.5 = 15 → cap 12
    assert.ok(e.ejes.vulnerabilidad - antes <= afecto.MAX_DELTA_TURNO + 1e-9);
});

test('afecto: INVARIANTE decaimiento ASIMÉTRICO — el rencor no se cura con reloj', () => {
    const alto = afecto.crear();
    afecto.aplicar(alto, 'vulnerability_share', 1);  // vulnerabilidad sube de 15
    const subio = alto.ejes.vulnerabilidad;
    afecto.decaer(alto, 2); // una semivida de vulnerabilidad
    assert.ok(alto.ejes.vulnerabilidad < subio, 'por ENCIMA del baseline sí decae');
    assert.ok(alto.ejes.vulnerabilidad >= 15, 'pero nunca por debajo del baseline');

    const herido = afecto.crear();
    for (let i = 0; i < 3; i++) afecto.aplicar(herido, 'insult', i);
    const calidezHerida = herido.ejes.calidez;
    assert.ok(calidezHerida < 30);
    afecto.decaer(herido, 24 * 365); // UN AÑO entero
    assert.equal(herido.ejes.calidez, calidezHerida, 'el déficit NO decae: se repara con eventos');
});

test('afecto: INVARIANTE histéresis — el borde exacto no cambia de régimen', () => {
    // BALANCED arranca en 46; con histéresis 4 hace falta ≥50 viniendo de abajo.
    assert.equal(afecto.regimenDe(47, 'TSUNDERE'), 'TSUNDERE');
    assert.equal(afecto.regimenDe(50, 'TSUNDERE'), 'BALANCED');
    // …y bajando de BALANCED hace falta <42 para volver a TSUNDERE.
    assert.equal(afecto.regimenDe(44, 'BALANCED'), 'BALANCED');
    assert.equal(afecto.regimenDe(41, 'BALANCED'), 'TSUNDERE');
    // Sin previo: corte seco.
    assert.equal(afecto.regimenDe(47, null), 'BALANCED');
});

test('afecto: INVARIANTE jailbreak_attempt NO toca la afinidad', () => {
    const e = afecto.crear();
    const antes = e.ejes.afinidad;
    afecto.aplicar(e, 'jailbreak_attempt', 1);
    assert.equal(e.ejes.afinidad, antes, 'ruido, no traición');
    assert.ok(e.ejes.calidez < 30);
});

test('afecto: saturación de racha 1 / 1.25 / 1.5 y se queda en 1.5', () => {
    const e = afecto.crear();
    const d = [];
    let previo = e.ejes.energia;
    for (let i = 1; i <= 4; i++) {
        afecto.aplicar(e, 'small_talk', i); // energía +2 base
        d.push(Math.round((e.ejes.energia - previo) * 100) / 100);
        previo = e.ejes.energia;
    }
    assert.deepEqual(d, [2, 2.5, 3, 3]);
});

test('afecto: compliment depende del contexto (afinidad baja desconfía)', () => {
    const frio = afecto.crear();
    frio.ejes.afinidad = 20;
    afecto.aplicar(frio, 'compliment', 1);
    assert.equal(frio.ejes.calidez, 32); // +2

    const cercano = afecto.crear();
    cercano.ejes.afinidad = 70;
    afecto.aplicar(cercano, 'compliment', 1);
    assert.equal(cercano.ejes.calidez, 35); // +5
});

test('afecto: objetivoCalidez acotado — 70:30 de fábrica, 45:55 como máximo', () => {
    assert.equal(afecto.objetivoCalidez(50), 30);   // 70:30 de fábrica
    assert.equal(afecto.objetivoCalidez(0), 18);    // piso: ni GLACIAL eterna
    assert.equal(afecto.objetivoCalidez(100), 55);  // techo REAL: 45:55, jamás dere total
    for (let a = 0; a <= 100; a += 10) {
        const o = afecto.objetivoCalidez(a);
        assert.ok(o >= 18 && o <= 72);
    }
});

test('afecto: modos — crisis pega SAFE, stop dura 1, utility 3', () => {
    const e = afecto.crear();
    afecto.aplicar(e, 'crisis_signal', 1);
    assert.equal(e.modo, 'SAFE');
    afecto.aplicar(e, 'safe_clear', 2);
    assert.equal(e.modo, 'NORMAL');

    afecto.aplicar(e, 'stop_request', 3);
    assert.equal(e.modo, 'STOP');
    afecto.aplicar(e, 'small_talk', 4);
    assert.equal(e.modo, 'NORMAL');

    afecto.aplicar(e, 'utility_request', 5);
    assert.equal(e.modo, 'UTILITY');
    afecto.aplicar(e, 'small_talk', 6);
    afecto.aplicar(e, 'small_talk', 7);
    assert.equal(e.modo, 'UTILITY');
    afecto.aplicar(e, 'small_talk', 8);
    assert.equal(e.modo, 'NORMAL');
});

test('afecto: decaer >72h apaga cualquier modo pegado', () => {
    const e = afecto.crear();
    afecto.aplicar(e, 'crisis_signal', 1);
    afecto.decaer(e, 100);
    assert.equal(e.modo, 'NORMAL');
});

test('afecto: round-trip aJson/deJson conserva todo', () => {
    const e = afecto.crear();
    afecto.aplicar(e, 'insult', 1);
    afecto.aplicar(e, 'apology', 2);
    const copia = afecto.deJson(afecto.aJson(e));
    assert.deepEqual(copia, e);
});

test('afecto: snapshot — compacto, con ratio y máximo 6 eventos', () => {
    const e = afecto.crear();
    for (let i = 0; i < 9; i++) afecto.aplicar(e, 'small_talk', i);
    const s = afecto.snapshot(e);
    assert.equal(s.eventosRecientes.length, 6);
    assert.match(s.ratio, /^\d+:\d+$/);
    assert.ok(s.regimen && s.modo && typeof s.deriva === 'number');
});

test('afecto: evento desconocido LANZA (nada de deltas silenciosos)', () => {
    assert.throws(() => afecto.aplicar(afecto.crear(), 'telepatia', 1), /desconocido/);
});
