package com.example.marionettassistant.domain.orden

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class DetectorDuplicadosTest {

    private fun archivo(ruta: String, tamano: Long, modificado: Long) = ArchivoEscaneado(
        ruta = ruta,
        nombre = ruta.substringAfterLast('/'),
        extension = ruta.substringAfterLast('.', ""),
        tamanoBytes = tamano,
        modificadoEpochMs = modificado,
        zona = "Download"
    )

    @Test
    fun `dos iguales forman grupo y el original es el mas antiguo`() {
        val a = archivo("/d/foto.jpg", 500, modificado = 100) // el original
        val b = archivo("/d/foto (1).jpg", 500, modificado = 900)
        val grupos = DetectorDuplicados.encontrar(listOf(b, a)) { "hash-igual" }
        assertEquals(1, grupos.size)
        assertEquals(a, grupos[0].original)
        assertEquals(listOf(b), grupos[0].copias)
    }

    @Test
    fun `mismo tamano distinto contenido no es duplicado`() {
        val a = archivo("/d/a.bin", 500, 1)
        val b = archivo("/d/b.bin", 500, 2)
        val grupos = DetectorDuplicados.encontrar(listOf(a, b)) { it.ruta } // hash = ruta, distintos
        assertTrue(grupos.isEmpty())
    }

    @Test
    fun `distinto tamano ni siquiera se hashea`() {
        var hasheos = 0
        val a = archivo("/d/a.bin", 100, 1)
        val b = archivo("/d/b.bin", 200, 2)
        DetectorDuplicados.encontrar(listOf(a, b)) { hasheos++; "x" }
        assertEquals(0, hasheos)
    }

    @Test
    fun `si el hash falla ese archivo queda fuera sin romper el grupo`() {
        val a = archivo("/d/a.jpg", 500, 1)
        val b = archivo("/d/b.jpg", 500, 2)
        val c = archivo("/d/c.jpg", 500, 3)
        val grupos = DetectorDuplicados.encontrar(listOf(a, b, c)) {
            if (it.ruta == "/d/b.jpg") null else "igual"
        }
        assertEquals(1, grupos.size)
        assertEquals(a, grupos[0].original)
        assertEquals(listOf(c), grupos[0].copias)
    }

    @Test
    fun `los vacios nunca se comparan entre si`() {
        val a = archivo("/d/a.txt", 0, 1)
        val b = archivo("/d/b.txt", 0, 2)
        val grupos = DetectorDuplicados.encontrar(listOf(a, b)) { "igual" }
        assertTrue(grupos.isEmpty())
    }

    @Test
    fun `tres copias, un original y dos a papelera`() {
        val v1 = archivo("/d/doc.pdf", 900, 10)
        val v2 = archivo("/d/doc (1).pdf", 900, 20)
        val v3 = archivo("/d/doc (2).pdf", 900, 30)
        val grupos = DetectorDuplicados.encontrar(listOf(v3, v1, v2)) { "igual" }
        assertEquals(1, grupos.size)
        assertEquals(v1, grupos[0].original)
        assertEquals(listOf(v2, v3), grupos[0].copias)
    }
}
