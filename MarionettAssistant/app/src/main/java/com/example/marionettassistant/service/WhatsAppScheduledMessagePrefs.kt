package com.example.marionettassistant.service

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/** Datos locales de un envío único; el mensaje no se copia al historial de Marionett. */
data class ScheduledWhatsAppMessage(
    val id: String,
    val phoneNumber: String,
    val expectedChatTitle: String,
    val messageText: String,
    val scheduledAtMillis: Long,
    val createdAtMillis: Long,
    val status: String = WhatsAppScheduledMessagePrefs.STATUS_PENDING,
    /** Última etapa alcanzada (código de [WhatsAppSendDiagnostics]); nunca contiene datos privados. */
    val stage: String? = null
)

/** Almacén pequeño y privado para coordinar WorkManager con Accesibilidad. */
object WhatsAppScheduledMessagePrefs {
    const val STATUS_PENDING = "PENDING"
    const val STATUS_DUE = "DUE"
    const val STATUS_SENDING = "SENDING"
    const val STATUS_SENT = "SENT"
    const val STATUS_NEEDS_ATTENTION = "NEEDS_ATTENTION"
    const val STATUS_CANCELLED = "CANCELLED"

    const val MAX_MESSAGE_CHARS = WhatsAppScheduledMessageInput.MAX_MESSAGE_CHARS
    const val MAX_ACTIVE_SCHEDULES = 20
    private const val PREFS = "marionett_scheduled_whatsapp_messages"
    private const val KEY_RECORDS = "records_json"
    private const val KEY_HAS_COMPOSER_DISPATCH = "has_composer_dispatch"
    private const val KEY_ACTIVE_TEXT_HASHES = "active_text_hashes"
    private const val KEY_ACTIVE_ID = "active_dispatch_id"
    private const val KEY_ACTIVE_SINCE = "active_dispatch_since"
    private const val STALE_DISPATCH_AFTER_MS = 15 * 60 * 1_000L
    private val lock = Any()

    fun getAll(context: Context): List<ScheduledWhatsAppMessage> = synchronized(lock) {
        recoverStaleDispatchLocked(context, System.currentTimeMillis())
        readLocked(context)
    }

    fun getById(context: Context, id: String): ScheduledWhatsAppMessage? = synchronized(lock) {
        recoverStaleDispatchLocked(context, System.currentTimeMillis())
        readLocked(context).firstOrNull { it.id == id }
    }

    fun hasComposerDispatch(context: Context): Boolean = synchronized(lock) {
        recoverStaleDispatchLocked(context, System.currentTimeMillis())
        preferences(context).getBoolean(KEY_HAS_COMPOSER_DISPATCH, false)
    }

    fun insert(context: Context, message: ScheduledWhatsAppMessage): Boolean = synchronized(lock) {
        val existing = readLocked(context)
        if (existing.any { it.id == message.id }) return false
        val activeCount = existing.count { it.status in ACTIVE_STATUSES }
        if (activeCount >= MAX_ACTIVE_SCHEDULES) return false
        val retained = existing.filterNot {
            it.status in TERMINAL_STATUSES &&
                message.createdAtMillis - it.createdAtMillis > RETAIN_TERMINAL_MS
        }
        writeLocked(context, retained + message)
        true
    }

    /** Worker marks due and atomically claims the single UI-dispatch slot. */
    fun acquireForWorker(context: Context, id: String, nowMillis: Long): Boolean = synchronized(lock) {
        val preferences = preferences(context)
        var records = readLocked(context).toMutableList()
        val index = records.indexOfFirst { it.id == id }
        if (index < 0) return false
        var message = records[index]
        if (message.status in TERMINAL_STATUSES || message.status == STATUS_SENDING) return false
        if (message.scheduledAtMillis > nowMillis) return false
        if (message.status == STATUS_PENDING) {
            message = message.copy(status = STATUS_DUE)
            records[index] = message
        }

        val activeId = preferences.getString(KEY_ACTIVE_ID, null)
        if (activeId != null && activeId != id) {
            val activeSince = preferences.getLong(KEY_ACTIVE_SINCE, 0L)
            if (nowMillis - activeSince < STALE_DISPATCH_AFTER_MS) {
                writeLocked(context, records)
                return false
            }
            records = markNeedsAttentionLocked(records, activeId)
        }
        preferences.edit()
            .putString(KEY_ACTIVE_ID, id)
            .putLong(KEY_ACTIVE_SINCE, nowMillis)
            .apply()
        writeLocked(context, records)
        true
    }

    /** A notification tap can claim a due message if its original dispatch expired. */
    fun acquireForService(context: Context, id: String, nowMillis: Long): Boolean = synchronized(lock) {
        val preferences = preferences(context)
        var records = readLocked(context).toMutableList()
        val index = records.indexOfFirst { it.id == id }
        if (index < 0) return false
        val message = records[index]
        if (message.status !in setOf(STATUS_DUE, STATUS_NEEDS_ATTENTION)) return false
        if (message.scheduledAtMillis > nowMillis) return false

        val activeId = preferences.getString(KEY_ACTIVE_ID, null)
        if (activeId != null && activeId != id) {
            val activeSince = preferences.getLong(KEY_ACTIVE_SINCE, 0L)
            if (nowMillis - activeSince < STALE_DISPATCH_AFTER_MS) return false
            records = markNeedsAttentionLocked(records, activeId)
        }
        preferences.edit()
            .putString(KEY_ACTIVE_ID, id)
            .putLong(KEY_ACTIVE_SINCE, nowMillis)
            .apply()
        writeLocked(context, records)
        true
    }

    fun isActiveDispatch(context: Context, id: String): Boolean = synchronized(lock) {
        preferences(context).getString(KEY_ACTIVE_ID, null) == id
    }

    fun claimForSending(context: Context, id: String): Boolean = synchronized(lock) {
        val preferences = preferences(context)
        if (preferences.getString(KEY_ACTIVE_ID, null) != id) return false
        val records = readLocked(context).toMutableList()
        val index = records.indexOfFirst { it.id == id }
        if (index < 0) return false
        val current = records[index]
        if (current.status !in setOf(STATUS_DUE, STATUS_NEEDS_ATTENTION)) return false
        records[index] = current.copy(status = STATUS_SENDING)
        writeLocked(context, records)
        true
    }

    fun finish(context: Context, id: String, status: String, stage: String? = null) = synchronized(lock) {
        val records = readLocked(context).toMutableList()
        val index = records.indexOfFirst { it.id == id }
        if (index >= 0 && records[index].status !in TERMINAL_STATUSES) {
            records[index] = records[index].copy(
                status = status,
                stage = stage ?: records[index].stage
            )
        }
        val editor = preferences(context).edit()
        if (preferences(context).getString(KEY_ACTIVE_ID, null) == id) {
            editor.remove(KEY_ACTIVE_ID).remove(KEY_ACTIVE_SINCE)
        }
        editor.apply()
        writeLocked(context, records)
    }

    fun cancel(context: Context, id: String): Boolean = synchronized(lock) {
        val records = readLocked(context).toMutableList()
        val index = records.indexOfFirst { it.id == id }
        if (index < 0 || records[index].status == STATUS_SENDING ||
            records[index].status in TERMINAL_STATUSES
        ) return false
        records[index] = records[index].copy(status = STATUS_CANCELLED)
        if (preferences(context).getString(KEY_ACTIVE_ID, null) == id) {
            preferences(context).edit().remove(KEY_ACTIVE_ID).remove(KEY_ACTIVE_SINCE).apply()
        }
        writeLocked(context, records)
        true
    }

    /**
     * Anota la etapa alcanzada sin tocar el estado ni el contenido del mensaje.
     * Solo escritura local de un código corto; se usa para diagnosticar en el teléfono.
     */
    fun recordStage(context: Context, id: String, stage: String) = synchronized(lock) {
        val records = readLocked(context).toMutableList()
        val index = records.indexOfFirst { it.id == id }
        if (index >= 0 && records[index].stage != stage) {
            records[index] = records[index].copy(stage = stage)
            writeLocked(context, records)
        }
    }

    fun findComposerMatches(
        context: Context,
        composerText: String,
        nowMillis: Long,
        includeNeedsAttention: Boolean = false,
        includeFuture: Boolean = false
    ): List<ScheduledWhatsAppMessage> = synchronized(lock) {
        recoverStaleDispatchLocked(context, nowMillis)
        val normalized = composerText.trim()
        val allowedStatuses = if (includeNeedsAttention) MANUAL_SEND_STATUSES else COMPOSER_STATUSES
        readLocked(context)
            .filter {
                (includeFuture || it.scheduledAtMillis <= nowMillis) &&
                    it.status in allowedStatuses &&
                    it.messageText.trim() == normalized
            }
            .sortedBy { it.scheduledAtMillis }
    }

    fun isScheduledDraft(context: Context, composerText: String): Boolean = synchronized(lock) {
        val normalized = composerText.trim()
        if (normalized.isBlank()) return false
        val hashes = preferences(context).getStringSet(KEY_ACTIVE_TEXT_HASHES, mutableSetOf()).orEmpty()
        if (normalized.hashCode().toString() !in hashes) return false
        readLocked(context).any {
            it.status in ACTIVE_STATUSES && it.messageText.trim() == normalized
        }
    }

    private fun recoverStaleDispatchLocked(context: Context, nowMillis: Long) {
        val preferences = preferences(context)
        val activeId = preferences.getString(KEY_ACTIVE_ID, null)
        val activeSince = preferences.getLong(KEY_ACTIVE_SINCE, 0L)
        val records = readLocked(context).toMutableList()
        val stale = activeId != null && nowMillis - activeSince >= STALE_DISPATCH_AFTER_MS
        val orphanedSending = activeId == null && records.any { it.status == STATUS_SENDING }
        if (!stale && !orphanedSending) return
        if (activeId != null) {
            val index = records.indexOfFirst { it.id == activeId }
            if (index >= 0 && records[index].status !in TERMINAL_STATUSES) {
                records[index] = records[index].copy(
                    status = STATUS_NEEDS_ATTENTION,
                    stage = WhatsAppSendDiagnostics.SERVICE_TIMEOUT
                )
            }
        }
        if (orphanedSending) {
            records.indices.forEach { index ->
                if (records[index].status == STATUS_SENDING) {
                    records[index] = records[index].copy(status = STATUS_NEEDS_ATTENTION)
                }
            }
        }
        preferences.edit().remove(KEY_ACTIVE_ID).remove(KEY_ACTIVE_SINCE).apply()
        writeLocked(context, records)
    }

    private fun markNeedsAttentionLocked(
        records: MutableList<ScheduledWhatsAppMessage>, 
        id: String
    ): MutableList<ScheduledWhatsAppMessage> {
        val index = records.indexOfFirst { it.id == id }
        if (index >= 0 && records[index].status !in TERMINAL_STATUSES) {
            records[index] = records[index].copy(status = STATUS_NEEDS_ATTENTION)
        }
        return records
    }

    private fun readLocked(context: Context): List<ScheduledWhatsAppMessage> = runCatching {
        val raw = preferences(context).getString(KEY_RECORDS, "[]") ?: "[]"
        val json = JSONArray(raw)
        buildList {
            for (index in 0 until json.length()) {
                val item = json.optJSONObject(index) ?: continue
                val id = item.optString("id").takeIf { it.isNotBlank() } ?: continue
                val phone = item.optString("phone").takeIf { it.isNotBlank() } ?: continue
                val title = item.optString("title").takeIf { it.isNotBlank() } ?: continue
                val text = item.optString("text").takeIf { it.isNotBlank() } ?: continue
                val scheduledAt = item.optLong("scheduledAt", -1L).takeIf { it > 0L } ?: continue
                val createdAt = item.optLong("createdAt", scheduledAt)
                val status = item.optString("status", STATUS_PENDING)
                val stage = item.optString("stage").takeIf { it.isNotBlank() }
                add(ScheduledWhatsAppMessage(id, phone, title, text, scheduledAt, createdAt, status, stage))
            }
        }
    }.getOrDefault(emptyList())

    private fun writeLocked(context: Context, records: List<ScheduledWhatsAppMessage>) {
        val active = records.filter { it.status in ACTIVE_STATUSES }
        val terminal = records.filterNot { it.status in ACTIVE_STATUSES }
            .takeLast((MAX_STORED_RECORDS - active.size).coerceAtLeast(0))
        val retained = terminal + active
        val json = JSONArray()
        retained.forEach { item ->
            json.put(
                JSONObject()
                    .put("id", item.id)
                    .put("phone", item.phoneNumber)
                    .put("title", item.expectedChatTitle)
                    .put("text", item.messageText)
                    .put("scheduledAt", item.scheduledAtMillis)
                    .put("createdAt", item.createdAtMillis)
                    .put("status", item.status)
                    .apply {
                        val stage = item.stage
                        if (stage != null) put("stage", stage)
                    }
            )
        }
        val hasDue = retained.any { it.status in COMPOSER_STATUSES }
        val activeTextHashes = active.map { it.messageText.trim().hashCode().toString() }.toSet()
        preferences(context).edit()
            .putString(KEY_RECORDS, json.toString())
            .putBoolean(KEY_HAS_COMPOSER_DISPATCH, hasDue)
            .putStringSet(KEY_ACTIVE_TEXT_HASHES, activeTextHashes.toMutableSet())
            .apply()
    }

    private fun preferences(context: Context) = context.applicationContext
        .getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    private val ACTIVE_STATUSES = setOf(STATUS_PENDING, STATUS_DUE, STATUS_SENDING, STATUS_NEEDS_ATTENTION)
    private val COMPOSER_STATUSES = setOf(STATUS_DUE, STATUS_SENDING)
    private val MANUAL_SEND_STATUSES = setOf(STATUS_PENDING, STATUS_DUE, STATUS_SENDING, STATUS_NEEDS_ATTENTION)
    private val TERMINAL_STATUSES = setOf(STATUS_SENT, STATUS_CANCELLED)
    private const val MAX_STORED_RECORDS = 100
    private const val RETAIN_TERMINAL_MS = 30L * 24 * 60 * 60 * 1_000
}
