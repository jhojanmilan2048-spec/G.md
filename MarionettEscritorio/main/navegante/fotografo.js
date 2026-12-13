/**
 * El FOTÓGRAFO del navegador (E10a): primera pieza del navegador de
 * Marionett. Busca imágenes por TRES fuentes de internet, las fusiona
 * y descarta de entrada las que huelen a marca de agua o a banco de
 * fotos de pago. Módulo PURO: la red entra inyectada (traerJson) y
 * todo se prueba con fakes.
 *
 * Fuentes, en orden de precisión:
 *   1. Wikipedia (pageimages): la foto de cabecera del ARTÍCULO sobre el
 *      sujeto — casi siempre muestra exactamente el tema pedido.
 *   2. Wikimedia Commons (búsqueda de archivos, la fuente de siempre).
 *   3. Openverse (Creative Commons: Flickr, museos, NASA… amplitud).
 *
 * Cada candidato sale como { titulo, resumen, url, miniatura, origen }:
 * `miniatura` es una versión chica para que la VIGÍA la mire con el
 * cerebro de visión sin gastar megas; `url` es la grande que se incrusta.
 */
'use strict';

const UA = { 'User-Agent': 'MarionettEscritorio/0.29 (asistente local)' };

/* Bancos de fotos de pago: TODO lo suyo lleva marca de agua en la vista
 * previa — ni un candidato de esos entra a la presentación. */
const RE_SITIO_STOCK = /shutterstock|istockphoto|gettyimages|alamy\.com|dreamstime|123rf\.com|depositphotos|bigstock|agefotostock|stockfresh|fotolia|canstockphoto/i;

/* Delatores de marca de agua o promoción en el propio título/resumen. */
const RE_MARCA_AGUA = /\bwatermark|marca de agua|stock photo|sample image|preview only\b/i;

/** ¿La URL termina en un formato que la fábrica sabe incrustar? */
function esIncrustable(url) {
    return /\.(jpe?g|png)$/i.test(String(url || '').split('?')[0]);
}

/** Bota candidatos de bancos de pago o con pinta de marca de agua. */
function filtrarMarcaAgua(lista) {
    return (Array.isArray(lista) ? lista : []).filter((c) => {
        if (!c || !c.url) return false;
        const texto = String(c.titulo || '') + ' ' + String(c.resumen || '');
        return !RE_SITIO_STOCK.test(c.url) && !RE_SITIO_STOCK.test(String(c.origenUrl || '')) &&
            !RE_MARCA_AGUA.test(texto);
    });
}

/**
 * Miniatura barata de una foto de Commons (la vigía mira ESTO, no la
 * grande). Caza cualquier ancho («/3840px-», «/2400px-»: Commons redondea
 * a cubetas y cambia de año en año) y también fabrica el thumb de un
 * original sin escalar (…/commons/7/7e/F.jpg → …/thumb/7/7e/F.jpg/960px-F.jpg,
 * las carpetas hash YA vienen en la URL, no se inventa nada). La cola
 * ?utm_… se poda. Si nada calza, la propia URL hace de miniatura.
 */
function miniaturaCommons(url) {
    const u = String(url || '').split('?')[0];
    if (/\/\d{2,4}px-/.test(u)) return u.replace(/\/\d{2,4}px-/, '/960px-');
    const m = /^(https:\/\/[^/]+\/wikipedia\/\w+)\/(\w\/\w\w)\/([^/]+)$/.exec(u);
    if (m) return m[1] + '/thumb/' + m[2] + '/' + m[3] + '/960px-' + m[3];
    return u;
}

/* ------------------------------------------------------------------ */
/* Parseadores (uno por fuente, puros)                                 */
/* ------------------------------------------------------------------ */

/** Respuesta de la API de Commons → candidatos (la lógica histórica). */
function parsearCommons(j) {
    return (j && j.query && j.query.pages ? Object.values(j.query.pages) : [])
        .sort((a, b) => (a.index || 0) - (b.index || 0))
        .map((pagina) => {
            const info = pagina.imageinfo && pagina.imageinfo[0];
            const url = info && (info.thumburl || info.url);
            if (!url || !esIncrustable(url)) return null;
            const meta = (info.extmetadata || {});
            const resumen = String((meta.ImageDescription && meta.ImageDescription.value) || '')
                .replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);
            return {
                titulo: String(pagina.title || '').replace(/^File:/, ''),
                resumen, url, miniatura: miniaturaCommons(url), origen: 'commons'
            };
        })
        .filter(Boolean);
}

/** Respuesta de Wikipedia pageimages → la foto de cabecera por artículo. */
function parsearWikipedia(j) {
    return (j && j.query && j.query.pages ? Object.values(j.query.pages) : [])
        .sort((a, b) => (a.index || 0) - (b.index || 0))
        .map((pagina) => {
            const grande = pagina.original && pagina.original.source;
            if (!grande || !esIncrustable(grande)) return null;
            const chica = (pagina.thumbnail && pagina.thumbnail.source) || grande;
            return {
                titulo: String(pagina.title || ''),
                resumen: 'Imagen de cabecera del artículo «' + pagina.title + '» de Wikipedia',
                url: grande, miniatura: chica, origen: 'wikipedia'
            };
        })
        .filter(Boolean);
}

/** Respuesta de Openverse → candidatos CC con proveedor y licencia. */
function parsearOpenverse(j) {
    return (j && Array.isArray(j.results) ? j.results : [])
        .map((r) => {
            if (!r || !r.url || !esIncrustable(r.url)) return null;
            return {
                titulo: String(r.title || '').slice(0, 120),
                resumen: 'Foto ' + (r.license ? 'CC ' + String(r.license).toUpperCase() : 'libre') +
                    (r.provider ? ' vía ' + r.provider : ''),
                url: r.url,
                miniatura: r.thumbnail || r.url,
                origenUrl: r.foreign_landing_url || '',
                origen: 'openverse'
            };
        })
        .filter(Boolean);
}

/* ------------------------------------------------------------------ */
/* Fusión y búsqueda                                                   */
/* ------------------------------------------------------------------ */

/**
 * Une las listas en orden de precisión (wikipedia → commons → openverse),
 * sin URLs repetidas, con tope. Wikipedia aporta pocas pero certeras;
 * Openverse da fondo de armario para los reintentos de la vigía.
 */
function fusionar(wikipedia, commons, openverse) {
    const vistas = new Set();
    const salida = [];
    const meter = (lista, tope) => {
        for (const c of (lista || []).slice(0, tope)) {
            const llave = String(c.url).split('?')[0];
            if (vistas.has(llave)) continue;
            vistas.add(llave);
            salida.push(c);
        }
    };
    meter(wikipedia, 3);
    meter(commons, 6);
    meter(openverse, 5);
    return salida.slice(0, 12);
}

const URL_COMMONS = (clave) =>
    'https://commons.wikimedia.org/w/api.php?action=query&format=json' +
    '&generator=search&gsrnamespace=6&gsrlimit=8' +
    '&gsrsearch=' + encodeURIComponent('filetype:bitmap ' + clave) +
    '&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=1920';

const URL_WIKIPEDIA = (clave) =>
    'https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1' +
    '&generator=search&gsrlimit=4&gsrsearch=' + encodeURIComponent(clave) +
    '&prop=pageimages&piprop=original|thumbnail&pithumbsize=960';

const URL_OPENVERSE = (clave) =>
    'https://api.openverse.org/v1/images/?page_size=8&q=' + encodeURIComponent(clave);

/**
 * Busca `clave` en las tres fuentes EN PARALELO vía traerJson(url) →
 * objeto JSON o null. Una fuente caída no tumba a las demás.
 */
async function buscar(clave, traerJson) {
    const [w, c, o] = await Promise.all([
        traerJson(URL_WIKIPEDIA(clave)).then(parsearWikipedia).catch(() => []),
        traerJson(URL_COMMONS(clave)).then(parsearCommons).catch(() => []),
        traerJson(URL_OPENVERSE(clave)).then(parsearOpenverse).catch(() => [])
    ]);
    return filtrarMarcaAgua(fusionar(w, c, o));
}

module.exports = {
    UA, RE_SITIO_STOCK, RE_MARCA_AGUA, esIncrustable, filtrarMarcaAgua,
    miniaturaCommons, parsearCommons, parsearWikipedia, parsearOpenverse,
    fusionar, buscar, URL_COMMONS, URL_WIKIPEDIA, URL_OPENVERSE
};
