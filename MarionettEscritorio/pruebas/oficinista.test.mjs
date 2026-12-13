/**
 * E13a — Pruebas de LA OFICINISTA: ZIP, .docx, PDF, órdenes y flujo.
 * Las fábricas se prueban DESARMANDO los archivos: el ZIP se abre con un
 * lector propio del test, y del PDF se verifica CADA offset del xref.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';

const zip = (await import('../main/oficina/zip.js')).default ?? await import('../main/oficina/zip.js');
const docx = (await import('../main/oficina/docx.js')).default ?? await import('../main/oficina/docx.js');
const pdf = (await import('../main/oficina/pdf.js')).default ?? await import('../main/oficina/pdf.js');
const ofi = (await import('../main/oficina/oficinista.js')).default ?? await import('../main/oficina/oficinista.js');

/* ------------------------------------------------------------------ */
/* Lector ZIP del test (STORE): desarma lo que empaqueta zip.js        */
/* ------------------------------------------------------------------ */

function desarmarZip(buf) {
    const finPos = buf.lastIndexOf(Buffer.from([0x50, 0x4B, 0x05, 0x06]));
    assert.ok(finPos >= 0, 'falta EOCD');
    const cuantas = buf.readUInt16LE(finPos + 10);
    const iniDir = buf.readUInt32LE(finPos + 16);
    const entradas = new Map();
    let p = iniDir;
    for (let i = 0; i < cuantas; i++) {
        assert.equal(buf.readUInt32LE(p), 0x02014B50, 'firma central rota');
        const tam = buf.readUInt32LE(p + 24);
        const lnNombre = buf.readUInt16LE(p + 28);
        const lnExtra = buf.readUInt16LE(p + 30);
        const lnCom = buf.readUInt16LE(p + 32);
        const off = buf.readUInt32LE(p + 42);
        const nombre = buf.toString('utf8', p + 46, p + 46 + lnNombre);
        // Entrada local: saltar cabecera para llegar a los datos.
        assert.equal(buf.readUInt32LE(off), 0x04034B50, 'firma local rota');
        const lnNombreL = buf.readUInt16LE(off + 26);
        const lnExtraL = buf.readUInt16LE(off + 28);
        const iniDatos = off + 30 + lnNombreL + lnExtraL;
        entradas.set(nombre, buf.subarray(iniDatos, iniDatos + tam));
        p += 46 + lnNombre + lnExtra + lnCom;
    }
    return entradas;
}

/* ------------------------------------------------------------------ */
/* ZIP                                                                 */
/* ------------------------------------------------------------------ */

test('crc32: vector clásico «123456789» → 0xCBF43926', () => {
    assert.equal(zip.crc32(Buffer.from('123456789')), 0xCBF43926);
});

test('zip: lo empaquetado se desarma idéntico', () => {
    const b = zip.empaquetar([
        { nombre: 'a.txt', datos: Buffer.from('hola á é ñ', 'utf8') },
        { nombre: 'dir/b.xml', datos: '<x>1</x>' }
    ]);
    const e = desarmarZip(b);
    assert.equal(e.size, 2);
    assert.equal(e.get('a.txt').toString('utf8'), 'hola á é ñ');
    assert.equal(e.get('dir/b.xml').toString('utf8'), '<x>1</x>');
});

test('zip: mismo contenido → mismos bytes (reproducible)', () => {
    const uno = zip.empaquetar([{ nombre: 'x', datos: 'y' }]);
    const dos = zip.empaquetar([{ nombre: 'x', datos: 'y' }]);
    assert.ok(uno.equals(dos));
});

/* ------------------------------------------------------------------ */
/* DOCX                                                                */
/* ------------------------------------------------------------------ */

const BLOQUES = ofi.parsearEstructura([
    '# Informe de prueba',
    '',
    'Primer párrafo con **negrita** y *cursiva*.',
    '',
    '## Sección uno',
    '- punto A',
    '- punto B',
    '1. paso uno',
    '2. paso dos',
    '',
    'Cierre con & < > " \' símbolos.'
].join('\n'));

test('docx: paquete completo y XML bien escapado', () => {
    const e = desarmarZip(docx.generar(BLOQUES));
    for (const parte of ['[Content_Types].xml', '_rels/.rels',
        'word/_rels/document.xml.rels', 'word/document.xml',
        'word/styles.xml', 'word/numbering.xml']) {
        assert.ok(e.has(parte), 'falta ' + parte);
    }
    const doc = e.get('word/document.xml').toString('utf8');
    assert.ok(doc.includes('Informe de prueba'));
    assert.ok(doc.includes('&amp; &lt; &gt; &quot; &apos; símbolos'));
    assert.ok(!/&(?!amp;|lt;|gt;|quot;|apos;)/.test(doc), 'ampersand sin escapar');
});

test('docx: estilos, negrita, viñetas y numeración de verdad', () => {
    const e = desarmarZip(docx.generar(BLOQUES));
    const doc = e.get('word/document.xml').toString('utf8');
    assert.ok(doc.includes('<w:pStyle w:val="Titulo"/>'));
    assert.ok(doc.includes('<w:pStyle w:val="Titulo1"/>'));
    assert.ok(doc.includes('<w:b/>'));
    assert.ok(doc.includes('<w:i/>'));
    assert.ok(doc.includes('<w:numId w:val="1"/>'), 'viñetas');
    assert.ok(doc.includes('<w:numId w:val="101"/>'), 'lista numerada 1');
});

test('docx: dos listas numeradas separadas NO comparten contador', () => {
    const b = ofi.parsearEstructura('1. a\n2. b\n\npárrafo\n\n1. c\n2. d');
    const e = desarmarZip(docx.generar(b));
    const doc = e.get('word/document.xml').toString('utf8');
    assert.ok(doc.includes('<w:numId w:val="101"/>'));
    assert.ok(doc.includes('<w:numId w:val="102"/>'));
    const num = e.get('word/numbering.xml').toString('utf8');
    assert.equal((num.match(/startOverride/g) || []).length, 2);
});

/* ------------------------------------------------------------------ */
/* PDF                                                                 */
/* ------------------------------------------------------------------ */

test('pdf: cabecera, EOF y todos los offsets del xref EXACTOS', () => {
    const b = pdf.generar(BLOQUES);
    const t = b.toString('latin1');
    assert.ok(t.startsWith('%PDF-1.4'));
    assert.ok(t.trimEnd().endsWith('%%EOF'));
    const inicioXref = Number(/startxref\n(\d+)\n%%EOF/.exec(t)[1]);
    assert.equal(t.slice(inicioXref, inicioXref + 4), 'xref');
    const filas = t.slice(inicioXref).split('\n').slice(2);
    let id = 0;
    for (const fila of filas) {
        const m = /^(\d{10}) \d{5} ([nf]) $/.exec(fila);
        if (!m) break;
        if (m[2] === 'n') {
            assert.equal(t.slice(Number(m[1])).startsWith(id + ' 0 obj'), true,
                'offset del objeto ' + id + ' no cuadra');
        }
        id++;
    }
    assert.ok(id >= 6, 'xref demasiado corto');
});

test('pdf: acentos en WinAnsi y paréntesis escapados', () => {
    const b = pdf.generar(ofi.parsearEstructura('Perú añejo (según él) :-)'));
    assert.ok(b.includes(Buffer.from('Per\xFA a\xF1ejo', 'latin1')));
    assert.ok(b.includes(Buffer.from('\\(seg\xFAn \xE9l\\)', 'latin1')));
});

test('pdf: viñeta, rayas y comillas tipográficas en bytes WinAnsi reales', () => {
    // U+2022 NO es latin1: debe salir como 0x95 (WinAnsi), jamás como «"».
    assert.equal(pdf.aWinAnsi('\u2022 a \u2014 \u201Cb\u201D \u2026'), '\x95 a \x97 \x93b\x94 \x85');
    assert.equal(pdf.aWinAnsi('\u4E2D'), '?');   // fuera de WinAnsi → «?», no basura
    const b = pdf.generar(ofi.parsearEstructura('- viñeta'));
    assert.ok(b.includes(Buffer.from('(\x95 vi\xF1eta)', 'latin1')));
    assert.ok(!b.includes(Buffer.from('(" vi', 'latin1')));
});

test('pdf: texto largo pagina en 2+ páginas', () => {
    const parrafos = Array.from({ length: 80 }, (_, i) =>
        'Párrafo ' + (i + 1) + ': una línea con suficiente texto para ocupar espacio vertical de verdad.'
    ).join('\n\n');
    const t = pdf.generar(ofi.parsearEstructura(parrafos)).toString('latin1');
    assert.ok((t.match(/\/Type \/Page[^s]/g) || []).length >= 2);
});

test('pdf: quebrar jamás produce líneas más anchas que el límite', () => {
    const lineas = pdf.quebrar('palabra '.repeat(60).trim(), 11, 450);
    assert.ok(lineas.length > 1);
    for (const l of lineas) assert.ok(pdf.medir(l, 11) <= 450);
});

/* ------------------------------------------------------------------ */
/* Órdenes                                                             */
/* ------------------------------------------------------------------ */

test('órdenes: crear con tema (acentos intactos) y formato', () => {
    const o = ofi.interpretar('Hazme un word sobre los volcanes del Perú');
    assert.equal(o.tipo, 'crear');
    assert.equal(o.formato, 'docx');
    assert.equal(o.tema, 'los volcanes del Perú');
    const p = ofi.interpretar('créame un pdf acerca de la fotosíntesis');
    assert.equal(p.formato, 'pdf');
    assert.equal(p.tema, 'la fotosíntesis');
});

test('órdenes: crear con nombre («llamado»)', () => {
    const o = ofi.interpretar('redacta un documento word llamado Informe Anual sobre ventas de enero');
    assert.equal(o.tipo, 'crear');
    assert.equal(o.nombre, 'Informe Anual');
    assert.equal(o.tema, 'ventas de enero');
});

test('órdenes: guardar última respuesta', () => {
    const o = ofi.interpretar('guarda tu última respuesta en un pdf');
    assert.equal(o.tipo, 'guardar');
    assert.equal(o.formato, 'pdf');
    const n = ofi.interpretar('guarda esto como word llamado mi receta');
    assert.equal(n.tipo, 'guardar');
    assert.equal(n.nombre, 'mi receta');
});

test('órdenes: convertir txt/md', () => {
    const o = ofi.interpretar('convierte D:\\notas\\apuntes.txt a pdf');
    assert.equal(o.tipo, 'convertir');
    assert.equal(o.archivo, 'D:\\notas\\apuntes.txt');
    assert.equal(o.formato, 'pdf');
    assert.equal(ofi.interpretar('pasa leeme.md a word').tipo, 'convertir');
});

test('órdenes: ayuda', () => {
    assert.equal(ofi.interpretar('¿qué sabes escribir?').tipo, 'ayuda');
});

test('anticolisión: lo de la Editora, Limpiadora y charla normal → null', () => {
    for (const t of [
        'convierte video.mp4 a gif',          // Editora
        'convierte charla.wav a mp3',         // Editora
        'corta clase.mp4 de 0:10 a 1:30',     // Editora
        'crea una carpeta para mis fotos',    // Ordenador
        'limpia mi disco',                    // Limpiadora
        'sube el volumen',                    // música
        'hazme un favor',                     // charla
        'escribe un poema',                   // charla (sin formato)
        'word'                                // suelto
    ]) {
        assert.equal(ofi.interpretar(t), null, 'no debió capturar: ' + t);
    }
});

/* ------------------------------------------------------------------ */
/* Estructura y nombres                                                */
/* ------------------------------------------------------------------ */

test('estructura: títulos, secciones, listas y párrafos multi-línea', () => {
    const b = ofi.parsearEstructura('# T\nlínea uno\nlínea dos\n\n## S\n- v1\n1. n1\n### sub');
    assert.deepEqual(b.map((x) => x.tipo), ['titulo', 'parrafo', 'seccion', 'vineta', 'numero', 'sub']);
    assert.equal(b[1].texto, 'línea uno línea dos');
});

test('estructura: el segundo «#» es sección, no segundo título', () => {
    const b = ofi.parsearEstructura('# Uno\n# Dos');
    assert.deepEqual(b.map((x) => x.tipo), ['titulo', 'seccion']);
});

test('runs: negrita y cursiva bien partidas, texto limpio', () => {
    const r = ofi.parsearRuns('a **b** c *d*');
    assert.deepEqual(r, [{ t: 'a ' }, { t: 'b', b: true }, { t: ' c ' }, { t: 'd', i: true }]);
    assert.equal(ofi.parsearEstructura('x **y** z')[0].texto, 'x y z');
});

test('nombreSeguro: sanea lo prohibido en Windows y acota el largo', () => {
    assert.equal(ofi.nombreSeguro('informe: <final>'), 'informe final');
    assert.ok(!/[<>:"/\\|?*]/.test(ofi.nombreSeguro('a<b>c:d"e/f\\g|h?i*j')));
    assert.equal(ofi.nombreSeguro('   '), 'documento');
    assert.ok(ofi.nombreSeguro('x'.repeat(200)).length <= 60);
});

test('rutaLibre: jamás pisa (sufijos -2, -3)', () => {
    const ocupadas = new Set([path.join('C:', 'd', 'a.pdf'), path.join('C:', 'd', 'a-2.pdf')]);
    const r = ofi.rutaLibre(path.join('C:', 'd'), 'a', '.pdf', (x) => ocupadas.has(x));
    assert.equal(r, path.join('C:', 'd', 'a-3.pdf'));
});

/* ------------------------------------------------------------------ */
/* Flujo completo con io falso                                         */
/* ------------------------------------------------------------------ */

function ioFalso(extra = {}) {
    const escritos = new Map();
    const avisos = [];
    return {
        escritos, avisos,
        io: {
            consultar: async () => ({ ok: true, texto: '# Los volcanes\n\nTexto del documento.\n\n- Misti' }),
            ultimaRespuesta: () => 'Hola, soy la última respuesta.',
            carpetaSalida: () => path.join('C:', 'Docs', 'Marionett'),
            existe: (r) => escritos.has(r),
            escribir: (r, b) => escritos.set(r, b),
            leer: () => null,
            avisar: (t) => avisos.push(t),
            ...extra
        }
    };
}

test('flujo crear: responde al toque, fabrica en fondo y avisa con la ruta', async () => {
    const f = ioFalso();
    const r = ofi.procesarMensaje('/tmp', {}, 'hazme un pdf sobre los volcanes', f.io);
    assert.ok(r.includes('Me pongo'));
    await ofi.esperarTarea();
    assert.equal(f.avisos.length, 1);
    assert.ok(f.avisos[0].includes('.pdf'));
    assert.equal(f.escritos.size, 1);
    const buf = [...f.escritos.values()][0];
    assert.ok(buf.toString('latin1').startsWith('%PDF-'));
});

test('flujo crear: cerebro caído → aviso honesto, nada escrito', async () => {
    const f = ioFalso({ consultar: async () => ({ ok: false, texto: 'sin conexión' }) });
    ofi.procesarMensaje('/tmp', {}, 'hazme un word sobre historia', f.io);
    await ofi.esperarTarea();
    assert.equal(f.escritos.size, 0);
    assert.ok(f.avisos[0].includes('no me dio el texto'));
});

test('flujo guardar: síncrono, docx real con la última respuesta', () => {
    const f = ioFalso();
    const r = ofi.procesarMensaje('/tmp', {}, 'guarda tu última respuesta en un word', f.io);
    assert.ok(r.includes('.docx'));
    const buf = [...f.escritos.values()][0];
    const partes = desarmarZip(buf);
    assert.ok(partes.get('word/document.xml').toString('utf8').includes('última respuesta'));
});

test('flujo guardar: sin respuesta previa → honestidad', () => {
    const f = ioFalso({ ultimaRespuesta: () => null });
    const r = ofi.procesarMensaje('/tmp', {}, 'guarda esto en un pdf', f.io);
    assert.ok(r.includes('no he dicho nada'));
    assert.equal(f.escritos.size, 0);
});

test('flujo convertir: archivo inexistente → pide la ruta completa', () => {
    const f = ioFalso();
    const r = ofi.procesarMensaje('/tmp', {}, 'convierte notas.txt a pdf', f.io);
    assert.ok(r.includes('No encuentro'));
});

test('flujo convertir: txt real → documento fabricado', () => {
    const f = ioFalso({ leer: () => 'Apuntes.\n\n- uno\n- dos' });
    const r = ofi.procesarMensaje('/tmp', {}, 'convierte notas.txt a word', f.io);
    assert.ok(r.includes('Convertido a Word'));
    assert.equal(f.escritos.size, 1);
});

test('sin cerebro configurado: crear avisa, guardar sigue funcionando', () => {
    const f = ioFalso({ consultar: null });
    const r = ofi.procesarMensaje('/tmp', {}, 'hazme un word sobre historia', f.io);
    assert.ok(r.includes('cerebro'));
    const g = ofi.procesarMensaje('/tmp', {}, 'guarda tu última respuesta en un word', f.io);
    assert.ok(g.includes('.docx'));
});

/* ------------------------------------------------------------------ */
/* Guardianes del main.js                                              */
/* ------------------------------------------------------------------ */

test('main.js: la Oficinista está enchufada tras la Editora', async () => {
    const fs = await import('node:fs');
    const src = fs.readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    assert.ok(src.includes("require('./oficina/oficinista')"));
    assert.ok(src.indexOf('editora.procesarMensaje') < src.indexOf('oficinista.procesarMensaje'),
        'la Editora debe interpretar ANTES (sus «convierte X a gif» tienen prioridad)');
    assert.ok(src.includes("app.getPath('documents')"));
});
