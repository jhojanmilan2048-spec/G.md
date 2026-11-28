package com.example.marionettassistant.domain.orden

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class DetectorResiduosTest {

    @Test
    fun `carpeta conocida sin su app es residuo`() {
        val residuos = DetectorResiduos.encontrar(
            carpetasRaiz = listOf("Telegram", "Download", "DCIM"),
            paquetesInstalados = setOf("com.whatsapp")
        )
        assertEquals(1, residuos.size)
        assertEquals("Telegram", residuos[0].carpeta)
        assertEquals("org.telegram.messenger", residuos[0].paqueteAusente)
    }

    @Test
    fun `carpeta conocida con su app instalada no es residuo`() {
        val residuos = DetectorResiduos.encontrar(
            carpetasRaiz = listOf("Telegram"),
            paquetesInstalados = setOf("org.telegram.messenger")
        )
        assertTrue(residuos.isEmpty())
    }

    @Test
    fun `las carpetas del sistema jamas son residuo`() {
        val residuos = DetectorResiduos.encontrar(
            carpetasRaiz = listOf("DCIM", "Download", "Android", "Documents", "Music", "Marionett"),
            paquetesInstalados = emptySet()
        )
        assertTrue(residuos.isEmpty())
    }

    @Test
    fun `una carpeta desconocida no se toca aunque no haya apps`() {
        // "MisProyectos" no está en la lista curada: puede ser del usuario.
        val residuos = DetectorResiduos.encontrar(
            carpetasRaiz = listOf("MisProyectos", "fotos del viaje"),
            paquetesInstalados = emptySet()
        )
        assertTrue(residuos.isEmpty())
    }

    @Test
    fun `el nombre se compara sin distinguir mayusculas`() {
        val residuos = DetectorResiduos.encontrar(
            carpetasRaiz = listOf("WHATSAPP"),
            paquetesInstalados = emptySet()
        )
        assertEquals(1, residuos.size)
        assertEquals("com.whatsapp", residuos[0].paqueteAusente)
    }
}
