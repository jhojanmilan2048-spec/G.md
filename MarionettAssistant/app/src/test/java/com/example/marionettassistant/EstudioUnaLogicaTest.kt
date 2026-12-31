package com.example.marionettassistant

import com.example.marionettassistant.domain.estudio.BancoPreguntas
import com.example.marionettassistant.domain.estudio.UnaAdmision
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.ZoneId
import java.time.ZonedDateTime

/**
 * M45-r13 — el plan de admisión UNA Puno es PURO y determinista:
 * mismo día + mismo dominio → mismo plan. Sin modelo, sin internet.
 */
class EstudioUnaLogicaTest {

    private fun enLima(anio: Int, mes: Int, dia: Int, hora: Int = 12): Long =
        ZonedDateTime.of(anio, mes, dia, hora, 0, 0, 0, ZoneId.of("America/Lima"))
            .toInstant().toEpochMilli()

    @Test
    fun `diasRestantes cuenta hasta el 16 de enero de 2027`() {
        assertEquals(16, UnaAdmision.diasRestantes(enLima(2026, 12, 31)))
        assertEquals(1, UnaAdmision.diasRestantes(enLima(2027, 1, 15)))
        assertEquals(0, UnaAdmision.diasRestantes(enLima(2027, 1, 16)))
        assertTrue(UnaAdmision.diasRestantes(enLima(2027, 1, 18)) < 0)
    }

    @Test
    fun `el dominio sube por acierto con techo y baja sin piso negativo`() {
        assertEquals(20, UnaAdmision.nuevoDominio(0, true))
        assertEquals(100, UnaAdmision.nuevoDominio(90, true))
        assertEquals(0, UnaAdmision.nuevoDominio(20, false))
        assertEquals(20, UnaAdmision.nuevoDominio(60, false))
    }

    @Test
    fun `el plan de hoy ordena por peso del examen x debilidad`() {
        val dominio = mapOf("bio-celula" to 100) // ya dominado
        val plan = UnaAdmision.planDelDia(16, dominio, bloque = 5)
        assertEquals(5, plan.size)
        // Bio pesa 6 preguntas: a dominio igual, su primer tema (no dominado) abre.
        assertTrue(plan.first().asignatura != "civ") // la menos pesada no abre
        assertTrue(plan.none { it.id == "bio-celula" }) // dominado no vuelve primero
    }

    @Test
    fun `los tres ultimos dias son repaso de lo mas debil`() {
        val plan = UnaAdmision.planDelDia(3, emptyMap(), bloque = 5)
        assertEquals(5, plan.size)
        // Con todo en 0, el orden débil = el fijado por peso: bio primero.
        assertTrue(plan.first().asignatura == "bio")
    }

    @Test
    fun `con el examen hoy o pasado no hay plan`() {
        assertTrue(UnaAdmision.planDelDia(0, emptyMap()).isEmpty())
        assertTrue(UnaAdmision.planDelDia(-2, emptyMap()).isEmpty())
    }

    @Test
    fun `siguienteTema respeta las evitadas y pasa al debil global`() {
        val plan = UnaAdmision.planDelDia(16, emptyMap(), bloque = 5)
        val evitadas = plan.map { it.id }.toSet()
        val siguiente = UnaAdmision.siguienteTema(16, emptyMap(), evitadas)
        assertTrue(siguiente != null)
        assertTrue(siguiente!!.id !in evitadas)
    }

    @Test
    fun `el puntaje del simulacro usa la regla REAL del examen`() {
        // correcta 10, blanco 2, incorrecta 0.
        assertEquals(
            22,
            UnaAdmision.puntajeSimulacro(listOf("a", "b", ""), listOf("a", "b", "c"))
        )
        assertEquals(
            10,
            UnaAdmision.puntajeSimulacro(listOf("a", "z"), listOf("a", "b"))
        )
        assertEquals(
            12,
            UnaAdmision.puntajeSimulacro(listOf(null, "b", "z"), listOf("a", "b", "c"))
        )
    }

    @Test
    fun `el banco cubre todas las asignaturas con 5 alternativas`() {
        assertEquals(90, BancoPreguntas.TODAS.size)
        assertEquals(
            "los ids deben ser únicos",
            BancoPreguntas.TODAS.size,
            BancoPreguntas.TODAS.map { it.id }.distinct().size
        )
        for (p in BancoPreguntas.TODAS) {
            assertEquals("la pregunta ${p.id} debe tener 5 opciones", 5, p.opciones.size)
            assertTrue("la correcta de ${p.id} fuera de rango", p.correcta in 0..4)
            assertTrue("sin explicación en ${p.id}", p.explicacion.isNotBlank())
            assertTrue("tema inexistente en ${p.id}", UnaAdmision.TEMAS.any { it.id == p.tema })
        }
        // Las asignaturas pesadas (Biomédicas) tienen más preguntas.
        assertTrue(BancoPreguntas.delTema("bio-celula").size >= 2)
        assertTrue(BancoPreguntas.porId("qui-3") != null)
        assertEquals("C", BancoPreguntas.letraDe(BancoPreguntas.porId("qui-3")!!))
    }

    @Test
    fun `la distribucion del banco respeta el peso Biomédicas (r15)`() {
        fun cuenta(asignatura: String) = BancoPreguntas.TODAS
            .map { UnaAdmision.TEMAS.first { t -> t.id == it.tema }.asignatura }
            .count { it == asignatura }
        // Banco 90: bio 14, qui 12, rm 11, rv 11, fis 10, mat 15, his 7, geo 6, civ 4.
        assertEquals(14, cuenta("bio"))
        assertEquals(12, cuenta("qui"))
        assertEquals(11, cuenta("rm"))
        assertEquals(11, cuenta("rv"))
        assertEquals(10, cuenta("fis"))
        assertEquals(15, cuenta("mat"))
        assertEquals(7, cuenta("his"))
        assertEquals(6, cuenta("geo"))
        assertEquals(4, cuenta("civ"))
    }

    @Test
    fun `la jornada de hoy son 6 bloques de 50 min con descansos (r15)`() {
        val jornada = UnaAdmision.planDeHoras(10, emptyMap())
        assertEquals(UnaAdmision.BLOQUES_DIA, jornada.size)
        assertEquals(300, UnaAdmision.META_MINUTOS)
        for (b in jornada) {
            assertEquals(50, b.minutos)
            assertTrue("cada bloque lleva tema", b.tema != null)
        }
        assertEquals(0, jornada.last().descanso)
        assertTrue(jornada.dropLast(1).all { it.descanso == 10 })
    }

    @Test
    fun `el simulacro replica la matriz real de 48 conocimientos (r15)`() {
        val s = BancoPreguntas.simulacro(10)
        assertEquals(48, s.size)
        assertEquals(
            "las 48 deben ser distintas",
            48,
            s.map { it.id }.distinct().size
        )
        // Exactamente el número de la matriz por asignatura.
        val porAsig = s
            .map { p -> UnaAdmision.TEMAS.first { t -> t.id == p.tema }.asignatura }
            .groupingBy { it }.eachCount()
        for (a in UnaAdmision.ASIGNATURAS) {
            assertEquals(a.preguntas, porAsig[a.id] ?: 0)
        }
        // Determinista el mismo día y rota al día siguiente.
        assertEquals(BancoPreguntas.simulacro(10), s)
        assertTrue(BancoPreguntas.simulacro(11) != s)
    }

    @Test
    fun `la racha cuenta dias consecutivos con la meta (r15)`() {
        val meta = UnaAdmision.META_MINUTOS
        val hoy = java.time.LocalDate.of(2027, 1, 10)
        // Hoy incompleto: la racha viene desde ayer.
        assertEquals(
            2,
            UnaAdmision.racha(
                mapOf("2027-01-08" to meta, "2027-01-09" to meta, "2027-01-10" to 120),
                hoy
            )
        )
        // Hoy cumplido: cuenta desde hoy.
        assertEquals(
            3,
            UnaAdmision.racha(
                mapOf("2027-01-08" to meta, "2027-01-09" to meta, "2027-01-10" to meta),
                hoy
            )
        )
        // Sin nada anotado: cero.
        assertEquals(0, UnaAdmision.racha(emptyMap(), hoy))
    }

    @Test
    fun `textoMinutos y fechaHoyISO formatean como se hablan (r15)`() {
        assertEquals("5 h", UnaAdmision.textoMinutos(300))
        assertEquals("5 h 30 min", UnaAdmision.textoMinutos(330))
        assertEquals("45 min", UnaAdmision.textoMinutos(45))
        assertEquals("2027-01-10", UnaAdmision.fechaHoyISO(enLima(2027, 1, 10)))
        assertEquals(10, UnaAdmision.diaDelAnio(enLima(2027, 1, 10)))
    }

    @Test
    fun `la matriz biomédica suma 48 conocimientos mas 12 aptitudinales`() {
        val total = UnaAdmision.ASIGNATURAS.sumOf { it.preguntas }
        assertEquals(48, total)
        assertEquals(60, total + 12)
    }

    @Test
    fun `el checklist de inscripcion y el reglamento van en el mensaje`() {
        assertTrue(UnaAdmision.CHECKLIST_INSCRIPCION.contains("4 al 12"))
        assertTrue(UnaAdmision.CHECKLIST_EXAMEN.contains("lápiz 2B"))
        assertTrue(UnaAdmision.REGLA_BLANCOS.contains("BLANCO 2"))
        assertTrue(
            UnaAdmision.fraseCuenta(16, 3, 10).contains("16 días")
        )
        assertTrue(UnaAdmision.fraseCuenta(0, 0, 0).contains("HOY"))
        assertNull(UnaAdmision.siguienteTema(16, emptyMap(), UnaAdmision.TEMAS.map { it.id }.toSet()))
    }
}
