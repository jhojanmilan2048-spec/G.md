package com.example.marionettassistant

import com.example.marionettassistant.service.RecuperadorNodos
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class RecuperadorNodosTest {

    @Test
    fun botonInicio_esElTextoDeShizuku_espanolYingles() {
        // home_start_wireless_adb.xml: @string/home_root_button_start = "Start" / "Iniciar"
        assertTrue(RecuperadorNodos.esBotonInicio("Iniciar"))
        assertTrue(RecuperadorNodos.esBotonInicio("Start"))
        assertTrue(RecuperadorNodos.esBotonInicio("Iniciar.")) // con puntuación
        assertTrue(RecuperadorNodos.esBotonInicio("  iniciar  ")) // con espacios
    }

    @Test
    fun botonInicio_noConfundeConOtrosBotones() {
        assertFalse(RecuperadorNodos.esBotonInicio("Reiniciar")) // ¡clave! restart ≠ start
        assertFalse(RecuperadorNodos.esBotonInicio("Guía paso-a-paso"))
        assertFalse(RecuperadorNodos.esBotonInicio("Emparejar"))
        assertFalse(RecuperadorNodos.esBotonInicio("Aceptar"))
        assertFalse(RecuperadorNodos.esBotonInicio(null))
        assertFalse(RecuperadorNodos.esBotonInicio(""))
    }

    @Test
    fun depuracionInalambrica_detectaFilaDeAjustes() {
        // values-es/strings.xml de Shizuku: "Depuración inalámbrica"; EN: "Wireless debugging"
        assertTrue(RecuperadorNodos.esDepuracionInalambrica("Depuración inalámbrica"))
        assertTrue(RecuperadorNodos.esDepuracionInalambrica("Wireless debugging"))
        assertFalse(RecuperadorNodos.esDepuracionInalambrica("Depuración USB"))
        assertFalse(RecuperadorNodos.esDepuracionInalambrica("Opciones de desarrollador"))
    }

    @Test
    fun wifi_detectaInterruptorYTilePeroNoNotificacionesLargas() {
        assertTrue(RecuperadorNodos.esWifi("Wi-Fi"))
        assertTrue(RecuperadorNodos.esWifi("wifi"))
        assertTrue(RecuperadorNodos.esWifiTile("Wi-Fi"))
        // Tile corto: el de avisos largos que solo mencionan "wifi" queda fuera.
        assertFalse(RecuperadorNodos.esWifiTile("Notificación de red: wifi disponible en casa"))
        assertFalse(RecuperadorNodos.esWifiTile(null))
    }

    @Test
    fun aceptar_detectaDialogoDeShizuku() {
        // WadbNotEnabledDialogFragment usa android.R.string.ok → "OK" / "Aceptar"
        assertTrue(RecuperadorNodos.esAceptar("OK"))
        assertTrue(RecuperadorNodos.esAceptar("Aceptar"))
        assertFalse(RecuperadorNodos.esAceptar("Cancelar"))
        assertFalse(RecuperadorNodos.esAceptar("Iniciar"))
    }

    @Test
    fun puerto_detectaBotonDelDialogoDeDescubrimiento() {
        // AdbDialogFragment: botón neutro con el puerto (1..65553) si ya se conoce.
        assertTrue(RecuperadorNodos.esPuerto("37843"))
        assertTrue(RecuperadorNodos.esPuerto("4096"))
        assertFalse(RecuperadorNodos.esPuerto("Iniciar"))
        assertFalse(RecuperadorNodos.esPuerto("13.5.4")) // versión, no puerto
        assertFalse(RecuperadorNodos.esPuerto(null))
    }
}
