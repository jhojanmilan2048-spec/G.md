/** C4 (investigación de compañía): esconderse al borde — módulo puro. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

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

/* -------------------------------------------------------------- */
/* Fix v0.50.4: formas reales de Electron y reglas de seguridad    */
/* -------------------------------------------------------------- */

test('acepta la forma REAL de Electron (width/height) sin NaN', () => {
    // getBounds() y workArea() devuelven {x,y,width,height} — con la forma
    // vieja {ancho,alto} los cálculos se volvían NaN y decidirMostrar
    // devolvía false SIEMPRE: «el avatar se esconde y no se puede activar».
    const rect = { x: 1500, y: 300, width: 420, height: 640 };
    const area = { x: 0, y: 0, width: 1920, height: 1040 };
    assert.equal(borde.decidirOcultar(rect, area, { x: 700, y: 350 }), 'derecho',
        'borde derecho detectado con la forma de Electron');
    const estado = { borde: 'derecho', area };   // área de Electron, sin ancho/alto
    assert.equal(borde.decidirMostrar({ x: 1900, y: 500 }, estado), true,
        'cursor junto al borde derecho: SÍ vuelve (antes: siempre false)');
    assert.equal(borde.decidirMostrar({ x: 700, y: 500 }, estado), false,
        'cursor en el centro: sigue oculta');
    // la forma vieja sigue funcionando (compatibilidad con los tests)
    assert.equal(borde.decidirOcultar({ x: 0, y: 300, ancho: 420, alto: 640 },
        { x: 0, y: 0, ancho: 1920, alto: 1040 }, { x: 1500, y: 900 }), 'izquierdo');
});

test('puedeOcultar: sin movida no se esconde sola; con gracia tampoco', () => {
    assert.equal(borde.puedeOcultar({ movidaMs: 0, graciaHasta: 0, ahoraMs: 10000 }), false,
        'arranque junto al borde sin haberla movido: no se autodestruye');
    assert.equal(borde.puedeOcultar({ movidaMs: 5000, graciaHasta: 9000, ahoraMs: 8000 }), false,
        'recién activada a mano (bandeja/segunda instancia): gracia');
    assert.equal(borde.puedeOcultar({ movidaMs: 5000, graciaHasta: 9000, ahoraMs: 9001 }), true,
        'movida y gracia vencida: la regla del borde manda');
    assert.equal(borde.puedeOcultar({ movidaMs: 5000, ahoraMs: 999999 }), true,
        'sin gracia establecida: solo importa la movida');
    assert.equal(borde.puedeOcultar(null), false);
});

/* E25 — la mascota que camina no arma la movida (bug: se oculta a los 6–8 s). */
test('movidaTrasEvento: el paseo propio DESARMA; la rueda no toca; el usuario arma', () => {
    // Paseo/alarma de la mascota activa → desarma aunque el bounds cambie.
    assert.equal(borde.movidaTrasEvento({
        ahoraMs: 10000, internaHastaMs: 10500, ruedaHastaMs: 0,
        cambioBounds: true, movidaMs: 7000
    }), 0, 'movimiento propio: la movida del usuario se invalida');
    // Rueda activa → no toca la movida previa ni arma desde frío.
    assert.equal(borde.movidaTrasEvento({
        ahoraMs: 10000, ruedaHastaMs: 10500, internaHastaMs: 0,
        cambioBounds: true, movidaMs: 7000
    }), 7000, 'rueda: suprime sin desarmar');
    assert.equal(borde.movidaTrasEvento({
        ahoraMs: 10000, ruedaHastaMs: 10500, internaHastaMs: 0,
        cambioBounds: true, movidaMs: 0
    }), 0, 'rueda desde frío: jamás arma');
    // Usuario normal: cambio de bounds arma; sin cambio conserva.
    assert.equal(borde.movidaTrasEvento({
        ahoraMs: 12345, ruedaHastaMs: 0, internaHastaMs: 0,
        cambioBounds: true, movidaMs: 7000
    }), 12345, 'arrastre de verdad: arma');
    assert.equal(borde.movidaTrasEvento({
        ahoraMs: 12345, ruedaHastaMs: 0, internaHastaMs: 0,
        cambioBounds: false, movidaMs: 7000
    }), 7000, 'sin cambio de bounds: conserva');
    // Colas vencidas: ya no mandan.
    assert.equal(borde.movidaTrasEvento({
        ahoraMs: 11000, ruedaHastaMs: 10500, internaHastaMs: 10500,
        cambioBounds: true, movidaMs: 7000
    }), 11000, 'cola vencida: manda el evento normal');
    assert.equal(borde.movidaTrasEvento(null), 0, 'entrada basura: sin armas');
});

test('guardián: el fix está cableado en main (movida, gracia y reactivar)', () => {
    const main = readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    assert.ok(main.includes('borde.puedeOcultar'), 'guarda puedeOcultar ausente');
    assert.ok(main.includes('graciaBordeHasta = Date.now()'), 'gracia ausente');
    assert.ok(main.includes('ultimaMovidaAvatar = 0'), 'reset de movida ausente');
    assert.ok(main.includes('borde.movidaTrasEvento'), 'E25: clasificador de movida ausente');
    assert.ok(main.includes('movInternaHastaMs'), 'E25: ventana de movimiento interno ausente');
    assert.ok(main.includes('alMoverInterno'), 'E25: callback del paseo propio ausente');
    // E26 — el arrastre del usuario manda sobre la mascota.
    assert.ok(main.includes("ipcMain.on('ventana:arrastre'"), 'E26: detector de arrastre ausente');
    assert.ok(main.includes('enArrastre:'), 'E26: deps.enArrastre ausente');
    const preload = readFileSync(new URL('../preload/preload.js', import.meta.url), 'utf8');
    assert.ok(preload.includes('ventana:arrastre'), 'E26: preload no reporta arrastre');
    assert.ok(preload.includes('evento.buttons'), 'E26: preload no lee el botón presionado');
    const seg = main.slice(main.indexOf("app.on('second-instance'"));
    assert.ok(seg.slice(0, 400).includes('crearVentanaAvatar'),
        'segunda instancia sin ventana debe reabrirla');
});

/* E22 — ANTI-PARPADEO: ocultar y mostrar no pueden solaparse jamás. */

test('E22: cursor en la banda de reaparición → NO se oculta (el bug del parpadeo)', () => {
    // Ventana tocando el borde inferior (paso al hacer la avatar MÁS ALTA);
    // cursor en la banda de mostrar pero FUERA de la ventana: antes
    // ocultaba en un tick y mostraba en el siguiente → parpadeo cada 400 ms.
    const rect = { x: 100, y: 360, ancho: 420, alto: 700 };
    const area = { x: 0, y: 0, ancho: 1920, alto: 1040 };
    const cursor = { x: 1500, y: 1035 };   // inferior, lejos de la ventana
    assert.equal(borde.decidirOcultar(rect, area, cursor), null,
        'con el cursor en la zona de mostrar, ocultar provocaría un bucle');
    // ...y el mismo cursor SÍ la mostraría si estuviera oculta: era el bucle.
    assert.equal(borde.decidirMostrar(cursor, { borde: 'inferior', area }), true);
});

test('E22: exclusión mutua por construcción (rejilla: ocultar ⇒ nunca mostrar)', () => {
    const area = { x: 0, y: 0, ancho: 1920, alto: 1040 };
    const bordes = [
        { x: 0, y: 300, ancho: 420, alto: 640 },       // izquierdo
        { x: 1500, y: 300, ancho: 420, alto: 640 },    // derecho
        { x: 750, y: 0, ancho: 420, alto: 640 },       // superior
        { x: 750, y: 400, ancho: 420, alto: 640 }      // inferior
    ];
    for (const rect of bordes) {
        for (let cx = 0; cx <= 1920; cx += 60) {
            for (let cy = 0; cy <= 1040; cy += 60) {
                const cursor = { x: cx, y: cy };
                const oculta = borde.decidirOcultar(rect, area, cursor);
                if (oculta) {
                    assert.equal(
                        borde.decidirMostrar(cursor, { borde: oculta, area }), false,
                        'bucle: decidirOcultar devolvió ' + oculta +
                        ' para cursor ' + cx + ',' + cy + ' y mostraba igual');
                }
            }
        }
    }
});

test('E22: con el cursor lejos de la banda de mostrar, la lógica normal sigue (se oculta)', () => {
    const rect = { x: 0, y: 300, ancho: 420, alto: 640 };
    const area = { x: 0, y: 0, ancho: 1920, alto: 1040 };
    // Centro de la pantalla: fuera de la ventana y fuera de la banda.
    assert.equal(borde.decidirOcultar(rect, area, { x: 1200, y: 500 }), 'izquierdo',
        'arrastraste al borde y te fuiste: se oculta como siempre');
    // Banda del borde izquierdo PERO fuera de la ventana: a 150 px (> radio 90).
    assert.equal(borde.decidirOcultar(rect, area, { x: 150, y: 980 }), 'izquierdo',
        'fuera del radio de reaparición también se oculta');
});
