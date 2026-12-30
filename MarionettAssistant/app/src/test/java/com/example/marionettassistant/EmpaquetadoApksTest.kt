package com.example.marionettassistant

import com.example.marionettassistant.domain.aplicaciones.ExtractoraDeApks
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.util.zip.ZipInputStream

/**
 * M45-r9 (N5) — el empaquetado del APK/Apks (M45-r8), puro sobre archivos:
 * zip de base+splits, nombres saneados y lectura de vuelta.
 */
class EmpaquetadoApksTest {

    private fun archivoTemporal(dir: File, nombre: String, contenido: ByteArray): File {
        val f = File(dir, nombre)
        f.writeBytes(contenido)
        return f
    }

    @Test
    fun `el paquete apks lleva base y splits con su contenido`() {
        val dir = File(System.getProperty("java.io.tmpdir"), "marionett-test-${System.nanoTime()}")
        dir.mkdirs()
        try {
            val base = archivoTemporal(dir, "base.apk", "BASE-DATOS".toByteArray())
            val split1 = archivoTemporal(dir, "split1", "SPLIT-UNO".toByteArray())
            val split2 = archivoTemporal(dir, "split2", "SPLIT-DOS".toByteArray())
            val destino = File(dir, "app.apks")

            ExtractoraDeApks.empaquetar(
                destino,
                listOf(
                    "base.apk" to base,
                    "split_1.apk" to split1,
                    "split_2.apk" to split2
                )
            )
            assertTrue(destino.length() > 0)

            val contenidos = HashMap<String, String>()
            ZipInputStream(destino.inputStream().buffered()).use { zip ->
                while (true) {
                    val entrada = zip.nextEntry ?: break
                    contenidos[entrada.name] = zip.readBytes().decodeToString()
                    zip.closeEntry()
                }
            }
            assertEquals(3, contenidos.size)
            assertEquals("BASE-DATOS", contenidos["base.apk"])
            assertEquals("SPLIT-UNO", contenidos["split_1.apk"])
            assertEquals("SPLIT-DOS", contenidos["split_2.apk"])
        } finally {
            dir.deleteRecursively()
        }
    }

    @Test
    fun `el nombre del archivo sale saneado con version`() {
        assertEquals(
            "Ado Show-v1.2.3.apk",
            ExtractoraDeApks.nombreDeArchivo("Ado Show!!", "1.2.3", ".apk")
        )
        assertEquals(
            "app.apks",
            ExtractoraDeApks.nombreDeArchivo("!!!", "", ".apks")
        )
        // El nombre nunca pasa de 40 caracteres útiles.
        val largo = ExtractoraDeApks.nombreDeArchivo("x".repeat(80), "1.0", ".apk")
        assertTrue(largo.length <= 44) // 40 del nombre + "-v1.0" + ".apk"
        assertTrue(largo.startsWith("x".repeat(10)))
    }
}
