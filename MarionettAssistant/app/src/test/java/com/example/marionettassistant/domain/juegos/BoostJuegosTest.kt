package com.example.marionettassistant.domain.juegos

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * M8.2 — el boost real solo es seguro si el parseo es correcto:
 * mismos datos de `ps`/`pm`, mismos candidatos a `am kill`.
 */
class BoostJuegosTest {

    private val psMuestra = """
        OK:RSS NAME
        12345 com.foo.app
        234 com.foo.app:remote
        6789 com.bar.game
        100 com.other.app
    """.trimIndent()

    private val pmMuestra = """
        OK:package:com.foo.app
        package:com.bar.game
        package:com.own.app
    """.trimIndent()

    @Test
    fun `parsea ps saltando la cabecera y el prefijo OK`() {
        val procesos = BoostJuegos.procesos(psMuestra)
        assertEquals(4, procesos.size)
        assertEquals(12345L, procesos[0].rssKb)
        assertEquals("com.foo.app", procesos[0].nombre)
    }

    @Test
    fun `rss se agrega por paquete base`() {
        val rss = BoostJuegos.rssPorPaquete(BoostJuegos.procesos(psMuestra))
        assertEquals(12579L, rss["com.foo.app"] ?: -1L)   // 12345 + 234
        assertEquals(6789L, rss["com.bar.game"] ?: -1L)
    }

    @Test
    fun `pm list se limpia del prefijo package`() {
        val terceros = BoostJuegos.paquetesDeTerceros(pmMuestra)
        assertEquals(setOf("com.foo.app", "com.bar.game", "com.own.app"), terceros)
    }

    @Test
    fun `candidatos excluye lo propio y va de mayor a menor rss`() {
        val rss = BoostJuegos.rssPorPaquete(BoostJuegos.procesos(psMuestra))
        val terceros = BoostJuegos.paquetesDeTerceros(pmMuestra)
        val lista = BoostJuegos.candidatos(
            rss, terceros, excluir = setOf("com.own.app", "com.bar.game")
        )
        assertEquals(listOf("com.foo.app"), lista)
    }

    @Test
    fun `candidatos respeta el tope`() {
        val rss = mapOf("a.x" to 10L, "b.x" to 20L, "c.x" to 30L, "d.x" to 40L)
        val todos = setOf("a.x", "b.x", "c.x", "d.x")
        val lista = BoostJuegos.candidatos(rss, todos, emptySet(), tope = 2)
        assertEquals(listOf("d.x", "c.x"), lista)
    }

    @Test
    fun `salida vacia no da candidatos`() {
        assertTrue(BoostJuegos.procesos("").isEmpty())
        assertTrue(BoostJuegos.paquetesDeTerceros("").isEmpty())
    }

    @Test
    fun `delta de ram con signo y sin cambio`() {
        val gigabyte = 1024L * 1024 * 1024
        assertEquals("+1.0 GB", BoostJuegos.deltaRam(2 * gigabyte, 3 * gigabyte))
        assertEquals("-1.0 GB", BoostJuegos.deltaRam(3 * gigabyte, 2 * gigabyte))
        assertEquals("sin cambio", BoostJuegos.deltaRam(gigabyte, gigabyte + 10L * 1024 * 1024))
    }

    @Test
    fun `formato de gigabytes con un decimal`() {
        assertEquals("3.4 GB", BoostJuegos.formatoGb((3.4 * 1024 * 1024 * 1024).toLong()))
    }
}
