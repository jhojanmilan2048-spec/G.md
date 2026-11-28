package com.example.marionettassistant.service

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.IBinder
import androidx.core.app.NotificationCompat
import com.example.marionettassistant.AppDatabase
import com.example.marionettassistant.domain.model.PatienceLevel
import com.example.marionettassistant.ui.chat.ChatActivity
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.isActive

/**
 * MarionettService.kt
 * ─────────────────────────────────────────────────────────────────────────────
 * Foreground Service que mantiene a Marionett "viva" aunque la app esté cerrada.
 * - Muestra una notificación persistente con el estado de Marionett.
 * - Monitorea el tiempo sin interacción.
 * - Mantiene una notificación persistente mientras el servicio está activo.
 */
class MarionettService : Service() {

    companion object {
        const val CHANNEL_ID      = "marionett_service"
        const val CHANNEL_NAME    = "Marionett está activa"
        const val NOTIFICATION_ID = 1000

        const val ACTION_START = "ACTION_START"
        const val ACTION_STOP  = "ACTION_STOP"

        /**
         * Inicia el Foreground Service.
         */
        fun start(context: Context) {
            val intent = Intent(context, MarionettService::class.java).apply {
                action = ACTION_START
            }
            context.startForegroundService(intent)
        }

        /**
         * Detiene el Foreground Service.
         */
        fun stop(context: Context) {
            context.stopService(Intent(context, MarionettService::class.java))
        }
    }

    // ─── Coroutine scope del servicio ─────────────────────────────────────────
    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var monitoringJob: Job? = null

    // ─── Lifecycle ────────────────────────────────────────────────────────────

    override fun onCreate() {
        super.onCreate()
        crearCanal()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            detener()
            return START_NOT_STICKY
        }

        // Si Android recrea el servicio con intent nulo, vuelve a foreground
        // antes de iniciar cualquier trabajo.
        iniciar()
        return START_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? = null // No es un bound service

    override fun onDestroy() {
        monitoringJob?.cancel()
        serviceScope.cancel()
        stopForeground(STOP_FOREGROUND_REMOVE)
        super.onDestroy()
    }

    // ─── Lógica principal ─────────────────────────────────────────────────────

    private fun iniciar() {
        // Mostrar la notificación requerida para el foreground service.
        startForeground(NOTIFICATION_ID, crearNotificacionPersistente())

        // ACTION_START puede recibirse varias veces; mantener un único monitor.
        if (monitoringJob?.isActive != true) {
            monitoringJob = serviceScope.launch {
                while (isActive) {
                    actualizarNotificacionEstado()
                    delay(5 * 60 * 1000L)
                }
            }
        }
    }

    private fun detener() {
        monitoringJob?.cancel()
        monitoringJob = null
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    // ─── Notificación persistente ─────────────────────────────────────────────

    private fun crearNotificacionPersistente(): Notification {
        val intent = Intent(this, ChatActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK
        }

        val pendingIntent = PendingIntent.getActivity(
            this,
            0,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle("Marionett")
            .setContentText("Hmph... estoy aquí si me necesitas.")
            .setPriority(NotificationCompat.PRIORITY_LOW) // Baja prioridad = discreta
            .setContentIntent(pendingIntent)
            .setOngoing(true) // No se puede deslizar para cerrar
            .build()
    }

    /**
     * Actualiza el texto de la notificación persistente
     * según el nivel de paciencia actual.
     */
    private suspend fun actualizarNotificacionEstado() {
        try {
            val database        = AppDatabase.getDatabase(this)
            val conversationDao = database.conversationDao()
            val metadata        = conversationDao.getMetadataSync() ?: return

            val transcurrido = System.currentTimeMillis() - metadata.lastInteractionTimestamp
            val nivel        = PatienceLevel.fromTimeSinceLastInteraction(transcurrido)

            val textoEstado = when (nivel) {
                PatienceLevel.PATIENT      -> "Hmph... estoy aquí si me necesitas."
                PatienceLevel.ANNOYED      -> "Llevas un rato sin hablarme. No me importa."
                PatienceLevel.ANGRY        -> "¡Mucho tiempo sin hablar! ¡Baka!"
                PatienceLevel.TSUNDERE_MAX -> "...No diré nada. Baka."
            }

            // Actualizar notificación
            val notificationManager = getSystemService(
                Context.NOTIFICATION_SERVICE
            ) as NotificationManager

            val intent = Intent(this, ChatActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK
            }

            val pendingIntent = PendingIntent.getActivity(
                this,
                0,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            val notification = NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.ic_dialog_info)
                .setContentTitle("Marionett")
                .setContentText(textoEstado)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setContentIntent(pendingIntent)
                .setOngoing(true)
                .build()

            notificationManager.notify(NOTIFICATION_ID, notification)

        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    // ─── Canal de notificación ────────────────────────────────────────────────

    private fun crearCanal() {
        val channel = NotificationChannel(
            CHANNEL_ID,
            CHANNEL_NAME,
            NotificationManager.IMPORTANCE_LOW // Discreta, sin sonido
        ).apply {
            description = "Marionett está activa en segundo plano"
        }

        val notificationManager = getSystemService(
            Context.NOTIFICATION_SERVICE
        ) as NotificationManager

        notificationManager.createNotificationChannel(channel)
    }
}