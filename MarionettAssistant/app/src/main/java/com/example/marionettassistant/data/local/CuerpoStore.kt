package com.example.marionettassistant.data.local

import android.content.Context
import com.example.marionettassistant.domain.cuerpo.Cuerpo
import org.json.JSONObject

/**
 * M5 — progresión REAL del cuerpo. Persiste la etapa de su misión y la
 * práctica CAMINADA (segundos medidos por el motor). El nivel NUNCA se
 * autoinforma: deriva de `Cuerpo.nivel(caminarSeg)` y se recalcula al cargar.
 */
object CuerpoStore {

    private const val TAG = "CuerpoStore"
    private const val PREFS = "marionett_cuerpo"
    private const val CLAVE = "estado_v1"

    /** Misiones necesarias por etapa antes de avanzar (la práctica real manda). */
    private val MISIONES_POR_ETAPA = listOf(1, 1, 2, 1)

    class Estado(
        var etapa: Int = 0,
        var caminarSeg: Int = 0,
        var practicaSeg: Int = 0,
        var misionesEtapa: Int = 0,
        var movimientos: MutableList<String> = mutableListOf()
    )

    private fun prefs(context: Context) =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun cargar(context: Context): Estado = try {
        val o = JSONObject(prefs(context).getString(CLAVE, "{}") ?: "{}")
        Estado(
            etapa = o.optInt("etapa", 0).coerceIn(0, 3),
            caminarSeg = o.optInt("caminar", 0).coerceAtLeast(0),
            practicaSeg = o.optInt("practica", 0).coerceAtLeast(0),
            misionesEtapa = o.optInt("misionesEtapa", 0).coerceAtLeast(0),
            movimientos = o.optString("movimientos", "")
                .split('|').filter { it.isNotBlank() }.toMutableList()
        )
    } catch (t: Throwable) {
        android.util.Log.w(TAG, "Estado ilegible: ${t.message}")
        Estado()
    }

    private fun guardar(context: Context, e: Estado) {
        val o = JSONObject()
        o.put("etapa", e.etapa)
        o.put("caminar", e.caminarSeg)
        o.put("practica", e.practicaSeg)
        o.put("misionesEtapa", e.misionesEtapa)
        o.put("movimientos", e.movimientos.joinToString("|"))
        prefs(context).edit().putString(CLAVE, o.toString()).apply()
    }

    /** Nivel 1..10 recalculado SIEMPRE de la práctica medida. */
    fun nivel(context: Context): Int = Cuerpo.nivel(cargar(context).caminarSeg)

    /** M6: etapa corporal 0..5 (bebé → corredor) de la práctica TOTAL. */
    fun etapaCorporal(context: Context): Int =
        Cuerpo.etapaCorporal(cargar(context).practicaSeg)

    /** M6: segundos totales de práctica real. */
    fun practicaSeg(context: Context): Int = cargar(context).practicaSeg

    /** Etapa actual 0..3. */
    fun etapa(context: Context): Int = cargar(context).etapa

    /**
     * Una misión de cuerpo cumplida (el XP ya entró por `registrarDesdeMotor`).
     * Acumula práctica de caminata y decide si avanza de etapa.
     * @returns la etapa NUEVA (si cambió) o null.
     */
    fun misionCumplida(context: Context, tipo: String, medida: Int, seg: Int = 0): Int? {
        val e = cargar(context)
        if (tipo == "cuerpo_caminar") e.caminarSeg += medida.coerceAtLeast(0)
        // M6: práctica TOTAL (segundos reales en movimiento) → etapa corporal.
        e.practicaSeg += seg.coerceAtLeast(0)
        var avanzo: Int? = null
        // Solo avanza la etapa si la misión cumplida ES la suya (practicar
        // otra etapa da XP y práctica, pero no salta etapas).
        val esLaSuya = tipo == "cuerpo_" + Cuerpo.etapa(e.etapa).id
        if (esLaSuya) e.misionesEtapa += 1
        val necesarias = MISIONES_POR_ETAPA.getOrElse(e.etapa) { 1 }
        if (esLaSuya && e.misionesEtapa >= necesarias && e.etapa < 3) {
            e.etapa += 1
            e.misionesEtapa = 0
            avanzo = e.etapa
        }
        guardar(context, e)
        return avanzo
    }

    /**
     * M6.3: práctica AUTÓNOMA (su paseo libre por el cuarto). Sin XP y sin
     * diario — solo suma segundos reales de movimiento → etapa corporal.
     * @returns la etapa corporal resultante.
     */
    fun acumularPractica(context: Context, seg: Int): Int {
        val e = cargar(context)
        e.practicaSeg += seg.coerceAtLeast(0)
        guardar(context, e)
        return Cuerpo.etapaCorporal(e.practicaSeg)
    }

    /** Guarda un movimiento inventado por ella (la más reciente primero). */
    fun registrarMovimiento(context: Context, pasos: List<String>): Int {
        val e = cargar(context)
        e.movimientos.add(0, pasos.joinToString(","))
        while (e.movimientos.size > 50) e.movimientos.removeAt(e.movimientos.size - 1)
        guardar(context, e)
        return e.movimientos.size
    }

    /** La que inventó más reciente, o null si aún no ha inventado nada. */
    fun ultimoMovimiento(context: Context): List<String>? =
        cargar(context).movimientos.firstOrNull()?.split(',')?.filter { it.isNotBlank() }

    /** Texto honesto para el chat (sin modelo). */
    fun resumen(context: Context): String {
        val e = cargar(context)
        val nivel = Cuerpo.nivel(e.caminarSeg)
        val movs = if (e.movimientos.isEmpty()) "todavía no he inventado movimientos"
            else "inventé ${e.movimientos.size} movimiento(s); el último: «${e.movimientos.first()}»"
        val ec = Cuerpo.etapaCorporal(e.practicaSeg)
        return "Mi cuerpo — etapa ${e.etapa + 1}/4: ${Cuerpo.nombreDe(e.etapa)} · " +
            "desarrollo: ${Cuerpo.nombreEtapaCorporal(ec)} (etapa $ec/5, " +
            "${e.practicaSeg} s de práctica real) · nivel $nivel/10 " +
            "(${e.caminarSeg} s de caminata) · $movs"
    }
}
