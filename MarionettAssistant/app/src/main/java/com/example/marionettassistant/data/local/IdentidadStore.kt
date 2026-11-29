package com.example.marionettassistant.data.local

import android.content.Context
import android.util.Log
import com.example.marionettassistant.domain.habilidades.DiarioDeIdentidad
import com.example.marionettassistant.domain.habilidades.IdentidadEntrada
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate

/**
 * M4 — DIARIO DE IDENTIDAD persistido: solo hechos REALES (los escribe
 * quien mide: drills completados, misiones del gimnasio, habilidades
 * creadas). Anti-fabulación: sin hecho medido, la puerta no abre.
 */
object IdentidadStore {

    private const val TAG = "IdentidadStore"
    private const val PREFS = "identidad_prefs"
    private const val CLAVE = "entradas"

    private fun prefs(context: Context) =
        context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    private fun hoy(): String = LocalDate.now().toString()

    fun entradas(context: Context): List<IdentidadEntrada> {
        val bruto = prefs(context).getString(CLAVE, null) ?: return emptyList()
        return try {
            val arr = JSONArray(bruto)
            (0 until arr.length()).mapNotNull { i ->
                val o = arr.getJSONObject(i)
                IdentidadEntrada(o.getString("fecha"), o.getString("tipo"), o.getString("texto"))
            }
        } catch (t: Throwable) {
            Log.w(TAG, "Diario ilegible: ${t.message}")
            emptyList()
        }
    }

    /** @returns true si el hecho era real y quedó escrito. */
    fun registrar(context: Context, tipo: String, texto: String): Boolean {
        val entrada = DiarioDeIdentidad.nueva(hoy(), tipo, texto) ?: return false
        return try {
            val lista = entradas(context)
            val arr = JSONArray()
            (lista + entrada).takeLast(200).forEach { e ->
                arr.put(
                    JSONObject()
                        .put("fecha", e.fecha)
                        .put("tipo", e.tipo)
                        .put("texto", e.texto)
                )
            }
            prefs(context).edit().putString(CLAVE, arr.toString()).apply()
            Log.i(TAG, "Diario: ${entrada.tipo} → ${entrada.texto}")
            true
        } catch (t: Throwable) {
            Log.w(TAG, "No pude escribir en el diario: ${t.message}")
            false
        }
    }

    fun resumen(context: Context, xpTotal: Int, verificado: Boolean): String =
        DiarioDeIdentidad.resumen(entradas(context), xpTotal, verificado, hoy())
}
