package com.example.marionettassistant.domain.orden

import java.util.Locale

/**
 * ¿Este mensaje del chat es una orden de ordenar archivos?
 *
 * Mismo espíritu que MusicCommandPolicy: puro, conservador y testeable.
 * «ordena mis archivos» es una orden; «mis archivos están ordenados» no.
 */
object OrdenCommandPolicy {

    enum class Orden { ORDENAR, DESHACER, VACIAR_PAPELERA, ESTADO }

    // Los verbos van SIN tilde: el texto se normaliza antes de comparar
    // («ordená» → «ordena»), porque el \b de Java es ASCII y una vocal
    // acentuada al final rompería la frontera de palabra.
    private val VERBOS_ORDENAR = listOf("ordena", "organiza", "limpia", "acomoda")
    private val OBJETOS = listOf(
        "archivo", "descarga", "almacenamiento", "carpeta", "memoria", "celular", "telefono"
    )

    private fun normalizar(texto: String): String = texto.lowercase(Locale.ROOT)
        .map { c ->
            when (c) {
                'á', 'à', 'ä' -> 'a'; 'é', 'è', 'ë' -> 'e'; 'í', 'ì', 'ï' -> 'i'
                'ó', 'ò', 'ö' -> 'o'; 'ú', 'ù', 'ü' -> 'u'
                else -> c
            }
        }.joinToString("")
        .replace(Regex("[¡!¿?.,;]"), " ")
        .replace(Regex("\\s+"), " ")
        .trim()

    fun interpretar(texto: String): Orden? {
        val t = normalizar(texto)

        // Deshacer el último orden
        if (Regex("\\b(deshaz|deshace|deshacer)\\b.*\\b(orden|ordenado|movimiento)").containsMatchIn(t) ||
            Regex("\\b(revierte|reverti|restaura)\\b.*\\b(archivo|orden)").containsMatchIn(t)
        ) return Orden.DESHACER

        // Vaciar la papelera de Marionett
        if (Regex("\\bvacia\\b").containsMatchIn(t) && t.contains("papelera"))
            return Orden.VACIAR_PAPELERA

        // Estado / resumen
        if (t.contains("papelera") && Regex("\\b(que|cuanto|hay|muestra|mostra)\\b").containsMatchIn(t))
            return Orden.ESTADO

        // Ordenar: verbo imperativo + objeto de archivos.
        val tieneVerbo = VERBOS_ORDENAR.any { v -> Regex("\\b$v\\b").containsMatchIn(t) }
        val tieneObjeto = OBJETOS.any { o -> t.contains(o) }
        if (tieneVerbo && tieneObjeto) return Orden.ORDENAR

        return null
    }

    /**
     * «¿Dónde pusiste/está/quedó <algo>?» → el texto a buscar en el diario,
     * o null si no es una pregunta de ubicación (1.30). Se evalúa ANTES que
     * [interpretar]: es una pregunta, no una orden. Normalización propia:
     * aquí los puntos SOBREVIVEN («recibo.pdf»).
     */
    fun consultaUbicacion(texto: String): String? {
        val t = texto.lowercase(Locale.ROOT)
            .map { c ->
                when (c) {
                    'á', 'à', 'ä' -> 'a'; 'é', 'è', 'ë' -> 'e'; 'í', 'ì', 'ï' -> 'i'
                    'ó', 'ò', 'ö' -> 'o'; 'ú', 'ù', 'ü' -> 'u'
                    else -> c
                }
            }.joinToString("")
            .replace(Regex("[¡!¿?,;]"), " ")
            .replace(Regex("\\s+"), " ")
            .trim()

        val m = Regex("\\bdonde\\s+(?:esta|estan|pusiste|quedo|quedaron|dejaste|guardaste)\\s+(.+)$").find(t)
            ?: Regex("\\b(?:encuentra|ubica|busca)(?:me)?\\s+(?:el|la|los|las|mi|mis)?\\s*(?:archivo|foto|documento|cancion|video)?\\s*(?:llamados?|llamadas?)?\\s+(.+)$").find(t)
            ?: return null
        val consulta = m.groupValues[1]
            .replace(Regex("^(el|la|los|las|mi|mis|ese|esa)\\s+"), "")
            .removeSuffix(".")
            .trim()
        return if (consulta.length >= 2) consulta else null
    }
}
