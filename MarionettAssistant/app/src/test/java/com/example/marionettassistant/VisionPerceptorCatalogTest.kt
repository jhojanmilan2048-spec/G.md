package com.example.marionettassistant

import com.example.marionettassistant.data.local.VisionPerceptorCatalog
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Invariantes del catálogo del perceptor visual. Estas comprobaciones evitan que una
 * edición descuidada rompa la garantía de integridad de la descarga: URL fijada a una
 * revisión, SHA-256 bien formado y tamaño coherente.
 */
class VisionPerceptorCatalogTest {

    @Test
    fun `la URL esta fijada a una revision y no a una rama movil`() {
        assertTrue(VisionPerceptorCatalog.isPinnedUrl(VisionPerceptorCatalog.MODEL_URL))
        assertTrue(VisionPerceptorCatalog.MODEL_URL.contains(VisionPerceptorCatalog.MODEL_REVISION))
        assertFalse(VisionPerceptorCatalog.MODEL_URL.contains("/resolve/main/"))
        assertFalse(VisionPerceptorCatalog.isPinnedUrl(
            "https://huggingface.co/litert-community/FastVLM-0.5B/resolve/main/FastVLM-0.5B.litertlm"
        ))
        assertFalse(VisionPerceptorCatalog.isPinnedUrl(
            "http://huggingface.co/litert-community/FastVLM-0.5B/resolve/${VisionPerceptorCatalog.MODEL_REVISION}/x"
        ))
    }

    @Test
    fun `el sha256 tiene el formato esperado`() {
        assertTrue(VisionPerceptorCatalog.isSha256Hex(VisionPerceptorCatalog.MODEL_SHA256))
        assertEquals(64, VisionPerceptorCatalog.MODEL_SHA256.length)
        assertFalse(VisionPerceptorCatalog.isSha256Hex(VisionPerceptorCatalog.MODEL_SHA256.uppercase()))
        assertFalse(VisionPerceptorCatalog.isSha256Hex("abc"))
    }

    @Test
    fun `el tamaño es el publicado y el margen deja espacio suficiente`() {
        // Comprobado contra `x-linked-size` de la respuesta resolve y el árbol de la API en
        // la revisión fijada. Si este número cambia, hay que confirmarlo en el origen.
        assertEquals(1_156_349_952L, VisionPerceptorCatalog.MODEL_SIZE_BYTES)
        assertTrue(
            VisionPerceptorCatalog.requiredFreeSpaceBytes() >
                VisionPerceptorCatalog.MODEL_SIZE_BYTES
        )
        assertEquals(
            VisionPerceptorCatalog.MODEL_SIZE_BYTES +
                VisionPerceptorCatalog.REQUIRED_FREE_SPACE_MARGIN_BYTES,
            VisionPerceptorCatalog.requiredFreeSpaceBytes()
        )
    }

    @Test
    fun `el archivo usa la extension que LiteRT-LM espera`() {
        assertTrue(VisionPerceptorCatalog.MODEL_FILE_NAME.endsWith(".litertlm"))
        assertTrue(VisionPerceptorCatalog.MODEL_URL.endsWith("?download=true"))
    }

    @Test
    fun `la huella es la del archivo de esta revision`() {
        // Valor de `x-linked-etag` y de `lfs.oid` en MODEL_REVISION; una huella equivocada
        // hace que TODAS las descargas fallen la verificación.
        assertEquals(
            "87114d1331e0543455d57d81ceacf28a0d80d49d98691e1b24792e51903cf8c4",
            VisionPerceptorCatalog.MODEL_SHA256
        )
    }

    @Test
    fun `los mensajes de fallo distinguen truncamiento de huella distinta`() {
        val truncado = VisionPerceptorCatalog.sizeMismatchMessage(900L * 1024L * 1024L)
        assertTrue(truncado.contains("incompleta"))
        assertTrue(truncado.contains("944 MB"))
        assertTrue(truncado.contains("vuelve a intentarlo"))

        val huella = VisionPerceptorCatalog.hashMismatchMessage(
            "ffffffffffff0000000000000000000000000000000000000000000000000000ff"
        )
        assertTrue(huella.contains("huella no coincide"))
        assertTrue(huella.contains("ffffffffffff"))
        assertTrue(huella.contains(VisionPerceptorCatalog.MODEL_SHA256.take(12)))
    }

    @Test
    fun `formatBytes usa unidades legibles`() {
        assertEquals("3 MB", VisionPerceptorCatalog.formatBytes(2_621_440L))
        assertEquals("1.16 GB", VisionPerceptorCatalog.formatBytes(1_156_349_952L))
        assertEquals("512 bytes", VisionPerceptorCatalog.formatBytes(512L))
    }

    @Test
    fun `el perceptor cabe en el requisito declarado junto a Gemma`() {
        // El catálogo exige 6 GB para convivir con Gemma; por debajo se usa OCR solo.
        assertTrue(VisionPerceptorCatalog.MIN_DEVICE_RAM_MB >= 6_000L)
    }
}
