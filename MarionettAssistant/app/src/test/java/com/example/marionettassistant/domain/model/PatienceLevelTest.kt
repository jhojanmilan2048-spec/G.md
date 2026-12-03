package com.example.marionettassistant.domain.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** Auditoría Ponytail1.59.0 (#6): la lógica de paciencia no tenía test. */
class PatienceLevelTest {

    private val min = 60_000L

    @Test
    fun umbrales_porTiempo() {
        assertEquals(PatienceLevel.PATIENT, PatienceLevel.fromTimeSinceLastInteraction(0))
        assertEquals(PatienceLevel.PATIENT, PatienceLevel.fromTimeSinceLastInteraction(30 * min - 1))
        assertEquals(PatienceLevel.PATIENT, PatienceLevel.fromTimeSinceLastInteraction(30 * min))
        assertEquals(PatienceLevel.ANNOYED, PatienceLevel.fromTimeSinceLastInteraction(2 * 60 * min))
        assertEquals(PatienceLevel.ANGRY, PatienceLevel.fromTimeSinceLastInteraction(6 * 60 * min))
        assertEquals(PatienceLevel.TSUNDERE_MAX, PatienceLevel.fromTimeSinceLastInteraction(24 * 60 * min))
    }

    @Test
    fun mensajes_cadaNivelTieneCuatro() {
        for (nivel in PatienceLevel.values()) {
            val lista = PatienceLevel.getMensajesNotificacion(nivel)
            assertEquals("$nivel debería tener4 mensajes", 4, lista.size)
            assertTrue(lista.all { it.isNotBlank() })
        }
    }

    @Test
    fun mensaje_esDeterministaYDelNivel() {
        val primero = PatienceLevel.getMensajeAleatorio(PatienceLevel.ANNOYED)
        val otraVez = PatienceLevel.getMensajeAleatorio(PatienceLevel.ANNOYED)
        // Auditoría Ponytail #1: mismo nivel y mismo día → mismo mensaje.
        assertEquals(primero, otraVez)
        assertTrue(primero in PatienceLevel.getMensajesNotificacion(PatienceLevel.ANNOYED))
    }

    @Test
    fun mensaje_cadaNivelTieneLaSuya() {
        for (nivel in PatienceLevel.values()) {
            val m = PatienceLevel.getMensajeAleatorio(nivel)
            assertTrue(m in PatienceLevel.getMensajesNotificacion(nivel))
        }
    }
}
