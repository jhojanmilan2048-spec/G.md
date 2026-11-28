package com.example.marionettassistant.study

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.util.UUID

/** Biblioteca privada y local: noBackupFilesDir la excluye de copias y transferencias Android. */
data class StudyMaterial(
    val id: String,
    val title: String,
    val mode: String,
    val content: String,
    val createdAtMillis: Long
)

class StudyLibrary(context: Context) {
    private val file = File(context.applicationContext.noBackupFilesDir, FILE_NAME)
    private val lock = Any()

    fun list(): List<StudyMaterial> = synchronized(lock) { readItems().sortedByDescending { it.createdAtMillis } }

    @Throws(IOException::class)
    fun save(title: String, mode: StudyMode, content: String): StudyMaterial = synchronized(lock) {
        val cleanedTitle = title.trim().take(MAX_TITLE_CHARS).ifBlank { mode.label }
        val cleanedContent = content.trim().take(MAX_CONTENT_CHARS)
        if (cleanedContent.isBlank()) throw IOException("No hay contenido de estudio para guardar.")
        val item = StudyMaterial(
            id = UUID.randomUUID().toString(),
            title = cleanedTitle,
            mode = mode.label,
            content = cleanedContent,
            createdAtMillis = System.currentTimeMillis()
        )
        val items = (readItems() + item).takeLast(MAX_MATERIALS)
        writeItems(items)
        item
    }

    @Throws(IOException::class)
    fun delete(id: String): Boolean = synchronized(lock) {
        val items = readItems()
        val retained = items.filterNot { it.id == id }
        if (retained.size == items.size) return@synchronized false
        writeItems(retained)
        true
    }

    private fun readItems(): List<StudyMaterial> {
        if (!file.exists()) return emptyList()
        if (file.length() > MAX_LIBRARY_BYTES) throw IOException("La biblioteca local supera el límite permitido.")
        val json = try {
            JSONArray(file.readText(Charsets.UTF_8))
        } catch (error: Exception) {
            throw IOException("No se pudo leer la biblioteca local de estudio.", error)
        }
        return buildList {
            for (index in 0 until json.length()) {
                val item = json.optJSONObject(index) ?: continue
                val id = item.optString("id").take(MAX_ID_CHARS)
                val title = item.optString("title").take(MAX_TITLE_CHARS)
                val mode = item.optString("mode").take(MAX_TITLE_CHARS)
                val content = item.optString("content").take(MAX_CONTENT_CHARS)
                val createdAt = item.optLong("createdAt", 0L)
                if (id.isNotBlank() && title.isNotBlank() && content.isNotBlank()) {
                    add(StudyMaterial(id, title, mode, content, createdAt))
                }
            }
        }.takeLast(MAX_MATERIALS)
    }

    private fun writeItems(items: List<StudyMaterial>) {
        val parent = file.parentFile ?: throw IOException("No se encontró el almacenamiento local de estudio.")
        if (!parent.exists() && !parent.mkdirs()) throw IOException("No se pudo crear la biblioteca local.")
        val json = JSONArray()
        items.takeLast(MAX_MATERIALS).forEach { item ->
            json.put(
                JSONObject()
                    .put("id", item.id.take(MAX_ID_CHARS))
                    .put("title", item.title.take(MAX_TITLE_CHARS))
                    .put("mode", item.mode.take(MAX_TITLE_CHARS))
                    .put("content", item.content.take(MAX_CONTENT_CHARS))
                    .put("createdAt", item.createdAtMillis)
            )
        }
        val temporary = File(parent, "$FILE_NAME.tmp")
        val backup = File(parent, "$FILE_NAME.bak")
        try {
            if (!file.exists() && backup.exists()) backup.renameTo(file)
            val bytes = json.toString().toByteArray(Charsets.UTF_8)
            if (bytes.size > MAX_LIBRARY_BYTES) throw IOException("La biblioteca local superaría el límite permitido.")
            FileOutputStream(temporary).use { stream ->
                stream.write(bytes)
                stream.fd.sync()
            }
            if (backup.exists() && !backup.delete()) throw IOException("No se pudo preparar la actualización de la biblioteca.")
            if (file.exists() && !file.renameTo(backup)) throw IOException("No se pudo actualizar la biblioteca local.")
            if (!temporary.renameTo(file)) {
                if (backup.exists()) backup.renameTo(file)
                throw IOException("No se pudo guardar la biblioteca local.")
            }
            backup.delete()
        } catch (error: Exception) {
            temporary.delete()
            if (!file.exists() && backup.exists()) backup.renameTo(file)
            if (error is IOException) throw error
            throw IOException("No se pudo guardar la biblioteca local.", error)
        }
    }

    private companion object {
        const val FILE_NAME = "marionett-study-library.json"
        const val MAX_MATERIALS = 25
        const val MAX_TITLE_CHARS = 160
        const val MAX_CONTENT_CHARS = 20_000
        const val MAX_ID_CHARS = 64
        const val MAX_LIBRARY_BYTES = 1_500_000L
    }
}
