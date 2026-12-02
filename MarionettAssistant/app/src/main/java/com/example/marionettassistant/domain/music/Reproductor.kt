package com.example.marionettassistant.domain.music

import android.content.Context
import android.media.MediaPlayer
import android.os.Handler
import android.os.Looper
import android.util.Log
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlin.random.Random

/**
 * Reproductor.kt — M7.11
 * ──────────────────────
 * Reproductor **propio** de Marionett: reproducción local con
 * `MediaPlayer` de plataforma (cero dependencias nuevas; no se copia
 * código de terceros — Mochy-Music es GPL-3.0 — solo su idea de separar
 * biblioteca y motor).
 *
 * - Estado observable ([estado]) para que la UI se pinte sola.
 * - La activity se puede cerrar: el objeto vive en el proceso y la
 *   música sigue (patrón «reproductor» de verdad).
 * - Repetición: NO / TODO / UNA. Aleatorio sin historial (v1).
 * - Sin azar **en su lógica de decisión salvo el modo aleatorio**, que
 *   es exactamente lo que el usuario pide al pulsarlo.
 *
 * Límites v1 documentados: sin notificación de sistema (los controles
 * del panel de notificación llegan en un paso posterior con MediaSession
 * service); el pulso del avatar sigue reaccionando por micrófono.
 */
object Reproductor {

    private const val TAG = "Reproductor"

    enum class Repeticion { NO, TODO, UNA }

    data class Estado(
        val canciones: List<Cancion> = emptyList(),
        val indice: Int = -1,
        val reproduciendo: Boolean = false,
        val posicionMs: Long = 0,
        val duracionMs: Long = 0,
        val repeticion: Repeticion = Repeticion.NO,
        val aleatorio: Boolean = false
    ) {
        val actual: Cancion? get() = canciones.getOrNull(indice)
    }

    private val _estado = MutableStateFlow(Estado())
    val estado: StateFlow<Estado> = _estado.asStateFlow()

    private var player: MediaPlayer? = null
    private var reloj: Handler? = null
    private var fallosConsecutivos = 0

    private val tic = object : Runnable {
        override fun run() {
            val e = _estado.value
            val p = player
            if (p != null && e.reproduciendo) {
                try {
                    _estado.value = e.copy(posicionMs = p.currentPosition.coerceAtLeast(0).toLong())
                } catch (_: Throwable) {
                    // MediaPlayer en transición: se pinta en el siguiente tic
                }
            }
            if (_estado.value.reproduciendo) reloj?.postDelayed(this, 500)
        }
    }

    /** Carga la biblioteca sin sonar (para que el primer toque funcione). */
    fun cargarLista(lista: List<Cancion>) {
        val actual = _estado.value
        val indice = if (actual.indice in lista.indices) actual.indice else 0
        _estado.value = actual.copy(
            canciones = lista,
            indice = if (lista.isEmpty()) -1 else indice,
            posicionMs = 0,
            duracionMs = 0,
            reproduciendo = false
        )
    }

    /** Pone la lista entera y empieza por `inicio`. */
    fun reproducirLista(context: Context, lista: List<Cancion>, inicio: Int) {
        if (lista.isEmpty()) return
        val idx = inicio.coerceIn(0, lista.size - 1)
        _estado.value = _estado.value.copy(
            canciones = lista,
            indice = idx,
            posicionMs = 0,
            duracionMs = 0
        )
        cargarYStart(context.applicationContext)
    }

    /** Reproduce (o pausa) la canción actual. */
    fun toggle(context: Context) {
        val p = player
        if (p == null) {
            if (_estado.value.actual != null) cargarYStart(context.applicationContext)
            return
        }
        try {
            if (p.isPlaying) {
                p.pause()
                _estado.value = _estado.value.copy(
                    reproduciendo = false,
                    posicionMs = p.currentPosition.coerceAtLeast(0).toLong()
                )
            } else {
                p.start()
                _estado.value = _estado.value.copy(reproduciendo = true)
                asegurarReloj()
            }
        } catch (t: Throwable) {
            Log.e(TAG, "toggle falló", t)
        }
    }

    /** Siguiente canción; `automatico` = fin de la pista actual. */
    fun siguiente(context: Context, automatico: Boolean = false) {
        val e = _estado.value
        if (e.canciones.isEmpty()) return
        if (automatico && e.repeticion == Repeticion.UNA) {
            cargarYStart(context.applicationContext)   // repetir la misma
            return
        }
        val idx = elegir(e, adelante = true) ?: run { pararEnFin(e); return }
        _estado.value = e.copy(indice = idx, posicionMs = 0)
        cargarYStart(context.applicationContext)
    }

    /** Canción anterior. */
    fun anterior(context: Context) {
        val e = _estado.value
        if (e.canciones.isEmpty()) return
        val idx = elegir(e, adelante = false) ?: return
        _estado.value = e.copy(indice = idx, posicionMs = 0)
        cargarYStart(context.applicationContext)
    }

    /** Salto a `ms` (SeekBar). */
    fun irA(ms: Long) {
        val p = player ?: return
        try {
            p.seekTo(ms.toInt().coerceAtLeast(0))
            _estado.value = _estado.value.copy(posicionMs = ms.coerceAtLeast(0))
        } catch (_: Throwable) {
            // aún no preparado: el siguiente tic corrige
        }
    }

    /** Ciclo NO → TODO → UNA → NO. */
    fun ciclarRepeticion() {
        val siguiente = when (_estado.value.repeticion) {
            Repeticion.NO -> Repeticion.TODO
            Repeticion.TODO -> Repeticion.UNA
            Repeticion.UNA -> Repeticion.NO
        }
        _estado.value = _estado.value.copy(repeticion = siguiente)
    }

    fun alternarAleatorio() {
        _estado.value = _estado.value.copy(aleatorio = !_estado.value.aleatorio)
    }

    private fun elegir(e: Estado, adelante: Boolean): Int? {
        val n = e.canciones.size
        if (n <= 0) return null
        if (n == 1) return 0
        if (e.aleatorio) {
            // distinta de la actual, sin repetir hasta agotar (mínimo simple)
            var idx = Random.nextInt(n)
            var intentos = 0
            while (idx == e.indice && intentos < 8) {
                idx = Random.nextInt(n)
                intentos += 1
            }
            return idx
        }
        val idx = if (adelante) e.indice + 1 else e.indice - 1
        return when {
            idx in 0 until n -> idx
            idx >= n && e.repeticion == Repeticion.TODO -> 0
            idx < 0 && e.repeticion == Repeticion.TODO -> n - 1
            idx < 0 -> 0                     // al inicio: se reinicia la primera
            else -> null                     // fin sin repetición
        }
    }

    private fun pararEnFin(e: Estado) {
        _estado.value = e.copy(reproduciendo = false, posicionMs = e.duracionMs)
    }

    private fun cargarYStart(context: Context) {
        val cancion = _estado.value.actual ?: return
        val viejo = player
        player = null
        if (viejo != null) {
            try {
                viejo.reset()
                viejo.release()
            } catch (_: Throwable) {
            }
        }
        val p = MediaPlayer()
        player = p
        try {
            p.setDataSource(context, cancion.uri)
        } catch (t: Throwable) {
            Log.e(TAG, "no pude abrir «${cancion.titulo}»", t)
            _estado.value = _estado.value.copy(reproduciendo = false)
            return
        }
        p.setOnPreparedListener { mp ->
            if (player !== mp) return@setOnPreparedListener
            try {
                mp.start()
                fallosConsecutivos = 0
                _estado.value = _estado.value.copy(
                    reproduciendo = true,
                    duracionMs = mp.duration.coerceAtLeast(0).toLong(),
                    posicionMs = 0
                )
                asegurarReloj()
            } catch (t: Throwable) {
                Log.e(TAG, "no pude arrancar", t)
                _estado.value = _estado.value.copy(reproduciendo = false)
            }
        }
        p.setOnCompletionListener { mp ->
            if (player !== mp) return@setOnCompletionListener
            siguiente(context, automatico = true)
        }
        p.setOnErrorListener { mp, what, extra ->
            Log.e(TAG, "error de reproducción what=$what extra=$extra")
            if (player === mp) {
                fallosConsecutivos += 1
                // Si TODAS fallan, no dar vueltas para siempre: cortar.
                if (fallosConsecutivos >= _estado.value.canciones.size.coerceAtLeast(1)) {
                    fallosConsecutivos = 0
                    pararEnFin(_estado.value)
                } else {
                    // pista corrupta: saltar a la siguiente
                    val e = _estado.value
                    val idx = elegir(e, adelante = true)
                    if (idx != null) {
                        _estado.value = e.copy(indice = idx, posicionMs = 0)
                        cargarYStart(context.applicationContext)
                    } else {
                        pararEnFin(e)
                    }
                }
            }
            true
        }
        try {
            p.prepareAsync()
        } catch (t: Throwable) {
            Log.e(TAG, "prepareAsync falló", t)
            _estado.value = _estado.value.copy(reproduciendo = false)
        }
    }

    private fun asegurarReloj() {
        if (reloj == null) reloj = Handler(Looper.getMainLooper())
        reloj?.removeCallbacks(tic)
        reloj?.postDelayed(tic, 500)
    }
}
