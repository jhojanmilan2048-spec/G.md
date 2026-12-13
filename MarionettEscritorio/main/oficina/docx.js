/**
 * E13a — FÁBRICA DE .DOCX sin dependencias: OOXML escrito a mano.
 *
 * Recibe la ESTRUCTURA neutra de la Oficinista (bloques titulo/seccion/
 * sub/parrafo/vineta/numero, cada uno con sus `runs` de negrita/cursiva)
 * y devuelve el Buffer de un .docx que Word/LibreOffice abren sin chistar:
 *  - Estilos de verdad (Título, heading 1, heading 2): el panel de
 *    navegación de Word funciona, no es texto gordo disfrazado.
 *  - Viñetas y numeración de verdad (numbering.xml); cada lista numerada
 *    REINICIA en 1 (startOverride por grupo, no un contador global).
 *  - Página A4, todo texto escapado: `&<>"'` jamás rompen el XML.
 */
'use strict';

const zip = require('./zip');

function esc(t) {
    return String(t)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

/* ------------------------------------------------------------------ */
/* Partes fijas del paquete                                            */
/* ------------------------------------------------------------------ */

const CONTENT_TYPES =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
    '<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>' +
    '</Types>';

const RELS_RAIZ =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
    '</Relationships>';

const RELS_DOC =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>' +
    '</Relationships>';

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';

const ESTILOS =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:styles ' + W + '>' +
    '<w:docDefaults><w:rPrDefault><w:rPr>' +
    '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/><w:lang w:val="es-PE"/>' +
    '</w:rPr></w:rPrDefault></w:docDefaults>' +
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/>' +
    '<w:pPr><w:spacing w:after="160" w:line="276" w:lineRule="auto"/></w:pPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Titulo"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:qFormat/>' +
    '<w:pPr><w:spacing w:after="240"/></w:pPr><w:rPr><w:b/><w:sz w:val="48"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Titulo1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:qFormat/>' +
    '<w:pPr><w:spacing w:before="280" w:after="160"/><w:outlineLvl w:val="0"/></w:pPr>' +
    '<w:rPr><w:b/><w:sz w:val="30"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Titulo2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:qFormat/>' +
    '<w:pPr><w:spacing w:before="200" w:after="120"/><w:outlineLvl w:val="1"/></w:pPr>' +
    '<w:rPr><w:b/><w:sz w:val="26"/></w:rPr></w:style>' +
    '</w:styles>';

/* numbering.xml: la viñeta es el abstracto 1, el decimal el abstracto 2.
 * Cada lista numerada del documento recibe SU numId con startOverride=1:
 * dos listas en el mismo doc no se contaminan los números. */
function numberingXml(cuantasListasNumeradas) {
    let nums = '<w:num w:numId="1"><w:abstractNumId w:val="1"/></w:num>';
    for (let k = 0; k < cuantasListasNumeradas; k++) {
        nums += '<w:num w:numId="' + (101 + k) + '"><w:abstractNumId w:val="2"/>' +
            '<w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>';
    }
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<w:numbering ' + W + '>' +
        '<w:abstractNum w:abstractNumId="1"><w:lvl w:ilvl="0"><w:start w:val="1"/>' +
        '<w:numFmt w:val="bullet"/><w:lvlText w:val="\u2022"/><w:lvlJc w:val="left"/>' +
        '<w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum>' +
        '<w:abstractNum w:abstractNumId="2"><w:lvl w:ilvl="0"><w:start w:val="1"/>' +
        '<w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:lvlJc w:val="left"/>' +
        '<w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum>' +
        nums + '</w:numbering>';
}

/* ------------------------------------------------------------------ */
/* Cuerpo                                                              */
/* ------------------------------------------------------------------ */

function runsXml(runs) {
    return runs.map((r) => {
        let pr = '';
        if (r.b || r.i) {
            pr = '<w:rPr>' + (r.b ? '<w:b/>' : '') + (r.i ? '<w:i/>' : '') + '</w:rPr>';
        }
        return '<w:r>' + pr + '<w:t xml:space="preserve">' + esc(r.t) + '</w:t></w:r>';
    }).join('');
}

function parrafo(pPr, runs) {
    return '<w:p>' + (pPr ? '<w:pPr>' + pPr + '</w:pPr>' : '') + runsXml(runs) + '</w:p>';
}

/**
 * bloques: [{ tipo, texto, runs }] → Buffer .docx.
 * tipo ∈ titulo | seccion | sub | parrafo | vineta | numero.
 */
function generar(bloques) {
    let cuerpo = '';
    let listaNum = 0;        // cuántas listas numeradas van
    let dentroDeNum = false; // ¿el bloque anterior era «numero»?

    for (const b of bloques) {
        if (b.tipo === 'imagen') continue;   // las fotos son de las diapositivas
        if (b.tipo === 'grafico') {          // en Word el gráfico va como lista
            dentroDeNum = false;
            if (b.texto) cuerpo += parrafo('<w:pStyle w:val="Titulo2"/>', [{ t: b.texto }]);
            for (const d of (b.datos || [])) {
                cuerpo += parrafo('<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>',
                    [{ t: d.etiqueta + ': ' }, { t: String(d.valor), b: true }]);
            }
            continue;
        }
        const runs = (b.runs && b.runs.length) ? b.runs : [{ t: b.texto }];
        if (b.tipo === 'numero') {
            if (!dentroDeNum) { listaNum++; dentroDeNum = true; }
        } else {
            dentroDeNum = false;
        }
        switch (b.tipo) {
            case 'titulo': cuerpo += parrafo('<w:pStyle w:val="Titulo"/>', runs); break;
            case 'seccion': cuerpo += parrafo('<w:pStyle w:val="Titulo1"/>', runs); break;
            case 'sub': cuerpo += parrafo('<w:pStyle w:val="Titulo2"/>', runs); break;
            case 'vineta':
                cuerpo += parrafo('<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>', runs);
                break;
            case 'numero':
                cuerpo += parrafo('<w:numPr><w:ilvl w:val="0"/><w:numId w:val="' + (100 + listaNum) + '"/></w:numPr>', runs);
                break;
            default: cuerpo += parrafo('', runs);
        }
    }

    const documento =
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<w:document ' + W + '><w:body>' + cuerpo +
        '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>' +            // A4
        '<w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/>' + // 2 cm
        '</w:sectPr></w:body></w:document>';

    return zip.empaquetar([
        { nombre: '[Content_Types].xml', datos: CONTENT_TYPES },
        { nombre: '_rels/.rels', datos: RELS_RAIZ },
        { nombre: 'word/_rels/document.xml.rels', datos: RELS_DOC },
        { nombre: 'word/document.xml', datos: documento },
        { nombre: 'word/styles.xml', datos: ESTILOS },
        { nombre: 'word/numbering.xml', datos: numberingXml(listaNum) }
    ]);
}

module.exports = { generar, esc };
