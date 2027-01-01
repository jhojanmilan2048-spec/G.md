package com.example.marionettassistant

import com.example.marionettassistant.data.local.Accion
import com.example.marionettassistant.data.local.RegistroDeAcciones
import com.example.marionettassistant.domain.estudio.UnaAdmision
import com.example.marionettassistant.domain.vida.Autonomia
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate
import java.time.ZoneId

/**
 * M45-r16 — consciencia de acciones y autonomía: la prioridad de la
 * sugerencia y el registro de acciones son PUROS y deterministas.
 */
class AutonomiaLogicaTest {

    private fun base(
        dias: Int = 14,
        minutos: Int = 0,
        racha: Int = 0,
        diasSim: Int? = null,
        respondidas: Int = 0,
        hora: Int = 12,
        ventana: Boolean = false,
        fecha: String = "2027-01-02"
    ) = Autonomia.EstadoMision(
        diasRestantes = dias,
        minutosHoy = minutos,
        metaMinutos = UnaAdmision.META_MINUTOS,
        racha = racha,
        diasDesdeUltimoSimulacro = diasSim,
        respondidas = respondidas,
        hora = hora,
        ultimoAcciones = null,
        fechaISO = fecha,
        ventanaInscripcion = ventana
    )

    @Test
    fun `la inscripcion presencial gana mientras siga la ventana (r16)`() {
        val s = Autonomia.sugerencia(base(dias = 9, ventana = true, hora = 8))
        assertTrue("inscripción primero", s.contains("inscripción presencial"))
        // Sin ventana, la misma tarde sin estudiar abre el bloque 1.
        val sinVentana = Autonomia.sugerencia(base(dias = 9, hora = 20))
        assertTrue(sinVentana.contains("bloque 1"))
    }

    @Test
    fun `el examen hoy manda sobre todo lo demas (r16)`() {
        assertTrue(
            Autonomia.sugerencia(base(dias = 0, ventana = false))
                .contains("HOY es el examen")
        )
    }

    @Test
    fun `pasado el examen se ofrece rehacer el plan (r16)`() {
        assertTrue(
            Autonomia.sugerencia(base(dias = -3)).contains("rehago el plan")
        )
    }

    @Test
    fun `la vispera no abre temas nuevos (r16)`() {
        assertTrue(
            Autonomia.sugerencia(base(dias = 1)).contains("Nada de temas nuevos")
        )
    }

    @Test
    fun `tarde sin estudiar y racha en riesgo de noche (r16)`() {
        assertTrue(
            Autonomia.sugerencia(base(dias = 14, minutos = 0, hora = 17))
                .contains("bloque 1")
        )
        val noche = Autonomia.sugerencia(
            base(dias = 14, minutos = 100, hora = 21, diasSim = 1, respondidas = 10)
        )
        assertTrue(noche.contains("riesgo"))
        assertTrue(noche.contains("200 min")) // 300 − 100
    }

    @Test
    fun `sin practica nunca, quiz antes que simulacro (r16)`() {
        val nunca = Autonomia.sugerencia(
            base(dias = 14, minutos = 200, hora = 12, respondidas = 0)
        )
        assertTrue(nunca.contains("ni una pregunta"))
        // Ya practicó pero jamás rindió simulacro → toca el completo.
        val sinSim = Autonomia.sugerencia(
            base(dias = 14, minutos = 200, hora = 12, respondidas = 30)
        )
        assertTrue(sinSim.contains("Nunca has rendido un simulacro"))
        // Vencido por días.
        val vencido = Autonomia.sugerencia(
            base(dias = 14, minutos = 200, hora = 12, diasSim = 4, respondidas = 30)
        )
        assertTrue(vencido.contains("4 días sin simulacro"))
    }

    @Test
    fun `meta cumplida con racha propone medir (r16)`() {
        val s = Autonomia.sugerencia(
            base(dias = 14, minutos = 300, diasSim = 1, respondidas = 40, racha = 3)
        )
        assertTrue(s.contains("Meta cumplida"))
        assertTrue(s.contains("3 día"))
    }

    @Test
    fun `reflexion narra ultima accion, mision y sugerencia (r16)`() {
        val e = base(dias = 12, minutos = 150)
            .copy(ultimoAcciones = "musica: pausa")
        val r = Autonomia.reflexion(e)
        assertTrue("dice lo que hizo", r.contains("pausa"))
        assertTrue("narra la misión", r.contains("misión"))
        assertTrue("con días", r.contains("12 día"))
        assertTrue("cierra con su propuesta", r.contains("si fuera por mí"))
    }

    @Test
    fun `registro truncar deHoy y parseo (r16)`() {
        val zona = ZoneId.of("America/Lima")
        val msHoy = LocalDate.parse("2027-01-02")
            .atStartOfDay(zona).plusHours(10).toInstant().toEpochMilli()
        val msAyer = LocalDate.parse("2027-01-01")
            .atStartOfDay(zona).plusHours(10).toInstant().toEpochMilli()
        val acciones = listOf(
            Accion("musica", "pausa", msHoy),
            Accion("estudio", "quiz", msAyer)
        )
        assertEquals(1, RegistroDeAcciones.Logica.deHoy(acciones, "2027-01-02").size)
        assertEquals(1, RegistroDeAcciones.Logica.truncar(acciones, 1).size)
        assertEquals(2, RegistroDeAcciones.Logica.truncar(acciones, 99).size)
        val parseadas = RegistroDeAcciones.Logica.deTexto(
            """[{"tipo":"musica","detalle":"pausa","ms":123}]"""
        )
        assertEquals(1, parseadas.size)
        assertEquals("musica", parseadas[0].tipo)
        assertEquals(0, RegistroDeAcciones.Logica.deTexto("no-json").size)
    }

    @Test
    fun `el maximo del anillo es 50 (r16)`() {
        assertEquals(50, RegistroDeAcciones.Logica.MAX)
    }

    @Test
    fun `esUrgente marca lo urgente y calla lo que no (r17)`() {
        val aut = Autonomia
        // Urgentes: inscripción, víspera, tarde sin arrancar, racha de noche.
        assertTrue(aut.esUrgente(base(dias = 9, ventana = true, hora = 10)))
        assertTrue(aut.esUrgente(base(dias = 1, hora = 10)))
        assertTrue(aut.esUrgente(base(dias = 14, minutos = 0, hora = 17)))
        assertTrue(aut.esUrgente(base(dias = 14, minutos = 100, hora = 21)))
        assertTrue(aut.esUrgente(base(dias = 3, hora = 10)))
        // NO urgentes: meta cumplida de tarde, todo al día, examen lejano.
        assertTrue(!aut.esUrgente(base(dias = 14, minutos = 300, hora = 17)))
        assertTrue(!aut.esUrgente(base(dias = 14, minutos = 200, hora = 12)))
        assertTrue(!aut.esUrgente(base(dias = 10, minutos = 310, hora = 21)))
    }

    @Test
    fun `resumenSemana suma 7 dias y halla el mejor (r17)`() {
        val hoy = java.time.LocalDate.of(2027, 1, 10) // domingo
        val s = Autonomia.resumenSemana(
            mapOf(
                "2027-01-04" to 300, // lunes: meta cumplida
                "2027-01-06" to 130, // miércoles
                "2027-01-09" to 50   // sábado
            ),
            hoy,
            300
        )
        assertEquals(480, s.totalMin)
        assertEquals(1, s.diasCumplidos)
        assertEquals(3, s.diasConEstudio)
        assertEquals("lunes", s.mejorDia)
        assertEquals(300, s.mejorMin)
        assertEquals("domingo", Autonomia.nombreDia("2027-01-10"))
        assertEquals("miércoles", Autonomia.nombreDia("2027-01-06"))
    }

    @Test
    fun `textoSemana sin y con estudio (r17)`() {
        val vacia = Autonomia.Semana(0, 0, 0, "", 0)
        assertTrue(Autonomia.textoSemana(vacia, 300).contains("sin minutos"))
        val s = Autonomia.Semana(480, 1, 3, "lunes", 300)
        val texto = Autonomia.textoSemana(s, 300)
        assertTrue(texto.contains("8 h"))
        assertTrue(texto.contains("1 de 3"))
        assertTrue(texto.contains("lunes"))
    }

    @Test
    fun `porTipo filtra las propuestas (r17)`() {
        val acciones = listOf(
            Accion("propongo", "inscripción", 1L),
            Accion("musica", "pausa", 2L),
            Accion("propongo", "simulacro", 3L)
        )
        val props = RegistroDeAcciones.Logica.porTipo(acciones, "propongo")
        assertEquals(2, props.size)
        assertEquals("inscripción", props[0].detalle)
        assertEquals(0, RegistroDeAcciones.Logica.porTipo(acciones, "noexiste").size)
    }

    @Test
    fun `ventanaInscripcion solo del 4 al 12 de enero 2027 (r17)`() {
        val aut = Autonomia
        assertTrue(aut.ventanaInscripcion("2027-01-04"))
        assertTrue(aut.ventanaInscripcion("2027-01-12"))
        assertTrue(!aut.ventanaInscripcion("2027-01-13"))
        assertTrue(!aut.ventanaInscripcion("2026-01-06"))
        assertTrue(!aut.ventanaInscripcion("basura"))
    }

    @Test
    fun `reflexion menciona su ultima propuesta (r17)`() {
        val e = base(dias = 12, minutos = 150)
            .copy(ultimaPropuesta = "la inscripción presencial cierra el 12")
        val r = Autonomia.reflexion(e)
        assertTrue(r.contains("última propuesta"))
        assertTrue(r.contains("inscripción presencial cierra el 12"))
        // Sin propuestas previas, la reflexión no la menciona.
        assertTrue(!Autonomia.reflexion(base(dias = 12)).contains("última propuesta"))
    }
}
