package com.example.marionettassistant.data.local

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/**
 * Un simulacro rendido (M45-r15): fecha ISO, correctas, blancos y el
 * puntaje BASE con la regla real (correcta 10, blanco 2, error 0).
 */
data class SimulacroHecho(
    val fecha: String,
    val correctas: Int,
    val blancos: Int,
    val puntaje: Int
)

/**
 * M45-r13 — almacenamiento del MODO ESTUDIO UNA 2027: dominio por tema
 * (0–100) y totales de práctica. Prefs `estudio_una_prefs` — quedan
 * privadas por la exclusión por dominio de M45-r9 (backup_rules.xml).
 * Determinista: nada de azar; la sesión del quiz vive en el ViewModel.
 * M45-r15 — añade la JORNADA: minutos estudiados por día, el cronómetro
 * del bloque actual y el historial de simulacros.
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

    // ── M45-r15: JORNADA (minutos por día) y cronómetro de bloque ──

    /** Marca el inicio del bloque actual (hora del teléfono). */
    fun marcarInicioBloque(millis: Long) {
        prefs.edit().putLong(KEY_INICIO_BLOQUE, millis).apply()
    }

    /** Inicio del bloque en marcha (0 = ninguno). */
    fun inicioBloque(): Long = prefs.getLong(KEY_INICIO_BLOQUE, 0L)

    /**
     * Cierra el bloque: calcula los minutos desde el inicio, los suma al
     * día dado y libera el cronómetro. Devuelve los minutos anotados o
     * `null` si no había bloque en marcha.
     */
    fun cerrarBloque(millis: Long, fechaISO: String): Int? {
        val inicio = prefs.getLong(KEY_INICIO_BLOQUE, 0L)
        if (inicio <= 0) return null
        prefs.edit().putLong(KEY_INICIO_BLOQUE, 0L).apply()
        val min = ((millis - inicio) / 60000L).toInt().coerceAtLeast(0)
        if (min > 0) sumarMinutos(fechaISO, min)
        return min
    }

    /** Suma minutos al día (ISO «2027-01-03») y devuelve el total del día. */
    fun sumarMinutos(fechaISO: String, minutos: Int): Int {
        if (fechaISO.isEmpty() || minutos <= 0) return minutosDe(fechaISO)
        val clave = "min_$fechaISO"
        val total = prefs.getInt(clave, 0) + minutos
        prefs.edit().putInt(clave, total).apply()
        return total
    }

    /** Minutos estudiados en el día dado (0 si no se anotó nada). */
    fun minutosDe(fechaISO: String): Int =
        if (fechaISO.isEmpty()) 0 else prefs.getInt("min_$fechaISO", 0)

    /** Mapa fecha ISO → minutos estudiados (para la racha). */
    fun minutosPorDia(): Map<String, Int> = prefs.all.entries
        .filter { it.key.startsWith("min_") && it.value is Int }
        .associate { it.key.removePrefix("min_") to (it.value as Int) }

    // ── M45-r15: historial de SIMULACROS ──

    /** Guarda el resultado de un simulacro rendido (el más nuevo al final). */
    fun anotarSimulacro(fechaISO: String, correctas: Int, blancos: Int, puntaje: Int) {
        try {
            val arr = JSONArray(prefs.getString(KEY_SIMULACROS, "[]") ?: "[]")
            val o = JSONObject()
                .put("fecha", fechaISO)
                .put("correctas", correctas)
                .put("blancos", blancos)
                .put("puntaje", puntaje)
            arr.put(o)
            prefs.edit().putString(KEY_SIMULACROS, arr.toString()).apply()
        } catch (_: Exception) {
            // El historial nunca debe tirar el flujo del chat.
        }
    }

    /** Simulacros rendidos, del más viejo al más reciente. */
    fun simulacros(): List<SimulacroHecho> = try {
        val arr = JSONArray(prefs.getString(KEY_SIMULACROS, "[]") ?: "[]")
        (0 until arr.length()).mapNotNull { i ->
            val o = arr.optJSONObject(i) ?: return@mapNotNull null
            SimulacroHecho(
                o.optString("fecha"),
                o.optInt("correctas"),
                o.optInt("blancos"),
                o.optInt("puntaje")
            )
        }
    } catch (_: Exception) {
        emptyList()
    }

    companion object {
        const val PREFS_NAME = "estudio_una_prefs"
        private const val KEY_RESPONDIDAS = "respuestas_totales"
        private const val KEY_ACIERTOS = "aciertos_totales"
        private const val KEY_INICIO_BLOQUE = "inicio_bloque_millis"
        private const val KEY_SIMULACROS = "simulacros_historial"
    }
}
