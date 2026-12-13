/**
 * ¿Este mensaje del chat es una orden de ordenar archivos?
 * Porte de OrdenCommandPolicy.kt (1.29) con objetos de PC añadidos
 * (escritorio, disco, computadora…). Puro, conservador y testeable:
 * «ordena mis descargas» es una orden; «mis archivos están ordenados» no.
 */
'use strict';

const ORDEN = Object.freeze({
    ORDENAR: 'ORDENAR',
    DESHACER: 'DESHACER',
    VACIAR_PAPELERA: 'VACIAR_PAPELERA',
    ESTADO: 'ESTADO',
    CONFIRMAR: 'CONFIRMAR',
    CANCELAR: 'CANCELAR'
});

// Verbos SIN tilde: el texto se normaliza antes de comparar.
const VERBOS_ORDENAR = ['ordena', 'organiza', 'limpia', 'acomoda'];
const OBJETOS = [
    'archivo', 'descarga', 'almacenamiento', 'carpeta', 'memoria',
    'escritorio', 'disco', 'documento', 'pc', 'computadora', 'compu', 'laptop'
];

function normalizar(texto) {
    return String(texto || '').toLowerCase()
        .replace(/[áàä]/g, 'a').replace(/[éèë]/g, 'e').replace(/[íìï]/g, 'i')
        .replace(/[óòö]/g, 'o').replace(/[úùü]/g, 'u')
        .replace(/[¡!¿?.,;]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

/**
 * @param {string} texto           mensaje del usuario.
 * @param {boolean} hayPlanPendiente si hay un plan esperando confirmación,
 *        un «sí» o «cancela» a secas también cuentan como orden.
 */
function interpretar(texto, hayPlanPendiente) {
    const t = normalizar(texto);

    if (hayPlanPendiente) {
        if (/^(si|sí|dale|hazlo|procede|ejecuta|ejecutalo|confirmo|ya pues|de una)\b/.test(t) ||
            /\b(si|dale),? (ordena|hazlo|procede)\b/.test(t)) return ORDEN.CONFIRMAR;
        if (/^(no|cancela|cancelalo|dejalo|mejor no|olvidalo)\b/.test(t)) return ORDEN.CANCELAR;
    }

    if (/\b(deshaz|deshace|deshacer)\b.*\b(orden|ordenado|movimiento)/.test(t) ||
        /\b(revierte|reverti|restaura)\b.*\b(archivo|orden)/.test(t)) return ORDEN.DESHACER;

    if (/\bvacia\b/.test(t) && t.includes('papelera')) return ORDEN.VACIAR_PAPELERA;

    if (t.includes('papelera') && /\b(que|cuanto|hay|muestra|mostra)\b/.test(t)) return ORDEN.ESTADO;

    const tieneVerbo = VERBOS_ORDENAR.some((v) => new RegExp('\\b' + v + '\\b').test(t));
    const tieneObjeto = OBJETOS.some((o) => t.includes(o));
    if (tieneVerbo && tieneObjeto) return ORDEN.ORDENAR;

    return null;
}

/**
 * «¿Dónde pusiste/está/quedó <algo>?» → devuelve el texto a buscar, o null.
 * Se evalúa ANTES que interpretar(): es una pregunta, no una orden.
 */
function consultaUbicacion(texto) {
    // Normalización propia: aquí los puntos SOBREVIVEN («recibo.pdf»).
    const t = String(texto || '').toLowerCase()
        .replace(/[áàä]/g, 'a').replace(/[éèë]/g, 'e').replace(/[íìï]/g, 'i')
        .replace(/[óòö]/g, 'o').replace(/[úùü]/g, 'u')
        .replace(/[¡!¿?,;]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const m = /\bdonde\s+(?:esta|estan|pusiste|quedo|quedaron|dejaste|guardaste)\s+(.+)$/.exec(t) ||
              /\b(?:encuentra|ubica|busca)(?:me)?\s+(?:el|la|los|las|mi|mis)?\s*(?:archivo|foto|documento|cancion|video)?\s*(?:llamados?|llamadas?)?\s+(.+)$/.exec(t);
    if (!m) return null;
    const consulta = m[1]
        .replace(/^(el|la|los|las|mi|mis|ese|esa)\s+/, '')
        .replace(/\.$/, '')
        .trim();
    return consulta.length >= 2 ? consulta : null;
}

module.exports = { ORDEN, interpretar, normalizar, consultaUbicacion };
