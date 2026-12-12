package com.example.marionettassistant.data.local

import android.content.Context
import android.util.Log
import com.example.marionettassistant.domain.agent.AgentIntentPolicy
import org.json.JSONObject
import java.util.Calendar

/**
 * M15 G9 — REGALOS Y RITUALES: las fechas que importan (cumpleaños y
 * aniversarios) guardadas por voz, con MEMORIA ANUAL.
 *
 * Por qué vive en su propio store: es memoria de la relación, no reglas
 * de entrenamiento (G4) ni hechos sueltos (G3). El día que llega se
 * celebra UNA vez por año — se marca ANTES de responder, patrón
 * `HechosStore.frescoParaRetomar`/`marcarRetomado` — y el año que
 * viene vuelve a salir sola sin que nadie se lo recuerde.
 *
 * Reglas:
 *  - Clave única (mes-día, tipo, nombre): nada de duplicados.
 *  - Máximo [MAX_FECHAS] entradas; si está llena, se rechaza el alta.
 *  - Todo se sanea aquí (dia 1..31, mes 1..12, tipo conocido).
 *  - Sin red: SharedPreferences + JsonListStore, como ReglasStore.
 */
object RitualesStore {

    private const val TAG = "RitualesStore"
    private const val PREFS = "rituales_prefs"
    private const val CLAVE = "fechas"
    const val MAX_FECHAS = 30

    const val TIPO_CUMPLEANOS = AgentIntentPolicy.TIPO_CUMPLEANOS
    const val TIPO_ANIVERSARIO = AgentIntentPolicy.TIPO_ANIVERSARIO

    data class FechaImportante(
        val dia: Int,               // 1..31
        val mes: Int,               // 1..12
        val tipo: String,           // "cumpleanos" | "aniversario"
        val nombre: String,         // "" = suyo («mi cumpleaños», «nuestro aniversario»)
        val anioDesde: Int,         // 0 si no se sabe
        val ultimoAnioCelebrado: Int // 0 = todavía nunca
    ) {
        val clave: String
            get() = String.format(java.util.Locale.US, "%02d-%02d|%s|%s",
                mes, dia, tipo, nombre.lowercase(java.util.Locale.US))
    }

    private fun prefs(context: Context) =
        context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    /** Etiqueta hablable: «cumpleaños de mamá (12 mar)». */
    fun etiqueta(f: FechaImportante): String {
        val mesL = MESES_CORTOS[f.mes - 1]
        val de = if (f.nombre.isBlank()) "" else " de ${f.nombre}"
        val que = if (f.tipo == TIPO_CUMPLEANOS) "cumpleaños$de" else "aniversario$de"
        return String.format(java.util.Locale.US, "%s (%d %s)", que, f.dia, mesL)
    }

    private val MESES_CORTOS = arrayOf(
        "ene", "feb", "mar", "abr", "may", "jun",
        "jul", "ago", "sep", "oct", "nov", "dic"
    )

    fun listar(context: Context): List<FechaImportante> {
        val out = mutableListOf<FechaImportante>()
        try {
            val arr = JsonListStore.leer(context, PREFS, CLAVE)
            for (i in 0 until arr.length()) {
                val o = arr.getJSONObject(i)
                val dia = o.optInt("d", 0)
                val mes = o.optInt("m", 0)
                if (dia !in 1..31 || mes !in 1..12) continue
                out += FechaImportante(
                    dia = dia,
                    mes = mes,
                    tipo = o.optString("t", ""),
                    nombre = o.optString("n", ""),
                    anioDesde = o.optInt("y", 0),
                    ultimoAnioCelebrado = o.optInt("u", 0)
                )
            }
        } catch (t: Throwable) {
            Log.w(TAG, "Fechas ilegibles: ${t.message}")
        }
        return out
    }

    /**
     * Alta con dedupe por (mes, día, tipo, nombre).
     * @returns false si la fecha es inválida, ya existe o la lista está llena.
     */
    fun agregar(
        context: Context,
        dia: Int,
        mes: Int,
        tipo: String,
        nombre: String,
        anioDesde: Int = 0
    ): Boolean {
        if (dia !in 1..31 || mes !in 1..12) return false
        if (tipo !in setOf(TIPO_CUMPLEANOS, TIPO_ANIVERSARIO)) return false
        val limpia = nombre.trim().take(40)
        val nueva = FechaImportante(dia, mes, tipo, limpia, anioDesde, 0)
        try {
            val actual = listar(context)
            if (actual.any { it.clave == nueva.clave }) return false
            if (actual.size >= MAX_FECHAS) return false
            val arr = org.json.JSONArray()
            (actual + nueva).forEach { f ->
                arr.put(
                    JSONObject()
                        .put("d", f.dia).put("m", f.mes).put("t", f.tipo)
                        .put("n", f.nombre).put("y", f.anioDesde)
                        .put("u", f.ultimoAnioCelebrado)
                )
            }
            prefs(context).edit()
                .putString(CLAVE, CofreStore.cifrar(arr.toString())).apply()
            Log.i(TAG, "Fecha apuntada: ${etiqueta(nueva)}")
            return true
        } catch (t: Throwable) {
            Log.w(TAG, "No pude guardar la fecha: ${t.message}")
            return false
        }
    }

    /** @returns true si esa fecha estaba y se quitó. */
    fun quitar(context: Context, dia: Int, mes: Int, tipo: String, nombre: String): Boolean {
        val clave = FechaImportante(dia, mes, tipo, nombre.trim().take(40), 0, 0).clave
        try {
            val actual = listar(context)
            val quedan = actual.filter { it.clave != clave }
            if (quedan.size == actual.size) return false
            val arr = org.json.JSONArray()
            quedan.forEach { f ->
                arr.put(
                    JSONObject()
                        .put("d", f.dia).put("m", f.mes).put("t", f.tipo)
                        .put("n", f.nombre).put("y", f.anioDesde)
                        .put("u", f.ultimoAnioCelebrado)
                )
            }
            prefs(context).edit()
                .putString(CLAVE, CofreStore.cifrar(arr.toString())).apply()
            return true
        } catch (t: Throwable) {
            Log.w(TAG, "No pude quitar la fecha: ${t.message}")
            return false
        }
    }

    /**
     * G9 — EL RITUAL: hoy coincide con una fecha guardada y AÚN no se
     * celebró este año. **Marca `ultimoAnioCelebrado` ANTES de devolver**
     * (patrón marcarRetomado): si el saludo se dispara dos veces, solo
     * hay carta la primera. @returns la fecha ya marcada o null.
     */
    fun comprobarCelebracion(
        context: Context,
        hoy: Calendar = Calendar.getInstance()
    ): FechaImportante? {
        val dia = hoy.get(Calendar.DAY_OF_MONTH)
        val mes = hoy.get(Calendar.MONTH) + 1
        val anio = hoy.get(Calendar.YEAR)
        try {
            val actual = listar(context)
            val indice = actual.indexOfFirst { it.dia == dia && it.mes == mes }
            if (indice < 0) return null
            val f = actual[indice]
            if (f.ultimoAnioCelebrado >= anio) return null
            // Marcar ANTES de responder: la memoria anual no se duplica.
            val marcada = f.copy(ultimoAnioCelebrado = anio)
            val arr = org.json.JSONArray()
            actual.forEachIndexed { i, otra ->
                val guardada = if (i == indice) marcada else otra
                arr.put(
                    JSONObject()
                        .put("d", guardada.dia).put("m", guardada.mes).put("t", guardada.tipo)
                        .put("n", guardada.nombre).put("y", guardada.anioDesde)
                        .put("u", guardada.ultimoAnioCelebrado)
                )
            }
            prefs(context).edit()
                .putString(CLAVE, CofreStore.cifrar(arr.toString())).apply()
            Log.i(TAG, "¡Celebración! ${etiqueta(marcada)} (año $anio)")
            return marcada
        } catch (t: Throwable) {
            Log.w(TAG, "No pude comprobar fechas: ${t.message}")
            return null
        }
    }

    /** Bloque para el prompt (ambas rutas): qué fechas recuerda y cuál es hoy. */
    fun bloque(context: Context): String {
        // G10 — cofre cerrado: las fechas no salen al prompt.
        if (!CofreStore.abierto) return CofreStore.MENSAJE_CERRADO
        val fechas = listar(context)
        if (fechas.isEmpty()) return ""
        val hoy = Calendar.getInstance()
        val diaHoy = hoy.get(Calendar.DAY_OF_MONTH)
        val mesHoy = hoy.get(Calendar.MONTH) + 1
        val anio = hoy.get(Calendar.YEAR)
        return buildString {
            append("FECHAS QUE IMPORTAN (tus regalos y rituales; tú las guardaste por voz):\n")
            fechas.sortedWith(compareBy({ it.mes }, { it.dia })).forEach { f ->
                append("- ").append(etiqueta(f))
                if (f.dia == diaHoy && f.mes == mesHoy) {
                    append(if (f.ultimoAnioCelebrado >= anio) " ← HOY (ya celebrado)"
                           else " ← HOY: ¡celébralo con tu carta de siempre!")
                }
                append('\n')
            }
            append("Si el saludo de hoy aún no celebra una fecha de HOY, no la menciones ")
            append("dos veces: el ritual ya se encarga solo en el saludo.")
        }
    }

    /** Respuesta hablable de «¿qué fechas tienes?». */
    fun paraHablar(context: Context): String {
        if (!CofreStore.abierto) return CofreStore.MENSAJE_CERRADO
        val fechas = listar(context)
        if (fechas.isEmpty()) return ""
        return fechas.sortedWith(compareBy({ it.mes }, { it.dia }))
            .joinToString("; ") { etiqueta(it) }
    }
}
