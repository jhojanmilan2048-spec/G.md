/**
 * E13a — FÁBRICA DE PDF sin dependencias: el formato escrito byte a byte.
 *
 * Recibe la misma ESTRUCTURA que la fábrica de Word y devuelve un PDF 1.4
 * de texto plano: A4, Helvetica (fuente estándar — ningún lector la pide
 * prestada a nadie), acentos en WinAnsi (á é í ó ú ñ ¿ ¡ salen perfectos),
 * saltos de página automáticos y tabla xref con offsets EXACTOS (las
 * pruebas la desarman y verifican cada uno).
 *
 * Honestidad técnica: el quiebre de línea usa una tabla APROXIMADA de
 * anchos de Helvetica (conservadora: quiebra un pelín antes, jamás se
 * desborda). La negrita/cursiva inline no se dibuja en PDF (sí en Word).
 */
'use strict';

/* ------------------------------------------------------------------ */
/* Medidas                                                             */
/* ------------------------------------------------------------------ */

const PAG_ANCHO = 595.28, PAG_ALTO = 841.89;   // A4 en puntos
const MARGEN = 72;
const ANCHO_UTIL = PAG_ANCHO - MARGEN * 2;

// Anchos aproximados (milésimas de em) para quebrar líneas. Conservador.
const ANGOSTAS = new Set("ijl.,;:!¡'| ".split(''));
const MEDIAS = new Set('ftr()[]{}-"'.split(''));
const ANCHAS = new Set('mwMW%@'.split(''));
const MAYUS = /[A-ZÁÉÍÓÚÑÜ]/;

function anchoDe(ch) {
    if (ANGOSTAS.has(ch)) return 300;
    if (MEDIAS.has(ch)) return 360;
    if (ANCHAS.has(ch)) return 900;
    if (MAYUS.test(ch)) return 700;
    return 570;
}

function medir(texto, tam) {
    let suma = 0;
    for (const ch of String(texto)) suma += anchoDe(ch);
    return (suma / 1000) * tam * 1.03;   // 3% de colchón: mejor quebrar antes
}

/** Parte `texto` en líneas que caben en `ancho` puntos con letra `tam`. */
function quebrar(texto, tam, ancho) {
    const palabras = String(texto).split(/\s+/).filter(Boolean);
    const lineas = [];
    let actual = '';
    for (const p of palabras) {
        const intento = actual ? actual + ' ' + p : p;
        if (medir(intento, tam) <= ancho || !actual) actual = intento;
        else { lineas.push(actual); actual = p; }
    }
    if (actual) lineas.push(actual);
    return lineas.length ? lineas : [''];
}

/* ------------------------------------------------------------------ */
/* Texto → contenido PDF                                               */
/* ------------------------------------------------------------------ */

/* WinAnsi ≠ latin1 en la franja 0x80-0x9F: ahí viven la viñeta, las rayas
 * y las comillas tipográficas. Esta tabla pone cada una en su byte real
 * y translitera lo que WinAnsi no tiene; lo demás desconocido sale «?»
 * (jamás un byte basura). */
const WINANSI = {
    '\u2022': '\x95', '\u2013': '\x96', '\u2014': '\x97',
    '\u2018': '\x91', '\u2019': '\x92', '\u201C': '\x93', '\u201D': '\x94',
    '\u2026': '\x85', '\u20AC': '\x80', '\u2122': '\x99',
    '\u201A': '\x82', '\u201E': '\x84', '\u2039': '\x8B', '\u203A': '\x9B',
    '\u0160': '\x8A', '\u0161': '\x9A', '\u017D': '\x8E', '\u017E': '\x9E',
    '\u0152': '\x8C', '\u0153': '\x9C', '\u0178': '\x9F', '\u0192': '\x83',
    '\u02C6': '\x88', '\u02DC': '\x98', '\u2020': '\x86', '\u2021': '\x87',
    '\u2030': '\x89', '\u00A0': ' ', '\u2212': '-', '\u2010': '-', '\u2011': '-'
};

function aWinAnsi(t) {
    let salida = '';
    for (const ch of String(t)) {
        if (ch.charCodeAt(0) <= 0xFF && !(ch.charCodeAt(0) >= 0x80 && ch.charCodeAt(0) <= 0x9F)) {
            salida += ch;
        } else {
            salida += WINANSI[ch] !== undefined ? WINANSI[ch] : '?';
        }
    }
    return salida;
}

function escTexto(t) {
    return aWinAnsi(t).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

/**
 * bloques → [{ paginas: [ [ {x, y, tam, fuente, texto} ] ] }]
 * fuente: 'F1' normal, 'F2' negrita (títulos).
 */
function maquetar(bloques) {
    const paginas = [[]];
    let y = PAG_ALTO - MARGEN;

    const bajar = (alto) => {
        y -= alto;
        if (y < MARGEN) { paginas.push([]); y = PAG_ALTO - MARGEN - alto; }
    };
    const poner = (texto, tam, fuente, sangria) => {
        for (const linea of quebrar(texto, tam, ANCHO_UTIL - sangria)) {
            bajar(tam * 1.45);
            paginas[paginas.length - 1].push({
                x: MARGEN + sangria, y, tam, fuente, texto: linea
            });
        }
    };

    let n = 0;   // contador de lista numerada en curso
    for (const b of bloques) {
        if (b.tipo === 'imagen') continue;   // las fotos son de las diapositivas
        if (b.tipo === 'grafico') {          // en PDF el gráfico va como lista
            n = 0;
            if (b.texto) { bajar(6); poner(b.texto, 12, 'F2', 0); bajar(3); }
            for (const d of (b.datos || [])) {
                poner('\u2022 ' + d.etiqueta + ': ' + d.valor, 11, 'F1', 14);
            }
            continue;
        }
        if (b.tipo !== 'numero') n = 0;
        switch (b.tipo) {
            case 'titulo': poner(b.texto, 19, 'F2', 0); bajar(8); break;
            case 'seccion': bajar(10); poner(b.texto, 14, 'F2', 0); bajar(4); break;
            case 'sub': bajar(6); poner(b.texto, 12, 'F2', 0); bajar(3); break;
            case 'vineta': poner('\u2022 ' + b.texto, 11, 'F1', 14); break;
            case 'numero': n++; poner(n + '. ' + b.texto, 11, 'F1', 14); break;
            default: poner(b.texto, 11, 'F1', 0); bajar(5);
        }
    }
    return paginas;
}

/* ------------------------------------------------------------------ */
/* Ensamblado del archivo                                              */
/* ------------------------------------------------------------------ */

/** bloques → Buffer PDF (latin1 = WinAnsi para los acentos). */
function generar(bloques) {
    const paginas = maquetar(bloques);

    // Objetos: 1 catálogo, 2 árbol de páginas, 3 F1, 4 F2, luego por página
    // (página, contenido). Los offsets se calculan al ensamblar.
    const objetos = [];
    const idPaginas = [];
    const primeraPagina = 5;
    paginas.forEach((_, i) => idPaginas.push(primeraPagina + i * 2));

    objetos[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    objetos[2] = '<< /Type /Pages /Count ' + paginas.length +
        ' /Kids [' + idPaginas.map((id) => id + ' 0 R').join(' ') + '] >>';
    objetos[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
    objetos[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';

    paginas.forEach((lineas, i) => {
        const idPag = primeraPagina + i * 2;
        const idCont = idPag + 1;
        let flujo = '';
        for (const l of lineas) {
            flujo += 'BT /' + l.fuente + ' ' + l.tam + ' Tf ' +
                l.x.toFixed(2) + ' ' + l.y.toFixed(2) + ' Td (' + escTexto(l.texto) + ') Tj ET\n';
        }
        objetos[idPag] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' +
            PAG_ANCHO + ' ' + PAG_ALTO + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> ' +
            '/Contents ' + idCont + ' 0 R >>';
        objetos[idCont] = '<< /Length ' + Buffer.byteLength(flujo, 'latin1') + ' >>\nstream\n' + flujo + 'endstream';
    });

    let cuerpo = '%PDF-1.4\n%\u00E1\u00E9\u00ED\u00F3\n';   // marca binaria con acentos
    const offsets = [0];
    for (let id = 1; id < objetos.length; id++) {
        offsets[id] = Buffer.byteLength(cuerpo, 'latin1');
        cuerpo += id + ' 0 obj\n' + objetos[id] + '\nendobj\n';
    }
    const inicioXref = Buffer.byteLength(cuerpo, 'latin1');
    let xref = 'xref\n0 ' + objetos.length + '\n0000000000 65535 f \n';
    for (let id = 1; id < objetos.length; id++) {
        xref += String(offsets[id]).padStart(10, '0') + ' 00000 n \n';
    }
    cuerpo += xref +
        'trailer\n<< /Size ' + objetos.length + ' /Root 1 0 R >>\n' +
        'startxref\n' + inicioXref + '\n%%EOF\n';

    return Buffer.from(cuerpo, 'latin1');
}

module.exports = { generar, quebrar, medir, maquetar, escTexto, aWinAnsi };
