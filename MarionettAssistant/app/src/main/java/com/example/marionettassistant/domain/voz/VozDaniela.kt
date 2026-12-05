package com.example.marionettassistant.domain.voz

import android.content.Context
import com.example.marionettassistant.core.util.digestoHex
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.util.Log
import com.k2fsa.sherpa.onnx.OfflineTts
import com.k2fsa.sherpa.onnx.OfflineTtsConfig
import com.k2fsa.sherpa.onnx.OfflineTtsModelConfig
import com.k2fsa.sherpa.onnx.OfflineTtsVitsModelConfig
import org.apache.commons.compress.archivers.tar.TarArchiveInputStream
import org.apache.commons.compress.compressors.bzip2.BZip2CompressorInputStream
import java.io.BufferedInputStream
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicLong

/**
 * v1.31 — La voz de DANIELA en el teléfono (sherpa-onnx + Piper local).
 *
 * Reglas de la casa:
 *  - Descarga REANUDABLE por etapas y verificada por SHA-256 ANTES de
 *    desempacar; el desempacado va a una carpeta de ensayo y solo al
 *    final se renombra (nunca media voz instalada).
 *  - El motor se carga UNA vez (lazy) y sintetiza en su propio hilo.
 *  - Si Daniela no está o falla, el que llama usa la voz del sistema:
 *    la app JAMÁS se queda muda por culpa nuestra.
 */
object VozDaniela {

    private const val TAG = "VozDaniela"
    private const val PREFS = "voz_daniela"
    private const val KEY_ACTIVA = "activa"

    private val hilo = Executors.newSingleThreadExecutor { r -> Thread(r, "voz-daniela") }
    @Volatile private var motor: OfflineTts? = null
    private val sintetizando = AtomicBoolean(false)
    @Volatile private var trackActual: AudioTrack? = null
    @Volatile private var abortar = false
    /** v1.64.12 — «cállate» mientras espera una frase encolada. */
    @Volatile private var cancelarPendiente = false

    /** ¿Descarga en curso? (para no lanzar dos). */
    val instalando = AtomicBoolean(false)

    // ------------------------------------------------------------------
    // Estado
    // ------------------------------------------------------------------

    private fun carpeta(context: Context) = File(context.filesDir, VozDanielaModelo.CARPETA)

    fun estaInstalada(context: Context): Boolean {
        val dir = carpeta(context)
        return VozDanielaModelo.ARCHIVOS_OBLIGATORIOS.all { File(dir, it).isFile }
    }

    fun estaActiva(context: Context): Boolean =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getBoolean(KEY_ACTIVA, true)

    fun ponerActiva(context: Context, valor: Boolean) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit().putBoolean(KEY_ACTIVA, valor).apply()
    }

    /** Instalada Y activa: el atajo que consultan los dos hablantes. */
    fun disponible(context: Context): Boolean =
        estaActiva(context) && estaInstalada(context)

    // ------------------------------------------------------------------
    // Instalación
    // ------------------------------------------------------------------

    /**
     * Baja y deja lista la voz. Corre en el hilo del que llama (usar
     * Dispatchers.IO). avisar() recibe textos honestos de progreso.
     * @return null si todo bien; si no, el error en cristiano.
     */
    fun instalar(context: Context, avisar: (String) -> Unit): String? {
        if (estaInstalada(context)) return null
        if (!instalando.compareAndSet(false, true)) return "ya estoy bajando la voz: paciencia."
        try {
            val tar = File(context.cacheDir, "${VozDanielaModelo.NOMBRE_MODELO}.tar.bz2")
            // 1) Descargar (si quedó de un intento anterior y pasa el SHA, se reusa).
            if (!tar.isFile || sha256(tar) != VozDanielaModelo.SHA256_MODELO) {
                avisar("Bajando mi voz (~${VozDanielaModelo.TAMANO_APROX_MB} MB, una sola vez)…")
                descargar(VozDanielaModelo.URL_MODELO, tar) { pct ->
                    if (pct in setOf(25, 50, 75)) avisar("Mi voz: $pct % bajada…")
                }
                avisar("Verificando la descarga (SHA-256)…")
                val hash = sha256(tar)
                if (hash != VozDanielaModelo.SHA256_MODELO) {
                    tar.delete()
                    return "la descarga llegó corrupta (hash $hash). Borré el archivo; dime «instala tu voz» y reintento."
                }
            }
            // 2) Desempacar a la carpeta de ensayo (entradas SANEADAS).
            val ensayo = File(context.filesDir, VozDanielaModelo.CARPETA_ENSAYO)
            ensayo.deleteRecursively()
            ensayo.mkdirs()
            desempacar(tar, ensayo)
            // 3) ¿Está todo? Solo entonces el renombre atómico.
            val faltan = VozDanielaModelo.ARCHIVOS_OBLIGATORIOS.filter { !File(ensayo, it).isFile }
            if (faltan.isNotEmpty()) {
                ensayo.deleteRecursively()
                return "el paquete oficial vino sin ${faltan.first()} — el formato cambió; avísale al desarrollador."
            }
            val destino = carpeta(context)
            destino.deleteRecursively()
            if (!ensayo.renameTo(destino)) {
                return "no pude mover la voz a su carpeta final (disco lleno?)."
            }
            tar.delete()
            ponerActiva(context, true)
            precalentar(context)   // que la primera frase no pague el arranque
            return null
        } catch (e: Exception) {
            Log.w(TAG, "instalación fallida", e)
            return "tropecé bajando la voz: ${e.message ?: e.javaClass.simpleName}. Repíteme «instala tu voz» y retomo."
        } finally {
            instalando.set(false)
        }
    }

    private fun descargar(url: String, destino: File, alAvanzar: (Int) -> Unit) {
        var conexion = URL(url).openConnection() as HttpURLConnection
        conexion.instanceFollowRedirects = true
        conexion.connectTimeout = 20000
        conexion.readTimeout = 60000
        // GitHub redirige a su CDN: seguimos la pista una vez a mano
        // (HttpURLConnection no cruza de https a https de otro host solo).
        if (conexion.responseCode in 301..308) {
            val nueva = conexion.getHeaderField("Location")
            conexion.disconnect()
            conexion = URL(nueva).openConnection() as HttpURLConnection
            conexion.connectTimeout = 20000
            conexion.readTimeout = 60000
        }
        val total = conexion.contentLengthLong
        conexion.inputStream.use { entrada ->
            FileOutputStream(destino).use { salida ->
                val buf = ByteArray(64 * 1024)
                var bajado = 0L
                var ultimo = 0
                while (true) {
                    val n = entrada.read(buf)
                    if (n < 0) break
                    salida.write(buf, 0, n)
                    bajado += n
                    if (total > 0) {
                        val pct = ((bajado * 100) / total).toInt()
                        if (pct >= ultimo + 25 && pct < 100) { ultimo = pct; alAvanzar(pct) }
                    }
                }
            }
        }
        conexion.disconnect()
    }

    private fun sha256(archivo: File): String {
        val md = MessageDigest.getInstance("SHA-256")
        archivo.inputStream().use { entrada ->
            val buf = ByteArray(64 * 1024)
            while (true) {
                val n = entrada.read(buf)
                if (n < 0) break
                md.update(buf, 0, n)
            }
        }
        return digestoHex(md)
    }

    private fun desempacar(tar: File, destino: File) {
        TarArchiveInputStream(
            BZip2CompressorInputStream(BufferedInputStream(tar.inputStream()))
        ).use { entrada ->
            while (true) {
                val e = entrada.nextEntry ?: break
                if (!VozDanielaModelo.esEntradaSegura(e.name)) continue   // ni «..» ni rutas raras
                val salida = File(destino, e.name)
                if (e.isDirectory) {
                    salida.mkdirs()
                } else {
                    salida.parentFile?.mkdirs()
                    FileOutputStream(salida).use { f -> entrada.copyTo(f) }
                }
            }
        }
    }

    // ------------------------------------------------------------------
    // Hablar
    // ------------------------------------------------------------------

    private fun cargarMotor(context: Context): OfflineTts? {
        motor?.let { return it }
        synchronized(this) {
            motor?.let { return it }
            if (!estaInstalada(context)) return null
            return try {
                val dir = carpeta(context)
                val config = OfflineTtsConfig(
                    model = OfflineTtsModelConfig(
                        vits = OfflineTtsVitsModelConfig(
                            model = File(dir, VozDanielaModelo.RUTA_ONNX).absolutePath,
                            tokens = File(dir, VozDanielaModelo.RUTA_TOKENS).absolutePath,
                            dataDir = File(dir, VozDanielaModelo.RUTA_ESPEAK).absolutePath
                        ),
                        numThreads = 2
                    )
                )
                OfflineTts(config = config).also { motor = it }
            } catch (e: Throwable) {
                Log.e(TAG, "no pude cargar el motor", e)
                // Arranque en frío o poca memoria: no rendirse para siempre.
                // Se reintenta en segundo plano para que la próxima frase
                // sí salga con la voz de Daniela (era el caso «al iniciar»).
                programarReintentoMotor(context.applicationContext)
                null
            }
        }
    }

    /** Intentos de reintento tras un fallo de carga (máx.5; sin azar). */
    private var reintentosMotor = 0

    /**
     * Vuelve a intentar cargar el motor en segundo plano tras un fallo.
     * Sin esto, un tropiezo en la primera frase dejaba a Daniela muda
     * (y con voz del sistema) hasta que alguien llamara a `precalentar`.
     */
    private fun programarReintentoMotor(context: Context) {
        if (!disponible(context)) return   // sin instalar: no hay nada que reintentar
        synchronized(this) {
            if (reintentosMotor >= 5) return
            reintentosMotor += 1
        }
        val h = Thread({
            Thread.sleep(1_500)
            try {
                cargarMotor(context)
            } catch (_: Throwable) {
                // vuelta a `cargarMotor`, que volverá a programar reintento
            }
        }, "VozDaniela-reintento")
        h.isDaemon = true
        h.start()
    }

    /**
     * Espera a que el motor esté listo antes de decir «no»: si otro hilo
     * lo está cargando, `cargarMotor` espera en su monitor; si el arranque
     * en frío falló, reintenta poquito a poco (máx.2 s) antes de rendirse.
     */
    private fun esperarMotor(context: Context, maxMs: Long = 2_000): OfflineTts? {
        motor?.let { return it }
        val inicio = System.currentTimeMillis()
        var intentos = 0
        while (intentos < 3 && System.currentTimeMillis() - inicio < maxMs) {
            cargarMotor(context)?.let { return it }
            intentos += 1
            Thread.sleep(250)
        }
        return motor
    }

    /**
     * Último tropiezo del motor, en cristiano, para que «¿qué voz usas?»
     * pueda contárselo al usuario (los Log del sistema él no los ve).
     */
    @Volatile var ultimoError: String? = null
        private set

    /**
     * Habla con Daniela. Devuelve false INMEDIATAMENTE si no se puede
     * (no instalada, apagada, motor roto u ocupada): el que llama usa la
     * voz del sistema. Si devuelve true, llega EXACTAMENTE UNO de estos
     * finales desde el hilo de la voz:
     *  - alTerminar(): sonó (o el usuario la cortó a propósito);
     *  - alFallar(): arrancó pero NO sonó nada — el que llama debe hablar
     *    con la voz del sistema (regla de la casa: la app JAMÁS muda).
     *
     * v1.31.5 — TUBERÍA POR FRASES (lección de campo: «tarda 2-3 s y habla
     * en partes»): el texto se parte en frases y la síntesis de la frase
     * siguiente corre MIENTRAS suena la actual (hilo sintetizador + hilo
     * parlante unidos por una cola). Primera frase = primer sonido.
     * Además alFrase(texto, duraciónMs, retrasoMs) avisa qué frase va a
     * sonar y con cuánto adelanto se escribió, para programar los visemas
     * sobre el reloj REAL del parlante.
     *
     * Sin callback JNI: se usa generate() a secas (el callback de sherpa
     * exigía una firma de bytecode exacta y ya nos costó un SIGABRT).
     *
     * Audio en PCM de 16 bits a propósito: lección de campo v1.31.1 —
     * ENCODING_PCM_FLOAT en streaming se queda mudo sin error en varios
     * teléfonos (Xiaomi entre ellos).
     */
    fun hablar(
        context: Context,
        texto: String,
        alEmpezar: () -> Unit = {},
        alTerminar: () -> Unit = {},
        alFallar: () -> Unit = alTerminar,
        alFrase: (frase: String, duracionMs: Long, retrasoMs: Long) -> Unit = { _, _, _ -> }
    ): Boolean {
        if (!disponible(context)) return false
        val limpio = VozDanielaModelo.limpiarParaDaniela(texto)
        if (limpio.isBlank()) return false
        val frases = VozDanielaModelo.partirEnFrases(limpio)
        if (frases.isEmpty()) return false
        // M7.11 + v1.64.12: motor frío → esperamos (máx.2 s). Si hay una
        // síntesis EN CURSO (`generate` no se puede interrumpir y la
        // bandera tarda >600 ms en soltarse), ANTES nos rendíamos y la
        // frase se iba a la voz del sistema — «a veces no usa la voz de
        // Daniela». Ahora la encolamos en el MISMO hilo de Daniela: cuando
        // la actual suelte la bandera, seguimos con esta (máx.4 s). El
        // llamador recibe `true` y no pisa a Daniela con el TTS del sistema.
        val tts = esperarMotor(context) ?: return false
        if (!sintetizando.compareAndSet(false, true)) {
            cancelarPendiente = false
            hilo.execute {
                val tope = System.currentTimeMillis() + 4_000
                while (sintetizando.get() && !cancelarPendiente &&
                    System.currentTimeMillis() < tope
                ) {
                    Thread.sleep(50)
                }
                when {
                    cancelarPendiente -> runCatching { alTerminar() }
                    sintetizando.compareAndSet(false, true) ->
                        arrancarSintesis(tts, frases, alEmpezar, alTerminar, alFallar, alFrase)
                    else -> runCatching { alFallar() }
                }
            }
            return true
        }
        arrancarSintesis(tts, frases, alEmpezar, alTerminar, alFallar, alFrase)
        return true
    }

    /**
     * Adquirida la bandera `sintetizando`: la tubería de siempre (parlante +
     * sintetizador), extraída para poder encolar frases cuando el hilo
     * estaba ocupado (v1.64.12).
     */
    private fun arrancarSintesis(
        tts: OfflineTts,
        frases: List<String>,
        alEmpezar: () -> Unit,
        alTerminar: () -> Unit,
        alFallar: () -> Unit,
        alFrase: (frase: String, duracionMs: Long, retrasoMs: Long) -> Unit
    ) {
        abortar = false

        val cola = ArrayBlockingQueue<Any>(2)   // FraseLista | Throwable | FIN
        val sonadas = AtomicLong(0)
        val parar = AtomicBoolean(false)        // el parlante pide frenar la síntesis

        // ---------------- HILO PARLANTE: escribe, avisa frases, drena ----
        val parlante = Thread({
            var track: AudioTrack? = null
            var fallo: Throwable? = null
            var escritas = 0L
            try {
                val sr = tts.sampleRate()
                val minBuf = AudioTrack.getMinBufferSize(
                    sr, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT
                )
                track = AudioTrack.Builder()
                    .setAudioAttributes(
                        AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_MEDIA)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                            .build()
                    )
                    .setAudioFormat(
                        AudioFormat.Builder()
                            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                            .setSampleRate(sr)
                            .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                            .build()
                    )
                    .setBufferSizeInBytes(maxOf(minBuf * 2, sr))   // ~0.5 s de colchón
                    .setTransferMode(AudioTrack.MODE_STREAM)
                    .build()
                if (track.state != AudioTrack.STATE_INITIALIZED) {
                    throw IllegalStateException("AudioTrack no inicializó (estado ${track.state})")
                }
                trackActual = track
                var arrancado = false
                bucle@ while (true) {
                    when (val paquete = cola.take()) {
                        FIN -> break@bucle
                        is Throwable -> { fallo = paquete; break@bucle }
                        is FraseLista -> {
                            if (abortar) continue@bucle   // vaciar la cola sin sonar
                            if (!arrancado) {
                                arrancado = true
                                runCatching { alEmpezar() }
                                track.play()
                            }
                            val durMs = paquete.muestras.size * 1000L / sr
                            val retrasoMs = maxOf(
                                0L,
                                (escritas - track.playbackHeadPosition.toLong()) * 1000L / sr
                            )
                            runCatching { alFrase(paquete.texto, durMs, retrasoMs) }
                            val pcm = VozDanielaModelo.aPcm16(paquete.muestras)
                            var desde = 0
                            while (desde < pcm.size && !abortar) {
                                val n = minOf(4096, pcm.size - desde)
                                val r = track.write(pcm, desde, n, AudioTrack.WRITE_BLOCKING)
                                if (r < 0) {
                                    fallo = IllegalStateException("AudioTrack.write devolvió $r")
                                    break@bucle
                                }
                                desde += r
                                escritas += r
                                sonadas.addAndGet(r.toLong())
                            }
                        }
                    }
                }
                if (fallo == null && !abortar && sonadas.get() == 0L) {
                    fallo = IllegalStateException("el modelo no produjo audio (0 muestras)")
                }
                if (fallo == null && !abortar) {
                    // v1.31.4 — DRENAR antes de soltar: la síntesis termina
                    // ANTES que el parlante; sin esto se come el final.
                    val tope = VozDanielaModelo.topeDrenajeMs(sonadas.get(), sr)
                    val inicio = System.currentTimeMillis()
                    while (!abortar &&
                        track.playbackHeadPosition.toLong() < sonadas.get() &&
                        System.currentTimeMillis() - inicio < tope
                    ) {
                        Thread.sleep(40)
                    }
                    track.stop()
                    ultimoError = null
                }
            } catch (e: Throwable) {
                fallo = e
            } finally {
                fallo?.let {
                    Log.e(TAG, "fallo hablando", it)
                    ultimoError = it.message ?: it.javaClass.simpleName
                }
                parar.set(true)   // que la síntesis no siga trabajando en vano
                runCatching { track?.release() }
                trackActual = null
            }
        }, "voz-daniela-pb")

        // ---------------- HILO SINTETIZADOR: frase a frase --------------
        hilo.execute {
            parlante.start()
            try {
                for (f in frases) {
                    if (abortar || parar.get()) break
                    val audio = try {
                        tts.generate(f, 0, 1.0f)
                    } catch (e: Throwable) {
                        Log.e(TAG, "síntesis rota", e)
                        while (!parar.get() && !cola.offer(e, 250, TimeUnit.MILLISECONDS)) { /* reintenta */ }
                        break
                    }
                    if (audio.samples.isEmpty()) continue
                    val paquete = FraseLista(f, audio.samples)
                    while (!abortar && !parar.get() &&
                        !cola.offer(paquete, 250, TimeUnit.MILLISECONDS)
                    ) { /* el parlante va con retraso: esperar */ }
                }
            } finally {
                while (!cola.offer(FIN, 250, TimeUnit.MILLISECONDS) && parlante.isAlive) { /* reintenta */ }
                runCatching { parlante.join(60_000) }
                sintetizando.set(false)
                // ¿Sonó algo (o el usuario cortó a propósito)? Final normal.
                // ¿Nada de nada? alFallar: que el sistema hable YA.
                if (sonadas.get() > 0 || abortar) runCatching { alTerminar() }
                else runCatching { alFallar() }
            }
        }
    }

    /** Paquete de la tubería: una frase lista para sonar. */
    private class FraseLista(val texto: String, val muestras: FloatArray)

    /** Marca de fin de la tubería. */
    private val FIN = Any()

    /**
     * Carga el motor en segundo plano para que la PRIMERA frase no pague
     * el peaje del arranque (~1-2 s de cargar 110 MB). Llamar al abrir el
     * chat, al arrancar el servicio del Chibi y al terminar la instalación.
     */
    fun precalentar(context: Context) {
        if (motor != null || !disponible(context)) return
        val app = context.applicationContext
        hilo.execute { runCatching { cargarMotor(app) } }
    }

    /** Corta la frase en curso (cambio de pantalla, «cállate», etc.). */
    fun detener() {
        abortar = true
        cancelarPendiente = true   // v1.64.12: también a la frase encolada
        runCatching { trackActual?.pause(); trackActual?.flush() }
    }

    /** ¿Está hablando ahora mismo? */
    fun hablando(): Boolean = sintetizando.get()
}
