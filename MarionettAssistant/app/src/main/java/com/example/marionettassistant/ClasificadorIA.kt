package com.example.marionettassistant

import android.content.Context
import java.util.Locale

/**
 * Clasificador por palabras clave (no ejecuta inferencia de TensorFlow Lite).
 * Se conserva el parámetro Context para no romper posibles integraciones futuras.
 */
class ClasificadorIA(@Suppress("UNUSED_PARAMETER") context: Context) {

    fun clasificar(texto: String): String {
        val textoNormalizado = texto.lowercase(Locale.ROOT)
        return when {
            textoNormalizado.contains("albion") ||
                    textoNormalizado.contains("minecraft") ||
                    textoNormalizado.contains("plata") -> "Gamer"

            textoNormalizado.contains("resumen") ||
                    textoNormalizado.contains("tarea") ||
                    textoNormalizado.contains("libro") -> "Estudio"

            else -> "General"
        }
    }
}
