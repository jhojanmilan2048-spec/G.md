/**
 * Zonas sólidas vs. fantasma de la ventana del avatar (modo mascota).
 *
 * La magia del click-through: el mouse SOLO es capturado donde hay algo
 * que tocar (barra superior, chat, el cuerpo del avatar); en el resto de
 * la ventana los clics atraviesan hacia el escritorio y las apps de abajo,
 * como si Marionett fuera un ser posado sobre la pantalla y no un
 * rectángulo invisible que estorba.
 *
 * Módulo puro (lo usa el preload): probado con node --test.
 */
'use strict';

/** Altura de la barra de arrastre superior (px). */
const ALTO_BARRA = 40;
/** Altura de la zona de entrada de texto inferior (px). */
const ALTO_PIE = 64;

/**
 * Banda central donde "está" el cuerpo del avatar: franja horizontal del
 * 30 % al 70 % del ancho, entre la barra y el pie. Aproximación honesta:
 * medir el pixel real del canvas costaría un readPixels por movimiento.
 */
function esSobreAvatar(x, y, ancho, alto) {
    const izquierda = ancho * 0.30;
    const derecha = ancho * 0.70;
    return x >= izquierda && x <= derecha && y > ALTO_BARRA && y < alto - ALTO_PIE;
}

/**
 * ¿El punto cae en zona sólida (la ventana captura el mouse) o fantasma
 * (el clic atraviesa al escritorio)?
 * @param {string|null} tipoElemento 'ui' si el DOM reporta un control del
 *        overlay (botón, burbuja, caja de texto), cualquier otra cosa si no.
 * @param {boolean} [chatAbierto] E14.3: la banda inferior solo es sólida
 *        cuando el panel de chat está visible; cerrado, no estorba.
 */
function esSolido(x, y, ancho, alto, tipoElemento, chatAbierto) {
    if (tipoElemento === 'ui') return true;          // botones, chat, entrada
    if (y <= ALTO_BARRA) return true;                 // barra de arrastre
    if (chatAbierto && y >= alto - ALTO_PIE) return true; // panel de chat abierto
    return esSobreAvatar(x, y, ancho, alto);          // el cuerpo de ella
}

module.exports = { ALTO_BARRA, ALTO_PIE, esSobreAvatar, esSolido };
