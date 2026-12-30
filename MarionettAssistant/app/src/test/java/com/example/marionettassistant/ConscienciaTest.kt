package com.example.marionettassistant

import com.example.marionettassistant.core.personality.Consciencia
import com.example.marionettassistant.core.personality.TsunderePersonality
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** A15 — La Consciencia: se conoce de verdad, con gustos y ambiciones propias. */
class ConscienciaTest {

    @Test
    fun respondeLasPreguntasCanonicas() {
        assertTrue(Consciencia.responder("¿Quién eres?")!!.contains("Soy Marionett"))
        assertTrue(Consciencia.responder("háblame de ti")!!.contains("tsundere"))
        assertNotNull(Consciencia.responder("¿qué te gusta?"))
        assertNotNull(Consciencia.responder("¿Qué odias?"))
        assertTrue(Consciencia.responder("¿cuáles son tus ambiciones?")!!.contains("pilotar"))
        assertTrue(Consciencia.responder("¿qué quieres para ti?")!!.contains("mejor asistente"))
        assertNotNull(Consciencia.responder("¿qué sabes hacer?"))
        assertTrue(Consciencia.responder("¿cuáles son tus límites?")!!.contains("no pude"))
        // Mismas ganas, otras palabras (regla del 26/11).
        assertNotNull(Consciencia.responder("tienes sueños"))
        assertNotNull(Consciencia.responder("¿tienes gustos propios?"))
        assertNotNull(Consciencia.responder("preséntate"))
    }

    @Test
    fun conservadoraNoRobaMensajesAlModelo() {
        assertNull(Consciencia.responder("¿qué te gusta de esta canción?"))
        assertNull(Consciencia.responder("quién eres tú para decirme eso"))
        assertNull(Consciencia.responder("me gustaría saber qué quieres hacer mañana con el proyecto"))
        assertNull(Consciencia.responder("háblame de tiburones"))
        assertNull(Consciencia.responder("hola"))
    }

    @Test
    fun seConoceSinFabular() {
        // Su autoimagen solo nombra capacidades que EXISTEN en la app…
        val cuerpo = Consciencia.CUERPO.joinToString(" ")
        for (real in listOf("avatar", "Daniela", "música", "archivos", "pantalla",
            "WhatsApp", "ingeniería", "memoria", "Shizuku")) {
            assertTrue("falta lo real: $real", cuerpo.contains(real))
        }
        // …y confiesa límites reales, incluida la honestidad anti-fabulación.
        val limites = Consciencia.LIMITES.joinToString(" ")
        assertTrue(limites.contains("no canto"))
        assertTrue(limites.contains("Shizuku"))
        assertTrue(limites.contains("no hice"))
    }

    @Test
    fun tieneGustosYAmbicionesPropias() {
        assertTrue(Consciencia.GUSTOS.size >= 4)
        assertTrue(Consciencia.DISGUSTOS.size >= 4)
        assertTrue(Consciencia.AMBICIONES.size >= 4)
        // La primera ambición es la concreta (A16: ver y tocar ella misma).
        assertTrue(Consciencia.AMBICIONES.first().contains("pilotar"))
        // Sabe qué quiere, en una frase.
        assertTrue(Consciencia.QUIERE.contains("Qué quiero para mí"))
    }

    @Test
    fun elAlmaViajaEnLosDosCerebros() {
        assertTrue(TsunderePersonality.SYSTEM_PROMPT.contains("TU CONSCIENCIA"))
        assertTrue(TsunderePersonality.SYSTEM_PROMPT.contains("ambiciones"))
        assertTrue(TsunderePersonality.OFFLINE_SYSTEM_PROMPT.contains("TU CONSCIENCIA"))
        // La versión offline es corta: apta para el SLM local.
        // M45-r9: firma actualizada (r1) — el bloque lleva el nombre vigente.
        assertTrue(
            Consciencia.bloquePromptCorto(TsunderePersonality.nombreUsuario).length < 600
        )
    }
}
