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
        assertTrue(pantallazo.contains("screencap -p /sdcard/Pictures/Marionett/manos-x.png"))
        // A14.1: además captura, pide a la galería que indexe el archivo.
        assertTrue(pantallazo.contains("MEDIA_SCANNER_SCAN_FILE"))
        assertTrue(pantallazo.endsWith("|| :; }"))
    }

    // ── A14.1 — Verificación de efecto: el «OK:» no basta ─────────────

    @Test
    fun laVerificacionEsSoloLectura() {
        assertEquals(
            "settings get global wifi_on",
            ManosPolicy.comandoVerificacion(ManosPolicy.Orden(Accion.WIFI_OFF))
        )
        assertEquals(
            "settings get global bluetooth_on",
            ManosPolicy.comandoVerificacion(ManosPolicy.Orden(Accion.BLUETOOTH_ON))
        )
        assertEquals(
            "settings get global zen_mode",
            ManosPolicy.comandoVerificacion(ManosPolicy.Orden(Accion.DND_ON))
        )
        assertEquals(
            "settings get system screen_brightness",
            ManosPolicy.comandoVerificacion(ManosPolicy.Orden(Accion.BRILLO, nivel = 40))
        )
        val pantallazo = ManosPolicy.comandoVerificacion(
            ManosPolicy.Orden(Accion.PANTALLAZO), "/sdcard/Pictures/Marionett/manos-x.png"
        )
        assertEquals("test -s /sdcard/Pictures/Marionett/manos-x.png && echo EXISTE || echo FALTA", pantallazo)
        // Sin lectura honesta posible → null (no se adivina).
        assertNull(ManosPolicy.comandoVerificacion(ManosPolicy.Orden(Accion.ATRAS)))
        assertNull(ManosPolicy.comandoVerificacion(ManosPolicy.Orden(Accion.INICIO)))
        assertNull(ManosPolicy.comandoVerificacion(ManosPolicy.Orden(Accion.TOCAR, x = 1, y = 2)))
        assertNull(ManosPolicy.comandoVerificacion(ManosPolicy.Orden(Accion.PANTALLA_OFF)))
        assertNull(ManosPolicy.comandoVerificacion(ManosPolicy.Orden(Accion.ESTADO)))
    }

    @Test
    fun laVerificacionRechazaInyecciones() {
        for (malo in listOf("com.x; rm -rf /", "com.x && reboot", "a b", "com.x|id", "$(reboot)")) {
            try {
                ManosPolicy.comandoVerificacion(ManosPolicy.Orden(Accion.MATAR_APP, paquete = malo))
                throw AssertionError("aceptó el paquete malicioso: $malo")
            } catch (_: IllegalArgumentException) { /* correcto */ }
        }
        try {
            ManosPolicy.comandoVerificacion(ManosPolicy.Orden(Accion.PANTALLAZO), "/sdcard/a.png; reboot")
            throw AssertionError("aceptó una ruta con metacaracteres")
        } catch (_: IllegalArgumentException) { /* correcto */ }
        try {
            ManosPolicy.comandoVerificacion(ManosPolicy.Orden(Accion.BRILLO, nivel = 300))
            throw AssertionError("aceptó brillo 300")
        } catch (_: IllegalArgumentException) { /* correcto */ }
    }

    @Test
    fun elVeredictoNuncaAdivina() {
        // Confirmado: la lectura prueba que el cambio llegó.
        assertEquals(
            ManosPolicy.Veredicto.CONFIRMADO,
            ManosPolicy.evaluarVerificacion(ManosPolicy.Orden(Accion.WIFI_OFF), "OK:0")
        )
        assertEquals(
            ManosPolicy.Veredicto.CONFIRMADO,
            ManosPolicy.evaluarVerificacion(ManosPolicy.Orden(Accion.WIFI_ON), "OK:1")
        )
        assertEquals(
            ManosPolicy.Veredicto.CONFIRMADO,
            ManosPolicy.evaluarVerificacion(ManosPolicy.Orden(Accion.DND_OFF), "OK:0")
        )
        assertEquals(
            ManosPolicy.Veredicto.CONFIRMADO,
            ManosPolicy.evaluarVerificacion(ManosPolicy.Orden(Accion.BRILLO, nivel = 40), "OK:102")
        )
        assertEquals(
            ManosPolicy.Veredicto.CONFIRMADO,
            ManosPolicy.evaluarVerificacion(ManosPolicy.Orden(Accion.PANTALLAZO), "OK:EXISTE")
        )
        assertEquals(
            ManosPolicy.Veredicto.CONFIRMADO,
            ManosPolicy.evaluarVerificacion(ManosPolicy.Orden(Accion.MATAR_APP, paquete = "com.whatsapp"), "OK:RC=1")
        )
        // Sin cambio: el sistema dice lo contrario.
        assertEquals(
            ManosPolicy.Veredicto.SIN_CAMBIO,
            ManosPolicy.evaluarVerificacion(ManosPolicy.Orden(Accion.WIFI_OFF), "OK:1")
        )
        assertEquals(
            ManosPolicy.Veredicto.SIN_CAMBIO,
            ManosPolicy.evaluarVerificacion(ManosPolicy.Orden(Accion.BRILLO, nivel = 40), "OK:50")
        )
        assertEquals(
            ManosPolicy.Veredicto.SIN_CAMBIO,
            ManosPolicy.evaluarVerificacion(ManosPolicy.Orden(Accion.PANTALLAZO), "OK:FALTA")
        )
        assertEquals(
            ManosPolicy.Veredicto.SIN_CAMBIO,
            ManosPolicy.evaluarVerificacion(ManosPolicy.Orden(Accion.MATAR_APP, paquete = "com.whatsapp"), "OK:RC=0")
        )
        // Sin dato: error, pidof ausente, salida rara → se confiesa.
        assertEquals(
            ManosPolicy.Veredicto.SIN_DATO,
            ManosPolicy.evaluarVerificacion(ManosPolicy.Orden(Accion.WIFI_OFF), "ERR1:permiso")
        )
        assertEquals(
            ManosPolicy.Veredicto.SIN_DATO,
            ManosPolicy.evaluarVerificacion(ManosPolicy.Orden(Accion.WIFI_OFF), null)
        )
        assertEquals(
            ManosPolicy.Veredicto.SIN_DATO,
            ManosPolicy.evaluarVerificacion(ManosPolicy.Orden(Accion.MATAR_APP, paquete = "com.whatsapp"), "OK:RC=127")
        )
        assertEquals(
            ManosPolicy.Veredicto.SIN_DATO,
            ManosPolicy.evaluarVerificacion(ManosPolicy.Orden(Accion.WIFI_OFF), "OK:null")
        )
        // Órdenes sin lectura posible: jamás inventan veredicto.
        assertEquals(
            ManosPolicy.Veredicto.SIN_DATO,
            ManosPolicy.evaluarVerificacion(ManosPolicy.Orden(Accion.ATRAS), "OK:")
        )
    }

    @Test
    fun elMensajeDeSinCambioDiceElDato() {
        val wifi = ManosPolicy.mensajeSinCambio(ManosPolicy.Orden(Accion.WIFI_OFF), "1")
        assertTrue(wifi.contains("sigue encendido"))
        assertTrue(wifi.contains("wifi_on=1"))
        val brillo = ManosPolicy.mensajeSinCambio(ManosPolicy.Orden(Accion.BRILLO, nivel = 40), "50")
        assertTrue(brillo.contains("50"))
        assertTrue(brillo.contains("40%"))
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

    // ── A14.6 — nuevos interruptores, volumen y pantalla ON ───────────

    @Test
    fun interruptoresNuevos() {
        assertEquals(Accion.AVION_ON, ManosPolicy.interpretar("enciende el modo avión")?.accion)
        assertEquals(Accion.AVION_OFF, ManosPolicy.interpretar("apaga el modo avion")?.accion)
        assertEquals(Accion.DATOS_ON, ManosPolicy.interpretar("conecta los datos móviles")?.accion)
        assertEquals(Accion.DATOS_OFF, ManosPolicy.interpretar("apaga los datos")?.accion)
        assertEquals(Accion.ROTACION_ON, ManosPolicy.interpretar("activa la rotación automática")?.accion)
        assertEquals(Accion.ROTACION_OFF, ManosPolicy.interpretar("desactiva la rotación")?.accion)
        assertEquals(Accion.PANTALLA_ON, ManosPolicy.interpretar("enciende la pantalla")?.accion)
        assertEquals(Accion.VOLUMEN_SUBE, ManosPolicy.interpretar("sube el volumen")?.accion)
        assertEquals(Accion.VOLUMEN_BAJA, ManosPolicy.interpretar("baja el volumen")?.accion)
        assertEquals(Accion.VOLUMEN_SUBE, ManosPolicy.interpretar("más volumen")?.accion)
        assertEquals(Accion.VOLUMEN_BAJA, ManosPolicy.interpretar("menos volumen")?.accion)
    }

    @Test
    fun comandosDeLosNuevos() {
        assertEquals(
            "cmd connectivity airplane-mode enable",
            ManosPolicy.comandoShell(ManosPolicy.Orden(Accion.AVION_ON))
        )
        assertEquals(
            "svc data disable",
            ManosPolicy.comandoShell(ManosPolicy.Orden(Accion.DATOS_OFF))
        )
        assertEquals(
            "settings put system accelerometer_rotation 1",
            ManosPolicy.comandoShell(ManosPolicy.Orden(Accion.ROTACION_ON))
        )
        assertEquals(
            "input keyevent 224",
            ManosPolicy.comandoShell(ManosPolicy.Orden(Accion.PANTALLA_ON))
        )
        assertEquals(
            "cmd media_session volume --stream 3 --adj raise",
            ManosPolicy.comandoShell(ManosPolicy.Orden(Accion.VOLUMEN_SUBE))
        )
        // Verificación: la hay donde hay lectura honesta; null donde no.
        assertEquals(
            "settings get global airplane_mode_on",
            ManosPolicy.comandoVerificacion(ManosPolicy.Orden(Accion.AVION_ON))
        )
        assertEquals(
            "settings get global mobile_data",
            ManosPolicy.comandoVerificacion(ManosPolicy.Orden(Accion.DATOS_OFF))
        )
        assertNull(ManosPolicy.comandoVerificacion(ManosPolicy.Orden(Accion.VOLUMEN_SUBE)))
        assertNull(ManosPolicy.comandoVerificacion(ManosPolicy.Orden(Accion.PANTALLA_ON)))
        assertTrue(ManosPolicy.usaInput(Accion.PANTALLA_ON))
        assertTrue(!ManosPolicy.usaInput(Accion.VOLUMEN_SUBE))
    }

    @Test
    fun veredictoDeLosNuevos() {
        assertEquals(
            ManosPolicy.Veredicto.CONFIRMADO,
            ManosPolicy.evaluarVerificacion(ManosPolicy.Orden(Accion.AVION_ON), "OK:1")
        )
        assertEquals(
            ManosPolicy.Veredicto.SIN_CAMBIO,
            ManosPolicy.evaluarVerificacion(ManosPolicy.Orden(Accion.AVION_ON), "OK:0")
        )
        assertEquals(
            ManosPolicy.Veredicto.CONFIRMADO,
            ManosPolicy.evaluarVerificacion(ManosPolicy.Orden(Accion.DATOS_OFF), "OK:0")
        )
        assertEquals(
            ManosPolicy.Veredicto.SIN_CAMBIO,
            ManosPolicy.evaluarVerificacion(ManosPolicy.Orden(Accion.DATOS_OFF), "OK:1")
        )
        assertEquals(
            ManosPolicy.Veredicto.CONFIRMADO,
            ManosPolicy.evaluarVerificacion(ManosPolicy.Orden(Accion.ROTACION_ON), "OK:1")
        )
        // Lectura rara («null», vacío): se confiesa, no se adivina.
        assertEquals(
            ManosPolicy.Veredicto.SIN_DATO,
            ManosPolicy.evaluarVerificacion(ManosPolicy.Orden(Accion.AVION_ON), "OK:null")
        )
        // Confirmaciones nuevas existen (el when es exhaustivo).
        assertEquals("Volumen subido.", ManosPolicy.confirmacion(ManosPolicy.Orden(Accion.VOLUMEN_SUBE)))
        assertEquals("Pantalla encendida.", ManosPolicy.confirmacion(ManosPolicy.Orden(Accion.PANTALLA_ON)))
    }

    @Test
    fun mensajeDeSinCambioDeLosNuevos() {
        val msg = ManosPolicy.mensajeSinCambio(ManosPolicy.Orden(Accion.AVION_ON), "0")
        assertTrue(msg.contains("airplane_mode_on=0"))
    }
}
