package com.example.marionettassistant.service

import java.text.Normalizer
import java.util.Locale

/** Parser pequeño y sin dependencias Android para probar los comandos del Shimeji. */
internal object ShimejiWakePhraseParser {

    fun containsWakePhrase(text: String): Boolean {
        val words = wordTokens(text).map(::normalizeToken)
        val nameIndex = words.indexOfFirst(::isMarionettToken)
        if (nameIndex < 0) return false
        return (nameIndex + 1 until minOf(words.size, nameIndex + 5))
            .any { words[it].startsWith("activ") }
    }

    fun textAfterWakePhrase(text: String): String {
        val tokens = Regex("[\\p{L}\\p{N}]+")
            .findAll(text)
            .toList()
        val normalized = tokens.map { normalizeToken(it.value) }
        val nameIndex = normalized.indexOfFirst(::isMarionettToken)
        if (nameIndex < 0) return ""
        val activationIndex = (nameIndex + 1 until minOf(normalized.size, nameIndex + 5))
            .firstOrNull { normalized[it].startsWith("activ") }
            ?: return ""
        var endIndex = tokens[activationIndex].range.last + 1
        if (normalized.getOrNull(activationIndex + 1) == "te") {
            endIndex = tokens[activationIndex + 1].range.last + 1
        }
        return text.substring(endIndex)
            .trim()
            .trimStart(',', '.', ':', ';', '!', '?', '-', '—')
            .replace(Regex("^(?i:y|oye|por favor)\\b\\s*"), "")
            .trim()
    }

    fun isSleepCommand(text: String): Boolean {
        val words = wordTokens(text).map(::normalizeToken)
        val nameIndex = words.indexOfFirst(::isMarionettToken)
        val sleepIndex = words.indexOfFirst {
            it == "duerme" || it == "descansa" || it == "callate" ||
                it == "silencio" || it == "duermete" || it == "dormir"
        }
        val allowedPoliteness = setOf("por", "favor", "oye", "ya", "a")
        if (sleepIndex >= 0) {
            val prefix = words.take(sleepIndex)
            val suffix = words.drop(sleepIndex + 1)
            val hasName = nameIndex in prefix.indices && prefix.any(::isMarionettToken)
            val commandPrefix = prefix.all { isMarionettToken(it) || it in allowedPoliteness }
            val commandSuffix = suffix.all { it in allowedPoliteness }
            if (commandPrefix && commandSuffix && (hasName || sleepIndex == 0)) return true
        }
        val normalized = words.joinToString(" ")
        return normalized in setOf(
            "a dormir",
            "deja de escuchar",
            "deja de oirme"
        )
    }

    private fun wordTokens(text: String): List<String> =
        Regex("[\\p{L}\\p{N}]+").findAll(text).map { it.value }.toList()

    private fun isMarionettToken(token: String): Boolean = token.startsWith("marionet")

    private fun normalizeToken(token: String): String = Normalizer
        .normalize(token, Normalizer.Form.NFD)
        .replace(Regex("\\p{Mn}+"), "")
        .lowercase(Locale.ROOT)
}
