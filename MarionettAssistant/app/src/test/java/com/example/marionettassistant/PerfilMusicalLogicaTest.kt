package com.example.marionettassistant

import com.example.marionettassistant.data.local.PerfilMusical
import com.example.marionettassistant.data.local.PerfilMusical.Gusto
import com.example.marionettassistant.data.local.PerfilMusical.Pista
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * M45-r9 (N5) — las REGLAS del perfil musical, puras y sin Android.
 * Cubre lo que el usuario pidió en M45-r2: distinguir lo que odia y que el
 * «aleatorio» salga de SU historial sin lo odiado.
 */
class PerfilMusicalLogicaTest {

    private fun gustos(): List<Gusto> = listOf(
        Gusto("Ado", like = true, cuando = 1),
        Gusto("Reguetón", like = false, cuando = 2),
        Gusto("pop", like = false, cuando = 3) // 3 letras: debe seguir filtrando
    )

    @Test
    fun `lo ensenado como odio cruza la consulta`() {
        assertTrue(PerfilMusical.Logica.esOdiadoEn(gustos(), "reproduce reguetón"))
        assertTrue(PerfilMusical.Logica.esOdiadoEn(gustos(), "pon regueton viejo"))
        // Un odio de 3 letras («pop») también filtra por cruza simple.
        assertTrue(PerfilMusical.Logica.esOdiadoEn(gustos(), "kpop de verdad"))
        assertFalse(PerfilMusical.Logica.esOdiadoEn(gustos(), "reproduce rock"))
    }

    @Test
    fun `consulta corta nunca es odiado`() {
        assertFalse(PerfilMusical.Logica.esOdiadoEn(gustos(), "reg"))
        assertFalse(PerfilMusical.Logica.esOdiadoEn(gustos(), ""))
        assertFalse(PerfilMusical.Logica.esOdiadoEn(emptyList(), "reguetón"))
    }

    @Test
    fun `un gusto no cuenta como odio`() {
        val soloLikes = listOf(Gusto("rock", like = true, cuando = 1))
        assertFalse(PerfilMusical.Logica.esOdiadoEn(soloLikes, "reproduce rock"))
    }

    private fun historial() = listOf(
        Pista("Runaway", "Aurora", 10),
        Pista("Show", "Ado", 20),
        Pista("Dákiti", "Bad Bunny", 30)
    )

    @Test
    fun `el aleatorio jamas devuelve lo odiado`() {
        val odiados = PerfilMusical.Logica.odiadosDe(gustos())
        for (i in 0 until 50) {
            val p = PerfilMusical.Logica.elegirAleatorioDe(historial(), odiados, i)
            assertTrue(p != null)
            assertTrue("devolvió lo odiado: $p", p!!.artista != "Bad Bunny")
        }
    }

    @Test
    fun `aleatorio determinista con la misma semilla`() {
        val odiados = listOf("reguetón")
        val a = PerfilMusical.Logica.elegirAleatorioDe(historial(), odiados, 7)
        val b = PerfilMusical.Logica.elegirAleatorioDe(historial(), odiados, 7)
        assertEquals(a, b)
    }

    @Test
    fun `sin historial o todo odiado, no hay eleccion`() {
        assertNull(PerfilMusical.Logica.elegirAleatorioDe(emptyList(), emptyList(), 0))
        val soloOdiadas = listOf(Pista("X", "Bad Bunny", 1))
        assertNull(
            PerfilMusical.Logica.elegirAleatorioDe(soloOdiadas, listOf("bad bunny"), 0)
        )
    }

    @Test
    fun `coincideParaQuitar ignora tildes y cruza por substring (r14)`() {
        val c = PerfilMusical.Logica::coincideParaQuitar
        assertTrue(c("Reguetón", "regueton"))
        assertTrue(c("Reguetón", "reguetón viejo"))
        assertTrue(c("Ado", "ado"))
        assertFalse(c("pop", "po")) // mínimo 3 caracteres
        assertFalse(c("Ado", "rock"))
    }
}
