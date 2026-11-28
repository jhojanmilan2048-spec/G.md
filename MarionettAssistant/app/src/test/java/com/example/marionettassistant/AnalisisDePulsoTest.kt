package com.example.marionettassistant

import com.example.marionettassistant.domain.music.AnalisisDePulso
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.sin
import kotlin.random.Random

/**
 * Pruebas de la detección de pulso (M2) con señales sintéticas de ritmo conocido.
 *
 * No hace falta un teléfono ni un micrófono: el análisis es puro, así que se le dan
 * muestras PCM y se comprueba qué ritmo saca. Los generadores imitan lo que llega del
 * micrófono: un bombo (seno grave que decae) cada tiempo, caja en 2 y 4, y a veces una
 * melodía y ruido de fondo.
 */
class AnalisisDePulsoTest {

    private val fs = 16_000

    /** Un bombo: seno de 55 Hz que decae. Es lo que el filtro de graves deja pasar. */
    private fun bombo(muestras: FloatArray, inicio: Int, amplitud: Double = 0.9, ms: Int = 80) {
        val largo = ms * fs / 1000
        for (j in 0 until largo) {
            val i = inicio + j
            if (i >= muestras.size) return
            val t = j.toDouble() / fs
            muestras[i] += (amplitud * exp(-t * 40) * sin(2 * PI * 55 * t)).toFloat()
        }
    }

    private fun caja(muestras: FloatArray, inicio: Int, azar: Random, amplitud: Double = 0.2) {
        val largo = 50 * fs / 1000
        for (j in 0 until largo) {
            val i = inicio + j
            if (i >= muestras.size) return
            val t = j.toDouble() / fs
            muestras[i] += (amplitud * exp(-t * 70) * (azar.nextDouble() * 2 - 1)).toFloat()
        }
    }

    /** Solo el pulso: un bombo por tiempo. */
    private fun soloBombo(bpm: Int, segundos: Double = 6.0): ShortArray {
        val muestras = FloatArray((fs * segundos).toInt())
        var t = 0.0
        while (t < segundos) {
            bombo(muestras, (t * fs).toInt())
            t += 60.0 / bpm
        }
        return aPcm(muestras)
    }

    /**
     * Algo más parecido a una canción: bombo en cada tiempo, caja en 2 y 4, melodía
     * continua de 220 Hz y ruido de fondo.
     */
    private fun musicaSintetica(bpm: Int, segundos: Double = 7.0, semilla: Int = 7): ShortArray {
        val azar = Random(semilla)
        val muestras = FloatArray((fs * segundos).toInt())
        var t = 0.0
        var tiempo = 0
        while (t < segundos) {
            val inicio = (t * fs).toInt()
            bombo(muestras, inicio)
            if (tiempo % 4 == 1 || tiempo % 4 == 3) caja(muestras, inicio, azar)
            t += 60.0 / bpm
            tiempo++
        }
        for (i in muestras.indices) {
            muestras[i] += (0.12 * sin(2 * PI * 220 * i / fs)).toFloat()
            // El ruido se pasa a Float antes de sumarlo: Float += Double no compila.
            muestras[i] += ((azar.nextDouble() * 2 - 1) * 0.02).toFloat()
        }
        return aPcm(muestras)
    }

    private fun aPcm(muestras: FloatArray): ShortArray =
        ShortArray(muestras.size) { (muestras[it].coerceIn(-1f, 1f) * 32767).toInt().toShort() }

    private fun silencio(segundos: Double = 6.0): ShortArray = ShortArray((fs * segundos).toInt())

    private fun ruido(segundos: Double = 6.0, amplitud: Double = 0.3, semilla: Int = 3): ShortArray {
        val azar = Random(semilla)
        return ShortArray((fs * segundos).toInt()) {
            ((azar.nextDouble() * 2 - 1) * amplitud * 32767).toInt().toShort()
        }
    }

    // ── Lo normal: detecta el pulso ──────────────────────────────────────

    @Test
    fun `detecta el pulso de un click track en todo el rango`() {
        for (bpm in listOf(60, 70, 80, 90, 100, 110, 120, 128, 140, 150, 170, 180)) {
            val r = AnalisisDePulso.medir(soloBombo(bpm), fs)
            assertTrue("no detectó nada a $bpm BPM", r.bpm > 0)
            assertTrue(
                "esperaba ~$bpm BPM y dio ${r.bpm}",
                AnalisisDePulso.mismaOctava(r.bpm, bpm) || abs(r.bpm - bpm) <= 2
            )
            assertTrue("confianza baja a $bpm BPM: ${r.confianza}", r.confianza >= 0.5f)
        }
    }

    @Test
    fun `detecta el pulso con música de fondo y ruido`() {
        for (bpm in listOf(90, 100, 110, 120, 128, 140, 150)) {
            val r = AnalisisDePulso.medir(musicaSintetica(bpm), fs)
            assertTrue(
                "esperaba ~$bpm BPM y dio ${r.bpm}",
                AnalisisDePulso.mismaOctava(r.bpm, bpm) || abs(r.bpm - bpm) <= 2
            )
            assertTrue("confianza baja a $bpm BPM: ${r.confianza}", r.confianza >= 0.4f)
        }
    }

    @Test
    fun `el valor cabe en el rango que la app acepta`() {
        val r = AnalisisDePulso.medir(musicaSintetica(124), fs)
        assertTrue(r.bpm in AnalisisDePulso.BPM_MINIMO..AnalisisDePulso.BPM_MAXIMO)
        assertTrue(r.confianza in 0f..1f)
    }

    // ── Lo que NO debe detectar ──────────────────────────────────────────

    @Test
    fun `el silencio no tiene pulso`() {
        val r = AnalisisDePulso.medir(silencio(), fs)
        assertEquals(0, r.bpm)
        assertEquals(0f, r.confianza, 0.001f)
        assertFalse(r.util)
    }

    @Test
    fun `el ruido no se toma por música`() {
        val r = AnalisisDePulso.medir(ruido(), fs)
        assertFalse("el ruido dio ${r.bpm} BPM con confianza ${r.confianza}", r.util)
    }

    @Test
    fun `una ventana demasiado corta no alcanza`() {
        // 2 s es menos que el mínimo: mejor no decir nada que decir una barbaridad.
        val corto = soloBombo(120, segundos = 2.0)
        val r = AnalisisDePulso.medir(corto, fs)
        assertEquals(0, r.bpm)
    }

    @Test
    fun `la envolvente vacía no rompe nada`() {
        val r = AnalisisDePulso.bpmDesdeEnvolvente(FloatArray(0))
        assertEquals(AnalisisDePulso.Resultado.NADA, r)
    }

    // ── Detalles del algoritmo ───────────────────────────────────────────

    @Test
    fun `la octava se reconoce como el mismo pulso`() {
        assertTrue(AnalisisDePulso.mismaOctava(120, 120))
        assertTrue(AnalisisDePulso.mismaOctava(120, 60))
        assertTrue(AnalisisDePulso.mismaOctava(60, 120))
        assertTrue(AnalisisDePulso.mismaOctava(128, 64))
        assertFalse(AnalisisDePulso.mismaOctava(120, 100))
        assertFalse(AnalisisDePulso.mismaOctava(0, 120))
    }

    @Test
    fun `el filtro de graves deja el bombo y apaga la voz`() {
        // 55 Hz (bombo) contra 900 Hz (voz): después del filtro el grave tiene que
        // pesar mucho más. Es lo que permite mirar solo los golpes.
        val filtroGrave = AnalisisDePulso.FiltroGraves(fs)
        val filtroAgudo = AnalisisDePulso.FiltroGraves(fs)
        var grave = 0.0
        var agudo = 0.0
        for (i in 0 until fs / 2) {
            val t = i.toDouble() / fs
            grave += abs(filtroGrave.procesar((0.8 * sin(2 * PI * 55 * t)).toFloat()))
            agudo += abs(filtroAgudo.procesar((0.8 * sin(2 * PI * 900 * t)).toFloat()))
        }
        assertTrue("grave $grave · agudo $agudo", grave > agudo * 3)
    }

    @Test
    fun `la envolvente tiene una trama cada 10 ms`() {
        val env = AnalisisDePulso.envolvente(silencio(2.0), fs)
        assertEquals(200, env.size)
    }

    @Test
    fun `un pulso lento y uno rápido no se confunden`() {
        val lento = AnalisisDePulso.medir(soloBombo(72), fs)
        val rapido = AnalisisDePulso.medir(soloBombo(144), fs)
        assertTrue(lento.bpm > 0 && rapido.bpm > 0)
        assertFalse(
            "72 y 144 deben distinguirse: dio ${lento.bpm} y ${rapido.bpm}",
            lento.bpm == rapido.bpm
        )
    }
}
