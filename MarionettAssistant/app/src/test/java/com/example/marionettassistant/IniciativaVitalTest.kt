package com.example.marionettassistant

import com.example.marionettassistant.domain.vida.IniciativaVital
import com.example.marionettassistant.domain.vida.IniciativaVital.Hechos
import com.example.marionettassistant.domain.vida.IniciativaVital.MemoriaAvisos
import com.example.marionettassistant.domain.vida.IniciativaVital.Tipo
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** A17 — Iniciativa vital: habla sola, pero con modales (antispam y silencio nocturno). */
class IniciativaVitalTest {

    private val AHORA = 1_000_000_000_000L
    private fun hechos(
        bateria: Int? = 80, cargando: Boolean = false,
        manos: Boolean? = true, antesListas: Boolean = true
    ) = Hechos(bateria, cargando, manos, antesListas)

    @Test
    fun bateriaBajaAvisaYUrgenteManda() {
        val baja = IniciativaVital.decidir(hechos(bateria = 14), MemoriaAvisos(), AHORA, hora = 15)
        assertEquals(Tipo.BATERIA_BAJA, baja?.tipo)
        assertTrue(baja!!.mensaje.contains("14%"))
        val urgente = IniciativaVital.decidir(hechos(bateria = 4), MemoriaAvisos(), AHORA, hora = 15)
        assertEquals("el 5% le gana al 15%", Tipo.BATERIA_URGENTE, urgente?.tipo)
        assertNull("cargando no hay drama", IniciativaVital.decidir(hechos(bateria = 4, cargando = true, manos = true), MemoriaAvisos(), AHORA, 15))
        assertNull("sin dato de batería no se inventa", IniciativaVital.decidir(hechos(bateria = null), MemoriaAvisos(), AHORA, 15))
    }

    @Test
    fun manosDormidasSoloSiAntesEstuvieronListas() {
        val aviso = IniciativaVital.decidir(hechos(manos = false), MemoriaAvisos(), AHORA, 15)
        assertEquals(Tipo.MANOS_DORMIDAS, aviso?.tipo)
        assertTrue(aviso!!.mensaje.contains("Shizuku"))
        assertNull("si nunca hubo manos, no se reclama nada",
            IniciativaVital.decidir(hechos(manos = false, antesListas = false), MemoriaAvisos(), AHORA, 15))
        assertNull("estado desconocido = silencio",
            IniciativaVital.decidir(hechos(manos = null), MemoriaAvisos(), AHORA, 15))
    }

    @Test
    fun antispamLosCooldownsMandan() {
        val reciente = MemoriaAvisos(bajaMs = AHORA - 3600_000L)       // avisó hace 1 h
        assertNull(IniciativaVital.decidir(hechos(bateria = 14), reciente, AHORA, 15))
        val viejo = MemoriaAvisos(bajaMs = AHORA - IniciativaVital.COOLDOWN_BAJA_MS - 1)
        assertEquals(Tipo.BATERIA_BAJA, IniciativaVital.decidir(hechos(bateria = 14), viejo, AHORA, 15)?.tipo)
        // registrar() deja la memoria lista para el siguiente ciclo.
        val m = IniciativaVital.registrar(MemoriaAvisos(), Tipo.BATERIA_BAJA, AHORA)
        assertEquals(AHORA, m.bajaMs)
        assertNull(IniciativaVital.decidir(hechos(bateria = 14), m, AHORA + 1000L, 15))
    }

    @Test
    fun deMadrugadaCalla() {
        for (hora in 0..6) {
            assertNull("hora $hora es de dormir",
                IniciativaVital.decidir(hechos(bateria = 3, manos = false), MemoriaAvisos(), AHORA, hora))
        }
        assertTrue(IniciativaVital.decidir(hechos(bateria = 3), MemoriaAvisos(), AHORA, 7) != null)
    }

    @Test
    fun laConscienciaSabeQueTieneIniciativa() {
        val cuerpo = com.example.marionettassistant.core.personality.Consciencia.CUERPO.joinToString(" ")
        assertTrue(cuerpo.contains("iniciativa propia"))
    }
}
