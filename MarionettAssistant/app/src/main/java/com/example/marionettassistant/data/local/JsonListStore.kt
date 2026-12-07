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
        // G10 — cofre: los prefs protegidos se migran a cifrado una sola
        // vez y sus valores se descifran al leer (passthrough si es claro).
        val protegido = CofreStore.estaProtegido(prefsName)
        if (protegido) CofreStore.preparar(context)
        val bruto = prefs(context, prefsName).getString(clave, "[]") ?: "[]"
        return JSONArray(if (protegido) CofreStore.descifrar(bruto) else bruto)
    }

    fun agregar(
        context: Context,
        prefsName: String,
        clave: String,
        max: Int,
        obj: JSONObject
    ) {
        val protegido = CofreStore.estaProtegido(prefsName)
        if (protegido) CofreStore.preparar(context)
        val prefs = prefs(context, prefsName)
        val bruto = prefs.getString(clave, "[]") ?: "[]"
        val arr = JSONArray(if (protegido) CofreStore.descifrar(bruto) else bruto)
        arr.put(obj)
        while (arr.length() > max) arr.remove(arr.length() - 1)
        val guardar = arr.toString()
        prefs.edit()
            .putString(clave, if (protegido) CofreStore.cifrar(guardar) else guardar)
            .apply()
    }

    private fun prefs(context: Context, prefsName: String) =
        context.applicationContext.getSharedPreferences(prefsName, Context.MODE_PRIVATE)
}
