package com.example.marionettassistant.data.local

import android.content.Context
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject

/**
 * G4 — ENTRENAMIENTO EN VIVO (M14): «cuando te diga X, haz Y»,
 * «nunca hagas Z», «siempre haz W» y «olvida la regla…».
 *
 * Reglas LOCALES con prioridad máxima en los prompts (por encima de sus
 * programas; solo la seguridad está por encima). Todo en SharedPreferences
 * — nada sale del teléfono. El alta/baja es determinista (sin modelo):
 * el parseo vive en `AgentIntentPolicy.parsearRegla`.
 */
object ReglasStore {

    private const val TAG = "ReglasStore"
    private const val PREFS = "reglas_entrenamiento"
    private const val CLAVE = "reglas"
    private const val MAX_REGLAS = 40

    data class Regla(
        val fecha: Long,
        val tipo: String,       // "cuando" | "nunca" | "siempre"
        val contenido: String,
        val confianza: Int      //100 al alta; las repeticiones la sostienen
    )

    private fun prefs(context: Context) =
        context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    private fun normalizar(s: String): String =
        s.lowercase()
            .replace(Regex("[áàä]"), "a")
            .replace(Regex("[éèë]"), "e")
            .replace(Regex("[íìï]"), "i")
            .replace(Regex("[óòö]"), "o")
            .replace(Regex("[úùü]"), "u")
            .replace(Regex("[^a-z0-9ñ ]"), " ")
            .replace(Regex("\\s+"), " ")
            .trim()

    /** Alta de regla; false si ya existía (mismo tipo + contenido normalizado). */
    fun agregar(context: Context, tipo: String, contenido: String): Boolean {
        val limpio = contenido.trim().take(180)
        if (limpio.length < 4) return false
        return try {
            val arr = JsonListStore.leer(context, PREFS, CLAVE)
            val norm = normalizar(limpio)
            for (i in 0 until arr.length()) {
                val o = arr.getJSONObject(i)
                if (o.optString("tipo") == tipo &&
                    normalizar(o.optString("contenido")) == norm
                ) {
                    // Ya existía: se sostiene (confianza intacta), no se duplica.
                    o.put("fecha", System.currentTimeMillis())
                    arr.put(i, o)
                    prefs(context).edit().putString(CLAVE, arr.toString()).apply()
                    return false
                }
            }
            arr.put(
                JSONObject()
                    .put("fecha", System.currentTimeMillis())
                    .put("tipo", tipo)
                    .put("contenido", limpio)
                    .put("confianza", 100)
            )
            while (arr.length() > MAX_REGLAS) arr.remove(0)
            prefs(context).edit().putString(CLAVE, arr.toString()).apply()
            true
        } catch (t: Throwable) {
            Log.w(TAG, "No pude guardar la regla: ${t.message}")
            false
        }
    }

    /**
     * Baja: el fragmento debe casar con el contenido (normalizado, como
     * subcadena en cualquier dirección) — conservador a propósito.
     */
    fun quitar(context: Context, fragmento: String): Boolean {
        val frag = normalizar(fragmento)
        if (frag.length < 4) return false
        return try {
            val arr = JsonListStore.leer(context, PREFS, CLAVE)
            var indice = -1
            for (i in 0 until arr.length()) {
                val c = normalizar(arr.getJSONObject(i).optString("contenido"))
                if (c.contains(frag) || frag.contains(c)) {
                    indice = i
                    break
                }
            }
            if (indice < 0) return false
            arr.remove(indice)
            prefs(context).edit().putString(CLAVE, arr.toString()).apply()
            true
        } catch (t: Throwable) {
            Log.w(TAG, "No pude quitar la regla: ${t.message}")
            false
        }
    }

    fun reglas(context: Context): List<Regla> {
        val out = mutableListOf<Regla>()
        try {
            val arr = JsonListStore.leer(context, PREFS, CLAVE)
            for (i in 0 until arr.length()) {
                val o = arr.getJSONObject(i)
                out += Regla(
                    o.optLong("fecha", 0L),
                    o.optString("tipo", ""),
                    o.optString("contenido", ""),
                    o.optInt("confianza", 100)
                )
            }
        } catch (t: Throwable) {
            Log.w(TAG, "Reglas ilegibles: ${t.message}")
        }
        return out
    }

    /** Bloque para el prompt ("" si no hay reglas). Prioridad máxima. */
    fun bloque(context: Context): String {
        val rs = reglas(context)
        if (rs.isEmpty()) return ""
        return rs.joinToString("") { r ->
            "\n- [${r.tipo}] ${r.contenido} (confianza ${r.confianza})"
        }
    }

    /** Listado hablado para la consulta «¿qué reglas tengo?». */
    fun paraHablar(context: Context): String {
        val rs = reglas(context)
        if (rs.isEmpty()) return "Todavía no me has enseñado nada."
        return buildString {
            append("Tengo ${rs.size} regla(s) de ti:")
            rs.forEach { append("\n- [${it.tipo}] ${it.contenido}") }
        }
    }
}
