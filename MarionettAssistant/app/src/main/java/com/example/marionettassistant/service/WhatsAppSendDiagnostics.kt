package com.example.marionettassistant.service

/**
 * Códigos de etapa del envío programado de WhatsApp.
 *
 * Se guardan en el registro privado de la programación para poder diagnosticar en el
 * propio teléfono **sin almacenar** el texto, el número, el título del chat ni ninguna
 * captura. Son códigos cortos y estables; la interfaz los traduce a una explicación
 * legible y los detalles técnicos nunca salen del dispositivo.
 */
object WhatsAppSendDiagnostics {

    // ── Etapas de avance ─────────────────────────────────────────────────────
    /** El worker se ejecutó y evaluó las condiciones previas. */
    const val WORKER_STARTED = "worker_started"
    /** Se pidió al sistema abrir WhatsApp con el texto preparado. */
    const val WA_OPEN_REQUESTED = "wa_open_requested"
    /** El servicio de Accesibilidad reclamó el despacho y empieza a validar. */
    const val SERVICE_CLAIMED = "service_claimed"
    /** Se localizó la ventana activa de WhatsApp. */
    const val ROOT_FOUND = "root_found"
    /** El título del chat coincide con el configurado. */
    const val TITLE_OK = "title_ok"
    /** El compositor contiene exactamente el texto programado. */
    const val TEXT_OK = "text_ok"
    /** Se reconoció el botón Enviar. */
    const val SEND_FOUND = "send_found"
    /** `ACTION_CLICK` devolvió true sobre Enviar (no es recibo de entrega). */
    const val CLICK_OK = "click_ok"

    // ── Motivos de no envío ──────────────────────────────────────────────────
    /** La pantalla estaba apagada o no interactiva. */
    const val SCREEN_OFF = "screen_off"
    /** El teléfono estaba bloqueado; no se puede interactuar con WhatsApp. */
    const val KEYGUARD_LOCKED = "keyguard_locked"
    /** La automatización está pausada o el servicio no figura habilitado. */
    const val ACCESSIBILITY_OFF = "accessibility_off"
    /** WhatsApp estándar no está instalado. */
    const val WHATSAPP_MISSING = "whatsapp_missing"
    /** No llegó ninguna reacción del servicio antes de expirar el plazo. */
    const val SERVICE_TIMEOUT = "service_timeout"
    /** El chat abierto no es el configurado. */
    const val TITLE_MISMATCH = "title_mismatch"
    /** El texto del compositor no coincide con el programado. */
    const val TEXT_MISMATCH = "text_mismatch"
    /** No se reconoció el botón Enviar en la versión instalada de WhatsApp. */
    const val SEND_NOT_FOUND = "send_not_found"
    /** Se encontró Enviar pero el clic no se pudo ejecutar. */
    const val CLICK_FAILED = "click_failed"
    /** El sistema impidió abrir WhatsApp desde segundo plano. */
    const val WA_OPEN_FAILED = "wa_open_failed"
    /** La persona canceló la programación durante el intento. */
    const val CANCELLED = "cancelled"

    /**
     * Etapas que demuestran que el servicio de Accesibilidad sí reaccionó: tanto los
     * avances como los fallos de validación que solo puede producir el servicio.
     */
    private val SERVICE_STAGES = setOf(
        SERVICE_CLAIMED,
        ROOT_FOUND,
        TITLE_OK,
        TEXT_OK,
        SEND_FOUND,
        CLICK_OK,
        TITLE_MISMATCH,
        TEXT_MISMATCH,
        SEND_NOT_FOUND,
        CLICK_FAILED
    )

    /** Etapas finales que no requieren intervención de la persona. */
    private val RESOLVED_STAGES = setOf(CLICK_OK, CANCELLED)

    /**
     * `true` si el servicio llegó a procesar el mensaje. Sirve para distinguir
     * «nadie atendió» de «se intentó y falló una comprobación».
     */
    fun reachedService(stage: String?): Boolean = stage != null && stage in SERVICE_STAGES

    /**
     * `true` si el intento terminó sin que el servicio llegara a reaccionar, que es el
     * síntoma típico de un servicio de Accesibilidad no vinculado (común en MIUI/HyperOS).
     */
    fun stalledBeforeService(stage: String?): Boolean =
        stage != null && stage !in SERVICE_STAGES && stage !in RESOLVED_STAGES

    /** `true` si la etapa describe un final correcto o una cancelación explícita. */
    fun isResolved(stage: String?): Boolean = stage != null && stage in RESOLVED_STAGES
}
