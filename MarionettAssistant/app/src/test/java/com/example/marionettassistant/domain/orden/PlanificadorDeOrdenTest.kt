package com.example.marionettassistant.domain.orden

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class PlanificadorDeOrdenTest {

    private val RAIZ = "/sdcard"
    private val PAPELERA = "/sdcard/Marionett/Papelera/2026-10-31"
    private val AHORA = 100L * 24 * 60 * 60 * 1000

    private fun archivo(
        nombre: String,
        tamano: Long = 1000,
        modificado: Long = AHORA - 1000,
        zona: String = "Download",
        ruta: String = "/sdcard/Download/$nombre"
    ) = ArchivoEscaneado(ruta, nombre, nombre.substringAfterLast('.', ""), tamano, modificado, zona)

    private fun plan(
        archivos: List<ArchivoEscaneado>,
        carpetas: List<String> = emptyList(),
        instalados: Set<String> = emptySet(),
        hasher: (ArchivoEscaneado) -> String? = { it.ruta }
    ) = PlanificadorDeOrden.construir(
        archivos, carpetas, instalados, RAIZ, PAPELERA, AHORA, hasher
    )

    @Test
    fun `sin archivos ni carpetas el plan queda vacio`() {
        val p = plan(emptyList())
        assertTrue(p.estaVacio())
        assertTrue(p.resumen().contains("en orden"))
    }

    @Test
    fun `un pdf suelto se archiva en Documentos por ano-mes`() {
        val p = plan(listOf(archivo("informe.pdf")))
        assertEquals(1, p.acciones.size)
        val accion = p.acciones[0]
        assertEquals(TipoDeAccion.MOVER, accion.tipo)
        val anoMes = PlanificadorDeOrden.anoMesDe(AHORA - 1000)
        assertEquals("$RAIZ/Marionett/Ordenado/Documentos/$anoMes/informe.pdf", accion.destino)
    }

    @Test
    fun `la basura va a papelera antes de clasificarse`() {
        val p = plan(listOf(archivo("roto.crdownload")))
        assertEquals(1, p.acciones.size)
        assertEquals(TipoDeAccion.CUARENTENA_BASURA, p.acciones[0].tipo)
        assertTrue(p.acciones[0].destino.startsWith(PAPELERA))
    }

    @Test
    fun `del duplicado solo la copia va a papelera`() {
        val original = archivo("foto.jpg", tamano = 700, modificado = AHORA - 9000)
        val copia = archivo("foto (1).jpg", tamano = 700, modificado = AHORA - 100,
            ruta = "/sdcard/Download/foto (1).jpg")
        val p = plan(listOf(original, copia), hasher = { "mismo-hash" })
        val cuarentenas = p.acciones.filter { it.tipo == TipoDeAccion.CUARENTENA_DUPLICADO }
        assertEquals(1, cuarentenas.size)
        assertEquals(copia.ruta, cuarentenas[0].origen)
        // El original sigue vivo: se archiva, no se descarta.
        assertTrue(p.acciones.any { it.tipo == TipoDeAccion.MOVER && it.origen == original.ruta })
    }

    @Test
    fun `un archivo que ya vive en su destino no genera accion`() {
        val anoMes = PlanificadorDeOrden.anoMesDe(AHORA - 1000)
        val yaOrdenado = archivo(
            "informe.pdf",
            ruta = "$RAIZ/Marionett/Ordenado/Documentos/$anoMes/informe.pdf"
        )
        val p = plan(listOf(yaOrdenado))
        assertTrue(p.estaVacio())
    }

    @Test
    fun `la carpeta de una app desinstalada entra como residuo`() {
        val p = plan(emptyList(), carpetas = listOf("Telegram"), instalados = emptySet())
        assertEquals(1, p.acciones.size)
        assertEquals(TipoDeAccion.CUARENTENA_RESIDUO, p.acciones[0].tipo)
        assertEquals("$RAIZ/Telegram", p.acciones[0].origen)
    }

    @Test
    fun `el resumen cuenta cada familia y los MB recuperables`() {
        val p = plan(
            listOf(
                archivo("a.pdf"),
                archivo("roto.tmp", tamano = 3 * 1024 * 1024),
                archivo("x.jpg", tamano = 500, modificado = AHORA - 5000),
                archivo("x (1).jpg", tamano = 500, ruta = "/sdcard/Download/x (1).jpg")
            ),
            hasher = { if (it.nombre.startsWith("x")) "igual" else it.ruta }
        )
        assertEquals(2, p.movimientos) // a.pdf y el x.jpg original
        assertEquals(1, p.duplicados)
        assertEquals(1, p.basura)
        assertTrue(p.resumen().contains("duplicado"))
        assertTrue(p.bytesACuarentena >= 3 * 1024 * 1024)
    }

    @Test
    fun `prioridad basura gana a duplicado`() {
        // Dos .tmp idénticos: ambos son basura; ninguno debe contarse como duplicado.
        val a = archivo("a.tmp", tamano = 100)
        val b = archivo("b.tmp", tamano = 100, ruta = "/sdcard/Download/b.tmp")
        val p = plan(listOf(a, b), hasher = { "igual" })
        assertEquals(2, p.basura)
        assertEquals(0, p.duplicados)
    }
}
