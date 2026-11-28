package com.example.marionettassistant.domain.orden

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ClasificadorArchivosTest {

    private fun archivo(
        nombre: String,
        tamano: Long = 1000,
        modificado: Long = 0,
        zona: String = "Download"
    ) = ArchivoEscaneado(
        ruta = "/sdcard/Download/$nombre",
        nombre = nombre,
        extension = nombre.substringAfterLast('.', ""),
        tamanoBytes = tamano,
        modificadoEpochMs = modificado,
        zona = zona
    )

    // ── categorías ────────────────────────────────────────────────────

    @Test
    fun `cada familia de extensiones cae en su categoria`() {
        assertEquals(CategoriaArchivo.IMAGEN, ClasificadorArchivos.categoriaDe("jpg"))
        assertEquals(CategoriaArchivo.IMAGEN, ClasificadorArchivos.categoriaDe("WEBP"))
        assertEquals(CategoriaArchivo.VIDEO, ClasificadorArchivos.categoriaDe("mp4"))
        assertEquals(CategoriaArchivo.AUDIO, ClasificadorArchivos.categoriaDe("opus"))
        assertEquals(CategoriaArchivo.DOCUMENTO, ClasificadorArchivos.categoriaDe("pdf"))
        assertEquals(CategoriaArchivo.DOCUMENTO, ClasificadorArchivos.categoriaDe("docx"))
        assertEquals(CategoriaArchivo.INSTALADOR, ClasificadorArchivos.categoriaDe("apk"))
        assertEquals(CategoriaArchivo.COMPRIMIDO, ClasificadorArchivos.categoriaDe("zip"))
        assertEquals(CategoriaArchivo.OTRO, ClasificadorArchivos.categoriaDe("xyz"))
        assertEquals(CategoriaArchivo.OTRO, ClasificadorArchivos.categoriaDe(""))
    }

    @Test
    fun `el destino lleva categoria y ano-mes`() {
        val destino = ClasificadorArchivos.destinoDe(archivo("informe.pdf"), "2026-10")
        assertEquals("Marionett/Ordenado/Documentos/2026-10", destino)
    }

    // ── basura ────────────────────────────────────────────────────────

    @Test
    fun `temporales y descargas rotas son basura siempre`() {
        val ahora = 1_000_000_000L
        assertTrue(ClasificadorArchivos.esBasura(archivo("a.tmp"), ahora))
        assertTrue(ClasificadorArchivos.esBasura(archivo("b.part"), ahora))
        assertTrue(ClasificadorArchivos.esBasura(archivo("c.crdownload"), ahora))
    }

    @Test
    fun `un vacio es basura solo cuando lleva dias frio`() {
        val ahora = 10L * 24 * 60 * 60 * 1000
        val vacioViejo = archivo("viejo.pdf", tamano = 0, modificado = 0)
        val vacioReciente = archivo("nuevo.pdf", tamano = 0, modificado = ahora - 60_000)
        assertTrue(ClasificadorArchivos.esBasura(vacioViejo, ahora))
        assertFalse(ClasificadorArchivos.esBasura(vacioReciente, ahora))
    }

    @Test
    fun `un archivo normal con contenido no es basura`() {
        assertFalse(ClasificadorArchivos.esBasura(archivo("foto.jpg"), 1_000_000L))
    }

    // ── nombres crípticos ─────────────────────────────────────────────

    @Test
    fun `detecta los nombres de camara capturas y escaneres`() {
        assertTrue(ClasificadorArchivos.nombreEsCriptico("IMG_20261031_123456.jpg"))
        assertTrue(ClasificadorArchivos.nombreEsCriptico("Screenshot_2026-10-31.png"))
        assertTrue(ClasificadorArchivos.nombreEsCriptico("VID-20261030-WA0012.mp4"))
        assertTrue(ClasificadorArchivos.nombreEsCriptico("scan0001.pdf"))
    }

    @Test
    fun `detecta hashes y timestamps como nombre`() {
        assertTrue(ClasificadorArchivos.nombreEsCriptico("c41df09a88b2e4f1a3cd99.pdf"))
        assertTrue(ClasificadorArchivos.nombreEsCriptico("1698812345123.pdf"))
    }

    @Test
    fun `un nombre humano no es criptico`() {
        assertFalse(ClasificadorArchivos.nombreEsCriptico("Recibo_Luz_Octubre.pdf"))
        assertFalse(ClasificadorArchivos.nombreEsCriptico("tesis-final-v2.docx"))
    }
}
