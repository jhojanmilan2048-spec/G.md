package com.example.marionettassistant.domain.music

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * El fallo real que motivó estas pruebas: cuando no había música sonando y se
 * pedía una orden ambigua, el mensaje debía seguir al chat. Pero además se
 * comprueba la coherencia entre «hay música» y lo que devuelve la política, que
 * es de donde colgaba el baile.
 */
class MusicaSinSesionTest {

    @Test
    fun `sin musica las ordenes explicitas siguen funcionando`() {
        // El volumen y la reproducción no necesitan contexto.
        assertEquals(
            MusicCommandPolicy.Accion.SUBIR_VOLUMEN,
            MusicCommandPolicy.interpretar("sube el volumen", false)
        )
        assertEquals(
            MusicCommandPolicy.Accion.REPRODUCIR,
            MusicCommandPolicy.interpretar("pon música", false)
        )
    }

    @Test
    fun `sin musica las ambiguas se van al chat`() {
        listOf("pausa", "siguiente", "silencio", "play", "anterior").forEach { orden ->
            assertEquals(
                "«$orden» no debería dispararse sin música",
                null,
                MusicCommandPolicy.interpretar(orden, false)
            )
        }
    }

    @Test
    fun `con musica las ambiguas si disparan`() {
        listOf("pausa", "siguiente", "silencio", "play", "anterior").forEach { orden ->
            assertTrue(
                "«$orden» debería dispararse con música",
                MusicCommandPolicy.interpretar(orden, true) != null
            )
        }
    }

    @Test
    fun `la decision de bailar exige permiso y reproduccion`() {
        val cancion = NowPlaying("com.spotify.music", "Tema", "Artista", isPlaying = true)

        val sinPermiso = MusicReactionPolicy.decide(
            nowPlaying = cancion,
            permissionGranted = false,
            danceWithMusic = true,
            partyWithMusic = false
        )
        assertFalse(sinPermiso.dance)

        val enPausa = MusicReactionPolicy.decide(
            nowPlaying = cancion.copy(isPlaying = false),
            permissionGranted = true,
            danceWithMusic = true,
            partyWithMusic = false
        )
        assertFalse(enPausa.dance)

        val normal = MusicReactionPolicy.decide(
            nowPlaying = cancion,
            permissionGranted = true,
            danceWithMusic = true,
            partyWithMusic = false
        )
        assertTrue(normal.dance)
        assertTrue(normal.bpm in MusicReactionPolicy.MIN_BPM..MusicReactionPolicy.MAX_BPM)
    }

    @Test
    fun `pulsar no se confunde con otra app`() {
        // Pulsar no tiene nombre propio reconocido: debe caer en «otra app» y no mentir.
        assertEquals("otra app", NowPlaying("com.example.pulsar", null, null, true).sourceLabel())
        assertEquals("Spotify", NowPlaying("com.spotify.music", null, null, true).sourceLabel())
    }
}
