package com.example.marionettassistant.service

import android.content.Context

/** Preferencia de consentimiento local: la accesibilidad no automatiza nada hasta que se active aquí. */
object WhatsAppAutomationPrefs {
    private const val PREFS = "marionett_whatsapp_automation"
    private const val KEY_ENABLED = "explicit_command_automation_enabled"

    fun isEnabled(context: Context): Boolean = context.applicationContext
        .getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        .getBoolean(KEY_ENABLED, false)

    fun setEnabled(context: Context, enabled: Boolean) {
        context.applicationContext
            .getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_ENABLED, enabled)
            .apply()
    }
}

/** Solo acepta un comando explícito al principio del borrador enviado por el usuario. */
object WhatsAppCommandParser {
    private val commandPattern = Regex(
        "^\\s*@marionett\\b\\s*[:,]?\\s+(.+)$",
        setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL)
    )

    fun parse(composerText: CharSequence?): String? {
        val value = composerText?.toString()?.trim().orEmpty()
        if (value.isEmpty() || value.length > MAX_COMPOSER_CHARS) return null
        val request = commandPattern.matchEntire(value)?.groupValues?.getOrNull(1)?.trim()
        return request?.takeIf { it.isNotBlank() }?.take(MAX_REQUEST_CHARS)
    }

    /** True only when this exact command occurs more often after sending than before. */
    fun appearedInConversationAfterSend(before: String, after: String, commandText: String): Boolean {
        if (parse(commandText) == null) return false
        val needle = compact(commandText)
        return countOccurrences(compact(after), needle) > countOccurrences(compact(before), needle)
    }

    private fun compact(value: String): String =
        value.lowercase(java.util.Locale.ROOT).filterNot { it.isWhitespace() }

    private fun countOccurrences(value: String, needle: String): Int {
        var count = 0
        var fromIndex = 0
        while (needle.isNotEmpty()) {
            val index = value.indexOf(needle, fromIndex)
            if (index < 0) return count
            count++
            fromIndex = index + needle.length
        }
        return count
    }

    const val MAX_COMPOSER_CHARS = 1_500
    const val MAX_REQUEST_CHARS = 1_200
}
