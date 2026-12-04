package com.example.marionettassistant.service

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.work.BackoffPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.OutOfQuotaPolicy
import androidx.work.WorkManager
import androidx.work.workDataOf
import com.example.marionettassistant.worker.WhatsAppScheduledMessageWorker
import java.util.concurrent.TimeUnit

object WhatsAppScheduledMessageScheduler {
    const val TAG = "whatsapp_scheduled_message"
    private const val WORK_PREFIX = "whatsapp-scheduled-"

    fun schedule(context: Context, message: ScheduledWhatsAppMessage): Boolean {
        if (!WhatsAppScheduledMessagePrefs.insert(context, message)) return false
        return try {
            val delay = (message.scheduledAtMillis - System.currentTimeMillis()).coerceAtLeast(0L)
            val request = OneTimeWorkRequestBuilder<WhatsAppScheduledMessageWorker>()
                .setInputData(
                    workDataOf(
                        WhatsAppScheduledMessageWorker.KEY_ID to message.id,
                        WhatsAppScheduledMessageWorker.KEY_PHONE to message.phoneNumber,
                        WhatsAppScheduledMessageWorker.KEY_TITLE to message.expectedChatTitle,
                        WhatsAppScheduledMessageWorker.KEY_TEXT to message.messageText,
                        WhatsAppScheduledMessageWorker.KEY_SCHEDULED_AT to message.scheduledAtMillis,
                        WhatsAppScheduledMessageWorker.KEY_CREATED_AT to message.createdAtMillis
                    )
                )
                .setInitialDelay(delay, TimeUnit.MILLISECONDS)
                .setBackoffCriteria(BackoffPolicy.LINEAR, 30, TimeUnit.SECONDS)
                .addTag(TAG)
                .build()
            WorkManager.getInstance(context.applicationContext).enqueueUniqueWork(
                uniqueWorkName(message.id),
                ExistingWorkPolicy.KEEP,
                request
            )
            // M9.1: alarma exacta encima (si está permitida); WM como red de seguridad.
            AlarmaExacta.programar(
                context, uniqueWorkName(message.id),
                AlarmaExacta.TIPO_WHATSAPP, message.id, message.scheduledAtMillis
            )
            true
        } catch (_: Exception) {
            WhatsAppScheduledMessagePrefs.cancel(context, message.id)
            false
        }
    }

    fun cancel(context: Context, id: String): Boolean {
        val cancelled = WhatsAppScheduledMessagePrefs.cancel(context, id)
        cancelWork(context, id)
        WhatsAppScheduledMessageNotification.cancel(context, id)
        return cancelled
    }

    fun cancelWork(context: Context, id: String) {
        WorkManager.getInstance(context.applicationContext).cancelUniqueWork(uniqueWorkName(id))
        AlarmaExacta.cancelar(context, uniqueWorkName(id))
    }

    /**
     * M9.1 — La alarma exacta disparó: reencola la MISMA obra YA, expedida.
     * Si el mensaje ya salió o se canceló, no hace nada (guarda de estado).
     */
    fun reencolarYa(context: Context, id: String) {
        try {
            val message = WhatsAppScheduledMessagePrefs.getById(context, id) ?: return
            if (message.status != WhatsAppScheduledMessagePrefs.STATUS_PENDING) return
            val request = OneTimeWorkRequestBuilder<WhatsAppScheduledMessageWorker>()
                .setInputData(
                    workDataOf(
                        WhatsAppScheduledMessageWorker.KEY_ID to message.id,
                        WhatsAppScheduledMessageWorker.KEY_PHONE to message.phoneNumber,
                        WhatsAppScheduledMessageWorker.KEY_TITLE to message.expectedChatTitle,
                        WhatsAppScheduledMessageWorker.KEY_TEXT to message.messageText,
                        WhatsAppScheduledMessageWorker.KEY_SCHEDULED_AT to message.scheduledAtMillis,
                        WhatsAppScheduledMessageWorker.KEY_CREATED_AT to message.createdAtMillis
                    )
                )
                .setExpedited(OutOfQuotaPolicy.RUN_AS_NON_EXPEDITED_WORK_REQUEST)
                .addTag(TAG)
                .build()
            WorkManager.getInstance(context.applicationContext).enqueueUniqueWork(
                uniqueWorkName(id),
                ExistingWorkPolicy.REPLACE,
                request
            )
        } catch (_: Exception) {
            // la obra original de WorkManager sigue en pie
        }
    }

    fun uniqueWorkName(id: String): String = "$WORK_PREFIX$id"

    fun createWhatsAppIntent(message: ScheduledWhatsAppMessage): Intent {
        val uri = Uri.parse(
            "https://wa.me/${message.phoneNumber}?text=${Uri.encode(message.messageText)}"
        )
        return Intent(Intent.ACTION_VIEW, uri).apply {
            setPackage(WhatsAppAccessibilityService.WHATSAPP_PACKAGE)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        // NOTA v1.64.9: Intent.FLAG_TURN_SCREEN_ON NO existe (el flag de
        // encendido vive en WindowManager.LayoutParams y solo aplica a la
        // ventana propia). Con la ventana que concede setAlarmClock el chat
        // se abre aunque la pantalla esté apagada; si la verificación espera
        // render, completa sola en cuanto se despierte la pantalla.
        }
    }

    fun isWhatsAppInstalled(context: Context): Boolean =
        context.packageManager.getLaunchIntentForPackage(WhatsAppAccessibilityService.WHATSAPP_PACKAGE) != null

    fun isAccessibilityServiceEnabled(context: Context): Boolean {
        val component = ComponentName(context, WhatsAppAccessibilityService::class.java)
        val enabled = Settings.Secure.getString(
            context.contentResolver,
            Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
        ) ?: return false
        return enabled.split(':').any { raw ->
            raw.equals(component.flattenToString(), ignoreCase = true) ||
                ComponentName.unflattenFromString(raw) == component
        }
    }
}
