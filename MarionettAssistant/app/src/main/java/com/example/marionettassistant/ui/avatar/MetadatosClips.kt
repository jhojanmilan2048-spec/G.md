package com.example.marionettassistant.ui.avatar

import android.content.Context
import androidx.core.content.edit
import org.json.JSONArray
import org.json.JSONObject

/**
 * Lo que se sabe de cada clip **sin tener que reproducirlo**: cuánto dura, a qué
 * ritmo va, si cierra en bucle y cuánto hay que subirlo para que no atraviese el
 * suelo.
 *
 * Se mide una vez dentro del WebView (`window.medirClips`) y se guarda aquí.
 * Sin esto, la galería enseñaba una lista de nombres: con 172 archivos eso no
 * dice nada, y los clips que dan problemas (uno de 0,33 s, otro de 163 s) eran
 * indistinguibles del resto.
 *
 * Solo se guarda lo que **mide el clip**, nada de la persona.
 */
object MetadatosClips {

    private const val PREF = "MarionettClipsMeta"
    private const val CLAVE = "medidas"

    data class Medida(
        val duracion: Double = 0.0,
        val bpm: Int = 0,
        val confianza: Double = 0.0,
        val bucle: Boolean = true,
        val suelocm: Double = 0.0
    ) {
        /** «12,3 s · 118 BPM», o solo la duración si no se pudo medir el ritmo. */
        fun resumen(): String {
            val segundos = if (duracion >= 10) {
                String.format(java.util.Locale.US, "%.0f s", duracion)
            } else {
                String.format(java.util.Locale.US, "%.1f s", duracion)
            }
            return if (bpm > 0) "$segundos · $bpm BPM" else segundos
        }

        /**
         * Un clip que no sirve para bailar con música: los de menos de 1,5 s y
         * los de más de 35 s. Es el mismo criterio que usa el motor, pero aquí se
         * puede enseñar antes de ponerlo.
         */
        fun esAptoParaBailar(): Boolean = duracion in 1.5..35.0
    }

    private fun prefs(context: Context) =
        context.getSharedPreferences(PREF, Context.MODE_PRIVATE)

    /**
     * Copia en memoria de las medidas. Se relee el JSON en cada consulta
     * (galería, baile con música, ensayo) y eso se notaba; solo se invalida al
     * guardar o limpiar, que son las únicas vías de escritura.
     */
    @Volatile
    private var cache: Map<String, Medida>? = null

    /** Todas las medidas conocidas, por ruta (`anim/...`). */
    fun todas(context: Context): Map<String, Medida> {
        cache?.let { return it }
        val leidas = leer(context)
        cache = leidas
        return leidas
    }

    private fun leer(context: Context): Map<String, Medida> {
        val crudo = prefs(context).getString(CLAVE, null) ?: return emptyMap()
        return try {
            val obj = JSONObject(crudo)
            buildMap {
                for (ruta in obj.keys()) {
                    val m = obj.optJSONObject(ruta) ?: continue
                    put(
                        ruta,
                        Medida(
                            duracion = m.optDouble("duracion", 0.0),
                            bpm = m.optInt("bpm", 0),
                            confianza = m.optDouble("confianza", 0.0),
                            bucle = m.optBoolean("bucle", true),
                            suelocm = m.optDouble("suelocm", 0.0)
                        )
                    )
                }
            }
        } catch (e: Exception) {
            // Un JSON roto no debe dejar la galería sin datos para siempre: se
            // empieza de cero y se vuelve a medir.
            emptyMap()
        }
    }

    fun de(context: Context, ruta: String): Medida? = todas(context)[ruta]

    /**
     * M10: BPM del clip para elegir baile por ritmo. Lo que midió la galería
     * manda; si aún no está medido (o salió0), se cae al dato conocido del pack.
     */
    fun bpmDe(context: Context, ruta: String): Int {
        val medido = de(context, ruta)?.bpm ?: 0
        return if (medido > 0) medido else BpmConocido.porRuta(ruta)
    }

    /** Guarda lo que devolvió el WebView. Devuelve cuántas medidas se incorporaron. */
    fun guardar(context: Context, json: String): Int {
        val nuevas = try {
            JSONArray(json)
        } catch (e: Exception) {
            return 0
        }
        val actuales = prefs(context).getString(CLAVE, null)
        val obj = try {
            if (actuales.isNullOrBlank()) JSONObject() else JSONObject(actuales)
        } catch (e: Exception) {
            JSONObject()
        }
        var contador = 0
        for (i in 0 until nuevas.length()) {
            val m = nuevas.optJSONObject(i) ?: continue
            val ruta = m.optString("ruta", "")
            if (ruta.isBlank() || m.has("error")) continue
            obj.put(
                ruta,
                JSONObject()
                    .put("duracion", m.optDouble("duracion", 0.0))
                    .put("bpm", m.optInt("bpm", 0))
                    .put("confianza", m.optDouble("confianza", 0.0))
                    .put("bucle", m.optBoolean("bucle", true))
                    .put("suelocm", m.optDouble("suelocm", 0.0))
            )
            contador++
        }
        if (contador > 0) {
            prefs(context).edit { putString(CLAVE, obj.toString()) }
            cache = null
        }
        return contador
    }

    /** Rutas de las que todavía no se sabe nada (o que se borraron del disco). */
    fun sinMedir(context: Context, rutas: List<String>): List<String> {
        val conocidas = todas(context)
        return rutas.filter { conocidas[it] == null }
    }

    fun limpiar(context: Context) {
        prefs(context).edit { remove(CLAVE) }
        cache = null
    }
}
