package com.example.marionettassistant.domain.vida

import com.example.marionettassistant.domain.estudio.UnaAdmision

/**
 * M45-r18 — MODO SEGUNDO PLANO del estudio: mientras hay un bloque en
 * marcha, Marionett vive en la barra de notificaciones con el cronómetro
 * REAL (basado en el inicio del bloque, no en el proceso). Aquí solo el
 * texto, puro y testeable; el Android vive en service/EstudioSegundoPlano.
 */
object SegundoPlano {

    /** Canal propio, IMPORTANCE_LOW: presente pero silencioso. */
    const val CANAL_ID = "marionett_estudio_bg"

    /** Id de la notificación del bloque (el worker usa 1001; sin choque). */
    const val NOTIFICACION_ID = 1002

    /** Acción del botón «Terminar bloque» (la recibe el receiver). */
    const val ACCION_TERMINAR =
        "com.example.marionettassistant.SEGUNDO_PLANO_TERMINAR"

    /** Título de la notificación del bloque en marcha. */
    fun titulo(): String = "Marionett · bloque de estudio en marcha"

    /** Título de la notificación del descanso entre bloques. */
    fun tituloDescanso(): String = "Marionett · descanso (10 min)"

    /**
     * M45-r19 — qué bloque de la jornada va en marcha: con los minutos ya
     * anotados hoy se deduce honestamente (50 min por bloque cerrado).
     * 100 min anotados → va el 3.º; con la meta de 300, el 6.º es el último.
     */
    fun bloqueActual(minHoy: Int, bloquesDia: Int): Int =
        (minHoy / UnaAdmision.BLOQUE_MIN).coerceIn(0, bloquesDia - 1) + 1

    /** Línea de estado: bloque N, minutos, META del día y cuenta del examen. */
    fun texto(
        minTranscurridos: Int,
        minHoy: Int,
        minMeta: Int,
        diasRestantes: Int,
        bloquesDia: Int
    ): String {
        val estado = if (minHoy >= minMeta) "META CUMPLIDA (esto es extra)"
        else "faltan ${UnaAdmision.textoMinutos((minMeta - minHoy).coerceAtLeast(0))}"
        return "Llevas ${UnaAdmision.textoMinutos(minTranscurridos)} de este " +
            "bloque (bloque ${bloqueActual(minHoy, bloquesDia)} de $bloquesDia). " +
            "Meta del día: ${UnaAdmision.textoMinutos(minHoy)} de " +
            "${UnaAdmision.textoMinutos(minMeta)} — $estado. " +
            "Examen en $diasRestantes día(s)."
    }

    /** La notificación del DESCANSO tras cerrar un bloque (r19). */
    fun textoDescanso(): String =
        "Descanso de ${UnaAdmision.DESCANSO_MIN} min: levántate, estira, SIN " +
            "celular — el cerebro consolida en el descanso. Al volver, " +
            "«empecé a estudiar» arranca el bloque siguiente."

    /** Confirmación al cerrar el bloque (desde la notificación o el chat). */
    fun textoCierre(minAnotados: Int, minHoy: Int, minMeta: Int, racha: Int): String {
        val falta = (minMeta - minHoy).coerceAtLeast(0)
        val estado = if (falta > 0) "faltan ${UnaAdmision.textoMinutos(falta)}"
        else "META DEL DÍA CUMPLIDA"
        return "Bloque cerrado: ${UnaAdmision.textoMinutos(minAnotados)}. " +
            "Hoy: ${UnaAdmision.textoMinutos(minHoy)} de " +
            "${UnaAdmision.textoMinutos(minMeta)} — $estado. Racha: $racha día(s)."
    }
}
