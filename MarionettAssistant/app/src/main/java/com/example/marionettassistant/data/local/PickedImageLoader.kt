package com.example.marionettassistant.data.local

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.provider.OpenableColumns
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream

/**
 * Convierte la imagen elegida por la persona en un JPEG pequeño, listo para analizar.
 *
 * Se reduce antes de nada porque una foto de 12 MP no aporta nada al OCR ni al perceptor y sí
 * cuesta memoria: 1280 px de lado es lo mismo que usa la captura de pantalla. El archivo
 * original nunca se copia ni se guarda; se lee del `content://` y se descarta.
 */
class PickedImageLoader(private val context: Context) {

    data class LoadedImage(
        val bytes: ByteArray,
        val displayName: String,
        val width: Int,
        val height: Int,
        val thumbnail: Bitmap
    )

    /**
     * @return la imagen reducida, o `null` si el URI no es una imagen legible, supera el tope
     *   incluso tras reducirla, o el sistema no deja abrirla.
     */
    suspend fun load(uri: Uri): LoadedImage? = withContext(Dispatchers.IO) {
        val mimeType = runCatching { context.contentResolver.getType(uri) }.getOrNull()
        if (!ImageAttachmentPlan.isSupportedMimeType(mimeType)) return@withContext null

        val name = runCatching { queryDisplayName(uri) }.getOrNull()
            ?.takeIf { it.isNotBlank() }
            ?: "imagen"

        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        var boundsStream: java.io.InputStream? = null
        try {
            boundsStream = context.contentResolver.openInputStream(uri)
            if (boundsStream != null) BitmapFactory.decodeStream(boundsStream, null, bounds)
        } catch (_: Exception) {
            return@withContext null
        } finally {
            runCatching { boundsStream?.close() }
        }
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return@withContext null

        val decodeOptions = BitmapFactory.Options().apply {
            inSampleSize = sampleSizeFor(bounds.outWidth, bounds.outHeight)
        }
        var decodeStream: java.io.InputStream? = null
        val decoded = try {
            decodeStream = context.contentResolver.openInputStream(uri)
            decodeStream?.let { BitmapFactory.decodeStream(it, null, decodeOptions) }
        } catch (_: Exception) {
            null
        } finally {
            runCatching { decodeStream?.close() }
        } ?: return@withContext null

        var scaled: Bitmap? = null
        try {
            scaled = scaleToFit(decoded)
            val bytes = compress(scaled) ?: return@withContext null
            val thumbnail = Bitmap.createScaledBitmap(scaled, THUMBNAIL_PX, THUMBNAIL_PX, true)
            LoadedImage(
                bytes = bytes,
                displayName = name,
                width = scaled.width,
                height = scaled.height,
                thumbnail = thumbnail
            )
        } finally {
            // Se liberan las copias intermedias; la miniatura devuelta sigue viva.
            if (scaled != null && scaled !== decoded) scaled.recycle()
            if (!decoded.isRecycled) decoded.recycle()
        }
    }

    /** Tamaño de muestreo potencia de dos: decodifica sin cargar la foto entera en memoria. */
    fun sampleSizeFor(width: Int, height: Int): Int {
        var sample = 1
        var longest = maxOf(width, height)
        while (longest / 2 >= ImageAttachmentPlan.MAX_DIMENSION_PX) {
            longest /= 2
            sample *= 2
        }
        return sample
    }

    private fun scaleToFit(bitmap: Bitmap): Bitmap {
        val longest = maxOf(bitmap.width, bitmap.height)
        if (longest <= ImageAttachmentPlan.MAX_DIMENSION_PX) return bitmap
        val factor = ImageAttachmentPlan.MAX_DIMENSION_PX.toFloat() / longest
        val width = (bitmap.width * factor).toInt().coerceAtLeast(1)
        val height = (bitmap.height * factor).toInt().coerceAtLeast(1)
        return Bitmap.createScaledBitmap(bitmap, width, height, true)
    }

    /** Comprime bajando calidad si hace falta para respetar el tope de bytes. */
    private fun compress(bitmap: Bitmap): ByteArray? {
        for (quality in QUALITIES) {
            val output = ByteArrayOutputStream()
            if (!bitmap.compress(Bitmap.CompressFormat.JPEG, quality, output)) return null
            val bytes = output.toByteArray()
            if (bytes.size <= ImageAttachmentPlan.MAX_IMAGE_BYTES) return bytes
        }
        return null
    }

    private fun queryDisplayName(uri: Uri): String? {
        val cursor = context.contentResolver.query(
            uri,
            arrayOf(OpenableColumns.DISPLAY_NAME),
            null,
            null,
            null
        ) ?: return null
        return try {
            if (cursor.moveToFirst()) cursor.getString(0) else null
        } finally {
            cursor.close()
        }
    }

    private companion object {
        const val THUMBNAIL_PX = 128
        val QUALITIES = intArrayOf(82, 70, 60, 50)
    }
}
