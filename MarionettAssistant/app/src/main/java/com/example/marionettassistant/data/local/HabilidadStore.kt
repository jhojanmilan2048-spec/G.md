package com.example.marionettassistant.data.local

import android.content.Context
import android.util.Log
import com.example.marionettassistant.domain.habilidades.CatalogoDeHabilidades
import com.example.marionettassistant.domain.habilidades.HabilidadCreada
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * M4 — habilidades CREADAS por ella (composición y código de verdad) +
 * estado de los drills y de la autonomía.
 *
 * El código vive en `filesDir/habilidades/<archivo>.js`: se guarda SOLO
 * tras validar la sintaxis en el motor, se ejecuta en un Worker SIN
 * red/window/AndroidBridge, y su XP usa la fórmula con tope 6.
 */
object HabilidadStore {

    private const val TAG = "HabilidadStore"
    private const val PREFS = "habilidades_prefs"
    private const val CLAVE = "creadas"
    private const val CLAVE_AUTO = "autonomia_ultimo"
    private const val DIR = "habilidades"

    /** Drill en curso (en memoria: si muere la app, muere el drill — sin XP fantasma). */
    data class DrillActivo(
        val habilidad: String,
        val hechos: List<String>,
        var intentos: Int = 0
    )

    @Volatile var drill: DrillActivo? = null

    /** Cola de una habilidad compuesta: drills en orden. */
    @Volatile var cola: List<String> = emptyList()

    private fun prefs(context: Context) =
        context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    private fun hoy(): Long = System.currentTimeMillis()

    fun creadas(context: Context): List<HabilidadCreada> {
        val bruto = prefs(context).getString(CLAVE, null) ?: return emptyList()
        return try {
            val arr = JSONArray(bruto)
            (0 until arr.length()).mapNotNull { i ->
                val o = arr.getJSONObject(i)
                HabilidadCreada(
                    id = o.getString("id"),
                    nombre = o.getString("nombre"),
                    primitivas = (0 until o.getJSONArray("primitivas").length())
                        .map { o.getJSONArray("primitivas").getString(it) },
                    tipo = o.getString("tipo"),
                    archivo = if (o.has("archivo")) o.getString("archivo") else null,
                    xpPorUnidad = o.getInt("ppu")
                )
            }
        } catch (t: Throwable) {
            Log.w(TAG, "Catálogo ilegible: ${t.message}")
            emptyList()
        }
    }

    private fun guardarCreadas(context: Context, lista: List<HabilidadCreada>): Boolean = try {
        val arr = JSONArray()
        lista.forEach { h ->
            arr.put(
                JSONObject()
                    .put("id", h.id)
                    .put("nombre", h.nombre)
                    .put("primitivas", JSONArray(h.primitivas))
                    .put("tipo", h.tipo)
                    .put("archivo", h.archivo ?: JSONObject.NULL)
                    .put("ppu", h.xpPorUnidad)
            )
        }
        prefs(context).edit().putString(CLAVE, arr.toString()).apply()
        true
    } catch (t: Throwable) {
        Log.w(TAG, "No pude guardar la habilidad: ${t.message}")
        false
    }

    /** @returns false si ya existe (nombres únicos, sin pisar). */
    fun crear(context: Context, hc: HabilidadCreada): Boolean {
        val lista = creadas(context)
        if (lista.any { it.id == hc.id || it.nombre.equals(hc.nombre, true) }) return false
        return guardarCreadas(context, lista + hc)
    }

    fun porNombre(context: Context, nombre: String): HabilidadCreada? =
        creadas(context).firstOrNull {
            it.nombre.equals(nombre.trim(), ignoreCase = true) ||
                it.id.equals(nombre.trim(), ignoreCase = true)
        }

    fun archivoDe(context: Context, hc: HabilidadCreada): File? {
        val nombre = hc.archivo ?: return null
        val f = File(File(context.applicationContext.filesDir, DIR), nombre)
        return if (f.exists()) f else null
    }

    fun guardarCodigo(context: Context, hc: HabilidadCreada, js: String): Boolean = try {
        val dir = File(context.applicationContext.filesDir, DIR)
        dir.mkdirs()
        File(dir, hc.archivo ?: return false).writeText(js)
        true
    } catch (t: Throwable) {
        Log.w(TAG, "No pude escribir el código: ${t.message}")
        false
    }

    fun iniciarDrill(habilidad: String, hechos: List<String>) {
        drill = DrillActivo(habilidad, hechos)
    }

    fun completarDrill() {
        drill = null
        if (cola.isNotEmpty()) cola = cola.drop(1)
    }

    fun fallarDrill() {
        drill = null
        cola = emptyList()
    }

    /** Autonomía: cooldown (10 min) entre arranques solos. */
    fun puedeAutonomia(context: Context): Boolean {
        val ultimo = prefs(context).getLong(CLAVE_AUTO, 0L)
        return hoy() - ultimo > 10 * 60 * 1000L
    }

    fun marcarAutonomia(context: Context) {
        prefs(context).edit().putLong(CLAVE_AUTO, hoy()).apply()
    }

    /** Candidatas a autonomía: creadas (sus ids). */
    fun idsCreadas(context: Context): List<String> = creadas(context).map { it.id }

    /** Habilidad creada por id. */
    fun porId(context: Context, id: String): HabilidadCreada? =
        creadas(context).firstOrNull { it.id == id }

    /** Drill base (catálogo) o created por id/nombre — para arranques. */
    fun esHabilidadReal(context: Context, clave: String): Boolean =
        CatalogoDeHabilidades.porId(clave) != null || porId(context, clave) != null ||
            porNombre(context, clave) != null
}
