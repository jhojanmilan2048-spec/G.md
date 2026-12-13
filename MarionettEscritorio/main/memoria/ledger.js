/**
 * LEDGER de la relación (V1 tsundere): apodos, promesas y agravios.
 *
 * La diferencia entre una tsundere de utilería y una con memoria es ESTO:
 * «me prometiste X hace tres días» solo se puede decir si alguien lo
 * apuntó. El ledger es un JSON chico en el dir de datos, alimentado por
 * el clasificador de eventos (persona/eventos.js) y leído al armar el
 * mensaje de sistema (persona/nucleo.js → resumen()).
 *
 * Reglas:
 *  - Append controlado con topes (nada crece sin límite).
 *  - Un agravio se marca reparado con una disculpa o promesa cumplida —
 *    NO con el paso del tiempo (decaimiento asimétrico, como los ejes).
 *  - «borra tu rencor» limpia agravios y lo deja anotado.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const TOPES = { apodos: 3, promesas: 8, agravios: 8 };

function rutaDe(dirDatos) { return path.join(dirDatos, 'memorias', 'ledger.json'); }

function leer(dirDatos) {
    try {
        const d = JSON.parse(fs.readFileSync(rutaDe(dirDatos), 'utf8'));
        return { apodos: d.apodos || [], promesas: d.promesas || [], agravios: d.agravios || [] };
    } catch (_e) { return { apodos: [], promesas: [], agravios: [] }; }
}

function guardar(dirDatos, datos) {
    const ruta = rutaDe(dirDatos);
    fs.mkdirSync(path.dirname(ruta), { recursive: true });
    const tmp = ruta + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(datos, null, 1), 'utf8');
    fs.renameSync(tmp, ruta);   // escritura atómica: nunca medio ledger
}

/** Registra lo que el evento implique para la libreta. */
function registrarEvento(dirDatos, evento, pista, ts) {
    const d = leer(dirDatos);
    let cambio = false;
    if (evento === 'nickname_used' && pista) {
        if (!d.apodos.includes(pista)) {
            d.apodos = d.apodos.concat(pista).slice(-TOPES.apodos);
            cambio = true;
        }
    } else if (evento === 'promise_made' && pista) {
        d.promesas = d.promesas.concat({ texto: pista, ts, estado: 'pendiente' }).slice(-TOPES.promesas);
        cambio = true;
    } else if (evento === 'promise_kept') {
        const p = d.promesas.find((x) => x.estado === 'pendiente');
        if (p) { p.estado = 'cumplida'; cambio = true; }
    } else if (evento === 'promise_broken') {
        const p = d.promesas.find((x) => x.estado === 'pendiente');
        if (p) p.estado = 'rota';
        d.agravios = d.agravios.concat({ texto: 'promesa rota: ' + (p ? p.texto : pista || ''), ts, reparado: false }).slice(-TOPES.agravios);
        cambio = true;
    } else if (evento === 'insult' || evento === 'criticism_of_her') {
        d.agravios = d.agravios.concat({ texto: pista || evento, ts, reparado: false }).slice(-TOPES.agravios);
        cambio = true;
    }
    // Reparación: una disculpa o una promesa cumplida cierra UN agravio
    // (el más antiguo). Reparar de a uno: el perdón se gana, no se regala.
    if (evento === 'apology' || evento === 'promise_kept') {
        const a = d.agravios.find((x) => !x.reparado);
        if (a) { a.reparado = true; cambio = true; }
    }
    if (cambio) guardar(dirDatos, d);
    return cambio;
}

/** Una línea compacta para el prompt (o '' si no hay nada que contar). */
function resumen(dirDatos) {
    const d = leer(dirDatos);
    const partes = [];
    if (d.apodos.length) partes.push('te dice «' + d.apodos[d.apodos.length - 1] + '»');
    const pendientes = d.promesas.filter((p) => p.estado === 'pendiente');
    if (pendientes.length) partes.push('promesa pendiente: «' + pendientes[pendientes.length - 1].texto + '»');
    const abiertos = d.agravios.filter((a) => !a.reparado);
    if (abiertos.length) partes.push('herida sin disculpa: «' + abiertos[abiertos.length - 1].texto + '»');
    return partes.join('; ');
}

/** «borra tu rencor»: perdón explícito, queda constancia. */
function perdonar(dirDatos) {
    const d = leer(dirDatos);
    const n = d.agravios.filter((a) => !a.reparado).length;
    d.agravios = [];
    guardar(dirDatos, d);
    return n;
}

module.exports = { leer, guardar, registrarEvento, resumen, perdonar, TOPES, rutaDe };
