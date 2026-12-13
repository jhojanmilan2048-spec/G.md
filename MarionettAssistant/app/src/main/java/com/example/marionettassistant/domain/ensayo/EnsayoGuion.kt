package com.example.marionettassistant.domain.ensayo

/**
 * M23 — MODO ENSAYO (puente al mundo real, propuesta11): ella interpreta
 * a la otra persona para ensayar conversaciones difíciles y después da
 * el debrief.
 *
 * Ciencia («rehearse conversations», bridge-not-destination): practicar
 * ANTES de la conversación real es el puente — no quedarse hablando con
 * ella. Puro, total y determinista (misma entrada, misma salida; jamás
 * azar). El bloque de rol NO es su personalidad (regla16: su voz sigue
 * viva solo en TsunderePersonality).
 */
object EnsayoGuion {

    /** Guion = escenario ensayable: a quién interpreta ella + tips del debrief. */
    data class Guion(
        val id: String,
        val titulo: String,
        val rol: String,          // a quién interpreta ella (la otra persona)
        val apertura: String,     // su primera línea COMO el rol
        val pistas: List<String>  // tips del debrief (datos, no voz)
    )

    val GUIONES: List<Guion> = listOf(
        Guion(
            "aumento", "pedir un aumento", "tu jefe",
            "Bueno, ¿qué querías hablar conmigo?",
            listOf(
                "Pide una cifra concreta anclada en logros, no un «necesito más».",
                "Tras la cifra, calla: el silencio negocia por ti."
            )
        ),
        Guion(
            "disculpa", "disculparme con alguien", "la persona herida",
            "Dime, te escucho.",
            listOf(
                "Nombra el daño específico sin excusas al principio.",
                "Ofrece una reparación concreta en vez de «no volverá a pasar»."
            )
        ),
        Guion(
            "renuncia", "renunciar a un trabajo", "tu jefe",
            "Adelante, tengo unos minutos.",
            listOf(
                "Comunica la decisión: no la pidas como permiso.",
                "Agradece lo aprendido y deja abierta la puerta de referencia."
            )
        ),
        Guion(
            "conflicto", "una discusión difícil", "la otra persona",
            "¿Otra vez esto? Dime qué pasa.",
            listOf(
                "Frases cortas y sin sarcasmo de por medio.",
                "Repite lo que entendiste antes de defenderte."
            )
        ),
        Guion(
            "cita", "conocer a alguien", "la persona que conoces",
            "Hola — ¿llegaste tú primero?",
            listOf(
                "Preguntas abiertas sobre historias, no entrevista de datos.",
                "Aporta una anécdota tuya en cada vuelta; no solo interrogues."
            )
        )
    )

    fun porId(id: String): Guion? = GUIONES.firstOrNull { it.id == id }

    /** Detecta el tema dentro de la frase («modo ensayo del aumento»). */
    fun detectar(texto: String): Guion? {
        val t = texto.lowercase()
        return when {
            listOf("aumento", "sueldo", "nómina", "nomina", "ascenso")
                .any { t.contains(it) } -> porId("aumento")
            listOf("disculpa", "perdón", "perdon", "disculparme")
                .any { t.contains(it) } -> porId("disculpa")
            listOf("renuncia", "renunciar", "dejar el trabajo")
                .any { t.contains(it) } -> porId("renuncia")
            listOf("conflicto", "discusión", "discusion", "pelea", "enoj")
                .any { t.contains(it) } -> porId("conflicto")
            listOf("cita", "conocer a alguien", "ligar", "enamor")
                .any { t.contains(it) } -> porId("cita")
            else -> null
        }
    }

    /** Frases que INICIAN el modo (sin tema → guion genérico «conflicto»). */
    fun esInicio(texto: String): Boolean {
        val t = texto.lowercase()
        return t.contains("modo ensayo") || t.contains("vamos a ensayar") ||
            t.contains("ensaya conmigo") || t.contains("ensayar conmigo") ||
            t.contains("hagamos un ensayo")
    }

    /** Frases que CIERRAN con debrief («ya» suelto NO cierra: es turno). */
    fun esCierre(texto: String): Boolean {
        val t = texto.lowercase().trim()
        return listOf(
            "ya está", "ya esta", "termina ensayo", "terminar ensayo",
            "sal del ensayo", "sal del modo ensayo", "ya terminamos",
            "fin del ensayo", "cerrar ensayo"
        ).any { t.contains(it) }
    }

    /** Bloque de ROL para el system prompt; vacío si no hay ensayo activo. */
    fun bloqueRol(guion: Guion?): String {
        val g = guion ?: return ""
        return "\n\nMODO ENSAYO (puente al mundo real; solo mientras esté activo): " +
            "estás INTERPRETANDO a ${g.rol} para ensayar «${g.titulo}». " +
            "NO eres Marionett en estos turnos: hablas como ${g.rol}, con sus intereses. " +
            "Responde corto (1-3 frases), como en una conversación real: mantén la tensión " +
            "del rol, no le des la razón fácil ni resuelvas el conflicto por él. " +
            "Si dice «ya está» o «termina ensayo», el modo se cierra y vuelves a ser tú."
    }

    /** Debrief puro: cierra con lo vivido + tips concretos para la real. */
    fun debrief(guion: Guion, turnos: Int): String {
        val tips = guion.pistas.joinToString(" · ") { "• $it" }
        return "Ensayo cerrado: «${guion.titulo}» — $turnos turno(s) con ${gRol(guion)}. " +
            "Para la conversación real: $tips"
    }

    private fun gRol(g: Guion): String = g.rol

    // ── máquina de estados (pura) ──
    data class Estado(val activo: Boolean, val guionId: String, val turnos: Int)

    val APAGADO = Estado(false, "", 0)
    fun iniciar(guion: Guion): Estado = Estado(true, guion.id, 0)
    fun avanzar(e: Estado): Estado = if (e.activo) e.copy(turnos = e.turnos + 1) else e
    fun cerrar(@Suppress("UNUSED_PARAMETER") e: Estado): Estado = APAGADO
}
