package com.example.marionettassistant.worker

import android.app.KeyguardManager
import android.content.Context
import android.os.PowerManager
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import com.example.marionettassistant.service.ScheduledWhatsAppMessage
import com.example.marionettassistant.service.WhatsAppAccessibilityService
import com.example.marionettassistant.service.WhatsAppAutomationPrefs
import com.example.marionettassistant.service.WhatsAppScheduledMessageNotification
import com.example.marionettassistant.service.WhatsAppScheduledMessagePrefs
import com.example.marionettassistant.service.WhatsAppScheduledMessageScheduler
import com.example.marionettassistant.service.WhatsAppSendDiagnostics

/** WorkManager despierta una vez; WhatsApp y la Accesibilidad hacen el envío local de mejor esfuerzo. */
class WhatsAppScheduledMessageWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val id = inputData.getString(KEY_ID) ?: return Result.failure()
        val now = System.currentTimeMillis()
        var message = WhatsAppScheduledMessagePrefs.getById(applicationContext, id)
            ?: messageFromInput(now)
            ?: return Result.failure()

        if (message.status == WhatsAppScheduledMessagePrefs.STATUS_PENDING &&
            message.scheduledAtMillis > now
        ) return Result.retry()
        if (message.status == WhatsAppScheduledMessagePrefs.STATUS_SENT ||
            message.status == WhatsAppScheduledMessagePrefs.STATUS_CANCELLED ||
            message.status == WhatsAppScheduledMessagePrefs.STATUS_SENDING
        ) return Result.success()

        if (WhatsAppScheduledMessagePrefs.getById(applicationContext, id) == null) {
            if (!WhatsAppScheduledMessagePrefs.insert(applicationContext, message)) return Result.failure()
        }

        val acquired = WhatsAppScheduledMessagePrefs.acquireForWorker(applicationContext, id, now)
        if (!acquired) return Result.retry()
        message = WhatsAppScheduledMessagePrefs.getById(applicationContext, id) ?: return Result.failure()

        val hasAccess = WhatsAppAutomationPrefs.isEnabled(applicationContext) &&
            WhatsAppScheduledMessageScheduler.isAccessibilityServiceEnabled(applicationContext)
        val whatsappInstalled = WhatsAppScheduledMessageScheduler.isWhatsAppInstalled(applicationContext)
        val powerManager = applicationContext.getSystemService(Context.POWER_SERVICE) as? PowerManager
        val screenInteractive = powerManager?.isInteractive == true
        // isInteractive no dice si el teléfono está bloqueado; con bloqueo no se puede
        // interactuar con WhatsApp y la apertura desde segundo plano suele ser rechazada.
        val keyguard = applicationContext.getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
        val keyguardLocked = keyguard?.isKeyguardLocked == true
        // Motivo por el que no se intenta el envío automático; se guarda como diagnóstico.
        val motivoSinIntento = when {
            !hasAccess -> WhatsAppSendDiagnostics.ACCESSIBILITY_OFF
            !whatsappInstalled -> WhatsAppSendDiagnostics.WHATSAPP_MISSING
            !screenInteractive -> WhatsAppSendDiagnostics.SCREEN_OFF
            keyguardLocked -> WhatsAppSendDiagnostics.KEYGUARD_LOCKED
            else -> null
        }
        val autoAttempt = motivoSinIntento == null

        if (WhatsAppScheduledMessagePrefs.getById(applicationContext, id)?.status ==
            WhatsAppScheduledMessagePrefs.STATUS_CANCELLED
        ) return Result.success()
        WhatsAppScheduledMessageNotification.show(applicationContext, message, autoAttempt)

        if (!autoAttempt) {
            WhatsAppScheduledMessagePrefs.finish(
                applicationContext,
                id,
                WhatsAppScheduledMessagePrefs.STATUS_NEEDS_ATTENTION,
                motivoSinIntento
            )
            if (WhatsAppScheduledMessagePrefs.getById(applicationContext, id)?.status ==
                WhatsAppScheduledMessagePrefs.STATUS_CANCELLED
            ) WhatsAppScheduledMessageNotification.cancel(applicationContext, id)
            return Result.success()
        }

        if (!WhatsAppScheduledMessagePrefs.isActiveDispatch(applicationContext, id) ||
            WhatsAppScheduledMessagePrefs.getById(applicationContext, id)?.status ==
            WhatsAppScheduledMessagePrefs.STATUS_CANCELLED
        ) {
            WhatsAppScheduledMessageNotification.cancel(applicationContext, id)
            return Result.success()
        }
        return try {
            WhatsAppScheduledMessagePrefs.recordStage(
                applicationContext,
                id,
                WhatsAppSendDiagnostics.WORKER_STARTED
            )
            applicationContext.startActivity(
                WhatsAppScheduledMessageScheduler.createWhatsAppIntent(message)
            )
            // La apertura se solicitó; que el sistema la ejecute o la bloquee se deduce
            // después, cuando el servicio registre (o no) las etapas siguientes.
            WhatsAppScheduledMessagePrefs.recordStage(
                applicationContext,
                id,
                WhatsAppSendDiagnostics.WA_OPEN_REQUESTED
            )
            WhatsAppAccessibilityService.instancia?.procesarProgramadoPendiente()
            Result.success()
        } catch (_: Exception) {
            WhatsAppScheduledMessagePrefs.finish(
                applicationContext,
                id,
                WhatsAppScheduledMessagePrefs.STATUS_NEEDS_ATTENTION,
                WhatsAppSendDiagnostics.WA_OPEN_FAILED
            )
            Result.success()
        }
    }

    private fun messageFromInput(now: Long): ScheduledWhatsAppMessage? {
        val id = inputData.getString(KEY_ID)?.takeIf { it.isNotBlank() } ?: return null
        val phone = inputData.getString(KEY_PHONE)?.takeIf { it.isNotBlank() } ?: return null
        val title = inputData.getString(KEY_TITLE)?.takeIf { it.isNotBlank() } ?: return null
        val text = inputData.getString(KEY_TEXT)?.takeIf { it.isNotBlank() } ?: return null
        val scheduledAt = inputData.getLong(KEY_SCHEDULED_AT, -1L).takeIf { it > 0L } ?: return null
        val createdAt = inputData.getLong(KEY_CREATED_AT, now)
        return ScheduledWhatsAppMessage(
            id = id,
            phoneNumber = phone,
            expectedChatTitle = title,
            messageText = text,
            scheduledAtMillis = scheduledAt,
            createdAtMillis = createdAt
        )
    }

    companion object {
        const val KEY_ID = "scheduled_whatsapp_id"
        const val KEY_PHONE = "scheduled_whatsapp_phone"
        const val KEY_TITLE = "scheduled_whatsapp_title"
        const val KEY_TEXT = "scheduled_whatsapp_text"
        const val KEY_SCHEDULED_AT = "scheduled_whatsapp_at"
        const val KEY_CREATED_AT = "scheduled_whatsapp_created_at"
    }
}
