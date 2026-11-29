package com.example.marionettassistant.service

import com.example.marionettassistant.domain.agent.AgentIntentPolicy

/**
 * Textos del flujo de recuperación de Shizuku **oficial 13.5.4**, verificados en el repo
 * RikkaApps/Shizuku:
 *  - `home_start_wireless_adb.xml`: botón `@android:id/button1` = `Start` (EN) / `Iniciar` (ES).
 *  - `WadbNotEnabledDialogFragment`: diálogo de "depuración inalámbrica no activa" con
 *    `android.R.string.ok` → `OK` / `Aceptar` (NO navega a Ajustes: solo informa).
 *  - `values-es/strings.xml`: `Depuración inalámbrica` (fila de Opciones de desarrollador).
 * Puro (sin importar Android) para poder testearlo en JVM.
 */
object RecuperadorNodos {

    /** Coincidencia EXACTA tras normalizar: «Reiniciar» (restart) NO debe confundirse con «Iniciar». */
    private val INICIO = setOf("start", "iniciar", "start shizuku", "iniciar shizuku")
    private val ACEPTAR = setOf("ok", "aceptar", "acepta", "yes")

    fun normal(texto: String?): String? {
        val bruto = texto?.takeIf { it.isNotBlank() } ?: return null
        val limpio = AgentIntentPolicy.normalizar(bruto)
            .replace(Regex("\\s+"), " ")
            .trim()
            .trim { it in ".,;:!?…" }
        return limpio.ifBlank { null }
    }

    fun esBotonInicio(texto: String?): Boolean = normal(texto)?.let { it in INICIO } == true

    fun esAceptar(texto: String?): Boolean = normal(texto)?.let { it in ACEPTAR } == true

    fun esDepuracionInalambrica(texto: String?): Boolean {
        val n = normal(texto) ?: return false
        return n.contains("depuracion inalambrica") || n.contains("wireless debugging")
    }

    /** Para interruptores/filas de wifi («Wi-Fi», «wi-fi», «wifi»). */
    fun esWifi(texto: String?): Boolean {
        val n = normal(texto) ?: return false
        return n.contains("wifi") || n.contains("wi-fi") || n.contains("wi fi")
    }

    /** Botón-puerto del diálogo de descubrimiento de Shizuku (p. ej. «37843»). */
    fun esPuerto(texto: String?): Boolean {
        val n = normal(texto) ?: return false
        if (n.length !in 1..5 || !n.all { it in '0'..'9' }) return false
        return n.toIntOrNull()?.let { it in 1..65535 } == true
    }

    /** Como esWifi pero corto, para no morder notificaciones largas que contengan «wifi». */
    fun esWifiTile(texto: String?): Boolean {
        val n = normal(texto) ?: return false
        return esWifi(n) && n.length <= 14
    }
}
