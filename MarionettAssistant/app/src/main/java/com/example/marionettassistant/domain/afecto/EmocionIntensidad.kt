package com.example.marionettassistant.domain.afecto

import kotlin.math.roundToInt

/**
 * M21 — INTENSIDAD EMOCIONAL CONTINUA (0..100) para su cara y su cuerpo.
 *
 * Ciencia (CHI'25/26 · EmoShortcuts · SmartAgent): la intensidad es
 * CONTINUA y co-determinada, y el espejo exacto NO es lo más gustado —
 * aquí manda una regla ADAPTIVA y determinista (misma entrada, misma
 * salida; jamás azar):
 *
 *  - baseline por emoción (tabla BASE);
 *  - su ánimo alto amplifica lo positivo y CONTIENE lo negativo
 *    (anti-espejo: ella no replica tu estado, lo traduce);
 *  - la fatiga apaga todo un poco (cuerpo y cara bajan de voltaje).
 *
 * NEUTRAL base0 →0: no toda emoción mueve nada.
 */
object EmocionIntensidad {

    private val BASE = mapOf(
        "NEUTRAL" to 0, "THINKING" to 30, "SLEEPY" to 35, "CONFUSED" to 45,
        "SHY" to 50, "WORRIED" to 55, "EMBARRASSED" to 55, "SARCASTIC" to 55,
        "IMPATIENT" to 60, "HAPPY" to 60, "TSUNDERE" to 65, "SURPRISED" to 70,
        "ANGRY" to 75, "EXCITED" to 85
    )

    private val POSITIVAS = setOf(
        "HAPPY", "EXCITED", "EMBARRASSED", "SHY", "SURPRISED"
    )
    private val NEGATIVAS = setOf(
        "ANGRY", "WORRIED", "SLEEPY", "IMPATIENT", "SARCASTIC", "CONFUSED"
    )

    /**
     * @param animo ánimo de ella0..1 (1 = de por sí eufórica).
     * @param fatiga fatiga de ella0..1 (1 = agotada).
     * @return intensidad0..95 (NEUTRAL siempre0).
     */
    fun calcular(emocion: String, animo: Double, fatiga: Double): Int {
        val base = BASE[emocion] ?: 45
        if (base == 0) return 0
        val a = animo.coerceIn(0.0, 1.0)
        val f = fatiga.coerceIn(0.0, 1.0)
        val factorAnimo = when {
            emocion in POSITIVAS -> 0.8 + 0.4 * a   // ánimo alto: la suelta
            emocion in NEGATIVAS -> 1.2 - 0.4 * a   // ánimo alto: la CONTIENE
            else -> 1.0
        }
        val factorFatiga = 1 - 0.30 * f
        return (base * factorAnimo * factorFatiga).roundToInt().coerceIn(0, 95)
    }
}
