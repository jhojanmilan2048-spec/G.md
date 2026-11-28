package com.example.marionettassistant.data.local

/**
 * Decide **cómo** analizar una captura antes de gastar tiempo en ello.
 *
 * El orden de preferencia va de lo más barato a lo más caro:
 * 1. `CACHED`: misma pantalla que la vez anterior y misma pregunta → respuesta ya calculada.
 * 2. `OCR_AND_VISION`: OCR + perceptor visual + Gemma texto (la ruta rápida completa).
 * 3. `OCR_ONLY`: OCR + Gemma texto (sin perceptor instalado o con poca RAM).
 * 4. `VISION_FALLBACK`: el método lento de antes (Gemma mira la imagen), solo si no hay OCR
 *    disponible, para no dejar a la persona sin función.
 *
 * Objeto puro y determinista: se prueba en JVM.
 */
object ScreenAnalysisPlan {

    /** RAM mínima para cargar el perceptor junto a Gemma. */
    const val MIN_RAM_FOR_VISION_MB = 2_400L

    enum class Path {
        CACHED,
        OCR_AND_VISION,
        OCR_ONLY,
        VISION_FALLBACK
    }

    data class Decision(
        val path: Path,
        val usePerceptor: Boolean,
        val reason: String
    )

    /**
     * @param sameFrameAndQuestion `true` si la huella de pantalla y la pregunta coinciden con
     *   el último análisis correcto.
     * @param perceptorInstalled el modelo de percepción está descargado y verificado.
     * @param availableRamMb memoria disponible medida justo antes de analizar.
     * @param ocrAvailable el OCR local respondió (o se espera que responda).
     * @param lowMemory el sistema informa presión de memoria.
     */
    fun decide(
        sameFrameAndQuestion: Boolean,
        perceptorInstalled: Boolean,
        availableRamMb: Long,
        ocrAvailable: Boolean,
        lowMemory: Boolean
    ): Decision {
        if (sameFrameAndQuestion) {
            return Decision(Path.CACHED, usePerceptor = false, reason = "misma pantalla y pregunta")
        }
        if (!ocrAvailable) {
            return Decision(
                Path.VISION_FALLBACK,
                usePerceptor = false,
                reason = "OCR no disponible; se usa la ruta anterior"
            )
        }
        val canUsePerceptor = perceptorInstalled && !lowMemory &&
            availableRamMb >= MIN_RAM_FOR_VISION_MB
        return if (canUsePerceptor) {
            Decision(
                Path.OCR_AND_VISION,
                usePerceptor = true,
                reason = "OCR + perceptor + Gemma texto"
            )
        } else {
            val motivo = when {
                !perceptorInstalled -> "perceptor no instalado"
                lowMemory -> "presión de memoria"
                else -> "RAM disponible insuficiente ($availableRamMb MB)"
            }
            Decision(Path.OCR_ONLY, usePerceptor = false, reason = "OCR + Gemma texto ($motivo)")
        }
    }

    /**
     * Pregunta dirigida al perceptor: se le pide lo que el OCR no puede dar (objetos, gráficos,
     * estado de la interfaz), en una sola frase y sin pedirle que razone.
     */
    fun perceptorPrompt(question: String): String = buildString {
        append("Describe en una sola frase y en español qué muestra esta captura de pantalla: ")
        append("qué app o pantalla es, qué elementos gráficos hay (imágenes, gráficos, mapas, vídeo, ")
        append("colores, estados como seleccionado o deshabilitado) y cualquier detalle visual que ")
        append("no sea texto. No transcribas el texto y no opines. ")
        append("Pregunta de la persona: ")
        append(question.trim().take(160))
    }
}
