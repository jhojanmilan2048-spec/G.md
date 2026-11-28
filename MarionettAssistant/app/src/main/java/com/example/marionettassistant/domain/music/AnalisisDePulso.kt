package com.example.marionettassistant.domain.music

import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.roundToInt
import kotlin.math.sqrt

/**
 * Detecta el pulso de la música **a partir del sonido**, no de su título (M2).
 *
 * Hasta la 1.22 el ritmo salía de un hash del título (estable, pero inventado) o de
 * que la persona marcara el compás con el dedo. Esto mide de verdad: se escucha el
 * audio con el micrófono, se filtra a la banda del bombo y se busca la periodicidad.
 *
 * Por qué así y no de otra forma:
 * - **`Visualizer`** está deprecada desde Android 9 y exige el permiso de grabación;
 *   además solo ve el audio de **esta** app, y la música la pone Spotify o Pulsar.
 * - **`AudioPlaybackCapture`** (Android 10) permitiría capturar otras apps, pero solo
 *   si la app de origen lo autoriza, y Spotify lo tiene desactivado por defecto.
 * - El **micrófono** es lo único que funciona con cualquier reproductor, sin pedirle
 *   permiso a nadie más. Suena por el altavoz y el teléfono lo oye.
 *
 * El algoritmo es el clásico de detección de pulso, adaptado a lo que se puede gastar
 * en un teléfono:
 *
 * 1. **Paso bajo a 150 Hz**: el bombo y el bajo viven ahí; la voz y los platos, no.
 * 2. **Envolvente de energía** a 100 tramas por segundo (10 ms), que es la resolución
 *    con la que se mide un golpe.
 * 3. **Onsets**: solo cuentan los aumentos de energía, no los descensos. Un bombo es
 *    un salto; el silencio entre bombos, no.
 * 4. **Autocorrelación** entre 60 y 200 BPM: el pulso es el retardo en el que la señal
 *    se parece a sí misma.
 * 5. **Retardo fraccionario**: 160 BPM son 37,5 tramas, y redondear a 37 o 38 hacía
 *    que el detector prefiriera la mitad del tempo. Por eso la correlación se hace
 *    sobre la señal remuestreada ×4 y los retardos salen enteros.
 *
 * Todo es puro (sin Android, sin micrófono): el `DetectorDePulso` solo le pasa muestras.
 * Así esto se puede probar en JVM con señales sintéticas de ritmo conocido.
 */
object AnalisisDePulso {

    /** Tramas por segundo de la envolvente. 100 = una cada 10 ms. */
    const val FPS_ENVOLVENTE = 100

    /** Remuestreo de la envolvente para tener retardos enteros (ver punto 5). */
    const val SUBMUESTREO = 4

    /** Rango que se busca. Fuera de esto ya no es «el pulso de una canción». */
    const val BPM_MINIMO = 60
    const val BPM_MAXIMO = 200

    /** Por debajo de 90 BPM o por encima de 180 se informa el doble o la mitad. */
    private const val BPM_PREFERIDO_MIN = 88.0
    private const val BPM_PREFERIDO_MAX = 182.0

    /** Cuánto se tolera que un candidato sea peor que el mejor para preferirlo. */
    private const val TOLERANCIA_OCTAVA = 0.92

    /** Sin esto no hay pulso que medir: un golpe necesita contexto. */
    const val VENTANA_MINIMA_S = 3.0

    /** Confianza por debajo de la cual el resultado no se usa para nada. */
    const val CONFIANZA_MINIMA = 0.35f

    /** Confianza a partir de la cual se puede dar el ritmo por bueno y recordarlo. */
    const val CONFIANZA_ESTABLE = 0.55f

    /** Frecuencia de corte del filtro de graves: el bombo, no la voz. */
    const val CORTE_GRAVES_HZ = 150.0

    /** Lo que ha medido: 0 BPM significa «no se oye ningún pulso». */
    data class Resultado(
        val bpm: Int,
        val confianza: Float
    ) {
        val util: Boolean get() = bpm > 0 && confianza >= CONFIANZA_MINIMA
        val estable: Boolean get() = bpm > 0 && confianza >= CONFIANZA_ESTABLE

        companion object {
            val NADA = Resultado(0, 0f)
        }
    }

    /**
     * Filtro paso bajo de un polo: deja pasar el bombo y tira la voz.
     *
     * Se aplica muestra a muestra y guarda su estado, así que sirve para un flujo de
     * audio en vivo sin tener que guardar el buffer entero.
     */
    class FiltroGraves(frecuenciaMuestreo: Int, corteHz: Double = CORTE_GRAVES_HZ) {
        // alfa = 1 - e^(-2π·fc/fs). Con 16 kHz y 150 Hz da ~0,057.
        private val alfa = 1.0 - exp(-2.0 * Math.PI * corteHz / frecuenciaMuestreo)
        private var y = 0.0

        fun procesar(muestra: Float): Float {
            y += alfa * (muestra - y)
            return y.toFloat()
        }

        fun reiniciar() {
            y = 0.0
        }
    }

    /**
     * Convierte muestras PCM en la envolvente de energía de los graves.
     *
     * @param pcm muestras de 16 bits con signo.
     * @param frecuenciaMuestreo típicamente 16 000.
     * @param fps tramas por segundo (por defecto 100).
     */
    fun envolvente(
        pcm: ShortArray,
        frecuenciaMuestreo: Int,
        fps: Int = FPS_ENVOLVENTE
    ): FloatArray {
        if (pcm.isEmpty() || frecuenciaMuestreo <= 0 || fps <= 0) return FloatArray(0)
        val tamanoTrama = (frecuenciaMuestreo / fps).coerceAtLeast(1)
        val filtro = FiltroGraves(frecuenciaMuestreo)
        val salida = FloatArray(pcm.size / tamanoTrama)
        var suma = 0.0
        var dentro = 0
        var indice = 0
        for (muestra in pcm) {
            val filtrada = filtro.procesar(muestra / 32768.0f)
            suma += (filtrada.toDouble() * filtrada)
            dentro++
            if (dentro == tamanoTrama) {
                salida[indice++] = sqrt(suma / dentro).toFloat()
                suma = 0.0
                dentro = 0
            }
        }
        return if (indice == salida.size) salida else salida.copyOf(indice)
    }

    /**
     * Calcula el pulso de una envolvente ya medida.
     *
     * Es la parte cara (autocorrelación sobre la señal remuestreada), así que está
     * separada del filtro: el `DetectorDePulso` la llama una vez por segundo sobre
     * los últimos segundos de audio, no en cada bloque.
     */
    fun bpmDesdeEnvolvente(
        envolvente: FloatArray,
        fps: Int = FPS_ENVOLVENTE
    ): Resultado {
        val minimo = (VENTANA_MINIMA_S * fps).toInt()
        if (envolvente.size < minimo || fps <= 0) return Resultado.NADA

        val n = envolvente.size
        // 1. Onsets: solo los aumentos de energía.
        val onsets = FloatArray(n)
        for (i in 1 until n) {
            val subida = envolvente[i] - envolvente[i - 1]
            if (subida > 0f) onsets[i] = subida
        }
        // 2. Suavizado triangular: un golpe no es una muestra, ocupa unas tramas.
        val suave = FloatArray(n)
        for (i in 1 until n - 1) {
            suave[i] = (onsets[i - 1] + 2f * onsets[i] + onsets[i + 1]) / 4f
        }
        var media = 0.0
        for (v in suave) media += v
        media /= n
        val senal = FloatArray(n) { (suave[it] - media).toFloat() }

        // 3. Remuestreo ×4 por interpolación lineal, para que los retardos de
        //    tempos como 128 o 160 BPM no caigan entre dos tramas.
        val arriba = (n - 1) * SUBMUESTREO + 1
        val larga = FloatArray(arriba)
        for (i in 0 until n - 1) {
            val a = senal[i]
            val b = senal[i + 1]
            val base = i * SUBMUESTREO
            for (k in 0 until SUBMUESTREO) {
                larga[base + k] = a + (b - a) * k / SUBMUESTREO
            }
        }
        larga[arriba - 1] = senal[n - 1]

        var energia = 0.0
        for (v in larga) energia += v.toDouble() * v
        if (energia < 1e-12) return Resultado.NADA

        val fpsArriba = fps * SUBMUESTREO
        val lagMin = (fpsArriba * 60.0 / BPM_MAXIMO).roundToInt().coerceAtLeast(2)
        val lagMax = (fpsArriba * 60.0 / BPM_MINIMO).roundToInt()
        if (lagMax <= lagMin || lagMax >= larga.size) return Resultado.NADA

        // 4. Autocorrelación normalizada por la energía y por el solapamiento.
        val correlacion = DoubleArray(lagMax + 1)
        var mejor = 0.0
        for (lag in lagMin..lagMax) {
            var suma = 0.0
            val cuenta = larga.size - lag
            for (i in 0 until cuenta) suma += larga[i].toDouble() * larga[i + lag]
            val r = (suma / energia) * (larga.size.toDouble() / cuenta)
            correlacion[lag] = r
            if (r > mejor) mejor = r
        }
        if (mejor <= 0.0) return Resultado.NADA

        // 5. Octava: un pulso de 160 BPM también «encaja» a 80. Entre los candidatos
        //    casi iguales se prefiere el rápido, que es el que se baila.
        var elegido = 0
        var mejorPuntuacion = -1.0
        for (lag in lagMin..lagMax) {
            val r = correlacion[lag]
            if (r < mejor * TOLERANCIA_OCTAVA) continue
            val bpm = fpsArriba * 60.0 / lag
            if (bpm < BPM_PREFERIDO_MIN || bpm > BPM_PREFERIDO_MAX) continue
            val puntuacion = r * 1000.0 + bpm          // el rápido gana los empates
            if (puntuacion > mejorPuntuacion) {
                mejorPuntuacion = puntuacion
                elegido = lag
            }
        }
        if (elegido == 0) {
            // Ningún candidato en el rango preferido: se queda el mejor absoluto.
            for (lag in lagMin..lagMax) {
                if (correlacion[lag] >= mejor) { elegido = lag; break }
            }
        }
        if (elegido == 0) return Resultado.NADA

        val bpm = (fpsArriba * 60.0 / elegido).roundToInt()
        if (bpm < BPM_MINIMO || bpm > BPM_MAXIMO) return Resultado.NADA
        val confianza = correlacion[elegido].coerceIn(0.0, 1.0).toFloat()
        return Resultado(bpm, (confianza * 100).roundToInt() / 100f)
    }

    /**
     * Atajo para pruebas y para medir un archivo: de muestras PCM a pulso.
     */
    fun medir(pcm: ShortArray, frecuenciaMuestreo: Int): Resultado =
        bpmDesdeEnvolvente(envolvente(pcm, frecuenciaMuestreo), FPS_ENVOLVENTE)

    /** Distancia en BPM entre dos ritmos, contando la octava como el mismo pulso. */
    fun mismaOctava(a: Int, b: Int): Boolean {
        if (a <= 0 || b <= 0) return false
        val razon = a.toDouble() / b
        return abs(razon - 1.0) < 0.04 ||
            abs(razon - 2.0) < 0.08 ||
            abs(razon - 0.5) < 0.05
    }
}
