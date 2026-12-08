package com.example.marionettassistant.worker

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import com.example.marionettassistant.service.LocalActionNotification
import com.example.marionettassistant.service.LocalActionPrefs
import com.example.marionettassistant.service.LocalActionScheduler
import com.example.marionettassistant.service.LocalActionTime

/** Recordatorios locales; con alarma exacta cuando está permitida (M9.1) y WorkManager como red de seguridad. */
class LocalActionReminderWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val kind = inputData.getString(KEY_KIND) ?: return Result.failure()
        val id = inputData.getString(KEY_ID) ?: return Result.failure()
        val scheduledAt = inputData.getLong(KEY_RUN_AT, -1L)
        val now = System.currentTimeMillis()
        if (scheduledAt <= 0L) return Result.failure()
        if (scheduledAt > now) return Result.retry()

        return when (kind) {
            LocalActionScheduler.KIND_TASK -> {
                val task = LocalActionPrefs.task(applicationContext, id)
                    ?: return Result.success()
                if (task.status != LocalActionPrefs.TASK_PENDING) return Result.success()
                LocalActionNotification.showTask(applicationContext, task)
                LocalActionPrefs.setTaskStatus(
                    applicationContext,
                    id,
                    LocalActionPrefs.TASK_NOTIFIED
                )
                Result.success()
            }
            LocalActionScheduler.KIND_ROUTINE -> {
                val routine = LocalActionPrefs.routine(applicationContext, id)
                    ?: return Result.success()
                if (!routine.enabled) return Result.success()
                if (routine.nextAtMillis != scheduledAt) {
                    if (routine.nextAtMillis > now) {
                        return try {
                            LocalActionScheduler.enqueueRoutineOccurrence(
                                applicationContext,
                                id,
                                routine.nextAtMillis
                            )
                            Result.success()
                        } catch (_: Exception) {
                            Result.retry()
                        }
                    }
                    return Result.retry()
                }
                if (routine.nextAtMillis > now) return Result.retry()
                LocalActionNotification.showRoutine(applicationContext, routine)
                // G13 — el ritual cumplido es un hecho de su vida: al diario.
                com.example.marionettassistant.data.local.DiarioStore.agregar(
                    applicationContext, "ritual", "Ritual semanal: ${routine.title}"
                )
                val nextAt = LocalActionTime.nextRoutineOccurrence(
                    nowMillis = now,
                    hourOfDay = routine.hourOfDay,
                    minute = routine.minute,
                    daysMask = routine.daysMask
                ) ?: return Result.failure()
                if (LocalActionPrefs.updateRoutineNextAt(applicationContext, id, nextAt)) {
                    try {
                        LocalActionScheduler.enqueueRoutineOccurrence(applicationContext, id, nextAt)
                    } catch (_: Exception) {
                        return Result.retry()
                    }
                }
                Result.success()
            }
            else -> Result.failure()
        }
    }

    companion object {
        const val KEY_KIND = "local_action_kind"
        const val KEY_ID = "local_action_id"
        const val KEY_RUN_AT = "local_action_run_at"
    }
}
