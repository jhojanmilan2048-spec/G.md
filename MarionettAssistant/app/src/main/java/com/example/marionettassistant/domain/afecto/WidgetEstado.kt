package com.example.marionettassistant.domain.afecto

/**
 * M22 — WIDGET GLANCEABLE: el estado de ella en el móvil, sin abrir la app.
 *
 * Ciencia (NN/g + presupuesto de push): superficie «glanceable» — emoji +
 * frase corta + el último aviso si es de hoy. Pura, total y determinista
 * (misma entrada, misma salida; jamás azar): sale de [EstadoTsundere]
 * (su ánimo, su paciencia y su hora) — nunca de personalidad nueva
 * (regla16: la voz vive solo en TsunderePersonality).
 */
object WidgetEstado {

    /** Lo que pinta el widget. [aviso] = último mensaje proactivo de HOY. */
    data class Vista(
        val emoji: String,
        val frase: String,
        val aviso: String?
    )

    /**
     * @param animo ánimo0..1 ([Animo]).
     * @param paciencia paciencia0..100 (Room, fuente de verdad).
     * @param hora hora local0..23.
     * @param aviso último aviso proactivo; solo se pinta si no está vacío.
     */
    fun vista(animo: Float, paciencia: Int, hora: Int, aviso: String? = null): Vista {
        val e = EstadoTsundere.calcular(animo, paciencia, hora)
        val emoji = when {
            e.humor.contains("silencio") || e.humor.contains("cortante") -> "😤"
            e.fatiga == EstadoTsundere.Fatiga.AGOTADA -> "😴"
            e.fatiga == EstadoTsundere.Fatiga.CANSADA -> "🥱"
            e.humor.contains("apagada") -> "😕"
            e.humor.contains("adormilada") -> "😪"
            e.humor.contains("animada") -> "✨"
            else -> "🙂"
        }
        val frase = "${e.animoLabel} · ${e.fatiga.etiqueta}"
        val avisoLimpio = aviso?.trim()?.takeIf { it.isNotEmpty() }?.take(90)
        return Vista(emoji, frase, avisoLimpio)
    }
}
