package com.example.marionettassistant

import com.example.marionettassistant.domain.music.MusicReactionPolicy
import com.example.marionettassistant.domain.music.NowPlaying
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * El baile automático no debe activarse por accidente ni quedarse encendido.
 * Estas pruebas fijan cuándo baila, cuándo no y con qué ritmo.
 */
class MusicReactionPolicyTest {

    private val cancion = NowPlaying(
        packageName = "com.spotify.music",
        title = "Boombastic",
        artist = "Shaggy",
        isPlaying = true
    )

    @Test
    fun `baila cuando suena musica y hay permiso`() {
        val d = MusicReactionPolicy.decide(
            nowPlaying = cancion,
            permissionGranted = true,
            danceWithMusic = true,
            partyWithMusic = false
        )
        assertTrue(d.dance)
        assertFalse(d.party)
        assertTrue(d.reason.contains("Spotify"))
        assertTrue(d.bpm in MusicReactionPolicy.MIN_BPM..MusicReactionPolicy.MAX_BPM)
    }

    @Test
    fun `sin permiso no baila aunque suene musica`() {
        val d = MusicReactionPolicy.decide(cancion, permissionGranted = false, danceWithMusic = true, partyWithMusic = true)
        assertFalse(d.dance)
        assertFalse(d.party)
        assertTrue(d.reason.contains("permiso"))
    }

    @Test
    fun `si la persona lo desactivo no baila`() {
        val d = MusicReactionPolicy.decide(cancion, permissionGranted = true, danceWithMusic = false, partyWithMusic = true)
        assertFalse(d.dance)
    }

    @Test
    fun `en pausa se detiene`() {
        val pausada = cancion.copy(isPlaying = false)
        assertFalse(
            MusicReactionPolicy.decide(pausada, true, true, false).dance
        )
        assertFalse(
            MusicReactionPolicy.decide(null, true, true, false).dance
        )
    }

    @Test
    fun `el modo fiesta solo se enciende si baila`() {
        val conFiesta = MusicReactionPolicy.decide(cancion, true, true, partyWithMusic = true)
        assertTrue(conFiesta.party)
        val pausada = cancion.copy(isPlaying = false)
        assertFalse(
            MusicReactionPolicy.decide(pausada, true, true, partyWithMusic = true).party
        )
    }

    @Test
    fun `el baile manual manda sobre todo`() {
        val d = MusicReactionPolicy.decide(
            nowPlaying = null,
            permissionGranted = false,
            danceWithMusic = false,
            partyWithMusic = false,
            manualDance = true
        )
        assertTrue(d.dance)
        assertEquals("groove", d.style)
    }

    @Test
    fun `el ritmo marcado a mano manda sobre la estimacion`() {
        val d = MusicReactionPolicy.decide(
            nowPlaying = cancion,
            permissionGranted = true,
            danceWithMusic = true,
            partyWithMusic = false,
            bpmOverride = 128
        )
        assertEquals(128, d.bpm)
        assertEquals("giro", d.style)
    }

    @Test
    fun `un ritmo marcado fuera de rango se ignora`() {
        val d = MusicReactionPolicy.decide(cancion, true, true, false, bpmOverride = 400)
        assertNotEquals(400, d.bpm)
        assertTrue(d.bpm in MusicReactionPolicy.MIN_BPM..MusicReactionPolicy.MAX_BPM)
    }

    @Test
    fun `la clave de una cancion tolera mayusculas y espacios`() {
        assertEquals(
            MusicReactionPolicy.claveTema("  Boombastic ", "SHAGGY"),
            MusicReactionPolicy.claveTema("boombastic", "shaggy")
        )
        assertNull(MusicReactionPolicy.claveTema(null, "Shaggy"))
        assertNull(MusicReactionPolicy.claveTema("   ", "Shaggy"))
    }

    @Test
    fun `la huella no contiene el titulo de la cancion`() {
        val huella = MusicReactionPolicy.huellaTema("Boombastic", "Shaggy")!!
        assertFalse("el título no debe quedar escrito", huella.contains("boombastic", true))
        assertFalse(huella.contains("shaggy", true))
        assertTrue(huella.startsWith("t"))
    }

    @Test
    fun `la huella es estable y distinta por cancion`() {
        assertEquals(
            MusicReactionPolicy.huellaTema("Boombastic", "Shaggy"),
            MusicReactionPolicy.huellaTema(" boombastic ", "SHAGGY")
        )
        assertNotEquals(
            MusicReactionPolicy.huellaTema("Boombastic", "Shaggy"),
            MusicReactionPolicy.huellaTema("Angel", "Shaggy")
        )
        assertNull(MusicReactionPolicy.huellaTema(null, null))
    }

    @Test
    fun `el ritmo es estable por cancion y distinto entre canciones`() {
        val a = MusicReactionPolicy.bpmFor("Boombastic", "Shaggy")
        val b = MusicReactionPolicy.bpmFor("Boombastic", "Shaggy")
        assertEquals(a, b)
        assertTrue(a in MusicReactionPolicy.MIN_BPM..MusicReactionPolicy.MAX_BPM)

        val distintas = (1..25).map { MusicReactionPolicy.bpmFor("Canción $it", "Artista") }
        assertTrue("debería haber variedad de ritmos", distintas.toSet().size > 4)
        assertTrue(distintas.all { it >= MusicReactionPolicy.MIN_BPM })
        assertTrue(distintas.all { it <= MusicReactionPolicy.MAX_BPM })
    }

    @Test
    fun `sin metadatos usa un ritmo por defecto`() {
        assertEquals(104, MusicReactionPolicy.bpmFor(null, null))
        assertEquals(104, MusicReactionPolicy.bpmFor("   ", ""))
    }

    @Test
    fun `el estilo corresponde al rango de ritmo`() {
        assertEquals("fiesta", MusicReactionPolicy.styleFor(140))
        assertEquals("giro", MusicReactionPolicy.styleFor(120))
        assertEquals("groove", MusicReactionPolicy.styleFor(104))
        assertEquals("balanceo", MusicReactionPolicy.styleFor(92))
        assertEquals("rebote", MusicReactionPolicy.styleFor(76))
        assertTrue(MusicReactionPolicy.STYLES.contains(MusicReactionPolicy.styleFor(104)))
    }

    @Test
    fun `la etiqueta de origen no expone el nombre del paquete`() {
        assertEquals("Spotify", cancion.sourceLabel())
        assertEquals(
            "YouTube Music",
            cancion.copy(packageName = "com.google.android.apps.youtube.music").sourceLabel()
        )
        assertEquals(
            "otra app",
            cancion.copy(packageName = "com.raro.reproductor").sourceLabel()
        )
        assertTrue(cancion.describe().contains("Boombastic"))
        assertNotEquals("com.spotify.music", cancion.describe())
    }
}
