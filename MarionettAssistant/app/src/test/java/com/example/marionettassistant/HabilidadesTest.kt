package com.example.marionettassistant

import com.example.marionettassistant.domain.entrenamiento.Entrenador
import com.example.marionettassistant.domain.habilidades.CatalogoDeHabilidades
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** M4 — catálogo real de habilidades + paridad de XP con el libro. */
class HabilidadesTest {

    @Test
    fun soloCapacidadesReales() {
        val ids = CatalogoDeHabilidades.BASE.map { it.id }
        assertEquals(listOf("saltos", "sentadillas", "correr", "memoria", "identidad"), ids)
        // Nada de capacidades fantasma fuera de este catálogo.
        assertTrue(CatalogoDeHabilidades.porId("volar") == null)
    }

    @Test
    fun paridadDeXpConElLibro() {
        // El espejo de XP debe coincidir SIEMPRE con Entrenador.
        CatalogoDeHabilidades.XP_POR_UNIDAD.forEach { (tipo, ppu) ->
            val esperado = Entrenador.xpDe(tipo, 1)
            assertEquals("ppu de $tipo", esperado, ppu)
        }
        assertEquals(Entrenador.xpDe("memoria", 1), CatalogoDeHabilidades.XP_POR_UNIDAD["memoria"])
        assertEquals(Entrenador.xpDe("identidad", 1), CatalogoDeHabilidades.XP_POR_UNIDAD["identidad"])
    }

    @Test
    fun drillsSonLosNoMotores() {
        assertTrue(CatalogoDeHabilidades.esDrill("memoria"))
        assertTrue(CatalogoDeHabilidades.esDrill("identidad"))
        assertTrue(!CatalogoDeHabilidades.esDrill("saltos"))
    }

    @Test
    fun autonomiaEligeLaMenosEntrenada() {
        val conteo = mapOf("saltos" to 3, "sentadillas" to 1, "correr" to 0, "memoria" to 2, "identidad" to 0)
        // correr e identidad empatan en 0 → rotación por día.
        val dia7 = CatalogoDeHabilidades.elegirMenosEntrenada(conteo, 7)
        assertTrue(dia7 == "correr" || dia7 == "identidad")
        // Con todo empatado, la rotación varía entre días.
        val vacio = CatalogoDeHabilidades.elegirMenosEntrenada(emptyMap(), 1)
        val vacio2 = CatalogoDeHabilidades.elegirMenosEntrenada(emptyMap(), 2)
        assertTrue(vacio != vacio2)
    }

    @Test
    fun autonomiaIncluyeCreadas() {
        val elegido = CatalogoDeHabilidades.elegirMenosEntrenada(
            conteo = mapOf("saltos" to 5, "sentadillas" to 5, "correr" to 5, "memoria" to 5, "identidad" to 5),
            dia = 0,
            creadas = listOf("creada_repaso")
        )
        assertEquals("creada_repaso", elegido)
    }
}
