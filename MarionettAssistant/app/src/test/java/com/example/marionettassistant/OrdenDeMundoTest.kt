package com.example.marionettassistant

import com.example.marionettassistant.domain.avatar.OrdenDeMundo
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** M1 — «ve a tu mundo»: reconocimiento ancho de entrada/salida, sin robos. */
class OrdenDeMundoTest {

    @Test
    fun entrarConVariasFrases() {
        for (f in listOf(
            "ve a tu mundo", "Vete a tu cuarto", "entra a tu casa",
            "muéstrame tu mundo", "quiero ver tu cuarto", "abre tu mundo",
            "¡ve a tu habitación!"
        )) assertEquals(f, true, OrdenDeMundo.interpretar(f))
    }

    @Test
    fun salirConVariasFrases() {
        for (f in listOf(
            "sal de tu mundo", "vuelve conmigo", "regresa al chat",
            "cierra tu cuarto", "sal de tu habitación"
        )) assertEquals(f, false, OrdenDeMundo.interpretar(f))
    }

    @Test
    fun conservadorNoRobaMensajes() {
        assertNull(OrdenDeMundo.interpretar("vuelve"))                      // verbo pelado
        assertNull(OrdenDeMundo.interpretar("sal"))
        assertNull(OrdenDeMundo.interpretar("¿cómo es tu mundo interior cuando estás triste?"))
        assertNull(OrdenDeMundo.interpretar("en tu casa siempre hace frío me dijiste ayer"))
        assertNull(OrdenDeMundo.interpretar("hola"))
    }

    @Test
    fun laConscienciaConoceSuCuarto() {
        val cuerpo = com.example.marionettassistant.core.personality.Consciencia.CUERPO.joinToString(" ")
        assertTrue(cuerpo.contains("mi propio cuarto"))
        assertTrue(cuerpo.contains("ve a tu mundo"))
    }
}
