package com.example.marionettassistant.service

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * M9.1 — Las alarmas exactas NO sobreviven a un reinicio (WorkManager sí).
 * Tras `BOOT_COMPLETED` o `MY_PACKAGE_REPLACED` se re-arman desde lo que
 * haya pendiente en las prefs — solo lo futuro y aún activo.
 */
class AlarmaExactaBootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val accion = intent.action ?: return
        if (accion != Intent.ACTION_BOOT_COMPLETED &&
            accion != Intent.ACTION_MY_PACKAGE_REPLACED
        ) return

        val pendientes = AlarmaExactaReprogramacion.pendientes(
            tareas = LocalActionPrefs.tasks(context),
            rutinas = LocalActionPrefs.routines(context),
            mensajes = WhatsAppScheduledMessagePrefs.getAll(context),
            ahora = System.currentTimeMillis()
        )
        for (p in pendientes) {
            val clave = when (p.tipo) {
                LocalActionScheduler.KIND_TASK,
                LocalActionScheduler.KIND_ROUTINE ->
                    LocalActionScheduler.claveAlarma(p.tipo, p.id, p.enMillis)

                else -> WhatsAppScheduledMessageScheduler.uniqueWorkName(p.id)
            }
            AlarmaExacta.programar(context, clave, p.tipo, p.id, p.enMillis)
        }
    }
}
