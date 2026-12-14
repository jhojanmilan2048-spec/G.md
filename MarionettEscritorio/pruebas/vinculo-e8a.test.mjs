/**
 * E8a — Vínculo CÓMODO: QR escaneable + archivos en ambos sentidos.
 *
 * Guardianes:
 *  - el QR es un SVG de verdad (patrones de búsqueda incluidos) y la
 *    ventana del escritorio trae instrucciones es-PE;
 *  - subir (teléfono→PC) pasa por io.guardar con nombre SANEADO
 *    (ni ../, ni rutas: jamás pisar originales ni escapar de la carpeta);
 *  - buzón (PC→teléfono): lista solo metadatos, bajar exige token;
 *  - «mándale X al teléfono» se entiende en todas sus formas;
 *  - servidor HTTP REAL + fetch real, como el resto de la suite.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const vinculo = require('../main/vinculo/vinculo.js');
const qr = require('../main/vinculo/qr.js');
const aqui = path.dirname(fileURLToPath(import.meta.url));

/* ------------------------------------------------------------------ */
/* QR                                                                  */
/* ------------------------------------------------------------------ */

test('qrASvg: SVG real, cuadrado, con módulos y zona de silencio', () => {
    const svg = qr.qrASvg('http://192.168.1.34:8790/v/' + 'ab'.repeat(16));
    assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
    assert.ok(svg.includes('<rect'), 'módulos pintados');
    const m = /viewBox="0 0 (\d+) (\d+)"/.exec(svg);
    assert.equal(m[1], m[2], 'el QR es cuadrado');
    // Zona de silencio: el primer módulo oscuro arranca en 4 celdas (32px).
    assert.ok(svg.includes('x="32" y="32"'), 'patrón de búsqueda tras el margen reglamentario');
});

test('qrASvg: dos URLs distintas dan QRs distintos', () => {
    assert.notEqual(qr.qrASvg('http://192.168.1.34:8790/v/aaa'), qr.qrASvg('http://192.168.1.34:8790/v/bbb'));
});

test('paginaQr: instrucciones es-PE, QR embebido y advertencia de llave', () => {
    const html = qr.paginaQr('http://192.168.1.34:8790/v/abc', ['http://192.168.1.34:8790/v/abc', 'http://10.0.0.2:8790/v/abc']);
    assert.ok(html.includes('misma Wi-Fi'));
    assert.ok(html.includes('Añadir a pantalla de inicio'));
    assert.ok(html.includes('<svg'));
    assert.ok(html.includes('no compartas este QR'));
    assert.ok(html.includes('http://10.0.0.2:8790/v/abc'), 'las otras IPs se listan');
});

/* ------------------------------------------------------------------ */
/* Archivos teléfono→PC (subir)                                        */
/* ------------------------------------------------------------------ */

function armar(puerto, io, icono) {
    const token = vinculo.nuevoToken();
    const avisos = [];
    const v = vinculo.crearVinculo({
        puerto, token, io, icono,
        atender: async () => ({ texto: '' }),
        avisar: (t) => avisos.push(t)
    });
    return { token, v, avisos, base: 'http://127.0.0.1:' + puerto };
}

test('subir: el archivo llega a io.guardar y la PC avisa por burbuja', async () => {
    const guardados = [];
    const { token, v, avisos, base } = armar(18961, {
        guardar: (nombre, datos) => { guardados.push({ nombre, datos }); return 'C:\\Descargas\\' + nombre; }
    });
    await v.listo;
    const r = await fetch(base + '/api/subir?token=' + token + '&nombre=' + encodeURIComponent('foto playa.jpg'),
        { method: 'POST', body: Buffer.from([1, 2, 3, 4]) });
    const j = await r.json();
    assert.equal(j.ok, true);
    assert.ok(j.ruta.includes('foto playa.jpg'));
    assert.equal(guardados[0].nombre, 'foto playa.jpg');
    assert.deepEqual([...guardados[0].datos], [1, 2, 3, 4], 'los bytes llegan INTACTOS');
    assert.ok(avisos.some((a) => a.includes('foto playa.jpg')), 'burbuja en el escritorio');
    await v.cerrar();
});

test('subir: nombres con travesuras quedan saneados (jamás escapar de la carpeta)', async () => {
    const guardados = [];
    const { token, v, base } = armar(18962, { guardar: (nombre) => { guardados.push(nombre); return nombre; } });
    await v.listo;
    for (const malo of ['..\\..\\windows\\system32\\pwned.dll', '../../etc/passwd', 'con<tro>l?.txt']) {
        await fetch(base + '/api/subir?token=' + token + '&nombre=' + encodeURIComponent(malo),
            { method: 'POST', body: Buffer.from('x') });
    }
    for (const n of guardados) {
        assert.ok(!n.includes('/') && !n.includes('\\'), 'sin rutas: ' + n);
        assert.ok(!n.startsWith('.'), 'sin punto inicial: ' + n);
        assert.ok(!/[<>?]/.test(n), 'sin caracteres prohibidos: ' + n);
    }
    await v.cerrar();
});

test('subir: sin token 403, vacío 400, sin io un 500 honesto', async () => {
    const { token, v, base } = armar(18963, null);
    await v.listo;
    assert.equal((await fetch(base + '/api/subir?token=malo&nombre=x', { method: 'POST', body: 'x' })).status, 403);
    const sinIo = await fetch(base + '/api/subir?token=' + token + '&nombre=x', { method: 'POST', body: 'x' });
    assert.equal(sinIo.status, 500);
    assert.ok((await sinIo.json()).error.includes('io'), 'error honesto, no silencio');
    await v.cerrar();
});

/* ------------------------------------------------------------------ */
/* Buzón PC→teléfono                                                   */
/* ------------------------------------------------------------------ */

test('buzón: lista metadatos (NUNCA la ruta), bajar entrega los bytes', async () => {
    const contenido = Buffer.from('pdf de mentira');
    const { token, v, base } = armar(18964, {
        guardar: () => '', leer: (ruta) => { assert.equal(ruta, 'C:\\Docs\\factura.pdf'); return contenido; }
    });
    await v.listo;
    const id = v.ponerEnBuzon('C:\\Docs\\factura.pdf', 'factura.pdf', contenido.length);
    const lista = await (await fetch(base + '/api/buzon?token=' + token)).json();
    assert.equal(lista.archivos.length, 1);
    assert.deepEqual(lista.archivos[0], { id, nombre: 'factura.pdf', bytes: contenido.length });
    assert.ok(!JSON.stringify(lista).includes('C:\\\\Docs'), 'la ruta del disco JAMÁS viaja al teléfono');
    const bajada = await fetch(base + '/api/bajar?token=' + token + '&id=' + id);
    assert.equal(bajada.status, 200);
    assert.ok(bajada.headers.get('content-disposition').includes('factura.pdf'));
    assert.deepEqual(Buffer.from(await bajada.arrayBuffer()), contenido);
    // Token malo e id inexistente: puerta cerrada y 404 honesto.
    assert.equal((await fetch(base + '/api/buzon?token=malo')).status, 403);
    assert.equal((await fetch(base + '/api/bajar?token=' + token + '&id=nope')).status, 404);
    await v.cerrar();
});

test('buzón: tope de 20 — los viejos se caen', async () => {
    const { token, v, base } = armar(18965, { guardar: () => '', leer: () => Buffer.from('x') });
    await v.listo;
    for (let i = 0; i < 30; i++) v.ponerEnBuzon('C:\\x\\a' + i, 'a' + i + '.txt', 1);
    const lista = await (await fetch(base + '/api/buzon?token=' + token)).json();
    assert.equal(lista.archivos.length, vinculo.MAX_BUZON);
    assert.equal(lista.archivos[19].nombre, 'a29.txt');
    await v.cerrar();
});

/* ------------------------------------------------------------------ */
/* La página nueva y el icono                                          */
/* ------------------------------------------------------------------ */

test('página: clip de adjuntar, tarjetas de descarga e icono instalable', async () => {
    const icono = Buffer.from('PNGfalso');
    const { token, v, base } = armar(18966, null, icono);
    await v.listo;
    const html = await (await fetch(base + '/v/' + token)).text();
    assert.ok(html.includes('id="clip"'), 'botón Adjuntar');
    assert.ok(html.includes('/api/subir?token='), 'la subida apunta al endpoint');
    assert.ok(html.includes('/api/buzon?token='), 'el sondeo mira el buzón');
    assert.ok(html.includes('apple-touch-icon'), 'icono para pantalla de inicio');
    const ri = await fetch(base + '/v/' + token + '/icono.png');
    assert.equal(ri.status, 200);
    assert.equal(ri.headers.get('content-type'), 'image/png');
    assert.deepEqual(Buffer.from(await ri.arrayBuffer()), icono);
    assert.equal((await fetch(base + '/v/tokenfalso/icono.png')).status, 403, 'icono también exige token');
    await v.cerrar();
});

/* ------------------------------------------------------------------ */
/* «mándale X al teléfono»                                             */
/* ------------------------------------------------------------------ */

test('interpretarEnvioTelefono: todas las formas naturales', () => {
    const casos = [
        ['mandale factura.pdf al telefono', 'factura.pdf'],
        ['manda la foto playa.jpg al celular', 'playa.jpg'],
        ['enviale el archivo notas.txt al movil', 'notas.txt'],
        ['pasame el video cumple.mp4 al telefono', 'cumple.mp4'],
        ['mandale *.pdf al telefono', '*.pdf'],
        ['pasa informe final.docx a mi celular', 'informe final.docx']
    ];
    for (const [frase, esperado] of casos) {
        assert.equal(vinculo.interpretarEnvioTelefono(frase), esperado, frase);
    }
});

test('interpretarEnvioTelefono: lo ajeno sigue de largo (ni WhatsApp ni mensajes)', () => {
    for (const frase of ['mandale un mensaje a juan', 'manda el informe a la impresora',
        'vincula mi telefono', 'limpia el disco', 'mandale saludos al grupo']) {
        assert.equal(vinculo.interpretarEnvioTelefono(frase), null, frase);
    }
});

/* ------------------------------------------------------------------ */
/* Guardianes de integración                                           */
/* ------------------------------------------------------------------ */

test('GUARDIÁN: main.js muestra el QR, guarda sin pisar y cablea el envío', () => {
    const main = fs.readFileSync(path.join(aqui, '..', 'main', 'main.js'), 'utf8');
    assert.ok(main.includes('mostrarVentanaQr(urls)'), 'vincular abre la ventana del QR');
    assert.ok(main.includes("require('./vinculo/qr')"), 'el módulo QR está importado');
    assert.ok(main.includes('interpretarEnvioTelefono(llano)'), 'el envío se entiende en texto llano');
    assert.ok(main.includes('ponerEnBuzon'), 'y termina en el buzón');
    assert.ok(main.includes("'Marionett del teléfono'"), 'las subidas van a su carpeta propia');
    assert.ok(main.includes("base + ' (' + n + ')' + ext"), 'jamás pisar: numera si existe');
    assert.ok(main.includes('sandbox: true'), 'la ventana del QR va en sandbox');
});

test('GUARDIÁN: qrgen.js es la biblioteca MIT vendoreada, con su licencia', () => {
    const fuente = fs.readFileSync(path.join(aqui, '..', 'main', 'vinculo', 'qrgen.js'), 'utf8');
    assert.ok(fuente.includes('Kazuhiko Arase'), 'autoría intacta');
    assert.ok(fuente.includes('MIT license'), 'licencia intacta');
});
