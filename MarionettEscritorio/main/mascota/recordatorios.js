/**
 * Recordatorios por chat con alarma encarnada.
 *
 * «recuérdame sacar el pollo en 20 minutos» · «recuérdame la reunión a las
 * 3:30 pm» → a la hora, Marionett se planta al centro de la pantalla y te
 * lo dice. Un personaje que te habla es más difícil de ignorar que una
 * notificación (la lección de las alarmas de Desktop Mate).
 *
 * Módulo puro: parseo y vencimientos probados con node --test.
 */
'use strict';

/**
 * Intenta leer un recordatorio del mensaje.
 * @returns {null|{texto:string, cuandoMs:number}}
 */
function parsear(mensaje, ahoraMs) {
    const t = String(mensaje || '').trim();
    const m = /recu[ée]rdame\s+(.+)/i.exec(t);
    if (!m) return null;
    let resto = m[1].trim();

    // «… en 20 minutos / en 2 horas / en 90 segundos»
    const rel = /\ben\s+(\d+)\s*(segundos?|minutos?|horas?|min|h|s)\b/i.exec(resto);
    if (rel) {
        const cantidad = parseInt(rel[1], 10);
        const unidad = rel[2].toLowerCase();
        const ms = unidad.startsWith('s') ? cantidad * 1000
                 : unidad.startsWith('h') ? cantidad * 3600000
                 : cantidad * 60000;
        const texto = limpiar(resto.replace(rel[0], ''));
        if (!texto || cantidad <= 0) return null;
        // M7: «9999999999999999 minutos» desbordaba Date (Invalid Date).
        // Un año es el techo honesto de un recordatorio.
        const MAX_MS = 365 * 24 * 3600000;
        if (!Number.isFinite(ms) || ms > MAX_MS) return null;
        if (!Number.isFinite(ahoraMs + ms)) return null;
        return { texto, cuandoMs: ahoraMs + ms };
    }

    // «… a las 3:30 pm / a las 15:30 / a las 9»
    const abs = /\ba\s+las?\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?/i.exec(resto);
    if (abs) {
        let hora = parseInt(abs[1], 10);
        const minuto = abs[2] ? parseInt(abs[2], 10) : 0;
        const sufijo = (abs[3] || '').replace(/\./g, '').toLowerCase();
        if (sufijo === 'pm' && hora < 12) hora += 12;
        if (sufijo === 'am' && hora === 12) hora = 0;
        if (hora > 23 || minuto > 59) return null;
        const base = new Date(ahoraMs);
        const objetivo = new Date(base.getFullYear(), base.getMonth(), base.getDate(), hora, minuto, 0, 0);
        let cuandoMs = objetivo.getTime();
        if (cuandoMs <= ahoraMs) cuandoMs += 24 * 3600000; // ya pasó hoy → mañana
        const texto = limpiar(resto.replace(abs[0], ''));
        if (!texto) return null;
        return { texto, cuandoMs };
    }

    return null;
}

function limpiar(texto) {
    return texto.replace(/\s+/g, ' ').replace(/^(de|que|sobre)\s+/i, '').trim();
}

/** Separa los vencidos de los que siguen pendientes. */
function vencidos(lista, ahoraMs) {
    const listos = [], pendientes = [];
    for (const r of lista || []) (r.cuandoMs <= ahoraMs ? listos : pendientes).push(r);
    return { listos, pendientes };
}

/** Texto de confirmación con hora local legible. */
function confirmacion(recordatorio) {
    const f = new Date(recordatorio.cuandoMs);
    const hh = String(f.getHours()).padStart(2, '0');
    const mm = String(f.getMinutes()).padStart(2, '0');
    return 'Anotado: te recuerdo «' + recordatorio.texto + '» a las ' + hh + ':' + mm + '. Confía en mí.';
}

module.exports = { parsear, vencidos, confirmacion };
