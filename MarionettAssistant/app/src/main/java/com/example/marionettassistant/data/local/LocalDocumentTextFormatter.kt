package com.example.marionettassistant.data.local

internal data class NumberedLocalText(
    val content: String,
    val truncated: Boolean
)

/** Adds stable, one-based source line markers while respecting the extracted-text budget. */
internal object LocalDocumentTextFormatter {
    fun numberLines(text: String, maxChars: Int): NumberedLocalText {
        require(maxChars > 0) { "maxChars must be positive" }
        val numbered = StringBuilder()
        var truncated = false
        for ((index, line) in text.split('\n').withIndex()) {
            if (numbered.length >= maxChars) {
                truncated = true
                break
            }
            val formatted = "Línea ${index + 1}: $line\n"
            val remaining = maxChars - numbered.length
            if (formatted.length > remaining) {
                numbered.append(formatted.take(remaining))
                truncated = true
                break
            }
            numbered.append(formatted)
        }
        return NumberedLocalText(numbered.toString(), truncated)
    }
}
