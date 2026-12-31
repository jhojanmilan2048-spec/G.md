package com.example.marionettassistant.data.local

import android.app.DownloadManager
import com.example.marionettassistant.core.util.digestoHex
import android.content.Context
import android.database.Cursor
import android.net.Uri
import android.os.Environment
import android.os.StatFs
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import kotlinx.coroutines.Dispatchers
import java.io.File
import java.io.IOException
import java.security.MessageDigest

sealed class OfflineModelStatus {
    object NotInstalled : OfflineModelStatus()
    data class Downloading(val percent: Int, val downloadedBytes: Long, val totalBytes: Long) : OfflineModelStatus()
    object Verifying : OfflineModelStatus()
    object Ready : OfflineModelStatus()
    data class Failed(val userMessage: String) : OfflineModelStatus()
}

/** Descarga fijada a una revisión pública e inmutable; no acepta URL proporcionada por el modelo. */
class OfflineModelInstaller(context: Context) {
    private val appContext = context.applicationContext
    private val downloadManager = appContext.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
    private val preferences = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    /**
     * M45-r11 — el modelo vive ahora en la carpeta PÚBLICA
     * `Download/Marionett/`: la desinstalación de la app ya NO lo borra
     * (antes estaba en Android/data/…/files/Download, que Android elimina
     * al desinstalar — el usuario perdió el modelo al pasar a la versión
     * firmada). Lectura: MANAGE_EXTERNAL_STORAGE (el app ya lo tiene);
     * si un Android viejo bloquea la lectura, `isInstalled` degrada con
     * honestidad a re-descarga (runCatching).
     */
    private val downloadDirectory: File
        get() = File(
            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS),
            "Marionett"
        )

    val modelFile: File
        get() = File(downloadDirectory, MODEL_FILE_NAME)

    private val verificationMarker: File
        get() = File(downloadDirectory, "$MODEL_FILE_NAME.sha256")

    /** El modelo en el directorio PRIVADO viejo (instalaciones anteriores a r11). */
    private val modeloPrivadoViejo: File?
        get() = appContext.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)
            ?.let { File(it, MODEL_FILE_NAME) }

    fun isInstalled(): Boolean = runCatching {
        if (instalacionValida()) return@runCatching true
        if (migrarDelDirectorioPrivado()) return@runCatching true
        false
    }.getOrDefault(false)

    /** Tamaño exacto + marker con el SHA fijado = instalado y verificado. */
    private fun instalacionValida(): Boolean =
        modelFile.isFile &&
            modelFile.length() == MODEL_SIZE_BYTES &&
            verificationMarker.isFile &&
            verificationMarker.readText(Charsets.US_ASCII).trim().equals(MODEL_SHA256, ignoreCase = true)

    /**
     * M45-r11 — una ACTUALIZACIÓN (sin desinstalar) conserva Android/data:
     * si el modelo viejo sigue ahí y es válido, se MUEVE a la carpeta
     * pública (mismo volumen: el rename es instantáneo) y la app no vuelve
     * a descargar 2,59 GB. Con desinstalación previa no hay nada que
     * mover: toca re-descargar.
     */
    private fun migrarDelDirectorioPrivado(): Boolean {
        val viejo = modeloPrivadoViejo ?: return false
        val viejoMarker = File(viejo.parentFile, "$MODEL_FILE_NAME.sha256")
        if (!viejo.isFile || viejo.length() != MODEL_SIZE_BYTES) return false
        if (!viejoMarker.isFile ||
            !viejoMarker.readText(Charsets.US_ASCII).trim().equals(MODEL_SHA256, ignoreCase = true)
        ) return false
        downloadDirectory.mkdirs()
        val movido = try {
            viejo.renameTo(modelFile) && viejoMarker.renameTo(verificationMarker)
        } catch (_: Exception) {
            false
        }
        return movido && instalacionValida()
    }

    fun currentDownloadId(): Long? = preferences.getLong(KEY_DOWNLOAD_ID, INVALID_DOWNLOAD_ID)
        .takeIf { it != INVALID_DOWNLOAD_ID }

    suspend fun readCurrentStatus(): OfflineModelStatus = withContext(Dispatchers.IO) {
        if (isInstalled()) return@withContext OfflineModelStatus.Ready
        val id = currentDownloadId() ?: return@withContext OfflineModelStatus.NotInstalled
        val row = queryDownload(id) ?: return@withContext OfflineModelStatus.NotInstalled
        statusFromRow(row)
    }

    /** El llamador debe presentar primero el aviso de tamaño y esperar consentimiento. */
    @Suppress("DEPRECATION")
    suspend fun enqueueDownload(allowMetered: Boolean): Long = withContext(Dispatchers.IO) {
        if (isInstalled()) return@withContext INVALID_DOWNLOAD_ID

        currentDownloadId()?.let { existingId ->
            val existing = queryDownload(existingId)
            if (existing != null && existing.status in ACTIVE_STATUSES) {
                return@withContext existingId
            }
        }

        val directory = downloadDirectory
        directory.mkdirs()
        val availableBytes = StatFs(directory.absolutePath).availableBytes
        if (availableBytes < MODEL_SIZE_BYTES + REQUIRED_FREE_SPACE_MARGIN_BYTES) {
            throw IOException("Libera al menos 2,8 GB de almacenamiento antes de descargar el modelo.")
        }

        // Elimina solo descargas incompletas/no verificadas; nunca toca una instalación válida.
        modelFile.takeIf { it.exists() && !isInstalled() }?.delete()
        verificationMarker.takeIf { it.exists() && !isInstalled() }?.delete()

        val request = DownloadManager.Request(Uri.parse(MODEL_URL)).apply {
            setTitle("Marionett · Gemma 4 E2B")
            setDescription("Descarga del modelo offline (2,59 GB). Puedes cancelarla desde notificaciones.")
            setMimeType("application/octet-stream")
            setAllowedNetworkTypes(
                if (allowMetered) {
                    DownloadManager.Request.NETWORK_WIFI or DownloadManager.Request.NETWORK_MOBILE
                } else {
                    DownloadManager.Request.NETWORK_WIFI
                }
            )
            setAllowedOverMetered(allowMetered)
            setAllowedOverRoaming(false)
            setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
            setDestinationInExternalPublicDir(
                Environment.DIRECTORY_DOWNLOADS,
                "Marionett/$MODEL_FILE_NAME"
            )
        }

        val id = downloadManager.enqueue(request)
        preferences.edit().putLong(KEY_DOWNLOAD_ID, id).apply()
        id
    }

    /** Supervisa el DownloadManager; si Android pausa el proceso, la descarga puede continuar. */
    suspend fun monitorDownload(
        id: Long,
        onStatus: (OfflineModelStatus) -> Unit
    ) {
        while (true) {
            val row = withContext(Dispatchers.IO) { queryDownload(id) }
            if (row == null) {
                onStatus(OfflineModelStatus.Failed("Android ya no informa de esa descarga. Puedes volver a intentarlo."))
                clearDownloadId(id)
                return
            }

            when (row.status) {
                DownloadManager.STATUS_SUCCESSFUL -> {
                    onStatus(OfflineModelStatus.Verifying)
                    val valid = withContext(Dispatchers.IO) { verifyAndMarkModel() }
                    if (valid) {
                        onStatus(OfflineModelStatus.Ready)
                    } else {
                        runCatching { downloadManager.remove(id) }
                        modelFile.delete()
                        verificationMarker.delete()
                        onStatus(OfflineModelStatus.Failed("La descarga no pasó la verificación SHA-256 y se eliminó."))
                    }
                    clearDownloadId(id)
                    return
                }
                DownloadManager.STATUS_FAILED -> {
                    runCatching { downloadManager.remove(id) }
                    modelFile.takeIf { !isInstalled() }?.delete()
                    verificationMarker.takeIf { !isInstalled() }?.delete()
                    clearDownloadId(id)
                    onStatus(OfflineModelStatus.Failed(downloadFailureMessage(row.reason)))
                    return
                }
                DownloadManager.STATUS_PENDING,
                DownloadManager.STATUS_RUNNING,
                DownloadManager.STATUS_PAUSED -> {
                    val total = row.totalBytes.takeIf { it > 0L } ?: MODEL_SIZE_BYTES
                    val downloaded = row.downloadedBytes.coerceIn(0L, total)
                    val percent = ((downloaded * 100L) / total).toInt().coerceIn(0, 100)
                    onStatus(OfflineModelStatus.Downloading(percent, downloaded, total))
                }
                else -> {
                    onStatus(OfflineModelStatus.Failed("Estado de descarga desconocido. Puedes volver a intentarlo."))
                    return
                }
            }
            delay(POLL_INTERVAL_MS)
        }
    }

    suspend fun cancelDownload() = withContext(Dispatchers.IO) {
        currentDownloadId()?.let { id -> runCatching { downloadManager.remove(id) } }
        modelFile.takeIf { !isInstalled() }?.delete()
        verificationMarker.takeIf { !isInstalled() }?.delete()
        preferences.edit().remove(KEY_DOWNLOAD_ID).apply()
    }

    private fun verifyAndMarkModel(): Boolean {
        if (!modelFile.isFile || modelFile.length() != MODEL_SIZE_BYTES) return false
        val digest = MessageDigest.getInstance("SHA-256")
        modelFile.inputStream().buffered(BUFFER_SIZE).use { input ->
            val buffer = ByteArray(BUFFER_SIZE)
            while (true) {
                val count = input.read(buffer)
                if (count < 0) break
                digest.update(buffer, 0, count)
            }
        }
        val actual = digestoHex(digest)
        if (!actual.equals(MODEL_SHA256, ignoreCase = true)) return false
        verificationMarker.writeText(MODEL_SHA256, Charsets.US_ASCII)
        return true
    }

    private fun queryDownload(id: Long): DescargasModelo.Fila? =
        DescargasModelo.consulta(downloadManager, id)

    private fun statusFromRow(row: DescargasModelo.Fila): OfflineModelStatus = when (row.status) {
        DownloadManager.STATUS_SUCCESSFUL -> OfflineModelStatus.Verifying
        DownloadManager.STATUS_PENDING,
        DownloadManager.STATUS_RUNNING,
        DownloadManager.STATUS_PAUSED -> {
            val total = row.totalBytes.takeIf { it > 0L } ?: MODEL_SIZE_BYTES
            val downloaded = row.downloadedBytes.coerceIn(0L, total)
            OfflineModelStatus.Downloading(
                percent = ((downloaded * 100L) / total).toInt().coerceIn(0, 100),
                downloadedBytes = downloaded,
                totalBytes = total
            )
        }
        DownloadManager.STATUS_FAILED -> OfflineModelStatus.Failed(downloadFailureMessage(row.reason))
        else -> OfflineModelStatus.NotInstalled
    }

    private fun downloadFailureMessage(reason: Int): String = when (reason) {
        DownloadManager.ERROR_INSUFFICIENT_SPACE -> "No hay espacio suficiente para descargar el modelo."
        DownloadManager.ERROR_CANNOT_RESUME -> "Android no pudo reanudar la descarga. Cancélala e inténtalo de nuevo."
        DownloadManager.ERROR_DEVICE_NOT_FOUND -> "No se encontró almacenamiento disponible para guardar el modelo."
        else -> "No se pudo descargar el modelo. Revisa la conexión y vuelve a intentarlo."
    }

    private fun clearDownloadId(id: Long) =
        DescargasModelo.limpiarIdSiCoincide(preferences, KEY_DOWNLOAD_ID, currentDownloadId(), id)

    companion object {
        const val MODEL_SIZE_BYTES = 2_588_147_712L
        const val MODEL_SHA256 = "181938105e0eefd105961417e8da75903eacda102c4fce9ce90f50b97139a63c"
        const val MODEL_FILE_NAME = "gemma-4-E2B-it.litertlm"
        const val MODEL_NAME = "Gemma 4 E2B"
        const val MODEL_DISPLAY_SIZE = "2,59 GB"
        const val MODEL_LICENSE = "Apache-2.0"

        private const val MODEL_URL =
            "https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm/resolve/6e5c4f1e395deb959c494953478fa5cec4b8008f/gemma-4-E2B-it.litertlm?download=true"
        private const val PREFS_NAME = "offline_model_download"
        private const val KEY_DOWNLOAD_ID = "gemma4_e2b_download_id"
        private const val INVALID_DOWNLOAD_ID = -1L
        private const val BUFFER_SIZE = 1024 * 1024
        private const val POLL_INTERVAL_MS = 700L
        private const val REQUIRED_FREE_SPACE_MARGIN_BYTES = 256L * 1024L * 1024L
        private val ACTIVE_STATUSES = setOf(
            DownloadManager.STATUS_PENDING,
            DownloadManager.STATUS_RUNNING,
            DownloadManager.STATUS_PAUSED
        )
    }
}
