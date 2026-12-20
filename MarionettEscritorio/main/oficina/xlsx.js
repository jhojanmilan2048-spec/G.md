/**
 * La fábrica de EXCEL (.xlsx) de la Oficinista — E13c.
 * OOXML SpreadsheetML a mano, cero dependencias, mismo zip.js de siempre.
 *
 * Entra un LIBRO ya parseado:
 *   { titulo, hojas: [{ nombre, columnas: ['A','B'], filas: [['x', 12.5]] }] }
 * y sale el Buffer del .xlsx con la marca de la casa:
 *   - fila de encabezado noche (fondo 16262F, letra clara, negrita),
 *   - cebra suave en las filas pares para leer de corrido,
 *   - números DE VERDAD (celdas numéricas, miles con coma al estilo Excel),
 *   - anchos de columna a medida del contenido,
 *   - encabezado CONGELADO y autofiltro listo para ordenar.
 */
'use strict';

const zip = require('./zip');

/* --- escape XML (textos SIEMPRE escapados) --- */
function esc(t) {
    return String(t)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

/** ¿La celda es un número? (punto o coma decimal; sin unidades pegadas). */
function esNumero(v) {
    return typeof v === 'number' ? Number.isFinite(v)
        : /^-?\d+(?:[.,]\d+)?$/.test(String(v).trim());
}

function aNumero(v) {
    return typeof v === 'number' ? v : Number(String(v).trim().replace(',', '.'));
}

/* --- fórmulas (E13c2): SOLO una lista blanca entra al archivo --- */

/* La tabulista escribe en inglés, pero si el cerebro se le escapa en
 * español, se traduce en vez de botar la fórmula. */
const FUNCIONES = { SUM: 'SUM', SUMA: 'SUM', AVERAGE: 'AVERAGE', PROMEDIO: 'AVERAGE',
    MAX: 'MAX', MIN: 'MIN', COUNT: 'COUNT', CONTAR: 'COUNT', MEDIAN: 'MEDIAN', MEDIANA: 'MEDIAN' };

const RE_FORMULA = /^=\s*([A-ZÁÉÍÓÚ]+)\s*\(\s*([A-Z]{1,2}\d{1,4})\s*:\s*([A-Z]{1,2}\d{1,4})\s*\)\s*$/i;

/**
 * «=SUM(B2:B11)» → { f: 'SUM(B2:B11)', decimal } o null si no es una
 * fórmula de la lista blanca (función conocida sobre UN rango). Lo que
 * no pase la valla se escribe como texto literal: jamás ejecuta nada.
 */
function leerFormula(v) {
    const m = RE_FORMULA.exec(String(v || '').trim());
    if (!m) return null;
    const fn = FUNCIONES[m[1].toUpperCase().replace(/[ÁÉÍÓÚ]/g, (c) => 'AEIOU'['ÁÉÍÓÚ'.indexOf(c)])];
    if (!fn) return null;
    return { f: fn + '(' + m[2].toUpperCase() + ':' + m[3].toUpperCase() + ')', decimal: fn === 'AVERAGE' || fn === 'MEDIAN' };
}

/** Nombre de hoja legal para Excel: sin []:*?/\ y máximo 31 caracteres. */
function nombreHoja(n, i) {
    const limpio = String(n || '').replace(/[[\]:*?/\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 31);
    return limpio || 'Hoja' + (i + 1);
}

/** Columna 0-based → letra de Excel (0→A, 25→Z, 26→AA…). */
function letraCol(i) {
    // ADVERSARIAL/UNIVERSAL: con Infinity el piso n/26 no baja NUNCA →
    // bucle infinito → OOM y la app colgada. Tope real de Excel:16384
    // columnas (índice0..16383). Fuera de rango o no finito → ''.
    const idx = Number(i);
    if (!Number.isFinite(idx) || idx < 0 || idx > 16383) return '';
    let s = '';
    for (let n = Math.floor(idx); n >= 0; n = Math.floor(n / 26) - 1) {
        s = String.fromCharCode(65 + (n % 26)) + s;
    }
    return s;
}

/* ------------------------------------------------------------------ */
/* Estilos (índices fijos, documentados aquí mismo)                    */
/*   0 normal · 1 ENCABEZADO · 2 texto · 3 entero · 4 decimal          */
/*   5 texto cebra · 6 entero cebra · 7 decimal cebra                  */
/*   8 texto TOTAL · 9 entero TOTAL · 10 decimal TOTAL (fila con       */
/*   fórmulas: negrita y filete doble de oro arriba)                   */
/* ------------------------------------------------------------------ */
const ESTILOS =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<numFmts count="2">' +
    '<numFmt numFmtId="164" formatCode="#,##0"/>' +
    '<numFmt numFmtId="165" formatCode="#,##0.00"/>' +
    '</numFmts>' +
    '<fonts count="3">' +
    '<font><sz val="11"/><name val="Calibri"/><color rgb="FF1A2630"/></font>' +
    '<font><b/><sz val="11"/><name val="Calibri"/><color rgb="FFF6F8F9"/></font>' +
    '<font><b/><sz val="11"/><name val="Calibri"/><color rgb="FF1A2630"/></font>' +
    '</fonts>' +
    '<fills count="4">' +
    '<fill><patternFill patternType="none"/></fill>' +
    '<fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FF16262F"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFEFF3F6"/></patternFill></fill>' +
    '</fills>' +
    '<borders count="3">' +
    '<border><left/><right/><top/><bottom/><diagonal/></border>' +
    '<border><left/><right/><top/><bottom style="thin"><color rgb="FFD4DCE2"/></bottom><diagonal/></border>' +
    '<border><left/><right/><top style="double"><color rgb="FFC9A961"/></top><bottom/><diagonal/></border>' +
    '</borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="8">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>' +
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" applyFont="1" applyFill="1" applyAlignment="1">' +
    '<alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" applyBorder="1"/>' +
    '<xf numFmtId="164" fontId="0" fillId="0" borderId="1" applyNumberFormat="1" applyBorder="1"/>' +
    '<xf numFmtId="165" fontId="0" fillId="0" borderId="1" applyNumberFormat="1" applyBorder="1"/>' +
    '<xf numFmtId="0" fontId="0" fillId="3" borderId="1" applyFill="1" applyBorder="1"/>' +
    '<xf numFmtId="164" fontId="0" fillId="3" borderId="1" applyNumberFormat="1" applyFill="1" applyBorder="1"/>' +
    '<xf numFmtId="165" fontId="0" fillId="3" borderId="1" applyNumberFormat="1" applyFill="1" applyBorder="1"/>' +
    '<xf numFmtId="0" fontId="2" fillId="0" borderId="2" applyFont="1" applyBorder="1"/>' +
    '<xf numFmtId="164" fontId="2" fillId="0" borderId="2" applyNumberFormat="1" applyFont="1" applyBorder="1"/>' +
    '<xf numFmtId="165" fontId="2" fillId="0" borderId="2" applyNumberFormat="1" applyFont="1" applyBorder="1"/>' +
    '</cellXfs>' +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
    '</styleSheet>';

/* ------------------------------------------------------------------ */
/* Hoja                                                                */
/* ------------------------------------------------------------------ */

/** Estilo de una celda según tipo, decimales y cebra. */
function estiloCelda(v, cebra) {
    if (!esNumero(v)) return cebra ? 5 : 2;
    const dec = /[.,]\d+$/.test(String(v).trim()) || (typeof v === 'number' && !Number.isInteger(v));
    return (dec ? 4 : 3) + (cebra ? 3 : 0);
}

function hojaXml(hoja) {
    const columnas = hoja.columnas || [];
    const filas = hoja.filas || [];
    const nCols = Math.max(columnas.length, ...filas.map((f) => f.length), 1);

    // Anchos a medida: el contenido manda (entre 10 y 45 caracteres).
    let cols = '<cols>';
    for (let c = 0; c < nCols; c++) {
        let mayor = String(columnas[c] || '').length;
        for (const f of filas) mayor = Math.max(mayor, String(f[c] == null ? '' : f[c]).length);
        const ancho = Math.min(Math.max(mayor + 3, 10), 45);
        cols += '<col min="' + (c + 1) + '" max="' + (c + 1) + '" width="' + ancho + '" customWidth="1"/>';
    }
    cols += '</cols>';

    let sheetData = '<sheetData>';
    sheetData += '<row r="1" ht="24" customHeight="1">';
    for (let c = 0; c < nCols; c++) {
        sheetData += '<c r="' + letraCol(c) + '1" t="inlineStr" s="1"><is><t>' +
            esc(columnas[c] || '') + '</t></is></c>';
    }
    sheetData += '</row>';
    filas.forEach((f, i) => {
        const r = i + 2;
        const cebra = i % 2 === 1;
        // Una fila con fórmulas es una fila de TOTALES: entera en negrita
        // con su filete doble de oro, al estilo contable.
        const esTotal = f.some((v) => leerFormula(v));
        sheetData += '<row r="' + r + '">';
        for (let c = 0; c < nCols; c++) {
            const v = f[c] == null ? '' : f[c];
            const ref = letraCol(c) + r;
            const formula = leerFormula(v);
            if (formula) {
                sheetData += '<c r="' + ref + '" s="' + (formula.decimal ? 10 : 9) + '"><f>' +
                    esc(formula.f) + '</f></c>';
            } else if (esNumero(v)) {
                sheetData += '<c r="' + ref + '" s="' + (esTotal ? (estiloCelda(v, false) + 6) : estiloCelda(v, cebra)) + '"><v>' + aNumero(v) + '</v></c>';
            } else {
                sheetData += '<c r="' + ref + '" t="inlineStr" s="' + (esTotal ? 8 : estiloCelda(v, cebra)) + '"><is><t>' + esc(v) + '</t></is></c>';
            }
        }
        sheetData += '</row>';
    });
    sheetData += '</sheetData>';

    const rango = 'A1:' + letraCol(nCols - 1) + (filas.length + 1);
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        '<dimension ref="' + rango + '"/>' +
        '<sheetViews><sheetView workbookViewId="0">' +
        '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' +
        '</sheetView></sheetViews>' +
        '<sheetFormatPr defaultRowHeight="16"/>' +
        cols + sheetData +
        '<autoFilter ref="' + rango + '"/>' +
        '</worksheet>';
}

/* ------------------------------------------------------------------ */
/* Libro completo                                                      */
/* ------------------------------------------------------------------ */

function generar(libro) {
    const hojas = (libro.hojas && libro.hojas.length ? libro.hojas : [{ nombre: 'Datos', columnas: [], filas: [] }])
        .slice(0, 12);

    let tipos = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>';
    let workbook = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>';
    let relsWb = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rIdEstilos" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>';
    const entradas = [];

    hojas.forEach((h, i) => {
        const n = i + 1;
        tipos += '<Override PartName="/xl/worksheets/sheet' + n + '.xml" ' +
            'ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
        workbook += '<sheet name="' + esc(nombreHoja(h.nombre, i)) + '" sheetId="' + n + '" r:id="rIdHoja' + n + '"/>';
        relsWb += '<Relationship Id="rIdHoja' + n + '" ' +
            'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" ' +
            'Target="worksheets/sheet' + n + '.xml"/>';
        entradas.push({ nombre: 'xl/worksheets/sheet' + n + '.xml', datos: hojaXml(h) });
    });
    tipos += '</Types>';
    // fullCalcOnLoad: Excel calcula las fórmulas al abrir (nosotros solo
    // escribimos la receta, jamás un resultado inventado).
    workbook += '</sheets><calcPr fullCalcOnLoad="1"/></workbook>';
    relsWb += '</Relationships>';

    const relsRaiz = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        '</Relationships>';

    return zip.empaquetar([
        { nombre: '[Content_Types].xml', datos: tipos },
        { nombre: '_rels/.rels', datos: relsRaiz },
        { nombre: 'xl/workbook.xml', datos: workbook },
        { nombre: 'xl/_rels/workbook.xml.rels', datos: relsWb },
        { nombre: 'xl/styles.xml', datos: ESTILOS },
        ...entradas
    ]);
}

module.exports = { generar, esNumero, aNumero, nombreHoja, letraCol, estiloCelda, leerFormula };
