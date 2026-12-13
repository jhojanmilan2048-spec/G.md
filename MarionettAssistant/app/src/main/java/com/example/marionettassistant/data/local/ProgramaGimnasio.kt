package com.example.marionettassistant.data.local

import android.content.Context
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject

/**
 * G8 — GIMNASIO CON PROGRAMA (M15): plan semanal con metas.
 * «gimnasio lunes: sentadillas3 por10» → queda guardado y
 * «¿qué toca hoy?» lo dice en determinista. Todo local.
 */
object ProgramaGimnasio {

    private const val TAG = "ProgramaGimnasio"
    private const val PREFS = "programa_gimnasio"
    private const val CLAVE = "metas"
    private const val MAX_METAS = 80

    val DIAS = listOf(
        "lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo"
    )

    data class Meta(
        val dia: String,
        val ejercicio: String,
        val series: Int,
        val reps: Int
    )

    private fun prefs(context: Context) =
        context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun diaDeHoy(): String {
        val cal = java.util.Calendar.getInstance()
        return when (cal.get(java.util.Calendar.DAY_OF_WEEK)) {
            java.util.Calendar.MONDAY -> "lunes"
            java.util.Calendar.TUESDAY -> "martes"
            java.util.Calendar.WEDNESDAY -> "miercoles"
            java.util.Calendar.THURSDAY -> "jueves"
            java.util.Calendar.FRIDAY -> "viernes"
            java.util.Calendar.SATURDAY -> "sabado"
            else -> "domingo"
        }
    }

    /** Alta con dedup (día + ejercicio normalizado). */
    fun agregar(context: Context, dia: String, ejercicio: String, series: Int, reps: Int): Boolean {
        val ej = ejercicio.trim().lowercase().take(40)
        if (ej.isEmpty() || series !in 1..50 || reps !in 1..500) return false
        return try {
            val arr = JsonListStore.leer(context, PREFS, CLAVE)
            for (i in 0 until arr.length()) {
                val o = arr.getJSONObject(i)
                if (o.optString("dia") == dia && o.optString("ejercicio") == ej) {
                    o.put("series", series)
                    o.put("reps", reps)
                    arr.put(i, o)
                    prefs(context).edit().putString(CLAVE, arr.toString()).apply()
                    return true
                }
            }
            arr.put(
                JSONObject()
                    .put("dia", dia)
                    .put("ejercicio", ej)
                    .put("series", series)
                    .put("reps", reps)
            )
            while (arr.length() > MAX_METAS) arr.remove(0)
            prefs(context).edit().putString(CLAVE, arr.toString()).apply()
            true
        } catch (t: Throwable) {
            Log.w(TAG, "No pude guardar la meta: ${t.message}")
            false
        }
    }

    fun metasDe(context: Context, dia: String): List<Meta> {
        val out = mutableListOf<Meta>()
        try {
            val arr = JsonListStore.leer(context, PREFS, CLAVE)
            for (i in 0 until arr.length()) {
                val o = arr.getJSONObject(i)
                if (o.optString("dia") == dia) {
                    out += Meta(
                        dia,
                        o.optString("ejercicio"),
                        o.optInt("series", 1),
                        o.optInt("reps", 1)
                    )
                }
            }
        } catch (t: Throwable) {
            Log.w(TAG, "Programa ilegible: ${t.message}")
        }
        return out
    }

    fun semana(context: Context): List<Meta> {
        val out = mutableListOf<Meta>()
        try {
            val arr = JsonListStore.leer(context, PREFS, CLAVE)
            for (i in 0 until arr.length()) {
                val o = arr.getJSONObject(i)
                out += Meta(
                    o.optString("dia"),
                    o.optString("ejercicio"),
                    o.optInt("series", 1),
                    o.optInt("reps", 1)
                )
            }
        } catch (t: Throwable) {
            Log.w(TAG, "Programa ilegible: ${t.message}")
        }
        return out
    }

    /** ¿La meta de hoy ya se registró hoy? (cruce honesto con EntrenadorStore). */
    fun metaHechaHoy(context: Context, meta: Meta): Boolean {
        val hoy = java.time.LocalDate.now().toString()
        val registro = EntrenadorStore.cargar(context).entradasDe(hoy)
            .any { it.tipo.equals(meta.ejercicio, ignoreCase = true) }
        return registro
    }

    /** Resumen hablado del programa + estado de hoy. */
    fun resumen(context: Context): String {
        val todas = semana(context)
        if (todas.isEmpty()) {
            return "No tengo programa todavía. Dime algo como «gimnasio lunes: sentadillas3 por10»."
        }
        val racha = EntrenadorStore.racha(context)
        val hoy = diaDeHoy()
        return buildString {
            append("Programa semanal")
            if (racha > 0) append(" — racha de $racha día(s)")
            append(":")
            DIAS.filter { d -> todas.any { it.dia == d } }.forEach { d ->
                append("\n- $d: ")
                append(todas.filter { it.dia == d }
                    .joinToString(", ") { "${it.ejercicio} ${it.series}×${it.reps}" })
            }
            val deHoy = metasDe(context, hoy)
            if (deHoy.isEmpty()) {
                append("\nHoy ($hoy): libre. Entrena lo que quieras.")
            } else {
                append("\nHoy ($hoy):")
                deHoy.forEach { m ->
                    val estado = if (metaHechaHoy(context, m)) "listo" else "pendiente"
                    append(" $estado ${m.ejercicio} ${m.series}×${m.reps}")
                }
            }
        }
    }
}
