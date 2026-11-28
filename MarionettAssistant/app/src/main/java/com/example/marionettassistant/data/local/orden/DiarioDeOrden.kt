package com.example.marionettassistant.data.local.orden

import android.content.Context
import java.io.File

/**
 * El diario de movimientos: cada cosa que el Ordenador hace queda apuntada
 * ANTES de hacerse, y «deshacer» es reproducir el diario al revés.
 *
 * Formato: TSV plano (época ms, tipo, origen, destino), una línea por acción,
 * una sesión separada por una línea `=== epochMs`. Se eligió TSV y no JSON a
 * propósito: se puede leer con cualquier cosa, se escribe en append atómico
 * de línea y no depende de ninguna librería.
 */
class DiarioDeOrden(context: Context) {

    private val archivo = File(context.filesDir, "diario_orden.tsv")

    data class Entrada(val epochMs: Long, val tipo: String, val origen: String, val destino: String)

    fun abrirSesion(epochMs: Long) {
        archivo.appendText("=== $epochMs\n")
    }

    fun apuntar(tipo: String, origen: String, destino: String, epochMs: Long) {
        // Tabs y saltos no sobreviven en rutas Android normales, pero por si
        // acaso se neutralizan: el diario jamás debe corromperse.
        fun limpiar(s: String) = s.replace('\t', ' ').replace('\n', ' ')
        archivo.appendText("$epochMs\t${limpiar(tipo)}\t${limpiar(origen)}\t${limpiar(destino)}\n")
    }

    /** Entradas de la última sesión, en orden de ejecución. */
    fun ultimaSesion(): List<Entrada> {
        if (!archivo.exists()) return emptyList()
        val lineas = archivo.readLines()
        val inicio = lineas.indexOfLast { it.startsWith("=== ") }
        if (inicio < 0) return emptyList()
        return lineas.drop(inicio + 1).mapNotNull { linea ->
            val partes = linea.split('\t')
            if (partes.size != 4) return@mapNotNull null
            val epoch = partes[0].toLongOrNull() ?: return@mapNotNull null
            Entrada(epoch, partes[1], partes[2], partes[3])
        }
    }

    /** Marca la última sesión como deshecha (se elimina del diario). */
    fun cerrarUltimaSesion() {
        if (!archivo.exists()) return
        val lineas = archivo.readLines()
        val inicio = lineas.indexOfLast { it.startsWith("=== ") }
        if (inicio < 0) return
        archivo.writeText(lineas.take(inicio).joinToString("\n").let { if (it.isEmpty()) it else it + "\n" })
    }

    /**
     * «¿Dónde pusiste X?» (1.30) — la memoria del Ordenador es su diario:
     * cada movimiento quedó apuntado con su destino real. Busca de lo más
     * reciente a lo más viejo, sin distinguir tildes ni mayúsculas, quita
     * repetidos y solo responde destinos que siguen existiendo.
     */
    fun buscar(consulta: String, tope: Int = 5): List<Entrada> {
        if (!archivo.exists()) return emptyList()
        val aguja = normalizar(consulta)
        if (aguja.isEmpty()) return emptyList()
        val resultados = mutableListOf<Entrada>()
        val vistos = mutableSetOf<String>()
        for (linea in archivo.readLines().asReversed()) {
            if (linea.startsWith("=== ")) continue
            val partes = linea.split('\t')
            if (partes.size != 4) continue
            val entrada = Entrada(
                partes[0].toLongOrNull() ?: continue, partes[1], partes[2], partes[3]
            )
            val nombreDestino = entrada.destino.substringAfterLast('/')
            val nombreOrigen = entrada.origen.substringAfterLast('/')
            if (aguja !in normalizar(nombreDestino) && aguja !in normalizar(nombreOrigen)) continue
            if (nombreDestino in vistos) continue
            if (!File(entrada.destino).exists()) continue
            vistos += nombreDestino
            resultados += entrada
            if (resultados.size >= tope) break
        }
        return resultados
    }

    private fun normalizar(s: String): String = s.lowercase().map { c ->
        when (c) {
            'á', 'à', 'ä' -> 'a'; 'é', 'è', 'ë' -> 'e'; 'í', 'ì', 'ï' -> 'i'
            'ó', 'ò', 'ö' -> 'o'; 'ú', 'ù', 'ü' -> 'u'
            else -> c
        }
    }.joinToString("")

    /** El diario no crece sin límite: se recorta a las últimas [tope] líneas. */
    fun compactar(tope: Int = 4000) {
        if (!archivo.exists()) return
        val lineas = archivo.readLines()
        if (lineas.size <= tope) return
        archivo.writeText(lineas.takeLast(tope).joinToString("\n") + "\n")
    }
}
