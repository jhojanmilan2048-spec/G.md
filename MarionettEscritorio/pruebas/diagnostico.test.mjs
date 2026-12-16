/** E17 — consola de errores: anillo, dedupe, resumen y cableado. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';

const require = createRequire(import.meta.url);
const diag = require('../main/diagnostico.js');

test('registrar y leer: cronológico, con área, mensaje y detalle', () => {
    diag._reiniciar();
    diag.reg('pulso', 'latido fallido', 'Error: x');
    diag.reg('mira', 'no pude ver');
    const e = diag.leer();
    assert.equal(e.length, 2);
    assert.equal(e[0].area, 'pulso');
    assert.equal(e[0].mensaje, 'latido fallido');
    assert.equal(e[0].detalle, 'Error: x');
    assert.equal(e[0].veces, 1);
    assert.equal(e[1].area, 'mira');
    assert.equal(e[1].detalle, '');
    assert.ok(Number.isFinite(e[0].ms), 'marca de tiempo real');
    // leer devuelve copia: mutarla no rompe el registro
    e[0].mensaje = 'hackeado';
    assert.equal(diag.leer()[0].mensaje, 'latido fallido');
});

test('dedupe: el mismo fallo en2 s es UNA entrada con contador', () => {
    diag._reiniciar();
    const real = Date.now;
    let t = 1000000;
    try {
        Date.now = () => t;
        diag.reg('voz', 'reproducción fallida');
        t += 500;
        diag.reg('voz', 'reproducción fallida');
        t += 500;
        diag.reg('voz', 'reproducción fallida');
        assert.equal(diag.leer().length, 1, 'tres golpes seguidos = una línea');
        assert.equal(diag.leer()[0].veces, 3, 'pero el contador dice la verdad');
        t += 3000;   // pasó la ventana
        diag.reg('voz', 'reproducción fallida');
        assert.equal(diag.leer().length, 2, 'más tarde sí es otra entrada');
    } finally { Date.now = real; }
});

test('anillo: tope duro de500, se cae lo más viejo', () => {
    diag._reiniciar();
    for (let i = 0; i < 505; i++) {
        Date.now; // noop
        diag.reg('area' + (i % 7), 'fallo ' + i);
    }
    const e = diag.leer();
    assert.equal(e.length, diag.TOPE);
    assert.equal(e[0].mensaje, 'fallo 5', 'la más vieja que quedó');
    assert.equal(e[e.length - 1].mensaje, 'fallo 504', 'la más nueva');
});

test('limpiarTexto: sin control, sin emojis, con tope', () => {
    assert.equal(diag.limpiarTexto('hola\u0000\u0007 mundo', 100), 'hola mundo');
    assert.equal(diag.limpiarTexto('error \u{1F525} grave', 100), 'error grave',
        'cero emojis incluso si vienen de afuera');
    const largo = diag.limpiarTexto('x'.repeat(600), 500);
    assert.equal(largo.length, 500, 'tope con puntos suspensivos');
    assert.ok(largo.endsWith('…'));
    assert.equal(diag.limpiarTexto(null, 10), '');
    assert.equal(diag.limpiarTexto(undefined, 10), '');
});

test('reg con basura no revienta: área y mensaje por defecto', () => {
    diag._reiniciar();
    const e = diag.reg(null, undefined, null);
    assert.equal(e.area, 'general');
    assert.equal(e.mensaje, '(sin mensaje)');
    assert.equal(e.detalle, '');
    assert.equal(e.veces, 1);
});

test('resumen y contar: qué está fallando, de más a menos', () => {
    diag._reiniciar();
    diag.reg('voz', 'a');
    diag.reg('voz', 'b');
    diag.reg('mira', 'c');
    const r = diag.resumen();
    assert.equal(r[0].area, 'voz');
    assert.equal(r[0].veces, 2);
    assert.equal(r[1].area, 'mira');
    assert.equal(r[1].veces, 1);
    assert.equal(diag.contar('voz'), 2);
    assert.equal(diag.contar('inexistente'), 0);
    diag.limpiar();
    assert.equal(diag.leer().length, 0);
    assert.equal(diag.resumen().length, 0);
});

test('guardián: la terminal está cableada (ventana, icono, IPC y relojes)', () => {
    const main = readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    assert.ok(main.includes("diagnostico.reg('pulso'"), 'reloj del pulso sigue mudo');
    assert.ok(main.includes("diagnostico.reg('borde'"), 'reloj del borde sigue mudo');
    assert.ok(main.includes("diagnostico.reg('iniciativa'"), 'iniciativa sigue muda');
    assert.ok(main.includes("diagnostico.reg('tareas'"), 'tareas sigue mudo');
    assert.ok(main.includes("uncaughtException"), 'excepciones globales sin capturar');
    assert.ok(main.includes("unhandledRejection"), 'promesas sin capturar');
    assert.ok(main.includes("console-message"), 'errores del renderer sin capturar');
    assert.ok(main.includes('function abrirTerminalErrores'), 'ventana de la consola ausente');
    assert.ok(main.includes('crearBandejaDiagnostico'), 'icono aparte ausente');
    assert.ok(main.includes("ipcMain.handle('diagnostico:leer'"), 'IPC de lectura ausente');
    assert.ok(main.includes("label: 'Consola de errores…'"), 'entrada en el menú de bandeja ausente');
    const preload = readFileSync(new URL('../preload/preload.js', import.meta.url), 'utf8');
    assert.ok(preload.includes('diagnosticoLeer'), 'API del preload ausente');
    const html = readFileSync(new URL('../renderer/diagnostico.html', import.meta.url), 'utf8');
    assert.ok(html.includes('diagnosticoLeer'), 'la terminal no usa la API real');
    assert.ok(!/\p{Extended_Pictographic}/u.test(html), 'sin emojis en la terminal');
    assert.ok(existsSync(new URL('../renderer/icono-diagnostico.png', import.meta.url)),
        'icono aparte no encontrado');
});
