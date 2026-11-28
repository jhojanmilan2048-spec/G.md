package com.example.marionettassistant

import com.example.marionettassistant.data.local.ScreenAnalysisPlan
import com.example.marionettassistant.data.local.ScreenFrameFingerprint
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Fija el orden de preferencia del pipeline: lo más barato primero y nunca quedarse sin
 * análisis. Son las decisiones que determinan si la pantalla se siente instantánea.
 */
class ScreenAnalysisPlanTest {

    @Test
    fun `pantalla y pregunta identicas usan la cache`() {
        val decision = ScreenAnalysisPlan.decide(
            sameFrameAndQuestion = true,
            perceptorInstalled = true,
            availableRamMb = 4_000,
            ocrAvailable = true,
            lowMemory = false
        )
        assertEquals(ScreenAnalysisPlan.Path.CACHED, decision.path)
        assertFalse(decision.usePerceptor)
    }

    @Test
    fun `con perceptor y RAM suficiente usa OCR mas vision`() {
        val decision = ScreenAnalysisPlan.decide(
            sameFrameAndQuestion = false,
            perceptorInstalled = true,
            availableRamMb = 3_000,
            ocrAvailable = true,
            lowMemory = false
        )
        assertEquals(ScreenAnalysisPlan.Path.OCR_AND_VISION, decision.path)
        assertTrue(decision.usePerceptor)
    }

    @Test
    fun `sin perceptor instalado degrada a OCR solo`() {
        val decision = ScreenAnalysisPlan.decide(
            sameFrameAndQuestion = false,
            perceptorInstalled = false,
            availableRamMb = 8_000,
            ocrAvailable = true,
            lowMemory = false
        )
        assertEquals(ScreenAnalysisPlan.Path.OCR_ONLY, decision.path)
        assertFalse(decision.usePerceptor)
        assertTrue(decision.reason.contains("no instalado"))
    }

    @Test
    fun `con poca RAM no intenta cargar el perceptor`() {
        val decision = ScreenAnalysisPlan.decide(
            sameFrameAndQuestion = false,
            perceptorInstalled = true,
            availableRamMb = ScreenAnalysisPlan.MIN_RAM_FOR_VISION_MB - 1,
            ocrAvailable = true,
            lowMemory = false
        )
        assertEquals(ScreenAnalysisPlan.Path.OCR_ONLY, decision.path)
        assertFalse(decision.usePerceptor)
    }

    @Test
    fun `con presion de memoria tampoco carga el perceptor`() {
        val decision = ScreenAnalysisPlan.decide(
            sameFrameAndQuestion = false,
            perceptorInstalled = true,
            availableRamMb = 9_000,
            ocrAvailable = true,
            lowMemory = true
        )
        assertEquals(ScreenAnalysisPlan.Path.OCR_ONLY, decision.path)
    }

    @Test
    fun `si el OCR no responde conserva la ruta anterior`() {
        val decision = ScreenAnalysisPlan.decide(
            sameFrameAndQuestion = false,
            perceptorInstalled = true,
            availableRamMb = 6_000,
            ocrAvailable = false,
            lowMemory = false
        )
        assertEquals(ScreenAnalysisPlan.Path.VISION_FALLBACK, decision.path)
    }

    @Test
    fun `la pregunta al perceptor pide una sola frase y no transcripcion`() {
        val prompt = ScreenAnalysisPlan.perceptorPrompt("¿qué gráfico se ve?")
        assertTrue(prompt.contains("una sola frase"))
        assertTrue(prompt.contains("No transcribas el texto"))
        assertTrue(prompt.contains("¿qué gráfico se ve?"))
    }
}

/** La huella decide si se reutiliza el análisis; debe ser estable y distinguir pantallas. */
class ScreenFrameFingerprintTest {

    @Test
    fun `la misma rejilla produce la misma huella`() {
        val grid = IntArray(ScreenFrameFingerprint.GRID * ScreenFrameFingerprint.GRID) { it % 256 }
        val a = ScreenFrameFingerprint.fromLuminanceGrid(grid)
        val b = ScreenFrameFingerprint.fromLuminanceGrid(grid.copyOf())
        assertEquals(a, b)
    }

    @Test
    fun `un cambio de un pixel cambia la huella`() {
        val grid = IntArray(ScreenFrameFingerprint.GRID * ScreenFrameFingerprint.GRID) { 120 }
        val changed = grid.copyOf().also { it[7] = 121 }
        assertNotEquals(
            ScreenFrameFingerprint.fromLuminanceGrid(grid),
            ScreenFrameFingerprint.fromLuminanceGrid(changed)
        )
    }

    @Test
    fun `una rejilla de tamaño incorrecto se rechaza`() {
        assertNull(ScreenFrameFingerprint.fromLuminanceGrid(IntArray(10)))
        assertNull(ScreenFrameFingerprint.luminanceGridFromArgb(IntArray(4), 2, 2))
    }

    @Test
    fun `sameFrame respeta huellas nulas y la tolerancia`() {
        assertFalse(ScreenFrameFingerprint.sameFrame(null, 1L))
        assertFalse(ScreenFrameFingerprint.sameFrame(1L, null))
        assertTrue(ScreenFrameFingerprint.sameFrame(7L, 7L))
        assertFalse(ScreenFrameFingerprint.sameFrame(7L, 8L))
        assertTrue(ScreenFrameFingerprint.sameFrame(0b1010L, 0b1011L, tolerance = 2))
    }

    @Test
    fun `extrae la rejilla de una imagen sintetica`() {
        val width = 64
        val height = 64
        val pixels = IntArray(width * height) { 0xFF808080.toInt() }
        val grid = ScreenFrameFingerprint.luminanceGridFromArgb(pixels, width, height)
        assertEquals(ScreenFrameFingerprint.GRID * ScreenFrameFingerprint.GRID, grid?.size)
        assertEquals(128, grid?.first())
    }
}
