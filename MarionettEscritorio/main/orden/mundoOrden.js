'use strict';

/**
 * E14 — «ve a tu mundo» / «vuelve conmigo»: reconocimiento puro de la
 * orden de entrar o salir del cuarto 3D. Port conservador de
 * OrdenDeMundo.kt: frase entera y corta; lo dudoso lo contesta el modelo.
 * Reglas: sin azar; sin dependencias.
 */

const RE_ENTRAR =
    /^(ve|vete|entra|anda|pasa) (a|para) tu (mundo|cuarto|casa|habitacion)$|^(muestrame|ensename|quiero ver) tu (mundo|cuarto|casa|habitacion)$|^abre tu (mundo|cuarto)$/;
// Ojo: nada de verbos pelados («vuelve», «sal») — robarían mensajes.
const RE_SALIR =
    /^(sal|salte) (de|del) tu (mundo|cuarto|casa|habitacion)$|^(vuelve|regresa) (conmigo|aqui|al chat)$|^cierra tu (mundo|cuarto)$/;

/** true = entrar, false = salir, null = no es orden de mundo. */
function interpretar(texto) {
    const t = String(texto || '')
        .toLowerCase()
        .replace(/[áà]/g, 'a').replace(/[éè]/g, 'e').replace(/[íì]/g, 'i')
        .replace(/[óò]/g, 'o').replace(/[úù]/g, 'u')
        .replace(/[¡!¿?.,;:]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (t.split(' ').length > 7) return null;
    if (RE_ENTRAR.test(t)) return true;
    if (RE_SALIR.test(t)) return false;
    return null;
}

module.exports = { interpretar };
