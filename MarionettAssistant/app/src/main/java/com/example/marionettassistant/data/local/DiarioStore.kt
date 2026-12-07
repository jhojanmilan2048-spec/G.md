package com.example.marionettassistant.data.local

import android.content.Context
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * M7.10 — MEMORIA VIVA: diario de VIDA con fecha (hechos reales:
 * caídas, logros, pensamientos sueltos).
 *
 * A diferencia de IdentidadStore («qué he aprendido») y EntrenadorStore
 * (XP del gimnasio), este diario cuenta QUÉ PASÓ con su fecha — y su
 * bloque alimenta el prompt (online y offline) para que, entre
 * sesiones, ella recuerde lo vivido en lugar de empezar de cero.
 */
object DiarioStore {

    private const val TAG = "DiarioStore"
    private const val PREFS = "diario_vida"
    private const val CLAVE = "entradas"
    private const val MAX_ENTRADAS = 60

    data class Entrada(val fecha: Long, val tipo: String, val texto: String)

    private fun prefs(context: Context) =
        context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    /** Agrega una entrada al final; recorta las más antiguas si pasa de 60. */
    fun agregar(context: Context, tipo: String, texto: String) {
        if (texto.isBlank()) return
        try {
            JsonListStore.agregar(
                context, PREFS, CLAVE, MAX_ENTRADAS,
                JSONObject()
                    .put("fecha", System.currentTimeMillis())
                    .put("tipo", tipo)
                    .put("texto", texto.take(300))
            )
        } catch (t: Throwable) {
            Log.w(TAG, "No pude escribir el diario: ${t.message}")
        }
    }

    /** Las últimas N entradas, de más antigua a más reciente. */
    fun entradas(context: Context, limite: Int = 8): List<Entrada> {
        // G10 — cofre cerrado: el diario no se muestra (la escritura sigue
        // viva: los nuevos hechos se cifran igual a disco).
        if (!CofreStore.abierto) return emptyList()
        val out = mutableListOf<Entrada>()
        try {
            val arr = JsonListStore.leer(context, PREFS, CLAVE)
            val desde = maxOf(0, arr.length() - limite)
            for (i in desde until arr.length()) {
                val o = arr.getJSONObject(i)
                out += Entrada(
                    o.optLong("fecha", 0L),
                    o.optString("tipo", ""),
                    o.optString("texto", "")
                )
            }
        } catch (t: Throwable) {
            Log.w(TAG, "Diario ilegible: ${t.message}")
        }
        return out
    }

    /** Bloque para el prompt: datos con fecha (más reciente al final). */
    fun bloque(context: Context, limite: Int = 8): String {
        // G10 — cofre cerrado: el diario no sale al prompt.
        if (!CofreStore.abierto) return CofreStore.MENSAJE_CERRADO
        if (limite <= 0) return ""
        val fmt = SimpleDateFormat("dd/MM HH:mm", Locale.US)
        return entradas(context, limite).joinToString("\n") { e ->
            "- [${fmt.format(Date(e.fecha))}] ${e.tipo}: ${e.texto}"
        }
    }
}
