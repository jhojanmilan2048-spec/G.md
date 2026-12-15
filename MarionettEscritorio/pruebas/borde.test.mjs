/** C4 (investigación de compañía): esconderse al borde — módulo puro. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const borde = require('../main/mascota/borde.js');

const AREA = { x: 0, y: 0, ancho: 1920, alto: 1040 }; // workArea típica

test('ventana lejos del borde: no se oculta', () => {
    const rect = { x: 800, y: 200, ancho: 420, alto: 640 };
    const cursor = { x: 1500, y: 900 };
    assert.equal(borde.decidirOcultar(rect, AREA, cursor), null);
});

test('ventana en el borde izquierdo con el cursor lejos: se oculta', () => {
    const rect = { x: 0, y: 300, ancho: 420, alto: 640 };
    const cursor = { x: 1500, y: 900 };
    assert.equal(borde.decidirOcultar(rect, AREA, cursor), 'izquierdo');
});

test('con el cursor SOBRE la ventana no se oculta (sin parpadeo al arrastrar)', () => {
    const rect = { x: 0, y: 300, ancho: 420, alto: 640 };
    const cursor = { x: 60, y: 320 }; // en la barra de arrastre
    assert.equal(borde.decidirOcultar(rect, AREA, cursor), null);
});

test('reaparece solo cuando el cursor vuelve a ESE borde', () => {
    const estado = { borde: 'izquierdo', area: AREA };
    assert.equal(borde.decidirMostrar({ x: 1400, y: 800 }, estado), false,
        'cursor en el centro: sigue oculta');
    assert.equal(borde.decidirMostrar({ x: 40, y: 500 }, estado), true,
        'cursor junto al borde izquierdo: vuelve');
    assert.equal(borde.decidirMostrar({ x: 500, y: 500 }, estado), false,
        'aun dentro del radio pero lejos del borde: nada');
});

test('sin estado de borde guardado (ocultada a mano) jamás regresa', () => {
    assert.equal(borde.decidirMostrar({ x: 10, y: 10 }, null), false);
    assert.equal(borde.decidirMostrar({ x: 10, y: 10 }, {}), false);
    assert.equal(borde.decidirMostrar({ x: 10, y: 10 }, { borde: 'x', area: AREA }), false);
});

test('los4 bordes y determinismo', () => {
    const casos = [
        [{ x: 1500, y: 300, ancho: 420, alto: 640 }, 'derecho'],
        [{ x: 800, y: 0, ancho: 420, alto: 640 }, 'superior'],
        [{ x: 800, y: 400, ancho: 420, alto: 640 }, 'inferior']
    ];
    for (const [rect, esperado] of casos) {
        const r1 = borde.decidirOcultar(rect, AREA, { x: 700, y: 350 });
        const r2 = borde.decidirOcultar(rect, AREA, { x: 700, y: 350 });
        assert.equal(r1, esperado);
        assert.equal(r1, r2, 'misma entrada = misma salida');
    }
});
