package com.example.marionettassistant.data.local.orden

import android.os.Environment
import com.example.marionettassistant.domain.orden.ArchivoEscaneado
import java.io.File

/**
 * El único que camina por el disco. Recorre las zonas de desorden y produce
 * [ArchivoEscaneado] para el planificador puro.
 *
 * Zonas: Descargas entera, los archivos SUELTOS de la raíz y de Documents,
 * y Bluetooth. A propósito NO entra en: `Android/` (datos de apps), DCIM y
 * Pictures (los gestiona la galería), Music/Movies (bibliotecas de apps),
 * carpetas ocultas, ni `Marionett/` (lo nuestro). Con tope de archivos y
 * profundidad para que un árbol enorme no cuelgue el worker.
 */
class EscanerDeAlmacenamiento(
    private val raiz: File = Environment.getExternalStorageDirectory()
) {

    data class Resultado(
        val archivos: List<ArchivoEscaneado>,
        val carpetasRaiz: List<String>,
        /** true si se alcanzó el tope y el barrido fue parcial. */
        val truncado: Boolean
    )

    fun escanear(): Resultado {
        val encontrados = mutableListOf<ArchivoEscaneado>()
        var truncado = false

        fun agregar(archivo: File, zona: String) {
            if (encontrados.size >= TOPE_ARCHIVOS) { truncado = true; return }
            if (archivo.isHidden || !archivo.isFile) return
            if (archivo.name.equals(".nomedia", ignoreCase = true)) return
            encontrados += ArchivoEscaneado(
                ruta = archivo.absolutePath,
                nombre = archivo.name,
                extension = archivo.extension,
                tamanoBytes = archivo.length(),
                modificadoEpochMs = archivo.lastModified(),
                zona = zona
            )
        }

        fun recorrer(dir: File, zona: String, profundidad: Int) {
            if (profundidad > PROFUNDIDAD_MAXIMA || encontrados.size >= TOPE_ARCHIVOS) return
            val hijos = dir.listFiles() ?: return
            for (hijo in hijos) {
                if (hijo.isHidden) continue
                if (hijo.isDirectory) {
                    if (hijo.name.lowercase() in SUBCARPETAS_VETADAS) continue
                    recorrer(hijo, zona, profundidad + 1)
                } else {
                    agregar(hijo, zona)
                }
            }
        }

        // 1) Descargas entera (la zona cero del desorden).
        recorrer(File(raiz, "Download"), "Download", 0)
        recorrer(File(raiz, "Downloads"), "Download", 0)
        // 2) Bluetooth: recibidos y olvidados.
        recorrer(File(raiz, "Bluetooth"), "Bluetooth", 0)
        // 3) Documents: solo lo suelto (las subcarpetas suelen ser intencionales).
        File(raiz, "Documents").listFiles()?.filter { it.isFile }?.forEach { agregar(it, "Documents") }
        // 4) Raíz: solo archivos sueltos — un archivo en la raíz nunca es a propósito.
        raiz.listFiles()?.filter { it.isFile }?.forEach { agregar(it, "raíz") }

        // Carpetas de la raíz, para el detector de residuos.
        val carpetasRaiz = raiz.listFiles()
            ?.filter { it.isDirectory && !it.isHidden }
            ?.map { it.name }
            ?: emptyList()

        return Resultado(encontrados, carpetasRaiz, truncado)
    }

    private companion object {
        const val TOPE_ARCHIVOS = 4000
        const val PROFUNDIDAD_MAXIMA = 4
        /** Dentro de las zonas escaneadas tampoco se entra aquí. */
        val SUBCARPETAS_VETADAS = setOf("android", ".thumbnails", ".trash", ".trashed")
    }
}
