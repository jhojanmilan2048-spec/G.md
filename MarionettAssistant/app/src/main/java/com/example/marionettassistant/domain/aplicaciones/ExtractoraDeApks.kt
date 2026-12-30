package com.example.marionettassistant.domain.aplicaciones

import android.content.Context
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.util.Log
import java.io.File
import java.io.FileInputStream
import java.util.Locale
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

/**
 * M45-r8 — EXTRACTORA DE APKs para compartir aplicaciones ENTRE DISPOSITIVOS.
 *
 * «Que también se pueda enviar aplicaciones»: lista las apps instaladas y
 * extrae su APK (o el paquete completo base+splits en un .apks cuando la app
 * se instaló por bundle) para sacarlo por la hoja nativa (Quick Share, etc.).
 * La extracción va a `cache/compartidos` (no al catálogo del disco: un APK
 * puede pesar cientos de MB y el catálogo de r6 es para lo que le compartes).
 *
 * No instala nada: instalar el APK recibido en el otro teléfono lo hace el
 * sistema/instalador de allá — aquí solo se envía.
 */
object ExtractoraDeApks {

    private const val TAG = "ExtractoraDeApks"

    /** Una app instalada, tal como se muestra en el panel. */
    data class AppInstalada(
        val nombre: String,
        val paquete: String,
        val version: String,
        val tamBase: Long,
        val esSistema: Boolean
    )

    /**
     * Apps instaladas, tus apps primero (alfabético) y del sistema después.
     * Android 11+ exige QUERY_ALL_PACKAGES para ver TODAS; sin él solo se ven
     * las del manifiesto.
     */
    fun listar(context: Context): List<AppInstalada> {
        val pm = context.packageManager
        val salida = ArrayList<AppInstalada>()
        try {
            @Suppress("DEPRECATION")
            val paquetes = pm.getInstalledPackages(PackageManager.GET_META_DATA)
            for (info in paquetes) {
                try {
                    val ai = info.applicationInfo ?: continue
                    val nombre = ai.loadLabel(pm)?.toString().orEmpty()
                        .ifBlank { info.packageName }
                    val base = File(ai.sourceDir ?: continue)
                    salida.add(
                        AppInstalada(
                            nombre = nombre,
                            paquete = info.packageName,
                            version = info.versionName ?: "",
                            tamBase = base.length(),
                            esSistema = (ai.flags and ApplicationInfo.FLAG_SYSTEM) != 0
                        )
                    )
                } catch (e: Exception) {
                    Log.w(TAG, "App ilegible ${info.packageName}: ${e.message}")
                }
            }
        } catch (e: Exception) {
            Log.w(TAG, "No pude listar apps: ${e.message}")
            return emptyList()
        }
        return salida.sortedWith(
            compareBy({ it.esSistema }, { it.nombre.lowercase(Locale.ROOT) })
        )
    }

    private fun carpetaSalida(context: Context): File =
        File(context.cacheDir, "compartidos").apply { if (!exists()) mkdirs() }

    /** M45-r9 (N5): nombre de archivo PURO (sin Android) para tests. */
    internal fun nombreDeArchivo(nombre: String, version: String, extension: String): String {
        val limpio = nombre.replace(Regex("[^a-zA-Z0-9._ -]"), "").trim().take(40)
            .ifBlank { "app" }
        val sufijo = if (version.isBlank()) "" else "-v" + version.replace(Regex("[^a-zA-Z0-9._-]"), "")
        return "$limpio$sufijo$extension"
    }

    /** M45-r9 (N5): empaquetado PURO (base + splits → .apks), testeable en JVM. */
    internal fun empaquetar(destino: File, partes: List<Pair<String, File>>) {
        ZipOutputStream(destino.outputStream()).use { zip ->
            for ((nombreEntrada, archivo) in partes) {
                zip.putNextEntry(ZipEntry(nombreEntrada))
                FileInputStream(archivo).use { it.copyTo(zip) }
                zip.closeEntry()
            }
        }
    }

    /**
     * Extrae la app. Con splits (bundle) entrega un `.apks` que lleva base +
     * todas las partes; sin splits entrega el `.apk` directo.
     * Devuelve `null` si el paquete no existe o no se pudo copiar.
     */
    fun extraer(context: Context, paquete: String): Pair<File, String>? {
        val pm = context.packageManager
        val ai = try {
            pm.getApplicationInfo(paquete, 0)
        } catch (e: Exception) {
            Log.w(TAG, "Paquete desconocido $paquete")
            return null
        }
        val nombre = ai.loadLabel(pm)?.toString().orEmpty().ifBlank { paquete }
        val version = try {
            pm.getPackageInfo(paquete, 0).versionName ?: ""
        } catch (e: Exception) {
            ""
        }
        return try {
            val splits = ai.splitSourceDirs ?: emptyArray()
            if (splits.isEmpty()) {
                val origen = File(ai.sourceDir ?: return null)
                val destino = File(
                    carpetaSalida(context),
                    nombreDeArchivo(nombre, version, ".apk")
                )
                FileInputStream(origen).use { entrada ->
                    destino.outputStream().use { salida -> entrada.copyTo(salida) }
                }
                destino to "application/vnd.android.package-archive"
            } else {
                val destino = File(
                    carpetaSalida(context),
                    nombreDeArchivo(nombre, version, ".apks")
                )
                val partes = mutableListOf<Pair<String, File>>(
                    "base.apk" to File(ai.sourceDir ?: return null)
                )
                splits.forEachIndexed { i, ruta ->
                    partes.add("split_" + (i + 1) + ".apk" to File(ruta))
                }
                empaquetar(destino, partes)
                destino to "application/zip"
            }
        } catch (e: Exception) {
            Log.w(TAG, "Extracción fallida de $paquete: ${e.message}")
            null
        }
    }
}
