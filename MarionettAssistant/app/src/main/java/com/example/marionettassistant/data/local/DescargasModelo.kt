package com.example.marionettassistant.data.local

import android.app.DownloadManager
import android.content.SharedPreferences
import android.database.Cursor

/**
 * Auditoría Ponytail (1.59.0): `queryDownload` y `clearDownloadId`
 * estaban copiados BYTE a BYTE en OfflineModelInstaller y
 * VisionPerceptorInstaller — una sola implementación aquí.
 */
object DescargasModelo {

    data class Fila(
        val status: Int,
        val reason: Int,
        val downloadedBytes: Long,
        val totalBytes: Long
    )

    fun consulta(dm: DownloadManager, id: Long): Fila? {
        val cursor = dm.query(DownloadManager.Query().setFilterById(id)) ?: return null
        return cursor.use { row ->
            if (!row.moveToFirst()) return@use null
            Fila(
                status = row.getIntColumn(DownloadManager.COLUMN_STATUS),
                reason = row.getIntColumn(DownloadManager.COLUMN_REASON),
                downloadedBytes = row.getLongColumn(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR),
                totalBytes = row.getLongColumn(DownloadManager.COLUMN_TOTAL_SIZE_BYTES)
            )
        }
    }

    fun limpiarIdSiCoincide(
        preferences: SharedPreferences,
        clave: String,
        idActual: Long?,
        id: Long
    ) {
        if (idActual == id) preferences.edit().remove(clave).apply()
    }

    private fun Cursor.getIntColumn(name: String): Int = getInt(getColumnIndexOrThrow(name))
    private fun Cursor.getLongColumn(name: String): Long = getLong(getColumnIndexOrThrow(name))
}
