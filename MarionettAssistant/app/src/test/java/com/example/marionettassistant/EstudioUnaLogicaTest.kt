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
        assertEquals(72, BancoPreguntas.TODAS.size)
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
    fun `la distribucion del banco respeta el peso Biomédicas (r14)`() {
        fun cuenta(asignatura: String) = BancoPreguntas.TODAS
            .map { UnaAdmision.TEMAS.first { t -> t.id == it.tema }.asignatura }
            .count { it == asignatura }
        // Banco 72: bio 11, qui 9, rm 9, rv 9, fis 8, mat 12, his 6, geo 5, civ 3.
        assertEquals(11, cuenta("bio"))
        assertEquals(9, cuenta("qui"))
        assertEquals(9, cuenta("rm"))
        assertEquals(9, cuenta("rv"))
        assertEquals(8, cuenta("fis"))
        assertEquals(12, cuenta("mat"))
        assertEquals(6, cuenta("his"))
        assertEquals(5, cuenta("geo"))
        assertEquals(3, cuenta("civ"))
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
