package com.example.marionettassistant

import com.example.marionettassistant.domain.avatar.SeleccionDeClips
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Qué clip sale y cuál no. Estas pruebas fijan dos promesas:
 *  - lo **vetado no sale nunca**, y
 *  - «baila» a secas no debe convertirse en una búsqueda vacía.
 */
class SeleccionDeClipsTest {

    private val nombres = listOf(
        "Dance50-boombastic", "Dance36-tetowiggle", "Dance1-toothless",
        "Dance46-lets-groove", "Dance47-lets-groove-2", "RareDance1-doodle",
        "@KA_Idle73_IdolPose"
    )

    // ── Reconocer la orden ────────────────────────────────────────────

    @Test
    fun `una orden con nombre devuelve el nombre`() {
        assertEquals("boombastic", SeleccionDeClips.pedidoDeBaile("baila boombastic"))
        assertEquals("tetowiggle", SeleccionDeClips.pedidoDeBaile("Baila el tetowiggle"))
        assertEquals("toothless", SeleccionDeClips.pedidoDeBaile("Marionett, baila toothless"))
        assertEquals("toothless", SeleccionDeClips.pedidoDeBaile("¡oye, baila toothless!"))
        assertEquals("lets groove", SeleccionDeClips.pedidoDeBaile("ponte a bailar lets groove"))
    }

    @Test
    fun `bailar a secas no es una busqueda`() {
        assertNull(SeleccionDeClips.pedidoDeBaile("baila"))
        assertNull(SeleccionDeClips.pedidoDeBaile("baila por favor"))
        assertNull(SeleccionDeClips.pedidoDeBaile("bailas muy bien"))
        assertNull(SeleccionDeClips.pedidoDeBaile("quiero bailar contigo"))
    }

    @Test
    fun `lo que no es una orden de baile no se toca`() {
        assertNull(SeleccionDeClips.pedidoDeBaile("pon la mesa"))
        assertNull(SeleccionDeClips.pedidoDeBaile("explícame la tarea"))
        assertNull(SeleccionDeClips.pedidoDeBaile(""))
    }

    // ── Buscar ────────────────────────────────────────────────────────

    @Test
    fun `busca sin importar acentos ni mayusculas`() {
        val r = SeleccionDeClips.buscar(nombres, "BOOMBÁSTIC")
        assertEquals("Dance50-boombastic", r.first())
    }

    @Test
    fun `el nombre corto gana al que lleva sufijo`() {
        val r = SeleccionDeClips.buscar(nombres, "lets groove")
        assertEquals("Dance46-lets-groove", r.first())
        assertTrue(r.contains("Dance47-lets-groove-2"))
    }

    @Test
    fun `una errata sigue encontrando el clip`() {
        // El clip es «boombastic»; la persona escribe «bombastic». Antes no
        // salía nada y el avatar contestaba que no existía.
        val r = SeleccionDeClips.buscar(nombres, "bombastic")
        assertTrue("no encontró nada para una errata", r.isNotEmpty())
        assertEquals("Dance50-boombastic", r.first())
    }

    @Test
    fun `una errata grande no arrastra resultados`() {
        assertTrue(SeleccionDeClips.buscar(nombres, "hacer cafe").isEmpty())
    }

    @Test
    fun `una consulta que no se parece a nada devuelve vacio`() {
        assertTrue(SeleccionDeClips.buscar(nombres, "hacer cafe").isEmpty())
        assertTrue(SeleccionDeClips.buscar(nombres, "   ").isEmpty())
    }

    // ── Elegir y vetar ────────────────────────────────────────────────

    @Test
    fun `el veto quita el clip de la lista`() {
        val vetados = setOf("Dance50-boombastic")
        val disponibles = SeleccionDeClips.sinVetados(nombres, vetados)
        assertEquals(nombres.size - 1, disponibles.size)
        assertTrue(disponibles.none { it == "Dance50-boombastic" })
    }

    @Test
    fun `vetarlo todo deja la lista vacia en vez de ignorar el veto`() {
        // Se prefiere no bailar antes que bailar lo que la persona vetó.
        assertTrue(SeleccionDeClips.sinVetados(nombres, nombres.toSet()).isEmpty())
    }

    @Test
    fun `un favorito sale el doble`() {
        val unico = listOf("Dance1-toothless")
        var cuenta = 0
        val muestras = 2000
        for (i in 0 until muestras) {
            val elegido = SeleccionDeClips.elegir(unico, favoritos = unico.toSet(), aleatorio = i / muestras.toDouble())
            if (elegido == "Dance1-toothless") cuenta++
        }
        assertEquals(muestras, cuenta) // con uno solo, siempre

        val dos = listOf("A", "B")
        var vecesB = 0
        for (i in 0 until muestras) {
            val elegido = SeleccionDeClips.elegir(dos, favoritos = setOf("B"), aleatorio = i / muestras.toDouble())
            if (elegido == "B") vecesB++
        }
        // Peso 1 : 2 → B debe salir ~2/3 de las veces.
        val proporcion = vecesB.toDouble() / muestras
        assertTrue("proporción de B = $proporcion", proporcion > 0.62 && proporcion < 0.72)
    }

    @Test
    fun `elegir sin candidatos devuelve null`() {
        assertNull(SeleccionDeClips.elegir(emptyList(), emptySet(), 0.5))
    }

    @Test
    fun `aleatorio fuera de rango no rompe`() {
        val r = SeleccionDeClips.elegir(listOf("A", "B"), emptySet(), 7.5)
        assertTrue(r == "A" || r == "B")
        val r2 = SeleccionDeClips.elegir(listOf("A", "B"), emptySet(), -3.0)
        assertTrue(r2 == "A" || r2 == "B")
    }
}
