package com.example.marionettassistant.service

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import com.example.marionettassistant.R
import com.example.marionettassistant.ui.chat.ChatActivity

object LocalActionNotification {
    private const val CHANNEL_ID = "marionett_local_actions"
    private const val CHANNEL_NAME = "Recordatorios y rutinas locales"
    // v1.64.6 — canal propio para alarmas: IMPORTANCE_HIGH + sonido de
    // ALARMA (a volumen de alarma) + vibración. Canal nuevo porque
    // Android no deja cambiar el sonido de un canal ya creado.
    private const val ALARM_CHANNEL_ID = "marionett_alarmas"
    private const val ALARM_CHANNEL_NAME = "Alarmas de Marionett"
    private const val ALARM_PREFIX = "Alarma de Marionett"
    const val EXTRA_OPEN_ACTION_CENTER = "open_local_action_center"

    fun showTask(context: Context, task: LocalActionTask) {
        val esAlarma = task.title.startsWith(ALARM_PREFIX)
        show(
            context = context,
            kind = LocalActionScheduler.KIND_TASK,
            id = task.id,
            title = if (esAlarma) ALARM_PREFIX else "Recordatorio local",
            text = task.title,
            alarma = esAlarma
        )
    }

    fun showRoutine(context: Context, routine: LocalActionRoutine) {
        show(
            context = context,
            kind = LocalActionScheduler.KIND_ROUTINE,
            id = routine.id,
            title = "Rutina de Marionett",
            // G13 — el ritual suena en SU voz, no como boletín de sistema.
            text = "«${routine.title}» — ya es hora. No es que lo haya esperado ni nada."
        )
    }

    fun cancel(context: Context, kind: String, id: String) {
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        manager.cancel(notificationId(kind, id))
    }

    private fun show(
        context: Context,
        kind: String,
        id: String,
        title: String,
        text: String,
        alarma: Boolean = false
    ) {
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            if (alarma) {
                manager.createNotificationChannel(
                    NotificationChannel(
                        ALARM_CHANNEL_ID,
                        ALARM_CHANNEL_NAME,
                        NotificationManager.IMPORTANCE_HIGH
                    ).apply {
                        description = "Alarmas programadas por voz; suenan a la hora exacta."
                        val sonido = android.media.RingtoneManager
                            .getDefaultUri(android.media.RingtoneManager.TYPE_ALARM)
                            ?: android.media.RingtoneManager
                                .getDefaultUri(android.media.RingtoneManager.TYPE_NOTIFICATION)
                        val attrs = android.media.AudioAttributes.Builder()
                            .setUsage(android.media.AudioAttributes.USAGE_ALARM)
                            .setContentType(android.media.AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build()
                        setSound(sonido, attrs)
                        enableVibration(true)
                        vibrationPattern = longArrayOf(0, 400, 200, 400, 200, 400)
                        setShowBadge(true)
                    }
                )
            } else {
                manager.createNotificationChannel(
                    NotificationChannel(
                        CHANNEL_ID,
                        CHANNEL_NAME,
                        NotificationManager.IMPORTANCE_DEFAULT
                    ).apply {
                        description = "Avisos locales; WorkManager puede retrasarlos."
                        setShowBadge(true)
                    }
                )
            }
        }
        val intent = Intent(context, ChatActivity::class.java).apply {
            putExtra(EXTRA_OPEN_ACTION_CENTER, true)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        }
        val pending = PendingIntent.getActivity(
            context,
            notificationId(kind, id),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val notification = NotificationCompat.Builder(
            context,
            if (alarma) ALARM_CHANNEL_ID else CHANNEL_ID
        )
            .setSmallIcon(R.drawable.ic_proactive_marionett)
            .setColor(android.graphics.Color.rgb(123, 14, 38))
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(NotificationCompat.BigTextStyle().bigText(text))
            .setCategory(
                if (alarma) NotificationCompat.CATEGORY_ALARM
                else NotificationCompat.CATEGORY_REMINDER
            )
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setOnlyAlertOnce(false)
            .setAutoCancel(true)
            .setContentIntent(pending)
            .build()
        runCatching { manager.notify(notificationId(kind, id), notification) }
    }

    private fun notificationId(kind: String, id: String): Int =
        ("$kind:$id".hashCode() and 0x7FFFFFFF).coerceAtLeast(1)
}
