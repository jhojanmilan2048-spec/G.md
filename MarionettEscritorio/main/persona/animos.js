/**
 * C10 (investigación de compañía) — ÁNIMO/CARISMA: cambia de estado
 * según el clima, la hora y tu interacción de hoy. Puro, sin efectos.
 *
 * Reglas (con test por regla):
 *  - Día lluvioso: alfa 1.10 (multiplica los pasos del día).
 *  - Día soleado y sin tocarla en 24 h: carisma +0.10 (el descuido
 *    no se castiga: ella no llora por todo).
 *  - El carisma se reinicia al amanecer (eventos de ayer no cuentan)
 *    con piso cero: jamás negativo.
 *  - Si no ha habido nada hoy: «todo tranquilo», no un drama.
 *
 * El clima lo aporta main/operadora/meteo.js (wttr.in, sin clave);
 * las interacciones salen de la bitácora de estado.js.
 */
'use strict';

const PASO = 0.10;            // cada interacción del día suma un paso
const ALFA_LLUVIA = 1.10;     // el día lluvioso multiplica: alfa 1.10
const BONUS_SOLEADO = 0.10;   // soleado + 24 h sin tocarla: +0.10
const HORAS_SIN_TOCAR = 24;
const PISO = 0;

const LLUVIAS = ['lluvia', 'tormenta', 'llovizna', 'chubascos'];
const SOLES = ['soleado', 'despejado', 'despejado'];

function esLluvia(clima) {
    return LLUVIAS.includes(String(clima || '').trim().toLowerCase());
}
function esSoleado(clima) {
    return SOLES.includes(String(clima || '').trim().toLowerCase());
}

/** Medianoche local del día de `ahoraMs` (el reinicio del amanecer). */
function medianoche(ahoraMs) {
    const d = new Date(ahoraMs);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
}

/** Solo los eventos de HOY: los de ayer no heredan carisma. */
function eventosDeHoy(tsLista, ahoraMs) {
    const m = medianoche(ahoraMs);
    return (Array.isArray(tsLista) ? tsLista : []).filter((t) => Number(t) >= m);
}

/** Horas desde el último contacto (Infinity si nunca la tocaron). */
function horasSinTocar(tsLista, ahoraMs) {
    const lista = (Array.isArray(tsLista) ? tsLista : []).map(Number).filter(Number.isFinite);
    if (!lista.length) return Infinity;
    const ultimo = Math.max(...lista);
    return Math.max(0, (ahoraMs - ultimo) / 3600000);
}

/** Carisma del día: pasos de hoy × alfa del clima + bonus, piso cero. */
function carisma(datos) {
    const d = datos || {};
    // ADVERSARIAL: NaN/Infinity de eventos →0 (el carisma SIEMPRE finito)
    const crudo = Number(d.eventosHoy);
    const n = Number.isFinite(crudo) ? Math.max(0, crudo) : 0;
    const alfa = esLluvia(d.clima) ? ALFA_LLUVIA : 1;
    const horas = Number(d.horasSinTocar);
    // Infinity = nunca la tocaron → también cuenta como «sin tocar24 h»
    const bonus = (esSoleado(d.clima) && horas >= HORAS_SIN_TOCAR) ? BONUS_SOLEADO : 0;
    return Math.max(PISO, Math.round((n * PASO * alfa + bonus) * 100) / 100);
}

/** Estado de ánimo: sin llorar por todo — nada de nada hoy = «todo tranquilo». */
function estadoDeAnimo(carismaHoy, datos) {
    const n = Math.max(0, Number((datos || {}).eventosHoy) || 0);
    const c = Math.max(PISO, Number(carismaHoy) || 0);
    if (n === 0) return { carisma: c, animo: 'todo tranquilo' };
    if (c >= 1) return { carisma: c, animo: 'de maravilla' };
    if (c >= 0.3) return { carisma: c, animo: 'bien' };
    return { carisma: c, animo: 'quietecita' };
}

module.exports = {
    carisma, estadoDeAnimo, eventosDeHoy, horasSinTocar, esLluvia, esSoleado,
    medianoche, PASO, ALFA_LLUVIA, BONUS_SOLEADO, HORAS_SIN_TOCAR, PISO
};
