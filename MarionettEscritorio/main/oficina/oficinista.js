/**
 * E13a — LA OFICINISTA: documentos Word y PDF por chat/voz.
 *
 * Filosofía de la casa:
 *  - Órdenes por regex es-PE deterministas. El LLM tiene UN poder: REDACTAR
 *    el contenido cuando se le pide un tema («hazme un word sobre X»);
 *    jamás decide rutas, nombres ni toca el disco.
 *  - Solo se CREAN archivos nuevos en la carpeta Documentos/Marionett:
 *    nunca se pisa nada (si el nombre existe: -2, -3, …).
 *  - Cero dependencias: .docx = OOXML a mano (docx.js), PDF a mano (pdf.js).
 *  - Trabajo con cerebro en SEGUNDO PLANO: el chat responde al toque y el
 *    resultado llega por burbuja (io.avisar), como la Editora.
 *  - Módulo puro: todo lo que toca el mundo entra por `io`.
 *
 * io = {
 *   consultar(sistema, prompt)  → Promise {ok, texto}   (redacción)
 *   ultimaRespuesta()           → string|null           (lo último que dije)
 *   carpetaSalida()             → ruta de Documentos/Marionett
 *   existe(ruta) / escribir(ruta, Buffer) / leer(ruta)→string|null
 *   avisar(texto)               → burbuja espontánea
 * }
 */
'use strict';

const path = require('path');
const docx = require('./docx');
const pdf = require('./pdf');
const pptx = require('./pptx');
const xlsx = require('./xlsx');

/* ------------------------------------------------------------------ */
/* Normalización con índices intactos (para extraer el tema original)  */
/* ------------------------------------------------------------------ */

const MAPA = { 'á': 'a', 'é': 'e', 'í': 'i', 'ó': 'o', 'ú': 'u', 'ü': 'u', 'ñ': 'n' };

/** Minúsculas sin tildes PERO con el mismo largo: los índices del regex
 *  sirven para recortar el texto ORIGINAL (el tema conserva sus acentos). */
function aplanar(s) {
    return String(s).toLowerCase().replace(/[áéíóúüñ]/g, (c) => MAPA[c]);
}

/* ------------------------------------------------------------------ */
/* Órdenes                                                             */
/* ------------------------------------------------------------------ */

const FORMATOS = '(word|docx|pdf|powerpoint|pptx?|presentacion|diapositivas?|excel|xlsx|hojas? de calculo|tabla)';

/** Palabra del regex → formato interno. */
function queFormato(palabra) {
    if (palabra === 'pdf') return 'pdf';
    if (palabra === 'word' || palabra === 'docx') return 'docx';
    if (palabra === 'excel' || palabra === 'xlsx' || palabra === 'tabla' ||
        /^hojas? de calculo$/.test(palabra)) return 'xlsx';
    return 'pptx';
}

const RE_CREAR = new RegExp('^(?:crea(?:me)?|haz(?:me)?|escribe(?:me)?|redacta(?:me)?|genera(?:me)?|arma(?:me)?)\\s+(?:un|una|unos|unas|el|la)?\\s*(?:documento|doc|archivo|informe|texto|presentacion)?\\s*(?:en\\s+)?' + FORMATOS + '\\s+(?:llamad[oa]\\s+(.+?)\\s+)?(?:sobre|acerca de|del tema|de)\\s+(.+)$', 'd');

const RE_GUARDAR = new RegExp('^(?:guarda|exporta|pon|convierte)\\s+(?:esto|eso|tu (?:ultima|última) respuesta|lo (?:ultimo|último)(?: que dijiste)?)\\s+(?:en|como|a)\\s+(?:un|una|unas)?\\s*(?:documento|archivo)?\\s*' + FORMATOS + '(?:\\s+llamad[oa]\\s+(.+))?$', 'd');

const RE_CONVERTIR = new RegExp('^(?:convierte(?:me)?|pasa(?:me)?|transforma(?:me)?)\\s+(?:el\\s+(?:archivo|documento)\\s+)?(\\S+\\.(?:txt|md))\\s+(?:a|en)\\s+(?:un|una|unas)?\\s*(?:documento|archivo)?\\s*' + FORMATOS + '$', 'd');

const RE_AYUDA = /^(?:¿?\s*que sabes escribir\s*\??|¿?\s*que documentos sabes hacer\s*\??)$/;

const AYUDA = [
    'Sé fabricar documentos Word (.docx), PDF, presentaciones PowerPoint (.pptx) y libros de Excel (.xlsx), cien por ciento aquí, sin nubes:',
    '  «hazme un word sobre <tema>» — lo redacto yo y te lo dejo listo',
    '  «hazme un pdf llamado <nombre> sobre <tema>»',
    '  «hazme una presentación sobre <tema>» — con portada y diapositivas',
    '  «hazme un excel sobre <tema>» — tabla con datos reales, lista para ordenar',
    '  «guarda tu última respuesta en un word» (o pdf, o powerpoint)',
    '  «convierte notas.txt a pdf» (también .md, a word, pdf o powerpoint)',
    'Todo cae en tu carpeta Documentos\\Marionett; jamás piso un archivo tuyo.'
].join('\n');

/**
 * Texto llano → orden o null. Los regex corren sobre la versión APLANADA
 * (minúsculas sin tildes) pero el tema/nombre se recorta del ORIGINAL.
 */
function interpretar(texto) {
    const original = String(texto || '').trim().replace(/[.!?¡¿]+$/, '').trim();
    const llano = aplanar(original);

    if (RE_AYUDA.test(llano)) return { tipo: 'ayuda' };

    let m = RE_CREAR.exec(llano);
    if (m) {
        return {
            tipo: 'crear',
            formato: queFormato(m[1]),
            nombre: m.indices[2] ? original.slice(m.indices[2][0], m.indices[2][1]).trim() : null,
            tema: original.slice(m.indices[3][0], m.indices[3][1]).trim()
        };
    }
    m = RE_GUARDAR.exec(llano);
    if (m) {
        return {
            tipo: 'guardar',
            formato: queFormato(m[1]),
            nombre: m.indices[2] ? original.slice(m.indices[2][0], m.indices[2][1]).trim() : null
        };
    }
    m = RE_CONVERTIR.exec(llano);
    if (m) {
        return {
            tipo: 'convertir',
            archivo: original.slice(m.indices[1][0], m.indices[1][1]).trim(),
            formato: queFormato(m[2])
        };
    }
    return null;
}

/* ------------------------------------------------------------------ */
/* Texto → estructura (markdown-ish honesto, el único que la redactora  */
/* tiene permitido usar)                                               */
/* ------------------------------------------------------------------ */

/** «a **b** c *d*» → runs [{t}, {t,b}, {t}, {t,i}] (para Word). */
function parsearRuns(texto) {
    const runs = [];
    const re = /\*\*([^*]+)\*\*|\*([^*\n]+)\*/g;
    let ultimo = 0, m;
    while ((m = re.exec(texto)) !== null) {
        if (m.index > ultimo) runs.push({ t: texto.slice(ultimo, m.index) });
        if (m[1] !== undefined) runs.push({ t: m[1], b: true });
        else runs.push({ t: m[2], i: true });
        ultimo = m.index + m[0].length;
    }
    if (ultimo < texto.length) runs.push({ t: texto.slice(ultimo) });
    return runs.length ? runs : [{ t: texto }];
}

function sinMarcas(texto) {
    return parsearRuns(texto).map((r) => r.t).join('');
}

/**
 * Texto plano/markdown-ish → bloques [{tipo, texto, runs}].
 * # → titulo (solo el primero; los demás son secciones), ## → seccion,
 * ### → sub, -/* → viñeta, «1.» → número, resto → párrafos.
 */
function parsearEstructura(texto) {
    const bloques = [];
    let huboTitulo = false;
    let parrafo = [];

    const cerrarParrafo = () => {
        if (!parrafo.length) return;
        const t = parrafo.join(' ').trim();
        if (t) bloques.push({ tipo: 'parrafo', texto: sinMarcas(t), runs: parsearRuns(t) });
        parrafo = [];
    };

    for (const cruda of String(texto || '').split(/\r?\n/)) {
        const linea = cruda.trim();
        if (!linea) { cerrarParrafo(); continue; }
        let m;
        if ((m = /^\[imagen:\s*([^\]]+)\]$/i.exec(linea))) {
            cerrarParrafo();
            bloques.push({ tipo: 'imagen', texto: m[1].trim() });
        } else if ((m = /^\[gr[aá]fico:\s*([^\]]+)\]$/i.exec(linea))) {
            cerrarParrafo();
            const crudo = m[1];
            const barra = crudo.indexOf('|');
            const titulo = barra >= 0 ? crudo.slice(0, barra).trim() : '';
            const vistas = new Set();
            const datos = (barra >= 0 ? crudo.slice(barra + 1) : crudo)
                .split(',')
                .map((par) => {
                    const ig = par.indexOf('=');
                    if (ig < 0) return null;
                    const etiqueta = par.slice(0, ig).trim();
                    const valor = parseFloat(par.slice(ig + 1).trim());
                    return etiqueta && isFinite(valor) ? { etiqueta, valor } : null;
                })
                .filter(Boolean)
                // Saneo: fuera las etiquetas de plantilla que el cerebro a
                // veces copia tal cual, y fuera las repetidas.
                .filter((d) => {
                    const e = aplanar(d.etiqueta);
                    if (['etiqueta', 'label', 'nombre', 'categoria', 'elemento', 'item'].includes(e)) return false;
                    if (vistas.has(e)) return false;
                    vistas.add(e);
                    return true;
                });
            if (datos.length) bloques.push({ tipo: 'grafico', texto: titulo, datos });
        } else if ((m = /^#{3,}\s+(.+)$/.exec(linea))) {
            cerrarParrafo();
            bloques.push({ tipo: 'sub', texto: sinMarcas(m[1]), runs: parsearRuns(m[1]) });
        } else if ((m = /^##\s+(.+)$/.exec(linea))) {
            cerrarParrafo();
            bloques.push({ tipo: 'seccion', texto: sinMarcas(m[1]), runs: parsearRuns(m[1]) });
        } else if ((m = /^#\s+(.+)$/.exec(linea))) {
            cerrarParrafo();
            bloques.push({
                tipo: huboTitulo ? 'seccion' : 'titulo',
                texto: sinMarcas(m[1]), runs: parsearRuns(m[1])
            });
            huboTitulo = true;
        } else if ((m = /^!\s+(.+)$/.exec(linea))) {
            cerrarParrafo();
            bloques.push({ tipo: 'dato', texto: sinMarcas(m[1]) });
        } else if ((m = /^[-*•]\s+(.+)$/.exec(linea))) {
            cerrarParrafo();
            bloques.push({ tipo: 'vineta', texto: sinMarcas(m[1]), runs: parsearRuns(m[1]) });
        } else if ((m = /^\d{1,3}[.)]\s+(.+)$/.exec(linea))) {
            cerrarParrafo();
            bloques.push({ tipo: 'numero', texto: sinMarcas(m[1]), runs: parsearRuns(m[1]) });
        } else {
            parrafo.push(linea);
        }
    }
    cerrarParrafo();
    return bloques;
}

/* ------------------------------------------------------------------ */
/* Nombres de archivo                                                  */
/* ------------------------------------------------------------------ */

/** Nombre humano → nombre de archivo seguro en Windows (sin extensión). */
function nombreSeguro(nombre) {
    let n = String(nombre || '').trim()
        .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '')
        .replace(/\s+/g, ' ')
        .replace(/^[. ]+|[. ]+$/g, '')
        .slice(0, 60)
        .trim();
    return n || 'documento';
}

/** Ruta libre: si existe, -2, -3… Jamás se pisa nada. */
function rutaLibre(carpeta, base, ext, existe) {
    let ruta = path.join(carpeta, base + ext);
    let k = 2;
    while (existe(ruta)) { ruta = path.join(carpeta, base + '-' + k + ext); k++; }
    return ruta;
}

/* ------------------------------------------------------------------ */
/* Fabricación                                                         */
/* ------------------------------------------------------------------ */

const SISTEMA_REDACTORA = [
    'Eres la redactora de documentos de Marionett. Te dan un tema y escribes',
    'el documento COMPLETO en español, listo para entregar. Formato EXACTO:',
    '- Primera línea: «# Título del documento».',
    '- Secciones: «## Nombre de la sección».',
    '- Viñetas: «- texto». Listas numeradas: «1. texto».',
    '- Párrafos de texto plano separados por línea en blanco.',
    '- Negrita con **texto** solo donde aporte.',
    'PROHIBIDO: tablas, imágenes, HTML, enlaces inventados, notas tuyas.',
    'Extensión: 300 a 700 palabras, salvo que el tema pida otra cosa.',
    'Responde SOLO el documento, sin comentarios antes ni después.'
].join('\n');

const SISTEMA_GUIONISTA = [
    'Eres la guionista de diapositivas de Marionett. Te dan un tema y escribes',
    'el guion COMPLETO de una presentación en español, con RIGOR de enciclopedia.',
    'REGLAS DE CONTENIDO (las más importantes):',
    '- El tema es EXACTAMENTE el pedido: no lo estreches ni lo cambies por un',
    '  subtema (si piden «historia del mundo», NO es «historia del fútbol»).',
    '  El título debe contener el tema pedido.',
    '- Si el tema alude a una lista o categoría oficial (p. ej. «las 7 maravillas',
    '  del mundo moderno»), usa EXACTAMENTE los miembros reales de esa lista,',
    '  sin colar elementos de otras listas, y di el criterio en la introducción.',
    '- Atribuye cada lista a su autor REAL: las 7 maravillas del mundo moderno',
    '  las eligió la fundación New7Wonders por votación global (2007), NO la',
    '  UNESCO; el Patrimonio de la Humanidad de la UNESCO es otra lista.',
    '- CADA punto debe llevar un dato concreto: año, lugar, medida, autor o cifra.',
    '  PROHIBIDAS las frases de relleno tipo «ingenio humano», «hito que inspira»,',
    '  «símbolo perdurable»: si un punto no enseña un hecho, no va.',
    '- Nada de cifras inventadas: si no la sabes con certeza, no la pongas.',
    'FORMATO EXACTO:',
    '- Línea 1: «# Título de la presentación». Línea 2: «[imagen: palabras EN',
    '  INGLÉS para la foto de PORTADA, la vista más icónica del tema]».',
    '- Línea 3: UNA frase de subtítulo (texto plano, sin guion ni «#»), máximo',
    '  20 palabras, que resuma el recorrido con su dato más llamativo.',
    '- Segunda diapositiva: «## Introducción» con 3 puntos (qué se verá y criterio).',
    '- Los elementos de una serie van NUMERADOS: «## 1. Machu Picchu (Perú)»,',
    '  «## 2. Petra (Jordania)»… así cada uno sale como ficha con su número.',
    '- Cada ficha: «## Título», luego «[imagen: NOMBRE PROPIO del lugar o cosa',
    '  EN INGLÉS, 2 a 5 palabras]», luego 2 a 3 puntos «- texto» de máximo 12',
    '  palabras, y 2 o 3 líneas «! cifra — qué significa» con sus números clave',
    '  (p. ej. «! 1889 — año de su inauguración», «! 324 m — altura total»).',
    '  La cifra va ANTES de la raya y corta (máximo 12 caracteres).',
    '- Si el tema tiene cifras comparables, UNA diapositiva con',
    '  «[grafico: Título | NombreReal=numero, NombreReal=numero]» (3 a 6 pares,',
    '  punto decimal, máximo 2 puntos extra, sin [imagen]). Los nombres son',
    '  REALES y distintos entre sí: JAMÁS escribas la palabra «Etiqueta».',
    '- Última diapositiva: «## Conclusión» con 2 o 3 puntos de síntesis.',
    '- Entre 7 y 10 diapositivas. NINGUNA diapositiva vacía.',
    'PROHIBIDO: párrafos largos, tablas, HTML, notas tuyas.',
    'Responde SOLO el guion, sin comentarios antes ni después.'
].join('\n');

const SISTEMA_TABULISTA = [
    'Eres la tabulista de Marionett. Te dan un tema y entregas UN libro de',
    'Excel en español con DATOS REALES, verificables, de valor enciclopédico.',
    'REGLAS DE CONTENIDO:',
    '- El tema es EXACTAMENTE el pedido: no lo estreches ni lo cambies.',
    '  El título debe contener el tema pedido.',
    '- Cifras reales; si no sabes un valor con certeza, deja la celda vacía',
    '  — PROHIBIDO inventar números o totales.',
    '- Encabezados con su unidad cuando aplique: «Altura (m)», «PIB (USD M)».',
    '- Números con punto decimal, SIN separador de miles y SIN unidades',
    '  dentro de las celdas (la unidad vive en el encabezado).',
    'FORMATO EXACTO:',
    '- Línea 1: «# Título del libro».',
    '- Cada hoja: «## Hoja: Nombre» y debajo su tabla, una fila por línea:',
    '  «| Columna A | Columna B |» (la primera línea son los encabezados).',
    '- De 1 a 3 hojas; de 5 a 25 filas por hoja; de 2 a 8 columnas.',
    '- Si una columna numérica admite agregarse CON SENTIDO (cantidades,',
    '  dinero, poblaciones — jamás años, alturas ni posiciones), cierra la',
    '  hoja con UNA fila de totales usando fórmulas: «| Total | =SUM(B2:B11) |».',
    '  Funciones permitidas (en INGLÉS): SUM, AVERAGE, MAX, MIN, COUNT,',
    '  MEDIAN, sobre UN rango. La fila 1 es el encabezado: los datos',
    '  empiezan en la fila 2. Celdas sin fórmula en esa fila van vacías.',
    'Responde SOLO el libro, sin comentarios antes ni después.'
].join('\n');

/**
 * Texto de la tabulista → { titulo, hojas: [{nombre, columnas, filas}] }.
 * Tolerante: separadores markdown |---| se saltan, hojas sin «## Hoja:»
 * caen en «Datos», filas con menos celdas se rellenan al leer.
 */
function parsearLibro(texto) {
    const libro = { titulo: '', hojas: [] };
    let hoja = null;
    for (const cruda of String(texto || '').split(/\r?\n/)) {
        const linea = cruda.trim();
        if (!linea) continue;
        let m = /^#\s+(.+)$/.exec(linea);
        if (m && !libro.titulo) { libro.titulo = m[1].trim(); continue; }
        m = /^##\s*Hoja\s*:?\s*(.+)$/i.exec(linea);
        if (m) { hoja = { nombre: m[1].trim(), columnas: [], filas: [] }; libro.hojas.push(hoja); continue; }
        if (/^\|/.test(linea)) {
            const celdas = linea.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
            if (celdas.every((c) => /^:?-{2,}:?$/.test(c))) continue;   // separador markdown
            if (!hoja) { hoja = { nombre: 'Datos', columnas: [], filas: [] }; libro.hojas.push(hoja); }
            if (!hoja.columnas.length) hoja.columnas = celdas;
            else hoja.filas.push(celdas);
        }
    }
    libro.hojas = libro.hojas.filter((h) => h.columnas.length && h.filas.length);
    return libro;
}

const SISTEMA_ELECTORA = [
    'Eres la verificadora de fotos de Marionett. Te doy una lista de fotos',
    'requeridas; cada una trae su sujeto y sus candidatos numerados (título y',
    'descripción del archivo real). Elige para cada foto el candidato cuyo',
    'SUJETO PRINCIPAL sea exactamente el requerido: una fotografía real del',
    'lugar o cosa, no carteles ni señales, no mapas, no pinturas ni dibujos,',
    'no monumentos parecidos pero distintos, no vistas donde el sujeto salga',
    'de fondo lejano. Ante la duda, descarta: es mejor no poner foto que',
    'poner una equivocada. Si ningún candidato sirve, esa foto es null.',
    'Responde SOLO este JSON, nada más: {"elecciones":[n o null, ...]}',
    'con tantas entradas como fotos pedidas y en el mismo orden.'
].join('\n');

const SISTEMA_VIGIA = [
    'Eres la vigía de fotos de Marionett. Te enseño UNA imagen y el sujeto',
    'que debe mostrar. Contesta si la imagen muestra DE VERDAD ese sujeto',
    'como protagonista: fotografía real (no cartel, mapa, dibujo, logo ni',
    'captura de pantalla) y LIMPIA (sin marca de agua, sin texto comercial',
    'encima). Ante la duda, di que no vale.',
    'Responde SOLO este JSON, nada más: {"vale": true o false, "motivo": "..."}'
].join('\n');

/** Veredicto de la vigía → true/false, o null si vino roto (sin ojos). */
function leerVeredicto(texto) {
    const m = /\{[\s\S]*\}/.exec(String(texto || ''));
    if (!m) return null;
    try {
        const j = JSON.parse(m[0]);
        return typeof j.vale === 'boolean' ? j.vale : null;
    } catch (_e) { return null; }
}

/* --- guardia de tema: el guion no puede cambiar de tema por su cuenta --- */

/**
 * ¿El título del guion contiene TODAS las palabras significativas del tema
 * pedido? («historia del mundo» exige «historia» Y «mundo» en el título:
 * así «La Historia del Fútbol» no pasa.) Tolera singular/plural simple.
 */
function temaEnTitulo(tema, bloques) {
    const t = bloques.find((b) => b.tipo === 'titulo');
    const titulo = aplanar(t ? t.texto : '');
    const palabras = aplanar(tema).split(/[^a-z0-9]+/).filter((p) => p.length >= 4);
    if (!palabras.length) return true;
    return palabras.every((p) => titulo.includes(p) || titulo.includes(p.slice(0, -1)));
}

/**
 * Toda ficha numerada («## 3. Cricket (Deporte)») sin su [imagen] recibe una
 * automática con el nombre limpio de la ficha: nadie se queda sin foto por
 * olvido del guionista. Muta `bloques` y lo devuelve.
 */
function autoImagenes(bloques) {
    for (let i = 0; i < bloques.length; i++) {
        const b = bloques[i];
        if (b.tipo !== 'seccion' || !/^\d{1,2}[.)]\s+/.test(b.texto)) continue;
        let tiene = false;
        for (let k = i + 1; k < bloques.length &&
            bloques[k].tipo !== 'seccion' && bloques[k].tipo !== 'titulo'; k++) {
            if (bloques[k].tipo === 'imagen') { tiene = true; break; }
        }
        if (!tiene) {
            // A2: colapsa rachas antes de la regex anclada al final.
            const base = String(b.texto).replace(/\s{256,}/g, ' ').slice(0, 8192);
            const nombre = base.replace(/^\d{1,2}[.)]\s+/, '').replace(/\s*\([^)]*\)\s*$/, '').trim();
            if (nombre) { bloques.splice(i + 1, 0, { tipo: 'imagen', texto: nombre }); i++; }
        }
    }
    return bloques;
}

/* --- elección de fotos: lista negra + puntaje determinista + electora --- */

const RE_FOTO_MALA = /\b(sign|signs|signage|map|maps|logo|diagram|coat of arms|flag|stamp|poster|drawing|painting|engraving|etching|sketch|plan|chart|screenshot|cartoon|plaque|banner|icon|emblem|seal)\b/i;

/** Bota candidatos cuyo título/descripción delatan cartel, mapa, pintura… */
function filtrarCandidatos(lista) {
    return (Array.isArray(lista) ? lista : []).filter((c) =>
        c && c.url && !RE_FOTO_MALA.test(String(c.titulo || '') + ' ' + String(c.resumen || '')));
}

/** Puntaje llano: cuántas palabras (≥4 letras) del tema aparecen en el candidato. */
function elegirPorPuntaje(clave, candidatos) {
    const palabras = [...new Set(aplanar(clave).split(/[^a-z0-9]+/).filter((p) => p.length >= 4))];
    let mejor = null, mejorPuntaje = 0;
    for (const c of candidatos) {
        const texto = aplanar(String(c.titulo || '') + ' ' + String(c.resumen || ''));
        let puntaje = 0;
        for (const p of palabras) if (texto.includes(p)) puntaje++;
        if (puntaje > mejorPuntaje) { mejor = c; mejorPuntaje = puntaje; }
    }
    return mejor;   // null si ningún candidato comparte ni una palabra
}

/** Respuesta de la electora → [n|null,…] validado, o null si vino rota. */
function leerElecciones(texto, pedidos) {
    const m = /\{[\s\S]*\}/.exec(String(texto || ''));
    if (!m) return null;
    let j;
    try { j = JSON.parse(m[0]); } catch (_e) { return null; }
    const lista = j && j.elecciones;
    if (!Array.isArray(lista) || lista.length !== pedidos.length) return null;
    for (let i = 0; i < lista.length; i++) {
        const v = lista[i];
        if (v === null) continue;
        if (!Number.isInteger(v) || v < 1 || v > pedidos[i].candidatos.length) return null;
    }
    return lista;
}

/**
 * Descarga las fotos de los bloques [imagen] con VERIFICACIÓN:
 * candidatos de io.buscarFotos → lista negra → electora (LLM elige o veta,
 * con valla: índices validados) → puntaje determinista si la electora falla
 * → io.bajarFoto. Devuelve cuántas fotos quedaron incrustadas.
 */
async function conseguirFotos(bloques, io) {
    if (!io.buscarFotos || !io.bajarFoto) return 0;
    const pedidos = [];
    let tema = '';
    for (const b of bloques) {
        if (b.tipo === 'seccion' || b.tipo === 'titulo') tema = b.texto;
        else if (b.tipo === 'imagen' && pedidos.length < 8) pedidos.push({ bloque: b, tema: tema || b.texto });
    }
    if (!pedidos.length) return 0;

    await Promise.all(pedidos.map(async (p) => {
        try { p.candidatos = filtrarCandidatos(await io.buscarFotos(p.bloque.texto)).slice(0, 6); }
        catch (_e) { p.candidatos = []; }
    }));
    const conCandidatos = pedidos.filter((p) => p.candidatos.length);
    if (!conCandidatos.length) return 0;

    let elecciones = null;
    if (io.consultar) {
        try {
            const prompt = conCandidatos.map((p, i) =>
                'Foto ' + (i + 1) + ' — sujeto requerido: ' + p.tema + ' (clave: ' + p.bloque.texto + ')\n' +
                p.candidatos.map((c, k) =>
                    '  ' + (k + 1) + ') ' + c.titulo + (c.resumen ? ' — ' + c.resumen : '')).join('\n')
            ).join('\n');
            const r = await io.consultar(SISTEMA_ELECTORA, prompt);
            if (r && r.ok) elecciones = leerElecciones(r.texto, conCandidatos);
        } catch (_e) { elecciones = null; }
    }

    let logradas = 0;
    await Promise.all(conCandidatos.map(async (p, i) => {
        // Orden de prueba: la elegida de la electora primero; con VIGÍA
        // disponible, el resto de candidatos hacen cola para reintentos
        // (incluso si la electora vetó: la vigía SÍ ve la imagen y puede
        // rescatar un candidato bueno con mal título).
        const cola = [];
        if (elecciones) {
            if (elecciones[i] !== null) cola.push(p.candidatos[elecciones[i] - 1]);
            else if (!io.mirarFoto) return;   // veto sin vigía: sin foto, como siempre
        } else {
            const m = elegirPorPuntaje(p.bloque.texto + ' ' + p.tema, p.candidatos);
            if (m) cola.push(m);
        }
        if (io.mirarFoto) {
            for (const c of p.candidatos) if (!cola.includes(c)) cola.push(c);
        }
        for (const c of cola.slice(0, 3)) {
            try {
                let img = null;
                if (io.mirarFoto) {
                    // Mirada barata: la miniatura; la grande solo si aprueba.
                    const chica = (!c.miniatura || c.miniatura === c.url);
                    const mini = await io.bajarFoto(c.miniatura || c.url);
                    if (mini && mini.datos && mini.datos.length) {
                        const r = await io.mirarFoto(SISTEMA_VIGIA,
                            'Sujeto requerido: ' + p.tema + ' (clave de búsqueda: ' + p.bloque.texto + ')', mini);
                        const vale = (r && r.ok) ? leerVeredicto(r.texto) : null;
                        if (vale === false) continue;        // tumbada → siguiente
                        if (chica) img = mini;               // ya era la grande
                        // vale===null (sin ojos / respuesta rota) → se acepta
                        // la elección de la electora, como toda la vida.
                    }
                }
                if (!img) img = await io.bajarFoto(c.url);
                if (img && img.datos && img.datos.length) {
                    p.bloque.datos = img.datos;
                    p.bloque.formato = img.formato;
                    logradas++;
                    return;
                }
            } catch (_e) { /* siguiente candidata, sin drama */ }
        }
    }));
    return logradas;
}

const EXTENSION = { docx: '.docx', pdf: '.pdf', pptx: '.pptx', xlsx: '.xlsx' };
const FABRICAS = { docx: docx.generar, pdf: pdf.generar, pptx: pptx.generar };
const ETIQUETAS = { docx: 'Word', pdf: 'PDF', pptx: 'PowerPoint', xlsx: 'Excel' };

/** Estructura + formato → ruta del archivo nuevo, escribiendo vía io. */
function fabricar(bloques, formato, nombreBase, io) {
    const ruta = rutaLibre(io.carpetaSalida(), nombreSeguro(nombreBase), EXTENSION[formato], io.existe);
    io.escribir(ruta, FABRICAS[formato](bloques));
    return ruta;
}

function tituloDe(bloques, reserva) {
    const t = bloques.find((b) => b.tipo === 'titulo');
    return (t && t.texto) || reserva;
}

/* ------------------------------------------------------------------ */
/* La puerta                                                           */
/* ------------------------------------------------------------------ */

let tareaEnCurso = null;   // visible para las pruebas (una a la vez)

/**
 * Mensaje → respuesta inmediata (string) o null si no es de la Oficinista.
 * El trabajo con cerebro corre en segundo plano y avisa por io.avisar.
 */
function procesarMensaje(dirDatos, config, texto, io) {
    const orden = interpretar(texto);
    if (orden === null) return null;
    if (orden.tipo === 'ayuda') return AYUDA;

    const etiqueta = ETIQUETAS[orden.formato];

    // Guardar prosa o convertir un .txt en tabla no tiene sentido: el Excel
    // nace de datos pedidos por tema, no de párrafos reciclados.
    if (orden.formato === 'xlsx' && orden.tipo !== 'crear') {
        return 'A Excel solo sé llegar desde un tema: dime «hazme un excel sobre <tema>» y tabulo datos reales.';
    }

    if (orden.tipo === 'guardar') {
        const ultima = io.ultimaRespuesta();
        if (!ultima || !ultima.trim()) {
            return 'Todavía no he dicho nada que valga la pena guardar. Pídeme algo primero.';
        }
        try {
            const bloques = parsearEstructura(ultima);
            const ruta = fabricar(bloques, orden.formato, orden.nombre || 'respuesta de marionett', io);
            return 'Guardado en ' + etiqueta + ': ' + ruta;
        } catch (e) {
            return 'No pude fabricar el ' + etiqueta + ': ' + String((e && e.message) || e).slice(0, 160);
        }
    }

    if (orden.tipo === 'convertir') {
        const contenido = io.leer(orden.archivo);
        if (contenido === null) {
            return 'No encuentro «' + orden.archivo + '». Dame la ruta completa (p. ej. ' +
                '«convierte D:\\notas\\apuntes.txt a pdf») y voy.';
        }
        try {
            const bloques = parsearEstructura(contenido);
            if (!bloques.length) return 'Ese archivo está vacío; no hay nada que convertir.';
            const base = path.basename(orden.archivo).replace(/\.(txt|md)$/i, '');
            const ruta = fabricar(bloques, orden.formato, base, io);
            return 'Convertido a ' + etiqueta + ': ' + ruta;
        } catch (e) {
            return 'La conversión tropezó: ' + String((e && e.message) || e).slice(0, 160);
        }
    }

    // crear: la ÚNICA orden que usa cerebro (solo para redactar).
    if (!io.consultar) {
        return 'Para redactar necesito un cerebro configurado (Groq o el local). ' +
            'Mientras, puedo guardar mi última respuesta: «guarda tu última respuesta en un word».';
    }
    tareaEnCurso = (async () => {
        try {
            // EXCEL (E13c): camino propio — la tabulista entrega un libro
            // (hojas con columnas y filas), no prosa con bloques.
            if (orden.formato === 'xlsx') {
                const pedirLibro = async (refuerzo) => {
                    const r = await io.consultar(SISTEMA_TABULISTA,
                        'Tema del libro: ' + orden.tema + (refuerzo || ''));
                    if (!r || !r.ok || !r.texto || !r.texto.trim()) return null;
                    const l = parsearLibro(r.texto);
                    return l.hojas.length ? l : null;
                };
                let libro = await pedirLibro();
                if (!libro) {
                    return io.avisar('Mi cerebro no me dio la tabla para «' + orden.tema +
                        '». Intenta de nuevo en un momento.');
                }
                // La misma guardia de tema que el resto de la oficina.
                let desvio = false;
                const tituloEnBloques = (l) => [{ tipo: 'titulo', texto: l.titulo || '' }];
                if (!temaEnTitulo(orden.tema, tituloEnBloques(libro))) {
                    const reintento = await pedirLibro(
                        '\nATENCIÓN: tu respuesta anterior se desvió del tema. El tema EXACTO es «' +
                        orden.tema + '» y el TÍTULO debe contenerlo tal cual: no lo cambies ni lo estreches.');
                    if (reintento) {
                        libro = reintento;
                        desvio = !temaEnTitulo(orden.tema, tituloEnBloques(libro));
                    } else {
                        desvio = true;
                    }
                }
                const ruta = rutaLibre(io.carpetaSalida(),
                    nombreSeguro(orden.nombre || libro.titulo || orden.tema), '.xlsx', io.existe);
                io.escribir(ruta, xlsx.generar(libro));
                const filas = libro.hojas.reduce((a, h) => a + h.filas.length, 0);
                return io.avisar('Listo tu Excel sobre «' + orden.tema + '» (' +
                    libro.hojas.length + (libro.hojas.length === 1 ? ' hoja, ' : ' hojas, ') +
                    filas + ' filas, encabezado congelado y filtros listos)' +
                    (desvio ? ' — OJO: mi cerebro se resistió a ceñirse al tema pedido; revisa el enfoque y, si está torcido, repíteme la orden.' : '') +
                    ': ' + ruta);
            }
            const sistema = orden.formato === 'pptx' ? SISTEMA_GUIONISTA : SISTEMA_REDACTORA;
            const cosa = orden.formato === 'pptx' ? 'la presentación' : 'el documento';
            const pedirGuion = async (refuerzo) => {
                const r = await io.consultar(sistema, 'Tema de ' + cosa + ': ' + orden.tema + (refuerzo || ''));
                if (!r || !r.ok || !r.texto || !r.texto.trim()) return null;
                const b = parsearEstructura(r.texto);
                return b.length ? b : null;
            };
            let bloques = await pedirGuion();
            if (!bloques) {
                return io.avisar('Mi cerebro no me dio el texto para «' + orden.tema +
                    '». Intenta de nuevo en un momento.');
            }
            // GUARDIA DE TEMA: si el título no contiene el tema pedido
            // («historia del mundo» ≠ «historia del fútbol»), se reintenta
            // UNA vez con la orden reforzada; si persiste, se avisa honesto.
            let desvio = false;
            if (!temaEnTitulo(orden.tema, bloques)) {
                const reintento = await pedirGuion(
                    '\nATENCIÓN: tu respuesta anterior se desvió del tema. El tema EXACTO es «' +
                    orden.tema + '» y el TÍTULO debe contenerlo tal cual: no lo cambies, no lo ' +
                    'estreches a un subtema, no lo sustituyas por algo parecido.');
                if (reintento) {
                    bloques = reintento;
                    desvio = !temaEnTitulo(orden.tema, bloques);
                } else {
                    desvio = true;
                }
            }
            // Para diapositivas: toda ficha numerada sin [imagen] recibe una
            // automática, y las fotos se consiguen ANTES de fabricar, con
            // verificación (lista negra + electora). Si algo falla, esa
            // diapositiva sale sin foto — jamás se rompe ni se miente.
            let fotos = 0;
            if (orden.formato === 'pptx') {
                autoImagenes(bloques);
                fotos = await conseguirFotos(bloques, io);
            }
            const ruta = fabricar(bloques, orden.formato, orden.nombre || tituloDe(bloques, orden.tema), io);
            const extra = (orden.formato === 'pptx'
                ? (fotos ? ' (con ' + fotos + ' foto' + (fotos === 1 ? '' : 's') + ')' : ' (sin fotos esta vez: la búsqueda no me dio imágenes)')
                : '') +
                (desvio ? ' — OJO: mi cerebro se resistió a ceñirse al tema pedido; revisa el enfoque y, si está torcido, repíteme la orden.' : '');
            io.avisar('Listo tu ' + etiqueta + ' sobre «' + orden.tema + '»' + extra + ': ' + ruta);
        } catch (e) {
            io.avisar('La fabricación del ' + etiqueta + ' tropezó: ' + String((e && e.message) || e).slice(0, 160));
        }
    })();
    return 'Me pongo: redacto «' + orden.tema + '» y te lo dejo en ' + etiqueta +
        ' dentro de Documentos\\Marionett. Te aviso apenas esté.';
}

module.exports = {
    procesarMensaje, interpretar, parsearEstructura, parsearRuns, nombreSeguro,
    rutaLibre, aplanar, fabricar, AYUDA, SISTEMA_REDACTORA, SISTEMA_GUIONISTA,
    SISTEMA_ELECTORA, SISTEMA_VIGIA, SISTEMA_TABULISTA, parsearLibro, leerVeredicto,
    filtrarCandidatos, elegirPorPuntaje, conseguirFotos,
    temaEnTitulo, autoImagenes,
    esperarTarea: () => tareaEnCurso
};
