package com.example.marionettassistant.data.local

import android.content.Context

/**
 * M45-r13 — almacenamiento del MODO ESTUDIO UNA 2027: dominio por tema
 * (0–100) y totales de práctica. Prefs `estudio_una_prefs` — quedan
 * privadas por la exclusión por dominio de M45-r9 (backup_rules.xml).
 * Determinista: nada de azar; la sesión del quiz vive en el ViewModel.
 */
class EstudioUnaStore(context: Context) {

    private val prefs = context.applicationContext.getSharedPreferences(
        PREFS_NAME, Context.MODE_PRIVATE
    )

    /** Dominio de un tema (0–100). 0 = nunca practicado. */
    fun dominioDe(temaId: String): Int = prefs.getInt("dominio_$temaId", 0)

    /** Dominio de TODOS los temas (para el plan). */
    fun dominio(): Map<String, Int> =
        com.example.marionettassistant.domain.estudio.UnaAdmision.TEMAS
            .associate { it.id to dominioDe(it.id) }

    /** Anota una respuesta y devuelve el dominio nuevo del tema. */
    fun anotarRespuesta(temaId: String, acierto: Boolean): Int {
        val nuevo = com.example.marionettassistant.domain.estudio.UnaAdmision
            .nuevoDominio(dominioDe(temaId), acierto)
        prefs.edit()
            .putInt("dominio_$temaId", nuevo)
            .putInt(KEY_RESPONDIDAS, prefs.getInt(KEY_RESPONDIDAS, 0) + 1)
            .putInt(KEY_ACIERTOS, prefs.getInt(KEY_ACIERTOS, 0) + if (acierto) 1 else 0)
            .apply()
        return nuevo
    }

    /** (respondidas, aciertos) totales desde la primera práctica. */
    fun totales(): Pair<Int, Int> =
        prefs.getInt(KEY_RESPONDIDAS, 0) to prefs.getInt(KEY_ACIERTOS, 0)

    /** Promedio de dominio de una asignatura (0–100) para «¿cómo voy?». */
    fun dominioAsignatura(asignaturaId: String): Int {
        val temas = com.example.marionettassistant.domain.estudio.UnaAdmision.TEMAS
            .filter { it.asignatura == asignaturaId }
        if (temas.isEmpty()) return 0
        val suma = temas.sumOf { dominioDe(it.id) }
        return suma / temas.size
    }

    companion object {
        const val PREFS_NAME = "estudio_una_prefs"
        private const val KEY_RESPONDIDAS = "respuestas_totales"
        private const val KEY_ACIERTOS = "aciertos_totales"
    }
}
