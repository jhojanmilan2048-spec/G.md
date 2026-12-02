package com.example.marionettassistant.domain.juegos

/**
 * RendimientoJuegos.kt — M8.1
 * ───────────────────────────
 * Traduce la salida de `dumpsys gfxinfo <paquete>` (leída con Shizuku)
 * en algo clasificable y legible. **Puro Kotlin**: se prueba en JVM.
 *
 * Umbrales: Google define frame «janky» como uno que pasa de vsync
 * (16,6 ms); menos de 5 % de janky es lo considerado fluido, hasta 15 %
 * se aguanta, más de 15 % ya se nota.
 */
object RendimientoJuegos {

    enum class Suavidad { FLUIDO, REGULAR, TIRONES, SIN_DATOS }

    data class Metrica(
        val totalFrames: Int? = null,
        val jankPct: Double? = null,
        val pct95Ms: Double? = null
    )

    /** Lee lo útil de un `dumpsys gfxinfo` (sin asumir el resto). */
    fun parsearGfxInfo(salida: String): Metrica {
        val frames = Regex("Total frames rendered:\\s*(\\d+)")
            .find(salida)?.groupValues?.get(1)?.toIntOrNull()
        val jank = Regex("Janky frames:\\s*\\d+\\s*\\(([0-9.]+)\\s*%\\)")
            .find(salida)?.groupValues?.get(1)?.toDoubleOrNull()
        val p95 = Regex("95th percentile:\\s*(\\d+)\\s*ms")
            .find(salida)?.groupValues?.get(1)?.toDoubleOrNull()
        return Metrica(totalFrames = frames, jankPct = jank, pct95Ms = p95)
    }

    /** ¿Fluido, regular o con tirones? */
    fun clasificar(m: Metrica): Suavidad = when {
        m.totalFrames != null && m.totalFrames <= 0 -> Suavidad.SIN_DATOS
        m.jankPct != null -> when {
            m.jankPct <= 5.0 -> Suavidad.FLUIDO
            m.jankPct <= 15.0 -> Suavidad.REGULAR
            else -> Suavidad.TIRONES
        }
        m.pct95Ms != null -> when {
            m.pct95Ms <= 17.0 -> Suavidad.FLUIDO
            m.pct95Ms <= 25.0 -> Suavidad.REGULAR
            else -> Suavidad.TIRONES
        }
        else -> Suavidad.SIN_DATOS
    }

    /** Etiqueta corta para la fila del juego. */
    fun resumen(m: Metrica): String = when (clasificar(m)) {
        Suavidad.SIN_DATOS -> "sin datos — juega un rato y vuelve"
        else -> buildString {
            val j = m.jankPct
            val p = m.pct95Ms
            if (j != null) {
                append(String.format(java.util.Locale.US, "%.1f%% de tirones", j))
            }
            if (j != null && p != null) append(" · ")
            if (p != null) {
                append(String.format(java.util.Locale.US, "p95 %d ms", p.toInt()))
            }
        }
    }

    /** Frase de Marionett según cómo vaya el juego. */
    fun frase(suavidad: Suavidad): String = when (suavidad) {
        Suavidad.FLUIDO -> "Va fluido. A disfrutar, que yo cuido el teléfono."
        Suavidad.REGULAR -> "Va regular: si notas tirones, cierra otras apps y probamos otra vez."
        Suavidad.TIRONES -> "Va con tirones… liberé lo que pude; ¿otra ronda?"
        Suavidad.SIN_DATOS -> "Todavía no tengo datos de este juego: juega un rato y vuelves, mido los fps."
    }
}
