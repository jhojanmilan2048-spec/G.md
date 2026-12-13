package com.example.marionettassistant.data.local

import android.content.ContentResolver
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Rect
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.provider.OpenableColumns
import android.util.Xml
import org.xmlpull.v1.XmlPullParser
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.BufferedInputStream
import java.io.IOException
import java.io.InputStreamReader
import java.util.Locale
import java.util.zip.ZipInputStream
import kotlin.math.max
import kotlin.math.min

sealed class LocalDocumentPayload {
    abstract val displayName: String
    abstract val truncated: Boolean

    data class Text(
        override val displayName: String,
        val content: String,
        override val truncated: Boolean
    ) : LocalDocumentPayload()

    data class Images(
        override val displayName: String,
        val pages: List<ByteArray>,
        override val truncated: Boolean
    ) : LocalDocumentPayload() {
        fun clear() = pages.forEach { it.fill(0) }
    }

    data class Unsupported(
        override val displayName: String,
        val mimeType: String?
    ) : LocalDocumentPayload() {
        override val truncated: Boolean = false
    }
}

/**
 * Extrae texto o páginas-imagen exclusivamente desde una URI elegida con SAF.
 * No copia el archivo a almacenamiento compartido ni persiste su contenido.
 */
class LocalDocumentReader(private val resolver: ContentResolver) {

    fun read(uri: Uri): LocalDocumentPayload {
        if (uri.scheme != "content") throw IOException("Selecciona el archivo desde el selector de Android.")
        val displayName = readDisplayName(uri)
        val mimeType = runCatching { resolver.getType(uri) }.getOrNull()?.lowercase(Locale.ROOT)
        val extension = displayName.substringAfterLast('.', "").lowercase(Locale.ROOT)

        checkKnownFileSize(uri)
        return when {
            extension in TEXT_EXTENSIONS || mimeType in TEXT_MIME_TYPES -> readText(uri, displayName)
            extension == "docx" || mimeType == DOCX_MIME -> readDocx(uri, displayName)
            extension == "xlsx" || mimeType == XLSX_MIME -> readXlsx(uri, displayName)
            extension == "pdf" || mimeType == "application/pdf" -> readPdf(uri, displayName)
            mimeType?.startsWith("image/") == true || extension in IMAGE_EXTENSIONS -> readImage(uri, displayName)
            else -> LocalDocumentPayload.Unsupported(displayName, mimeType)
        }
    }

    private fun readText(uri: Uri, displayName: String): LocalDocumentPayload.Text {
        val input = resolver.openInputStream(uri) ?: throw IOException("No se pudo abrir el archivo seleccionado.")
        var truncated = false
        val text = input.use { stream ->
            InputStreamReader(stream, Charsets.UTF_8).buffered().use { reader ->
                val output = StringBuilder()
                val buffer = CharArray(2_048)
                while (output.length < MAX_EXTRACTED_CHARS) {
                    val count = reader.read(buffer, 0, min(buffer.size, MAX_EXTRACTED_CHARS - output.length))
                    if (count < 0) break
                    output.append(buffer, 0, count)
                }
                if (output.length >= MAX_EXTRACTED_CHARS) truncated = reader.read() != -1
                output.toString().removePrefix("\uFEFF")
            }
        }
        if (text.isBlank()) throw IOException("El documento no contiene texto legible.")
        val numbered = LocalDocumentTextFormatter.numberLines(text, MAX_EXTRACTED_CHARS)
        return LocalDocumentPayload.Text(
            displayName,
            numbered.content,
            truncated || numbered.truncated
        )
    }

    private fun readDocx(uri: Uri, displayName: String): LocalDocumentPayload.Text {
        val entries = readZipEntries(uri) { name -> name == "word/document.xml" }
        val xml = entries["word/document.xml"] ?: throw IOException("El DOCX no contiene el documento principal.")
        val text = StringBuilder()
        val parser = safeXmlParser(xml)
        var paragraphNumber = 0
        var event = parser.eventType
        while (event != XmlPullParser.END_DOCUMENT && text.length < MAX_EXTRACTED_CHARS) {
            if (event == XmlPullParser.START_TAG && parser.name == "p") {
                paragraphNumber++
                if (text.isNotEmpty()) text.append('\n')
                text.append("Párrafo $paragraphNumber: ")
            } else if (event == XmlPullParser.START_TAG && parser.name == "t") {
                text.append(parser.nextText())
            } else if (event == XmlPullParser.END_TAG && parser.name == "p") {
                text.append('\n')
            }
            event = parser.next()
        }
        val result = text.toString().trim()
        if (result.isBlank()) throw IOException("No se pudo extraer texto del DOCX.")
        return LocalDocumentPayload.Text(displayName, result.take(MAX_EXTRACTED_CHARS), result.length >= MAX_EXTRACTED_CHARS)
    }

    private fun readXlsx(uri: Uri, displayName: String): LocalDocumentPayload.Text {
        val entries = readZipEntries(uri) { name ->
            name == "xl/sharedStrings.xml" ||
                (name.startsWith("xl/worksheets/sheet") && name.endsWith(".xml"))
        }
        val sharedStrings = entries["xl/sharedStrings.xml"]?.let(::parseSharedStrings).orEmpty()
        val sheetEntries = entries.keys
            .filter { it.startsWith("xl/worksheets/sheet") && it.endsWith(".xml") }
            .sortedBy { it.substringAfterLast("sheet").substringBefore(".xml").toIntOrNull() ?: Int.MAX_VALUE }
            .take(MAX_XLSX_SHEETS)
        if (sheetEntries.isEmpty()) throw IOException("El XLSX no contiene hojas de cálculo legibles.")

        val output = StringBuilder()
        var truncated = sharedStrings.size >= MAX_XLSX_SHARED_STRINGS || sheetEntries.size >= MAX_XLSX_SHEETS
        for ((index, path) in sheetEntries.withIndex()) {
            if (output.length >= MAX_EXTRACTED_CHARS) {
                truncated = true
                break
            }
            output.append("Hoja ${index + 1}:\n")
            output.append(parseWorksheet(entries.getValue(path), sharedStrings, MAX_EXTRACTED_CHARS - output.length))
            output.append('\n')
        }
        val result = output.toString().trim().take(MAX_EXTRACTED_CHARS)
        if (result.isBlank()) throw IOException("No se pudo extraer texto del XLSX.")
        return LocalDocumentPayload.Text(displayName, result, truncated || output.length >= MAX_EXTRACTED_CHARS)
    }

    private fun readPdf(uri: Uri, displayName: String): LocalDocumentPayload.Images {
        val descriptor: ParcelFileDescriptor = resolver.openFileDescriptor(uri, "r")
            ?: throw IOException("El proveedor del documento no permite abrir el PDF.")
        val pages = mutableListOf<ByteArray>()
        try {
            PdfRenderer(descriptor).use { renderer ->
                if (renderer.pageCount < 1) throw IOException("El PDF no contiene páginas.")
                val pageCount = min(renderer.pageCount, MAX_PDF_PAGES)
                for (index in 0 until pageCount) {
                    val page = renderer.openPage(index)
                    try {
                        val scale = min(
                            MAX_IMAGE_DIMENSION.toFloat() / page.width,
                            MAX_IMAGE_DIMENSION.toFloat() / page.height
                        ).coerceAtMost(1f)
                        val width = max(1, (page.width * scale).toInt())
                        val height = max(1, (page.height * scale).toInt())
                        val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
                        try {
                            bitmap.eraseColor(Color.WHITE)
                            val transform = Matrix().apply { setScale(scale, scale) }
                            page.render(bitmap, null, transform, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                            pages += bitmapToJpeg(bitmap)
                        } finally {
                            bitmap.recycle()
                        }
                    } finally {
                        page.close()
                    }
                }
                return LocalDocumentPayload.Images(
                    displayName = displayName,
                    pages = pages,
                    truncated = renderer.pageCount > MAX_PDF_PAGES
                )
            }
        } catch (error: Exception) {
            pages.forEach { it.fill(0) }
            throw IOException("No se pudo leer el PDF. Si tiene contraseña, ábrelo con una app compatible.", error)
        } finally {
            descriptor.close()
        }
    }

    private fun readImage(uri: Uri, displayName: String): LocalDocumentPayload.Images {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        val boundsStream = resolver.openInputStream(uri)
            ?: throw IOException("No se pudo abrir la imagen seleccionada.")
        boundsStream.use { BitmapFactory.decodeStream(it, null, bounds) }
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) throw IOException("La imagen no tiene dimensiones válidas.")

        var sampleSize = 1
        while (max(bounds.outWidth / sampleSize, bounds.outHeight / sampleSize) > MAX_IMAGE_DIMENSION) {
            sampleSize *= 2
        }
        val options = BitmapFactory.Options().apply { inSampleSize = sampleSize }
        val decoded = resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, options) }
            ?: throw IOException("No se pudo decodificar la imagen.")
        val normalized = try {
            val scale = min(
                MAX_IMAGE_DIMENSION.toFloat() / decoded.width,
                MAX_IMAGE_DIMENSION.toFloat() / decoded.height
            ).coerceAtMost(1f)
            val width = max(1, (decoded.width * scale).toInt())
            val height = max(1, (decoded.height * scale).toInt())
            Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888).also { output ->
                output.eraseColor(Color.WHITE)
                Canvas(output).drawBitmap(decoded, null, Rect(0, 0, width, height), null)
            }
        } finally {
            decoded.recycle()
        }
        return try {
            LocalDocumentPayload.Images(displayName, listOf(bitmapToJpeg(normalized)), truncated = false)
        } finally {
            normalized.recycle()
        }
    }

    private fun bitmapToJpeg(bitmap: Bitmap): ByteArray {
        var scale = 1f
        while (scale >= MIN_BITMAP_SCALE) {
            val width = max(1, (bitmap.width * scale).toInt())
            val height = max(1, (bitmap.height * scale).toInt())
            val scaled = if (width == bitmap.width && height == bitmap.height) {
                bitmap
            } else {
                Bitmap.createScaledBitmap(bitmap, width, height, true)
            }
            try {
                for (quality in JPEG_QUALITIES) {
                    val output = ByteArrayOutputStream()
                    if (!scaled.compress(Bitmap.CompressFormat.JPEG, quality, output)) {
                        throw IOException("No se pudo codificar la imagen seleccionada.")
                    }
                    val bytes = output.toByteArray()
                    if (bytes.size <= MAX_IMAGE_BYTES) return bytes
                    bytes.fill(0)
                }
            } finally {
                if (scaled !== bitmap) scaled.recycle()
            }
            scale *= BITMAP_SCALE_STEP
        }
        throw IOException("La imagen supera el límite local de tamaño.")
    }

    private fun readZipEntries(
        uri: Uri,
        shouldCapture: (String) -> Boolean
    ): Map<String, ByteArray> {
        val source = resolver.openInputStream(uri) ?: throw IOException("No se pudo abrir el paquete Office.")
        val captured = linkedMapOf<String, ByteArray>()
        var entryCount = 0
        var inflatedBytes = 0L
        source.use { raw ->
            ZipInputStream(BufferedInputStream(raw)).use { zip ->
                while (true) {
                    val entry = zip.nextEntry ?: break
                    if (++entryCount > MAX_ZIP_ENTRIES) throw IOException("El paquete Office contiene demasiadas partes.")
                    val isXlsxSheet = entry.name.startsWith("xl/worksheets/sheet") && entry.name.endsWith(".xml")
                    val captureAllowed = when {
                        entry.name == "xl/sharedStrings.xml" -> entry.name !in captured
                        isXlsxSheet -> captured.keys.count {
                            it.startsWith("xl/worksheets/sheet") && it.endsWith(".xml")
                        } < MAX_XLSX_SHEETS
                        else -> captured.size < MAX_CAPTURED_ZIP_ENTRIES
                    }
                    val capture = shouldCapture(entry.name) && captureAllowed
                    val output = if (capture) ByteArrayOutputStream() else null
                    val buffer = ByteArray(8_192)
                    while (true) {
                        val count = zip.read(buffer)
                        if (count < 0) break
                        inflatedBytes += count
                        if (inflatedBytes > MAX_ZIP_INFLATED_BYTES) {
                            throw IOException("El paquete Office supera el límite de lectura local.")
                        }
                        if (output != null) {
                            if (output.size() + count > MAX_ZIP_ENTRY_BYTES) {
                                throw IOException("Una parte del paquete Office es demasiado grande.")
                            }
                            output.write(buffer, 0, count)
                        }
                    }
                    if (output != null) captured[entry.name] = output.toByteArray()
                    zip.closeEntry()
                }
            }
        }
        return captured
    }

    private fun parseSharedStrings(xml: ByteArray): List<String> {
        val parser = safeXmlParser(xml)
        val result = mutableListOf<String>()
        var current: StringBuilder? = null
        var event = parser.eventType
        while (event != XmlPullParser.END_DOCUMENT && result.size < MAX_XLSX_SHARED_STRINGS) {
            when {
                event == XmlPullParser.START_TAG && parser.name == "si" -> current = StringBuilder()
                event == XmlPullParser.START_TAG && parser.name == "t" && current != null ->
                    current.append(parser.nextText())
                event == XmlPullParser.END_TAG && parser.name == "si" && current != null -> {
                    result += current.toString()
                    current = null
                }
            }
            event = parser.next()
        }
        return result
    }

    private fun parseWorksheet(xml: ByteArray, sharedStrings: List<String>, outputLimit: Int): String {
        val parser = safeXmlParser(xml)
        val output = StringBuilder()
        var cellRef = ""
        var cellType = ""
        var cellValue = StringBuilder()
        var inCell = false
        var event = parser.eventType
        while (event != XmlPullParser.END_DOCUMENT && output.length < outputLimit) {
            when {
                event == XmlPullParser.START_TAG && parser.name == "c" -> {
                    inCell = true
                    cellRef = parser.getAttributeValue(null, "r").orEmpty()
                    cellType = parser.getAttributeValue(null, "t").orEmpty()
                    cellValue = StringBuilder()
                }
                event == XmlPullParser.START_TAG && inCell && (parser.name == "v" || parser.name == "t") ->
                    cellValue.append(parser.nextText())
                event == XmlPullParser.END_TAG && parser.name == "c" && inCell -> {
                    val raw = cellValue.toString()
                    val value = if (cellType == "s") {
                        sharedStrings.getOrNull(raw.toIntOrNull() ?: -1) ?: raw
                    } else raw
                    if (value.isNotBlank()) {
                        if (cellRef.isNotBlank()) output.append(cellRef).append(": ")
                        output.append(value).append('\n')
                    }
                    inCell = false
                }
            }
            event = parser.next()
        }
        return output.toString()
    }

    private fun safeXmlParser(bytes: ByteArray): XmlPullParser {
        val parser = Xml.newPullParser()
        parser.setFeature(XmlPullParser.FEATURE_PROCESS_NAMESPACES, true)
        runCatching { parser.setFeature(XmlPullParser.FEATURE_PROCESS_DOCDECL, false) }
        parser.setInput(ByteArrayInputStream(bytes), "UTF-8")
        return parser
    }

    private fun readDisplayName(uri: Uri): String {
        val value = resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
            ?.use { cursor ->
                val column = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                if (cursor.moveToFirst() && column >= 0) cursor.getString(column) else null
            }
        return value?.substringAfterLast('/')?.take(MAX_NAME_CHARS)?.takeIf { it.isNotBlank() }
            ?: "documento"
    }

    private fun checkKnownFileSize(uri: Uri) {
        val size = resolver.query(uri, arrayOf(OpenableColumns.SIZE), null, null, null)
            ?.use { cursor ->
                val column = cursor.getColumnIndex(OpenableColumns.SIZE)
                if (cursor.moveToFirst() && column >= 0 && !cursor.isNull(column)) cursor.getLong(column) else null
            }
        if (size != null && size > MAX_SOURCE_FILE_BYTES) {
            throw IOException("El archivo supera el límite local de ${MAX_SOURCE_FILE_MB} MB.")
        }
    }

    companion object {
        const val MAX_EXTRACTED_CHARS = 4_500
        const val MAX_PDF_PAGES = 5
        const val MAX_IMAGE_BYTES = 1_450_000
        private const val MAX_SOURCE_FILE_BYTES = 50_000_000L
        private const val MAX_SOURCE_FILE_MB = 50
        private const val MAX_IMAGE_DIMENSION = 1_280
        private const val MAX_NAME_CHARS = 120
        private const val MAX_ZIP_ENTRIES = 200
        private const val MAX_ZIP_ENTRY_BYTES = 8 * 1024 * 1024
        private const val MAX_ZIP_INFLATED_BYTES = 32L * 1024 * 1024
        private const val MAX_XLSX_SHEETS = 5
        const val PROMPT_RESUMEN_DOC =
            "Resume el documento dado en español, en3 a5 frases naturales y " +
            "sin listas. No inventes nada que no esté escrito; si es solo datos " +
            "crudos, di qué contiene y para qué serviría. Responde SOLO el resumen."
        private const val MAX_CAPTURED_ZIP_ENTRIES = MAX_XLSX_SHEETS + 1
        private const val MAX_XLSX_SHARED_STRINGS = 20_000
        private const val MIN_BITMAP_SCALE = 0.35f
        private const val BITMAP_SCALE_STEP = 0.75f
        private val JPEG_QUALITIES = listOf(88, 78, 68, 58)
        private val TEXT_EXTENSIONS = setOf("txt", "md", "csv")
        private val TEXT_MIME_TYPES = setOf("text/plain", "text/markdown", "text/csv")
        private val IMAGE_EXTENSIONS = setOf("png", "jpg", "jpeg", "webp", "bmp")
        private const val DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        private const val XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    }
}
