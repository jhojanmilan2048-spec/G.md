package com.example.marionettassistant

import com.example.marionettassistant.core.personality.TsunderePersonality
import org.junit.After
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * M45-r9 (N5) — el nombre del usuario es ESTADO (M45-r1) y los prompts se
 * reconstruyen al cambiarlo. Prueba pura en JVM: el objeto no toca Android.
 */
class TsunderePersonalityTest {

    @After
    fun restaurar() {
        // El objeto es global: dejarlo como lo deja la app al arrancar.
        TsunderePersonality.fijarNombreUsuario(TsunderePersonality.USER_NAME)
    }

    @Test
    fun `el nombre se fija y los prompts se reconstruyen en vivo`() {
        TsunderePersonality.fijarNombreUsuario("Milan")
        assertTrue(TsunderePersonality.nombreUsuario == "Milan")
        assertTrue(TsunderePersonality.SYSTEM_PROMPT.contains("personal de Milan"))
        assertFalse(TsunderePersonality.SYSTEM_PROMPT.contains("personal de Jhojan"))
        assertTrue(TsunderePersonality.OFFLINE_SYSTEM_PROMPT.contains("asistente personal de Milan"))
        // El rasgo de identidad usa el nombre vigente.
        assertTrue(TsunderePersonality.SYSTEM_PROMPT.contains("el usuario se llama Milan"))
    }

    @Test
    fun `los proactivos furiosos gritan el nombre vigente`() {
        TsunderePersonality.fijarNombreUsuario("Milan")
        assertTrue(TsunderePersonality.MENSAJES_PROACTIVOS_FURIOSOS.first().startsWith("¡MILAN!"))
    }

    @Test
    fun `rechazos que no cambian nada`() {
        TsunderePersonality.fijarNombreUsuario("Milan")
        TsunderePersonality.fijarNombreUsuario("A") // demasiado corto
        assertTrue(TsunderePersonality.nombreUsuario == "Milan")
        TsunderePersonality.fijarNombreUsuario("Marionett") // su propio nombre
        assertTrue(TsunderePersonality.nombreUsuario == "Milan")
        TsunderePersonality.fijarNombreUsuario("x".repeat(25)) // demasiado largo
        assertTrue(TsunderePersonality.nombreUsuario == "Milan")
    }

    @Test
    fun `normaliza espacios y respeta mayusculas iniciales`() {
        TsunderePersonality.fijarNombreUsuario("  ana   maria  ")
        assertTrue(TsunderePersonality.nombreUsuario == "ana maria")
        assertTrue(TsunderePersonality.SYSTEM_PROMPT.contains("personal de ana maria"))
    }
}
