package com.example.marionettassistant

import com.example.marionettassistant.service.WhatsAppScheduledMessageInput
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class WhatsAppScheduledMessageInputTest {

    @Test
    fun normalizesInternationalPhoneNumberToAsciiDigits() {
        assertEquals("51987654321", WhatsAppScheduledMessageInput.normalizePhoneNumber("+51 987 654 321"))
        assertEquals("442071838750", WhatsAppScheduledMessageInput.normalizePhoneNumber("00 44 20 7183 8750"))
        assertNull(WhatsAppScheduledMessageInput.normalizePhoneNumber("+51 123"))
        assertNull(WhatsAppScheduledMessageInput.normalizePhoneNumber("51987654321"))
        assertNull(WhatsAppScheduledMessageInput.normalizePhoneNumber("+٥١٩٨٧٦٥٤٣٢١"))
        assertNull(WhatsAppScheduledMessageInput.normalizePhoneNumber("1234567890123456"))
    }

    @Test
    fun trimsAndBoundsChatTitleAndMessage() {
        assertEquals("María", WhatsAppScheduledMessageInput.normalizeChatTitle("  María  "))
        assertNull(WhatsAppScheduledMessageInput.normalizeChatTitle("  "))
        assertNull(WhatsAppScheduledMessageInput.normalizeChatTitle("x".repeat(121)))
        assertEquals("Hola", WhatsAppScheduledMessageInput.normalizeMessage("  Hola  "))
        assertNull(WhatsAppScheduledMessageInput.normalizeMessage("\n  "))
        assertNull(WhatsAppScheduledMessageInput.normalizeMessage("x".repeat(1_501)))
    }

    @Test
    fun requiresAtLeastOneMinuteOfLeadTime() {
        val now = 1_000_000L
        assertFalse(WhatsAppScheduledMessageInput.isTimeValid(now + 59_999L, now))
        assertTrue(WhatsAppScheduledMessageInput.isTimeValid(now + 60_000L, now))
    }

    @Test
    fun chatTitleComparisonIsTrimmedAndCaseInsensitive() {
        assertTrue(WhatsAppScheduledMessageInput.sameChatTitle("  María Pérez ", "maría pérez"))
        assertFalse(WhatsAppScheduledMessageInput.sameChatTitle("María Pérez (2)", "María Pérez"))
        assertFalse(WhatsAppScheduledMessageInput.sameChatTitle(null, "María Pérez"))
    }
}
