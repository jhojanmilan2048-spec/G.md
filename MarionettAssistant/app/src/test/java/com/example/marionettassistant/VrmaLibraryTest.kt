package com.example.marionettassistant

import com.example.marionettassistant.ui.avatar.VrmaLibrary
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * La importación de animaciones toca archivos que vienen de fuera: aquí se fija
 * que un nombre no pueda escapar de la carpeta y que un archivo que no sea
 * `.vrma` de verdad se rechace antes de llegar al motor 3D.
 */
class VrmaLibraryTest {

    private fun glb(vararg contenido: String): ByteArray {
        val json = contenido.joinToString("").toByteArray(Charsets.UTF_8)
        val salida = ByteArray(20 + json.size + 8)
        // magia "glTF", versión 2
        byteArrayOf(0x67, 0x6C, 0x54, 0x46).copyInto(salida, 0)
        salida[4] = 2
        // largo total (no lo usa el validador, pero se deja coherente)
        escribirInt(salida, 8, salida.size)
        escribirInt(salida, 12, json.size)
        escribirInt(salida, 16, 0x4E4F534A) // "JSON"
        json.copyInto(salida, 20)
        return salida
    }

    private fun escribirInt(destino: ByteArray, desde: Int, valor: Int) {
        destino[desde] = (valor and 0xFF).toByte()
        destino[desde + 1] = ((valor shr 8) and 0xFF).toByte()
        destino[desde + 2] = ((valor shr 16) and 0xFF).toByte()
        destino[desde + 3] = ((valor shr 24) and 0xFF).toByte()
    }

    // ── Validación del archivo ────────────────────────────────────────

    @Test
    fun `acepta un glb con la extension de animacion vrm`() {
        val archivo = glb("""{"asset":{"version":"2.0"},"extensions":{"VRMC_vrm_animation":{"specVersion":"1.0"}}}""")
        assertTrue(VrmaLibrary.esVrmaValido(archivo))
    }

    @Test
    fun `rechaza un glb de modelo sin animacion`() {
        val archivo = glb("""{"asset":{"version":"2.0"},"extensions":{"VRMC_vrm":{}}}""")
        assertFalse(VrmaLibrary.esVrmaValido(archivo))
    }

    @Test
    fun `rechaza cualquier cosa que no sea glb`() {
        assertFalse(VrmaLibrary.esVrmaValido(ByteArray(0)))
        assertFalse(VrmaLibrary.esVrmaValido("no soy un glb".toByteArray()))
        // GLB de la versión 1 no se acepta
        val v1 = glb("""{"extensions":{"VRMC_vrm_animation":{}}}""").also { it[4] = 1 }
        assertFalse(VrmaLibrary.esVrmaValido(v1))
        // bloque JSON truncado
        val truncado = glb("""{"extensions":{"VRMC_vrm_animation":{}}}""")
        assertFalse(VrmaLibrary.esVrmaValido(truncado.copyOfRange(0, 24)))
    }

    // ── Nombres ───────────────────────────────────────────────────────

    @Test
    fun `el nombre no puede escapar de la carpeta`() {
        assertEquals("evil.vrma", VrmaLibrary.nombreSeguro("../../evil.vrma"))
        assertEquals("etc-passwd.vrma", VrmaLibrary.nombreSeguro("/etc/passwd"))
        assertFalse(VrmaLibrary.nombreSeguro("../../evil.vrma")!!.contains("/"))
        assertFalse(VrmaLibrary.nombreSeguro("..\\..\\evil.vrma")!!.contains("\\"))
    }

    @Test
    fun `quita acentos espacios y simbolos`() {
        assertEquals("Bailes-en-espanol.vrma", VrmaLibrary.nombreSeguro("¡Bailes, en español!.vrma"))
        assertEquals("Dance50-boombastic.vrma", VrmaLibrary.nombreSeguro("Dance50-boombastic.vrma"))
        assertEquals("a-b.vrma", VrmaLibrary.nombreSeguro("a   b.vrma"))
    }

    @Test
    fun `un nombre inservible se descarta`() {
        // los acentos se quitan, no se descartan: "áéí" queda como "aei"
        assertEquals("aei.vrma", VrmaLibrary.nombreSeguro("áéí.vrma"))
        assertNull(VrmaLibrary.nombreSeguro("...vrma"))
        assertNull(VrmaLibrary.nombreSeguro(".vrma"))
        assertNull(VrmaLibrary.nombreSeguro("¡!¿?.vrma"))
    }

    @Test
    fun `recorta nombres larguisimos`() {
        val largo = VrmaLibrary.nombreSeguro("x".repeat(300) + ".vrma")!!
        assertTrue(largo.length <= 65)
        assertTrue(largo.endsWith(".vrma"))
    }

    // ── Catálogo ──────────────────────────────────────────────────────

    @Test
    fun `agrupa por categoria segun el nombre`() {
        assertEquals("Bailes", VrmaLibrary.categoria("Dance31-ankha"))
        assertEquals("Bailes", VrmaLibrary.categoria("RareDance2-arona"))
        assertEquals("Reposos", VrmaLibrary.categoria("idle4-break"))
        assertEquals("Reposos", VrmaLibrary.categoria("@KA_Idle01_breathing"))
        assertEquals("Saludos", VrmaLibrary.categoria("@KA_Idle16_WaveHands"))
        assertEquals("Sentarse", VrmaLibrary.categoria("@KA_Sit_Sorrow"))
        assertEquals("Explicación", VrmaLibrary.categoria("tutorial-explicacion"))
        assertEquals("Otros", VrmaLibrary.categoria("cosa-suelta"))
    }

    // ── Elección de baile (gacha) ─────────────────────────────────────

    @Test
    fun `sin bailes no hay nada que elegir`() {
        assertNull(VrmaLibrary.elegirBaile(emptyList(), 0.5))
    }

    @Test
    fun `con un solo baile siempre sale ese`() {
        assertEquals("anim/a.vrma", VrmaLibrary.elegirBaile(listOf("anim/a.vrma"), 0.99))
    }

    @Test
    fun `la mayoria de las veces sale un baile comun`() {
        val lista = (1..10).map { "anim/Dance$it-x.vrma" } + "anim/RareDance1-arona.vrma"
        var raros = 0
        for (i in 0 until 1000) {
            val elegido = VrmaLibrary.elegirBaile(lista, i / 1000.0)!!
            if (VrmaLibrary.esRaro(elegido)) raros++
        }
        // una sola «rara» entre 10 comunes: ~1 % de las veces
        assertTrue("salió $raros de 1000", raros in 1..25)
    }

    @Test
    fun `los bailes comunes reparten el resto`() {
        val lista = listOf("anim/Dance1-a.vrma", "anim/Dance2-b.vrma")
        val vistos = mutableSetOf<String>()
        for (i in 0 until 100) vistos += VrmaLibrary.elegirBaile(lista, i / 100.0)!!
        assertEquals(2, vistos.size)
    }

    @Test
    fun `reconoce las raras por el nombre`() {
        assertTrue(VrmaLibrary.esRaro("RareDance2-arona"))
        assertTrue(VrmaLibrary.esRaro("anim/RareDance9-split.vrma"))
        assertFalse(VrmaLibrary.esRaro("Dance50-boombastic"))
    }

    @Test
    fun `etiqueta legible sin guiones`() {
        assertEquals("Dance50 boombastic", VrmaLibrary.etiqueta("Dance50-boombastic"))
        assertEquals("Groove", VrmaLibrary.etiqueta("groove"))
    }
}
