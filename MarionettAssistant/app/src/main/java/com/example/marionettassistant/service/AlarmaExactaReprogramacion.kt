package com.example.marionettassistant.service

/**
 * M9.1 — Qué hay que re-armar tras un reinicio: reglas puras sobre las
 * listas de prefs, sin Android, para poder testear en JVM.
 *
 * Solo interesa lo **futuro** y **aún activo**: tareas en PENDING,
 * rutinas habilitadas con su próxima ocurrencia y mensajes en PENDING.
 * El orden es cronológico (determinista, sin azar).
 */
object AlarmaExactaReprogramacion {

    data class Pendiente(val tipo: String, val id: String, val enMillis: Long)

    fun pendientes(
        tareas: List<LocalActionTask>,
        rutinas: List<LocalActionRoutine>,
        mensajes: List<ScheduledWhatsAppMessage>,
        ahora: Long
    ): List<Pendiente> {
        val salida = mutableListOf<Pendiente>()
        for (t in tareas) {
            if (t.status == LocalActionPrefs.TASK_PENDING && t.dueAtMillis > ahora) {
                salida += Pendiente(LocalActionScheduler.KIND_TASK, t.id, t.dueAtMillis)
            }
        }
        for (r in rutinas) {
            if (r.enabled && r.nextAtMillis > ahora) {
                salida += Pendiente(LocalActionScheduler.KIND_ROUTINE, r.id, r.nextAtMillis)
            }
        }
        for (m in mensajes) {
            if (m.status == WhatsAppScheduledMessagePrefs.STATUS_PENDING && m.scheduledAtMillis > ahora) {
                salida += Pendiente(AlarmaExacta.TIPO_WHATSAPP, m.id, m.scheduledAtMillis)
            }
        }
        return salida.sortedBy { it.enMillis }
    }
}
