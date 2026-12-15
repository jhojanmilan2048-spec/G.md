/**
 * C3 (investigación de compañía): detector de CARRICIA.
 * Desktop Mate: pat en la cabeza. Nosotros: TRES toques rápidos sobre el
 * avatar (la zona central del overlay ya manda «avatar:toque») cuentan
 * como caricia y disparan el evento de afecto + gesto de la alegría.
 *
 * Módulo puro: reloj inyectado, sin azar. Umbral y ventana ajustables;
 * tras disparar, la racha se limpia (una caricia = un disparo).
 */
'use strict';

const UMBRAL_POR_DEFECTO = 3;      // toques que cuentan como caricia
const VENTANA_MS_POR_DEFECTO = 1500; // todo en1,5 s

function crear(op) {
    const umbral = (op && op.umbral) || UMBRAL_POR_DEFECTO;
    const ventanaMs = (op && op.ventanaMs) || VENTANA_MS_POR_DEFECTO;
    let tiempos = [];

    return {
        /** Registra un toque; true = disparó caricia (y la racha se limpia). */
        toque(ahoraMs) {
            tiempos = tiempos.filter((t) => ahoraMs - t < ventanaMs);
            tiempos.push(ahoraMs);
            if (tiempos.length >= umbral) {
                tiempos = [];
                return true;
            }
            return false;
        },
        /** C9: un doble clic limpia la racha (no mezclar mirada con caricia). */
        limpiar() { tiempos = []; },
        _tiempos: () => tiempos.slice()
    };
}

module.exports = { crear, UMBRAL_POR_DEFECTO, VENTANA_MS_POR_DEFECTO };
