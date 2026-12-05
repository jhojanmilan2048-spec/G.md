package com.example.marionettassistant.service

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * M9.1 — La alarma exacta disparó: reencola la MISMA obra de WorkManager
 * ya (expedida), que es quien ejecuta el worker con todas sus guardas.
 * Solo recibe `tipo/id/runAt`; ningún dato privado viaja por la intención.
 */
class AlarmaExactaReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val tipo = intent.getStringExtra(AlarmaExacta.EXTRA_TIPO) ?: return
        val id = intent.getStringExtra(AlarmaExacta.EXTRA_ID) ?: return
        val runAt = intent.getLongExtra(AlarmaExacta.EXTRA_RUN_AT, -1L)
        if (id.isBlank() || runAt <= 0L) return
        com.example.marionettassistant.data.local.DiarioStore.agregar(
            context, "alarma", "Sonó una alarma programada"
        )
        when (tipo) {
            LocalActionScheduler.KIND_TASK,
            LocalActionScheduler.KIND_ROUTINE ->
                LocalActionScheduler.reencolarYa(context, tipo, id, runAt)

            AlarmaExacta.TIPO_WHATSAPP -> {
                abrirWhatsAppPendiente(context, id)
                WhatsAppScheduledMessageScheduler.reencolarYa(context, id)
            }
        }
    }

    /**
     * v1.64.8 — Dentro de la ventana que Android concede al disparar una
     * `setAlarmClock`, se reclama el mensaje y se abre el chat YA, con el
     * texto preparado, sin esperar la cola de WorkManager (esa espera era
     * el retraso de 5–10 minutos). Si algo falla, la obra expedida de
     * `reencolarYa` sigue siendo la red de seguridad.
     */
    private fun abrirWhatsAppPendiente(context: Context, id: String) {
        try {
            val mensaje = WhatsAppScheduledMessagePrefs.getById(context, id) ?: return
            if (mensaje.status != WhatsAppScheduledMessagePrefs.STATUS_PENDING) return
            val ahora = System.currentTimeMillis()
            if (!WhatsAppScheduledMessagePrefs.acquireForWorker(context, id, ahora)) return
            context.startActivity(WhatsAppScheduledMessageScheduler.createWhatsAppIntent(mensaje))
            // v1.64.11 — verificación directa: con la pantalla apagada no
            // llegan eventos y el envío esperaba el toque de la persona.
            WhatsAppAccessibilityService.instancia?.procesarProgramadoPendiente()
        } catch (_: Exception) {
            // la red de seguridad (worker expedido) se encarga
        }
    }
}
