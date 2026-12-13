package com.example.marionettassistant.domain.dispositivos

import org.json.JSONObject

/**
 * M18-bis — espejo del panel de dispositivos (G15) en Kotlin.
 *
 * El HTML empuja su estado real con `AndroidBridge.onDispositivos(json)`
 * (el JSON de `Disp.resumen()`), y la voz lo consulta de forma SÍNCRONA
 * desde ChatViewModel antes de responder. Determinista: solo estado en
 * memoria, sin azar, sin inventar — si nunca llegó el JSON, no hay nada.
 */
object DispositivosEspejo {

    data class Dispositivo(
        val id: String,
        val nombre: String,
        val tipo: String,
        val on: Boolean,
        val nivel: Int?
    )

    @Volatile
    var conectado: Boolean = false
        private set

    @Volatile
    var demo: Boolean = true
        private set

    @Volatile
    var dispositivos: List<Dispositivo> = emptyList()
        private set

    /** Último cambio de estado recibido (epoch ms) — para depurar en logs. */
    @Volatile
    var ultimaActualizacion: Long = 0L
        private set

    /** Actualiza el espejo con el JSON de `Disp.resumen()`. JSON roto → se queda el último estado bueno. */
    fun actualizar(json: String) {
        try {
            val o = JSONObject(json)
            conectado = o.optBoolean("conectado", false)
            demo = o.optBoolean("demo", false)
            val arr = o.optJSONArray("dispositivos") ?: return
            val lista = ArrayList<Dispositivo>(arr.length())
            for (i in 0 until arr.length()) {
                val d = arr.optJSONObject(i) ?: continue
                val id = d.optString("id")
                if (id.isEmpty()) continue
                lista.add(
                    Dispositivo(
                        id = id,
                        nombre = d.optString("nombre", id),
                        tipo = d.optString("tipo", "otro"),
                        on = d.optBoolean("on", false),
                        nivel = if (d.has("nivel") && !d.isNull("nivel")) d.optInt("nivel") else null
                    )
                )
            }
            dispositivos = lista
            ultimaActualizacion = System.currentTimeMillis()
        } catch (e: Exception) {
            // Nunca inventa estado: conserva el último espejo válido.
        }
    }

    /** Corte limpio para la VM (nada de referencias mutables). */
    fun resumen(): Map<String, Any?> = mapOf(
        "conectado" to conectado,
        "demo" to demo,
        "dispositivos" to dispositivos
    )
}
