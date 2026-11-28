package com.example.marionettassistant

import com.example.marionettassistant.domain.avatar.CoreografiaDeBaile
import com.example.marionettassistant.domain.avisos.ReaccionAvisos
import com.example.marionettassistant.domain.foto.FotoAvatar
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Pruebas de las tres funciones que cierran la lista (1.26): F4 foto, F5 avisos, F9 ensayo.
 */
class FuncionesFinalesTest {

    // ── F4: la foto ─────────────────────────────────────────────────────

    /** Un PNG mínimo pero real: cabecera correcta y relleno hasta pasar el umbral. */
    private fun pngDePrueba(): String {
        val bytes = ByteArray(2048)
        val cabecera = byteArrayOf(0x89.toByte(), 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A)
        cabecera.copyInto(bytes)
        val base64 = java.util.Base64.getEncoder().encodeToString(bytes)
        return "data:image/png;base64,$base64"
    }

    @Test
    fun `una foto valida se decodifica entera`() {
        val bytes = FotoAvatar.decodificar(pngDePrueba())
        assertNotNull(bytes)
        assertEquals(2048, bytes!!.size)
        assertEquals(0x89.toByte(), bytes[0])
    }

    @Test
    fun `lo que no es un png se rechaza con null, nunca con excepcion`() {
        assertNull(FotoAvatar.decodificar(null))
        assertNull(FotoAvatar.decodificar(""))
        assertNull(FotoAvatar.decodificar("data:image/jpeg;base64,abcd"))
        assertNull(FotoAvatar.decodificar("data:image/png;base64,"))
        assertNull(FotoAvatar.decodificar("data:image/png;base64,¡¡esto no es base64!!"))
        // Base64 válido pero el contenido no empieza con cabecera PNG.
        val falso = java.util.Base64.getEncoder().encodeToString(ByteArray(2048) { 7 })
        assertNull(FotoAvatar.decodificar("data:image/png;base64,$falso"))
    }

    @Test
    fun `un render negro diminuto no se guarda`() {
        // 100 bytes con cabecera PNG correcta: demasiado pequeño para ser una foto.
        val bytes = ByteArray(100)
        byteArrayOf(0x89.toByte(), 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A).copyInto(bytes)
        val base64 = java.util.Base64.getEncoder().encodeToString(bytes)
        assertNull(FotoAvatar.decodificar("data:image/png;base64,$base64"))
    }

    @Test
    fun `el nombre del archivo es estable y legible`() {
        // 2026-11-08 15:30:45 hora local del caso: solo se comprueba la forma.
        val nombre = FotoAvatar.nombreDeArchivo(System.currentTimeMillis())
        assertTrue(nombre, Regex("marionett_\\d{8}_\\d{6}\\.png").matches(nombre))
    }

    // ── F5: los avisos ──────────────────────────────────────────────────

    @Test
    fun `las apps de mensajes dan mensaje`() {
        assertEquals(ReaccionAvisos.Tipo.MENSAJE, ReaccionAvisos.clasificar("com.whatsapp", null))
        assertEquals(ReaccionAvisos.Tipo.MENSAJE, ReaccionAvisos.clasificar("org.telegram.messenger", null))
        assertEquals(ReaccionAvisos.Tipo.MENSAJE, ReaccionAvisos.clasificar("com.google.android.gm", null))
    }

    @Test
    fun `la categoria declarada manda sobre el paquete`() {
        // Una llamada de WhatsApp es una llamada, no un mensaje.
        assertEquals(ReaccionAvisos.Tipo.LLAMADA, ReaccionAvisos.clasificar("com.whatsapp", "call"))
        assertEquals(ReaccionAvisos.Tipo.MENSAJE, ReaccionAvisos.clasificar("com.cualquiera.app", "msg"))
    }

    @Test
    fun `el ruido del sistema no reacciona`() {
        assertNull(ReaccionAvisos.clasificar("com.android.systemui", null))
        assertNull(ReaccionAvisos.clasificar("android", null))
        assertNull(ReaccionAvisos.clasificar("com.example.marionettassistant", null))
        // Barras de progreso y música: ya tienen su camino o no interesan.
        assertNull(ReaccionAvisos.clasificar("com.whatsapp", "progress"))
        assertNull(ReaccionAvisos.clasificar("com.spotify.music", "transport"))
    }

    @Test
    fun `una app desconocida sin categoria no reacciona`() {
        assertNull(ReaccionAvisos.clasificar("com.un.juego.cualquiera", null))
        assertNull(ReaccionAvisos.clasificar(null, "msg").let { it })
        assertNull(ReaccionAvisos.clasificar("", null))
    }

    @Test
    fun `el limitador deja pasar una reaccion cada tres segundos`() {
        assertFalse(ReaccionAvisos.permitida(ultimaMs = 1000, ahoraMs = 2000))
        assertFalse(ReaccionAvisos.permitida(ultimaMs = 1000, ahoraMs = 3999))
        assertTrue(ReaccionAvisos.permitida(ultimaMs = 1000, ahoraMs = 4000))
        assertTrue(ReaccionAvisos.permitida(ultimaMs = 0, ahoraMs = ReaccionAvisos.SILENCIO_MS))
    }

    // ── F9: la pareja canción→clip ──────────────────────────────────────

    private fun candidatos() = listOf(
        CoreografiaDeBaile.Candidato("anim/base_a.vrma", 10.0),
        CoreografiaDeBaile.Candidato("anim/base_b.vrma", 12.0),
        CoreografiaDeBaile.Candidato("anim/base_c.vrma", 8.0),
        // 1,0 s: por debajo de BASE_MINIMA (1,5), solo puede ser remate. Un clip de
        // 1,5–3 s sería base Y remate a la vez, a propósito desde M1.
        CoreografiaDeBaile.Candidato("anim/remate.vrma", 1.0)
    )

    @Test
    fun `la pareja guardada arranca la coreografia`() {
        val programa = CoreografiaDeBaile.programar(candidatos(), 0.0, preferida = "anim/base_b.vrma")
        assertEquals("anim/base_b.vrma", programa.first().ruta)
    }

    @Test
    fun `la preferida le gana al azar en cualquier punto`() {
        for (azar in listOf(0.0, 0.3, 0.7, 0.99)) {
            val programa = CoreografiaDeBaile.programar(candidatos(), azar, preferida = "anim/base_c.vrma")
            assertEquals("con azar $azar", "anim/base_c.vrma", programa.first().ruta)
        }
    }

    @Test
    fun `una preferida que ya no existe se ignora sin ruido`() {
        val programa = CoreografiaDeBaile.programar(candidatos(), 0.0, preferida = "anim/borrada.vrma")
        assertTrue(programa.isNotEmpty())
        // Vuelve al azar normal: la primera base con azar 0.0.
        assertEquals("anim/base_a.vrma", programa.first().ruta)
    }

    @Test
    fun `una preferida que es remate no puede ser base`() {
        // El remate dura 2 s: no es base. La coreografía no puede arrancar con él.
        val programa = CoreografiaDeBaile.programar(candidatos(), 0.0, preferida = "anim/remate.vrma")
        assertEquals("anim/base_a.vrma", programa.first().ruta)
    }

    @Test
    fun `sin preferida todo sigue como en la 1_21`() {
        val conNull = CoreografiaDeBaile.programar(candidatos(), 0.5, preferida = null)
        val sinParametro = CoreografiaDeBaile.programar(candidatos(), 0.5)
        assertEquals(sinParametro.map { it.ruta }, conNull.map { it.ruta })
    }
}
