package com.example.marionettassistant.domain.music

import com.example.marionettassistant.domain.music.MusicCommandPolicy.Accion
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/**
 * Lo importante de estas pruebas no es que entienda las órdenes, sino que
 * **no se coma mensajes del chat**. Cada caso de la sección «no debe disparar»
 * es un mensaje real que la persona podría escribir.
 */
class MusicCommandPolicyTest {

    // ─── Órdenes claras: funcionan sin música sonando ────────────────────

    @Test
    fun `pon musica reproduce aunque no suene nada`() {
        assertEquals(Accion.REPRODUCIR, MusicCommandPolicy.interpretar("pon música", false))
    }

    @Test
    fun `reproduce con cortesia`() {
        assertEquals(
            Accion.REPRODUCIR,
            MusicCommandPolicy.interpretar("Marionett, pon música por favor", false)
        )
    }

    @Test
    fun `pon la musica de spotify`() {
        assertEquals(
            Accion.REPRODUCIR,
            MusicCommandPolicy.interpretar("pon la música de Spotify", false)
        )
    }

    @Test
    fun `dale play`() {
        assertEquals(Accion.REPRODUCIR, MusicCommandPolicy.interpretar("dale play", false))
    }

    @Test
    fun `pausa la musica no necesita contexto`() {
        assertEquals(Accion.PAUSAR, MusicCommandPolicy.interpretar("pausa la música", false))
    }

    @Test
    fun `para la musica`() {
        assertEquals(Accion.PAUSAR, MusicCommandPolicy.interpretar("para la música", false))
    }

    @Test
    fun `otra cancion`() {
        assertEquals(Accion.SIGUIENTE, MusicCommandPolicy.interpretar("otra canción", false))
    }

    @Test
    fun `cancion anterior con acentos`() {
        assertEquals(Accion.ANTERIOR, MusicCommandPolicy.interpretar("canción anterior", false))
    }

    @Test
    fun `sube el volumen`() {
        assertEquals(Accion.SUBIR_VOLUMEN, MusicCommandPolicy.interpretar("sube el volumen", false))
    }

    @Test
    fun `baja el volumen`() {
        assertEquals(Accion.BAJAR_VOLUMEN, MusicCommandPolicy.interpretar("baja el volumen", false))
    }

    @Test
    fun `silencia la musica`() {
        assertEquals(Accion.SILENCIAR, MusicCommandPolicy.interpretar("silencia la música", false))
    }

    // ─── Órdenes ambiguas: solo con música sonando ───────────────────────

    @Test
    fun `siguiente a secas sin musica no dispara`() {
        assertNull(MusicCommandPolicy.interpretar("siguiente", false))
    }

    @Test
    fun `siguiente a secas con musica dispara`() {
        assertEquals(Accion.SIGUIENTE, MusicCommandPolicy.interpretar("siguiente", true))
    }

    @Test
    fun `pausa a secas sin musica no dispara`() {
        assertNull(MusicCommandPolicy.interpretar("pausa", false))
    }

    @Test
    fun `pausa a secas con musica dispara`() {
        assertEquals(Accion.PAUSAR, MusicCommandPolicy.interpretar("pausa", true))
    }

    @Test
    fun `silencio a secas sin musica no dispara`() {
        assertNull(MusicCommandPolicy.interpretar("silencio", false))
    }

    @Test
    fun `play a secas con musica dispara`() {
        assertEquals(Accion.REPRODUCIR, MusicCommandPolicy.interpretar("play", true))
    }

    // ─── No debe disparar: mensajes que tienen que llegar al chat ────────

    @Test
    fun `una pregunta sobre la pausa no pausa spotify`() {
        assertNull(MusicCommandPolicy.interpretar("¿Qué es una pausa?", true))
    }

    @Test
    fun `explicame la pausa del ejercicio no dispara`() {
        assertNull(
            MusicCommandPolicy.interpretar("explícame la pausa del ejercicio", true)
        )
    }

    @Test
    fun `pon musica en el texto de una frase larga no dispara`() {
        assertNull(
            MusicCommandPolicy.interpretar(
                "quiero que me expliques cómo poner música en la tarea de física",
                true
            )
        )
    }

    @Test
    fun `hola no dispara`() {
        assertNull(MusicCommandPolicy.interpretar("hola", true))
    }

    @Test
    fun `sube la nota del examen no sube el volumen`() {
        assertNull(MusicCommandPolicy.interpretar("sube la nota del examen", true))
    }

    @Test
    fun `texto vacio no dispara`() {
        assertNull(MusicCommandPolicy.interpretar("   ", true))
    }

    @Test
    fun `pregunta por la cancion que suena`() {
        assertNull(MusicCommandPolicy.interpretar("¿qué canción es esta?", true))
    }

    // ─── M7.12: consulta para el reproductor en línea (Mochy) ────────

    @Test
    fun `reproduce con cancion extrae la consulta`() {
        val orden = MusicCommandPolicy.interpretarOrden("reproduce bohemian rhapsody", false)
        assertEquals(Accion.REPRODUCIR, orden?.accion)
        assertEquals("bohemian rhapsody", orden?.consulta)
    }

    @Test
    fun `pon con cancion y artista`() {
        val orden = MusicCommandPolicy.interpretarOrden("pon despacito de daddy yankee", false)
        assertEquals(Accion.REPRODUCIR, orden?.accion)
        assertEquals("despacito daddy yankee", orden?.consulta)
    }

    @Test
    fun `pon musica generico no lleva consulta`() {
        val orden = MusicCommandPolicy.interpretarOrden("pon música", false)
        assertEquals(Accion.REPRODUCIR, orden?.accion)
        assertNull(orden?.consulta)
    }

    @Test
    fun `reproduce a secas no lleva consulta`() {
        val orden = MusicCommandPolicy.interpretarOrden("reproduce", true)
        assertEquals(Accion.REPRODUCIR, orden?.accion)
        assertNull(orden?.consulta)
    }

    @Test
    fun `pregunta con cancion no dispara`() {
        assertNull(MusicCommandPolicy.interpretarOrden("¿reproduce esta canción?", false))
    }

    @Test
    fun `frase larga con pon en medio no dispara`() {
        assertNull(
            MusicCommandPolicy.interpretarOrden(
                "quiero que me expliques cómo poner música en la tarea de física",
                true
            )
        )
    }

    @Test
    fun `explicame la pausa no dispara con consulta`() {
        assertNull(MusicCommandPolicy.interpretarOrden("explícame la pausa del ejercicio", true))
    }

    @Test
    fun `cortesia antes del verbo`() {
        val orden = MusicCommandPolicy.interpretarOrden(
            "Marionett, reproduce la canción de Calma", false
        )
        assertEquals(Accion.REPRODUCIR, orden?.accion)
        assertEquals("calma", orden?.consulta)
    }

    // ─── Normalización ───────────────────────────────────────────────────

    @Test
    fun `normalizar quita acentos y signos`() {
        assertEquals("pon musica", MusicCommandPolicy.normalizar("¡Pon música!"))
    }

    @Test
    fun `mayusculas y espacios de mas`() {
        assertEquals(
            Accion.SUBIR_VOLUMEN,
            MusicCommandPolicy.interpretar("  SUBE   EL VOLUMEN  ", false)
        )
    }
}
