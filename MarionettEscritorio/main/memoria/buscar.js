/**
 * BUSCADORA DE MEMORIA (P12) — «busca en tu memoria X».
 *
 * Barrido DETERMINISTA (cero LLM, cero azar) sobre las tres fuentes:
 *   1. MEMORIA.md  (entradas por «§»)
 *   2. USUARIO.md  (entradas por «§»)
 *   3. datos/memorias/diario.json (temas por día, de más reciente a más
 *      antiguo; se lee el JSON directamente para no crear un ciclo con
 *      cronista.js → memoria.js → buscar.js).
 *
 * Mismo mensaje + mismos datos = mismo resultado (orden fijo, tope fijo).
 */
'use strict';

const fs = require('fs');
const path = require('path');

const TOPE_RESULTADOS = 5;

const RE_AGUJA = [
    /^(?:busca|buscar|encuentra)(?:\s+en)?\s+(?:tu\s+)?memoria\s*(?:que|sobre|:)?\s+(.+)$/i,
    /^que (?:tienes|hay) en (?:tu\s+)?memoria (?:sobre|de|que)?\s+(.+)$/i
];

function normalizar(s) {
    return String(s || '').toLowerCase()
        .replace(/[áà]/g, 'a').replace(/[éè]/g, 'e').replace(/[íì]/g, 'i')
        .replace(/[óò]/g, 'o').replace(/[úù]/g, 'u');
}

/** Extrae la aguja de un mensaje (o usa el texto tal cual si ya es aguja).
 *  Trabaja NORMALIZADO y sin puntuación de contorno: el mensaje llega con
 *  tildes y «¿…?» del chat, y las RE exigen «que …» sin tilde. */
function agujaDe(mensaje) {
    const crudo = normalizar(mensaje).replace(/[¿?¡!.,]/g, '').trim();
    for (const re of RE_AGUJA) {
        const m = re.exec(crudo);
        if (m) return m[1].trim();
    }
    return crudo;
}

/** Entradas de una tienda con su origen ('MEMORIA' | 'USUARIO'). */
function entradasDe(dirDatos, tienda) {
    try {
        const crudo = fs.readFileSync(path.join(dirDatos, 'memorias', tienda + '.md'), 'utf8');
        return crudo.split('\n§\n').map((e) => e.trim()).filter(Boolean)
            .map((texto) => ({ origen: tienda, texto }));
    } catch (_e) { return []; }
}

/** Temas del diario, de más reciente a más antiguo. */
function temasDe(dirDatos) {
    let dias = [];
    try {
        dias = JSON.parse(fs.readFileSync(path.join(dirDatos, 'memorias', 'diario.json'), 'utf8')) || [];
    } catch (_e) { return []; }
    return dias.slice().sort((a, b) => (a.fecha < b.fecha ? 1 : -1))
        .flatMap((d) => (d && d.temas ? d.temas.map((tema) =>
            ({ origen: 'diario ' + d.fecha, texto: String(tema) })) : []));
}

/**
 * @param {string} dirDatos directorio de datos
 * @param {string} mensaje  mensaje completo del chat (o la aguja suelta)
 * @returns {Array<{origen:string, texto:string}>} hasta TOPE_RESULTADOS
 */
function buscar(dirDatos, mensaje) {
    const aguja = normalizar(agujaDe(mensaje));
    if (!aguja) return [];
    const fuentes = [...entradasDe(dirDatos, 'MEMORIA'), ...entradasDe(dirDatos, 'USUARIO'), ...temasDe(dirDatos)];
    return fuentes.filter((f) => normalizar(f.texto).includes(aguja)).slice(0, TOPE_RESULTADOS);
}

module.exports = { buscar, agujaDe, TOPE_RESULTADOS, _normalizar: normalizar };
