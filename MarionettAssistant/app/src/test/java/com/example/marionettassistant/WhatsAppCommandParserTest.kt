package com.example.marionettassistant

import com.example.marionettassistant.service.WhatsAppCommandParser
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class WhatsAppCommandParserTest {
    @Test
    fun acceptsOnlyAnExplicitCommandAtTheStart() {
        assertEquals("¿Qué dice el último mensaje?", WhatsAppCommandParser.parse("@Marionett ¿Qué dice el último mensaje?"))
        assertEquals("Resume esto", WhatsAppCommandParser.parse("  @marionett: Resume esto  "))
        assertNull(WhatsAppCommandParser.parse("Hola, @Marionett responde esto"))
        assertNull(WhatsAppCommandParser.parse("@Marionetta responde esto"))
        assertNull(WhatsAppCommandParser.parse("@Marionett"))
        assertNull(WhatsAppCommandParser.parse(null))
    }

    @Test
    fun requiresCommandToAppearAsNewVisibleConversationText() {
        val command = "@Marionett resume lo último"
        assertFalse(
            WhatsAppCommandParser.appearedInConversationAfterSend(
                before = command,
                after = command,
                commandText = command
            )
        )
        assertTrue(
            WhatsAppCommandParser.appearedInConversationAfterSend(
                before = command,
                after = "$command\n$command",
                commandText = command
            )
        )
        assertFalse(
            WhatsAppCommandParser.appearedInConversationAfterSend(
                before = "Hola",
                after = "Hola",
                commandText = command
            )
        )
    }
}
