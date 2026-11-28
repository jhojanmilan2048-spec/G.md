package com.example.marionettassistant.domain.avisos

/**
 * Decide si una notificación del sistema merece una reacción del avatar y de qué tipo (F5).
 *
 * **La regla de oro: aquí no entra texto.** Se clasifica por el paquete de la app y la
 * categoría declarada de la notificación, nada más. Lo que diga el mensaje de quien sea no
 * se lee, no se guarda y no viaja al motor: el avatar reacciona a que *pasó algo*, no a *qué*.
 *
 * La segunda regla es no ser pesado: una reacción cada 3 segundos como mucho. Entre el
 * aluvión de un grupo de WhatsApp y la batería, gana la batería.
 */
object ReaccionAvisos {

    /** Milisegundos mínimos entre dos reacciones. */
    const val SILENCIO_MS = 3000L

    enum class Tipo(val clave: String) {
        MENSAJE("mensaje"),
        LLAMADA("llamada"),
        CARGA("carga"),
        OTRO("otro")
    }

    /** Apps de mensajes: la lista corta de lo que la gente usa de verdad. */
    private val MENSAJERIA = setOf(
        "com.whatsapp", "org.telegram.messenger", "org.thoughtcrime.securesms",
        "com.google.android.apps.messaging", "com.facebook.orca", "com.instagram.android",
        "com.discord", "jp.naver.line.android"
    )

    private val CORREO = setOf(
        "com.google.android.gm", "com.microsoft.office.outlook", "me.proton.android.mail"
    )

    /** Paquetes que no merecen reacción jamás: el propio sistema y lo que ya se escucha. */
    private val IGNORADOS_PREFIJO = listOf(
        "com.android.systemui", "android", "com.example.marionettassistant"
    )

    /**
     * Clasifica una notificación por paquete y categoría ([android.app.Notification.category],
     * puede ser null). Devuelve `null` cuando no hay que reaccionar: es la respuesta más
     * frecuente y la más importante.
     */
    fun clasificar(paquete: String?, categoria: String?): Tipo? {
        val pkg = paquete?.trim()?.lowercase() ?: return null
        if (pkg.isEmpty()) return null
        if (IGNORADOS_PREFIJO.any { pkg == it || pkg.startsWith("$it.") }) return null

        // La categoría declarada manda sobre el paquete: una llamada de WhatsApp
        // es una llamada, no un mensaje.
        when (categoria) {
            "call" -> return Tipo.LLAMADA
            "msg" -> return Tipo.MENSAJE
            "email" -> return Tipo.MENSAJE
            "progress" -> return null        // barras de progreso: ruido
            "transport" -> return null       // la música ya tiene su propio camino
            "service", "sys" -> return null
        }

        return when {
            pkg in MENSAJERIA -> Tipo.MENSAJE
            pkg in CORREO -> Tipo.MENSAJE
            pkg.contains("dialer") || pkg.contains("telecom") -> Tipo.LLAMADA
            categoria == "status" -> Tipo.CARGA
            // Sin categoría y sin paquete conocido: mejor quieto. Reaccionar a todo
            // convierte el gesto en tic.
            else -> null
        }
    }

    /**
     * Limitador puro: con la marca de la última reacción y el ahora, dice si toca.
     * El reloj se pasa de fuera para poder probarlo sin esperar de verdad.
     */
    fun permitida(ultimaMs: Long, ahoraMs: Long): Boolean =
        ahoraMs - ultimaMs >= SILENCIO_MS
}
