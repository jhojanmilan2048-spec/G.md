package com.example.marionettassistant.domain.orden

import java.util.Locale

/**
 * Lo que Gemma propone es texto libre; lo que llega al sistema de archivos
 * pasa por aquí. El saneador es la frontera de seguridad del renombrado:
 * pase lo que pase con el modelo, de esta función solo sale un nombre de
 * archivo válido, corto y sin sorpresas — o null, y entonces NO se renombra.
 */
object SaneadorDeNombres {

    private const val LARGO_MAXIMO = 60

    /** Respuestas-tapón del modelo que no nombran nada. */
    private val GENERICOS = setOf(
        "archivo", "documento", "imagen", "foto", "video", "audio",
        "sin titulo", "sin_titulo", "untitled", "document", "file", "image",
        "desconocido", "nombre", "varios"
    )

    /**
     * @param propuesta texto crudo del modelo (puede traer comillas, frases…).
     * @param extension extensión original, SIEMPRE se conserva.
     * @return nombre final «Base.ext» o null si la propuesta no sirve.
     */
    fun sanear(propuesta: String, extension: String): String? {
        var base = propuesta.trim()
            // primera línea, sin viñetas ni numeración
            .lineSequence().firstOrNull()?.trim() ?: return null
        base = base
            .removePrefix("-").removePrefix("*").removePrefix("•").trim()
            .removeSurrounding("\"").removeSurrounding("'").removeSurrounding("«", "»")
            .substringBefore(':').takeIf { it.length >= 3 } ?: base
        // si el modelo incluyó la extensión, fuera: la ponemos nosotros
        if (base.contains('.')) base = base.substringBeforeLast('.')
        // solo letras/números/espacios/guiones; todo lo demás, fuera
        base = base.map { c ->
            when {
                c.isLetterOrDigit() -> c
                c == ' ' || c == '-' || c == '_' -> c
                else -> ' '
            }
        }.joinToString("")
        // espacios → guion bajo, colapsados
        base = base.trim().replace(Regex("\\s+"), "_").replace(Regex("_+"), "_")
        if (base.length > LARGO_MAXIMO) base = base.take(LARGO_MAXIMO).trimEnd('_', '-')
        if (base.length < 3) return null
        if (base.lowercase(Locale.ROOT).replace('_', ' ') in GENERICOS) return null
        if (base.all { it.isDigit() }) return null // un número no es un nombre
        val ext = extension.lowercase(Locale.ROOT).trim('.')
        return if (ext.isEmpty()) base else "$base.$ext"
    }
}
