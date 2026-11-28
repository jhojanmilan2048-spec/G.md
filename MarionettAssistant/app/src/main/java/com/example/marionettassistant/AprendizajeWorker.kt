package com.example.marionettassistant

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import android.util.Log
import androidx.room.withTransaction
import androidx.work.CoroutineWorker
import androidx.work.Data
import androidx.work.ListenableWorker.Result
import androidx.work.WorkerParameters
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.IOException

/**
 * Importa un solo TXT que el usuario seleccionó explícitamente mediante SAF.
 * No explora Documents ni accede al almacenamiento compartido por su cuenta.
 */
class AprendizajeWorker(
    appContext: Context,
    workerParams: WorkerParameters
) : CoroutineWorker(appContext, workerParams) {

    companion object {
        const val KEY_DOCUMENT_URI = "document_uri"
        const val KEY_DISPLAY_NAME = "display_name"
        const val MAX_CONTENT_CHARS = 100_000
        private const val TAG = "AprendizajeWorker"

        fun inputData(uri: Uri, displayName: String? = null): Data {
            val builder = Data.Builder().putString(KEY_DOCUMENT_URI, uri.toString())
            if (!displayName.isNullOrBlank()) {
                builder.putString(KEY_DISPLAY_NAME, displayName)
            }
            return builder.build()
        }
    }

    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        val uriString = inputData.getString(KEY_DOCUMENT_URI)
            ?: return@withContext Result.failure()
        val uri = runCatching { Uri.parse(uriString) }.getOrNull()
            ?: return@withContext Result.failure()

        // SAF debe entregar una URI content:// seleccionada por el usuario.
        if (uri.scheme != "content") return@withContext Result.failure()

        val outcome = try {
            importarDocumento(uri)
        } catch (e: CancellationException) {
            liberarPermiso(uri)
            throw e
        }
        if (outcome.releasePermission) liberarPermiso(uri)
        outcome.result
    }

    private suspend fun importarDocumento(uri: Uri): WorkOutcome {
        val resolver = applicationContext.contentResolver
        val nombre = runCatching { obtenerNombre(uri) }.getOrNull() ?: "documento.txt"
        val mimeType = runCatching { resolver.getType(uri) }.getOrNull()
        if (mimeType != "text/plain" && !nombre.endsWith(".txt", ignoreCase = true)) {
            Log.w(TAG, "Se rechazó un archivo que no parece ser TXT")
            return WorkOutcome(Result.failure(), releasePermission = true)
        }

        val contenido = try {
            val stream = resolver.openInputStream(uri)
                ?: return WorkOutcome(Result.failure(), releasePermission = true)
            var truncado = false
            val texto = stream.bufferedReader(Charsets.UTF_8).use { reader ->
                val salida = StringBuilder()
                val buffer = CharArray(4096)
                while (salida.length < MAX_CONTENT_CHARS) {
                    val cantidad = reader.read(
                        buffer,
                        0,
                        minOf(buffer.size, MAX_CONTENT_CHARS - salida.length)
                    )
                    if (cantidad < 0) break
                    salida.append(buffer, 0, cantidad)
                }
                if (salida.length == MAX_CONTENT_CHARS) {
                    truncado = reader.read() != -1
                }
                salida.toString()
            }
            if (truncado) "$texto\n[Documento truncado al límite de importación.]" else texto
        } catch (e: SecurityException) {
            Log.w(TAG, "No se conservó el permiso de lectura de la URI", e)
            return WorkOutcome(Result.failure(), releasePermission = true)
        } catch (e: IOException) {
            Log.w(TAG, "No se pudo leer el TXT seleccionado", e)
            return WorkOutcome(Result.failure(), releasePermission = true)
        }

        if (contenido.isBlank()) {
            return WorkOutcome(Result.failure(), releasePermission = true)
        }

        return try {
            val database = AppDatabase.getDatabase(applicationContext)
            database.withTransaction {
                val memoriaDao = database.memoriaDao()
                memoriaDao.guardarAprendizaje(
                    MemoriaIA(
                        fraseUsuario = "Archivo: $nombre",
                        etiqueta = contenido
                    )
                )
                memoriaDao.limpiarRegistrosViejos()
            }
            Log.i(TAG, "TXT seleccionado importado a memoria")
            WorkOutcome(Result.success(), releasePermission = true)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.e(TAG, "Falló la importación del TXT", e)
            WorkOutcome(Result.retry(), releasePermission = false)
        }
    }

    private fun liberarPermiso(uri: Uri) {
        runCatching {
            applicationContext.contentResolver.releasePersistableUriPermission(
                uri,
                Intent.FLAG_GRANT_READ_URI_PERMISSION
            )
        }.onFailure {
            Log.d(TAG, "No había permiso persistente que liberar")
        }
    }

    private fun obtenerNombre(uri: Uri): String {
        val proporcionado = inputData.getString(KEY_DISPLAY_NAME)
            ?.trim()
            ?.takeIf { it.isNotEmpty() }
        if (proporcionado != null) return proporcionado.substringAfterLast('/').take(120)

        val nombre = applicationContext.contentResolver.query(
            uri,
            arrayOf(OpenableColumns.DISPLAY_NAME),
            null,
            null,
            null
        )?.use { cursor ->
            val columnaNombre = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
            if (cursor.moveToFirst() && columnaNombre >= 0) {
                cursor.getString(columnaNombre)
            } else null
        }
        return nombre?.substringAfterLast('/')?.take(120) ?: "documento.txt"
    }

    private data class WorkOutcome(
        val result: Result,
        val releasePermission: Boolean
    )
}
