package com.example.marionettassistant.service

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.graphics.Color
import android.os.Build
import androidx.core.app.NotificationCompat
import com.example.marionettassistant.R
import com.example.marionettassistant.ui.chat.ChatActivity

object WhatsAppScheduledMessageNotification {
    private const val CHANNEL_ID = "whatsapp_scheduled_messages"
    private const val CHANNEL_NAME = "Mensajes de WhatsApp programados"

    fun show(context: Context, message: ScheduledWhatsAppMessage, autoAttempt: Boolean) {
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            ?: return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            manager.createNotificationChannel(
                NotificationChannel(
                    CHANNEL_ID,
                    CHANNEL_NAME,
                    NotificationManager.IMPORTANCE_DEFAULT
                ).apply {
                    description = "Avisos locales para mensajes de WhatsApp programados"
                    setShowBadge(true)
                }
            )
        }

        val whatsappInstalled = WhatsAppScheduledMessageScheduler.isWhatsAppInstalled(context)
        val targetIntent = if (whatsappInstalled) {
            WhatsAppScheduledMessageScheduler.createWhatsAppIntent(message)
        } else {
            android.content.Intent(context, ChatActivity::class.java)
                .addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        val pendingIntent = PendingIntent.getActivity(
            context,
            message.id.hashCode(),
            targetIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val details = when {
            !whatsappInstalled -> "WhatsApp no está instalado. Reinstálalo o gestiona la programación en Marionett."
            autoAttempt -> "Marionett intentará abrir WhatsApp. Si Android lo impide, toca para revisar el mensaje."
            else -> "Toca para abrir WhatsApp con el mensaje listo y enviarlo manualmente."
        }
        val notification = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_proactive_marionett)
            .setColor(Color.rgb(123, 14, 38))
            .setContentTitle("Mensaje programado")
            .setContentText(details)
            .setStyle(NotificationCompat.BigTextStyle().bigText(details))
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setOnlyAlertOnce(true)
            .setAutoCancel(false)
            .setContentIntent(pendingIntent)
            .build()
        runCatching { manager.notify(notificationId(message.id), notification) }
    }

    fun cancel(context: Context, id: String) {
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        manager.cancel(notificationId(id))
    }

    private fun notificationId(id: String): Int = (id.hashCode() and 0x7FFFFFFF).coerceAtLeast(1)
}
