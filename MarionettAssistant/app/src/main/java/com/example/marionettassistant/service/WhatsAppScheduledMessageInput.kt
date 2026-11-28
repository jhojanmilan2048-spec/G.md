package com.example.marionettassistant.service

/** Validación pura para mantener los datos programados acotados y predecibles. */
object WhatsAppScheduledMessageInput {
    const val MIN_LEAD_TIME_MS = 60_000L
    const val MAX_CHAT_TITLE_CHARS = 120
    const val MAX_MESSAGE_CHARS = 1_500

    fun normalizePhoneNumber(raw: String): String? {
        val internationalInput = raw.trim()
        if (!internationalInput.startsWith("+") && !internationalInput.startsWith("00")) return null
        var digits = internationalInput.filter { it in '0'..'9' }
        if (digits.startsWith("00")) digits = digits.drop(2)
        return digits.takeIf { it.length in 8..15 }
    }

    fun normalizeChatTitle(raw: String): String? = raw.trim()
        .takeIf { it.isNotEmpty() && it.length <= MAX_CHAT_TITLE_CHARS }

    fun normalizeMessage(raw: String): String? = raw.trim()
        .takeIf { it.isNotEmpty() && it.length <= MAX_MESSAGE_CHARS }

    fun isTimeValid(scheduledAtMillis: Long, nowMillis: Long): Boolean =
        scheduledAtMillis >= nowMillis + MIN_LEAD_TIME_MS

    fun sameChatTitle(current: String?, expected: String): Boolean =
        current?.trim()?.equals(expected.trim(), ignoreCase = true) == true
}
