/** Pruebas del detector por contenido y la memoria «dónde lo puse». */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const contenido = require('../main/orden/contenido.js');
const clasificador = require('../main/orden/clasificador.js');
const planificador = require('../main/orden/planificador.js');
const politica = require('../main/orden/politica.js');
const ejecutor = require('../main/orden/ejecutor.js');
const escaner = require('../main/orden/escaner.js');

const B = (...bytes) => Buffer.from(bytes.flat());
const T = (texto) => Buffer.from(texto, 'latin1');

/* --- Firmas una por una ------------------------------------------------ */

test('firmas de imagen', () => {
    assert.equal(contenido.detectar(B([0xFF, 0xD8, 0xFF, 0xE0, 0, 0]), 'dat'), 'IMAGEN'); // JPEG
    assert.equal(contenido.detectar(B([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A]), ''), 'IMAGEN'); // PNG
    assert.equal(contenido.detectar(T('GIF89a xxxxxx'), 'bin'), 'IMAGEN');
    assert.equal(contenido.detectar(T('RIFF____WEBPVP8 '), ''), 'IMAGEN');
});

test('firmas de audio: el pedido estrella («si es un audio, a su categoría»)', () => {
    assert.equal(contenido.detectar(T('ID3\x04\x00 etiqueta'), 'txt'), 'AUDIO');   // MP3 disfrazado de txt
    assert.equal(contenido.detectar(B([0xFF, 0xFB, 0x90, 0x00, 1, 2]), ''), 'AUDIO'); // MP3 sin tags ni extensión
    assert.equal(contenido.detectar(T('RIFF____WAVEfmt '), 'dat'), 'AUDIO');
    assert.equal(contenido.detectar(T('OggS\x00\x02____'), ''), 'AUDIO');
    assert.equal(contenido.detectar(T('fLaC\x00\x00\x00"'), ''), 'AUDIO');
    assert.equal(contenido.detectar(T('____ftypM4A \x00\x00'), ''), 'AUDIO');
});

test('familia ftyp: video por defecto, HEIC imagen', () => {
    assert.equal(contenido.detectar(T('____ftypisom____'), ''), 'VIDEO');
    assert.equal(contenido.detectar(T('____ftypheic____'), ''), 'IMAGEN');
    assert.equal(contenido.detectar(B([0x1A, 0x45, 0xDF, 0xA3, 1, 1]), ''), 'VIDEO'); // MKV
});

test('ZIP y sus disfraces: docx/xlsx documentos, apk instalador, zip comprimido', () => {
    assert.equal(contenido.detectar(T('PK\x03\x04____[Content_Types].xml word/document.xml'), 'zip'), 'DOCUMENTO');
    assert.equal(contenido.detectar(T('PK\x03\x04____xl/workbook.xml'), ''), 'DOCUMENTO');
    assert.equal(contenido.detectar(T('PK\x03\x04____AndroidManifest.xml'), 'zip'), 'INSTALADOR');
    assert.equal(contenido.detectar(T('PK\x03\x04____carpeta/archivo.bin'), ''), 'COMPRIMIDO');
});

test('ejecutables, CFBF ambiguo, PDF, SVG y texto plano', () => {
    assert.equal(contenido.detectar(T('MZ\x90\x00____'), ''), 'INSTALADOR');
    assert.equal(contenido.detectar(B([0xD0, 0xCF, 0x11, 0xE0, 1, 1]), 'msi'), 'INSTALADOR');
    assert.equal(contenido.detectar(B([0xD0, 0xCF, 0x11, 0xE0, 1, 1]), 'doc'), 'DOCUMENTO'); // Word viejo
    assert.equal(contenido.detectar(T('%PDF-1.7 ____'), 'bin'), 'DOCUMENTO');
    assert.equal(contenido.detectar(T('<svg xmlns="http://www.w3.org/2000/svg">'), ''), 'IMAGEN');
    assert.equal(contenido.detectar(T('Apuntes de clase: hola\ncon acentos áé'), ''), 'DOCUMENTO');
    assert.equal(contenido.detectar(B([0x00, 0x01, 0x02, 0x03, 0x04, 0x05]), ''), null); // binario anónimo
});

/* --- El contenido manda sobre la extensión ------------------------------ */

test('categoriaReal: MP3 renombrado a .pdf va a AUDIO; sin cabecera decide la extensión', () => {
    const archivo = { extension: 'pdf' };
    assert.equal(clasificador.categoriaReal(archivo, T('ID3\x04 contenido-mp3')), 'AUDIO');
    assert.equal(clasificador.categoriaReal(archivo, null), 'DOCUMENTO');
    assert.equal(clasificador.categoriaReal({ extension: 'xyz' }, null), 'OTRO');
});

test('el planificador archiva por contenido y lo confiesa en el motivo', () => {
    const AHORA = Date.parse('2026-11-12T12:00:00');
    const enganoso = {
        ruta: 'C:/u/Downloads/cancion.txt', nombre: 'cancion.txt', extension: 'txt',
        tamanoBytes: 9, modificadoEpochMs: AHORA - 86400000, zona: 'Downloads'
    };
    const plan = planificador.construir([enganoso], 'C:/u', 'C:/u/pap', AHORA,
        () => 'h', () => T('ID3\x04\x00 mp3-real'));
    assert.equal(plan.acciones.length, 1);
    assert.ok(plan.acciones[0].destino.includes('/Audio/'));
    assert.match(plan.acciones[0].motivo, /detectado por contenido/);
});

/* --- «¿Dónde pusiste…?» --------------------------------------------------- */

test('politica: preguntas de ubicación y frases que no lo son', () => {
    assert.equal(politica.consultaUbicacion('¿dónde pusiste el informe de ventas?'), 'informe de ventas');
    assert.equal(politica.consultaUbicacion('donde quedo la foto del perro'), 'foto del perro');
    assert.equal(politica.consultaUbicacion('búscame el archivo llamado recibo.pdf'), 'recibo.pdf');
    assert.equal(politica.consultaUbicacion('¿dónde estás?'), null);
    assert.equal(politica.consultaUbicacion('ordena mis archivos'), null);
});

test('buscarEnDiarios: encuentra con tildes, ignora deshechos y muertos', () => {
    const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'marionett-memoria-'));
    const bodega = fs.mkdtempSync(path.join(os.tmpdir(), 'marionett-bodega-'));
    const vivo = path.join(bodega, 'Recibo de Cálculo.pdf');
    fs.writeFileSync(vivo, 'x');
    const carpeta = path.join(datos, 'orden');
    fs.mkdirSync(carpeta, { recursive: true });
    const aTsv = (destino) => ['MOVER', 'C:/viejo/a.pdf', escaner.conBarras(destino)].join('\t');
    fs.writeFileSync(path.join(carpeta, 'diario-1.tsv'), aTsv(path.join(bodega, 'muerto.pdf')));
    fs.writeFileSync(path.join(carpeta, 'diario-2.tsv'), aTsv(vivo));
    fs.writeFileSync(path.join(carpeta, 'diario-3.tsv.deshecho'), aTsv(vivo));
    const r = ejecutor.buscarEnDiarios(datos, 'recibo de calculo');
    assert.equal(r.length, 1);
    assert.equal(r[0].nombre, 'Recibo de Cálculo.pdf');
    assert.equal(ejecutor.buscarEnDiarios(datos, 'muerto').length, 0); // ya no existe
});
