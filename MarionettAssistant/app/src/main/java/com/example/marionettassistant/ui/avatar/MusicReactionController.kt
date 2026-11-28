package com.example.marionettassistant.ui.avatar

import android.content.Context
import com.example.marionettassistant.domain.music.AnalisisDePulso
import com.example.marionettassistant.domain.music.MusicReactionPolicy
import com.example.marionettassistant.domain.music.NowPlaying
import com.example.marionettassistant.service.NowPlayingWatcher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

/**
 * Conecta lo que suena en el teléfono con el avatar.
 *
 * Reglas de producto:
 * - Solo actúa si la persona dio acceso a notificaciones **y** activó «bailar con la música».
 * - No guarda nada: la canción se usa en memoria y se descarta.
 * - Si el permiso se retira, el baile se detiene sin dejar el avatar a medio movimiento.
 */
class MusicReactionController(
    private val context: Context,
    private val scope: CoroutineScope,
    private val avatarController: AvatarController
) {

    data class MusicUiState(
        val permissionGranted: Boolean = false,
        val danceWithMusic: Boolean = true,
        val partyWithMusic: Boolean = false,
        val danceWithAnimations: Boolean = true,
        val nowPlaying: NowPlaying? = null,
        val dancing: Boolean = false,
        val bpm: Int = 0,
        val style: String = "",
        val party: Boolean = false,
        /** true si el baile lo hará un clip .vrma importado y no las fórmulas. */
        val usaAnimacion: Boolean = false,
        val bpmEsCalibrado: Boolean = false,
        /**
         * Ritmo que se le puede dar a un clip para estirarlo.
         *
         * Vale 0 mientras el ritmo no esté **medido**: sin medición, `bpm` sale de un
         * hash del título (ver `MusicReactionPolicy.bpmFor`) y no tiene relación con la
         * música. Sincronizar contra ese número aceleraba o frenaba el baile sin motivo;
         * con 0, el motor reproduce el clip a su velocidad natural (1,0×).
         */
        val bpmParaClip: Int = 0,
        /** Ritmo medido con el micrófono ahora mismo (M2). 0 si no hay pulso claro. */
        val bpmDetectado: Int = 0,
        val confianzaDetectada: Float = 0f,
        /** De dónde sale el ritmo que se está usando: manual, detectado, aprendido o ninguno. */
        val fuenteRitmo: String = FUENTE_NINGUNA,
        val detail: String = ""
    )

    private val preferences =
        context.getSharedPreferences(PREF_MUSIC, Context.MODE_PRIVATE)

    private val _state = MutableStateFlow(readState())
    val state: StateFlow<MusicUiState> = _state.asStateFlow()

    private var observing = false

    /** Cuántos bailes importados hay; lo mantiene la pantalla que gestiona la biblioteca. */
    private var bailesDisponibles = 0

    /**
     * Si un clip falla al reproducirse, se deja de intentar en esta sesión y se
     * vuelve al baile procedural. Mejor bailar con fórmulas que no bailar.
     */
    private var animacionesDescartadas = false

    /** Último pulso medido con el micrófono y a qué canción corresponde. */
    private var pulsoBpm = 0
    private var pulsoConfianza = 0f
    private var pulsoHuella: String? = null

    fun descartarAnimaciones() {
        if (animacionesDescartadas) return
        animacionesDescartadas = true
        aplicar(NowPlayingWatcher.nowPlaying.value)
    }

    fun reintentarAnimaciones() {
        animacionesDescartadas = false
        aplicar(NowPlayingWatcher.nowPlaying.value)
    }

    fun setAnimacionesDisponibles(cantidad: Int) {
        if (cantidad == bailesDisponibles) return
        bailesDisponibles = cantidad
        aplicar(NowPlayingWatcher.nowPlaying.value)
    }

    /** Empieza a observar. Es idempotente: llamarlo dos veces no duplica colecciones. */
    fun start() {
        if (observing) return
        observing = true
        scope.launch {
            NowPlayingWatcher.nowPlaying.collect { cancion ->
                aplicar(cancion)
            }
        }
        // Latido: mientras el avatar baila, se re-consultan las sesiones de
        // música cada 2,5 s DESDE la app, sin depender del servicio de
        // notificaciones. HyperOS y otros fabricantes matan ese servicio sin
        // avisar y su sondeo muere con él: la música paraba y el avatar seguía
        // bailando para siempre. `sincronizarSesiones` publica en el mismo
        // StateFlow, así que si algo cambió, el `collect` de arriba lo aplica;
        // si no cambió nada, el flujo lo descarta y no se repite trabajo.
        scope.launch {
            while (true) {
                kotlinx.coroutines.delay(LATIDO_MS)
                val estado = _state.value
                if (estado.dancing || estado.usaAnimacion || estado.party) {
                    NowPlayingWatcher.sincronizarSesiones(context)
                }
            }
        }
    }

    fun isPermissionGranted(): Boolean = NowPlayingWatcher.isPermissionGranted(context)

    fun setDanceWithMusic(enabled: Boolean) {
        preferences.edit().putBoolean(KEY_DANCE, enabled).apply()
        aplicar(NowPlayingWatcher.nowPlaying.value)
    }

    fun setPartyWithMusic(enabled: Boolean) {
        preferences.edit().putBoolean(KEY_PARTY, enabled).apply()
        aplicar(NowPlayingWatcher.nowPlaying.value)
    }

    fun setDanceWithAnimations(enabled: Boolean) {
        preferences.edit().putBoolean(KEY_ANIMATIONS, enabled).apply()
        aplicar(NowPlayingWatcher.nowPlaying.value)
    }

    fun usaAnimaciones(): Boolean = preferences.getBoolean(KEY_ANIMATIONS, true)

    /**
     * Guarda el ritmo que marcó la persona para la canción que suena ahora.
     * Se guarda por «título|artista», así vale también la próxima vez.
     */
    fun guardarRitmoManual(bpm: Int): Boolean {
        val cancion = NowPlayingWatcher.nowPlaying.value ?: return false
        val clave = MusicReactionPolicy.huellaTema(cancion.title, cancion.artist) ?: return false
        if (bpm !in MusicReactionPolicy.MIN_BPM..MusicReactionPolicy.MAX_BPM) return false
        preferences.edit().putInt("$PREFIJO_RITMO$clave", bpm).apply()
        aplicar(cancion)
        return true
    }

    /**
     * Recibe lo que acaba de medir el detector de pulso (M2).
     *
     * Un ritmo detectado **no** pisa al que marcó la persona con el dedo: si alguien
     * se tomó la molestia de marcar el compás, es porque el detector no acertaba.
     * Cuando la confianza es alta se guarda para esa canción, de modo que la próxima
     * vez el baile ya sale a tiempo sin volver a escuchar.
     */
    fun setPulsoDetectado(bpm: Int, confianza: Float) {
        // El rango válido es el del detector, no el del baile procedural: un 160 BPM
        // también es música, y para el clip lo único que importa es que sea medido.
        val limpio = if (bpm in AnalisisDePulso.BPM_MINIMO..AnalisisDePulso.BPM_MAXIMO) bpm else 0
        val conf = confianza.coerceIn(0f, 1f)
        if (limpio == pulsoBpm && kotlin.math.abs(conf - pulsoConfianza) < 0.02f) return
        pulsoBpm = limpio
        pulsoConfianza = conf
        val cancion = NowPlayingWatcher.nowPlaying.value
        pulsoHuella = MusicReactionPolicy.huellaTema(cancion?.title, cancion?.artist)
        if (limpio > 0 && conf >= AnalisisDePulso.CONFIANZA_ESTABLE && cancion != null) {
            guardarRitmoAprendido(cancion, limpio)
        }
        aplicar(cancion)
    }

    /** Se llama al parar el detector: deja de haber pulso medido. */
    fun olvidarPulso() {
        if (pulsoBpm == 0 && pulsoConfianza == 0f) return
        pulsoBpm = 0
        pulsoConfianza = 0f
        aplicar(NowPlayingWatcher.nowPlaying.value)
    }

    private fun guardarRitmoAprendido(cancion: NowPlaying, bpm: Int) {
        val clave = MusicReactionPolicy.huellaTema(cancion.title, cancion.artist) ?: return
        if (preferences.getInt("$PREFIJO_RITMO$clave", 0) > 0) return // manda el manual
        val anterior = preferences.getInt("$PREFIJO_RITMO_AUTO$clave", 0)
        if (anterior == bpm) return
        preferences.edit().putInt("$PREFIJO_RITMO_AUTO$clave", bpm).apply()
    }

    /** Ritmo aprendido en una sesión anterior (no manual). */
    private fun bpmAprendido(cancion: NowPlaying?): Int? {
        val clave = MusicReactionPolicy.huellaTema(cancion?.title, cancion?.artist) ?: return null
        val valor = preferences.getInt("$PREFIJO_RITMO_AUTO$clave", 0)
        return valor.takeIf { it > 0 }
    }

    private fun bpmCalibrado(cancion: NowPlaying?): Int? {
        val clave = MusicReactionPolicy.huellaTema(cancion?.title, cancion?.artist) ?: return null
        val valor = preferences.getInt("$PREFIJO_RITMO$clave", 0)
        return valor.takeIf { it > 0 }
    }

    /** Fuerza un baile manual aunque no haya música ni permiso. */
    fun bailarAhora(estilo: String = "groove", bpm: Int = 104) {
        avatarController.bailar(estilo, bpm)
        _state.value = _state.value.copy(
            dancing = true,
            detail = "Bailando ($estilo)"
        )
    }

    fun detener() {
        avatarController.detenerBaile()
        avatarController.detenerAnimacion()
        avatarController.modoFiesta(false)
        _state.value = _state.value.copy(dancing = false, usaAnimacion = false, detail = "Baile detenido")
    }

    private fun aplicar(cancion: NowPlaying?) {
        val permisos = isPermissionGranted()
        val bailar = preferences.getBoolean(KEY_DANCE, true)
        val fiesta = preferences.getBoolean(KEY_PARTY, false)

        val calibrado = bpmCalibrado(cancion)
        // Un pulso de otra canción no vale: si cambió el tema, se descarta.
        val huellaAhora = MusicReactionPolicy.huellaTema(cancion?.title, cancion?.artist)
        if (pulsoHuella != null && huellaAhora != null && pulsoHuella != huellaAhora) {
            pulsoBpm = 0
            pulsoConfianza = 0f
        }
        val detectadoAhora = pulsoBpm.takeIf {
            it > 0 && pulsoConfianza >= AnalisisDePulso.CONFIANZA_MINIMA
        }
        val aprendido = bpmAprendido(cancion)
        // Prioridad: lo que marcó la persona, lo que se está oyendo ahora, lo aprendido.
        val medido = calibrado ?: detectadoAhora ?: aprendido
        val fuente = when {
            calibrado != null -> FUENTE_MANUAL
            detectadoAhora != null -> FUENTE_DETECTADO
            aprendido != null -> FUENTE_APRENDIDO
            else -> FUENTE_NINGUNA
        }
        val decision = MusicReactionPolicy.decide(
            nowPlaying = cancion,
            permissionGranted = permisos,
            danceWithMusic = bailar,
            partyWithMusic = fiesta,
            manualDance = false,
            bpmOverride = medido
        )

        // Si va a bailar con un clip importado, la pantalla se encarga de
        // arrancarlo; aquí solo se avisa de la música y las luces.
        val conAnimacion = decision.dance && !animacionesDescartadas &&
            preferences.getBoolean(KEY_ANIMATIONS, true) && bailesDisponibles > 0

        avatarController.setMusicaSonando(decision.dance, decision.bpm)
        // El baile procedural se enciende SIEMPRE. Si después arranca un clip, el
        // motor lo deja de aplicar solo (`updateDance` sale cuando `vrma.activo`),
        // así que no compiten. Antes se apagaba cuando había clips: si el clip no
        // arrancaba por cualquier motivo, no quedaba ningún baile.
        avatarController.actualizarMusica(decision.dance, decision.bpm, decision.style)
        avatarController.modoFiesta(decision.party && decision.dance)

        _state.value = MusicUiState(
            permissionGranted = permisos,
            danceWithMusic = bailar,
            partyWithMusic = fiesta,
            danceWithAnimations = preferences.getBoolean(KEY_ANIMATIONS, true),
            nowPlaying = cancion,
            dancing = decision.dance,
            bpm = decision.bpm,
            style = decision.style,
            party = decision.party && decision.dance,
            usaAnimacion = conAnimacion,
            bpmEsCalibrado = calibrado != null,
            // Solo el ritmo medido sirve para estirar un clip; el del hash, no.
            // Se toma `medido`, no `decision.bpm`: `decide` acota el ritmo al rango del
            // baile procedural (72–148) y un 160 medido de verdad quedaba sustituido
            // por el del hash, que es justo lo que F0 prohíbe.
            bpmParaClip = medido?.coerceIn(60, 180) ?: 0,
            bpmDetectado = pulsoBpm,
            confianzaDetectada = pulsoConfianza,
            fuenteRitmo = fuente,
            detail = if (conAnimacion) "${decision.reason} · con animación" else decision.reason
        )
    }

    /** Relee permisos y preferencias; útil al volver de los ajustes del sistema. */
    fun refresh() {
        // Las sesiones se consultan aquí, no solo en el sondeo: así el baile
        // también se entera si el servicio de notificaciones está caído.
        NowPlayingWatcher.sincronizarSesiones(context)
        aplicar(NowPlayingWatcher.nowPlaying.value)
    }

    private fun readState(): MusicUiState = MusicUiState(
        permissionGranted = isPermissionGranted(),
        danceWithMusic = preferences.getBoolean(KEY_DANCE, true),
        partyWithMusic = preferences.getBoolean(KEY_PARTY, false),
        danceWithAnimations = preferences.getBoolean(KEY_ANIMATIONS, true),
        nowPlaying = NowPlayingWatcher.nowPlaying.value
    )

    companion object {
        /** Cada cuánto comprueba el latido si la música sigue sonando. */
        private const val LATIDO_MS = 2_500L

        /** El ritmo lo marcó la persona con el dedo. Manda sobre todo lo demás. */
        const val FUENTE_MANUAL = "manual"
        /** El ritmo se está midiendo ahora con el micrófono. */
        const val FUENTE_DETECTADO = "detectado"
        /** El ritmo se midió antes y quedó guardado para esta canción. */
        const val FUENTE_APRENDIDO = "aprendido"
        /** No hay ritmo medido: no se estira ningún clip (F0). */
        const val FUENTE_NINGUNA = "ninguno"

        private const val PREF_MUSIC = "MarionettMusica"
        private const val KEY_DANCE = "dance_with_music"
        private const val KEY_PARTY = "party_with_music"
        private const val KEY_ANIMATIONS = "dance_with_animations"
        private const val PREFIJO_RITMO = "bpm_"
        /** Ritmo aprendido solo, separado del que marcó la persona: así se puede
         *  volver a medir sin pisar lo que alguien se tomó la molestia de marcar. */
        private const val PREFIJO_RITMO_AUTO = "bpm_auto_"
    }
}
