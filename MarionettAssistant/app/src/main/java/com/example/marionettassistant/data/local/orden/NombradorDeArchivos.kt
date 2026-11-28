package com.example.marionettassistant.data.local.orden

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import com.example.marionettassistant.data.local.LocalHistoryTurn
import com.example.marionettassistant.data.local.LocalModelRepository
import com.example.marionettassistant.data.local.ScreenOcrReader
import com.example.marionettassistant.domain.orden.SaneadorDeNombres
import java.io.ByteArrayOutputStream
import java.io.File

/**
 * Propone nombres legibles para archivos crípticos, SIEMPRE con señales
 * locales: texto plano directo, primera página de PDF pasada por OCR, u OCR
 * de la imagen. La propuesta la hace Gemma local y pasa por el
 * [SaneadorDeNombres]; si cualquiera de los pasos falla, el archivo se queda
 * con su nombre — renombrar es un lujo, no una necesidad.
 *
 * Todo on-device: ni el contenido ni el nombre salen del teléfono.
 */
class NombradorDeArchivos(
    private val modelo: LocalModelRepository,
    private val ocr: ScreenOcrReader
) {

    /**
     * @return nombre nuevo saneado (con extensión) o null si no hay señales
     *   suficientes o el modelo no propuso nada útil.
     */
    suspend fun proponerNombre(ruta: String): String? {
        val archivo = File(ruta)
        if (!archivo.isFile) return null
        val extension = archivo.extension.lowercase()
        val señales = when (extension) {
            "txt", "md", "csv" -> leerTextoPlano(archivo)
            "pdf" -> ocrPrimeraPaginaPdf(archivo)
            "jpg", "jpeg", "png", "webp" -> ocrImagen(archivo)
            else -> null
        } ?: return null
        if (señales.isBlank() || señales.length < 25) return null

        val respuesta = runCatching {
            modelo.generate(
                systemInstruction = INSTRUCCION,
                history = emptyList<LocalHistoryTurn>(),
                userMessage = "Contenido:\n${señales.take(900)}\n\nNombre actual: ${archivo.name}",
                maxOutputTokens = 24
            )
        }.getOrNull()?.text ?: return null

        return SaneadorDeNombres.sanear(respuesta, extension)
    }

    private fun leerTextoPlano(archivo: File): String? = runCatching {
        archivo.inputStream().bufferedReader().use { lector ->
            val buffer = CharArray(1200)
            val leidos = lector.read(buffer)
            if (leidos <= 0) null else String(buffer, 0, leidos)
        }
    }.getOrNull()

    private suspend fun ocrImagen(archivo: File): String? = runCatching {
        val opciones = BitmapFactory.Options().apply { inSampleSize = 2 }
        val bitmap = BitmapFactory.decodeFile(archivo.absolutePath, opciones) ?: return null
        val lineas = ocr.readLines(aBytes(bitmap))
        bitmap.recycle()
        lineas?.joinToString("\n")
    }.getOrNull()

    private suspend fun ocrPrimeraPaginaPdf(archivo: File): String? = runCatching {
        ParcelFileDescriptor.open(archivo, ParcelFileDescriptor.MODE_READ_ONLY).use { fd ->
            PdfRenderer(fd).use { renderer ->
                if (renderer.pageCount == 0) return null
                renderer.openPage(0).use { pagina ->
                    val escala = 1.6f
                    val bitmap = Bitmap.createBitmap(
                        (pagina.width * escala).toInt().coerceAtMost(1600),
                        (pagina.height * escala).toInt().coerceAtMost(2200),
                        Bitmap.Config.ARGB_8888
                    )
                    bitmap.eraseColor(android.graphics.Color.WHITE)
                    pagina.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                    val lineas = ocr.readLines(aBytes(bitmap))
                    bitmap.recycle()
                    lineas?.joinToString("\n")
                }
            }
        }
    }.getOrNull()

    private fun aBytes(bitmap: Bitmap): ByteArray {
        val salida = ByteArrayOutputStream()
        bitmap.compress(Bitmap.CompressFormat.JPEG, 82, salida)
        return salida.toByteArray()
    }

    private companion object {
        val INSTRUCCION = """
            Eres un archivista. Te doy el contenido (o el texto visible) de un archivo.
            Responde SOLO un nombre de archivo corto y descriptivo en español, sin extensión,
            sin comillas y sin explicaciones. Máximo 6 palabras separadas por guion bajo.
            Ejemplo de respuesta: Recibo_Luz_Octubre_2026
        """.trimIndent()
    }
}
