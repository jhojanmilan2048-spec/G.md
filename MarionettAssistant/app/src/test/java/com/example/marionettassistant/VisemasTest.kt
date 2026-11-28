package com.example.marionettassistant

import com.example.marionettassistant.domain.voz.Visemas
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Pruebas del conversor texto→visemas (M6).
 *
 * Lo que importa demostrar: que las vocales dan la boca correcta, que las reglas del
 * español (u muda, h muda, labios que se cierran con m/b/p) se cumplen, y que ninguna
 * entrada rara rompe nada ni encola de más.
 */
class VisemasTest {

    private fun bocas(palabra: String) = Visemas.dePalabra(palabra).map { it.boca }

    // ── Vocales ─────────────────────────────────────────────────────────

    @Test
    fun `cada vocal da su boca`() {
        assertEquals(listOf("aa"), bocas("a"))
        assertEquals(listOf("ee"), bocas("e"))
        assertEquals(listOf("ih"), bocas("i"))
        assertEquals(listOf("oh"), bocas("o"))
        assertEquals(listOf("ou"), bocas("u"))
    }

    @Test
    fun `las tildes no cambian la boca`() {
        assertEquals(bocas("a"), bocas("á"))
        assertEquals(bocas("e"), bocas("é"))
        assertEquals(listOf("oh", "ih"), bocas("oír"))
    }

    @Test
    fun `las vocales debiles abren menos`() {
        val fuerte = Visemas.dePalabra("a").first().peso
        val debil = Visemas.dePalabra("i").first().peso
        assertTrue("débil $debil debería ser menor que fuerte $fuerte", debil < fuerte)
    }

    // ── Reglas del español ──────────────────────────────────────────────

    @Test
    fun `la u de que y qui es muda`() {
        // «queso» → e, o. Sin la regla saldría ou-ee-oh y la boca haría un gesto de más.
        assertEquals(listOf("ee", "oh"), bocas("queso"))
        assertEquals(listOf("ih", "oh"), bocas("quiso"))
        assertEquals(listOf("ee", "aa"), bocas("guerra"))
        assertEquals(listOf("ih", "aa", "aa"), bocas("guitarra"))
    }

    @Test
    fun `la u con dieresis si suena`() {
        // «pingüino»: p(cierre), i, u(¡suena!), i, o
        assertEquals(listOf("_", "ih", "ou", "ih", "oh"), bocas("pingüino"))
    }

    @Test
    fun `la u de agua si suena`() {
        // gua/guo no llevan u muda: solo gue/gui.
        assertEquals(listOf("aa", "ou", "aa"), bocas("agua"))
    }

    @Test
    fun `la h es muda`() {
        assertEquals(bocas("ola"), bocas("hola"))
    }

    @Test
    fun `m b p cierran los labios`() {
        // «mamá» → cierre, a, cierre, a. Es lo que distingue la palabra de un «aaa».
        assertEquals(listOf("_", "aa", "_", "aa"), bocas("mamá"))
        assertEquals(listOf("_", "ee", "_", "ee"), bocas("bebé"))
    }

    @Test
    fun `dos cierres seguidos se funden en uno`() {
        // «también»: t-a-m-b-i-e-n → el grupo «mb» es un solo cierre de labios.
        assertEquals(listOf("aa", "_", "ih", "ee"), bocas("también"))
    }

    @Test
    fun `el cierre final sobra`() {
        // «club» termina en b: la boca ya se queda cerrada al acabar de hablar.
        assertEquals(listOf("ou"), bocas("club"))
    }

    @Test
    fun `las consonantes van montadas en la vocal`() {
        // «tres» solo abre una vez: la e.
        assertEquals(listOf("ee"), bocas("tres"))
        // «hola» abre o y a; la l no tiene boca propia.
        assertEquals(listOf("oh", "aa"), bocas("hola"))
    }

    // ── Entradas raras ──────────────────────────────────────────────────

    @Test
    fun `lo impronunciable no abre la boca`() {
        assertTrue(bocas("").isEmpty())
        assertTrue(bocas("   ").isEmpty())
        assertTrue(bocas("…!!?").isEmpty())
        assertTrue(bocas("123").isEmpty())
        assertTrue(Visemas.dePalabra(null).isEmpty())
    }

    @Test
    fun `una palabra interminable no encola sin fin`() {
        val visemas = Visemas.dePalabra("a".repeat(500))
        assertTrue("encoló ${visemas.size}", visemas.size <= Visemas.MAXIMO_POR_PALABRA)
    }

    @Test
    fun `las duraciones son positivas y el cierre es mas corto`() {
        val visemas = Visemas.dePalabra("mamá")
        assertTrue(visemas.all { it.duracionMs > 0 })
        val cierre = visemas.first { it.boca == "_" }.duracionMs
        val vocal = visemas.first { it.boca == "aa" }.duracionMs
        assertTrue("cierre $cierre debería ser más corto que vocal $vocal", cierre < vocal)
    }

    // ── El JSON ─────────────────────────────────────────────────────────

    @Test
    fun `el json tiene la forma que espera el motor`() {
        val json = Visemas.jsonDePalabra("sí")
        assertEquals("""[{"v":"ih","d":105,"p":0.7}]""", json)
        assertEquals("[]", Visemas.jsonDePalabra(""))
        assertEquals("[]", Visemas.jsonDePalabra(null))
    }

    @Test
    fun `el json de varias bocas separa con comas y cierra bien`() {
        val json = Visemas.jsonDePalabra("hola")
        assertTrue(json.startsWith("[{") && json.endsWith("}]"))
        assertEquals(2, json.split("},{").size)
        assertTrue(json.contains("\"v\":\"oh\"") && json.contains("\"v\":\"aa\""))
    }
}
