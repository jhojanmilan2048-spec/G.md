/** C3 (investigación de compañía): caricia = afecto real, con tope. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const caricia = require('../main/persona/caricia.js');
const afecto = require('../main/persona/afecto.js');
const estado = require('../main/persona/estado.js');

test('detector:3 toques rápidos disparan; espaciados, no', () => {
    const d = caricia.crear();
    assert.equal(d.toque(1000), false);
    assert.equal(d.toque(1200), false);
    assert.equal(d.toque(1400), true, '3er toque en1,5 s = caricia');
    assert.equal(d._tiempos().length, 0, 'tras disparar se limpia la racha');

    const lento = caricia.crear();
    assert.equal(lento.toque(0), false);
    assert.equal(lento.toque(5000), false, 'fuera de la ventana de1,5 s');
    assert.equal(lento.toque(10000), false);
    assert.equal(lento.toque(15000), false);
});

test('detector: determinismo — mismo reloj, mismo resultado', () => {
    const a = caricia.crear(), b = caricia.crear();
    const toques = [10, 20, 30];
    const ra = toques.map((t) => a.toque(t));
    const rb = toques.map((t) => b.toque(t));
    assert.deepEqual(ra, rb);
});

test('evento «caricia» existe y respeta los topes del motor', () => {
    const s = afecto.crear();
    const antes = s.ejes.afinidad;
    for (let i = 0; i < 5; i++) afecto.aplicar(s, 'caricia', 1000 + i);
    assert.ok(s.ejes.afinidad > antes, 'la caricia sube afinidad');
    assert.ok(s.ejes.afinidad <= 100 && s.ejes.afinidad >= 0, 'ejes acotados 0-100');
    // Saturación por racha: la5ª vale menos que la primera (no3× lineal).
    const s2 = afecto.crear();
    const una = afecto.crear();
    afecto.aplicar(una, 'caricia', 1000);
    const delta1 = una.ejes.afinidad - 0;
    afecto.aplicar(s2, 'caricia', 1000);
    afecto.aplicar(s2, 'caricia', 1001);
    afecto.aplicar(s2, 'caricia', 1002);
    const delta3 = s2.ejes.afinidad;
    assert.ok(delta3 < delta1 * 3, 'la racha satura:3 caricias <3× una');
});

test('estado.caricia persiste el evento en la bitácora', () => {
    const dir = mkdtempSync(join(tmpdir(), 'marionett-caricia-'));
    estado._reiniciar(dir);
    estado.iniciar(dir);
    estado.caricia(5000);
    const ruta = join(dir, 'afecto-eventos.jsonl');
    assert.ok(existsSync(ruta), 'bitácora creada');
    estado._reiniciar(null);
});
