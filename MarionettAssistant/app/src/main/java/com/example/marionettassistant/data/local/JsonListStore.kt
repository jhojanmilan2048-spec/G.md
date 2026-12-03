package com.example.marionettassistant.data.local

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/**
 * Auditoría Ponytail (1.59.0): el envelope de «lista JSON en
 * SharedPreferences» (leer + agregar con tope) estaba escrito en
 * DiarioStore y PartidasStore — una sola vez aquí. Los stores que no
 * encajan (Identidad reconstruye la lista; Entrenador guarda un objeto;
 * Habilidad tiene estado extra) mantienen lo suyo a propósito.
 */
object JsonListStore {

    fun leer(context: Context, prefsName: String, clave: String): JSONArray {
        val bruto = prefs(context, prefsName).getString(clave, "[]") ?: "[]"
        return JSONArray(bruto)
    }

    fun agregar(
        context: Context,
        prefsName: String,
        clave: String,
        max: Int,
        obj: JSONObject
    ) {
        val prefs = prefs(context, prefsName)
        val arr = JSONArray(prefs.getString(clave, "[]") ?: "[]")
        arr.put(obj)
        while (arr.length() > max) arr.remove(arr.length() - 1)
        prefs.edit().putString(clave, arr.toString()).apply()
    }

    private fun prefs(context: Context, prefsName: String) =
        context.applicationContext.getSharedPreferences(prefsName, Context.MODE_PRIVATE)
}
