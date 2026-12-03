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
        when (tipo) {
            LocalActionScheduler.KIND_TASK,
            LocalActionScheduler.KIND_ROUTINE ->
                LocalActionScheduler.reencolarYa(context, tipo, id, runAt)

            AlarmaExacta.TIPO_WHATSAPP ->
                WhatsAppScheduledMessageScheduler.reencolarYa(context, id)
        }
    }
}
