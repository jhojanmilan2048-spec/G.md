/**
 * La LECTORA del navegador (E10b): Marionett abre una página de internet,
 * extrae el texto que de verdad importa y el cerebro lo digiere para el
 * usuario. Módulo PURO: la red entra inyectada (io.traer) — todo se
 * prueba con fakes, como siempre.
 *
 *   «lee https://…»                        → resumen fiel de la página
 *   «resume https://… y dime <pregunta>»   → responde SOLO con ese texto
 *
 * Principio Hermes: el LLM solo REDACTA sobre el texto extraído; traer,
 * recortar y vetar URLs es trabajo determinista de esta fábrica.
 */
'use strict';

/* ------------------------------------------------------------------ */
/* Seguridad de URLs                                                   */
/* ------------------------------------------------------------------ */

/**
 * Solo http(s) hacia internet de verdad: nada de credenciales incrustadas
 * ni de hosts de la casa (localhost, 127.x, 10.x, 192.168.x, 172.16-31.x)
 * — la lectora no es una puerta trasera a la red local.
 */
function urlSegura(url) {
    let u;
    try { u = new URL(String(url)); } catch (_e) { return false; }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    if (u.username || u.password) return false;
    const h = u.hostname.toLowerCase();
    if (h === 'localhost' || h === '::1' || h === '0.0.0.0') return false;
    if (/^127\.|^10\.|^192\.168\.|^169\.254\./.test(h)) return false;
    if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return false;
    return true;
}

/* ------------------------------------------------------------------ */
/* Orden                                                               */
/* ------------------------------------------------------------------ */

const RE_LEER = /^(?:lee(?:me)?|abre(?:me)?|resume(?:me)?|visita|navega(?:\s+a)?|mira|qu[eé] dice)\s+(?:la\s+|el\s+)?(?:p[aá]gina|web|url|enlace|link)?\s*:?\s*(https?:\/\/\S+|www\.\S+)\s*(?:y\s+(?:dime|cu[eé]ntame|busca|responde|explica(?:me)?|resume)\s+(.+))?$/i;

/** Texto llano → { url, pregunta } o null si no es una orden de lectura. */
function interpretar(texto) {
    const m = RE_LEER.exec(String(texto || '').trim().replace(/[.!?¡¿]+$/, ''));
    if (!m) return null;
    let url = m[1].replace(/[>),.;»”"']+$/, '');
    if (/^www\./i.test(url)) url = 'https://' + url;
    return { url, pregunta: (m[2] || '').trim() || null };
}

/* ------------------------------------------------------------------ */
/* Extracción de texto (HTML → lectura limpia)                         */
/* ------------------------------------------------------------------ */

const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: ' ',
    aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ',
    Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ntilde: 'Ñ',
    uuml: 'ü', iquest: '¿', iexcl: '¡', laquo: '«', raquo: '»', ndash: '–', mdash: '—' };

function decodificar(t) {
    return String(t)
        .replace(/&#x([0-9a-f]+);/gi, (_m, h) => String.fromCodePoint(parseInt(h, 16)))
        .replace(/&#(\d+);/g, (_m, n) => String.fromCodePoint(Number(n)))
        .replace(/&([a-zA-Z]+);/g, (m, n) => ENTIDADES[n] !== undefined ? ENTIDADES[n] : m);
}

const TOPE_TEXTO = 12000;   // lo que el cerebro digiere sin atragantarse

/**
 * HTML crudo → { titulo, texto }. Determinista y sin dependencias:
 * fuera script/style/nav/header/footer/aside/form, manda <article> o
 * <main> si existen, las etiquetas de bloque se vuelven saltos de línea
 * y las <li> viñetas. El texto sale recortado a TOPE_TEXTO.
 */
function extraerTexto(html) {
    let h = String(html || '')
        .replace(/<!--[\s\S]*?-->/g, ' ')
        .replace(/<(script|style|noscript|svg|iframe|template|canvas)\b[\s\S]*?<\/\1>/gi, ' ');
    const t = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(h);
    const titulo = t ? decodificar(t[1]).replace(/\s+/g, ' ').trim().slice(0, 160) : '';

    // El corazón de la página: article > main > body entero.
    const corazon = /<article\b[\s\S]*?<\/article>/i.exec(h) || /<main\b[\s\S]*?<\/main>/i.exec(h);
    if (corazon) h = corazon[0];
    h = h.replace(/<(nav|header|footer|aside|form|figure)\b[\s\S]*?<\/\1>/gi, ' ');

    const texto = decodificar(
        h.replace(/<li\b[^>]*>/gi, '\n• ')
            .replace(/<\/(p|div|h[1-6]|li|tr|blockquote|section|table)>/gi, '\n')
            .replace(/<br\s*\/?>/gi, '\n')
            .replace(/<[^>]+>/g, ' '))
        .split('\n')
        .map((l) => l.replace(/[ \t\u00A0]+/g, ' ').trim())
        .filter((l) => l.length > 1)
        .join('\n')
        .slice(0, TOPE_TEXTO);

    return { titulo, texto };
}

/* ------------------------------------------------------------------ */
/* El cerebro digiere                                                  */
/* ------------------------------------------------------------------ */

const SISTEMA_LECTORA = [
    'Eres la lectora de Marionett. Te doy el TEXTO extraído de una página',
    'web y una petición. Responde en español y SOLO con lo que dice ese',
    'texto: si algo no está, dilo claro («la página no lo dice») — PROHIBIDO',
    'completar con lo que creas saber de otro lado.',
    'Si la petición es resumir: 1) de qué va la página en una frase; 2) de 3',
    'a 6 puntos con los datos concretos del texto (cifras, fechas, nombres).',
    'Si es una pregunta: respóndela directo y di de qué parte del texto sale.',
    'Cierra SIEMPRE con: «Fuente: <título de la página>».'
].join('\n');

let tareaEnCurso = null;   // visible para las pruebas (una a la vez)

/**
 * Mensaje → respuesta inmediata (string) o null si no es de la lectora.
 * La página se trae y se digiere en segundo plano; avisa por io.avisar.
 */
function procesarMensaje(config, texto, io) {
    const orden = interpretar(texto);
    if (orden === null) return null;
    if (!urlSegura(orden.url)) {
        return 'Esa dirección no la toco: solo leo páginas http(s) de internet ' +
            '(nada de credenciales incrustadas ni equipos de tu red local).';
    }
    tareaEnCurso = (async () => {
        try {
            const r = await io.traer(orden.url);
            if (!r || !r.ok) {
                const detalle = r && r.estado ? 'me respondió ' + r.estado : 'no me respondió' +
                    (r && r.tipo ? ' (' + r.tipo + ')' : '');
                return io.avisar('No pude leer ' + orden.url + ': ' + detalle +
                    '. Revisa la dirección o inténtalo luego.');
            }
            const { titulo, texto: cuerpo } = extraerTexto(r.html);
            if (!cuerpo || cuerpo.length < 80) {
                return io.avisar('Abrí ' + orden.url + (titulo ? ' («' + titulo + '»)' : '') +
                    ' pero casi no trae texto legible (será puro script o requiere iniciar sesión). ' +
                    'No tengo nada decente que contarte de ahí.');
            }
            if (!io.consultar) {
                return io.avisar('Leí «' + (titulo || orden.url) + '» pero sin cerebro configurado ' +
                    'no puedo resumirla. Así empieza: ' + cuerpo.slice(0, 300) + '…');
            }
            const peticion = orden.pregunta || 'resume la página';
            const r2 = await io.consultar(SISTEMA_LECTORA,
                'Página: «' + (titulo || orden.url) + '» (' + orden.url + ')\n' +
                'Petición: ' + peticion + '\n\nTEXTO EXTRAÍDO:\n' + cuerpo);
            if (!r2 || !r2.ok || !r2.texto || !r2.texto.trim()) {
                return io.avisar('Leí la página pero mi cerebro no me dio el resumen. ' +
                    'Intenta de nuevo en un momento.');
            }
            io.avisar(r2.texto.trim());
        } catch (e) {
            io.avisar('La lectura tropezó: ' + String((e && e.message) || e).slice(0, 160));
        }
    })();
    return 'Voy a leer ' + orden.url + (orden.pregunta ? ' y te respondo eso' : ' y te cuento') + '. Dame unos segundos…';
}

module.exports = {
    procesarMensaje, interpretar, urlSegura, extraerTexto, decodificar,
    SISTEMA_LECTORA, TOPE_TEXTO,
    esperarTarea: () => tareaEnCurso
};
