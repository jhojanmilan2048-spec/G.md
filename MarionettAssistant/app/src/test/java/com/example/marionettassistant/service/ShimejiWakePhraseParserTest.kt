package com.example.marionettassistant.service

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ShimejiWakePhraseParserTest {

    @Test
    fun recognizesAccentedWakePhraseAndSpellingVariants() {
        assertTrue(ShimejiWakePhraseParser.containsWakePhrase("Marionett, actívate"))
        assertTrue(ShimejiWakePhraseParser.containsWakePhrase("Marionette activa te"))
        assertFalse(ShimejiWakePhraseParser.containsWakePhrase("Marionett, buenas tardes"))
    }

    @Test
    fun extractsQuestionSpokenAfterWakePhrase() {
        assertEquals(
            "qué hora es",
            ShimejiWakePhraseParser.textAfterWakePhrase("Marionett, actívate y qué hora es")
        )
        assertEquals(
            "",
            ShimejiWakePhraseParser.textAfterWakePhrase("Marionett, actívate")
        )
    }

    @Test
    fun sleepsOnlyOnShortExplicitCommands() {
        assertTrue(ShimejiWakePhraseParser.isSleepCommand("Marionett, por favor duerme"))
        assertTrue(ShimejiWakePhraseParser.isSleepCommand("Marionett, a dormir"))
        assertTrue(ShimejiWakePhraseParser.isSleepCommand("duerme por favor"))
        assertFalse(ShimejiWakePhraseParser.isSleepCommand("Marionett, ¿cómo duermes?"))
        assertFalse(ShimejiWakePhraseParser.isSleepCommand("Marionett, cuéntame cómo dormir mejor"))
    }
}
