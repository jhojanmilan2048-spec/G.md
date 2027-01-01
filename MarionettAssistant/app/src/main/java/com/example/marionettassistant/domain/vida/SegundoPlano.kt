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

    /** Línea de estado: minutos del bloque, meta del día y cuenta del examen. */
    fun texto(minTranscurridos: Int, minMeta: Int, diasRestantes: Int): String =
        "Llevas ${UnaAdmision.textoMinutos(minTranscurridos)} de este bloque. " +
            "Meta del día: ${UnaAdmision.textoMinutos(minMeta)}. " +
            "Examen en $diasRestantes día(s)."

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
