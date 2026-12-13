/**
 * Pruebas de la LECTORA del navegador (E10b): órdenes, valla de URLs,
 * extracción de texto HTML y el flujo completo con fakes.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const lector = require('../main/navegante/lector');

/* ------------------------------------------------------------------ */
/* Órdenes                                                             */
/* ------------------------------------------------------------------ */

test('interpretar: lee/resume/abre con y sin pregunta; www gana https', () => {
    assert.deepEqual(lector.interpretar('lee https://es.wikipedia.org/wiki/Misti'),
        { url: 'https://es.wikipedia.org/wiki/Misti', pregunta: null });
    assert.deepEqual(lector.interpretar('resume la página www.rpp.pe/noticia y dime qué pasó con el volcán'),
        { url: 'https://www.rpp.pe/noticia', pregunta: 'qué pasó con el volcán' });
    assert.equal(lector.interpretar('abre el enlace: https://x.io/a).').url, 'https://x.io/a');
    assert.equal(lector.interpretar('qué dice https://elpais.com/ciencia').url, 'https://elpais.com/ciencia');
    for (const no of ['lee el quijote', 'hazme un word sobre gatos', 'abre la puerta', 'https://solo.url']) {
        assert.equal(lector.interpretar(no), null, no);
    }
});

test('urlSegura: la lectora no es puerta trasera a la red local', () => {
    assert.ok(lector.urlSegura('https://es.wikipedia.org/wiki/Misti'));
    assert.ok(lector.urlSegura('http://example.com'));
    for (const mala of ['ftp://x.com', 'file:///etc/passwd', 'https://user:clave@x.com',
        'http://localhost:8790/api', 'http://127.0.0.1/', 'http://192.168.1.1/router',
        'http://10.0.0.5/', 'http://172.20.3.1/', 'http://169.254.1.1/', 'no-es-url']) {
        assert.equal(lector.urlSegura(mala), false, mala);
    }
});

/* ------------------------------------------------------------------ */
/* Extracción                                                          */
/* ------------------------------------------------------------------ */

const HTML = `<html><head><title>El Misti &mdash; Wikipedia</title>
<style>body{color:red}</style><script>var x=1;</script></head>
<body><nav><a href="/">Inicio</a> Portal Comunidad</nav>
<article><h1>El Misti</h1>
<p>El Misti es un volc&aacute;n de 5822 metros.</p>
<ul><li>Arequipa</li><li>&Uacute;ltima erupci&oacute;n: 1985</li></ul>
<script>analytics()</script></article>
<footer>Licencia CC &copy; pie enorme con enlaces</footer></body></html>`;

test('extraerTexto: manda el article; fuera script/style/nav/footer; entidades y viñetas', () => {
    const { titulo, texto } = lector.extraerTexto(HTML);
    assert.equal(titulo, 'El Misti — Wikipedia');
    assert.ok(texto.includes('volcán de 5822 metros'), 'entidades decodificadas');
    assert.ok(texto.includes('• Arequipa') && texto.includes('• Última erupción: 1985'), 'viñetas');
    assert.ok(!texto.includes('var x') && !texto.includes('analytics'), 'sin script');
    assert.ok(!texto.includes('Portal Comunidad') && !texto.includes('pie enorme'), 'sin nav ni footer');
});

test('extraerTexto: tope de texto y páginas vacías', () => {
    const gorda = '<body><p>' + 'dato '.repeat(5000) + '</p></body>';
    assert.ok(lector.extraerTexto(gorda).texto.length <= lector.TOPE_TEXTO);
    assert.equal(lector.extraerTexto('<body><script>spa()</script></body>').texto, '');
});

/* ------------------------------------------------------------------ */
/* Flujo                                                               */
/* ------------------------------------------------------------------ */

function ioLector({ traer, consultar } = {}) {
    const avisos = [];
    const consultas = [];
    return {
        avisos, consultas,
        io: {
            traer: traer || (async () => ({ ok: true, estado: 200, tipo: 'text/html', html: HTML })),
            consultar: consultar === null ? null : (consultar || (async (sistema, prompt) => {
                consultas.push({ sistema, prompt });
                return { ok: true, texto: 'La página trata del Misti. Fuente: El Misti — Wikipedia' };
            })),
            avisar: (t) => avisos.push(t)
        }
    };
}

test('flujo: «lee <url>» → traída, texto al cerebro y resumen avisado', async () => {
    const f = ioLector();
    const r = lector.procesarMensaje({}, 'lee https://es.wikipedia.org/wiki/Misti', f.io);
    assert.ok(r.includes('Voy a leer'));
    await lector.esperarTarea();
    assert.equal(f.consultas.length, 1);
    assert.equal(f.consultas[0].sistema, lector.SISTEMA_LECTORA);
    assert.ok(f.consultas[0].prompt.includes('volcán de 5822 metros'), 'el texto extraído viaja al cerebro');
    assert.ok(f.consultas[0].prompt.includes('resume la página'), 'petición por defecto');
    assert.ok(f.avisos[0].includes('Misti'));
});

test('flujo: la pregunta del usuario viaja como petición', async () => {
    const f = ioLector();
    lector.procesarMensaje({}, 'lee https://x.io/a y dime cuándo fue la última erupción', f.io);
    await lector.esperarTarea();
    assert.ok(f.consultas[0].prompt.includes('Petición: cuándo fue la última erupción'));
});

test('flujo: 404, página sin texto y URL vetada — honestidad sin drama', async () => {
    const f404 = ioLector({ traer: async () => ({ ok: false, estado: 404, tipo: 'text/html' }) });
    lector.procesarMensaje({}, 'lee https://x.io/rota', f404.io);
    await lector.esperarTarea();
    assert.ok(f404.avisos[0].includes('404'));
    assert.equal(f404.consultas.length, 0, 'sin texto no se molesta al cerebro');

    const fVacia = ioLector({ traer: async () => ({ ok: true, estado: 200, tipo: 'text/html', html: '<body><script>x()</script></body>' }) });
    lector.procesarMensaje({}, 'lee https://x.io/spa', fVacia.io);
    await lector.esperarTarea();
    assert.ok(fVacia.avisos[0].includes('casi no trae texto'));

    const fLocal = ioLector();
    const r = lector.procesarMensaje({}, 'lee http://192.168.1.1/admin', fLocal.io);
    assert.ok(r.includes('no la toco'), 'respuesta inmediata, sin tarea');
});

test('flujo: sin cerebro, la lectora entrega el arranque del texto', async () => {
    const f = ioLector({ consultar: null });
    lector.procesarMensaje({}, 'lee https://x.io/a', f.io);
    await lector.esperarTarea();
    assert.ok(f.avisos[0].includes('Así empieza:'));
});

test('guardianes: main.js cablea la lectora antes de la Oficinista, con valla de tipo y peso', async () => {
    const fs = await import('node:fs');
    const src = fs.readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    assert.ok(src.includes("require('./navegante/lector')"));
    const posLector = src.indexOf('lector.procesarMensaje');
    const posOficina = src.indexOf('oficinista.procesarMensaje');
    assert.ok(posLector > 0 && posLector < posOficina, 'la lectora atiende antes que la oficinista');
    assert.ok(src.includes('3 * 1024 * 1024'), 'tope de peso de página');
    assert.ok(src.includes('text\\/html|text\\/plain'), 'solo páginas de texto');
});
