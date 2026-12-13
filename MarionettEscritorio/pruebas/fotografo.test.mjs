/**
 * Pruebas del FOTÓGRAFO del navegador (E10a): parseadores por fuente,
 * veto de bancos con marca de agua, fusión sin duplicados y búsqueda
 * en paralelo con fuentes caídas. Todo con fakes, sin tocar la red.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const foto = require('../main/navegante/fotografo');

/* ------------------------------------------------------------------ */
/* Fixtures mínimos (forma real de cada API)                           */
/* ------------------------------------------------------------------ */

const JSON_COMMONS = {
    query: {
        pages: {
            a: {
                index: 2, title: 'File:Cricket match.jpg',
                imageinfo: [{ thumburl: 'https://up.wiki/thumb/x/Cricket.jpg/2400px-Cricket.jpg',
                    extmetadata: { ImageDescription: { value: '<b>A cricket</b>  match' } } }]
            },
            b: { index: 1, title: 'File:Mapa.gif', imageinfo: [{ thumburl: 'https://up.wiki/Mapa.gif' }] }
        }
    }
};

const JSON_WIKIPEDIA = {
    query: {
        pages: {
            p1: {
                index: 1, title: 'Cricket',
                original: { source: 'https://up.wiki/Cricket_lead.jpg' },
                thumbnail: { source: 'https://up.wiki/Cricket_lead_640.jpg' }
            },
            p2: { index: 2, title: 'Sin foto' }
        }
    }
};

const JSON_OPENVERSE = {
    results: [
        { title: 'Cricket at the Gabba', url: 'https://live.flickr.com/a.jpg',
            thumbnail: 'https://live.flickr.com/a_t.jpg', provider: 'flickr',
            license: 'by', foreign_landing_url: 'https://flickr.com/x' },
        { title: 'Stock preview', url: 'https://cdn.shutterstock.com/b.jpg',
            thumbnail: 'https://cdn.shutterstock.com/b_t.jpg', provider: 'shutterstock' },
        { title: 'Video', url: 'https://live.flickr.com/c.mp4' }
    ]
};

/* ------------------------------------------------------------------ */

test('miniaturaCommons: cualquier ancho de cubeta, original sin escalar, y poda ?utm', () => {
    assert.equal(
        foto.miniaturaCommons('https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7e/F.jpg/3840px-F.jpg?utm_source=x'),
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7e/F.jpg/960px-F.jpg');
    assert.equal(
        foto.miniaturaCommons('https://upload.wikimedia.org/wikipedia/commons/5/52/Cap.jpg?utm_content=thumbnail_unscaled'),
        'https://upload.wikimedia.org/wikipedia/commons/thumb/5/52/Cap.jpg/960px-Cap.jpg');
    assert.equal(foto.miniaturaCommons('https://otra.cosa/x.jpg'), 'https://otra.cosa/x.jpg');
});

test('parsearCommons: candidato con miniatura 960px; gif fuera; orden por index', () => {
    const c = foto.parsearCommons(JSON_COMMONS);
    assert.equal(c.length, 1);
    assert.equal(c[0].titulo, 'Cricket match.jpg');
    assert.equal(c[0].resumen, 'A cricket match');
    assert.equal(c[0].miniatura, 'https://up.wiki/thumb/x/Cricket.jpg/960px-Cricket.jpg');
    assert.equal(c[0].origen, 'commons');
});

test('parsearWikipedia: cabecera del artículo con miniatura; sin foto fuera', () => {
    const c = foto.parsearWikipedia(JSON_WIKIPEDIA);
    assert.equal(c.length, 1);
    assert.equal(c[0].url, 'https://up.wiki/Cricket_lead.jpg');
    assert.equal(c[0].miniatura, 'https://up.wiki/Cricket_lead_640.jpg');
    assert.ok(c[0].resumen.includes('Wikipedia'));
    assert.equal(c[0].origen, 'wikipedia');
});

test('parsearOpenverse: CC con proveedor; mp4 fuera; el veto stock es de filtrarMarcaAgua', () => {
    const c = foto.parsearOpenverse(JSON_OPENVERSE);
    assert.equal(c.length, 2);
    assert.ok(c[0].resumen.includes('CC BY') && c[0].resumen.includes('flickr'));
    const limpios = foto.filtrarMarcaAgua(c);
    assert.equal(limpios.length, 1, 'shutterstock vetado');
    assert.equal(limpios[0].titulo, 'Cricket at the Gabba');
});

test('filtrarMarcaAgua: tumba «watermark» en el título y dominios stock en origenUrl', () => {
    const lista = [
        { titulo: 'Nice photo with watermark', url: 'https://x/a.jpg' },
        { titulo: 'Ok', url: 'https://x/b.jpg', origenUrl: 'https://www.alamy.com/z' },
        { titulo: 'Ok', url: 'https://x/c.jpg' }
    ];
    assert.deepEqual(foto.filtrarMarcaAgua(lista).map((c) => c.url), ['https://x/c.jpg']);
});

test('fusionar: wikipedia primero, sin URLs repetidas, tope 12', () => {
    const w = [{ url: 'https://u/1.jpg', origen: 'wikipedia' }];
    const c = [{ url: 'https://u/1.jpg?x=1', origen: 'commons' }, { url: 'https://u/2.jpg', origen: 'commons' }];
    const o = Array.from({ length: 20 }, (_x, i) => ({ url: 'https://u/o' + i + '.jpg', origen: 'openverse' }));
    const f = foto.fusionar(w, c, o);
    assert.equal(f[0].origen, 'wikipedia');
    assert.equal(f.filter((x) => x.url.startsWith('https://u/1.jpg')).length, 1, 'duplicado (solo query distinta) fuera');
    assert.ok(f.length <= 12);
    assert.equal(f.filter((x) => x.origen === 'openverse').length, 5, 'openverse aporta máximo 5');
});

test('buscar: tres fuentes en paralelo; una caída no tumba a las demás', async () => {
    const pedidas = [];
    const traerJson = async (url) => {
        pedidas.push(url);
        if (url.includes('openverse')) throw new Error('503');
        if (url.includes('commons')) return JSON_COMMONS;
        return JSON_WIKIPEDIA;
    };
    const c = await foto.buscar('cricket match', traerJson);
    assert.equal(pedidas.length, 3);
    assert.deepEqual(c.map((x) => x.origen), ['wikipedia', 'commons']);
    assert.ok(pedidas.every((u) => u.includes('cricket%20match')));
});
