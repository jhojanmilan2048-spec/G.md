/**
 * E13b — FÁBRICA DE .PPTX sin dependencias: PresentationML escrito a mano.
 *
 * DISEÑO EDITORIAL «museo de noche» (v0.27, tras la crítica de campo):
 *  - Paleta: fondo azul noche 0E1A23, paneles 16262F, oro C9A961, texto
 *    F6F8F9/C6D2DA/8496A3. Titulares Georgia (serif de Windows), cuerpo Calibri.
 *  - Portada: foto a pantalla completa con velo oscuro translúcido (alpha
 *    nativo de DrawingML — sin PIL) + título serif + kicker interletrado.
 *  - Fichas: foto A SANGRE en el panel derecho con recorte «cover» REAL
 *    (srcRect calculado de las medidas png/jpeg), filete dorado, kicker
 *    «01 / 07» si la sección viene numerada, viñetas doradas y hasta 3
 *    cifras estrella abajo (cifra dorada + etiqueta apagada).
 *  - Gráfico de barras nativo en oscuro; cierre «Gracias» garantizado;
 *    ninguna diapositiva vacía; texto siempre escapado.
 */
'use strict';

const zip = require('./zip');
const { esc } = require('./docx');

/* ------------------------------------------------------------------ */
/* Estructura → guion de diapositivas                                  */
/* ------------------------------------------------------------------ */

const TOPE_PUNTOS = 6;
const TOPE_DATOS = 3;

/**
 * bloques → [{portada?, cierre?, titulo, puntos, datos:[], imagen?, grafico?}].
 * La [imagen] pegada al «#» es la foto de PORTADA; la que llega suelta
 * espera a la siguiente sección. Las diapositivas vacías no viajan y el
 * cierre se añade solo. El contador de números sobrevive al «(cont.)».
 */
function aDiapositivas(bloques) {
    const dias = [];
    let actual = null;
    let n = 0;
    let portadaHecha = false;
    let tituloPortada = '';
    let imagenPendiente = null;

    const abrir = (titulo) => {
        actual = { portada: false, titulo, puntos: [], datos: [] };
        if (imagenPendiente) { actual.imagen = imagenPendiente; imagenPendiente = null; }
        dias.push(actual);
    };

    for (const b of bloques) {
        if (b.tipo === 'titulo' && !portadaHecha) {
            dias.push({ portada: true, titulo: b.texto, puntos: [], datos: [] });
            portadaHecha = true;
            tituloPortada = b.texto;
            continue;
        }
        if (b.tipo === 'seccion' || b.tipo === 'titulo') {
            n = 0;
            abrir(b.texto);
            continue;
        }
        if (b.tipo === 'imagen') {
            if (actual && !actual.imagen) actual.imagen = b;
            else if (!actual && portadaHecha && !dias[0].imagen) dias[0].imagen = b;  // portada
            else if (!actual) imagenPendiente = b;
            continue;
        }
        if (b.tipo === 'parrafo' && !actual && portadaHecha && !dias[0].subtitulo) {
            dias[0].subtitulo = b.texto;   // la frase del guion bajo el título
            continue;
        }
        if (b.tipo === 'grafico') {
            if (!actual) abrir('Contenido');
            actual.grafico = b;
            continue;
        }
        if (b.tipo === 'dato') {
            if (!actual) abrir('Contenido');
            if (actual.datos.length < TOPE_DATOS) actual.datos.push(b.texto);
            else actual.puntos.push({ texto: b.texto, tipo: 'parrafo' });
            continue;
        }
        if (!actual) abrir('Contenido');
        if (b.tipo === 'numero') n++; else n = 0;
        if (actual.puntos.length >= TOPE_PUNTOS) {
            const img = actual.imagen;
            abrir(actual.titulo.replace(/ \(cont\.\)$/, '') + ' (cont.)');
            if (img) actual.imagen = img;   // la foto acompaña a su tema
        }
        actual.puntos.push({
            texto: b.tipo === 'numero' ? n + '. ' + b.texto : b.texto,
            tipo: b.tipo
        });
    }

    // Diapositiva vacía = trabajo a medias: fuera. (Vale título sin cuerpo
    // SOLO si trae foto descargada de verdad.)
    const llenas = dias.filter((d) => d.portada || d.puntos.length || d.grafico ||
        d.datos.length || (d.imagen && d.imagen.datos));

    // Cierre garantizado: la presentación jamás termina cortada en seco.
    if (portadaHecha && llenas.length > 1) {
        llenas.push({ cierre: true, titulo: tituloPortada, puntos: [], datos: [] });
    }
    if (!llenas.length) llenas.push({ portada: false, titulo: 'Documento', puntos: [], datos: [] });
    return llenas;
}

/* ------------------------------------------------------------------ */
/* Medidas de png/jpeg (para el recorte «cover» sin deformar)          */
/* ------------------------------------------------------------------ */

/** Buffer png/jpeg → {ancho, alto} en píxeles, o null si no se entiende. */
function medirImagen(buf) {
    if (!buf || buf.length < 12) return null;
    if (buf.length >= 24 && buf.readUInt32BE(0) === 0x89504E47) { // PNG: IHDR
        return { ancho: buf.readUInt32BE(16), alto: buf.readUInt32BE(20) };
    }
    if (buf[0] === 0xFF && buf[1] === 0xD8) {                     // JPEG: SOFn
        let p = 2;
        while (p + 9 < buf.length) {
            if (buf[p] !== 0xFF) { p++; continue; }
            const m = buf[p + 1];
            if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) {
                return { alto: buf.readUInt16BE(p + 5), ancho: buf.readUInt16BE(p + 7) };
            }
            p += 2 + buf.readUInt16BE(p + 2);
        }
    }
    return null;
}

/* ------------------------------------------------------------------ */
/* Sistema de diseño (EMU: 914400 por pulgada; lienzo 16:9)            */
/* ------------------------------------------------------------------ */

const ANCHO = 12192000, ALTO = 6858000;
const FONDO = '0E1A23', PANEL = '16262F', LINEA = '2A3F4C';
const ORO = 'C9A961', ORO2 = 'E7CE92';
const TEXTO = 'F6F8F9', CUERPO = 'C6D2DA', APAGADO = '8496A3';
const SERIF = 'Georgia';
const MARGEN = 502920;                       // 0,55 in
const RE_NUMERADA = /^(\d{1,2})[.)]\s+(.+)$/;

/* ------------------------------------------------------------------ */
/* Partes fijas del paquete                                            */
/* ------------------------------------------------------------------ */

const NS =
    'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
    'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';

function contentTypes(cuantas) {
    let overrides = '';
    for (let i = 1; i <= cuantas; i++) {
        overrides += '<Override PartName="/ppt/slides/slide' + i + '.xml" ' +
            'ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>';
    }
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Default Extension="png" ContentType="image/png"/>' +
        '<Default Extension="jpeg" ContentType="image/jpeg"/>' +
        '<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>' +
        '<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>' +
        '<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>' +
        '<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>' +
        overrides + '</Types>';
}

const RELS_RAIZ =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>' +
    '</Relationships>';

function presentacionXml(cuantas) {
    let lista = '';
    for (let i = 1; i <= cuantas; i++) {
        lista += '<p:sldId id="' + (255 + i) + '" r:id="rId' + (1 + i) + '"/>';
    }
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<p:presentation ' + NS + '>' +
        '<p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>' +
        '<p:sldIdLst>' + lista + '</p:sldIdLst>' +
        '<p:sldSz cx="' + ANCHO + '" cy="' + ALTO + '"/>' +
        '<p:notesSz cx="6858000" cy="9144000"/></p:presentation>';
}

function presentacionRels(cuantas) {
    let rels = '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>';
    for (let i = 1; i <= cuantas; i++) {
        rels += '<Relationship Id="rId' + (1 + i) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide' + i + '.xml"/>';
    }
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        rels + '</Relationships>';
}

const ARBOL_VACIO =
    '<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/>' +
    '</p:nvGrpSpPr><p:grpSpPr/>';

const MASTER =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<p:sldMaster ' + NS + '><p:cSld>' + ARBOL_VACIO + '</p:spTree></p:cSld>' +
    '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" ' +
    'accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>' +
    '<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>';

const MASTER_RELS =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>' +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>' +
    '</Relationships>';

const LAYOUT =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<p:sldLayout ' + NS + '><p:cSld>' + ARBOL_VACIO + '</p:spTree></p:cSld>' +
    '<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>';

const LAYOUT_RELS =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>' +
    '</Relationships>';

function slideRels(rutaImagen) {
    let rels = '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>';
    if (rutaImagen) {
        rels += '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/' + rutaImagen + '"/>';
    }
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        rels + '</Relationships>';
}

/* El tema: PowerPoint EXIGE clrScheme + fontScheme + fmtScheme completos. */
function tema() {
    const rellenos = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'.repeat(3);
    const lineas = ('<a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>').repeat(3);
    const efectos = '<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3);
    const color = (tag, val) => '<a:' + tag + '><a:srgbClr val="' + val + '"/></a:' + tag + '>';
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Marionett">' +
        '<a:themeElements><a:clrScheme name="Marionett">' +
        color('dk1', TEXTO) + color('lt1', FONDO) + color('dk2', CUERPO) + color('lt2', PANEL) +
        color('accent1', ORO) + color('accent2', ORO2) + color('accent3', '5B9BD5') +
        color('accent4', '70AD47') + color('accent5', 'C0504D') + color('accent6', '8064A2') +
        color('hlink', ORO2) + color('folHlink', APAGADO) +
        '</a:clrScheme><a:fontScheme name="Marionett">' +
        '<a:majorFont><a:latin typeface="' + SERIF + '"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont>' +
        '<a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont>' +
        '</a:fontScheme><a:fmtScheme name="Marionett">' +
        '<a:fillStyleLst>' + rellenos + '</a:fillStyleLst>' +
        '<a:lnStyleLst>' + lineas + '</a:lnStyleLst>' +
        '<a:effectStyleLst>' + efectos + '</a:effectStyleLst>' +
        '<a:bgFillStyleLst>' + rellenos + '</a:bgFillStyleLst>' +
        '</a:fmtScheme></a:themeElements></a:theme>';
}

/* ------------------------------------------------------------------ */
/* Piezas de dibujo                                                    */
/* ------------------------------------------------------------------ */

function caja(id, nombre, x, y, cx, cy, relleno, bodyPr, parrafos) {
    return '<p:sp><p:nvSpPr><p:cNvPr id="' + id + '" name="' + nombre + '"/>' +
        '<p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>' +
        '<a:xfrm><a:off x="' + x + '" y="' + y + '"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm>' +
        '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>' +
        (relleno ? '<a:solidFill><a:srgbClr val="' + relleno + '"/></a:solidFill>' : '<a:noFill/>') +
        '</p:spPr><p:txBody>' + bodyPr + '<a:lstStyle/>' + parrafos + '</p:txBody></p:sp>';
}

/** Rectángulo liso sin texto; alpha opcional (0-100000) para velos. */
function rectangulo(id, nombre, x, y, cx, cy, relleno, alpha) {
    const fill = alpha
        ? '<a:solidFill><a:srgbClr val="' + relleno + '"><a:alpha val="' + alpha + '"/></a:srgbClr></a:solidFill>'
        : '<a:solidFill><a:srgbClr val="' + relleno + '"/></a:solidFill>';
    return '<p:sp><p:nvSpPr><p:cNvPr id="' + id + '" name="' + nombre + '"/>' +
        '<p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>' +
        '<a:xfrm><a:off x="' + x + '" y="' + y + '"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm>' +
        '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>' + fill + '</p:spPr></p:sp>';
}

/**
 * Velo DEGRADADO (casi transparente arriba → noche abajo): la foto de la
 * portada respira en la mitad alta y el texto, anclado abajo, siempre se
 * lee. ang=5400000 es el degradado vertical de arriba hacia abajo.
 */
function veloGradiente(id, nombre, x, y, cx, cy, color, a1, a2) {
    return '<p:sp><p:nvSpPr><p:cNvPr id="' + id + '" name="' + nombre + '"/>' +
        '<p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>' +
        '<a:xfrm><a:off x="' + x + '" y="' + y + '"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm>' +
        '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>' +
        '<a:gradFill><a:gsLst>' +
        '<a:gs pos="0"><a:srgbClr val="' + color + '"><a:alpha val="' + a1 + '"/></a:srgbClr></a:gs>' +
        '<a:gs pos="55000"><a:srgbClr val="' + color + '"><a:alpha val="' + Math.round((a1 + a2) / 2) + '"/></a:srgbClr></a:gs>' +
        '<a:gs pos="100000"><a:srgbClr val="' + color + '"><a:alpha val="' + a2 + '"/></a:srgbClr></a:gs>' +
        '</a:gsLst><a:lin ang="5400000" scaled="0"/></a:gradFill></p:spPr></p:sp>';
}

/**
 * Foto que LLENA el hueco con recorte «cover» real: el srcRect recorta el
 * sobrante de la imagen (según sus medidas de verdad) en vez de deformarla.
 */
function fotoCover(id, x, y, cx, cy, imagen) {
    const med = medirImagen(imagen.datos) || { ancho: 4, alto: 3 };
    const objetivo = cx / cy;
    const propio = med.ancho / med.alto;
    let l = 0, t = 0;
    if (propio > objetivo) l = Math.round((1 - objetivo / propio) / 2 * 100000);
    else if (propio < objetivo) t = Math.round((1 - propio / objetivo) / 2 * 100000);
    const src = (l || t) ? '<a:srcRect l="' + l + '" t="' + t + '" r="' + l + '" b="' + t + '"/>' : '';
    return '<p:pic><p:nvPicPr><p:cNvPr id="' + id + '" name="Foto"/>' +
        '<p:cNvPicPr/><p:nvPr/></p:nvPicPr>' +
        '<p:blipFill><a:blip r:embed="rId2"/>' + src + '<a:stretch><a:fillRect/></a:stretch></p:blipFill>' +
        '<p:spPr><a:xfrm><a:off x="' + x + '" y="' + y + '"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm>' +
        '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>';
}

/**
 * Párrafo con estilo: opciones {sz, color, b, fuente, spc, algn, vineta,
 * lnSpc (%), antes (puntos·100), alpha}. Texto SIEMPRE escapado.
 */
function parr(texto, o = {}) {
    let pPr = '<a:pPr' +
        (o.vineta ? ' marL="228600" indent="-228600"' : '') +
        (o.algn ? ' algn="' + o.algn + '"' : '') + '>';
    if (o.lnSpc) pPr += '<a:lnSpc><a:spcPct val="' + o.lnSpc * 1000 + '"/></a:lnSpc>';
    if (o.antes) pPr += '<a:spcBef><a:spcPts val="' + o.antes + '"/></a:spcBef>';
    if (o.vineta) {
        pPr += '<a:buClr><a:srgbClr val="' + ORO + '"/></a:buClr>' +
            '<a:buFont typeface="Arial"/><a:buChar char="\u2022"/>';
    } else {
        pPr += '<a:buNone/>';
    }
    pPr += '</a:pPr>';
    const colorXml = o.alpha
        ? '<a:srgbClr val="' + (o.color || CUERPO) + '"><a:alpha val="' + o.alpha + '"/></a:srgbClr>'
        : '<a:srgbClr val="' + (o.color || CUERPO) + '"/>';
    return '<a:p>' + pPr +
        '<a:r><a:rPr lang="es-PE" sz="' + (o.sz || 1700) + '"' +
        (o.b ? ' b="1"' : '') + (o.spc ? ' spc="' + o.spc + '"' : '') + ' dirty="0">' +
        '<a:solidFill>' + colorXml + '</a:solidFill>' +
        (o.fuente ? '<a:latin typeface="' + o.fuente + '"/>' : '') +
        '</a:rPr><a:t>' + esc(texto) + '</a:t></a:r></a:p>';
}

const ARRIBA = '<a:bodyPr wrap="square" anchor="t"/>';
const CENTRO = '<a:bodyPr wrap="square" anchor="ctr"/>';
const ABAJO = '<a:bodyPr wrap="square" anchor="b"/>';

function fondoXml(color) {
    return '<p:bg><p:bgPr><a:solidFill><a:srgbClr val="' + color + '"/></a:solidFill>' +
        '<a:effectLst/></p:bgPr></p:bg>';
}

/** Kicker dorado interletrado, EN MAYÚSCULAS. */
function kicker(id, x, y, cx, texto, algn) {
    return caja(id, 'Kicker', x, y, cx, 274320, null, CENTRO,
        parr(String(texto).toUpperCase(), { sz: 1100, color: ORO, spc: 300, algn }));
}

/** Filete dorado horizontal. */
function filete(id, x, y, cx) {
    return rectangulo(id, 'Filete', x, y, cx, 27432, ORO);
}

/** Fila de hasta 3 cifras estrella: «5822 — metros de altura». */
function cifrasXml(idBase, x, y, anchoTotal, datos) {
    const colW = Math.floor((anchoTotal - 228600 * (datos.length - 1)) / datos.length);
    let xml = '';
    datos.forEach((d, i) => {
        const raya = d.indexOf('\u2014');
        const cifra = raya > 0 ? d.slice(0, raya).trim() : d;
        const etiqueta = raya > 0 ? d.slice(raya + 1).trim() : '';
        const cx = x + i * (colW + 228600);
        xml += caja(idBase + i, 'Dato' + i, cx, y, colW, 960120, null, ARRIBA,
            parr(cifra, { sz: 1800, b: true, color: ORO2, fuente: SERIF }) +
            (etiqueta ? parr(etiqueta.toUpperCase(), { sz: 900, color: APAGADO, spc: 200, antes: 300 }) : ''));
    });
    return xml;
}

/* --- gráfico de barras editorial, en oscuro (E13b6) ---
 * Cada dato ocupa una FILA de lectura: etiqueta en versalitas apagadas
 * arriba, barra de oro debajo con su cifra en serif al final. Todas las
 * barras nacen de una LÍNEA BASE vertical (ancla visual) y la barra del
 * valor máximo —la líder— va en oro claro para que el ojo aterrice ahí. */
function graficoXml(idBase, x, y, cx, cy, g) {
    let xml = '';
    let y0 = y;
    if (g.texto) {
        xml += caja(idBase, 'TituloGrafico', x, y0, cx, 380000, null, ARRIBA,
            parr(g.texto.toUpperCase(), { sz: 1100, color: APAGADO, spc: 200 }));
        y0 += 490000;
    }
    const datos = g.datos || [];
    if (!datos.length) return xml;
    const maxVal = Math.max(...datos.map((d) => d.valor), 0) || 1;
    const lider = datos.findIndex((d) => d.valor === maxVal);
    const filaH = Math.min(Math.floor((y + cy - y0) / datos.length), 800000);
    const sangria = 68580;                              // aire tras la base
    const anchoValor = 1371600;
    const anchoBarraMax = cx - sangria - anchoValor - 152400;
    xml += rectangulo(idBase + 90, 'BaseGrafico', x, y0, 22860, datos.length * filaH, APAGADO, 60000);
    datos.forEach((d, i) => {
        const fy = y0 + i * filaH;
        const id = idBase + 1 + i * 3;
        const bw = Math.max(Math.round((d.valor / maxVal) * anchoBarraMax), 91440);
        const etiqH = 304800, barH = 137160;
        const by = fy + etiqH + 60960;
        xml += caja(id, 'Etiqueta' + i, x + sangria, fy, cx - sangria, etiqH, null, CENTRO,
            parr(String(d.etiqueta).toUpperCase(), { sz: 1000, color: CUERPO, spc: 200 }));
        xml += rectangulo(id + 1, 'Barra' + i, x + sangria, by, bw, barH, i === lider ? ORO2 : ORO);
        xml += caja(id + 2, 'Valor' + i, x + sangria + bw + 91440, by - 83820, anchoValor, 304800,
            null, CENTRO, parr(String(d.valor),
                { sz: 1400, b: true, color: i === lider ? ORO2 : TEXTO, fuente: SERIF }));
    });
    return xml;
}

/* ------------------------------------------------------------------ */
/* Diapositivas                                                        */
/* ------------------------------------------------------------------ */

function diapositivaXml(dia, numero, total, ficha) {
    let formas = '';
    const tieneImg = !!(dia.imagen && dia.imagen.datos);

    if (dia.portada) {
        // PORTADA EDITORIAL (E13b6): foto a plena sangre con velo degradado
        // (la mitad alta respira, la baja se apaga) y el bloque de texto
        // anclado abajo a la izquierda, como una lámina de museo: kicker,
        // título serif, filete y el SUBTÍTULO real del guion.
        if (tieneImg) {
            formas += fotoCover(4, 0, 0, ANCHO, ALTO, dia.imagen);
            formas += veloGradiente(5, 'Velo', 0, 0, ANCHO, ALTO, FONDO, 16000, 90000);
        }
        formas += kicker(6, MARGEN, 3200400, ANCHO - MARGEN * 2, 'Presentación de Marionett', 'l');
        formas += caja(2, 'Titulo', MARGEN, 3537585, ANCHO - MARGEN * 2, 1554480, null, ARRIBA,
            parr(dia.titulo, { sz: 4000, b: true, color: TEXTO, fuente: SERIF, lnSpc: 104 }));
        formas += filete(7, MARGEN, 5212080, 685800);
        formas += caja(3, 'Subtitulo', MARGEN, 5410200, 7315200, 731520, null, ARRIBA,
            parr(dia.subtitulo || (new Date().getFullYear() + ' · hecha en tu PC, sin nubes'),
                { sz: 1300, color: CUERPO, lnSpc: 135 }));
    } else if (dia.cierre) {
        formas += kicker(6, MARGEN, 1714500, ANCHO - MARGEN * 2, 'Para terminar', 'ctr');
        formas += caja(2, 'Titulo', MARGEN, 2286000, ANCHO - MARGEN * 2, 1371600, null, CENTRO,
            parr('Gracias', { sz: 4400, b: true, color: TEXTO, fuente: SERIF, algn: 'ctr' }));
        formas += filete(7, (ANCHO - 914400) / 2, 3829050, 914400);
        formas += caja(3, 'Eco', MARGEN, 4057650, ANCHO - MARGEN * 2, 457200, null, CENTRO,
            parr(dia.titulo, { sz: 1400, color: APAGADO, algn: 'ctr' }));
    } else if (dia.grafico) {
        // La diapositiva de cifras lleva la MISMA anatomía editorial que
        // las fichas: kicker, título serif y filete — nada de título suelto.
        formas += kicker(6, MARGEN, 457200, ANCHO - MARGEN * 2, 'En cifras', 'l');
        formas += caja(2, 'Titulo', MARGEN, 781050, ANCHO - MARGEN * 2, 822960, null, ARRIBA,
            parr(dia.titulo, { sz: 3000, b: true, color: TEXTO, fuente: SERIF }));
        formas += filete(7, MARGEN, 1704340, 685800);
        const extra = dia.puntos.map((p) => parr(p.texto, { sz: 1500, vineta: p.tipo === 'vineta', antes: 600 })).join('') +
            dia.datos.map((d) => parr(d, { sz: 1500, color: ORO2, antes: 600 })).join('');
        const conExtra = extra !== '';
        if (conExtra) {
            formas += caja(3, 'Contenido', MARGEN, 1897380, ANCHO - MARGEN * 2, 800100, null, ARRIBA, extra);
        }
        const gy = conExtra ? 2926080 : 2194560;
        formas += graficoXml(10, MARGEN, gy, ANCHO - MARGEN * 2, 6301740 - gy, dia.grafico);
    } else if (tieneImg || ficha) {
        // FICHA: columna editorial; con foto a sangre a la derecha si la hay
        // (sin foto, la misma anatomía a ancho completo: el deck no pierde
        // la cara cuando una foto no se consigue).
        const panelX = 5806440;                               // 6,35 in
        let anchoCol = ANCHO - MARGEN * 2;
        if (tieneImg) {
            formas += fotoCover(4, panelX, 0, ANCHO - panelX, ALTO, dia.imagen);
            formas += rectangulo(5, 'FileteFoto', panelX - 45720, 0, 45720, ALTO, ORO);
            anchoCol = panelX - MARGEN - 274320;
        }
        let nombre = dia.titulo;
        if (ficha) {
            formas += kicker(6, MARGEN, 457200, anchoCol,
                ('0' + ficha.n).slice(-2) + '  /  ' + ('0' + ficha.de).slice(-2), 'l');
            nombre = dia.titulo.replace(RE_NUMERADA, '$2');
        }
        formas += caja(2, 'Nombre', MARGEN, 731520, anchoCol, 1371600, null, ABAJO,
            parr(nombre, { sz: nombre.length > 24 ? 2800 : 3400, b: true, color: TEXTO, fuente: SERIF, lnSpc: 105 }));
        formas += filete(7, MARGEN, 2286000, 685800);
        formas += caja(3, 'Contenido', MARGEN, 2468880, anchoCol, 2834640, null, ARRIBA,
            dia.puntos.map((p) => parr(p.texto, {
                sz: 1500, vineta: p.tipo === 'vineta', b: p.tipo === 'sub',
                color: p.tipo === 'sub' ? TEXTO : CUERPO, lnSpc: 125, antes: 900
            })).join('') || parr(' ', { sz: 1500 }));
        if (dia.datos.length) formas += cifrasXml(20, MARGEN, 5440680, anchoCol, dia.datos);
    } else {
        // Diapositiva de texto (introducción, conclusión, conceptos).
        formas += caja(2, 'Titulo', MARGEN, 502920, ANCHO - MARGEN * 2, 822960, null, ARRIBA,
            parr(dia.titulo, { sz: 3000, b: true, color: TEXTO, fuente: SERIF }));
        formas += filete(7, MARGEN, 1426210, 685800);
        formas += caja(3, 'Contenido', MARGEN, 1668780, ANCHO - MARGEN * 2, 3657600, null, ARRIBA,
            dia.puntos.map((p) => parr(p.texto, {
                sz: 1700, vineta: p.tipo === 'vineta', b: p.tipo === 'sub',
                color: p.tipo === 'sub' ? TEXTO : CUERPO, lnSpc: 130, antes: 1000
            })).join('') || parr(' ', { sz: 1700 }));
        if (dia.datos.length) formas += cifrasXml(20, MARGEN, 5440680, ANCHO - MARGEN * 2, dia.datos);
    }

    if (!dia.portada && !dia.cierre) {
        formas += caja(91, 'PieNumero', MARGEN, 6515100, 1371600, 274320, null, CENTRO,
            parr(numero + ' / ' + total, { sz: 1000, color: APAGADO, spc: 200 }));
    }

    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<p:sld ' + NS + '><p:cSld>' + fondoXml(FONDO) +
        ARBOL_VACIO + formas + '</p:spTree></p:cSld>' +
        '<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>';
}

/* ------------------------------------------------------------------ */
/* Ensamblado                                                          */
/* ------------------------------------------------------------------ */

/** bloques → Buffer .pptx (los bloques imagen deben traer ya sus datos). */
function generar(bloques) {
    const dias = aDiapositivas(bloques);

    // Portada sin cover: toma prestada la primera foto conseguida (el mismo
    // archivo de media sirve a las dos diapositivas, sin duplicar bytes).
    const portada = dias.find((d) => d.portada);
    if (portada && !(portada.imagen && portada.imagen.datos)) {
        const donante = dias.find((d) => !d.portada && d.imagen && d.imagen.datos);
        if (donante) portada.imagen = donante.imagen;
    }

    // Las secciones numeradas («## 3. Petra») forman la serie de fichas.
    const numeradas = dias.filter((d) => !d.portada && !d.cierre && RE_NUMERADA.test(d.titulo));
    let ordinal = 0;

    const entradas = [
        { nombre: '[Content_Types].xml', datos: contentTypes(dias.length) },
        { nombre: '_rels/.rels', datos: RELS_RAIZ },
        { nombre: 'ppt/presentation.xml', datos: presentacionXml(dias.length) },
        { nombre: 'ppt/_rels/presentation.xml.rels', datos: presentacionRels(dias.length) },
        { nombre: 'ppt/slideMasters/slideMaster1.xml', datos: MASTER },
        { nombre: 'ppt/slideMasters/_rels/slideMaster1.xml.rels', datos: MASTER_RELS },
        { nombre: 'ppt/slideLayouts/slideLayout1.xml', datos: LAYOUT },
        { nombre: 'ppt/slideLayouts/_rels/slideLayout1.xml.rels', datos: LAYOUT_RELS },
        { nombre: 'ppt/theme/theme1.xml', datos: tema() }
    ];
    let nMedia = 0;
    const yaEmpacadas = new Map();   // bloque imagen → nombre de archivo
    dias.forEach((dia, i) => {
        let archivoImagen = null;
        if (dia.imagen && dia.imagen.datos) {
            if (yaEmpacadas.has(dia.imagen)) {
                archivoImagen = yaEmpacadas.get(dia.imagen);
            } else {
                nMedia++;
                archivoImagen = 'image' + nMedia + '.' + (dia.imagen.formato === 'png' ? 'png' : 'jpeg');
                entradas.push({ nombre: 'ppt/media/' + archivoImagen, datos: dia.imagen.datos });
                yaEmpacadas.set(dia.imagen, archivoImagen);
            }
        }
        let ficha = null;
        const m = !dia.portada && !dia.cierre && RE_NUMERADA.exec(dia.titulo);
        if (m) { ordinal++; ficha = { n: Number(m[1]) || ordinal, de: numeradas.length }; }
        entradas.push({ nombre: 'ppt/slides/slide' + (i + 1) + '.xml', datos: diapositivaXml(dia, i + 1, dias.length, ficha) });
        entradas.push({ nombre: 'ppt/slides/_rels/slide' + (i + 1) + '.xml.rels', datos: slideRels(archivoImagen) });
    });
    return zip.empaquetar(entradas);
}

module.exports = { generar, aDiapositivas, medirImagen, TOPE_PUNTOS, TOPE_DATOS };
