/**
 * Pruebas de la WEBERA (E11d): órdenes (incluido «sobre ti»), validación
 * del libro, HTML determinista con escape, flujo con fakes y guardianes.
 * Nació de una fabulación del chat: «creando una página web…» sin manos.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const webera = require('../main/oficina/webera');

test('interpretar: crea/hazme/genera página (web) sobre X; «sobre ti» = Marionett', () => {
    assert.equal(webera.interpretar('crea una página web sobre la muralla china').tema, 'la muralla china');
    assert.equal(webera.interpretar('hazme una pagina sobre los volcanes del Perú').tema, 'los volcanes del Perú');
    assert.ok(webera.interpretar('crea una página web sobre ti').tema.includes('Marionett'));
    assert.ok(webera.interpretar('genera una pagina web sobre ti misma').tema.includes('Marionett'));
    for (const no of ['crea una pagina', 'hazme un word sobre gatos', 'abre una página web', 'pagina web']) {
        assert.equal(webera.interpretar(no), null, no);
    }
});

test('validarLibro: secciones vacías fuera, mínimo 2 con sustancia, topes', () => {
    assert.equal(webera.validarLibro(null), null);
    assert.equal(webera.validarLibro({ titulo: 'X', secciones: [{ titulo: 'vacía', parrafos: [], puntos: [] }] }), null);
    const libro = webera.validarLibro({
        titulo: 'La Muralla China', eslogan: '21 196 km de piedra',
        secciones: [
            { titulo: 'Historia', parrafos: ['Su construcción empezó en el siglo VII a. C. bajo los reinos combatientes.'], puntos: ['Dinastía Ming: 8850 km (1368–1644)'] },
            { titulo: 'Hueca', parrafos: [], puntos: [] },
            { titulo: 'Hoy', parrafos: ['Fue declarada Patrimonio de la Humanidad por la Unesco en 1987.'], puntos: ['p1', 'punto válido ocho', 'otro punto válido', 'cuarto punto aquí', 'quinto que sobra'] }
        ], cierre: 'Visítala.'
    });
    assert.equal(libro.secciones.length, 2, 'la hueca se botó');
    assert.ok(libro.secciones[1].puntos.length <= 4, 'tope de 4 puntos');
});

test('construirHtml: determinista, con paleta de la casa y escape total', () => {
    const html = webera.construirHtml({
        titulo: 'Gatos <script>alert(1)</script>', eslogan: 'M&M "rico"',
        secciones: [
            { titulo: 'Uno', parrafos: ['Párrafo con <b>maldad</b> dentro y largo suficiente.'], puntos: ["O'Brien & co"] },
            { titulo: 'Dos', parrafos: ['Otro párrafo decente con su buen cuerpo de texto.'], puntos: [] }
        ], cierre: 'Fin'
    });
    assert.ok(!html.includes('<script>alert'), 'el título viaja escapado');
    assert.ok(html.includes('&lt;b&gt;maldad&lt;/b&gt;') && html.includes('O&#39;Brien &amp; co'));
    assert.ok(html.includes('#0E1A23') && html.includes('#C9A961'), 'paleta museo de noche');
    assert.ok(html.includes('Hecha por Marionett'));
    assert.ok(!/<link|<script|https?:\/\//.test(html), 'cero dependencias de internet');
});

test('nombreSano: sin tildes, sin locuras, con tope', () => {
    assert.equal(webera.nombreSano('La Muralla China'), 'web-la-muralla-china.html');
    assert.equal(webera.nombreSano('¿¿¿///***!!!'), 'web-pagina.html');
    assert.ok(webera.nombreSano('x'.repeat(200)).length <= 58);
});

function ioFake({ json, abre = true } = {}) {
    const hechos = [];
    return {
        hechos,
        io: {
            consultar: async (s, p) => { hechos.push(['consultar', p]); return { ok: true, texto: json }; },
            carpetaSalida: () => '/tmp/docs',
            existe: () => false,
            escribir: (ruta, html) => hechos.push(['escribir', ruta, html.length]),
            abrir: async (ruta) => { hechos.push(['abrir', ruta]); return abre; },
            avisar: (t) => hechos.push(['avisar', t])
        }
    };
}

const JSON_BUENO = JSON.stringify({
    titulo: 'La Muralla China', eslogan: 'x',
    secciones: [
        { titulo: 'A', parrafos: ['Un párrafo con cuerpo más que suficiente para pasar.'], puntos: [] },
        { titulo: 'B', parrafos: ['Otro párrafo con cuerpo más que suficiente para pasar.'], puntos: [] }
    ], cierre: 'fin'
});

test('flujo: redacta, guarda .html, lo abre y avisa con la ruta', async () => {
    const f = ioFake({ json: 'Claro:\n' + JSON_BUENO });
    const r = webera.procesarMensaje({}, 'crea una página web sobre la muralla china', f.io);
    assert.ok(r.includes('Diseñando'));
    await webera.esperarTarea();
    const escribir = f.hechos.find((h) => h[0] === 'escribir');
    assert.ok(escribir[1].endsWith('web-la-muralla-china.html'));
    assert.ok(f.hechos.some((h) => h[0] === 'abrir'));
    const aviso = f.hechos.find((h) => h[0] === 'avisar')[1];
    assert.ok(aviso.includes('web-la-muralla-china.html') && aviso.includes('La Muralla China'));
});

test('flujo: JSON roto o flaco → aviso honesto, NADA se escribe ni se fabula', async () => {
    const f = ioFake({ json: 'no tengo ganas de json' });
    webera.procesarMensaje({}, 'crea una página web sobre gatos', f.io);
    await webera.esperarTarea();
    assert.ok(!f.hechos.some((h) => h[0] === 'escribir'));
    assert.ok(f.hechos.find((h) => h[0] === 'avisar')[1].includes('incompleto'));
});

test('guardianes: main.js cablea la webera ANTES de la oficinista, con shell real', async () => {
    const fs = await import('node:fs');
    const src = fs.readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    const a = src.indexOf('webera.procesarMensaje');
    const b = src.indexOf('oficinista.procesarMensaje');
    assert.ok(a > 0 && a < b, 'webera antes que oficinista');
    assert.ok(src.includes('await shell.openPath(ruta)'), 'abre con el navegador predeterminado');
});
