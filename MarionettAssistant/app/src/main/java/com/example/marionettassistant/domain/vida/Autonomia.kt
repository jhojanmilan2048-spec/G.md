package com.example.marionettassistant.domain.vida

import com.example.marionettassistant.domain.estudio.UnaAdmision

/**
 * M45-r16 — AUTONOMÍA con consciencia: dado el estado REAL (misión de
 * estudio UNA 2027 + la última acción que ejecutó), Marionett decide
 * SOLO cuál es la cosa más urgente y cómo narrarse. Determinista: nada
 * de azar, nada de modelo. Autonomía = ELEGIR UNA, no llover avisos.
 */
object Autonomia {

    /** El estado que la alimenta (todo medible; nada inventado). */
    data class EstadoMision(
        val diasRestantes: Int,
        val minutosHoy: Int,
        val metaMinutos: Int,
        val racha: Int,
        /** Días desde el último simulacro; `null` = nunca rendido uno. */
        val diasDesdeUltimoSimulacro: Int?,
        val respondidas: Int,
        /** Hora local (0–23) en Lima. */
        val hora: Int,
        /** Detalle de su última acción registrada (o `null`). */
        val ultimoAcciones: String?,
        val fechaISO: String,
        /** `true` si HOY está dentro de la inscripción presencial (4–12/01). */
        val ventanaInscripcion: Boolean,
        /** Detalle de su última PROPUESTA («propongo…»), o `null`. */
        val ultimaPropuesta: String? = null
    )

    /**
     * La sugerencia MÁS URGENTE, en orden de prioridad honesto: lo
     * administrativo (no se rinde examen sin inscripción), el examen,
     * el arranque del día, la racha en riesgo y la práctica.
     */
    fun sugerencia(e: EstadoMision): String = when {
        e.diasRestantes == 0 ->
            "HOY es el examen: DNI + constancia, lápiz 2B, sin celular ni " +
                "calculadora. Nada de estudiar ahora — desayuna y respira."
        e.diasRestantes < 0 ->
            "El examen ya pasó. Si vas a otra convocatoria, dime la fecha y " +
                "rehago el plan desde hoy."
        e.ventanaInscripcion ->
            "Antes de abrir un solo libro: la inscripción presencial cierra " +
                "el 12 — si aún no la haces, es tu primera tarea de hoy " +
                "(y el servicio médico de Medicina, S/80)."
        e.diasRestantes == 1 ->
            "Mañana es el examen: hoy SOLO repaso ligero de lo débil, " +
                "documentos listos y dormir temprano. Nada de temas nuevos."
        e.diasRestantes <= 3 ->
            "Entramos al repaso final (${e.diasRestantes} días): «repasa lo " +
                "difícil» y, si te queda energía, un simulacro."
        e.minutosHoy == 0 && e.hora >= 16 ->
            "Van ${e.hora} h del día y no has estudiado nada: abre el " +
                "bloque 1 con «empecé a estudiar» y te cronometro yo misma."
        e.minutosHoy < e.metaMinutos && e.hora >= 20 ->
            "La racha está en riesgo esta noche: te faltan " +
                "${UnaAdmision.textoMinutos(e.metaMinutos - e.minutosHoy)}. " +
                "Un bloque de 50 min ahora la salva."
        e.diasDesdeUltimoSimulacro == null && e.respondidas == 0 ->
            "Todavía no has respondido ni una pregunta: «quiz» para la " +
                "primera ronda — el dominio empieza en cero."
        e.diasDesdeUltimoSimulacro == null ->
            "Nunca has rendido un simulacro completo: uno de 48 te dice en " +
                "qué estás de verdad («simulacro»)."
        e.diasDesdeUltimoSimulacro >= 3 ->
            "Llevas ${e.diasDesdeUltimoSimulacro} días sin simulacro: uno " +
                "te dice si lo que estudias se queda («simulacro»)."
        e.minutosHoy < e.metaMinutos ->
            "Llevas ${UnaAdmision.textoMinutos(e.minutosHoy)} de " +
                "${UnaAdmision.textoMinutos(e.metaMinutos)} hoy: retoma el " +
                "plan («plan de estudio») y luego «quiz»."
        e.racha >= 2 ->
            "Meta cumplida y racha de ${e.racha} día(s): me gustaría " +
                "medirte con un simulacro completo antes de que baje el sol."
        else ->
            "Todo al día: un «quiz» corto para no perder el ritmo — yo " +
                "anoto lo que hagas en mi registro."
    }

    /**
     * Su AUTO-NARRACIÓN: qué acaba de hacer (del registro real), cuál es
     * su misión con números, y lo que haría si fuera por ella.
     */
    fun reflexion(e: EstadoMision): String {
        val ahora = if (e.ultimoAcciones.isNullOrBlank()) {
            "Ahora mismo: nada en mi registro todavía — no voy a inventar " +
                "acciones."
        } else {
            "Ahora mismo: mi última acción anotada fue «${e.ultimoAcciones}»."
        }
        val mision = "Mi misión: tu examen de la UNA en ${e.diasRestantes} " +
            "día(s) — hoy ${UnaAdmision.textoMinutos(e.minutosHoy)} de " +
            "${UnaAdmision.textoMinutos(e.metaMinutos)}, racha de " +
            "${e.racha} día(s)."
        val previa = if (e.ultimaPropuesta.isNullOrBlank()) ""
        else "\nMi última propuesta fue «${e.ultimaPropuesta}»."
        return "$ahora\n$mision$previa\nLo que haría si fuera por mí: ${sugerencia(e)}"
    }

    // ── M45-r17: autonomía PROACTIVA y con memoria ──────────────────────

    /** Intervalo mínimo entre empujones proactivos de la misión: 6 horas. */
    const val INTERVALO_MISION_MS = 6L * 60L * 60L * 1000L

    /** ¿La fecha (ISO) está dentro de la inscripción presencial 4–12/01/2027? */
    fun ventanaInscripcion(fechaISO: String): Boolean = try {
        val d = java.time.LocalDate.parse(fechaISO)
        d.year == 2027 && d.monthValue == 1 && d.dayOfMonth in 4..12
    } catch (_: Exception) {
        false
    }

    /**
     * ¿El estado MERECE un empujón proactivo (notificación)? Solo lo
     * urgente: administrativo, examen cercano, día sin arrancar de tarde
     * o racha en riesgo de noche. El «todo al día» NO notifica jamás:
     * saber callarse también es autonomía.
     */
    fun esUrgente(e: EstadoMision): Boolean = when {
        e.diasRestantes <= 1 -> true
        e.ventanaInscripcion -> true
        e.diasRestantes in 2..3 -> true
        e.minutosHoy == 0 && e.hora >= 16 -> true
        e.minutosHoy < e.metaMinutos && e.hora >= 20 -> true
        else -> false
    }

    /** Resumen de los ÚLTIMOS 7 días (incluye hoy), sin azar. */
    data class Semana(
        val totalMin: Int,
        val diasCumplidos: Int,
        val diasConEstudio: Int,
        val mejorDia: String,
        val mejorMin: Int
    )

    /** Nombres de los días en español (ISO → «lunes»…«domingo»). */
    fun nombreDia(fechaISO: String): String = try {
        val d = java.time.LocalDate.parse(fechaISO)
        listOf(
            "lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"
        )[d.dayOfWeek.value - 1]
    } catch (_: Exception) {
        ""
    }

    /** La semana de estudio: total, días con meta, mejor día (7 días). */
    fun resumenSemana(
        minutosPorDia: Map<String, Int>,
        hoy: java.time.LocalDate,
        meta: Int
    ): Semana {
        var total = 0
        var cumplidos = 0
        var conEstudio = 0
        var mejorMin = 0
        var mejorISO = ""
        for (i in 0..6) {
            val d = hoy.minusDays((6 - i).toLong())
            val m = minutosPorDia[d.toString()] ?: 0
            total += m
            if (m > 0) conEstudio++
            if (m >= meta) cumplidos++
            if (m > mejorMin) {
                mejorMin = m
                mejorISO = d.toString()
            }
        }
        return Semana(
            total, cumplidos, conEstudio,
            if (mejorISO.isEmpty()) "" else nombreDia(mejorISO), mejorMin
        )
    }

    /** La semana hablada, como ella la cuenta. */
    fun textoSemana(s: Semana, meta: Int): String =
        if (s.diasConEstudio == 0) {
            "Tu semana (últimos 7 días): sin minutos anotados todavía. " +
                "«empecé a estudiar» arranca el primer bloque y yo lo cuento."
        } else {
            val mejor = if (s.mejorDia.isBlank()) ""
            else " Mejor día: ${s.mejorDia} (${UnaAdmision.textoMinutos(s.mejorMin)})."
            "Tu semana de estudio (últimos 7 días): " +
                "${UnaAdmision.textoMinutos(s.totalMin)} en total, meta " +
                "cumplida en ${s.diasCumplidos} de ${s.diasConEstudio} " +
                "día(s) que estudiaste." + mejor
        }
}
