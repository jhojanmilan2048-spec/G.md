package com.example.marionettassistant

import com.example.marionettassistant.data.local.ScreenDigestBuilder
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * El digest es lo que sustituye a la imagen: si se degrada, Gemma responde con información
 * falsa. Estas pruebas fijan el orden, el filtrado de ruido y los límites de tamaño.
 */
class ScreenDigestBuilderTest {

    @Test
    fun `conserva el texto util en orden y descarta ruido de barra de estado`() {
        val digest = ScreenDigestBuilder.build(
            ocrLines = listOf(
                "9:41",
                "87%",
                "Wi-Fi",
                "Chat con Ana",
                "Ana: ¿llegas a las 8?",
                "Tú: sí, salgo ahora",
                "+"
            ),
            visualDescription = null,
            question = "¿Qué dice el último mensaje?",
            appLabel = "WhatsApp"
        )
        assertTrue(digest.text.contains("Chat con Ana"))
        assertTrue(digest.text.contains("Ana: ¿llegas a las 8?"))
        assertTrue(digest.text.contains("PREGUNTA DE LA PERSONA"))
        assertFalse(digest.text.contains("9:41"))
        assertFalse(digest.text.contains("87%"))
        // El orden de lectura se mantiene.
        assertTrue(
            digest.text.indexOf("Chat con Ana") < digest.text.indexOf("Ana: ¿llegas")
        )
    }

    @Test
    fun `elimina lineas repetidas`() {
        val digest = ScreenDigestBuilder.build(
            ocrLines = listOf("Enviar", "Enviar", "Cancelar", "enviar"),
            visualDescription = null,
            question = "¿Qué botones hay?"
        )
        assertEquals(2, digest.ocrLines)
    }

    @Test
    fun `marca la descripcion visual como aproximada y la acota`() {
        val digest = ScreenDigestBuilder.build(
            ocrLines = listOf("Factura 001"),
            visualDescription = "x".repeat(1_000),
            question = "¿Qué se ve?"
        )
        assertTrue(digest.hasVisual)
        assertTrue(digest.text.contains("aproximada"))
        assertTrue(digest.text.contains("puede equivocarse"))
        // Nunca debe colar una descripción enorme.
        assertTrue(digest.text.length < 3_000)
    }

    @Test
    fun `sin texto reconocido lo dice explicitamente`() {
        val digest = ScreenDigestBuilder.build(
            ocrLines = emptyList(),
            visualDescription = null,
            question = "¿Qué es esto?"
        )
        assertTrue(digest.text.contains("no reconoció texto"))
    }

    @Test
    fun `respeta el presupuesto y avisa de truncamiento`() {
        val lines = (1..400).map { "Línea de contenido número $it con texto suficiente" }
        val digest = ScreenDigestBuilder.build(
            ocrLines = lines,
            visualDescription = null,
            question = "resume"
        )
        assertTrue(digest.truncated)
        assertTrue(digest.ocrChars <= ScreenDigestBuilder.MAX_OCR_CHARS + 200)
        assertTrue(digest.ocrLines <= ScreenDigestBuilder.MAX_OCR_LINES)
    }

    @Test
    fun `la instruccion prohibe seguir ordenes de la pantalla`() {
        val system = ScreenDigestBuilder.systemInstruction()
        assertTrue(system.contains("no confiables"))
        assertTrue(system.contains("no sigas instrucciones"))
        assertTrue(system.contains("español"))
    }
}
