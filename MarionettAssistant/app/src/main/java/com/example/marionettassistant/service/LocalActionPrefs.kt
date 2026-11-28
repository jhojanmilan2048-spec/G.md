package com.example.marionettassistant.service

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/** Tareas y rutinas pequeñas, privadas y exclusivamente locales. */
data class LocalActionTask(
    val id: String,
    val title: String,
    val dueAtMillis: Long,
    val source: String,
    val createdAtMillis: Long,
    val status: String = LocalActionPrefs.TASK_PENDING
)

data class LocalActionRoutine(
    val id: String,
    val title: String,
    val hourOfDay: Int,
    val minute: Int,
    val daysMask: Int,
    val nextAtMillis: Long,
    val createdAtMillis: Long,
    val enabled: Boolean = true
)

object LocalActionPrefs {
    const val TASK_PENDING = "PENDING"
    const val TASK_NOTIFIED = "NOTIFIED"
    const val TASK_DONE = "DONE"
    const val TASK_CANCELLED = "CANCELLED"

    private const val PREFS = "marionett_local_actions"
    private const val KEY_TASKS = "tasks_json"
    private const val KEY_ROUTINES = "routines_json"
    private const val MAX_ACTIVE_TASKS = 100
    private const val MAX_STORED_TASKS = 200
    private const val MAX_ROUTINES = 20
    private val lock = Any()

    fun tasks(context: Context): List<LocalActionTask> = synchronized(lock) {
        readTasksLocked(context)
    }

    fun hasTaskCapacity(context: Context): Boolean = synchronized(lock) {
        readTasksLocked(context).count { it.status in ACTIVE_TASK_STATUSES } < MAX_ACTIVE_TASKS
    }

    fun task(context: Context, id: String): LocalActionTask? = synchronized(lock) {
        readTasksLocked(context).firstOrNull { it.id == id }
    }

    fun insertTask(context: Context, task: LocalActionTask): Boolean = synchronized(lock) {
        val all = readTasksLocked(context)
        if (all.any { it.id == task.id } || all.count { it.status in ACTIVE_TASK_STATUSES } >= MAX_ACTIVE_TASKS) {
            return false
        }
        writeTasksLocked(context, all + task)
        true
    }

    fun setTaskStatus(context: Context, id: String, status: String): Boolean = synchronized(lock) {
        if (status !in ALL_TASK_STATUSES) return false
        val all = readTasksLocked(context).toMutableList()
        val index = all.indexOfFirst { it.id == id }
        if (index < 0) return false
        if (all[index].status in TERMINAL_TASK_STATUSES) return false
        all[index] = all[index].copy(status = status)
        writeTasksLocked(context, all)
        true
    }

    fun routines(context: Context): List<LocalActionRoutine> = synchronized(lock) {
        readRoutinesLocked(context)
    }

    fun hasRoutineCapacity(context: Context): Boolean = synchronized(lock) {
        readRoutinesLocked(context).count { it.enabled } < MAX_ROUTINES
    }

    fun routine(context: Context, id: String): LocalActionRoutine? = synchronized(lock) {
        readRoutinesLocked(context).firstOrNull { it.id == id }
    }

    fun insertRoutine(context: Context, routine: LocalActionRoutine): Boolean = synchronized(lock) {
        val all = readRoutinesLocked(context)
        if (all.any { it.id == routine.id } || all.count { it.enabled } >= MAX_ROUTINES) return false
        writeRoutinesLocked(context, all + routine)
        true
    }

    fun updateRoutineNextAt(context: Context, id: String, nextAtMillis: Long): Boolean = synchronized(lock) {
        val all = readRoutinesLocked(context).toMutableList()
        val index = all.indexOfFirst { it.id == id }
        if (index < 0 || !all[index].enabled) return false
        all[index] = all[index].copy(nextAtMillis = nextAtMillis)
        writeRoutinesLocked(context, all)
        true
    }

    fun disableRoutine(context: Context, id: String): Boolean = synchronized(lock) {
        val all = readRoutinesLocked(context).toMutableList()
        val index = all.indexOfFirst { it.id == id }
        if (index < 0 || !all[index].enabled) return false
        all[index] = all[index].copy(enabled = false)
        writeRoutinesLocked(context, all)
        true
    }

    private fun readTasksLocked(context: Context): List<LocalActionTask> = runCatching {
        val raw = preferences(context).getString(KEY_TASKS, "[]") ?: "[]"
        val json = JSONArray(raw)
        buildList {
            for (index in 0 until json.length()) {
                val item = json.optJSONObject(index) ?: continue
                val id = item.optString("id").takeIf { it.isNotBlank() } ?: continue
                val title = item.optString("title").takeIf { it.isNotBlank() } ?: continue
                val due = item.optLong("due", -1L).takeIf { it > 0L } ?: continue
                val created = item.optLong("created", due)
                val source = item.optString("source", "").take(MAX_SOURCE_CHARS)
                val status = item.optString("status", TASK_PENDING)
                if (status !in ALL_TASK_STATUSES) continue
                add(LocalActionTask(id, title.take(MAX_TITLE_CHARS), due, source, created, status))
            }
        }
    }.getOrDefault(emptyList())

    private fun readRoutinesLocked(context: Context): List<LocalActionRoutine> = runCatching {
        val raw = preferences(context).getString(KEY_ROUTINES, "[]") ?: "[]"
        val json = JSONArray(raw)
        buildList {
            for (index in 0 until json.length()) {
                val item = json.optJSONObject(index) ?: continue
                val id = item.optString("id").takeIf { it.isNotBlank() } ?: continue
                val title = item.optString("title").takeIf { it.isNotBlank() } ?: continue
                val hour = item.optInt("hour", -1).takeIf { it in 0..23 } ?: continue
                val minute = item.optInt("minute", -1).takeIf { it in 0..59 } ?: continue
                val daysMask = item.optInt("daysMask", 0).takeIf { it in 1..127 } ?: continue
                val nextAt = item.optLong("nextAt", -1L).takeIf { it > 0L } ?: continue
                val created = item.optLong("created", nextAt)
                val enabled = item.optBoolean("enabled", true)
                add(LocalActionRoutine(id, title.take(MAX_TITLE_CHARS), hour, minute, daysMask, nextAt, created, enabled))
            }
        }
    }.getOrDefault(emptyList())

    private fun writeTasksLocked(context: Context, tasks: List<LocalActionTask>) {
        val active = tasks.filter { it.status in ACTIVE_TASK_STATUSES }
        val terminal = tasks.filterNot { it.status in ACTIVE_TASK_STATUSES }
            .takeLast((MAX_STORED_TASKS - active.size).coerceAtLeast(0))
        val json = JSONArray()
        (terminal + active).forEach { task ->
            json.put(
                JSONObject()
                    .put("id", task.id)
                    .put("title", task.title.take(MAX_TITLE_CHARS))
                    .put("due", task.dueAtMillis)
                    .put("source", task.source.take(MAX_SOURCE_CHARS))
                    .put("created", task.createdAtMillis)
                    .put("status", task.status)
            )
        }
        preferences(context).edit().putString(KEY_TASKS, json.toString()).apply()
    }

    private fun writeRoutinesLocked(context: Context, routines: List<LocalActionRoutine>) {
        val enabled = routines.filter { it.enabled }
        val disabled = routines.filterNot { it.enabled }
            .takeLast((MAX_ROUTINES - enabled.size).coerceAtLeast(0))
        val json = JSONArray()
        (disabled + enabled).forEach { routine ->
            json.put(
                JSONObject()
                    .put("id", routine.id)
                    .put("title", routine.title.take(MAX_TITLE_CHARS))
                    .put("hour", routine.hourOfDay)
                    .put("minute", routine.minute)
                    .put("daysMask", routine.daysMask)
                    .put("nextAt", routine.nextAtMillis)
                    .put("created", routine.createdAtMillis)
                    .put("enabled", routine.enabled)
            )
        }
        preferences(context).edit().putString(KEY_ROUTINES, json.toString()).apply()
    }

    private fun preferences(context: Context) = context.applicationContext
        .getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    private val ACTIVE_TASK_STATUSES = setOf(TASK_PENDING, TASK_NOTIFIED)
    private val TERMINAL_TASK_STATUSES = setOf(TASK_DONE, TASK_CANCELLED)
    private val ALL_TASK_STATUSES = ACTIVE_TASK_STATUSES + TERMINAL_TASK_STATUSES
    private const val MAX_TITLE_CHARS = 160
    private const val MAX_SOURCE_CHARS = 240
}
