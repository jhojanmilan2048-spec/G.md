package com.example.marionettassistant.data.local

import android.app.DownloadManager
import android.content.Context
import android.database.Cursor
import android.net.Uri
import android.os.Environment
import android.os.StatFs
import android.util.Log
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import java.io.File
import java.io.IOException
import java.security.MessageDigest

/** Resultado de comprobar un archivo descargado. Separar los motivos permite mensajes útiles. */
sealed class ModelVerification {
    object Ok : ModelVerification()
    data class SizeMismatch(val actualBytes: Long) : ModelVerification()
    data class HashMismatch(val actualSha256: String) : ModelVerification()
}

sealed class VisionPerceptorStatus {
    object NotInstalled : VisionPerceptorStatus()
    data class Downloading(
        val percent: Int,
        val downloadedBytes: Long,
        val totalBytes: Long
    ) : VisionPerceptorStatus()
    object Verifying : VisionPerceptorStatus()
    object Ready : VisionPerceptorStatus()
    data class Failed(val userMessage: String) : VisionPerceptorStatus()
}

/**
 * Descarga y verificación del perceptor visual, con el mismo procedimiento que
 * [OfflineModelInstaller]:
 *
 * 1. La persona ve el tamaño, la licencia y el uso antes de aceptar.
 * 2. `DownloadManager` descarga con notificación del sistema (sobrevive al cierre de la app).
 * 3. Al terminar se comprueba **tamaño exacto** y **SHA-256**; si algo no cuadra se borra.
 * 4. Solo entonces se escribe el marcador que hace `isInstalled()` verdadero.
 *
 * Igual que Gemma, el archivo vive en `getExternalFilesDir(DOWNLOADS)`, que queda excluido
 * de copias de seguridad por las reglas del proyecto.
 */
class VisionPerceptorInstaller(context: Context) {

    private val appContext = context.applicationContext
    private val downloadManager =
        appContext.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
    private val preferences =
        appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    private val downloadDirectory: File
        get() = appContext.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)
            ?: throw IOException("El almacenamiento de descargas de la app no está disponible.")

    val modelFile: File
        get() = File(downloadDirectory, VisionPerceptorCatalog.MODEL_FILE_NAME)

    private val verificationMarker: File
        get() = File(downloadDirectory, "${VisionPerceptorCatalog.MODEL_FILE_NAME}.sha256")

    /** Verdadero solo si el archivo tiene el tamaño exacto y el marcador coincide. */
    fun isInstalled(): Boolean = runCatching {
        modelFile.isFile &&
            modelFile.length() == VisionPerceptorCatalog.MODEL_SIZE_BYTES &&
            verificationMarker.isFile &&
            verificationMarker.readText(Charsets.US_ASCII).trim()
                .equals(VisionPerceptorCatalog.MODEL_SHA256, ignoreCase = true)
    }.getOrDefault(false)

    fun currentDownloadId(): Long? = preferences.getLong(KEY_DOWNLOAD_ID, INVALID_DOWNLOAD_ID)
        .takeIf { it != INVALID_DOWNLOAD_ID }

    suspend fun readCurrentStatus(): VisionPerceptorStatus = withContext(Dispatchers.IO) {
        if (isInstalled()) return@withContext VisionPerceptorStatus.Ready
        val id = currentDownloadId() ?: return@withContext VisionPerceptorStatus.NotInstalled
        val row = queryDownload(id) ?: return@withContext VisionPerceptorStatus.NotInstalled
        statusFromRow(row)
    }

    /** El llamador debe presentar antes el aviso de tamaño, licencia y uso. */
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
        if (availableBytes < VisionPerceptorCatalog.requiredFreeSpaceBytes()) {
            throw IOException(
                "Libera al menos 1,4 GB de almacenamiento antes de descargar el perceptor visual."
            )
        }

        // Solo se eliminan restos incompletos; nunca una instalación válida.
        modelFile.takeIf { it.exists() && !isInstalled() }?.delete()
        verificationMarker.takeIf { it.exists() && !isInstalled() }?.delete()

        val request = DownloadManager.Request(Uri.parse(VisionPerceptorCatalog.MODEL_URL)).apply {
            setTitle("Marionett · ${VisionPerceptorCatalog.MODEL_NAME}")
            setDescription(
                "Perceptor visual rápido (${VisionPerceptorCatalog.MODEL_DISPLAY_SIZE}). " +
                    "Puedes cancelar la descarga desde notificaciones."
            )
            setMimeType("application/octet-stream")
            // Sin compresión: un proxy que reempaquete el cuerpo cambia el tamaño y la huella.
            addRequestHeader("Accept-Encoding", "identity")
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
            setDestinationInExternalFilesDir(
                appContext,
                Environment.DIRECTORY_DOWNLOADS,
                VisionPerceptorCatalog.MODEL_FILE_NAME
            )
        }

        val id = downloadManager.enqueue(request)
        preferences.edit().putLong(KEY_DOWNLOAD_ID, id).apply()
        id
    }

    /** Supervisa el DownloadManager; la descarga continúa aunque la app se cierre. */
    suspend fun monitorDownload(
        id: Long,
        onStatus: (VisionPerceptorStatus) -> Unit
    ) {
        while (true) {
            val row = withContext(Dispatchers.IO) { queryDownload(id) }
            if (row == null) {
                onStatus(
                    VisionPerceptorStatus.Failed(
                        "Android ya no informa de esa descarga. Puedes volver a intentarlo."
                    )
                )
                clearDownloadId(id)
                return
            }

            when (row.status) {
                DownloadManager.STATUS_SUCCESSFUL -> {
                    onStatus(VisionPerceptorStatus.Verifying)
                    when (val verification = withContext(Dispatchers.IO) { verifyAndMarkModel() }) {
                        ModelVerification.Ok -> onStatus(VisionPerceptorStatus.Ready)

                        is ModelVerification.SizeMismatch -> {
                            Log.w(
                                TAG,
                                "Descarga truncada: ${verification.actualBytes} de " +
                                    "${VisionPerceptorCatalog.MODEL_SIZE_BYTES} bytes."
                            )
                            runCatching { downloadManager.remove(id) }
                            modelFile.delete()
                            verificationMarker.delete()
                            onStatus(
                                VisionPerceptorStatus.Failed(
                                    VisionPerceptorCatalog.sizeMismatchMessage(
                                        verification.actualBytes
                                    )
                                )
                            )
                        }

                        is ModelVerification.HashMismatch -> {
                            Log.w(
                                TAG,
                                "Huella distinta: ${verification.actualSha256.take(16)}… " +
                                    "esperada ${VisionPerceptorCatalog.MODEL_SHA256.take(16)}…"
                            )
                            runCatching { downloadManager.remove(id) }
                            modelFile.delete()
                            verificationMarker.delete()
                            onStatus(
                                VisionPerceptorStatus.Failed(
                                    VisionPerceptorCatalog.hashMismatchMessage(
                                        verification.actualSha256
                                    )
                                )
                            )
                        }
                    }
                    clearDownloadId(id)
                    return
                }

                DownloadManager.STATUS_FAILED -> {
                    runCatching { downloadManager.remove(id) }
                    modelFile.takeIf { !isInstalled() }?.delete()
                    verificationMarker.takeIf { !isInstalled() }?.delete()
                    clearDownloadId(id)
                    onStatus(VisionPerceptorStatus.Failed(downloadFailureMessage(row.reason)))
                    return
                }

                DownloadManager.STATUS_PENDING,
                DownloadManager.STATUS_RUNNING,
                DownloadManager.STATUS_PAUSED -> {
                    val total = row.totalBytes.takeIf { it > 0L }
                        ?: VisionPerceptorCatalog.MODEL_SIZE_BYTES
                    val downloaded = row.downloadedBytes.coerceIn(0L, total)
                    val percent = ((downloaded * 100L) / total).toInt().coerceIn(0, 100)
                    onStatus(
                        VisionPerceptorStatus.Downloading(percent, downloaded, total)
                    )
                }

                else -> {
                    onStatus(
                        VisionPerceptorStatus.Failed(
                            "Estado de descarga desconocido. Puedes volver a intentarlo."
                        )
                    )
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

    /** Borra la instalación verificada; la próxima consulta vuelve a ofrecer la descarga. */
    suspend fun deleteInstallation(): Boolean = withContext(Dispatchers.IO) {
        val borrado = runCatching {
            val modelo = modelFile.delete()
            val marcador = verificationMarker.delete() || !verificationMarker.exists()
            modelo && marcador
        }.getOrDefault(false)
        preferences.edit().remove(KEY_DOWNLOAD_ID).apply()
        borrado
    }

    private fun verifyAndMarkModel(): ModelVerification {
        if (!modelFile.isFile) {
            return ModelVerification.SizeMismatch(0L)
        }
        val actualBytes = modelFile.length()
        if (actualBytes != VisionPerceptorCatalog.MODEL_SIZE_BYTES) {
            return ModelVerification.SizeMismatch(actualBytes)
        }
        val digest = MessageDigest.getInstance("SHA-256")
        modelFile.inputStream().buffered(BUFFER_SIZE).use { input ->
            val buffer = ByteArray(BUFFER_SIZE)
            while (true) {
                val count = input.read(buffer)
                if (count < 0) break
                digest.update(buffer, 0, count)
            }
        }
        val actual = digest.digest().joinToString("") { byte -> "%02x".format(byte) }
        if (!actual.equals(VisionPerceptorCatalog.MODEL_SHA256, ignoreCase = true)) {
            return ModelVerification.HashMismatch(actual)
        }
        verificationMarker.writeText(
            VisionPerceptorCatalog.MODEL_SHA256,
            Charsets.US_ASCII
        )
        return ModelVerification.Ok
    }

    private fun queryDownload(id: Long): DownloadRow? {
        val cursor = downloadManager.query(DownloadManager.Query().setFilterById(id)) ?: return null
        return cursor.use { row ->
            if (!row.moveToFirst()) return@use null
            DownloadRow(
                status = row.getIntColumn(DownloadManager.COLUMN_STATUS),
                reason = row.getIntColumn(DownloadManager.COLUMN_REASON),
                downloadedBytes = row.getLongColumn(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR),
                totalBytes = row.getLongColumn(DownloadManager.COLUMN_TOTAL_SIZE_BYTES)
            )
        }
    }

    private fun statusFromRow(row: DownloadRow): VisionPerceptorStatus = when (row.status) {
        DownloadManager.STATUS_SUCCESSFUL -> VisionPerceptorStatus.Verifying
        DownloadManager.STATUS_PENDING,
        DownloadManager.STATUS_RUNNING,
        DownloadManager.STATUS_PAUSED -> {
            val total = row.totalBytes.takeIf { it > 0L }
                ?: VisionPerceptorCatalog.MODEL_SIZE_BYTES
            val downloaded = row.downloadedBytes.coerceIn(0L, total)
            VisionPerceptorStatus.Downloading(
                percent = ((downloaded * 100L) / total).toInt().coerceIn(0, 100),
                downloadedBytes = downloaded,
                totalBytes = total
            )
        }
        DownloadManager.STATUS_FAILED -> VisionPerceptorStatus.Failed(
            downloadFailureMessage(row.reason)
        )
        else -> VisionPerceptorStatus.NotInstalled
    }

    private fun downloadFailureMessage(reason: Int): String = when (reason) {
        DownloadManager.ERROR_INSUFFICIENT_SPACE ->
            "No hay espacio suficiente para descargar el perceptor visual."
        DownloadManager.ERROR_CANNOT_RESUME ->
            "Android no pudo reanudar la descarga. Cancélala e inténtalo de nuevo."
        DownloadManager.ERROR_DEVICE_NOT_FOUND ->
            "No se encontró almacenamiento disponible para guardar el modelo."
        else ->
            "No se pudo descargar el modelo. Revisa la conexión y vuelve a intentarlo."
    }

    private fun clearDownloadId(id: Long) {
        if (currentDownloadId() == id) preferences.edit().remove(KEY_DOWNLOAD_ID).apply()
    }

    private fun Cursor.getIntColumn(name: String): Int = getInt(getColumnIndexOrThrow(name))
    private fun Cursor.getLongColumn(name: String): Long = getLong(getColumnIndexOrThrow(name))

    private data class DownloadRow(
        val status: Int,
        val reason: Int,
        val downloadedBytes: Long,
        val totalBytes: Long
    )

    companion object {
        private const val TAG = "VisionPerceptorInstaller"

        private const val PREFS_NAME = "vision_perceptor_download"
        private const val KEY_DOWNLOAD_ID = "fastvlm_05b_download_id"
        private const val INVALID_DOWNLOAD_ID = -1L
        private const val BUFFER_SIZE = 1024 * 1024
        private const val POLL_INTERVAL_MS = 700L
        private val ACTIVE_STATUSES = setOf(
            DownloadManager.STATUS_PENDING,
            DownloadManager.STATUS_RUNNING,
            DownloadManager.STATUS_PAUSED
        )
    }
}
