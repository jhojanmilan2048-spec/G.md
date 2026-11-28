package com.example.marionettassistant.domain.avatar

import org.json.JSONObject

/**
 * Las rutinas de ejemplo que viajan en `assets/rutinas.json` (M4).
 *
 * Una rutina es una lista de pasos que el motor encadena: emoción, gesto, giro,
 * baile, pausa. La lógica de ejecución vive en el WebView (`window.ejecutarRutina`);
 * aquí solo se lee el archivo y se elige cuál toca.
 *
 * Es lógica pura (menos la lectura del archivo): se puede probar sin Android.
 */
object Rutinas {

    data class Paso(val json: String)
    data class Rutina(val clave: String, val titulo: String, val pasos: List<Paso>)

    /**
     * Lee el archivo de rutinas.
     *
     * Devuelve lista vacía si el archivo falta o está mal: quedarse sin rutinas es
     * molesto, pero no debe impedir usar la app.
     */
    fun leer(contenido: String?): List<Rutina> {
        if (contenido.isNullOrBlank()) return emptyList()
        return try {
            val raiz = JSONObject(contenido)
            raiz.keys().asSequence().mapNotNull { clave ->
                val obj = raiz.optJSONObject(clave) ?: return@mapNotNull null
                val pasosCrudos = obj.optJSONArray("pasos") ?: return@mapNotNull null
                val pasos = (0 until pasosCrudos.length()).mapNotNull { i ->
                    pasosCrudos.optJSONObject(i)?.let { Paso(it.toString()) }
                }
                if (pasos.isEmpty()) return@mapNotNull null
                Rutina(
                    clave = clave,
                    titulo = obj.optString("titulo", clave),
                    pasos = pasos
                )
            }.toList()
        } catch (e: Exception) {
            emptyList()
        }
    }

    /** El JSON de los pasos, que es lo que entiende el motor. */
    fun pasosComoJson(rutina: Rutina): String =
        "[" + rutina.pasos.joinToString(",") { it.json } + "]"

    /**
     * Busca una rutina por lo que dijo la persona: «preséntate», «celebra».
     * La coincidencia es por clave o por título, sin acentos ni mayúsculas.
     */
    fun buscar(rutinas: List<Rutina>, pedido: String): Rutina? {
        val buscado = SeleccionDeClips.normalizar(pedido)
        if (buscado.isBlank()) return null
        return rutinas.firstOrNull {
            SeleccionDeClips.normalizar(it.clave) == buscado ||
                SeleccionDeClips.normalizar(it.titulo) == buscado ||
                SeleccionDeClips.normalizar(it.clave).contains(buscado) ||
                SeleccionDeClips.normalizar(it.titulo).contains(buscado)
        }
    }
}
