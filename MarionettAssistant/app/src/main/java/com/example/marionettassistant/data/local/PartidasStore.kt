package com.example.marionettassistant.data.local

import android.content.Context
import android.util.Log
import com.example.marionettassistant.domain.juegos.Partida
import org.json.JSONArray
import org.json.JSONObject

/**
 * M8.4 — Persistencia del diario de partidas (patrón DiarioStore).
 * Solo guarda: el puro (duración, frases, semana) vive en DiarioPartidas.
 */
object PartidasStore {

    private const val TAG = "PartidasStore"
    private const val PREFS = "partidas_casa"
    private const val CLAVE = "lista"
    private const val MAX = 40

    private fun prefs(context: Context) =
        context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun agregar(context: Context, p: Partida) {
        try {
            val bruto = prefs(context).getString(CLAVE, "[]") ?: "[]"
            val arr = JSONArray(bruto)
            arr.put(
                JSONObject()
                    .put("paquete", p.paquete)
                    .put("nombre", p.nombre)
                    .put("inicio", p.inicio)
                    .put("fin", p.fin)
                    .put("suavidad", p.suavidad)
            )
            while (arr.length() > MAX) arr.remove(arr.length() - 1)
            prefs(context).edit().putString(CLAVE, arr.toString()).apply()
        } catch (t: Throwable) {
            Log.w(TAG, "No pude guardar la partida: ${t.message}")
        }
    }

    /** Las últimas N, de más antigua a más reciente. */
    fun ultimas(context: Context, limite: Int = 5): List<Partida> {
        val out = mutableListOf<Partida>()
        try {
            val bruto = prefs(context).getString(CLAVE, "[]") ?: "[]"
            val arr = JSONArray(bruto)
            val desde = maxOf(0, arr.length() - limite)
            for (i in desde until arr.length()) {
                val o = arr.getJSONObject(i)
                out += Partida(
                    o.optString("paquete", ""),
                    o.optString("nombre", ""),
                    o.optLong("inicio", 0L),
                    o.optLong("fin", 0L),
                    o.optString("suavidad", "")
                )
            }
        } catch (t: Throwable) {
            Log.w(TAG, "Diario ilegible: ${t.message}")
        }
        return out
    }
}
