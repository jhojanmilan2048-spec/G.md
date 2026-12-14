/**
 * E13b — Pruebas de las DIAPOSITIVAS (.pptx): paquete, guion, órdenes.
 * Igual que con el docx: el ZIP se desarma con un lector propio del test
 * y cada XML se revisa de verdad.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';

const pptx = (await import('../main/oficina/pptx.js')).default ?? await import('../main/oficina/pptx.js');
const ofi = (await import('../main/oficina/oficinista.js')).default ?? await import('../main/oficina/oficinista.js');

/* --- lector ZIP del test (STORE), igual al de oficinista.test.mjs --- */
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
        assert.equal(buf.readUInt32LE(off), 0x04034B50, 'firma local rota');
        const iniDatos = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28);
        entradas.set(nombre, buf.subarray(iniDatos, iniDatos + tam));
        p += 46 + lnNombre + lnExtra + lnCom;
    }
    return entradas;
}

const GUION = [
    '# Los volcanes del Perú',
    '',
    '## Qué es un volcán',
    '- Abertura de la corteza terrestre',
    '- Expulsa magma, ceniza & gases',
    '',
    '## Los más conocidos',
    '1. Misti',
    '2. Ubinas',
    '3. Sabancaya'
].join('\n');

/* ------------------------------------------------------------------ */
/* Guion → diapositivas                                                */
/* ------------------------------------------------------------------ */

test('aDiapositivas: portada + una por sección + cierre garantizado', () => {
    const d = pptx.aDiapositivas(ofi.parsearEstructura(GUION));
    assert.equal(d.length, 4);
    assert.equal(d[0].portada, true);
    assert.equal(d[0].titulo, 'Los volcanes del Perú');
    assert.equal(d[1].titulo, 'Qué es un volcán');
    assert.equal(d[1].puntos.length, 2);
    assert.equal(d[2].puntos[0].texto, '1. Misti');
    assert.equal(d[2].puntos[2].texto, '3. Sabancaya');
    assert.equal(d[3].cierre, true);
    assert.equal(d[3].titulo, 'Los volcanes del Perú');
});

test('aDiapositivas: las diapositivas vacías NO viajan (queja de campo)', () => {
    // «## Final» quedó sin cuerpo: fuera. El cierre ocupa su lugar.
    const d = pptx.aDiapositivas(ofi.parsearEstructura('# T\n## Uno\n- p\n## Final'));
    assert.deepEqual(d.map((x) => x.titulo), ['T', 'Uno', 'T']);
    assert.equal(d[2].cierre, true);
    // Sin foto descargada, [imagen] solo tampoco salva una vacía:
    const d2 = pptx.aDiapositivas(ofi.parsearEstructura('# T\n## Uno\n- p\n## Hueca\n[imagen: algo]'));
    assert.equal(d2.filter((x) => x.titulo === 'Hueca').length, 0);
});

test('aDiapositivas: hasta 3 datos estrella por ficha, el 4.º baja a punto', () => {
    const d = pptx.aDiapositivas(ofi.parsearEstructura('## Torre\n- p\n! 1889 — inauguración\n! 324 m — altura\n! 7300 t — hierro\n! extra — sobra'));
    assert.deepEqual(d[0].datos, ['1889 — inauguración', '324 m — altura', '7300 t — hierro']);
    assert.equal(d[0].puntos.length, 2);   // «p» + el dato que sobró
});

test('aDiapositivas: más de 6 puntos → «(cont.)» con numeración seguida', () => {
    const muchos = '## Pasos\n' + Array.from({ length: 9 }, (_, i) => (i + 1) + '. paso').join('\n');
    const d = pptx.aDiapositivas(ofi.parsearEstructura(muchos));
    assert.equal(d.length, 2);
    assert.equal(d[0].puntos.length, pptx.TOPE_PUNTOS);
    assert.equal(d[1].titulo, 'Pasos (cont.)');
    assert.equal(d[1].puntos[0].texto, '7. paso');   // NO reinicia en 1
});

test('aDiapositivas: contenido sin secciones cae en «Contenido»', () => {
    const d = pptx.aDiapositivas(ofi.parsearEstructura('- suelto uno\n- suelto dos'));
    assert.equal(d.length, 1);
    assert.equal(d[0].titulo, 'Contenido');
    assert.equal(d[0].portada, undefined || d[0].portada);
    assert.equal(d[0].puntos.length, 2);
});

/* ------------------------------------------------------------------ */
/* Paquete .pptx                                                       */
/* ------------------------------------------------------------------ */

test('pptx: paquete completo (presentation, master, layout, theme, slides)', () => {
    const e = desarmarZip(pptx.generar(ofi.parsearEstructura(GUION)));
    for (const parte of ['[Content_Types].xml', '_rels/.rels',
        'ppt/presentation.xml', 'ppt/_rels/presentation.xml.rels',
        'ppt/slideMasters/slideMaster1.xml', 'ppt/slideMasters/_rels/slideMaster1.xml.rels',
        'ppt/slideLayouts/slideLayout1.xml', 'ppt/slideLayouts/_rels/slideLayout1.xml.rels',
        'ppt/theme/theme1.xml',
        'ppt/slides/slide1.xml', 'ppt/slides/slide2.xml', 'ppt/slides/slide3.xml',
        'ppt/slides/slide4.xml', 'ppt/slides/_rels/slide1.xml.rels']) {
        assert.ok(e.has(parte), 'falta ' + parte);
    }
    assert.ok(!e.has('ppt/slides/slide5.xml'), 'sobran diapositivas');
    const tipos = e.get('[Content_Types].xml').toString('utf8');
    assert.equal((tipos.match(/presentationml\.slide\+xml/g) || []).length, 4);
    const pres = e.get('ppt/presentation.xml').toString('utf8');
    assert.equal((pres.match(/<p:sldId /g) || []).length, 4);
});

test('pptx: cierre con gracias; cifras estrella doradas con etiqueta', () => {
    const e = desarmarZip(pptx.generar(ofi.parsearEstructura('# Mi Tema\n## Uno\n- p\n! 5822 — metros de altura')));
    const cierre = e.get('ppt/slides/slide3.xml').toString('utf8');
    assert.ok(cierre.includes('<a:t>Gracias</a:t>'));
    assert.ok(cierre.includes('<a:t>Mi Tema</a:t>'), 'el cierre recuerda el título');
    assert.ok(!cierre.includes('PieNumero'), 'el cierre va limpio como la portada');
    const s2 = e.get('ppt/slides/slide2.xml').toString('utf8');
    assert.ok(s2.includes('name="Dato0"'));
    assert.ok(s2.includes('<a:t>5822</a:t>'), 'la cifra va sola y grande');
    assert.ok(s2.includes('METROS DE ALTURA'), 'la etiqueta va en versalitas apagadas');
    assert.ok(s2.includes('val="' + 'E7CE92' + '"'), 'cifra en oro claro');
});

test('pptx: tema oscuro editorial — fondo noche, serif, kicker, viñetas doradas', () => {
    const e = desarmarZip(pptx.generar(ofi.parsearEstructura(GUION)));
    const s1 = e.get('ppt/slides/slide1.xml').toString('utf8');
    assert.ok(s1.includes('<a:t>Los volcanes del Perú</a:t>'));
    assert.ok(s1.includes('PRESENTACIÓN DE MARIONETT'), 'kicker en mayúsculas');
    assert.ok(s1.includes('spc="300"'), 'kicker interletrado');
    assert.ok(s1.includes('<p:bg><p:bgPr><a:solidFill><a:srgbClr val="0E1A23"/>'), 'fondo azul noche');
    assert.ok(s1.includes('<a:latin typeface="Georgia"/>'), 'titular serif');
    const s2 = e.get('ppt/slides/slide2.xml').toString('utf8');
    assert.ok(s2.includes('<a:t>Qué es un volcán</a:t>'));
    assert.ok(s2.includes('<a:buChar char="\u2022"/>'), 'viñetas de verdad');
    assert.ok(s2.includes('<a:buClr><a:srgbClr val="C9A961"/></a:buClr>'), 'viñeta dorada');
    assert.ok(s2.includes('name="Filete"'), 'filete dorado bajo el título');
});

test('pptx: el «&» y los «<>» viajan escapados, jamás crudos', () => {
    const e = desarmarZip(pptx.generar(ofi.parsearEstructura(GUION)));
    const s2 = e.get('ppt/slides/slide2.xml').toString('utf8');
    assert.ok(s2.includes('magma, ceniza &amp; gases'));
    assert.ok(!/&(?!amp;|lt;|gt;|quot;|apos;)/.test(s2), 'ampersand sin escapar');
});

test('pptx: reproducible (mismos bloques → mismos bytes)', () => {
    const b = ofi.parsearEstructura(GUION);
    assert.ok(pptx.generar(b).equals(pptx.generar(b)));
});

/* ------------------------------------------------------------------ */
/* Fotos y gráficos                                                    */
/* ------------------------------------------------------------------ */

// PNG de 2x1 y JPEG de 200x100: solo cabeceras, suficientes para medir.
const PNG_MINI = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A,
    0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 2, 0, 0, 0, 1, 8, 2, 0, 0, 0]);
const JPEG_MINI = Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x04, 0x00, 0x00,
    0xFF, 0xC0, 0x00, 0x11, 0x08, 0x00, 0x64, 0x00, 0xC8, 0x03, 0xFF, 0xD9]);

test('estructura: [imagen:] y [grafico:] se entienden', () => {
    const b = ofi.parsearEstructura('## S\n[imagen: Misti volcano Arequipa]\n- punto\n[gráfico: Alturas (msnm) | Misti=5822, Ubinas=5672, Sabancaya=5976]');
    assert.equal(b[1].tipo, 'imagen');
    assert.equal(b[1].texto, 'Misti volcano Arequipa');
    assert.equal(b[3].tipo, 'grafico');
    assert.equal(b[3].texto, 'Alturas (msnm)');
    assert.deepEqual(b[3].datos[0], { etiqueta: 'Misti', valor: 5822 });
    assert.equal(b[3].datos.length, 3);
});

test('estructura: [grafico:] sin pares válidos NO produce bloque', () => {
    const b = ofi.parsearEstructura('[grafico: puro texto sin pares]');
    assert.equal(b.length, 0);
});

test('medirImagen: png y jpeg desde los bytes, basura → null', () => {
    assert.deepEqual(pptx.medirImagen(PNG_MINI), { ancho: 2, alto: 1 });
    assert.deepEqual(pptx.medirImagen(JPEG_MINI), { alto: 100, ancho: 200 });
    assert.equal(pptx.medirImagen(Buffer.from('no soy imagen de verdad....')), null);
});

test('aDiapositivas: la imagen tras el «#» es la foto de PORTADA', () => {
    const d = pptx.aDiapositivas(ofi.parsearEstructura('# T\n[imagen: vista icónica]\n## Uno\n- p\n## Dos\n[imagen: propia]\n- q'));
    assert.equal(d[0].imagen.texto, 'vista icónica');   // cover de la portada
    assert.ok(!d[1].imagen);
    assert.equal(d[2].imagen.texto, 'propia');
});

test('pptx con foto: ficha con foto a sangre y recorte cover sin deformar', () => {
    const bloques = ofi.parsearEstructura('## Con foto\n[imagen: x]\n- punto');
    bloques.find((b) => b.tipo === 'imagen').datos = JPEG_MINI;
    bloques.find((b) => b.tipo === 'imagen').formato = 'jpeg';
    const e = desarmarZip(pptx.generar(bloques));
    assert.ok(e.has('ppt/media/image1.jpeg'));
    assert.ok(e.get('ppt/media/image1.jpeg').equals(JPEG_MINI), 'la foto viaja intacta');
    const rels = e.get('ppt/slides/_rels/slide1.xml.rels').toString('utf8');
    assert.ok(rels.includes('Target="../media/image1.jpeg"'));
    const s = e.get('ppt/slides/slide1.xml').toString('utf8');
    assert.ok(s.includes('<a:blip r:embed="rId2"/>'));
    // El panel llena el alto completo y el sobrante se RECORTA, no se estira:
    assert.ok(s.includes('cy="6858000"'), 'foto a sangre de arriba a abajo');
    assert.ok(s.includes('<a:srcRect l="'), 'la 2:1 se recorta a los lados (cover)');
    assert.ok(s.includes('name="FileteFoto"'), 'filete dorado pegado a la foto');
});

test('pptx sin datos de foto: ni media ni blip (la clave sola no basta)', () => {
    const e = desarmarZip(pptx.generar(ofi.parsearEstructura('## S\n[imagen: sin descargar]\n- p')));
    assert.ok(!e.has('ppt/media/image1.jpeg'));
    assert.ok(!e.get('ppt/slides/slide1.xml').toString('utf8').includes('a:blip'));
});

test('pptx con gráfico: una barra por dato, valores y título presentes', () => {
    const e = desarmarZip(pptx.generar(ofi.parsearEstructura('## Alturas\n[grafico: Metros | Misti=5822, Ubinas=5672, Sabancaya=5976]')));
    const s = e.get('ppt/slides/slide1.xml').toString('utf8');
    assert.equal((s.match(/name="Barra\d+"/g) || []).length, 3);
    for (const t of ['METROS', 'MISTI', '5822', 'SABANCAYA', '5976']) {
        assert.ok(s.includes(t), 'falta ' + t);   // etiquetas en versalitas (E13b6)
    }
    // La barra más alta manda: Sabancaya (5976) debe ser la más ancha.
    const anchos = [...s.matchAll(/name="Barra(\d+)"[^>]*\/><p:cNvSpPr\/><p:nvPr\/><\/p:nvSpPr><p:spPr><a:xfrm><a:off [^/]+\/><a:ext cx="(\d+)"/g)]
        .map((m) => [Number(m[1]), Number(m[2])]);
    assert.equal(anchos.length, 3);
    const mayor = anchos.reduce((a, b) => (b[1] > a[1] ? b : a));
    assert.equal(mayor[0], 2, 'Sabancaya (índice 2) debía tener la barra más ancha');
});

test('docx y pdf no se atoran con [imagen]/[grafico]: foto fuera, datos como lista', async () => {
    const docx = (await import('../main/oficina/docx.js')).default ?? await import('../main/oficina/docx.js');
    const pdf = (await import('../main/oficina/pdf.js')).default ?? await import('../main/oficina/pdf.js');
    const bloques = ofi.parsearEstructura('# T\n[imagen: foto]\n[grafico: Alturas | Misti=5822]\np final');
    const doc = desarmarZip(docx.generar(bloques)).get('word/document.xml').toString('utf8');
    assert.ok(!doc.includes('foto'));
    assert.ok(doc.includes('Misti: ') && doc.includes('5822'));
    const t = pdf.generar(bloques).toString('latin1');
    assert.ok(t.includes('Misti: 5822'));
});

test('pie de página: número en las diapositivas, portada limpia', () => {
    const e = desarmarZip(pptx.generar(ofi.parsearEstructura(GUION)));
    assert.ok(!e.get('ppt/slides/slide1.xml').toString('utf8').includes('PieNumero'));
    assert.ok(e.get('ppt/slides/slide2.xml').toString('utf8').includes('<a:t>2 / 4</a:t>'));
});

test('fichas numeradas: kicker «01 / 02», nombre limpio y portada con velo', () => {
    const bloques = ofi.parsearEstructura('# Serie\n[imagen: cover]\n## 1. Machu Picchu (Perú)\n[imagen: a]\n- p\n## 2. Petra (Jordania)\n[imagen: b]\n- q');
    for (const b of bloques) if (b.tipo === 'imagen') { b.datos = PNG_MINI; b.formato = 'png'; }
    const e = desarmarZip(pptx.generar(bloques));
    const s1 = e.get('ppt/slides/slide1.xml').toString('utf8');
    assert.ok(s1.includes('name="Velo"'), 'portada con foto lleva velo');
    assert.ok(s1.includes('<a:gradFill>'), 'el velo es DEGRADADO (E13b6)');
    assert.ok(s1.includes('<a:alpha val="16000"/>') && s1.includes('<a:alpha val="90000"/>'),
        'respira arriba, noche abajo');
    const s2 = e.get('ppt/slides/slide2.xml').toString('utf8');
    assert.ok(s2.includes('<a:t>01  /  02</a:t>'), 'kicker con numeración de serie');
    assert.ok(s2.includes('<a:t>Machu Picchu (Perú)</a:t>'), 'nombre sin el «1.»');
    const s3 = e.get('ppt/slides/slide3.xml').toString('utf8');
    assert.ok(s3.includes('<a:t>02  /  02</a:t>'));
});

/* ------------------------------------------------------------------ */
/* La VIGÍA de fotos (E10a): el cerebro MIRA la imagen antes de usarla */
/* ------------------------------------------------------------------ */

const DOS_CANDIDATOS = async (clave) => [
    { titulo: 'A.jpg', resumen: '', url: 'u://A-' + clave, miniatura: 'mini://A-' + clave },
    { titulo: 'B.jpg', resumen: '', url: 'u://B-' + clave, miniatura: 'mini://B-' + clave }
];

test('vigía: tumba la elegida de la electora y la siguiente candidata la salva', async () => {
    const miradas = [];
    const f = ioPresentacion({
        guion: '# Volcanes\n## Misti\n[imagen: Misti volcano]\n- p',
        buscarFotos: DOS_CANDIDATOS,
        responderElectora: () => '{"elecciones":[1]}',
        mirarFoto: async (sistema, prompt, img) => {
            assert.equal(sistema, ofi.SISTEMA_VIGIA);
            assert.ok(prompt.includes('Misti'));
            miradas.push(img);
            return { ok: true, texto: miradas.length === 1 ?
                '{"vale": false, "motivo": "es un mapa"}' : '{"vale": true, "motivo": "es el volcán"}' };
        }
    });
    ofi.procesarMensaje('/tmp', {}, 'hazme una presentación sobre volcanes', f.io);
    await ofi.esperarTarea();
    assert.equal(miradas.length, 2, 'miró A (tumbada) y B (aprobada)');
    assert.ok(f.bajadas.includes('mini://A-Misti volcano') && f.bajadas.includes('mini://B-Misti volcano'));
    assert.ok(f.bajadas.includes('u://B-Misti volcano'), 'bajó la GRANDE de la aprobada');
    assert.ok(!f.bajadas.includes('u://A-Misti volcano'), 'la grande de la tumbada jamás se baja');
});

test('vigía: si tumba TODAS las candidatas, la diapositiva va sin foto', async () => {
    const f = ioPresentacion({
        guion: '# Volcanes\n## Misti\n[imagen: Misti volcano]\n- p',
        buscarFotos: DOS_CANDIDATOS,
        responderElectora: () => '{"elecciones":[1]}',
        mirarFoto: async () => ({ ok: true, texto: '{"vale": false, "motivo": "no"}' })
    });
    ofi.procesarMensaje('/tmp', {}, 'hazme una presentación sobre volcanes', f.io);
    await ofi.esperarTarea();
    assert.ok(!f.bajadas.some((u) => u.startsWith('u://')), 'ninguna grande bajada');
    assert.equal(f.escritos.size, 1, 'la presentación sale igual, sin esa foto');
});

test('vigía: rescata una candidata que la electora vetó a ciegas', async () => {
    const f = ioPresentacion({
        guion: '# Volcanes\n## Misti\n[imagen: Misti volcano]\n- p',
        buscarFotos: DOS_CANDIDATOS,
        responderElectora: () => '{"elecciones":[null]}',
        mirarFoto: async () => ({ ok: true, texto: '{"vale": true, "motivo": "sirve"}' })
    });
    ofi.procesarMensaje('/tmp', {}, 'hazme una presentación sobre volcanes', f.io);
    await ofi.esperarTarea();
    assert.ok(f.bajadas.includes('u://A-Misti volcano'), 'el veto ciego no mata la foto si la vigía la VIO buena');
});

test('vigía sin ojos (cerebro sin visión): se acepta la elección como siempre', async () => {
    const f = ioPresentacion({
        guion: '# Volcanes\n## Misti\n[imagen: Misti volcano]\n- p',
        buscarFotos: DOS_CANDIDATOS,
        responderElectora: () => '{"elecciones":[2]}',
        mirarFoto: async () => ({ ok: false, texto: 'sin clave' })
    });
    ofi.procesarMensaje('/tmp', {}, 'hazme una presentación sobre volcanes', f.io);
    await ofi.esperarTarea();
    assert.ok(f.bajadas.includes('u://B-Misti volcano'), 'la elegida de la electora se baja igual');
});

test('leerVeredicto: JSON con ruido alrededor, roto o sin «vale»', () => {
    assert.equal(ofi.leerVeredicto('Claro: {"vale": false, "motivo": "mapa"} listo'), false);
    assert.equal(ofi.leerVeredicto('{"vale": true}'), true);
    assert.equal(ofi.leerVeredicto('no sé'), null);
    assert.equal(ofi.leerVeredicto('{"motivo": "x"}'), null);
});

/* ------------------------------------------------------------------ */
/* Guardia de tema, autofoto y saneo de gráfico (queja de campo #4)    */
/* ------------------------------------------------------------------ */

test('temaEnTitulo: «historia del mundo» NO acepta «La Historia del Fútbol»', () => {
    const futbol = ofi.parsearEstructura('# La Historia del Fútbol\n- p');
    const mundo = ofi.parsearEstructura('# La Historia del Mundo\n- p');
    assert.equal(ofi.temaEnTitulo('la historia del mundo', futbol), false);
    assert.equal(ofi.temaEnTitulo('la historia del mundo', mundo), true);
    // Tolerancia singular/plural y títulos creativos que SÍ contienen el tema:
    const creativo = ofi.parsearEstructura('# Los Volcanes del Perú: gigantes andinos\n- p');
    assert.equal(ofi.temaEnTitulo('volcanes del peru', creativo), true);
});

test('autoImagenes: la ficha numerada sin [imagen] recibe una con su nombre', () => {
    const b = ofi.autoImagenes(ofi.parsearEstructura(
        '## 1. Cricket\n- p\n## 2. Tenis (Deporte)\n[imagen: tennis court]\n- q\n## Conclusión\n- z'));
    const imgs = b.filter((x) => x.tipo === 'imagen').map((x) => x.texto);
    assert.deepEqual(imgs, ['Cricket', 'tennis court']);   // Conclusión no lleva
    assert.equal(b[1].tipo, 'imagen');                      // quedó pegada a su ficha
});

test('grafico: el placeholder «Etiqueta=» y los duplicados van fuera', () => {
    assert.equal(ofi.parsearEstructura('[grafico: X | Etiqueta=1930, Etiqueta=1950]').length, 0);
    const b = ofi.parsearEstructura('[grafico: X | FIFA 1930=13, FIFA 1930=99, Qatar 2022=32]');
    assert.deepEqual(b[0].datos, [{ etiqueta: 'FIFA 1930', valor: 13 }, { etiqueta: 'Qatar 2022', valor: 32 }]);
});

test('portada editorial (E13b6): subtítulo del guion, texto anclado abajo-izquierda', () => {
    const e = desarmarZip(pptx.generar(ofi.parsearEstructura(
        '# Los Volcanes del Perú\n[imagen: Misti volcano]\nUn recorrido por doce colosos andinos que superan los 5000 metros.\n\n## Introducción\n- p')));
    const s1 = e.get('ppt/slides/slide1.xml').toString('utf8');
    assert.ok(s1.includes('<a:t>Un recorrido por doce colosos andinos que superan los 5000 metros.</a:t>'),
        'el subtítulo REAL del guion reemplaza la muletilla');
    assert.ok(!s1.includes('hecha en tu PC'), 'con subtítulo no hay texto genérico');
    assert.ok(!s1.includes('algn="ctr"'), 'nada centrado: composición a la izquierda');
    const sinSub = desarmarZip(pptx.generar(ofi.parsearEstructura('# T\n## A\n- p')))
        .get('ppt/slides/slide1.xml').toString('utf8');
    assert.ok(sinSub.includes('hecha en tu PC'), 'sin subtítulo, el pie de siempre');
});

test('gráfico editorial (E13b6): kicker EN CIFRAS, línea base, líder en oro claro, versalitas', () => {
    const e = desarmarZip(pptx.generar(ofi.parsearEstructura(
        '## Finales ganadas\n[grafico: Copas por país | Brasil=5, Alemania=4, Italia=4]')));
    const s = e.get('ppt/slides/slide1.xml').toString('utf8');
    assert.ok(s.includes('<a:t>EN CIFRAS</a:t>'), 'kicker de cifras');
    assert.ok(s.includes('name="BaseGrafico"'), 'las barras nacen de una línea base');
    assert.ok(s.includes('<a:t>BRASIL</a:t>'), 'etiquetas en versalitas');
    assert.ok(s.includes('<a:t>COPAS POR PAÍS</a:t>'), 'título del gráfico como rótulo apagado');
    // La barra líder (Brasil=5, la máxima) va en ORO2; las demás en ORO.
    const barras = [...s.matchAll(/name="Barra(\d+)"[\s\S]*?<a:srgbClr val="([0-9A-F]{6})"/g)]
        .map((m) => m[2]);
    assert.deepEqual(barras, ['E7CE92', 'C9A961', 'C9A961']);
});

test('portada sin cover toma prestada la foto de una ficha, sin duplicar bytes', () => {
    const bloques = ofi.parsearEstructura('# Serie\n## 1. Uno\n[imagen: a]\n- p');
    bloques.find((b) => b.tipo === 'imagen').datos = PNG_MINI;
    bloques.find((b) => b.tipo === 'imagen').formato = 'png';
    const e = desarmarZip(pptx.generar(bloques));
    assert.ok(e.get('ppt/slides/slide1.xml').toString('utf8').includes('a:blip'), 'portada con cover prestado');
    assert.ok(e.get('ppt/slides/slide2.xml').toString('utf8').includes('a:blip'));
    assert.ok(e.has('ppt/media/image1.png'));
    assert.ok(!e.has('ppt/media/image2.png'), 'una sola copia de la foto en el paquete');
    const r1 = e.get('ppt/slides/_rels/slide1.xml.rels').toString('utf8');
    const r2 = e.get('ppt/slides/_rels/slide2.xml.rels').toString('utf8');
    assert.ok(r1.includes('image1.png') && r2.includes('image1.png'));
});

test('ficha numerada SIN foto conserva el diseño: kicker + nombre serif', () => {
    const e = desarmarZip(pptx.generar(ofi.parsearEstructura('## 1. Cricket\n- p\n## 2. Tenis\n- q')));
    const s1 = e.get('ppt/slides/slide1.xml').toString('utf8');
    assert.ok(s1.includes('<a:t>01  /  02</a:t>'), 'kicker aunque no haya foto');
    assert.ok(s1.includes('name="Nombre"') && s1.includes('<a:t>Cricket</a:t>'));
    assert.ok(!s1.includes('a:blip'), 'sin foto no hay blip');
    assert.ok(!s1.includes('FileteFoto'), 'sin foto no hay filete de panel');
});

test('flujo: cerebro desviado → reintento reforzado y guion corregido', async () => {
    let vez = 0;
    const f = ioPresentacion({});
    f.io.consultar = async (sistema, prompt) => {
        f.sistemas.push(sistema);
        if (sistema !== ofi.SISTEMA_GUIONISTA) return { ok: true, texto: '{"elecciones":[1]}' };
        vez++;
        if (vez === 1) return { ok: true, texto: '# La Historia del Fútbol\n## 1. FA\n- p' };
        assert.ok(prompt.includes('se desvió del tema'), 'el reintento debe regañar');
        return { ok: true, texto: '# La Historia del Mundo\n## 1. Roma\n- p' };
    };
    ofi.procesarMensaje('/tmp', {}, 'hazme una presentación sobre la historia del mundo', f.io);
    await ofi.esperarTarea();
    assert.equal(vez, 2, 'exactamente un reintento');
    assert.ok(!f.avisos[0].includes('OJO'), 'corregido → sin advertencia');
    const s1 = desarmarZip([...f.escritos.values()][0]).get('ppt/slides/slide1.xml').toString('utf8');
    assert.ok(s1.includes('La Historia del Mundo'));
});

test('flujo: desvío persistente → se entrega igual pero con OJO honesto', async () => {
    const f = ioPresentacion({ guion: '# La Historia del Fútbol\n## 1. FA\n- p' });
    ofi.procesarMensaje('/tmp', {}, 'hazme una presentación sobre la historia del mundo', f.io);
    await ofi.esperarTarea();
    assert.equal(f.escritos.size, 1, 'se entrega igual');
    assert.ok(f.avisos[0].includes('OJO'), f.avisos[0]);
});

/* ------------------------------------------------------------------ */
/* Verificación de fotos (anti foto equivocada, queja de campo)        */
/* ------------------------------------------------------------------ */

test('filtrarCandidatos: carteles, mapas y pinturas van fuera', () => {
    const limpios = ofi.filtrarCandidatos([
        { titulo: 'Niagara Falls from Skylon Tower.jpg', resumen: 'Aerial view', url: 'u1' },
        { titulo: 'THE FALLS Chippawa tourist services sign.jpg', resumen: '', url: 'u2' },
        { titulo: 'Map of Niagara region.png', resumen: '', url: 'u3' },
        { titulo: 'Colosseum ruins painting by Thomas Cole.jpg', resumen: 'oil painting', url: 'u4' },
        { titulo: 'Colosseum in Rome April 2007.jpg', resumen: 'photograph', url: 'u5' },
        { titulo: 'sin url', resumen: '' }
    ]);
    assert.deepEqual(limpios.map((c) => c.url), ['u1', 'u5']);
});

test('elegirPorPuntaje: gana quien comparte palabras con el tema, o nadie', () => {
    const candidatos = [
        { titulo: 'Random bridge somewhere.jpg', resumen: '', url: 'a' },
        { titulo: 'Golden Gate Bridge at sunset.jpg', resumen: 'San Francisco', url: 'b' }
    ];
    assert.equal(ofi.elegirPorPuntaje('Golden Gate Bridge', candidatos).url, 'b');
    assert.equal(ofi.elegirPorPuntaje('Machu Picchu', candidatos), null, 'sin coincidencia → sin foto');
});

/* ------------------------------------------------------------------ */
/* Órdenes                                                             */
/* ------------------------------------------------------------------ */

test('órdenes: presentación/diapositivas/powerpoint/ppt → pptx', () => {
    for (const frase of [
        'hazme una presentación sobre los incas',
        'hazme unas diapositivas sobre los incas',
        'créame un powerpoint acerca de los incas',
        'arma un ppt de los incas',
        'genera una presentación en powerpoint sobre los incas'
    ]) {
        const o = ofi.interpretar(frase);
        assert.ok(o && o.tipo === 'crear', 'no capturó: ' + frase);
        assert.equal(o.formato, 'pptx', frase);
        assert.equal(o.tema, 'los incas', frase);
    }
});

test('órdenes: «llamada» funciona para presentación con nombre', () => {
    const o = ofi.interpretar('hazme una presentación llamada Clase 3 sobre fotosíntesis');
    assert.equal(o.formato, 'pptx');
    assert.equal(o.nombre, 'Clase 3');
    assert.equal(o.tema, 'fotosíntesis');
});

test('órdenes: guardar y convertir también saben de pptx', () => {
    const g = ofi.interpretar('guarda tu última respuesta como presentación');
    assert.equal(g.tipo, 'guardar');
    assert.equal(g.formato, 'pptx');
    const c = ofi.interpretar('convierte apuntes.md a powerpoint');
    assert.equal(c.tipo, 'convertir');
    assert.equal(c.formato, 'pptx');
});

test('órdenes: word y pdf siguen intactos tras ampliar el regex', () => {
    assert.equal(ofi.interpretar('hazme un word sobre historia').formato, 'docx');
    assert.equal(ofi.interpretar('hazme un pdf sobre historia').formato, 'pdf');
    assert.equal(ofi.interpretar('convierte video.mp4 a gif'), null);
    assert.equal(ofi.interpretar('haz una presentación'), null);   // sin tema → charla
});

/* ------------------------------------------------------------------ */
/* Flujo completo con io falso                                         */
/* ------------------------------------------------------------------ */

const GUION_CON_FOTOS = '# Los Volcanes\n\n## Volcán Misti\n[imagen: Misti volcano]\n- p\n\n## Montes Andes\n[imagen: Andes mountains]\n- q';

function ioPresentacion({ buscarFotos, bajarFoto, responderElectora, mirarFoto, guion = GUION_CON_FOTOS } = {}) {
    const escritos = new Map();
    const avisos = [];
    const sistemas = [];
    const bajadas = [];
    return {
        escritos, avisos, sistemas, bajadas,
        io: {
            ...(mirarFoto ? { mirarFoto } : {}),
            consultar: async (sistema, prompt) => {
                sistemas.push(sistema);
                if (sistema === ofi.SISTEMA_ELECTORA && responderElectora) {
                    return { ok: true, texto: responderElectora(prompt) };
                }
                return { ok: true, texto: guion };
            },
            ultimaRespuesta: () => null,
            carpetaSalida: () => path.join('C:', 'Docs', 'Marionett'),
            existe: (r) => escritos.has(r),
            escribir: (r, b) => escritos.set(r, b),
            leer: () => null,
            avisar: (t) => avisos.push(t),
            buscarFotos: buscarFotos || (async (clave) => [
                { titulo: clave + ' photo.jpg', resumen: 'a real photo', url: 'u://' + clave }
            ]),
            bajarFoto: bajarFoto || (async (url) => { bajadas.push(url); return { datos: PNG_MINI, formato: 'png' }; })
        }
    };
}

test('flujo crear pptx: electora elige por JSON y solo eso se baja', async () => {
    const f = ioPresentacion({
        buscarFotos: async (clave) => [
            { titulo: 'Wrong thing.jpg', resumen: '', url: 'u://malo-' + clave },
            { titulo: clave + ' great view.jpg', resumen: '', url: 'u://bueno-' + clave }
        ],
        responderElectora: () => 'Claro, aquí va: {"elecciones":[2, null]}'
    });
    const r = ofi.procesarMensaje('/tmp', {}, 'hazme una presentación sobre los volcanes', f.io);
    assert.ok(r.includes('PowerPoint'));
    await ofi.esperarTarea();
    assert.equal(f.sistemas[0], ofi.SISTEMA_GUIONISTA);
    assert.equal(f.sistemas[1], ofi.SISTEMA_ELECTORA, 'debió pasar por la verificadora');
    assert.deepEqual(f.bajadas, ['u://bueno-Misti volcano'], 'solo la foto aprobada; la vetada ni se baja');
    assert.ok(f.avisos[0].includes('con 1 foto'), f.avisos[0]);
    const partes = desarmarZip([...f.escritos.values()][0]);
    assert.ok(partes.has('ppt/media/image1.png'));
    assert.ok(!partes.has('ppt/media/image2.png'));
});

test('flujo crear pptx: electora rota → puntaje determinista decide', async () => {
    const f = ioPresentacion({ responderElectora: () => 'no soy json ' + String.fromCodePoint(0x1F608) });
    ofi.procesarMensaje('/tmp', {}, 'hazme una presentación sobre los volcanes', f.io);
    await ofi.esperarTarea();
    // Los candidatos falsos contienen la clave → el puntaje los acepta.
    assert.equal(f.bajadas.length, 2);
    assert.ok(f.avisos[0].includes('con 2 fotos'), f.avisos[0]);
});

test('flujo crear pptx: búsqueda caída → presentación igual, aviso honesto', async () => {
    const f = ioPresentacion({ buscarFotos: async () => { throw new Error('sin internet'); } });
    ofi.procesarMensaje('/tmp', {}, 'hazme unas diapositivas sobre los andes', f.io);
    await ofi.esperarTarea();
    assert.equal(f.escritos.size, 1, 'el pptx debe fabricarse igual');
    assert.ok(f.avisos[0].includes('sin fotos'), f.avisos[0]);
    const partes = desarmarZip([...f.escritos.values()][0]);
    assert.ok(!partes.has('ppt/media/image1.png'));
    assert.ok(partes.has('ppt/presentation.xml'));
});

test('flujo crear word: NO busca fotos (eso es de diapositivas)', async () => {
    let busco = false;
    const f = ioPresentacion({ buscarFotos: async () => { busco = true; return []; }, guion: '# T\n\ntexto' });
    ofi.procesarMensaje('/tmp', {}, 'hazme un word sobre historia', f.io);
    await ofi.esperarTarea();
    assert.equal(busco, false);
    assert.ok([...f.escritos.keys()][0].endsWith('.docx'));
});

test('guardianes: main.js expone buscarFotos, bajarFoto y mirarFoto para la Oficinista', async () => {
    const fs = await import('node:fs');
    const src = fs.readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    assert.ok(src.includes('buscarFotos:'));
    assert.ok(src.includes('bajarFoto:'));
    assert.ok(src.includes('mirarFoto:'), 'los ojos de la vigía (E10a) están cableados');
    assert.ok(src.includes("require('./navegante/fotografo')"), 'las fuentes viven en el fotógrafo');
    assert.ok(src.includes('cerebro.mirar'), 'mirarFoto pasa por el enrutador de cerebros');
    assert.ok(!src.includes('buscarImagen:'), 'el camino ciego a la primera foto ya no existe');
    // La descripción de candidatos (extmetadata) se mudó al fotógrafo: sigue viva allí.
    const fsrc = fs.readFileSync(new URL('../main/navegante/fotografo.js', import.meta.url), 'utf8');
    assert.ok(fsrc.includes('extmetadata'), 'los candidatos de Commons llevan descripción');
    assert.ok(fsrc.includes('openverse') && fsrc.includes('wikipedia'), 'tres fuentes reales');
});
