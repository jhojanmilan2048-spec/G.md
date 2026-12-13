/**
 * Pruebas de la BUSCADORA (E10c, estilo Perplexity): órdenes, parseo de
 * RSS/Wikipedia, filtro anti-veneno, fusión y el flujo con citas.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const bus = require('../main/navegante/buscadora');

/* ------------------------------------------------------------------ */

test('interpretar: busca/investiga/averigua; archivos, fotos y URLs no son míos', () => {
    assert.deepEqual(bus.interpretar('busca quién ganó el mundial 2022'),
        { consulta: 'quién ganó el mundial 2022' });
    assert.deepEqual(bus.interpretar('investiga en internet el precio del cobre'),
        { consulta: 'el precio del cobre' });
    assert.ok(bus.interpretar('averigua cuándo erupcionó el Ubinas'));
    for (const no of ['busca el archivo notas.txt', 'busca fotos de gatos',
        'busca https://x.io/a', 'hazme un excel sobre volcanes', 'buscar']) {
        assert.equal(bus.interpretar(no), null, no);
    }
});

const RSS = `<rss><channel>
<item><title>Volc&aacute;n Ubinas eleva alerta</title><link>https://rpp.pe/nota</link>
<description><![CDATA[El <b>Ubinas</b> expulsó cenizas en Moquegua.]]></description></item>
<item><title>Recetas de pollo</title><link>https://cocina.io/x</link><description>Pollo al horno</description></item>
<item><title>Sin enlace</title><link>relativo/x</link></item>
</channel></rss>`;

test('parsearRss: título, enlace directo, descripción limpia; sin http fuera', () => {
    const r = bus.parsearRss(RSS, true);
    assert.equal(r.length, 2);
    assert.equal(r[0].titulo, 'Volcán Ubinas eleva alerta');
    assert.equal(r[0].url, 'https://rpp.pe/nota');
    assert.equal(r[0].resumen, 'El Ubinas expulsó cenizas en Moquegua.');
    assert.equal(r[0].legible, true);
});

test('relevantes: el veneno anti-bot se bota sin piedad', () => {
    const limpios = bus.relevantes('volcan Ubinas erupcion', bus.parsearRss(RSS, true));
    assert.equal(limpios.length, 1, 'las recetas de pollo no hablan del Ubinas');
    assert.equal(limpios[0].titulo, 'Volcán Ubinas eleva alerta');
});

test('parsearWikipedia: extracto y enlace legible', () => {
    const r = bus.parsearWikipedia({ query: { pages: { a: {
        index: 1, title: 'Ubinas', fullurl: 'https://es.wikipedia.org/wiki/Ubinas',
        extract: 'El Ubinas es el volcán  más activo del Perú.' } } } });
    assert.equal(r.length, 1);
    assert.equal(r[0].resumen, 'El Ubinas es el volcán más activo del Perú.');
    assert.ok(r[0].legible);
});

test('fusionar: wikipedia primero, sin URLs repetidas, tope 8', () => {
    const w = [{ url: 'https://w/1' }, { url: 'https://w/2' }, { url: 'https://w/3' }];
    const b = [{ url: 'https://w/1?x' }, { url: 'https://b/1' }];
    const n = Array.from({ length: 9 }, (_x, i) => ({ url: 'https://n/' + i }));
    const f = bus.fusionar(w, b, n);
    assert.equal(f[0].url, 'https://w/1');
    assert.equal(f.filter((x) => x.url.startsWith('https://w/1')).length, 1);
    assert.ok(f.length <= 8);
});

/* ------------------------------------------------------------------ */

const PAGINA = '<html><head><title>Nota</title></head><body><article><p>' +
    'El Ubinas lanzó cenizas a 2500 metros de altura el 4 de julio, informó el IGP. '.repeat(8) +
    '</p></article></body></html>';

function ioBuscadora() {
    const avisos = [];
    const consultas = [];
    const pedidas = [];
    return {
        avisos, consultas, pedidas,
        io: {
            traer: async (url) => {
                pedidas.push(url);
                if (url.includes('bing.com')) return { ok: true, html: RSS };
                if (url.includes('news.google')) return { ok: true, html: '<rss><channel><item><title>Ubinas: dos explosiones hoy</title><link>https://news.google.com/rss/articles/X</link></item></channel></rss>' };
                if (url.includes('wikipedia.org/w/api')) return { ok: true, html: JSON.stringify({ query: { pages: { a: { index: 1, title: 'Ubinas', fullurl: 'https://es.wikipedia.org/wiki/Ubinas', extract: 'El Ubinas es el volcán más activo del Perú.' } } } }) };
                return { ok: true, html: PAGINA };
            },
            consultar: async (sistema, prompt) => {
                consultas.push({ sistema, prompt });
                return { ok: true, texto: 'El Ubinas elevó su alerta [1][2].\n\nFuentes:\n1. Ubinas — https://es.wikipedia.org/wiki/Ubinas' };
            },
            avisar: (t) => avisos.push(t)
        }
    };
}

test('flujo: tres fuentes en paralelo, páginas abiertas y síntesis con citas', async () => {
    const f = ioBuscadora();
    const r = bus.procesarMensaje({}, 'busca erupcion del volcan Ubinas', f.io);
    assert.ok(r.includes('investigar'));
    await bus.esperarTarea();
    assert.ok(f.pedidas.some((u) => u.includes('bing.com')), 'consultó Bing');
    assert.ok(f.pedidas.some((u) => u.includes('news.google')), 'consultó Google News');
    assert.ok(f.pedidas.some((u) => u.includes('wikipedia.org/w/api')), 'consultó Wikipedia');
    assert.equal(f.consultas[0].sistema, bus.SISTEMA_SINTETISTA);
    const p = f.consultas[0].prompt;
    assert.ok(p.includes('[1] Ubinas — https://es.wikipedia.org/wiki/Ubinas'), 'wikipedia numerada primero');
    assert.ok(p.includes('Texto de la página'), 'alguna página se abrió entera');
    assert.ok(!p.includes('Recetas de pollo'), 'el veneno no llega al cerebro');
    assert.ok(f.avisos[0].includes('Fuentes:'));
});

test('flujo: las no-legibles (Google News) aportan titular pero no se abren', async () => {
    const f = ioBuscadora();
    bus.procesarMensaje({}, 'busca erupcion del volcan Ubinas', f.io);
    await bus.esperarTarea();
    assert.ok(!f.pedidas.some((u) => u.includes('news.google.com/rss/articles')),
        'el enlace encapsulado de GN jamás se abre');
    assert.ok(f.consultas[0].prompt.includes('Ubinas: dos explosiones hoy'), 'su titular sí es evidencia');
});

test('flujo: nada relevante → aviso honesto, sin molestar al cerebro', async () => {
    const f = ioBuscadora();
    f.io.traer = async () => ({ ok: true, html: RSS.replace(/Ubinas/g, 'XYZ').replace('Volc&aacute;n', 'Otra cosa') });
    bus.procesarMensaje({}, 'busca grifos de antimateria cuántica', f.io);
    await bus.esperarTarea();
    assert.equal(f.consultas.length, 0);
    assert.ok(f.avisos[0].includes('no salió nada'));
});

test('interpretar: pela el relleno — «información sobre X» consulta X a secas', () => {
    assert.equal(bus.interpretar('busca informacion sobre la muralla china').consulta, 'la muralla china');
    assert.equal(bus.interpretar('busca información acerca de los incas').consulta, 'los incas');
    assert.equal(bus.interpretar('busca datos del PIB peruano').consulta, 'PIB peruano');
    assert.equal(bus.interpretar('busca la muralla china').consulta, 'la muralla china', 'sin relleno no toca nada');
});

test('estado: «¿ya encontraste algo?» recibe verdad, no encogimiento', async () => {
    bus._reiniciarEstado();
    assert.ok(bus.responderEstado('¿ya encontraste algo?', Date.now()).includes('ninguna búsqueda'));
    const f = ioBuscadora();
    bus.procesarMensaje({}, 'busca erupcion del volcan Ubinas', f.io);
    assert.ok(bus.procesarMensaje({}, '¿cómo va la búsqueda?', f.io).includes('Sigo con'), 'en curso');
    await bus.esperarTarea();
    assert.ok(bus.procesarMensaje({}, 'ya terminaste', f.io).includes('ya la entregué'), 'entregada');
    assert.equal(bus.responderEstado('busca otra cosa', Date.now()), null, 'no confundir con búsquedas nuevas');
    bus._reiniciarEstado();
});

test('guardianes: main.js cablea la buscadora entre la lectora y la Oficinista', async () => {
    const fs = await import('node:fs');
    const src = fs.readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    const a = src.indexOf('lector.procesarMensaje');
    const b = src.indexOf('buscadora.procesarMensaje');
    const c = src.indexOf('oficinista.procesarMensaje');
    assert.ok(a > 0 && a < b && b < c);
});
