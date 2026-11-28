package com.example.marionettassistant.service

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.workDataOf
import com.example.marionettassistant.worker.LocalActionReminderWorker
import java.util.concurrent.TimeUnit

object LocalActionScheduler {
    const val KIND_TASK = "TASK"
    const val KIND_ROUTINE = "ROUTINE"
    private const val TASK_WORK_PREFIX = "marionett-local-task-"
    private const val ROUTINE_WORK_PREFIX = "marionett-local-routine-"
    private const val ROUTINE_TAG_PREFIX = "marionett-local-routine-tag-"

    fun scheduleTask(context: Context, task: LocalActionTask): Boolean {
        if (!LocalActionPrefs.insertTask(context, task)) return false
        return try {
            enqueue(
                context = context,
                uniqueName = taskWorkName(task.id),
                kind = KIND_TASK,
                id = task.id,
                runAtMillis = task.dueAtMillis,
                tag = TASK_WORK_PREFIX + task.id
            )
            true
        } catch (_: Exception) {
            LocalActionPrefs.setTaskStatus(context, task.id, LocalActionPrefs.TASK_CANCELLED)
            false
        }
    }

    fun completeTask(context: Context, id: String): Boolean {
        val changed = LocalActionPrefs.setTaskStatus(context, id, LocalActionPrefs.TASK_DONE)
        WorkManager.getInstance(context.applicationContext).cancelUniqueWork(taskWorkName(id))
        LocalActionNotification.cancel(context, KIND_TASK, id)
        return changed
    }

    fun cancelTask(context: Context, id: String): Boolean {
        val changed = LocalActionPrefs.setTaskStatus(context, id, LocalActionPrefs.TASK_CANCELLED)
        WorkManager.getInstance(context.applicationContext).cancelUniqueWork(taskWorkName(id))
        LocalActionNotification.cancel(context, KIND_TASK, id)
        return changed
    }

    fun scheduleRoutine(context: Context, routine: LocalActionRoutine): Boolean {
        if (!LocalActionPrefs.insertRoutine(context, routine)) return false
        return try {
            enqueueRoutineOccurrence(context, routine.id, routine.nextAtMillis)
            true
        } catch (_: Exception) {
            LocalActionPrefs.disableRoutine(context, routine.id)
            false
        }
    }

    fun enqueueRoutineOccurrence(context: Context, id: String, runAtMillis: Long) {
        enqueue(
            context = context,
            uniqueName = routineWorkName(id, runAtMillis),
            kind = KIND_ROUTINE,
            id = id,
            runAtMillis = runAtMillis,
            tag = ROUTINE_TAG_PREFIX + id
        )
    }

    fun disableRoutine(context: Context, id: String): Boolean {
        val disabled = LocalActionPrefs.disableRoutine(context, id)
        WorkManager.getInstance(context.applicationContext)
            .cancelAllWorkByTag(ROUTINE_TAG_PREFIX + id)
        LocalActionNotification.cancel(context, KIND_ROUTINE, id)
        return disabled
    }

    private fun enqueue(
        context: Context,
        uniqueName: String,
        kind: String,
        id: String,
        runAtMillis: Long,
        tag: String
    ) {
        val delay = (runAtMillis - System.currentTimeMillis()).coerceAtLeast(0L)
        val request = OneTimeWorkRequestBuilder<LocalActionReminderWorker>()
            .setInputData(
                workDataOf(
                    LocalActionReminderWorker.KEY_KIND to kind,
                    LocalActionReminderWorker.KEY_ID to id,
                    LocalActionReminderWorker.KEY_RUN_AT to runAtMillis
                )
            )
            .setInitialDelay(delay, TimeUnit.MILLISECONDS)
            .setBackoffCriteria(BackoffPolicy.LINEAR, 30, TimeUnit.SECONDS)
            .addTag(tag)
            .build()
        WorkManager.getInstance(context.applicationContext)
            .enqueueUniqueWork(uniqueName, ExistingWorkPolicy.KEEP, request)
    }

    private fun taskWorkName(id: String) = "$TASK_WORK_PREFIX$id"
    private fun routineWorkName(id: String, at: Long) = "$ROUTINE_WORK_PREFIX$id-$at"
}
