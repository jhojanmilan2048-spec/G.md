package com.example.marionettassistant.domain.voz

import java.text.Normalizer

/**
 * v1.31 — Órdenes de chat sobre la voz de Daniela. Palabras propias y
 * distintas de las del micrófono/escucha, para que nadie encienda lo que
 * no pedía (misma lección anticolisión que en la PC).
 */
object VozDanielaComandos {

    enum class Orden { INSTALAR, USAR_DANIELA, USAR_SISTEMA, PROBAR, ESTADO }

    private fun llano(texto: String): String =
        Normalizer.normalize(texto.lowercase().trim(), Normalizer.Form.NFD)
            .replace(Regex("\\p{Mn}+"), "")
            .replace(Regex("[¿?¡!.,;:]+"), "")
            .replace(Regex("\\s+"), " ")
            .trim()

    fun interpretar(texto: String): Orden? {
        val t = llano(texto)
        return when {
            Regex("^instala(me)? (tu|la|una) voz( nueva| de daniela| neuronal)?$").matches(t) ||
                Regex("^descarga(me)? (tu|la) voz( nueva| de daniela)?$").matches(t) ->
                Orden.INSTALAR

            Regex("^usa (tu|la) voz (nueva|de daniela|neuronal|local)$").matches(t) ||
                Regex("^habla como daniela$").matches(t) ->
                Orden.USAR_DANIELA

            Regex("^usa (tu|la) voz (del sistema|de siempre|vieja|de google)$").matches(t) ->
                Orden.USAR_SISTEMA

            Regex("^(prueba|proba|testea) (tu|la) voz( nueva| de daniela)?$").matches(t) ||
                Regex("^di algo( con tu voz nueva)?$").matches(t) ->
                Orden.PROBAR

            Regex("^(que|cual) voz (usas|tienes|estas usando)$").matches(t) ||
                Regex("^estado de (tu|la) voz$").matches(t) ->
                Orden.ESTADO

            else -> null
        }
    }
}
