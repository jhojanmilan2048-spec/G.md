package com.example.marionettassistant.ui.avatar

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import android.util.Log
import com.example.marionettassistant.domain.avatar.SeleccionDeClips
import java.io.File
import java.io.InputStream
import java.util.zip.ZipInputStream

/**
 * VrmaLibrary.kt
 * ─────────────────────────────────────────────────────────────────────────────
 * Las animaciones `.vrma` que la persona importa desde su teléfono.
 *
 * **Por qué no vienen incluidas:** los paquetes que circulan por ahí mezclan
 * animaciones de un pack de pago (FUDASTORE) y conversiones hechas para Nerumi
 * a partir de videos con derechos. Eso no se puede redistribuir dentro de la
 * app; la persona sí puede importarlo en su propio teléfono, que es lo que hace
 * esta clase.
 *
 * Reglas:
 *  - Todo archivo se valida antes de aceptarse: cabecera GLB y extensión
 *    `VRMC_vrm_animation` (no basta con que se llame `.vrma`).
 *  - Se copia a `filesDir/anim`, que es lo único que el WebView puede leer.
 *  - Los nombres se sanean: nada de rutas, acentos raros ni mayúsculas que
 *    rompan la URL.
 *  - Nada de red: todo se lee del almacenamiento del dispositivo.
 */
object VrmaLibrary {

    private const val TAG = "VrmaLibrary"
    private const val CARPETA = "anim"
    private const val TAMANO_MAXIMO = 40L * 1024 * 1024
    const val CATEGORIA_BAILES = "Bailes"
    const val CATEGORIA_REPOSOS = "Reposos"
    const val CATEGORIA_SALUDOS = "Saludos"
    const val CATEGORIA_EXPLICACION = "Explicación"

    data class Clip(
        val nombre: String,
        val archivo: String,
        val tamanoKb: Long,
        val categoria: String,
        /** Ruta que entiende el WebView: `anim/...` (importada) o `assets/anim/...` (incluida). */
        val ruta: String,
        /** true si viene dentro del APK en assets/anim en vez de importada. */
        val incluida: Boolean = false
    )

    /** Carpeta interna que sirve el WebView. */
    fun carpeta(context: Context): File =
        File(context.filesDir, CARPETA).apply { if (!exists()) mkdirs() }

    /**
     * Lista ordenada por categoría, nombre y origen.
     *
     * Junta dos fuentes: las que la persona importó (`filesDir/anim`) y, si el
     * desarrollador decidió incluirlas al compilar, las de `assets/anim`. La app
     * se distribuye **sin ninguna** animación de terceros; la carpeta de assets
     * solo existe para quien tenga licencia para ello.
     */
    fun listar(context: Context): List<Clip> {
        val importadas = carpeta(context)
            .listFiles { f -> f.isFile && f.name.endsWith(".vrma", true) }
            .orEmpty()
            .map {
                Clip(
                    nombre = etiqueta(it.nameWithoutExtension),
                    archivo = it.name,
                    tamanoKb = it.length() / 1024,
                    categoria = categoria(it.nameWithoutExtension),
                    ruta = "$CARPETA/${it.name}"
                )
            }

        val incluidas = try {
            context.assets.list(CARPETA)
                ?.filter { it.endsWith(".vrma", true) }
                ?.map {
                    Clip(
                        nombre = etiqueta(it.substringBeforeLast('.')),
                        archivo = it,
                        tamanoKb = -1,
                        categoria = categoria(it.substringBeforeLast('.')),
                        ruta = "assets/$CARPETA/$it",
                        incluida = true
                    )
                }.orEmpty()
        } catch (e: Exception) {
            emptyList()
        }

        return (incluidas + importadas).sortedWith(
            compareBy({ ordenCategoria(it.categoria) }, { it.nombre })
        )
    }

    fun existe(context: Context): Boolean = listar(context).isNotEmpty()

    /** Resultado de una importación, para poder contarlo en la interfaz. */
    data class Resultado(
        val agregadas: Int = 0,
        val repetidas: Int = 0,
        val rechazadas: Int = 0,
        val detalleRechazos: List<String> = emptyList()
    ) {
        val total: Int get() = agregadas + repetidas + rechazadas
    }

    /**
     * Importa archivos sueltos o un ZIP completo (con subcarpetas).
     * Un ZIP se procesa en streaming: no se extrae a disco antes de validar.
     */
    fun importar(context: Context, uris: List<Uri>): Resultado {
        var agregadas = 0
        var repetidas = 0
        var rechazadas = 0
        val motivos = mutableListOf<String>()

        for (uri in uris) {
            val nombreOriginal = nombreDe(context, uri) ?: "archivo"
            val esZip = nombreOriginal.endsWith(".zip", ignoreCase = true) ||
                context.contentResolver.getType(uri)?.contains("zip", ignoreCase = true) == true

            if (esZip) {
                val r = importarZip(context, uri)
                agregadas += r.agregadas
                repetidas += r.repetidas
                rechazadas += r.rechazadas
                motivos += r.detalleRechazos
                continue
            }

            val destino = nombreSeguro(nombreOriginal)
            if (destino == null) {
                rechazadas++
                motivos += "$nombreOriginal: nombre no utilizable"
                continue
            }
            when (importarUno(context, uri, destino)) {
                Estado.AGREGADA -> agregadas++
                Estado.REPETIDA -> repetidas++
                Estado.RECHAZADA -> {
                    rechazadas++
                    motivos += "$nombreOriginal: no es un .vrma válido"
                }
            }
        }
        Log.i(TAG, "Importación: $agregadas nuevas, $repetidas repetidas, $rechazadas rechazadas")
        return Resultado(agregadas, repetidas, rechazadas, motivos.take(5))
    }

    private enum class Estado { AGREGADA, REPETIDA, RECHAZADA }

    private fun importarZip(context: Context, uri: Uri): Resultado {
        var agregadas = 0
        var repetidas = 0
        var rechazadas = 0
        val motivos = mutableListOf<String>()

        context.contentResolver.openInputStream(uri)?.use { entrada ->
            ZipInputStream(entrada.buffered()).use { zip ->
                var contador = 0
                while (true) {
                    val item = zip.nextEntry ?: break
                    if (item.isDirectory || !item.name.endsWith(".vrma", ignoreCase = true)) {
                        zip.closeEntry()
                        continue
                    }
                    if (++contador > 500) break // techo de seguridad
                    val destino = nombreSeguro(File(item.name).name)
                    if (destino == null) {
                        rechazadas++
                        continue
                    }
                    val bytes = zip.readBytesAcotados(TAMANO_MAXIMO)
                    when (guardar(context, destino, bytes)) {
                        Estado.AGREGADA -> agregadas++
                        Estado.REPETIDA -> repetidas++
                        Estado.RECHAZADA -> {
                            rechazadas++
                            motivos += File(item.name).name
                        }
                    }
                    zip.closeEntry()
                }
            }
        } ?: return Resultado(0, 0, 1, listOf("no se pudo abrir el ZIP"))
        return Resultado(agregadas, repetidas, rechazadas, motivos.take(5))
    }

    private fun importarUno(context: Context, uri: Uri, destino: String): Estado {
        val existente = File(carpeta(context), destino)
        if (existente.exists()) return Estado.REPETIDA
        val bytes = context.contentResolver.openInputStream(uri)?.use { it.readBytesAcotados(TAMANO_MAXIMO) }
            ?: return Estado.RECHAZADA
        return guardar(context, destino, bytes)
    }

    private fun guardar(context: Context, destino: String, bytes: ByteArray): Estado {
        if (bytes.size < 20 || !esVrmaValido(bytes)) return Estado.RECHAZADA
        val archivo = File(carpeta(context), destino)
        if (archivo.exists()) return Estado.REPETIDA
        return try {
            archivo.writeBytes(bytes)
            Estado.AGREGADA
        } catch (e: Exception) {
            Log.w(TAG, "No se pudo guardar $destino: ${e.message}")
            archivo.delete()
            Estado.RECHAZADA
        }
    }

    /**
     * Valida sin cargar el archivo entero: cabecera GLB y, en el primer bloque
     * JSON, la extensión `VRMC_vrm_animation`. Un archivo que se llame `.vrma`
     * pero sea otra cosa se rechaza aquí y no llega al motor.
     */
    fun esVrmaValido(bytes: ByteArray): Boolean {
        if (bytes.size < 20) return false
        // magia "glTF" + versión 2
        if (bytes[0] != 0x67.toByte() || bytes[1] != 0x6C.toByte() ||
            bytes[2] != 0x54.toByte() || bytes[3] != 0x46.toByte()
        ) return false
        if (bytes[4] != 2.toByte()) return false

        val largoJson = leerInt(bytes, 12) ?: return false
        if (largoJson <= 0 || 20 + largoJson > bytes.size) return false
        val tipo = leerInt(bytes, 16) ?: return false
        if (tipo != 0x4E4F534A) return false // "JSON"
        // Se busca el nombre de la extensión en el bloque JSON en crudo: es una
        // cadena única, así no hace falta parsear el JSON entero (ni org.json,
        // que no existe en las pruebas de JVM).
        val texto = String(bytes, 20, largoJson, Charsets.UTF_8)
        return texto.contains("\"VRMC_vrm_animation\"")
    }

    private fun leerInt(bytes: ByteArray, desde: Int): Int? {
        if (desde + 4 > bytes.size) return null
        return (bytes[desde].toInt() and 0xFF) or
            ((bytes[desde + 1].toInt() and 0xFF) shl 8) or
            ((bytes[desde + 2].toInt() and 0xFF) shl 16) or
            ((bytes[desde + 3].toInt() and 0xFF) shl 24)
    }

    private fun InputStream.readBytesAcotados(maximo: Long): ByteArray {
        val salida = java.io.ByteArrayOutputStream()
        val buffer = ByteArray(64 * 1024)
        var total = 0L
        while (true) {
            val leidos = read(buffer)
            if (leidos <= 0) break
            total += leidos
            if (total > maximo) throw IllegalStateException("archivo demasiado grande")
            salida.write(buffer, 0, leidos)
        }
        return salida.toByteArray()
    }

    /** Nombre de archivo seguro: sin rutas, sin acentos, sin espacios. */
    fun nombreSeguro(nombreOriginal: String): String? {
        val sinExtension = nombreOriginal.substringBeforeLast('.', nombreOriginal)
        val limpio = java.text.Normalizer.normalize(sinExtension, java.text.Normalizer.Form.NFD)
            .replace(Regex("\\p{Mn}+"), "")
            .replace(Regex("[^A-Za-z0-9._-]"), "-")
            .replace(Regex("-{2,}"), "-")
            .trim('-', '.')
            .take(60)
        return if (limpio.isBlank()) null else "$limpio.vrma"
    }

    /** Solo los clips que son bailes, para la reacción a la música. */
    fun bailes(context: Context): List<Clip> = bailes(context, PreferenciasClips.vetados(context))

    /** Bailes disponibles, dejando fuera lo que la persona vetó. */
    fun bailes(context: Context, vetados: Set<String>): List<Clip> =
        listar(context).filter { it.categoria == CATEGORIA_BAILES && it.archivo !in vetados }

    fun deCategoria(context: Context, categoria: String): List<Clip> =
        deCategoria(context, categoria, PreferenciasClips.vetados(context))

    fun deCategoria(context: Context, categoria: String, vetados: Set<String>): List<Clip> =
        listar(context).filter { it.categoria == categoria && it.archivo !in vetados }

    /** Un clip al azar de la categoría pedida, o `null` si no hay ninguno. */
    fun elegirDeCategoria(context: Context, categoria: String): Clip? =
        elegirDeCategoria(context, categoria, PreferenciasClips.vetados(context))

    fun elegirDeCategoria(context: Context, categoria: String, vetados: Set<String>): Clip? =
        deCategoria(context, categoria, vetados).randomOrNull()

    /**
     * Busca un clip por lo que dijo la persona: «baila boombastic».
     *
     * Devuelve la lista ordenada por parecido y **sin los vetados**; el primero
     * es el que hay que poner. Si el veto dejara la lista vacía, se devuelve
     * vacía: se prefiere no bailar antes que bailar lo vetado.
     */
    fun buscar(context: Context, consulta: String, categoria: String? = null): List<Clip> {
        val vetados = PreferenciasClips.vetados(context)
        val disponibles = listar(context).filter { it.archivo !in vetados }
        val base = if (categoria == null) disponibles else disponibles.filter { it.categoria == categoria }
        val ordenados = SeleccionDeClips.buscar(base.map { it.archivo }, consulta)
        val porArchivo = base.associateBy { it.archivo }
        return ordenados.mapNotNull { porArchivo[it] }
    }

    /**
     * Elige un baile al azar pero con peso.
     *
     * Las coreografías «raras» (el archivo lleva `rare`, como en Nerumi) salen
     * con un **1 %** de probabilidad cada una; el resto reparte el 99 %.
     *
     * @param aleatorio valor en [0, 1); se pasa desde fuera para poder probarlo.
     */
    /** Bailes ya sin vetar, con los favoritos pesando el doble. */
    fun elegirBaile(context: Context, aleatorio: Double): String? {
        val vetados = PreferenciasClips.vetados(context)
        val favoritos = PreferenciasClips.favoritos(context)
        val nombres = bailes(context, vetados).map { it.archivo }
        return SeleccionDeClips.elegir(nombres, favoritos, aleatorio)
    }

    fun elegirBaile(nombres: List<String>, aleatorio: Double): String? {
        if (nombres.isEmpty()) return null
        if (nombres.size == 1) return nombres.first()
        val raros = nombres.filter { esRaro(it) }
        val comunes = nombres.filterNot { esRaro(it) }
        val pesoRaro = 0.01 * raros.size
        val pesoComun = 0.99
        val total = pesoRaro + (if (comunes.isEmpty()) 0.0 else pesoComun)
        if (total <= 0) return nombres.first()

        var punto = aleatorio.coerceIn(0.0, 0.999999) * total
        if (comunes.isNotEmpty()) {
            if (punto < pesoComun) {
                val indice = (punto / pesoComun * comunes.size).toInt().coerceIn(0, comunes.size - 1)
                return comunes[indice]
            }
            punto -= pesoComun
        }
        val indice = (punto / pesoRaro * raros.size).toInt().coerceIn(0, raros.size - 1)
        return raros[indice]
    }

    fun esRaro(nombre: String): Boolean {
        val n = nombre.lowercase()
        return n.contains("rare") || n.contains("rara")
    }

    /** Nombre legible: "Dance50-boombastic" → "Dance50 boombastic". */
    fun etiqueta(nombre: String): String =
        nombre.replace('-', ' ').replace('_', ' ').trim().replaceFirstChar { it.uppercase() }

    fun categoria(nombre: String): String {
        val n = nombre.lowercase()
        return when {
            n.contains("dance") -> "Bailes"
            // Los saludos mandan aunque el archivo se llame "Idle16_WaveHands".
            n.contains("greet") || n.contains("wave") || n.contains("bow") || n.contains("curtsy") -> "Saludos"
            n.contains("idle") || n.contains("breath") -> "Reposos"
            n.contains("sit") || n.contains("lying") || n.contains("lazy") -> "Sentarse"
            n.contains("combat") -> "Acciones"
            n.contains("tutorial") -> "Explicación"
            else -> "Otros"
        }
    }

    private fun ordenCategoria(categoria: String): Int = when (categoria) {
        "Bailes" -> 0
        "Reposos" -> 1
        "Saludos" -> 2
        "Acciones" -> 3
        "Sentarse" -> 4
        "Explicación" -> 5
        else -> 6
    }

    fun borrar(context: Context, archivo: String): Boolean =
        File(carpeta(context), archivo).takeIf { it.exists() }?.delete() == true

    private fun nombreDe(context: Context, uri: Uri): String? = try {
        context.contentResolver.query(uri, null, null, null, null)?.use { cursor ->
            val indice = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
            if (indice >= 0 && cursor.moveToFirst()) cursor.getString(indice) else null
        } ?: uri.lastPathSegment
    } catch (e: Exception) {
        uri.lastPathSegment
    }
}
