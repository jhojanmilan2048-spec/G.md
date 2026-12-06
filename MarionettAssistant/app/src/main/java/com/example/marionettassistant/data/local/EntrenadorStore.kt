package com.example.marionettassistant.data.local

import android.content.Context
import android.util.Log
import com.example.marionettassistant.domain.entrenamiento.Entrenador
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate

/**
 * M2/M3 — persistencia del diario del gimnasio (SharedPreferences).
 *
 * Al CARGAR se recalcula el XP con la fórmula (`Entrenador.registrar`):
 * nunca se confía en el número guardado, así que el total es honesto
 * aunque alguien toque el XML de preferencias.
 *
 * El único escritor del libro es el motor: `registrarDesdeMotor` recibe el
 * evento `onMisionCumplida` (misión COMPLETADA con su medida real) y de
 * ahí sale todo el XP del universo.
 */
object EntrenadorStore {

    private const val TAG = "EntrenadorStore"
    private const val PREFS = "entrenador_prefs"
    private const val CLAVE = "entradas"

    private fun prefs(context: Context) =
        context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    private fun hoy(): String = LocalDate.now().toString()

    fun cargar(context: Context): Entrenador {
        val e = Entrenador()
        val bruto = prefs(context).getString(CLAVE, null) ?: return e
        try {
            val arr = JSONArray(bruto)
            for (i in 0 until arr.length()) {
                val o = arr.getJSONObject(i)
                // Recalcula con la fórmula: si el guardado miente, se ignora.
                val ppu = if (o.has("ppu")) o.getInt("ppu") else null
                e.registrar(o.getString("fecha"), o.getString("tipo"), o.getInt("medida"), ppu)
            }
        } catch (t: Throwable) {
            Log.w(TAG, "Diario ilegible, empiezo vacío: ${t.message}")
        }
        return e
    }

    private fun guardar(context: Context, e: Entrenador) {
        val arr = JSONArray()
        e.entradas().forEach { r ->
            arr.put(
                JSONObject()
                    .put("fecha", r.fecha)
                    .put("tipo", r.tipo)
                    .put("medida", r.medida)
                    .put("xp", r.xp)
                    .put("ppu", r.ppu)
            )
        }
        prefs(context).edit().putString(CLAVE, arr.toString()).apply()
    }

    /**
     * Única puerta de entrada del XP: evento del motor con tipo y medida.
     * @return true si la sesión entró al diario (tipo/medida válidos).
     */
    fun registrarDesdeMotor(context: Context, json: String): Boolean = try {
        val o = JSONObject(json)
        val tipo = o.getString("tipo")
        val medida = o.getInt("medida")
        val e = cargar(context)
        val r = e.registrar(hoy(), tipo, medida)
        if (r == null) {
            Log.w(TAG, "Misión rechazada por el libro: tipo=$tipo medida=$medida")
            false
        } else {
            guardar(context, e)
            Log.i(TAG, "Diario: +${r.xp} XP por ${r.tipo} ${r.medida} (total ${e.xpTotal()})")
            true
        }
    } catch (t: Throwable) {
        Log.w(TAG, "Evento de misión ilegible: ${t.message}")
        false
    }

    fun resumenHoy(context: Context): String = cargar(context).resumenHoy(hoy())

    fun resumenXP(context: Context): String = cargar(context).resumenXP()

    /** G8 — racha de días consecutivos entrenados (0 = sin racha). */
    fun racha(context: Context): Int = cargar(context).racha()

    /** M3: tipo elegido por ella (la que menos entrena hoy). */
    fun elegirTipo(context: Context): String = cargar(context).elegirTipo(hoy())

    fun xpTotal(context: Context): Int = cargar(context).xpTotal()

    /**
     * M4 — XP de una habilidad (drill o creada) con la MISMA fórmula.
     * `ppu` solo aplica a creadas (el libro la valida con tope 6).
     * @returns XP otorgadas o null si la fórmula no lo respalda.
     */
    fun registrarHabilidad(context: Context, tipo: String, ppu: Int? = null, medida: Int = 1): Int? {
        val e = cargar(context)
        val r = e.registrar(hoy(), tipo, medida, ppu) ?: return null
        guardar(context, e)
        return r.xp
    }

    /** M4/autonomía: cuántas veces ha entrenado cada habilidad. */
    fun conteo(context: Context): Map<String, Int> = cargar(context).conteoPorTipo()
}
