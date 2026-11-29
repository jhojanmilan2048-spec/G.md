package com.example.marionettassistant

import com.example.marionettassistant.domain.habilidades.DiarioDeIdentidad
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** M4 — diario de identidad: solo hechos reales y resumen determinista. */
class DiarioDeIdentidadTest {

    @Test
    fun soloHechosRealesEntran() {
        assertNotNull(DiarioDeIdentidad.nueva("2026-11-29", "entrenamiento", "Completé 10 saltos (+20 XP)"))
        assertNotNull(DiarioDeIdentidad.nueva("2026-11-29", "habilidad", "Creé la habilidad Repaso"))
        // Tipos fantasma o textos vacíos: nada.
        assertNull(DiarioDeIdentidad.nueva("2026-11-29", "invento", "algo"))
        assertNull(DiarioDeIdentidad.nueva("2026-11-29", "descubrimiento", "ok"))
        assertNull(DiarioDeIdentidad.nueva("2026-11-29", "habilidad", ""))
        assertNull(DiarioDeIdentidad.nueva("hoy", "habilidad", "texto suficientemente largo"))
    }

    @Test
    fun saneaYLimita() {
        val e = DiarioDeIdentidad.nueva("2026-11-29", "entrenamiento", "  línea1\n línea2  " + "x".repeat(300))
        assertNotNull(e)
        assertTrue(e!!.texto.length <= 160)
        assertTrue(!e.texto.contains("\n"))
    }

    @Test
    fun resumenDeterministaConSello() {
        val vacio = DiarioDeIdentidad.resumen(emptyList(), 0, true, "2026-11-29")
        assertTrue(vacio.contains("todavía no tengo historia"))
        assertTrue(vacio.contains("0 XP"))

        val entradas = listOf(
            DiarioDeIdentidad.nueva("2026-11-29", "entrenamiento", "Completé 10 saltos (+20 XP)")!!,
            DiarioDeIdentidad.nueva("2026-11-29", "habilidad", "Creé la habilidad Repaso")!!
        )
        val r = DiarioDeIdentidad.resumen(entradas, 20, true, "2026-11-29")
        assertTrue(r.contains("2 hecho"))
        assertTrue(r.contains("Completé 10 saltos"))
        assertTrue(r.contains("20 XP"))
        assertTrue(r.contains("verificado"))
        assertTrue(r.contains("2026-11-29"))

        val malo = DiarioDeIdentidad.resumen(entradas, 20, false, "2026-11-29")
        assertTrue(malo.contains("no cuadra"))
    }
}
