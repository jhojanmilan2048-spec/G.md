package com.example.marionettassistant.data.local

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/** Una acción EJECUTADA por Marionett (M45-r16), con su momento real. */
data class Accion(
    val tipo: String,
    val detalle: String,
    val ms: Long
)

/**
 * M45-r16 — el REGISTRO de sus acciones: cada cosa que Marionett ejecuta
 * (música, archivos, manos, estudio, baile, gustos…) queda anotada con
 * hora real en un anillo de 50. Es la base de su CONSCIENCIA de acciones:
 * «¿qué acabas de hacer?» / «¿qué has hecho hoy?» se contesta de AQUÍ,
 * con hechos, no del modelo. Prefs `registro_acciones` — privadas por la
 * exclusión por dominio de M45-r9. Jamás tira el flujo si algo falla.
 */
class RegistroDeAcciones(context: Context) {

    private val prefs = context.applicationContext.getSharedPreferences(
        PREFS, Context.MODE_PRIVATE
    )

    /** Anota una acción (la más nueva al inicio; anillo de [Logica.MAX]). */
    fun registrar(tipo: String, detalle: String, ahoraMs: Long = System.currentTimeMillis()) {
        try {
            val t = tipo.trim().take(20)
            val d = detalle.replace("\n", " · ").trim().take(120)
            if (t.isEmpty() || d.isEmpty()) return
            synchronized(bloqueo) {
                val arr = JSONArray(prefs.getString(K_ACCIONES, "[]") ?: "[]")
                val nuevo = JSONArray()
                nuevo.put(
                    JSONObject().put("tipo", t).put("detalle", d).put("ms", ahoraMs)
                )
                val quedan = minOf(arr.length(), Logica.MAX - 1)
                for (i in 0 until quedan) nuevo.put(arr.get(i))
                prefs.edit().putString(K_ACCIONES, nuevo.toString()).apply()
            }
        } catch (_: Exception) {
            // El registro jamás debe romper el flujo del chat.
        }
    }

    /** Las últimas [n] acciones, la más nueva primero. */
    fun ultimas(n: Int): List<Accion> =
        Logica.truncar(Logica.deTexto(prefs.getString(K_ACCIONES, "[]") ?: "[]"), n)

    /** Solo las de HOY (por fecha ISO en la zona del examen). */
    fun deHoy(fechaISO: String): List<Accion> =
        Logica.deHoy(ultimas(Logica.MAX), fechaISO)

    /** Lógica PURA (testeable sin Android): parseo, anillo y filtro del día. */
    object Logica {
        const val MAX = 50

        fun deTexto(texto: String): List<Accion> = try {
            val arr = JSONArray(texto)
            (0 until arr.length()).mapNotNull { i ->
                val o = arr.optJSONObject(i) ?: return@mapNotNull null
                Accion(o.optString("tipo"), o.optString("detalle"), o.optLong("ms"))
            }
        } catch (_: Exception) {
            emptyList()
        }

        /** Las primeras [n] (la lista viene con la más nueva primero). */
        fun truncar(acciones: List<Accion>, n: Int): List<Accion> =
            acciones.take(n.coerceAtLeast(0))

        /** Solo las acciones del tipo dado (p. ej. «propongo»). */
        fun porTipo(acciones: List<Accion>, tipo: String): List<Accion> =
            acciones.filter { it.tipo == tipo }

        /** Solo las acciones cuya fecha local (en [zona]) es [fechaISO]. */
        fun deHoy(acciones: List<Accion>, fechaISO: String): List<Accion> =
            acciones.filter { a ->
                try {
                    java.time.Instant.ofEpochMilli(a.ms)
                        .atZone(java.time.ZoneId.of("America/Lima"))
                        .toLocalDate().toString() == fechaISO
                } catch (_: Exception) {
                    false
                }
            }
    }

    companion object {
        const val PREFS = "registro_acciones"
        private const val K_ACCIONES = "acciones"
        private val bloqueo = Any()
    }
}
