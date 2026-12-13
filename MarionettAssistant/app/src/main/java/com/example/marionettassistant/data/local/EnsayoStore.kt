package com.example.marionettassistant.data.local

import android.content.Context

/**
 * M23 — estado del MODO ENSAYO (prefs): activo + guion + turnos.
 *
 * Vive en prefs para que AMBAS rutas de prompt (online Groq y local
 * Gemma) lo lean a través de `ContextoPrompt.bloqueEnsayo` sin hilvanar
 * parámetros. El cierre es explícito («ya está») — nada lo cierra solo.
 */
object EnsayoStore {
    private const val PREFS = "ensayo_prefs"
    private const val K_ACTIVO = "activo"
    private const val K_GUION = "guion"
    private const val K_TURNOS = "turnos"

    private fun prefs(context: Context) =
        context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun iniciar(context: Context, guionId: String) {
        prefs(context).edit()
            .putBoolean(K_ACTIVO, true)
            .putString(K_GUION, guionId)
            .putInt(K_TURNOS, 0)
            .apply()
    }

    fun avanzarTurno(context: Context) {
        val p = prefs(context)
        if (!p.getBoolean(K_ACTIVO, false)) return
        p.edit().putInt(K_TURNOS, p.getInt(K_TURNOS, 0) + 1).apply()
    }

    fun cerrar(context: Context) {
        prefs(context).edit()
            .putBoolean(K_ACTIVO, false)
            .putString(K_GUION, "")
            .putInt(K_TURNOS, 0)
            .apply()
    }

    /** Guion activo o null si el modo está apagado. */
    fun guionIdActivo(context: Context): String? {
        val p = prefs(context)
        if (!p.getBoolean(K_ACTIVO, false)) return null
        return p.getString(K_GUION, null)?.takeIf { it.isNotEmpty() }
    }

    fun turnosDe(context: Context): Int =
        prefs(context).getInt(K_TURNOS, 0)
}
