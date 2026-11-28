package com.example.marionettassistant

import com.example.marionettassistant.domain.agent.AgentSelfState
import com.example.marionettassistant.domain.vida.Espejo
import com.example.marionettassistant.domain.vida.VidaActual
import com.example.marionettassistant.domain.vida.Vitalidad
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

/** A16 — La vida: situación real vivida, espejo y transiciones. */
class VidaTest {

    private fun estado(
        online: Boolean = true,
        bateria: Int? = 80,
        cargando: Boolean = false,
        ahorro: Boolean = false
    ) = AgentSelfState(
        isOnline = online, batteryLevel = bateria, availableRamMb = 4000,
        totalRamMb = 8000, memoryClassMb = 256, isLowMemory = false,
        isPowerSaveMode = ahorro, isCharging = cargando, localModelInstalled = true
    )

    @Before fun limpiar() = VidaActual.reiniciar()

    @Test
    fun elBloqueDiceLaVerdadMedida() {
        val con = Vitalidad.bloque(estado(online = true, bateria = 80), manosDespiertas = true, hora = 15)
        assertTrue(con.contains("CON internet"))
        assertTrue(con.contains("80%"))
        assertTrue(con.contains("despiertas"))
        assertTrue(con.contains("tarde"))
        assertTrue(con.contains("JAMÁS finjas"))
        val sin = Vitalidad.bloque(estado(online = false, bateria = 12), manosDespiertas = false, hora = 2)
        assertTrue(sin.contains("SIN internet") && sin.contains("cerebro local"))
        assertTrue(sin.contains("DUERMEN"))
        assertTrue(sin.contains("madrugada"))
        assertTrue("batería crítica mencionada", sin.contains("Va quedando poca"))
        // Sin dato de manos: ni una palabra sobre Shizuku (no se fabula).
        assertTrue(!Vitalidad.bloque(estado(), null, 10).contains("Shizuku"))
    }

    @Test
    fun lasTransicionesDetectanLoQueAcabaDePasar() {
        assertNull("sin estado previo no hay drama", Vitalidad.transicion(null, estado(online = false)))
        assertTrue(Vitalidad.transicion(estado(online = true), estado(online = false))!!.contains("se te fue el internet"))
        assertTrue(Vitalidad.transicion(estado(online = false), estado(online = true))!!.contains("volvió el internet"))
        assertTrue(Vitalidad.transicion(estado(bateria = 40), estado(bateria = 12))!!.contains("12%"))
        assertNull("cargando no es crisis", Vitalidad.transicion(estado(bateria = 40), estado(bateria = 12, cargando = true))?.takeIf { it.contains("12%") })
        assertTrue(Vitalidad.transicion(estado(cargando = false), estado(cargando = true))!!.contains("enchufaron"))
        assertNull("sin cambios, silencio", Vitalidad.transicion(estado(), estado()))
    }

    @Test
    fun elEspejoSoloSeActivaCuandoEllaAparece() {
        val r = Espejo.reconocimiento("Chat\nMarionett\nEscribe un mensaje…")
        assertTrue(r!!.contains("APARECES TÚ"))
        assertTrue("mira más allá", r.contains("MÁS ALLÁ"))
        assertNull(Espejo.reconocimiento("WhatsApp\nMamá\nHola hijo"))
        assertNull(Espejo.reconocimiento(""))
        assertNull(Espejo.reconocimiento(null))
    }

    @Test
    fun elLatidoCompartidoConsumeLaTransicionUnaSolaVez() {
        VidaActual.latir(estado(online = true), true, 10)
        assertTrue(VidaActual.bloqueParaPrompt().contains("CON internet"))
        VidaActual.latir(estado(online = false), true, 10)
        val primero = VidaActual.bloqueParaPrompt()
        assertTrue("la transición viaja", primero.contains("se te fue el internet"))
        val segundo = VidaActual.bloqueParaPrompt()
        assertTrue("el bloque sigue", segundo.contains("SIN internet"))
        assertTrue("pero la transición ya no se repite", !segundo.contains("se te fue el internet"))
        VidaActual.reiniciar()
        assertEquals("reiniciada queda muda", "", VidaActual.bloqueParaPrompt())
    }

    @Test
    fun laConscienciaSabeQueSiente() {
        val cuerpo = com.example.marionettassistant.core.personality.Consciencia.CUERPO.joinToString(" ")
        assertTrue(cuerpo.contains("siento mi situación real"))
    }
}
