/**
 * C8 (investigación de compañía): INTERRUPCIÓN — barge-in.
 * Lección de AnataSekai: mientras ella habla, su micrófono se apaga y
 * hay que esperar (su limitación documentada). Nosotros hacemos al
 * revés: si TÚ hablas y tus palabras llegan con algo que atender,
 * su voz se corta al instante y te responde a ti.
 *
 * Regla pura (reloj y motor fuera): corta SOLO si ella está hablando y
 * la transcripción no es ignorar — así su propia voz (si la microfona
 * escapa del eco) jamás la corta a ella sola.
 */
'use strict';

/**
 * @param {string} accion  'ignorar' | 'despertar' | 'atender' | ...
 * @param {boolean} hablando  ¿está su TTS en reproducción ahora?
 * @returns {boolean} true = cortar la voz de ella ya
 */
function debeCortar(accion, hablando) {
    if (!hablando) return false;
    if (!accion || accion === 'ignorar') return false;
    return true;
}

module.exports = { debeCortar };
