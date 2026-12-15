/**
 * C10 (investigación de compañía) — CLIMA sin claves ni registro:
 * wttr.in (?format=j1) con caché de 6 h en el dir de datos. Si la red
 * falla, degrada a la caché vieja o a 'desconocido' (nunca inventa).
 *
 * Puro: `etiquetar` mapea el texto de wttr.in a nuestras etiquetas y
 * `deRespuesta` parsea el JSON — ambos testeables con fixture; la red
 * solo corre en obtenerClima, con fetch inyectable.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const TTL = 6 * 60 * 60 * 1000;   //6 h de caché
const URL_WTTR = 'https://wttr.in/?format=j1';

/** Texto de wttr.in → etiqueta corta (lluvia/soleado/nublado/ventoso). */
function etiquetar(desc) {
    const s = String(desc || '').toLowerCase();
    if (/(rain|drizzle|shower|thunder|storm|sleet|snow|patchy)/.test(s)) return 'lluvia';
    if (/(sun|clear|fair)/.test(s)) return 'soleado';
    if (/(cloud|overcast|fog|mist|haze|partly)/.test(s)) return 'nublado';
    if (/(wind|breezy)/.test(s)) return 'ventoso';
    return 'desconocido';
}

/** JSON completo de wttr.in → etiqueta (current_condition[0].weatherDesc). */
function deRespuesta(json) {
    try {
        const cc = json.current_condition[0];
        return etiquetar(cc.weatherDesc[0].value);
    } catch (_e) { return 'desconocido'; }
}

function ruta(dirDatos) { return path.join(dirDatos, 'meteo.json'); }

function leerCache(dirDatos) {
    try { return JSON.parse(fs.readFileSync(ruta(dirDatos), 'utf8')); }
    catch (_e) { return null; }
}

/**
 * Clima actual (etiqueta corta). `opciones`: { ahoraMs, fetchFn } para
 * tests; en producción corre cada 6 h como mucho (caché en disco).
 */
async function obtenerClima(dirDatos, opciones) {
    const op = opciones || {};
    const ahoraMs = op.ahoraMs || Date.now();
    const traer = op.fetchFn || ((u, o) => fetch(u, o));
    if (!dirDatos) return 'desconocido';
    const cache = leerCache(dirDatos);
    if (cache && typeof cache.ts === 'number' && ahoraMs - cache.ts < TTL && cache.clima) {
        return cache.clima;
    }
    try {
        const r = await traer(URL_WTTR, { signal: AbortSignal.timeout(5000) });
        if (!r.ok) throw new Error('wttr ' + r.status);
        const clima = deRespuesta(await r.json());
        if (clima === 'desconocido' && cache && cache.clima) return cache.clima; // no empeora
        fs.mkdirSync(dirDatos, { recursive: true });
        fs.writeFileSync(ruta(dirDatos), JSON.stringify({ ts: ahoraMs, clima }), 'utf8');
        return clima;
    } catch (_e) {
        return (cache && cache.clima) || 'desconocido';   // degradación honesta
    }
}

module.exports = { etiquetar, deRespuesta, obtenerClima, TTL, URL_WTTR };
