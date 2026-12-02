package com.example.marionettassistant.domain.juegos

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** M8.4 — el diario de partidas: duración, «hace», frase y semana. */
class DiarioPartidasTest {

    private fun p(
        nombre: String = "Free Fire",
        inicio: Long = 1_000L,
        fin: Long = 1_000L + 45 * 60_000L,
        suavidad: String = ""
    ) = Partida("pkg", nombre, inicio, fin, suavidad)

    @Test
    fun duracion_45min() = assertEquals("45 min", DiarioPartidas.duracion(p()))

    @Test
    fun duracion_60min_esUnaHora() =
        assertEquals("1 h", DiarioPartidas.duracion(p(fin = 1_000L + 60 * 60_000L)))

    @Test
    fun duracion_125min_dosHorasCinco() =
        assertEquals("2 h 5 min", DiarioPartidas.duracion(p(fin = 1_000L + 125 * 60_000L)))

    @Test
    fun duracion_negativa_noBajaDeCero() =
        assertEquals("0 min", DiarioPartidas.duracion(p(inicio = 5_000L, fin = 1_000L)))

    @Test
    fun hace_recientes() {
        val ahora = 10_000_000L
        assertEquals("ahora mismo", DiarioPartidas.hace(ahora, ahora - 30_000L))
        assertEquals("hace 30 min", DiarioPartidas.hace(ahora, ahora - 30 * 60_000L))
        assertEquals("hace 5 h", DiarioPartidas.hace(ahora, ahora - 5 * 60 * 60_000L))
        assertEquals("hace 3 días", DiarioPartidas.hace(ahora, ahora - 3L * 24 * 60 * 60_000L))
    }

    @Test
    fun frase_preguntaSegunSuavidad() {
        val fluido = DiarioPartidas.frasePara(p(suavidad = "FLUIDO"))
        assertTrue(fluido.contains("Jugaste Free Fire 45 min"))
        assertTrue(fluido.contains("fluida") || fluido.contains("fluido"))
        assertTrue(fluido.contains("?"))

        val tirones = DiarioPartidas.frasePara(p(suavidad = "TIRONES"))
        assertTrue(tirones.contains("tirones"))
        assertTrue(tirones.contains("?"))

        val sinDatos = DiarioPartidas.frasePara(p(suavidad = ""))
        assertTrue(sinDatos.contains("¿Qué tal estuvo?"))
    }

    @Test
    fun resumen_cuentaPartidasYTiempo() {
        val l = listOf(
            p(fin = 1_000L + 30 * 60_000L),
            p(fin = 1_000L + 45 * 60_000L),
            p(fin = 1_000L + 25 * 60_000L)
        )
        assertEquals("3 partidas · 1 h 40 min", DiarioPartidas.resumen(l))
        assertEquals("", DiarioPartidas.resumen(emptyList()))
    }

    @Test
    fun semana_filtroDe7Dias() {
        val ahora = 10_000_000_000L
        val dentro = p(inicio = ahora - 2L * 24 * 60 * 60_000L, fin = ahora - 2L * 24 * 60 * 60_000L + 60_000L)
        val fuera = p(inicio = ahora - 8L * 24 * 60 * 60_000L, fin = ahora - 8L * 24 * 60 * 60_000L + 60_000L)
        val res = DiarioPartidas.deLaSemana(listOf(fuera, dentro), ahora)
        assertEquals(1, res.size)
        assertEquals(dentro.inicio, res[0].inicio)
    }
}
