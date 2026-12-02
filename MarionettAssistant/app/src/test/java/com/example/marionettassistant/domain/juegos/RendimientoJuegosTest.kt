package com.example.marionettassistant.domain.juegos

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * M8.1 — el panel solo es útil si lee bien `dumpsys gfxinfo` y clasifica
 * sin azar: mismos datos, misma respuesta.
 */
class RendimientoJuegosTest {

    private val muestra = """
        Total frames rendered: 157
        Janky frames: 12 (7.64%)
        50th percentile: 8ms
        90th percentile: 16ms
        95th percentile: 20ms
        99th percentile: 25ms
    """.trimIndent()

    @Test
    fun `parsea frames jank y percentil`() {
        val m = RendimientoJuegos.parsearGfxInfo(muestra)
        assertEquals(157, m.totalFrames ?: -1)
        assertEquals(7.64, m.jankPct ?: -1.0, 0.01)
        assertEquals(20.0, m.pct95Ms ?: -1.0, 0.01)
    }

    @Test
    fun `jank bajo es fluido`() {
        val m = RendimientoJuegos.Metrica(totalFrames = 100, jankPct = 0.5)
        assertEquals(RendimientoJuegos.Suavidad.FLUIDO, RendimientoJuegos.clasificar(m))
    }

    @Test
    fun `jank medio es regular`() {
        val m = RendimientoJuegos.Metrica(totalFrames = 100, jankPct = 7.64)
        assertEquals(RendimientoJuegos.Suavidad.REGULAR, RendimientoJuegos.clasificar(m))
    }

    @Test
    fun `jank alto son tirones`() {
        val m = RendimientoJuegos.Metrica(totalFrames = 100, jankPct = 42.0)
        assertEquals(RendimientoJuegos.Suavidad.TIRONES, RendimientoJuegos.clasificar(m))
    }

    @Test
    fun `sin salida no hay datos`() {
        val m = RendimientoJuegos.parsearGfxInfo("algo raro sin estructura")
        assertEquals(RendimientoJuegos.Suavidad.SIN_DATOS, RendimientoJuegos.clasificar(m))
    }

    @Test
    fun `cero frames es sin datos`() {
        val m = RendimientoJuegos.Metrica(totalFrames = 0, jankPct = 0.0)
        assertEquals(RendimientoJuegos.Suavidad.SIN_DATOS, RendimientoJuegos.clasificar(m))
    }

    @Test
    fun `percentil95 respalda la clasificacion sin jank`() {
        val m = RendimientoJuegos.Metrica(totalFrames = 50, jankPct = null, pct95Ms = 30.0)
        assertEquals(RendimientoJuegos.Suavidad.TIRONES, RendimientoJuegos.clasificar(m))
    }

    @Test
    fun `resumen legible con datos`() {
        val m = RendimientoJuegos.parsearGfxInfo(muestra)
        val texto = RendimientoJuegos.resumen(m)
        assertTrue(texto.contains("tirones"))
        assertTrue(texto.contains("p95"))
    }

    @Test
    fun `frase fluido menciona el estado`() {
        assertTrue(RendimientoJuegos.frase(RendimientoJuegos.Suavidad.FLUIDO).contains("fluid"))
    }
}
