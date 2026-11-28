package com.example.marionettassistant.domain.vida

import com.example.marionettassistant.domain.agent.AgentSelfState

/**
 * A16 — El latido compartido: el ChatViewModel «late» al comienzo del
 * turno (estado real + manos + hora) y los constructores de prompt
 * (Groq online, Gemma offline) leen el MISMO bloque. La transición se
 * entrega UNA sola vez (se consume) para que no la repita cada turno.
 */
object VidaActual {

    @Volatile private var previa: AgentSelfState? = null
    @Volatile private var bloque: String = ""
    @Volatile private var transicionPendiente: String? = null

    fun latir(estado: AgentSelfState, manosDespiertas: Boolean?, hora: Int) {
        bloque = Vitalidad.bloque(estado, manosDespiertas, hora)
        Vitalidad.transicion(previa, estado)?.let { transicionPendiente = it }
        previa = estado
    }

    /** Bloque del turno + transición (si la hay, una sola vez). */
    fun bloqueParaPrompt(): String {
        val b = bloque
        if (b.isEmpty()) return ""
        val t = transicionPendiente
        transicionPendiente = null
        return if (t != null) "$b\n$t" else b
    }

    /** Solo para pruebas: volver al estado de fábrica. */
    fun reiniciar() {
        previa = null; bloque = ""; transicionPendiente = null
    }
}
