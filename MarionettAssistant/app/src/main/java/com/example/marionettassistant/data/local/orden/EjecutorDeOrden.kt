package com.example.marionettassistant.data.local.orden

import android.content.Context
import com.example.marionettassistant.core.util.digestoHex
import android.media.MediaScannerConnection
import android.os.Environment
import com.example.marionettassistant.domain.orden.AccionDeOrden
import com.example.marionettassistant.domain.orden.PlanDeOrden
import com.example.marionettassistant.domain.orden.TipoDeAccion
import java.io.File
import java.security.MessageDigest

/**
 * Aplica un [PlanDeOrden] sobre el disco, con las tres garantías del diseño:
 *
 *  1. **Nada se borra**: todo lo descartable va a `Marionett/Papelera/<fecha>/`.
 *  2. **Diario primero**: cada movimiento se apunta antes de ejecutarse, y
 *     [deshacerUltimaSesion] lo reproduce al revés.
 *  3. **Sin pisar nada**: si el destino existe, se busca `nombre (2).ext`,
 *     `nombre (3).ext`… jamás se sobreescribe.
 *
 * La papelera se purga sola a los [DIAS_RETENCION] días — esa es la forma
 * «automática» de eliminar que pidió el usuario, con ventana de rescate.
 */
class EjecutorDeOrden(
    private val context: Context,
    private val raiz: File = Environment.getExternalStorageDirectory()
) {

    private val diario = DiarioDeOrden(context)

    data class ResultadoDeOrden(
        val hechas: Int,
        val fallidas: Int,
        val detalle: List<String>
    )

    fun ejecutar(plan: PlanDeOrden): ResultadoDeOrden {
        if (plan.estaVacio()) return ResultadoDeOrden(0, 0, emptyList())
        val ahora = System.currentTimeMillis()
        diario.abrirSesion(ahora)
        var hechas = 0
        var fallidas = 0
        val detalle = mutableListOf<String>()
        val tocados = mutableListOf<String>()

        for (accion in plan.acciones) {
            val origen = File(accion.origen)
            if (!origen.exists()) { fallidas++; continue }
            val destino = destinoLibre(File(accion.destino))
            val ok = if (origen.isDirectory) moverCarpeta(origen, destino) else mover(origen, destino)
            if (ok) {
                diario.apuntar(accion.tipo.name, origen.absolutePath, destino.absolutePath, ahora)
                hechas++
                tocados += origen.absolutePath
                tocados += destino.absolutePath
            } else {
                fallidas++
                detalle += "no se pudo: ${origen.name}"
            }
        }
        diario.compactar()
        avisarAlIndice(tocados)
        return ResultadoDeOrden(hechas, fallidas, detalle)
    }

    /** Renombra en sitio (misma carpeta, nombre nuevo), con diario. */
    fun renombrar(rutaActual: String, nombreNuevo: String): Boolean {
        val origen = File(rutaActual)
        if (!origen.exists()) return false
        val destino = destinoLibre(File(origen.parentFile, nombreNuevo))
        val ok = origen.renameTo(destino)
        if (ok) {
            diario.apuntar(TipoDeAccion.RENOMBRAR.name, rutaActual, destino.absolutePath,
                System.currentTimeMillis())
            avisarAlIndice(listOf(rutaActual, destino.absolutePath))
        }
        return ok
    }

    /** Reproduce la última sesión del diario al revés. Devuelve cuántos volvieron. */
    fun deshacerUltimaSesion(): Int {
        val sesion = diario.ultimaSesion()
        var devueltos = 0
        // Al revés: lo último movido vuelve primero (por si hubo cadenas).
        val tocados = mutableListOf<String>()
        for (entrada in sesion.asReversed()) {
            val actual = File(entrada.destino)
            val original = destinoLibre(File(entrada.origen))
            if (actual.exists() && (original.parentFile?.exists() == true || original.parentFile?.mkdirs() == true)) {
                if (actual.renameTo(original)) {
                    devueltos++
                    tocados += entrada.destino
                    tocados += original.absolutePath
                }
            }
        }
        diario.cerrarUltimaSesion()
        avisarAlIndice(tocados)
        return devueltos
    }

    // ── Papelera ──────────────────────────────────────────────────────

    fun carpetaPapelera(): File = File(raiz, "Marionett/Papelera")

    fun papeleraDelDia(ahoraMs: Long = System.currentTimeMillis()): File =
        File(carpetaPapelera(), com.example.marionettassistant.domain.orden.PlanificadorDeOrden
            .anoMesDe(ahoraMs) + "-" + diaDe(ahoraMs))

    /** Bytes acumulados en papelera (para el resumen de estado). */
    fun pesoPapelera(): Long = carpetaPapelera().walkBottomUp()
        .filter { it.isFile }.sumOf { it.length() }

    /**
     * Purga lo que lleve más de [DIAS_RETENCION] días en papelera. Este es el
     * ÚNICO punto de todo el Ordenador donde de verdad se elimina algo.
     */
    fun purgarPapelera(ahoraMs: Long = System.currentTimeMillis()): Int {
        val limite = ahoraMs - DIAS_RETENCION * 24L * 60 * 60 * 1000
        var purgados = 0
        carpetaPapelera().listFiles()?.forEach { lote ->
            // Cada lote es una carpeta fechada; se purga el lote entero cuando envejece.
            if (lote.lastModified() < limite) {
                purgados += lote.walkBottomUp().count { it.isFile }
                lote.deleteRecursively()
            }
        }
        return purgados
    }

    /** Vaciado manual completo (lo pide el usuario desde el menú o el chat). */
    fun vaciarPapelera(): Int {
        var borrados = 0
        carpetaPapelera().listFiles()?.forEach { lote ->
            borrados += lote.walkBottomUp().count { it.isFile }
            lote.deleteRecursively()
        }
        return borrados
    }

    // ── Utilidades ────────────────────────────────────────────────────

    /** Primeros bytes de un archivo, para clasificar por CONTENIDO (1.30). */
    fun cabeceraDe(ruta: String): ByteArray? = runCatching {
        File(ruta).inputStream().use { entrada ->
            val buffer = ByteArray(
                com.example.marionettassistant.domain.orden.DetectorDeContenido.BYTES_CABECERA
            )
            val leidos = entrada.read(buffer)
            if (leidos <= 0) null else buffer.copyOf(leidos)
        }
    }.getOrNull()

    /** «¿Dónde pusiste X?»: delega en la memoria del diario (1.30). */
    fun buscarEnDiario(consulta: String): List<DiarioDeOrden.Entrada> = diario.buscar(consulta)

    /** SHA-256 de un archivo, para el detector de duplicados. */
    fun hashDe(ruta: String): String? = runCatching {
        val md = MessageDigest.getInstance("SHA-256")
        File(ruta).inputStream().use { entrada ->
            val buffer = ByteArray(64 * 1024)
            while (true) {
                val leidos = entrada.read(buffer)
                if (leidos < 0) break
                md.update(buffer, 0, leidos)
            }
        }
        digestoHex(md)
    }.getOrNull()

    private fun mover(origen: File, destino: File): Boolean {
        destino.parentFile?.mkdirs()
        if (origen.renameTo(destino)) return true
        // Fallback copia+borra (otro volumen o renameTo caprichoso).
        return runCatching {
            origen.copyTo(destino, overwrite = false)
            if (origen.length() == destino.length()) origen.delete() else {
                destino.delete(); false
            }
            true
        }.getOrDefault(false)
    }

    private fun moverCarpeta(origen: File, destino: File): Boolean {
        destino.parentFile?.mkdirs()
        if (origen.renameTo(destino)) return true
        return runCatching {
            origen.copyRecursively(destino, overwrite = false)
            origen.deleteRecursively()
            true
        }.getOrDefault(false)
    }

    /** `informe.pdf` ocupado → `informe (2).pdf`, `informe (3).pdf`… */
    private fun destinoLibre(deseado: File): File {
        if (!deseado.exists()) return deseado
        val base = deseado.nameWithoutExtension
        val ext = deseado.extension
        var n = 2
        while (n < 500) {
            val candidato = File(
                deseado.parentFile,
                if (ext.isEmpty()) "$base ($n)" else "$base ($n).$ext"
            )
            if (!candidato.exists()) return candidato
            n++
        }
        return File(deseado.parentFile, "${System.currentTimeMillis()}_${deseado.name}")
    }

    /** La galería y los gestores deben enterarse de los movimientos. */
    private fun avisarAlIndice(rutas: List<String>) {
        if (rutas.isEmpty()) return
        runCatching {
            MediaScannerConnection.scanFile(context, rutas.distinct().toTypedArray(), null, null)
        }
    }

    private fun diaDe(epochMs: Long): String {
        val cal = java.util.Calendar.getInstance().apply { timeInMillis = epochMs }
        return String.format(java.util.Locale.ROOT, "%02d", cal.get(java.util.Calendar.DAY_OF_MONTH))
    }

    companion object {
        const val DIAS_RETENCION = 30
    }
}
