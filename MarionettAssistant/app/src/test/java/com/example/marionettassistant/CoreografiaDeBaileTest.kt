package com.example.marionettassistant

import com.example.marionettassistant.domain.avatar.CoreografiaDeBaile
import com.example.marionettassistant.domain.avatar.CoreografiaDeBaile.Candidato
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * La coreografía existe para no descartar los clips raros del pack. Estas pruebas
 * fijan las dos reglas que importan: **una base siempre** y **los remates cortos
 * entran como remates, no como base**.
 */
class CoreografiaDeBaileTest {

    private fun clips() = listOf(
        Candidato("anim/dance/Dance48-honeypie-up.vrma", 8.37),   // base buena
        Candidato("anim/dance/Dance36-tetowiggle.vrma", 5.97),    // base buena
        Candidato("anim/dance/RareDance1-doodle.vrma", 0.33),     // remate
        Candidato("anim/dance/Dance33-yoshi.vrma", 0.87),         // remate
        Candidato("anim/dance/RareDance10-ghost-complete.vrma", 163.1), // ni base ni remate
        Candidato("anim/dance/Dance42-ghost.vrma", 60.8)          // ni base ni remate
    )

    @Test
    fun `separa bases y remates`() {
        val (bases, remates) = CoreografiaDeBaile.clasificar(clips())
        assertEquals(2, bases.size)
        assertEquals(2, remates.size)
        assertTrue(bases.all { it.duracion!! in 1.5..35.0 })
        assertTrue(remates.all { it.duracion!! <= 3.0 })
    }

    @Test
    fun `los clips de 163 y 60 segundos no entran en ninguna parte`() {
        val (bases, remates) = CoreografiaDeBaile.clasificar(clips())
        val todos = (bases + remates).map { it.ruta }
        assertFalse(todos.any { it.contains("ghost") })
    }

    @Test
    fun `el programa empieza por una base`() {
        val programa = CoreografiaDeBaile.programar(clips(), aleatorio = 0.0)
        assertTrue(programa.isNotEmpty())
        assertTrue(programa.first().vueltas >= 2)
        assertFalse(programa.first().ruta.contains("doodle"))
    }

    @Test
    fun `los remates cortos se usan como piezas`() {
        val programa = CoreografiaDeBaile.programar(clips(), aleatorio = 0.0)
        val rutas = programa.map { it.ruta }
        // El de 0,33 s entra como remate con una sola vuelta: es su papel.
        val doodle = programa.filter { it.ruta.contains("doodle") }
        assertTrue("el clip de 0,33 s debería usarse como remate", doodle.isNotEmpty())
        assertTrue(doodle.all { it.vueltas == 1 })
        assertTrue(rutas.size >= 3)
    }

    @Test
    fun `sin remates la rotacion cubre todas las bases`() {
        // M45-r9: contrato nuevo (M45-r5) — sin remates, el programa recorre
        // TODAS las bases en rotación (antes: una base repetida = «3-4 iguales»).
        val soloBases = listOf(
            Candidato("a", 8.0),
            Candidato("b", 12.0)
        )
        val programa = CoreografiaDeBaile.programar(soloBases, aleatorio = 0.3)
        assertEquals(2, programa.size)
        assertTrue(programa.all { it.vueltas >= 2 })
        assertEquals(setOf("a", "b"), programa.map { it.ruta }.toSet())
    }

    @Test
    fun `la rotacion recorre TODAS las bases con remates`() {
        // M45-r5: el usuario veía «3-4 bailes iguales» — ahora TODA la
        // biblioteca de bases entra en el programa.
        val tresBases = listOf(
            Candidato("a", 8.0), Candidato("b", 12.0), Candidato("c", 20.0),
            Candidato("remate1", 0.9)
        )
        val programa = CoreografiaDeBaile.programar(tresBases, aleatorio = 0.0)
        val basesEnPrograma = programa.filter { it.vueltas >= 2 }.map { it.ruta }
        assertEquals(setOf("a", "b", "c"), basesEnPrograma.toSet())
        // Y el remate sigue con su papel (1 vuelta).
        assertTrue(programa.filter { it.ruta == "remate1" }.all { it.vueltas == 1 })
    }

    @Test
    fun `la preferida del ensayo abre la rotacion`() {
        val tresBases = listOf(
            Candidato("a", 8.0), Candidato("b", 12.0), Candidato("c", 20.0)
        )
        val programa = CoreografiaDeBaile.programar(tresBases, aleatorio = 0.0, preferida = "b")
        assertEquals("b", programa.first().ruta)
        // Y las demás siguen en orden circular.
        assertEquals(listOf("b", "c", "a"), programa.map { it.ruta })
    }

    @Test
    fun `sin bases no hay coreografía`() {
        val soloRaros = listOf(
            Candidato("raremuycorto", 0.4),
            Candidato("larguisimo", 163.0)
        )
        assertTrue(CoreografiaDeBaile.programar(soloRaros, 0.5).isEmpty())
        assertTrue(CoreografiaDeBaile.programar(emptyList(), 0.5).isEmpty())
    }

    @Test
    fun `sin medir nada se asume que sirve`() {
        // Un pack recién importado no tiene duraciones: no se puede descartar
        // todo por no saber. Se usa como base y las vueltas lo corrigen.
        val sinMedir = listOf(Candidato("x", null), Candidato("y", null))
        val programa = CoreografiaDeBaile.programar(sinMedir, 0.0)
        assertTrue(programa.isNotEmpty())
    }

    @Test
    fun `el aleatorio elige entre las bases disponibles`() {
        val a = CoreografiaDeBaile.programar(clips(), aleatorio = 0.0)
        val b = CoreografiaDeBaile.programar(clips(), aleatorio = 0.99)
        assertTrue(a.first().ruta != b.first().ruta)
    }

    @Test
    fun `el JSON que se manda al motor es válido`() {
        val programa = CoreografiaDeBaile.programar(clips(), 0.0)
        val json = CoreografiaDeBaile.comoJson(programa)
        val array = org.json.JSONArray(json)
        assertEquals(programa.size, array.length())
        assertEquals(programa.first().ruta, array.getJSONObject(0).getString("ruta"))
        assertEquals(programa.first().vueltas, array.getJSONObject(0).getInt("vueltas"))
    }
}
