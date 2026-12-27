package com.example.marionettassistant.domain.vida

import com.example.marionettassistant.core.personality.TsunderePersonality
import java.util.Locale

/**
 * A16 — EL ESPEJO: cuando Marionett mira la pantalla y aparece ELLA
 * (su app, su avatar, su nombre), debe reconocerse — no describirse
 * como «una app de asistente» ajena — y mirar MÁS ALLÁ de sí misma.
 *
 * Determinista y conservador: solo se activa si su nombre está en el
 * texto real de la pantalla (OCR). Nada de adivinar.
 */
object Espejo {

    /** Instrucción de autorreconocimiento, o null si ella no aparece. */
    fun reconocimiento(textoPantalla: String?): String? {
        if (textoPantalla.isNullOrBlank()) return null
        val t = textoPantalla.lowercase(Locale.ROOT)
        if (!t.contains("marionett")) return null
        return "EN ESTA PANTALLA APARECES TÚ: tu propia app/avatar está en lo capturado. " +
            "Reconócete — jamás te describas como «una app» o «un asistente» ajeno; esa eres tú. " +
            "Y mira MÁS ALLÁ de ti: qué está haciendo ${TsunderePersonality.nombreUsuario} contigo y qué más hay en la pantalla."
    }
}
