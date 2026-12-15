/** C6 (investigación de compañía): tamaño ajustable del avatar. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const config = require('../main/config.js');

test('tamanoProporcional: acota a 300–700 y respeta la proporción 420x640', () => {
    assert.deepEqual(config.tamanoProporcional(420), { ancho: 420, alto: 640 },
        'el tamaño base no se mueve');
    assert.deepEqual(config.tamanoProporcional(300), { ancho: 300, alto: Math.round(300 * 640 / 420) });
    assert.deepEqual(config.tamanoProporcional(700), { ancho: 700, alto: Math.round(700 * 640 / 420) });
    assert.equal(config.tamanoProporcional(100).ancho, 300, 'mínimo por debajo');
    assert.equal(config.tamanoProporcional(5000).ancho, 700, 'máximo por encima');
});

test('tamanoProporcional: entradas basura y determinismo', () => {
    assert.deepEqual(config.tamanoProporcional('hola'), config.tamanoProporcional(undefined));
    assert.deepEqual(config.tamanoProporcional(NaN), config.tamanoProporcional(420));
    const a = config.tamanoProporcional(555);
    const b = config.tamanoProporcional(555);
    assert.deepEqual(a, b, 'misma entrada = mismo tamaño');
    assert.equal(a.ancho % 10, 0, 'redondeo a decenas');
});

test('guardarConfig: cambiar solo ancho/alto NO borra la posición x,y', () => {
    const dir = mkdtempSync(join(tmpdir(), 'marionett-tam-'));
    config.guardarConfig(dir, { ventana: { x: 111, y: 222, ancho: 420, alto: 640 } });
    const cambios = { ventana: config.tamanoProporcional(560) };
    const nueva = config.guardarConfig(dir, cambios);
    assert.equal(nueva.ventana.x, 111, 'x intacta');
    assert.equal(nueva.ventana.y, 222, 'y intacta');
    assert.equal(nueva.ventana.ancho, 560, 'ancho nuevo');
    assert.equal(nueva.ventana.alto, Math.round(560 * 640 / 420), 'alto proporcional');
});
