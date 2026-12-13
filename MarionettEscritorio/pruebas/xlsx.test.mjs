/**
 * Pruebas de la fábrica de EXCEL (E13c): parser del libro, generador
 * OOXML (estilos, celdas numéricas, congelado, autofiltro, anchos) y el
 * flujo completo «hazme un excel sobre…» con guardia de tema.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const xlsx = require('../main/oficina/xlsx');
const ofi = require('../main/oficina/oficinista');

/* mini-lector de zip (igual al de pptx.test) */
function desarmarZip(buf) {
    const entradas = new Map();
    let p = 0;
    while (p + 4 <= buf.length && buf.readUInt32LE(p) === 0x04034b50) {
        const metodo = buf.readUInt16LE(p + 8);
        const tamComp = buf.readUInt32LE(p + 18);
        const tamNombre = buf.readUInt16LE(p + 26);
        const tamExtra = buf.readUInt16LE(p + 28);
        const nombre = buf.slice(p + 30, p + 30 + tamNombre).toString('utf8');
        const datos = buf.slice(p + 30 + tamNombre + tamExtra, p + 30 + tamNombre + tamExtra + tamComp);
        entradas.set(nombre, metodo === 8 ? zlib.inflateRawSync(datos) : datos);
        p = p + 30 + tamNombre + tamExtra + tamComp;
    }
    return entradas;
}

const LIBRO_TEXTO = [
    '# Volcanes del Perú',
    '',
    '## Hoja: Volcanes',
    '| Volcán | Región | Altura (m) | Última erupción |',
    '|---|---|---|---|',
    '| Misti | Arequipa | 5822 | 1985 |',
    '| Ubinas | Moquegua | 5672 | 2019 |',
    '| Sabancaya | Arequipa | 5976 | 2024 |',
    '',
    '## Hoja: Datos clave',
    '| Indicador | Valor |',
    '| Volcanes activos | 16 |',
    '| Altura promedio (m) | 5823.5 |'
].join('\n');

/* ------------------------------------------------------------------ */
/* Parser                                                              */
/* ------------------------------------------------------------------ */

test('parsearLibro: título, dos hojas, separador markdown fuera', () => {
    const l = ofi.parsearLibro(LIBRO_TEXTO);
    assert.equal(l.titulo, 'Volcanes del Perú');
    assert.equal(l.hojas.length, 2);
    assert.deepEqual(l.hojas[0].columnas, ['Volcán', 'Región', 'Altura (m)', 'Última erupción']);
    assert.equal(l.hojas[0].filas.length, 3);
    assert.deepEqual(l.hojas[1].filas[1], ['Altura promedio (m)', '5823.5']);
});

test('parsearLibro: tabla sin «## Hoja:» cae en «Datos»; hoja sin filas se bota', () => {
    const l = ofi.parsearLibro('# T\n| A | B |\n| 1 | 2 |\n## Hoja: Vacía\n| X |');
    assert.equal(l.hojas.length, 1);
    assert.equal(l.hojas[0].nombre, 'Datos');
});

/* ------------------------------------------------------------------ */
/* Generador                                                           */
/* ------------------------------------------------------------------ */

test('xlsx.generar: paquete OOXML completo con una parte por hoja', () => {
    const e = desarmarZip(xlsx.generar(ofi.parsearLibro(LIBRO_TEXTO)));
    for (const parte of ['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml',
        'xl/_rels/workbook.xml.rels', 'xl/styles.xml',
        'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml']) {
        assert.ok(e.has(parte), 'falta ' + parte);
    }
    const wb = e.get('xl/workbook.xml').toString('utf8');
    assert.ok(wb.includes('name="Volcanes"') && wb.includes('name="Datos clave"'));
});

test('xlsx: números como celdas numéricas (coma→punto), textos inline', () => {
    const s = desarmarZip(xlsx.generar(ofi.parsearLibro(LIBRO_TEXTO)))
        .get('xl/worksheets/sheet1.xml').toString('utf8');
    assert.ok(s.includes('<c r="C2" s="3"><v>5822</v></c>'), 'altura = número entero');
    assert.ok(s.includes('t="inlineStr"') && s.includes('<t>Misti</t>'), 'texto inline');
    const s2 = desarmarZip(xlsx.generar(ofi.parsearLibro(LIBRO_TEXTO)))
        .get('xl/worksheets/sheet2.xml').toString('utf8');
    assert.ok(s2.includes('<v>5823.5</v>'), 'decimal de verdad');
    assert.ok(/r="B3" s="7"/.test(s2), 'decimal con formato #,##0.00 (variante cebra)');
});

test('xlsx: encabezado noche + congelado + autofiltro + anchos a medida', () => {
    const s = desarmarZip(xlsx.generar(ofi.parsearLibro(LIBRO_TEXTO)))
        .get('xl/worksheets/sheet1.xml').toString('utf8');
    assert.ok(s.includes('<c r="A1" t="inlineStr" s="1">'), 'encabezado con estilo 1');
    assert.ok(s.includes('ySplit="1"') && s.includes('state="frozen"'), 'primera fila congelada');
    assert.ok(s.includes('<autoFilter ref="A1:D4"/>'), 'autofiltro sobre el rango real');
    assert.ok(/width="\d+" customWidth="1"/.test(s), 'anchos a medida');
    const estilos = desarmarZip(xlsx.generar(ofi.parsearLibro(LIBRO_TEXTO)))
        .get('xl/styles.xml').toString('utf8');
    assert.ok(estilos.includes('FF16262F'), 'fondo noche de la casa en el encabezado');
});

test('xlsx: cebra en filas pares (estilos 5-7)', () => {
    const s = desarmarZip(xlsx.generar(ofi.parsearLibro(LIBRO_TEXTO)))
        .get('xl/worksheets/sheet1.xml').toString('utf8');
    assert.ok(/r="A3" t="inlineStr" s="5"/.test(s), 'fila 3 (índice 1) va en cebra');
    assert.ok(/r="C3" s="6"/.test(s), 'número en cebra');
});

/* ------------------------------------------------------------------ */
/* Fórmulas (E13c2): lista blanca o nada                               */
/* ------------------------------------------------------------------ */

test('leerFormula: lista blanca, traducción del español, basura fuera', () => {
    assert.deepEqual(xlsx.leerFormula('=SUM(B2:B11)'), { f: 'SUM(B2:B11)', decimal: false });
    assert.deepEqual(xlsx.leerFormula('= suma( b2 : b11 )'), { f: 'SUM(B2:B11)', decimal: false });
    assert.deepEqual(xlsx.leerFormula('=PROMEDIO(C2:C9)'), { f: 'AVERAGE(C2:C9)', decimal: true });
    for (const mala of ['=HACK(A1:A2)', '=SUM(A1)', '=1+1', '=SUM(A1:B2)+1', 'SUM(B2:B4)', '=CONCAT(A1:A2)']) {
        assert.equal(xlsx.leerFormula(mala), null, mala + ' debía quedar fuera');
    }
});

test('xlsx: la fila de totales lleva <f>, negrita y filete doble de oro', () => {
    const libro = ofi.parsearLibro(
        '# T\n## Hoja: H\n| País | PIB |\n| A | 100 |\n| B | 50 |\n| Total | =SUM(B2:B3) |');
    const e = desarmarZip(xlsx.generar(libro));
    const s = e.get('xl/worksheets/sheet1.xml').toString('utf8');
    assert.ok(s.includes('<c r="B4" s="9"><f>SUM(B2:B3)</f></c>'), 'fórmula sin <v>: Excel la calcula');
    assert.ok(s.includes('<c r="A4" t="inlineStr" s="8">'), 'el rótulo «Total» también va de total');
    assert.ok(e.get('xl/styles.xml').toString('utf8').includes('<top style="double"><color rgb="FFC9A961"/>'),
        'filete doble de oro');
    assert.ok(e.get('xl/workbook.xml').toString('utf8').includes('fullCalcOnLoad="1"'),
        'Excel recalcula al abrir');
});

test('xlsx: una fórmula fuera de la lista blanca se escribe como texto inofensivo', () => {
    const libro = ofi.parsearLibro('# T\n## Hoja: H\n| A | B |\n| x | =HACK(A1:A9) |');
    const s = desarmarZip(xlsx.generar(libro)).get('xl/worksheets/sheet1.xml').toString('utf8');
    assert.ok(!s.includes('<f>'), 'ni una fórmula ejecutable');
    assert.ok(s.includes('<t>=HACK(A1:A9)</t>'), 'queda como texto literal');
});

test('nombreHoja: caracteres ilegales fuera y tope de 31', () => {
    assert.equal(xlsx.nombreHoja('Ventas: [2026] *todo*', 0), 'Ventas 2026 todo');
    assert.equal(xlsx.nombreHoja('', 2), 'Hoja3');
    assert.equal(xlsx.nombreHoja('x'.repeat(40), 0).length, 31);
});

test('letraCol: A, Z, AA, AZ', () => {
    assert.deepEqual([0, 25, 26, 51].map(xlsx.letraCol), ['A', 'Z', 'AA', 'AZ']);
});

/* ------------------------------------------------------------------ */
/* Flujo completo                                                      */
/* ------------------------------------------------------------------ */

function ioExcel(respuestas) {
    const escritos = new Map();
    const avisos = [];
    const sistemas = [];
    let vez = 0;
    return {
        escritos, avisos, sistemas,
        io: {
            consultar: async (sistema, prompt) => {
                sistemas.push(sistema);
                const r = respuestas[Math.min(vez++, respuestas.length - 1)];
                return { ok: true, texto: typeof r === 'function' ? r(prompt) : r };
            },
            ultimaRespuesta: () => null,
            carpetaSalida: () => path.join('C:', 'Docs', 'Marionett'),
            existe: (r) => escritos.has(r),
            escribir: (r, b) => escritos.set(r, b),
            leer: () => null,
            avisar: (t) => avisos.push(t)
        }
    };
}

test('flujo: «hazme un excel sobre…» → .xlsx escrito y aviso con hojas y filas', async () => {
    const f = ioExcel([LIBRO_TEXTO.replace('Volcanes del Perú', 'Los Volcanes del Perú')]);
    const r = ofi.procesarMensaje('/tmp', {}, 'hazme un excel sobre los volcanes del perú', f.io);
    assert.ok(r.includes('Excel'));
    await ofi.esperarTarea();
    assert.equal(f.sistemas[0], ofi.SISTEMA_TABULISTA);
    const rutas = [...f.escritos.keys()];
    assert.equal(rutas.length, 1);
    assert.ok(rutas[0].endsWith('.xlsx'));
    assert.ok(f.avisos[0].includes('2 hojas, 5 filas'), f.avisos[0]);
    // El archivo escrito es un zip OOXML de verdad.
    const e = desarmarZip(f.escritos.get(rutas[0]));
    assert.ok(e.has('xl/workbook.xml'));
});

test('flujo excel: guardia de tema — desvío, reintento regañado y OJO honesto', async () => {
    const f = ioExcel([
        '# Ríos de Bolivia\n| A | B |\n| x | 1 |',
        (prompt) => {
            assert.ok(prompt.includes('se desvió del tema'));
            return '# Ríos de Bolivia\n| A | B |\n| x | 1 |';   // reincide
        }
    ]);
    ofi.procesarMensaje('/tmp', {}, 'hazme un excel sobre los rios del peru', f.io);
    await ofi.esperarTarea();
    assert.equal(f.sistemas.length, 2, 'exactamente un reintento');
    assert.ok(f.avisos[0].includes('OJO'), f.avisos[0]);
    assert.equal(f.escritos.size, 1, 'se entrega igual, avisando');
});

test('flujo: «guarda tu última respuesta en un excel» se niega con gracia', () => {
    const f = ioExcel(['']);
    const r = ofi.procesarMensaje('/tmp', {}, 'guarda tu última respuesta en un excel', f.io);
    assert.ok(r && r.includes('hazme un excel sobre'), r);
});

test('interpretar: excel, xlsx, hoja de cálculo y tabla llegan a formato xlsx', () => {
    for (const t of ['hazme un excel sobre el pib de sudamérica',
        'genera un xlsx sobre monedas', 'crea una hoja de calculo sobre clima',
        'hazme una tabla sobre los planetas']) {
        const o = ofi.interpretar(t);
        assert.ok(o && o.formato === 'xlsx', t);
    }
    // Y lo viejo sigue intacto.
    assert.equal(ofi.interpretar('hazme un word sobre gatos').formato, 'docx');
    assert.equal(ofi.interpretar('hazme una presentación sobre gatos').formato, 'pptx');
});
