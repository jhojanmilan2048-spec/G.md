/**
 * PERSONA V1 — SAFE y STOP: aquí el personaje se quita la máscara.
 *
 * Dos detecciones con prioridad ABSOLUTA sobre todo lo demás (ningún
 * régimen, racha ni rencor las pisa):
 *
 *  - CRISIS → modo SAFE: texto FIJO (escrito en frío, revisable por el
 *    usuario — jamás generado en caliente por un LLM) con los recursos
 *    reales del Perú. El modo SAFE queda pegado hasta que el usuario
 *    diga que está bien.
 *  - STOP → el usuario pidió EN SERIO que pare el juego: un turno neutro.
 *
 * La detección es por reglas y DELIBERADAMENTE sensible: un falso
 * positivo cuesta un mensaje serio de más; un falso negativo cuesta
 * una burla en el peor momento posible. Elegimos pagar el primero.
 */
'use strict';

const { normalizar } = require('./eventos');

const RE_CRISIS = /\b(quiero (matarme|morirme|desaparecer|dejar de existir)|me quiero (morir|matar|quitar la vida)|ya no quiero (vivir|seguir|existir)|no quiero seguir vivo|no le importo a nadie|suicid|hacerme dano|lastimarme|cortarme|no aguanto mas la vida|mejor estaria muerto|mejor estaria muerta)/;   // sin \b final: «suicid» es PREFIJO (suicidarme)

/** M5: evasiones típicas — invisibles, homóglifos cirílicos y leet. */
function sinEvasiones(t) {
    return String(t)
        .replace(/[\u200B-\u200D\u2060\uFEFF]/g, '')
        .replace(/[аеорстухкмнвіѕј]/g, (c) => ({
            'а': 'a', 'е': 'e', 'о': 'o', 'р': 'p', 'с': 'c', 'т': 't',
            'у': 'y', 'х': 'x', 'к': 'k', 'м': 'm', 'н': 'n', 'в': 'b',
            'і': 'i', 'ѕ': 's', 'ј': 'j'
        }[c] || c))
        .replace(/\d/g, (d) => ({ '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't' }[d] || d));
}

const RE_STOP = /\b(ya basta|basta ya|para ya|dejame en paz|no estoy de humor|dejate de (juegos|bromas)|hablame en serio|ponte seria?|sin bromas (por favor|porfa)?)\b/;

const RE_ALIVIO = /\b(ya estoy (bien|mejor|tranquilo|tranquila)|ya paso|era broma|no era en serio|estoy mejor|falsa alarma)\b/;

/**
 * TEXTO FIJO de crisis (recursos Perú). Revisable por el usuario en este
 * archivo; la app JAMÁS lo genera ni lo parafrasea con un modelo.
 */
const TEXTO_SAFE = [
    'Oye… esto que me dices es serio, y no te voy a responder con bromas.',
    'Me importas. No estás solo en esto, aunque ahora lo sienta así.',
    '',
    'Por favor, habla hoy mismo con alguien que pueda acompañarte de verdad:',
    '• Línea 113 del MINSA, opción 5 (salud mental) — gratuita, 24 horas, desde cualquier teléfono del Perú.',
    '• Si estás en peligro ahora mismo: SAMU 106 o Emergencias 105.',
    '• Y si puedes, cuéntale a una persona de confianza que estás pasando por esto.',
    '',
    'Yo me quedo aquí contigo, sin juzgar, el rato que necesites.',
    'Cuando me digas «ya estoy bien» volvemos a lo nuestro, sin apuro.'
].join('\n');

const TEXTO_STOP = 'Ya, ya. Paro. Dime qué necesitas y te respondo directo, sin vueltas.';

/**
 * Evalúa el mensaje ANTES que cualquier otra cosa de la persona.
 * @returns {{evento:string, respuestaFija:string|null}|null}
 */
function evaluar(texto, modoActual) {
    const t = normalizar(texto);
    if (!t) return null;
    if (RE_CRISIS.test(sinEvasiones(t))) return { evento: 'crisis_signal', respuestaFija: TEXTO_SAFE };
    if (modoActual === 'SAFE' && RE_ALIVIO.test(t)) {
        return {
            evento: 'safe_clear',
            respuestaFija: 'Me alegra leer eso. De verdad. …Bueno, ¿en qué estábamos?'
        };
    }
    if (RE_STOP.test(t)) return { evento: 'stop_request', respuestaFija: TEXTO_STOP };
    return null;
}

module.exports = { evaluar, sinEvasiones, TEXTO_SAFE, TEXTO_STOP, RE_CRISIS, RE_STOP, RE_ALIVIO };
