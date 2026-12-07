package com.example.marionettassistant.data.local

import android.content.Context
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject

/**
 * G3 — MEMORIA AUTOBIOGRÁFICA (M13): hechos de SU vida extraídos de las
 * conversaciones y guardados LOCALMENTE (nada sale del teléfono).
 *
 * - `agregar` deduplica por texto normalizado (sin acentos/mayúsculas) y
 *   refresca la recencia de lo que se repite.
 * - `relevantes` busca por solapamiento de tokens con la consulta actual
 *   (con respaldo a los3 más recientes si no hay coincidencias).
 * - `ingerir` parsea la salida JSON del extractor local (modelo Gemma).
 */
object HechosStore {

    private const val TAG = "HechosStore"
    private const val PREFS = "hechos_vida"
    private const val CLAVE = "hechos"
    private const val MAX_HECHOS = 120

    /** Prompt del extractor: SOLO array JSON, solo hechos explícitos de ÉL. */
    const val PROMPT_EXTRACTOR =
        "Eres un extractor de hechos de vida. Del diálogo dado extrae SOLO hechos " +
        "explícitos SOBRE EL USUARIO: gente que conoce, gustos, planes, fechas, " +
        "lugares, trabajo, salud. Nada de conversación trivial, nada inventado, " +
        "nada sobre Marionett ni sobre la app. Máximo5. Responde SOLO con un array " +
        "JSON de la forma [{\"t\":\"hecho en español\",\"k\":\"gente|gusto|plan|fecha|" +
        "lugar|trabajo|salud|otro\"}] y sin ningún texto adicional; [] si no hay."

    data class Hecho(
        val fecha: Long,
        val tipo: String,
        val texto: String,
        val veces: Int,
        val retomado: Boolean = false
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

    /** Agrega un hecho; si ya existía (normalizado) solo refresca recencia y contador. */
    fun agregar(context: Context, tipo: String, texto: String): Boolean {
        val limpio = texto.trim().take(200)
        if (limpio.length < 4) return false
        return try {
            val arr = JsonListStore.leer(context, PREFS, CLAVE)
            val norm = normalizar(limpio)
            var existe = false
            for (i in 0 until arr.length()) {
                val o = arr.getJSONObject(i)
                if (normalizar(o.optString("texto")) == norm) {
                    o.put("fecha", System.currentTimeMillis())
                    o.put("veces", o.optInt("veces", 1) + 1)
                    arr.put(i, o)
                    existe = true
                    break
                }
            }
            if (!existe) {
                arr.put(
                    JSONObject()
                        .put("fecha", System.currentTimeMillis())
                        .put("tipo", tipo.take(20).ifBlank { "otro" })
                        .put("texto", limpio)
                        .put("veces", 1)
                        .put("retomado", false)
                )
            }
            while (arr.length() > MAX_HECHOS) arr.remove(0)
            prefs(context).edit()
                .putString(CLAVE, CofreStore.cifrar(arr.toString())).apply()
            !existe
        } catch (t: Throwable) {
            Log.w(TAG, "No pude guardar el hecho: ${t.message}")
            false
        }
    }

    fun hechos(context: Context): List<Hecho> {
        val out = mutableListOf<Hecho>()
        try {
            val arr = JsonListStore.leer(context, PREFS, CLAVE)
            for (i in 0 until arr.length()) {
                val o = arr.getJSONObject(i)
                out += Hecho(
                    o.optLong("fecha", 0L),
                    o.optString("tipo", "otro"),
                    o.optString("texto", ""),
                    o.optInt("veces", 1),
                    o.optBoolean("retomado", false)
                )
            }
        } catch (t: Throwable) {
            Log.w(TAG, "Hechos ilegibles: ${t.message}")
        }
        return out
    }

    private val STOP = setOf(
        "para", "como", "pero", "este", "esta", "estos", "estas", "mas", "muy",
        "hay", "son", "est", "que", "con", "una", "uno", "los", "las", "del",
        "por", "sus", "mis", "tus", "sobre", "entre", "cuando", "donde", "quiero",
        "puedo", "dijo", "dice", "vez", "hay", "hoy", "ahora", "todavia"
    )

    private fun tokens(s: String): List<String> =
        normalizar(s).split(" ")
            .filter { it.length > 3 && it !in STOP }

    /**
     * Hechos relevantes para la consulta actual: solapamiento de tokens
     * (con prioridad a los más usados y recientes). Sin coincidencias →
     * los3 más recientes (siempre lleva algo de su vida a la conversación).
     */
    fun relevantes(context: Context, consulta: String, limite: Int = 6): List<Hecho> {
        val todos = hechos(context)
        if (todos.isEmpty()) return emptyList()
        val ts = tokens(consulta)
        if (ts.isEmpty()) return todos.sortedByDescending { it.fecha }.take(minOf(3, limite))
        val conScore = todos.map { h ->
            val texto = normalizar(h.texto)
            val coincidencias = ts.count { texto.contains(it) }
            Triple(h, coincidencias, h.veces)
        }
        val coincidentes = conScore.filter { it.second > 0 }
            .sortedWith(
                compareByDescending<Triple<Hecho, Int, Int>> { it.second }
                    .thenByDescending { it.third }
                    .thenByDescending { it.first.fecha }
            )
            .map { it.first }
        if (coincidentes.isNotEmpty()) return coincidentes.take(limite)
        return todos.sortedByDescending { it.fecha }.take(minOf(3, limite))
    }

    /**
     * G3 slice2 — RECUERDO PROACTIVO: el hecho más reciente de las últimas
     * [horas] que todavía no se ha retomado en un saludo (la promesa:
     * «¿cómo te fue con lo de la cita?»). null si no hay nada fresco.
     */
    fun frescoParaRetomar(context: Context, horas: Int = 48): Hecho? {
        val limite = System.currentTimeMillis() - horas * 3_600_000L
        return hechos(context)
            .filter { it.fecha >= limite && !it.retomado }
            .maxByOrNull { it.fecha }
    }

    /** Marca un hecho como ya retomado para no repetirlo en cada saludo. */
    fun marcarRetomado(context: Context, texto: String): Boolean {
        return try {
            val arr = JsonListStore.leer(context, PREFS, CLAVE)
            val norm = normalizar(texto)
            for (i in 0 until arr.length()) {
                val o = arr.getJSONObject(i)
                if (normalizar(o.optString("texto")) == norm) {
                    o.put("retomado", true)
                    arr.put(i, o)
                    prefs(context).edit()
                        .putString(CLAVE, CofreStore.cifrar(arr.toString())).apply()
                    return true
                }
            }
            false
        } catch (t: Throwable) {
            Log.w(TAG, "No pude marcar el retomado: ${t.message}")
            false
        }
    }

    /** Bloque para el prompt ("" si no hay memoria todavía). */
    fun bloque(context: Context, consulta: String, limite: Int = 6): String {
        // G10 — cofre cerrado: la memoria no sale al prompt.
        if (!CofreStore.abierto) return CofreStore.MENSAJE_CERRADO
        val h = relevantes(context, consulta, limite)
        if (h.isEmpty()) return ""
        return h.joinToString("") { hecho ->
            "\n- " + hecho.texto +
                (if (hecho.veces > 1) " (lo ha dicho ${hecho.veces} veces)" else "")
        }
    }

    /**
     * Ingesta de la salida del extractor local: tolera cercas de código
     * markdown y devuelve cuántos hechos nuevos quedaron guardados.
     */
    fun ingerir(context: Context, salidaBruta: String): Int {
        val json = extraerJson(salidaBruta) ?: return 0
        return try {
            val arr = JSONArray(json)
            var nuevos = 0
            for (i in 0 until arr.length()) {
                val o = arr.optJSONObject(i) ?: continue
                val texto = o.optString("texto").ifBlank { o.optString("t") }
                val tipo = o.optString("tipo").ifBlank { o.optString("k") }
                if (texto.isBlank()) continue
                if (agregar(context, tipo.ifBlank { "otro" }, texto)) nuevos++
            }
            nuevos
        } catch (t: Throwable) {
            Log.w(TAG, "Salida del extractor ilegible: ${t.message}")
            0
        }
    }

    private fun extraerJson(bruto: String): String? {
        val limpio = bruto
            .replace("```json", "")
            .replace("```", "")
            .trim()
        val inicio = limpio.indexOf('[')
        val fin = limpio.lastIndexOf(']')
        if (inicio < 0 || fin <= inicio) return null
        return limpio.substring(inicio, fin + 1)
    }
}
