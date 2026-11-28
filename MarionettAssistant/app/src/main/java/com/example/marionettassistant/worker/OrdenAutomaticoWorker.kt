package com.example.marionettassistant.worker

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import androidx.core.app.NotificationCompat
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.example.marionettassistant.R
import com.example.marionettassistant.data.local.orden.OrdenadorDeArchivos
import java.util.concurrent.TimeUnit

/**
 * El orden automático de archivos (1.29): una pasada diaria, solo si el
 * usuario lo activó Y el permiso de archivos sigue vivo. Cada pasada también
 * purga la papelera (>30 días), que es donde ocurre la única eliminación
 * real de todo el sistema.
 *
 * Con batería no baja: se exige `requiresBatteryNotLow`. El renombrado con
 * Gemma respeta el interruptor del usuario y su tope por pasada.
 */
class OrdenAutomaticoWorker(
    context: Context,
    params: WorkerParameters
) : CoroutineWorker(context, params) {

    override suspend fun doWork(): Result {
        val ordenador = OrdenadorDeArchivos(applicationContext)
        if (!ordenador.ordenAutomatico) return Result.success()
        if (!OrdenadorDeArchivos.tienePermiso()) return Result.success()

        val informe = runCatching { ordenador.ordenarAhora() }.getOrNull()
            ?: return Result.retry()

        // Aviso discreto solo si hubo trabajo de verdad.
        if (informe.hechas > 0 || informe.purgadosDePapelera > 0) {
            notificar(ordenador.resumenLegible(informe))
        }
        return Result.success()
    }

    private fun notificar(texto: String) {
        val manager = applicationContext
            .getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        manager.createNotificationChannel(
            NotificationChannel(
                CANAL, applicationContext.getString(R.string.orden_canal_nombre),
                NotificationManager.IMPORTANCE_LOW
            )
        )
        val notificacion = NotificationCompat.Builder(applicationContext, CANAL)
            .setSmallIcon(R.drawable.ic_route)
            .setContentTitle(applicationContext.getString(R.string.orden_notif_titulo))
            .setContentText(texto)
            .setStyle(NotificationCompat.BigTextStyle().bigText(texto))
            .setAutoCancel(true)
            .build()
        runCatching { manager.notify(ID_NOTIFICACION, notificacion) }
    }

    companion object {
        private const val WORK_NAME = "orden_automatico_archivos"
        private const val CANAL = "orden_archivos"
        private const val ID_NOTIFICACION = 4729

        /** Programa (o reprograma) la pasada diaria. Idempotente. */
        fun programar(context: Context) {
            val constraints = Constraints.Builder()
                .setRequiresBatteryNotLow(true)
                .build()
            val request = PeriodicWorkRequestBuilder<OrdenAutomaticoWorker>(24, TimeUnit.HOURS)
                .setConstraints(constraints)
                .setInitialDelay(6, TimeUnit.HOURS)
                .build()
            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                WORK_NAME, ExistingPeriodicWorkPolicy.UPDATE, request
            )
        }

        fun cancelar(context: Context) {
            WorkManager.getInstance(context).cancelUniqueWork(WORK_NAME)
        }
    }
}
