package com.example.marionettassistant.data.local

import android.graphics.BitmapFactory
import com.google.android.gms.tasks.Task
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlin.coroutines.resume

/**
 * Lectura de texto en pantalla con ML Kit (on-device, latencia típica 30–120 ms).
 *
 * Es la capa más rentable del pipeline: convierte una captura en texto utilizable sin cargar
 * ningún modelo grande y funciona en cualquier teléfono. El reconocedor es local y no envía
 * la imagen a ningún servicio.
 *
 * Todo el trabajo ocurre en [Dispatchers.IO] y el bitmap intermedio se libera siempre.
 */
class ScreenOcrReader {

    private val recognizer by lazy {
        TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
    }

    /**
     * Reconoce el texto de una captura JPEG/PNG.
     *
     * @return líneas en orden de lectura, o `null` si la imagen no se pudo decodificar o el
     *   reconocimiento falló. Un `null` hace que el llamador use la ruta anterior.
     */
    suspend fun readLines(imageBytes: ByteArray): List<String>? = withContext(Dispatchers.IO) {
        val bitmap = runCatching { BitmapFactory.decodeByteArray(imageBytes, 0, imageBytes.size) }
            .getOrNull() ?: return@withContext null
        try {
            val image = InputImage.fromBitmap(bitmap, 0)
            val result = recognizer.process(image).awaitOrNull() ?: return@withContext null
            result.textBlocks
                .flatMap { block -> block.lines }
                .map { line -> line.text.trim() }
                .filter { it.isNotEmpty() }
        } catch (_: Exception) {
            null
        } finally {
            bitmap.recycle()
        }
    }

    fun close() {
        runCatching { recognizer.close() }
    }

    private suspend fun <T> Task<T>.awaitOrNull(): T? = suspendCancellableCoroutine { continuation ->
        addOnSuccessListener { value -> if (continuation.isActive) continuation.resume(value) }
        addOnFailureListener { if (continuation.isActive) continuation.resume(null) }
        addOnCanceledListener { if (continuation.isActive) continuation.resume(null) }
    }
}
