/**
 * C9 (investigación de compañía): «MIRA ESTO».
 * Lección de AnataSekai: doble-tap en una zona = «presta atención a
 * esto». Aquí: DOBLE CLIC sobre el avatar → ella captura la pantalla
 * (con sus ventanas invisibles, ya existente) y comenta lo que ve.
 *
 * Parte pura: el encargo del cerebro y la política de enfriamiento.
 * La captura y el LLM viven en main.js (pegamento con Electron).
 */
'use strict';

const ENFRIAMIENTO_MS = 15000; // una mirada cada15 s como máximo

/** ¿Toca mirar? Nunca en paralelo ni seguidas. */
function puedeMirar(ahoraMs, ultimaMs, mirando, enfriamiento) {
    const espera = typeof enfriamiento === 'number' ? enfriamiento : ENFRIAMIENTO_MS;
    if (mirando) return false;
    // ADVERSARIAL: tiempo no finito → no se arriesga una mirada.
    if (!Number.isFinite(ahoraMs)) return false;
    const ult = Number.isFinite(ultimaMs) ? ultimaMs : 0;
    if (ult <= 0) return true;
    return (ahoraMs - ult) >= espera;
}

/**
 * Encargo del cerebro: reutiliza el sistema del Pulso («habla tú
 * primero, una burbuja, hora local de verdad») + los elementos de la
 * visión.
 */
function armarEncargo(listaElementos, horaTexto) {
    const hora = String(horaTexto || '').trim();
    return [
        'GESTO: doble clic sobre ti = «mira esto». Estos son los elementos',
        'que tus ojos detectan en la pantalla AHORA:',
        String(listaElementos || '(no detecté elementos)').slice(0, 3500),
        hora ? 'HORA LOCAL: ' + hora : '',
        'Comenta UNA cosa que llame la atención o resume qué hay en una',
        'frase; máximo35 palabras; sin listas; sin emojis.'
    ].filter(Boolean).join('\n\n');
}

module.exports = { puedeMirar, armarEncargo, ENFRIAMIENTO_MS };
