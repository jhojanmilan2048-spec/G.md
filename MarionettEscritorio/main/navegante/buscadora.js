/**
 * La BUSCADORA del navegador (E10c): «busca <algo>» y Marionett sale a
 * internet como un Perplexity de bolsillo — consulta TRES fuentes en
 * paralelo, abre las mejores páginas con la lectora, y el cerebro
 * sintetiza UNA respuesta con citas [1][2] y su lista de fuentes.
 *
 * Fuentes (módulo puro, red inyectada):
 *   - Bing RSS: web general, enlaces directos legibles.
 *   - Google News RSS: noticias frescas (titulares y medio; sus enlaces
 *     van encapsulados y NO se pueden abrir — valen como evidencia).
 *   - Wikipedia (es): extractos enciclopédicos con enlace legible.
 *
 * Defensa determinista: los buscadores envenenan a los robots con
 * resultados basura → todo resultado debe compartir vocabulario con la
 * consulta o va fuera (filtro de relevancia), y el cerebro solo ve el
 * material que sobrevivió.
 */
'use strict';

const lector = require('./lector');

/* ------------------------------------------------------------------ */
/* Orden                                                               */
/* ------------------------------------------------------------------ */

const RE_BUSCAR = /^(?:busca(?:me)?|investiga|averigua)\s+(?:en\s+(?:internet|la\s+web|la\s+red)\s+)?(.+)$/i;

/** Texto llano → { consulta } o null. Archivos y fotos no son míos. */
function interpretar(texto) {
    const m = RE_BUSCAR.exec(String(texto || '').trim().replace(/[.!?¡¿]+$/, ''));
    if (!m) return null;
    let consulta = m[1].trim();
    // Pelar el relleno: «busca información sobre la muralla china» debe
    // consultar «la muralla china» (los buscadores rinden mejor sin paja).
    consulta = consulta.replace(/^(?:informaci[oó]n|info|datos?|algo|cosas)\s+(?:sobre|acerca\s+de|de(?:l)?)\s+/i, '').trim() || m[1].trim();
    // «busca el archivo X» es del ordenador; «busca fotos de X» será del
    // fotógrafo; una URL suelta es de la lectora.
    if (/^(?:el\s+|la\s+|los\s+|las\s+)?(?:archivos?|carpetas?|ficheros?|documentos?)\b/i.test(consulta)) return null;
    if (/^(?:fotos?|im[aá]gen(?:es)?)\b/i.test(consulta)) return null;
    if (/^https?:\/\/|^www\./i.test(consulta)) return null;
    return { consulta };
}

/* ------------------------------------------------------------------ */
/* Fuentes                                                             */
/* ------------------------------------------------------------------ */

const URL_BING = (q) =>
    'https://www.bing.com/search?format=rss&count=8&setlang=es&q=' + encodeURIComponent(q);
const URL_NOTICIAS = (q) =>
    'https://news.google.com/rss/search?hl=es-419&gl=PE&ceid=PE:es-419&q=' + encodeURIComponent(q);
const URL_WIKIPEDIA = (q) =>
    'https://es.wikipedia.org/w/api.php?action=query&format=json&generator=search&gsrlimit=3' +
    '&gsrsearch=' + encodeURIComponent(q) + '&prop=extracts|info&inprop=url&exintro=1&explaintext=1&exchars=400';

function limpiarXml(t) {
    return lector.decodificar(String(t || '')
        .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
        .replace(/<[^>]+>/g, ' '))
        .replace(/\s+/g, ' ').trim();
}

/** RSS (Bing o Google News) → [{titulo, url, resumen, legible}]. */
function parsearRss(xml, legible) {
    return [...String(xml || '').matchAll(
        /<item>\s*<title>([\s\S]*?)<\/title>\s*<link>([\s\S]*?)<\/link>(?:[\s\S]*?<description>([\s\S]*?)<\/description>)?[\s\S]*?<\/item>/g)]
        .map((m) => ({
            titulo: limpiarXml(m[1]).slice(0, 140),
            url: limpiarXml(m[2]),
            resumen: limpiarXml(m[3]).slice(0, 240),
            legible
        }))
        .filter((r) => r.titulo && /^https?:\/\//.test(r.url));
}

/** API de Wikipedia → [{titulo, url, resumen, legible:true}]. */
function parsearWikipedia(j) {
    return (j && j.query && j.query.pages ? Object.values(j.query.pages) : [])
        .sort((a, b) => (a.index || 0) - (b.index || 0))
        .map((p) => ({
            titulo: String(p.title || ''),
            url: String(p.fullurl || ''),
            resumen: String(p.extract || '').replace(/\s+/g, ' ').trim().slice(0, 400),
            legible: true
        }))
        .filter((r) => r.titulo && r.url);
}

/* ------------------------------------------------------------------ */
/* Filtro de relevancia (anti-veneno)                                  */
/* ------------------------------------------------------------------ */

function aplanar(t) {
    return String(t || '').toLowerCase()
        .replace(/[áà]/g, 'a').replace(/[éè]/g, 'e').replace(/[íì]/g, 'i')
        .replace(/[óò]/g, 'o').replace(/[úù]/g, 'u').replace(/ñ/g, 'n');
}

/**
 * Un resultado vale si comparte al menos UNA palabra significativa
 * (≥4 letras, tolerando singular) con la consulta. Los buscadores
 * sirven basura a los robots: esto la bota sin piedad.
 */
function relevantes(consulta, resultados) {
    const palabras = [...new Set(aplanar(consulta).split(/[^a-z0-9]+/).filter((p) => p.length >= 4))];
    if (!palabras.length) return resultados;
    return resultados.filter((r) => {
        const texto = aplanar(r.titulo + ' ' + r.resumen);
        return palabras.some((p) => texto.includes(p) || texto.includes(p.slice(0, -1)));
    });
}

/** Mezcla sin URLs repetidas: wikipedia → bing → noticias, tope 8. */
function fusionar(wiki, bing, noticias) {
    const vistas = new Set();
    const salida = [];
    const meter = (lista, tope) => {
        for (const r of (lista || []).slice(0, tope)) {
            const llave = r.url.split('?')[0];
            if (vistas.has(llave)) continue;
            vistas.add(llave);
            salida.push(r);
        }
    };
    meter(wiki, 2);
    meter(bing, 5);
    meter(noticias, 4);
    return salida.slice(0, 8);
}

/* ------------------------------------------------------------------ */
/* Síntesis                                                            */
/* ------------------------------------------------------------------ */

const SISTEMA_SINTETISTA = [
    'Eres la investigadora de Marionett. Te doy una PREGUNTA y el material',
    'recogido de internet: fuentes numeradas [1], [2]… con su título, medio',
    'y texto o titular. Redacta en español UNA respuesta directa:',
    '- Primero la respuesta en una o dos frases; luego los detalles que',
    '  importen (cifras, fechas, nombres), cada afirmación con su cita [n].',
    '- USA SOLO el material dado. Si las fuentes se contradicen, dilo y cita',
    '  ambas. Si el material no alcanza para responder, di QUÉ falta — está',
    '  PROHIBIDO rellenar con lo que creas saber de memoria.',
    '- Cierra con la lista «Fuentes:» (n. título — dirección), solo las que',
    '  de verdad citaste.'
].join('\n');

const TOPE_POR_PAGINA = 3500;   // chars de cada página abierta

let tareaEnCurso = null;   // visible para las pruebas (una a la vez)

/**
 * Mensaje → respuesta inmediata (string) o null si no es una búsqueda.
 * io = { traer(url) → {ok, html}, consultar, avisar }.
 */
/* El estado de la última búsqueda, consultable por el usuario:
 * «¿ya encontraste algo?» merece respuesta honesta, no un encogimiento. */
let ultimaBusqueda = null;

const RE_ESTADO = /^(?:y\s+)?(?:ya\s+)?(?:(?:encontraste|hallaste|terminaste|acabaste)(?:\s+de\s+buscar)?(?:\s+algo)?|c[oó]mo\s+va\s+la\s+b[uú]squeda|cu[aá]ndo\s+(?:llega|sale|est[aá])\s+(?:la\s+informaci[oó]n|el\s+resultado|la\s+b[uú]squeda)|(?:y\s+)?la\s+(?:informaci[oó]n|b[uú]squeda)(?:\s+que\s+ped[ií])?)$/i;

/** ¿Pregunta por la búsqueda en curso? → respuesta honesta o null. */
function responderEstado(texto, ahoraMs) {
    const t = String(texto || '').trim().replace(/^[¡¿]+/, '').replace(/[.!?¡¿]+$/, '').trim();
    if (!RE_ESTADO.test(t)) return null;
    if (!ultimaBusqueda) return 'No tengo ninguna búsqueda en marcha. «Busca <algo>» y me pongo.';
    const seg = Math.round((ahoraMs - ultimaBusqueda.iniciadaEn) / 1000);
    if (ultimaBusqueda.estado === 'buscando') {
        return 'Sigo con «' + ultimaBusqueda.consulta + '» (' + seg + ' s): juntando fuentes y leyendo páginas. Te aviso apenas tenga la síntesis.';
    }
    if (ultimaBusqueda.estado === 'entregada') {
        return 'Esa ya la entregué (busqué «' + ultimaBusqueda.consulta + '»). Mira la burbuja de arriba; si quieres más detalle, afina la consulta.';
    }
    return 'La búsqueda de «' + ultimaBusqueda.consulta + '» tropezó: ' + (ultimaBusqueda.detalle || 'sin detalle') + '. Pídemela de nuevo.';
}

function procesarMensaje(config, texto, io) {
    const deEstado = responderEstado(texto, Date.now());
    if (deEstado !== null) return deEstado;
    const orden = interpretar(texto);
    if (orden === null) return null;
    if (!io.consultar) {
        return 'Para investigar en internet necesito un cerebro configurado (Groq o el local).';
    }
    ultimaBusqueda = { consulta: orden.consulta, iniciadaEn: Date.now(), estado: 'buscando', detalle: '' };
    const marca = ultimaBusqueda;
    tareaEnCurso = (async () => {
        try {
            const traerTexto = async (url) => {
                try { const r = await io.traer(url); return r && r.ok ? r.html : null; }
                catch (_e) { return null; }
            };
            const [bing, noticias, wikiCrudo] = await Promise.all([
                traerTexto(URL_BING(orden.consulta)).then((x) => parsearRss(x, true)),
                traerTexto(URL_NOTICIAS(orden.consulta)).then((x) => parsearRss(x, false)),
                traerTexto(URL_WIKIPEDIA(orden.consulta)).then((x) => {
                    try { return parsearWikipedia(JSON.parse(x)); } catch (_e) { return []; }
                })
            ]);
            const material = fusionar(
                relevantes(orden.consulta, wikiCrudo),
                relevantes(orden.consulta, bing),
                relevantes(orden.consulta, noticias));
            if (!material.length) {
                marca.estado = 'fallida'; marca.detalle = 'ninguna fuente relevante';
                return io.avisar('Busqué «' + orden.consulta + '» en tres fuentes y no salió nada ' +
                    'que de verdad hable de eso. Prueba con otras palabras.');
            }
            // Abrir con la lectora hasta 2 páginas legibles (las mejores).
            let abiertas = 0;
            for (const r of material) {
                if (abiertas >= 2 || !r.legible || !lector.urlSegura(r.url)) continue;
                const html = await traerTexto(r.url);
                if (!html) continue;
                const { texto: cuerpo } = lector.extraerTexto(html);
                if (cuerpo && cuerpo.length > 200) {
                    r.texto = cuerpo.slice(0, TOPE_POR_PAGINA);
                    abiertas++;
                }
            }
            const prompt = 'PREGUNTA: ' + orden.consulta + '\n\nMATERIAL:\n' +
                material.map((r, i) =>
                    '[' + (i + 1) + '] ' + r.titulo + ' — ' + r.url +
                    (r.resumen ? '\n  Resumen: ' + r.resumen : '') +
                    (r.texto ? '\n  Texto de la página:\n  ' + r.texto : '')
                ).join('\n\n');
            const r2 = await io.consultar(SISTEMA_SINTETISTA, prompt);
            if (!r2 || !r2.ok || !r2.texto || !r2.texto.trim()) {
                marca.estado = 'fallida'; marca.detalle = 'el cerebro no dio la síntesis';
                return io.avisar('Reuní ' + material.length + ' fuentes sobre «' + orden.consulta +
                    '» pero mi cerebro no me dio la síntesis. Intenta de nuevo en un momento.');
            }
            marca.estado = 'entregada';
            io.avisar(r2.texto.trim());
        } catch (e) {
            marca.estado = 'fallida'; marca.detalle = String((e && e.message) || e).slice(0, 80);
            io.avisar('La investigación tropezó: ' + String((e && e.message) || e).slice(0, 160));
        }
    })();
    return 'Voy a investigar «' + orden.consulta + '» en internet. Dame unos segundos…';
}

module.exports = {
    procesarMensaje, interpretar, parsearRss, parsearWikipedia, relevantes,
    fusionar, limpiarXml, SISTEMA_SINTETISTA, TOPE_POR_PAGINA,
    URL_BING, URL_NOTICIAS, URL_WIKIPEDIA, responderEstado,
    esperarTarea: () => tareaEnCurso,
    _reiniciarEstado: () => { ultimaBusqueda = null; }   // solo pruebas
};
