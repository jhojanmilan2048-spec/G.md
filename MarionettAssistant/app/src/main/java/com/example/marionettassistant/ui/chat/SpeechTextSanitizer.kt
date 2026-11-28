package com.example.marionettassistant.ui.chat

/** Quita enlaces y fuentes del texto antes de enviarlo al TTS de Android. */
object SpeechTextSanitizer {
    private val urlDetection = Regex("""https?://\S+""", RegexOption.IGNORE_CASE)
    private val sourceHeading = Regex(
        "(?im)^\\s*(?:fuentes consultadas|fuentes)\\s*:\\s*$"
    )
    private val markdownLink = Regex("""\[([^\]]+)]\((https?://[^)]+)\)""", RegexOption.IGNORE_CASE)
    private val browserCitation = Regex("""【\d+(?:†[^】]*)?】""")
    private val urlRemoval = Regex("""https?://[^\s)]+""", RegexOption.IGNORE_CASE)
    private val whitespace = Regex("\\s+")

    fun paraVoz(texto: String): String {
        val tieneEnlaces = urlDetection.containsMatchIn(texto)
        val inicioFuentes = sourceHeading.find(texto)?.range?.first
        val textoSinFuentes = inicioFuentes?.let { texto.substring(0, it) } ?: texto
        val conTitulos = markdownLink.replace(textoSinFuentes, "$1")
        val sinCitas = browserCitation.replace(conTitulos, "")
        val limpio = whitespace.replace(urlRemoval.replace(sinCitas, ""), " ").trim()

        if (!tieneEnlaces) return limpio
        if (limpio.isBlank()) return "Las fuentes están en el chat."
        val separador = if (limpio.last() in setOf('.', '!', '?', '…')) " " else ". "
        return "$limpio${separador}Las fuentes están en el chat."
    }
}
