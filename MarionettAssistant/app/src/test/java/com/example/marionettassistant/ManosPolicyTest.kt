package com.example.marionettassistant

import com.example.marionettassistant.domain.manos.ManosPolicy
import com.example.marionettassistant.domain.manos.ManosPolicy.Accion
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** A14 — Las manos: política determinista, lista blanca por construcción. */
class ManosPolicyTest {

    // ── Reconocimiento ancho (regla del 26/11: otras palabras, mismo efecto) ──

    @Test
    fun pantallazoConVariasFrases() {
        for (f in listOf(
            "toma un pantallazo", "Saca una captura", "captura la pantalla",
            "hazme un screenshot", "toma una captura de pantalla"
        )) {
            assertEquals(f, Accion.PANTALLAZO, ManosPolicy.interpretar(f)?.accion)
        }
    }

    @Test
    fun matarAppResuelveElPaquete() {
        val orden = ManosPolicy.interpretar("mata whatsapp")
        assertEquals(Accion.MATAR_APP, orden?.accion)
        assertEquals("com.whatsapp", orden?.paquete)
        assertEquals("com.spotify.music", ManosPolicy.interpretar("cierra spotify")?.paquete)
        // Paquete crudo con pinta de paquete: pasa.
        assertEquals("com.ejemplo.app", ManosPolicy.interpretar("mata com.ejemplo.app")?.paquete)
    }

    @Test
    fun interruptoresYBrillo() {
        assertEquals(Accion.WIFI_ON, ManosPolicy.interpretar("enciende el wifi")?.accion)
        assertEquals(Accion.WIFI_OFF, ManosPolicy.interpretar("apaga el wifi")?.accion)
        assertEquals(Accion.BLUETOOTH_ON, ManosPolicy.interpretar("activa el bluetooth")?.accion)
        assertEquals(Accion.DND_ON, ManosPolicy.interpretar("pon el no molestar")?.accion)
        assertEquals(Accion.DND_OFF, ManosPolicy.interpretar("quita el no molestar")?.accion)
        val brillo = ManosPolicy.interpretar("pon el brillo al 40%")
        assertEquals(Accion.BRILLO, brillo?.accion)
        assertEquals(40, brillo?.nivel)
    }

    @Test
    fun navegacionYToques() {
        assertEquals(Accion.ATRAS, ManosPolicy.interpretar("vuelve atrás")?.accion)
        assertEquals(Accion.INICIO, ManosPolicy.interpretar("ve al inicio")?.accion)
        assertEquals(Accion.PANTALLA_OFF, ManosPolicy.interpretar("apaga la pantalla")?.accion)
        val toque = ManosPolicy.interpretar("toca en 540, 1200")
        assertEquals(Accion.TOCAR, toque?.accion)
        assertEquals(540, toque?.x)
        assertEquals(1200, toque?.y)
    }

    // ── Conservadora: lo dudoso va al modelo ──────────────────────────

    @Test
    fun preguntasYFrasesLargasNoSeInterceptan() {
        assertNull(ManosPolicy.interpretar("¿me explicas cómo apagar el wifi desde ajustes?"))
        assertNull(ManosPolicy.interpretar("ayer mi primo me dijo que apagara el wifi cuando viajo en bus"))
        assertNull(ManosPolicy.interpretar("mata al dragón del juego"))   // no es app conocida ni paquete
        assertNull(ManosPolicy.interpretar("cierra la puerta"))
        // La ÚNICA pregunta interceptada: el estado de Shizuku.
        assertEquals(Accion.ESTADO, ManosPolicy.interpretar("¿está shizuku encendido?")?.accion)
        assertEquals(Accion.ESTADO, ManosPolicy.interpretar("tienes manos?")?.accion)
    }

    // ── Lista blanca: comandos exactos y argumentos acotados ──────────

    @Test
    fun comandosExactos() {
        assertEquals(
            "am force-stop com.whatsapp",
            ManosPolicy.comandoShell(ManosPolicy.Orden(Accion.MATAR_APP, paquete = "com.whatsapp"))
        )
        assertEquals("svc wifi enable", ManosPolicy.comandoShell(ManosPolicy.Orden(Accion.WIFI_ON)))
        assertEquals("input keyevent 4", ManosPolicy.comandoShell(ManosPolicy.Orden(Accion.ATRAS)))
        assertEquals(
            "input tap 540 1200",
            ManosPolicy.comandoShell(ManosPolicy.Orden(Accion.TOCAR, x = 540, y = 1200))
        )
        // Brillo 40% → 102 crudo, con el modo automático apagado primero.
        assertEquals(
            "settings put system screen_brightness_mode 0 && settings put system screen_brightness 102",
            ManosPolicy.comandoShell(ManosPolicy.Orden(Accion.BRILLO, nivel = 40))
        )
        val pantallazo = ManosPolicy.comandoShell(
            ManosPolicy.Orden(Accion.PANTALLAZO), "/sdcard/Pictures/Marionett/manos-x.png"
        )
        assertTrue(pantallazo.endsWith("screencap -p /sdcard/Pictures/Marionett/manos-x.png"))
    }

    @Test
    fun laListaBlancaRechazaInyecciones() {
        // Un "paquete" con metacaracteres de shell JAMÁS llega al comando.
        for (malo in listOf("com.x; rm -rf /", "com.x && reboot", "a b", "com.x|id", "$(reboot)")) {
            try {
                ManosPolicy.comandoShell(ManosPolicy.Orden(Accion.MATAR_APP, paquete = malo))
                throw AssertionError("aceptó el paquete malicioso: $malo")
            } catch (_: IllegalArgumentException) { /* correcto */ }
        }
        // Y tampoco se interpreta desde el chat.
        assertNull(ManosPolicy.interpretar("mata com.x; rm -rf /"))
        // Ruta de pantallazo rara: rechazada.
        try {
            ManosPolicy.comandoShell(ManosPolicy.Orden(Accion.PANTALLAZO), "/sdcard/a.png; reboot")
            throw AssertionError("aceptó una ruta con metacaracteres")
        } catch (_: IllegalArgumentException) { /* correcto */ }
        // Brillo fuera de rango.
        try {
            ManosPolicy.comandoShell(ManosPolicy.Orden(Accion.BRILLO, nivel = 300))
            throw AssertionError("aceptó brillo 300")
        } catch (_: IllegalArgumentException) { /* correcto */ }
    }

    @Test
    fun estadoNoFabricaComandos() {
        try {
            ManosPolicy.comandoShell(ManosPolicy.Orden(Accion.ESTADO))
            throw AssertionError("ESTADO no debe ejecutar shell")
        } catch (_: IllegalArgumentException) { /* correcto */ }
    }

    @Test
    fun lasAccionesDeInputAvisanDelCandadoXiaomi() {
        assertTrue(ManosPolicy.usaInput(Accion.TOCAR))
        assertTrue(ManosPolicy.usaInput(Accion.ATRAS))
        assertTrue(!ManosPolicy.usaInput(Accion.WIFI_ON))
        assertTrue(!ManosPolicy.usaInput(Accion.PANTALLAZO))
    }
}
