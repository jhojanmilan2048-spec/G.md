package com.example.marionettassistant

import com.example.marionettassistant.core.personality.TsunderePersonality
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class PersonaKernelTest {
    @Test
    fun onlinePromptKeepsTheFullPersonaAndExamples() {
        val prompt = TsunderePersonality.buildOnlineSystemPrompt()

        assertTrue(prompt.contains("Eres Marionett"))
        assertTrue(prompt.contains("Jhojan"))
        assertTrue(prompt.contains("EJEMPLOS DE TONO"))
        assertTrue(prompt.contains("autolesión"))
    }

    @Test
    fun offlinePromptIsShortAndHasExactlyThreeFewShotPairs() {
        val prompt = TsunderePersonality.buildOfflineSystemPrompt()
        val userExamples = Regex("(?m)^Jhojan: ").findAll(prompt).count()

        assertEquals(3, userExamples)
        assertTrue(prompt.contains("No hay web ni Groq"))
        assertTrue(prompt.length < TsunderePersonality.buildOnlineSystemPrompt().length)
    }
}
