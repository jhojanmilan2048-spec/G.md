package com.example.marionettassistant.domain.estudio

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.temporal.ChronoUnit

/**
 * M45-r13 — MODO ESTUDIO UNA 2027: plan de admisión real para el examen
 * de la UNA Puno (el usuario postula a MEDICINA HUMANA, examen el
 * 16 de enero de 2027, 1.ª etapa; 2.ª etapa 17/01 solo clasificados).
 *
 * DATOS OFICIALES (Dirección de Admisión UNA Puno, consultados 31/12/2026):
 *  - 60 preguntas de 5 alternativas, 120 minutos, máximo 3000 puntos
 *    ponderados (Anexo 03 según área). Correcta 10 pts, EN BLANCO 2,
 *    incorrecta 0 → no se adivina al azar.
 *  - Área C Biomédicas, matriz de referencia 2026: Biología y Anatomía 6,
 *    Química 5, Razonamiento Matemático 6, Razonamiento Verbal 6; pesan
 *    más Biología, Química y Física. 48 de conocimientos + 12 aptitudinales.
 *  - Cronograma: preinscripción 28/12–12/01; INSCRIPCIÓN PRESENCIAL
 *    4–12/01 (Medicina exige además servicio médico); examen 16–17/01.
 *  - El día del examen NO entra calculadora ni celular; lápiz 2B.
 *
 * Todo el cálculo es PURO (JVM testeable) y determinista: mismo día y
 * mismo dominio → mismo plan. El dominio por tema vive en
 * EstudioUnaStore (prefs `estudio_una_prefs`, privadas por el dominio
 * completo de backup de M45-r9).
 */
object UnaAdmision {

    /** 1.ª etapa del examen en Puno (UTC-5). Desde aquí se cuenta todo. */
    val FECHA_EXAMEN: LocalDate = LocalDate.of(2027, 1, 16)

    const val PREGUNTAS_TOTALES = 60
    const val MINUTOS_EXAMEN = 120
    const val PTS_CORRECTA = 10
    const val PTS_BLANCO = 2
    const val PTS_INCORRECTA = 0

    /** Estrategia honesta: si no hay idea, NO se marca (blanco 2 > error 0). */
    const val REGLA_BLANCOS =
        "En el examen: correcta 10, en BLANCO 2, incorrecta 0 — si no hay " +
            "idea, no se marca. Sin calculadora: practica a mano."

    /** Todo lo que el usuario debe hacer FUERA del estudio (urgente). */
    const val CHECKLIST_INSCRIPCION =
        "FUERA DEL ESTUDIO, YA: preinscripción virtual (28/12–12/01 en " +
            "admision.unap.edu.pe) e INSCRIPCIÓN PRESENCIAL del 4 al 12 de " +
            "enero en el campus — Medicina Humana exige además el pago del " +
            "servicio médico (S/80) y la constancia. Sin eso no se rinde."

    /** El día del examen, del reglamento oficial. */
    const val CHECKLIST_EXAMEN =
        "El 16: DNI original + constancia de inscripción, lápiz 2B, " +
            "borrador y tajador; buzo sin capucha; SIN celular, reloj ni " +
            "calculadora. Llega con tiempo."

    /** Una asignatura del examen con su peso real (referencia Biomédicas 2026). */
    data class Asignatura(
        val id: String,
        val nombre: String,
        val preguntas: Int,
        /** Qué pesa: Biología/Química/Física manda en Biomédicas. */
        val nota: String
    )

    val ASIGNATURAS = listOf(
        Asignatura("bio", "Biología y Anatomía", 6, "El más pesado en Biomédicas"),
        Asignatura("qui", "Química", 5, "Segundo en peso"),
        Asignatura("rm", "Razonamiento Matemático", 6, "En todas las áreas"),
        Asignatura("rv", "Razonamiento Verbal", 6, "En todas las áreas"),
        Asignatura("fis", "Física", 5, "Pesa en Biomédicas"),
        Asignatura("mat", "Matemáticas (Arit/Álg/Geo/Trig)", 10, "4 cursos juntos"),
        Asignatura("his", "Historia", 4, "Universal y del Perú"),
        Asignatura("geo", "Geografía", 3, "Con énfasis en Puno"),
        Asignatura("civ", "Educación Cívica", 3, "Corto y rentable")
    )

    private fun asignatura(id: String): Asignatura =
        ASIGNATURAS.first { it.id == id }

    /** Un tema concreto a estudiar: la unidad mínima del plan y del quiz. */
    data class Tema(val id: String, val asignatura: String, val nombre: String)

    val TEMAS: List<Tema> = listOf(
        // Biología y Anatomía (el más pesado)
        Tema("bio-celula", "bio", "Célula: membrana y organelos"),
        Tema("bio-transporte", "bio", "Transporte celular: osmosis y difusión"),
        Tema("bio-mitosis", "bio", "Mitosis y meiosis"),
        Tema("bio-genetica", "bio", "Genética mendeliana"),
        Tema("bio-foto", "bio", "Fotosíntesis y respiración celular"),
        Tema("bio-cuerpo", "bio", "Cuerpo humano: corazón, sangre y nervios"),
        // Química
        Tema("qui-atomo", "qui", "Átomo y tabla periódica"),
        Tema("qui-enlace", "qui", "Enlaces iónico y covalente"),
        Tema("qui-mol", "qui", "Mol y estequiometría básica"),
        Tema("qui-ph", "qui", "Ácidos, bases y pH"),
        Tema("qui-mezclas", "qui", "Mezclas, soluciones y estados"),
        // Razonamiento Matemático
        Tema("rm-proporcion", "rm", "Proporcionalidad y regla de tres"),
        Tema("rm-porcentaje", "rm", "Porcentajes"),
        Tema("rm-secuencias", "rm", "Secuencias y series"),
        Tema("rm-promedio", "rm", "Promedios"),
        Tema("rm-edades", "rm", "Problemas de edades"),
        // Razonamiento Verbal
        Tema("rv-idea", "rv", "Idea principal de un texto"),
        Tema("rv-sinonimo", "rv", "Sinónimos y antónimos contextuales"),
        Tema("rv-conector", "rv", "Conectores lógicos"),
        Tema("rv-coherencia", "rv", "Coherencia y orden de párrafos"),
        Tema("rv-analogia", "rv", "Analogías"),
        // Física
        Tema("fis-mru", "fis", "MRU y caída libre"),
        Tema("fis-newton", "fis", "Leyes de Newton"),
        Tema("fis-energia", "fis", "Trabajo, energía y potencia"),
        Tema("fis-presion", "fis", "Presión y fluidos"),
        // Matemáticas (Aritmética/Álgebra/Geometría/Trigonometría)
        Tema("mat-fracciones", "mat", "Fracciones y operaciones"),
        Tema("mat-mcd", "mat", "MCD y mcm"),
        Tema("mat-radicales", "mat", "Radicales"),
        Tema("mat-ecuacion", "mat", "Ecuaciones lineales"),
        Tema("mat-productos", "mat", "Productos notables y factorización"),
        Tema("mat-cuadratica", "mat", "Ecuación cuadrática"),
        Tema("mat-pitagoras", "mat", "Triángulos y Pitágoras"),
        Tema("mat-areas", "mat", "Áreas y perímetros"),
        Tema("mat-trig", "mat", "Razones trigonométricas"),
        // Historia
        Tema("his-conquista", "his", "Conquista del Perú"),
        Tema("his-independencia", "his", "Independencia del Perú"),
        Tema("his-republica", "his", "República y Guerra del Pacífico"),
        Tema("his-mundo", "his", "Historia universal: revoluciones y guerras"),
        // Geografía
        Tema("geo-relieve", "geo", "Relieve del Perú y regiones naturales"),
        Tema("geo-hidro", "geo", "Hidrografía: Titicaca y ríos"),
        Tema("geo-clima", "geo", "Clima del altiplano y recursos"),
        // Cívica
        Tema("civ-constitucion", "civ", "Constitución y derechos"),
        Tema("civ-estado", "civ", "Poderes del Estado y democracia")
    )

    private fun tema(id: String): Tema? = TEMAS.firstOrNull { it.id == id }

    // ── LÓGICA PURA ──────────────────────────────────────────────────────

    /** Días que faltan para el examen (0 si es hoy; negativo si pasó). */
    fun diasRestantes(hoyMillis: Long): Int = try {
        val hoy = Instant.ofEpochMilli(hoyMillis)
            .atZone(ZoneId.of("America/Lima")).toLocalDate()
        ChronoUnit.DAYS.between(hoy, FECHA_EXAMEN).toInt()
    } catch (_: Exception) {
        0
    }

    /** Dominio por tema: +20 si acierta (techo 100), −40 si falla (piso 0). */
    fun nuevoDominio(actual: Int, acierto: Boolean): Int =
        if (acierto) (actual + 20).coerceAtMost(100)
        else (actual - 40).coerceAtLeast(0)

    /** Prioridad de estudio: peso del examen × lo débil que está el tema. */
    fun prioridad(t: Tema, dominio: Int): Int =
        asignatura(t.asignatura).preguntas * (100 - dominio)

    /**
     * El plan de HOY: los temas más atrasados primero (peso × debilidad),
     * en bloques de [bloque] temas; determinista (empates por orden fijo
     * de la lista TEMAS). Cuando ya se recorrió todo, se repasa lo más
     * débil otra vez.
     */
    fun planDelDia(diasRestantes: Int, dominio: Map<String, Int>, bloque: Int = 5): List<Tema> {
        if (diasRestantes <= 0) return emptyList()
        val ordenados = TEMAS.sortedWith(
            compareByDescending<Tema> { prioridad(it, dominio[it.id] ?: 0) }
                .thenBy { TEMAS.indexOf(it) }
        )
        // 3 últimos días (incluida la víspera): repaso de lo más débil.
        val esRepaso = diasRestantes <= 3
        return if (esRepaso) {
            ordenados.take(bloque)
        } else {
            // Rotación: el día se saca del orden por el número de día.
            val diaN = (17 - diasRestantes).coerceAtLeast(1) // 16→1, 15→2…
            val inicio = ((diaN - 1) * bloque) % ordenados.size
            (0 until bloque).map { i -> ordenados[(inicio + i) % ordenados.size] }
        }
    }

    /**
     * Siguiente tema para practicar: del plan de hoy (el más débil primero);
     * si la sesión ya agotó el plan, el más débil del temario completo
     * sin repetir. Devuelve `null` si todo está evitado.
     */
    fun siguienteTema(
        diasRestantes: Int,
        dominio: Map<String, Int>,
        evitadas: Set<String>,
        bloque: Int = 5
    ): Tema? {
        val plan = planDelDia(diasRestantes, dominio, bloque)
        return plan.firstOrNull { it.id !in evitadas }
            ?: ordenDebil(dominio).firstOrNull { it.id !in evitadas }
    }

    /** Temas ordenados del más débil al más dominado (determinista). */
    fun ordenDebil(dominio: Map<String, Int>): List<Tema> =
        TEMAS.sortedWith(
            compareBy<Tema> { dominio[it.id] ?: 0 }
                .thenBy { TEMAS.indexOf(it) }
        )

    /**
     * Puntaje de un simulacro con la REGLA REAL del examen:
     * correcta 10, blanco 2, incorrecta 0 (respuestas "a".."e",
     * "" o null = blanco).
     */
    fun puntajeSimulacro(respuestas: List<String?>, claves: List<String>): Int {
        val n = minOf(respuestas.size, claves.size)
        var total = 0
        for (i in 0 until n) {
            val r = respuestas[i]?.trim()?.lowercase() ?: ""
            total += when {
                r.isEmpty() -> PTS_BLANCO
                r == claves[i].lowercase() -> PTS_CORRECTA
                else -> PTS_INCORRECTA
            }
        }
        return total
    }

    // ── M45-r15: JORNADA REAL (el usuario estudia mínimo 5–6 h al día) ──

    /** Duración de un bloque de estudio (50 min) y del descanso (10 min). */
    const val BLOQUE_MIN = 50
    const val DESCANSO_MIN = 10
    /** Bloques por día: 6 × 50 = 300 min efectivos (5 h) ≈ 6 h con descansos. */
    const val BLOQUES_DIA = 6
    const val META_MINUTOS = BLOQUES_DIA * BLOQUE_MIN

    /** Un bloque de la jornada (tema `null` = repaso libre del más débil). */
    data class Bloque(val numero: Int, val tema: Tema?, val minutos: Int, val descanso: Int)

    /**
     * La jornada de HOY en bloques cronometrados: [BLOQUES_DIA] bloques de
     * [BLOQUE_MIN] min con descansos de [DESCANSO_MIN] min entre ellos.
     * Los temas salen del plan del día; si el plan trae menos de los que
     * hacen falta, los bloques restantes van con el tema MÁS DÉBIL
     * (repaso activo). Determinista.
     */
    fun planDeHoras(diasRestantes: Int, dominio: Map<String, Int>): List<Bloque> {
        if (diasRestantes <= 0) return emptyList()
        val temas = planDelDia(diasRestantes, dominio, BLOQUES_DIA)
        val debil = ordenDebil(dominio).firstOrNull()
        return (0 until BLOQUES_DIA).map { i ->
            Bloque(
                i + 1,
                temas.getOrNull(i) ?: debil,
                BLOQUE_MIN,
                if (i == BLOQUES_DIA - 1) 0 else DESCANSO_MIN
            )
        }
    }

    /** «330» → «5 h 30 min»; «300» → «5 h»; «45» → «45 min». */
    fun textoMinutos(min: Int): String = when {
        min >= 60 && min % 60 == 0 -> "${min / 60} h"
        min >= 60 -> "${min / 60} h ${min % 60} min"
        else -> "$min min"
    }

    /** Fecha ISO (yyyy-MM-dd) de «ahora» en la zona del examen (Lima). */
    fun fechaHoyISO(millis: Long): String = try {
        Instant.ofEpochMilli(millis).atZone(ZoneId.of("America/Lima")).toLocalDate().toString()
    } catch (_: Exception) {
        ""
    }

    /** Día del año (1–366) en Lima: la llave determinista del simulacro. */
    fun diaDelAnio(millis: Long): Int = try {
        Instant.ofEpochMilli(millis).atZone(ZoneId.of("America/Lima")).toLocalDate().dayOfYear
    } catch (_: Exception) {
        1
    }

    /**
     * Racha de días con la meta cumplida. Si HOY aún no llega a la meta,
     * la racha cuenta desde AYER (el día sigue en curso, no se castiga).
     */
    fun racha(minutosPorDia: Map<String, Int>, hoy: LocalDate, meta: Int = META_MINUTOS): Int {
        var r = 0
        if ((minutosPorDia[hoy.toString()] ?: 0) >= meta) r++
        var d = hoy.minusDays(1)
        while ((minutosPorDia[d.toString()] ?: 0) >= meta) {
            r++
            d = d.minusDays(1)
        }
        return r
    }

    /** Racha hasta «ahora» (Lima) con la meta por defecto. */
    fun rachaHoy(minutosPorDia: Map<String, Int>, hoyMillis: Long): Int = try {
        racha(
            minutosPorDia,
            Instant.ofEpochMilli(hoyMillis).atZone(ZoneId.of("America/Lima")).toLocalDate()
        )
    } catch (_: Exception) {
        0
    }

    /** Mensaje de contexto para el panel/chat según los días que queden. */
    fun fraseCuenta(dias: Int, aciertos: Int, respondidas: Int): String = when {
        dias > 1 -> "Faltan $dias días para el examen (16 de enero). " +
            "Ya practicaste $respondidas pregunta(s) con $aciertos aciertos."
        dias == 1 -> "MAÑANA es el examen. Hoy: repaso ligero, documentos " +
            "listos y dormir temprano. Nada de temas nuevos."
        dias == 0 -> "HOY es el examen. DNI + constancia, lápiz 2B, sin " +
            "celular ni calculadora. Respira: el blanco vale 2, no marques al azar."
        else -> "El examen del 16 de enero ya pasó. Si es para otra " +
            "convocatoria, el plan se rehace cuando me digas la fecha."
    }
}
