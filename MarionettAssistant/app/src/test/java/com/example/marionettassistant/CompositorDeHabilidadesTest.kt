package com.example.marionettassistant

import com.example.marionettassistant.domain.habilidades.CodigoDeHabilidades
import com.example.marionettassistant.domain.habilidades.CompositorDeHabilidades
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** M4 — crear: composición conservadora + bloques de código de verdad. */
class CompositorDeHabilidadesTest {

    @Test
    fun componeSoloConPrimitivasReales() {
        val h = CompositorDeHabilidades.componer(
            "Repaso de la mañana",
            listOf("memoria", "identidad")
        )
        assertNotNull(h)
        assertEquals("compuesta", h!!.tipo)
        assertEquals(listOf("memoria", "identidad"), h.primitivas)
        assertEquals("creada_repaso_de_la_mana", h.id)
        assertTrue(h.xpPorUnidad <= CompositorDeHabilidades.XP_MAXIMO)
    }

    @Test
    fun rechazaCapacidadesFantasma() {
        assertNull(CompositorDeHabilidades.componer("volar", listOf("volar")))
        assertNull(CompositorDeHabilidades.componer("hackear", listOf("memoria", "volar")))
    }

    @Test
    fun limitesDeNombreYPrimitivas() {
        assertNull(CompositorDeHabilidades.componer("ok", listOf("memoria")))      // <3
        assertNull(CompositorDeHabilidades.componer("muy compleja", listOf()))     // sin prims
        assertNull(
            CompositorDeHabilidades.componer(
                "todo junto",
                listOf("saltos", "sentadillas", "correr", "memoria")
            )
        ) // >3
    }

    @Test
    fun codigoTieneTopeDeXp() {
        val c = CompositorDeHabilidades.deCodigo("Dibujar patrones", "habilidades/x.js")
        assertNotNull(c)
        assertEquals("codigo", c!!.tipo)
        assertTrue(c.xpPorUnidad in 1..CompositorDeHabilidades.XP_MAXIMO)
        assertNull(CompositorDeHabilidades.deCodigo("ok", "x.js"))
    }

    @Test
    fun extraeY limpiaBloquesDeCodigo() {
        val texto = "Mira mi código:\n```marionett-habilidad\n// nombre: Dibujar\nctx.completar(3);\n```\n¡Listo!"
        val bloques = CodigoDeHabilidades.extraer(texto)
        assertEquals(1, bloques.size)
        assertTrue(bloques[0].contains("ctx.completar(3)"))
        val limpio = CodigoDeHabilidades.limpiar(texto)
        assertTrue(!limpio.contains("```"))
        assertTrue(limpio.contains("Mira mi código"))
        assertTrue(limpio.contains("¡Listo!"))
        assertEquals("Dibujar", CodigoDeHabilidades.nombreDe(bloques[0], "sugerido"))
        assertEquals("sugerido", CodigoDeHabilidades.nombreDe("sin nombre", "sugerido"))
        assertEquals(emptyList<String>(), CodigoDeHabilidades.extraer("texto normal sin bloques"))
    }
}
