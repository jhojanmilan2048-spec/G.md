package com.example.marionettassistant.domain.afecto

/**
 * M22/M25 — WIDGET GLANCEABLE: el estado de ella en el móvil, sin abrir
 * la app.
 *
 * Ciencia (NN/g + presupuesto de push): superficie «glanceable» —
 * titular de estado + frase con su fatiga y la hora + el último aviso
 * si es de hoy. Cada estado pinta su COLOR DE ACENTO (el color es
 * dato, no emoji — regla «cero emojis»).
 *
 * Pura, total y determinista (misma entrada, misma salida; jamás
 * azar): sale de [EstadoTsundere] — nunca de personalidad nueva
 * (regla16: la voz vive solo en TsunderePersonality).
 */
object WidgetEstado {

    /** Lo que pinta el widget. [aviso] = último mensaje proactivo de HOY. */
    data class Vista(
        val titulo: String,
        val frase: String,
        val aviso: String?,
        val acento: String   // hex #RRGGBB — color del estado
    )

    /**
     * @param animo ánimo0..1 ([Animo]).
     * @param paciencia paciencia0..100 (Room, fuente de verdad).
     * @param hora hora local0..23.
     * @param aviso último aviso proactivo; solo se pinta si no está vacío.
     */
    fun vista(animo: Float, paciencia: Int, hora: Int, aviso: String? = null): Vista {
        val e = EstadoTsundere.calcular(animo, paciencia, hora)
        val titulo = when {
            e.humor.contains("silencio") || e.humor.contains("cortante") -> "CORTANTE"
            e.humor.contains("animada") -> "ANIMADA"
            e.fatiga == EstadoTsundere.Fatiga.AGOTADA -> "AGOTADA"
            e.fatiga == EstadoTsundere.Fatiga.CANSADA -> "CANSADA"
            e.humor.contains("apagada") -> "APAGADA"
            e.humor.contains("adormilada") -> "ADORMILADA"
            else -> e.animoLabel.uppercase()
        }
        val acento = when (titulo) {
            "CORTANTE" -> "#E08A8A"
            "AGOTADA" -> "#7A86C8"
            "CANSADA" -> "#8FA3C8"
            "APAGADA" -> "#9AA4B8"
            "ADORMILADA" -> "#A8A0C8"
            "ANIMADA" -> "#F0C9A0"
            else -> "#C8D0E0"
        }
        val frase = "${e.fatiga.etiqueta} · ${hora}h"
        // M29 — pulido: cortar en palabra entera con puntos suspensivos
        // (take(90) dejaba palabras a media).
        val avisoLimpio = aviso?.trim()?.takeIf { it.isNotEmpty() }?.let {
            if (it.length <= 90) it
            else it.take(89).substringBeforeLast(' ')
                .ifEmpty { it.take(89) } + "…"
        }
        return Vista(titulo, frase, avisoLimpio, acento)
    }
}
