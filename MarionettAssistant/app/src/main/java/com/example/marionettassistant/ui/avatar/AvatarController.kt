package com.example.marionettassistant.ui.avatar

import android.util.Log
import com.example.marionettassistant.domain.model.Emotion

/**
 * AvatarController.kt
 * ─────────────────────────────────────────────────────────────────────────────
 * Controlador que conecta:
 *   - Emotion (dominio) → expresión del avatar (AvatarView)
 *   - TTS estado        → lip sync del avatar
 *
 * Es el puente entre ChatViewModel y AvatarView.
 * ChatActivity lo instancia y lo conecta a ambos.
 */
class AvatarController(
    private val avatarView: AvatarView
) {

    companion object {
        private const val TAG = "AvatarController"
    }

    /** El motor Three.js respondió. No implica que el VRM ya esté en escena. */
    private var motorListo = false

    /** El VRM está cargado y se le pueden mandar huesos. */
    private var avatarListo = false

    /** Clip pedido antes de que el avatar terminara de cargar; se reproduce al cargar. */
    private data class ClipPendiente(
        val archivo: String,
        val bucle: Boolean,
        val bpm: Int,
        val motivo: String
    )
    private var clipPendiente: ClipPendiente? = null

    /** Último valor pedido de reposos; se aplica cuando el avatar carga. */
    private var repososPedidos: Boolean? = null

    /** Ánimo (M3): lo último que pidió la pantalla, para reenviarlo al cargar. */
    private var animoPedido: Float = 0.5f
    private var animoActivo: Boolean = true
    private var emocionActual: Emotion = Emotion.NEUTRAL
    private var intensidadActual: Int = 50   // M21: intensidad0..95 de la emoción
    private var estaHablando = false
    private var estaEscuchando = false
    /** Última lista de clips conocida; se reenvía cuando el avatar termina de cargar. */
    private var animacionesDisponibles: List<Pair<String, String>> = emptyList()

    /** Avisos al exterior: cuándo falla un clip y dónde (paso a paso). */
    var onAnimacionError: ((mensaje: String, motivo: String) -> Unit)? = null
    var onDiagnostico: ((informe: String) -> Unit)? = null
    /** Medidas de los clips que pidió `medirClips` (F1). */
    var onClipsMedidos: ((json: String) -> Unit)? = null

    /** F4: la foto del avatar lista, como data URL PNG. */
    var onFotoLista: ((dataUrl: String) -> Unit)? = null
    var onAnimacionIniciada: ((info: String) -> Unit)? = null
    var onMisionCumplida: ((json: String) -> Unit)? = null
    var onHabilidadEvento: ((json: String) -> Unit)? = null
    var onEntrenamientoAutonomo: (() -> Unit)? = null
    var onObjetoTocado: ((json: String) -> Unit)? = null
    var onCuerpoEvento: ((json: String) -> Unit)? = null
    var onPensamiento: ((json: String) -> Unit)? = null   // M7.9
    var onDispositivos: ((json: String) -> Unit)? = null  // M18-bis: espejo de dispositivos
    // M19 — memoria viva: el panel de memoria (reenvío de AvatarView a la Activity).
    var onMemoriaPedir: (() -> Unit)? = null                    // pide el mapa
    var onMemoriaOperacion: ((json: String) -> Unit)? = null    // editar/borrar/fijar
    var onLeerDocumento: (() -> Unit)? = null                   // «lee un documento» (SAF)
    var onFileChooserPedir: (() -> Unit)? = null                // M28: picker de archivos

    /** Error del motor de dibujo (no de un clip): el avatar puede no verse. */
    var onErrorMotor: ((String) -> Unit)? = null

    init {
        configurarCallbacks()
    }

    // ─── Configuración ────────────────────────────────────────────────

    private fun configurarCallbacks() {
        avatarView.onEngineReady = {
            // Ojo: el motor responde ANTES de que el VRM cargue (17 MB).
            // Marcarlo como "avatar listo" aquí hacía que todo clip pedido en ese
            // intervalo se rechazara con "el avatar todavía no está listo".
            Log.d(TAG, "Motor listo (el avatar aún se está cargando)")
            motorListo = true
        }

        avatarView.onAvatarLoaded = {
            Log.d(TAG, "Avatar listo")
            avatarListo = true
            aplicarEstadoVisualActual()
            if (animacionesDisponibles.isNotEmpty()) {
                avatarView.sincronizarCatalogo(animacionesDisponibles)
            }
            repososPedidos?.let { avatarView.repososAutomaticos(it) }
            // M3: el ánimo también se reenvía al cargar; si no, el avatar arrancaría
            // neutro y el primer mensaje de la sesión se perdería.
            reenviarAnimo()
            // Lo que se pidió mientras el VRM cargaba no se pierde.
            clipPendiente?.let { pendiente ->
                clipPendiente = null
                Log.d(TAG, "Reproduciendo clip pendiente: ${pendiente.archivo}")
                avatarView.reproducirAnimacion(
                    pendiente.archivo, pendiente.bucle, pendiente.bpm, pendiente.motivo
                )
            }
        }

        avatarView.onLoadProgress = { progress ->
            Log.d(TAG, "Cargando avatar: $progress%")
        }

        avatarView.onAvatarError = { error ->
            Log.e(TAG, "Error en avatar: $error")
            onErrorMotor?.invoke(error)
        }

        avatarView.onAnimacionError = { crudo ->
            val motivo = try {
                org.json.JSONObject(crudo).optString("motivo", "manual")
            } catch (e: Exception) {
                "manual"
            }
            val mensaje = try {
                org.json.JSONObject(crudo).optString("mensaje", crudo)
            } catch (e: Exception) {
                crudo
            }
            Log.w(TAG, "Clip rechazado ($motivo): $mensaje")
            onAnimacionError?.invoke(mensaje, motivo)
        }

        avatarView.onClipsMedidos = { json ->
            onClipsMedidos?.invoke(json)
        }

        avatarView.onFotoLista = { dataUrl ->
            onFotoLista?.invoke(dataUrl)
        }

        avatarView.onDiagnosticoListo = { informe ->
            Log.i(TAG, "Diagnóstico de animaciones: $informe")
            onDiagnostico?.invoke(informe)
        }

        avatarView.onAnimacionIniciada = { info ->
            onAnimacionIniciada?.invoke(info)
        }

        avatarView.onMisionCumplida = { json ->
            onMisionCumplida?.invoke(json)
        }

        avatarView.onHabilidadEvento = { json ->
            onHabilidadEvento?.invoke(json)
        }

        avatarView.onEntrenamientoAutonomo = {
            onEntrenamientoAutonomo?.invoke()
        }

        avatarView.onObjetoTocado = { json ->
            onObjetoTocado?.invoke(json)
        }

        avatarView.onCuerpoEvento = { json ->
            onCuerpoEvento?.invoke(json)
        }

        avatarView.onPensamiento = { json ->
            onPensamiento?.invoke(json)
        }

        avatarView.onDispositivos = { json ->
            onDispositivos?.invoke(json)
        }

        // M19 — memoria viva: el panel de memoria pide/edita/borra/fija y abre SAF.
        avatarView.onMemoriaPedir = {
            onMemoriaPedir?.invoke()
        }

        avatarView.onMemoriaOperacion = { json ->
            onMemoriaOperacion?.invoke(json)
        }

        avatarView.onLeerDocumento = {
            onLeerDocumento?.invoke()
        }

        // M28 — escáner REAL: el panel pide, aquí corre el escáner y el
        // JSON de vuelta al HTML (avisarEscaneo).
        avatarView.onDispositivosEscanear = {
            com.example.marionettassistant.domain.dispositivos
                .DispositivosEscaneo.escanear(avatarView.context) { json ->
                    avatarView.avisarEscaneo(json)
                }
        }
        avatarView.onFileChooserPedir = { onFileChooserPedir?.invoke() }
    }

    // ─── API pública ──────────────────────────────────────────────────

    /**
     * Actualiza la expresión del avatar según Emotion del dominio.
     * Llamado desde ChatActivity cuando emocionActual cambia.
     */
    fun setEmotion(emotion: Emotion, intensidad: Int = 50) {
        emocionActual = emotion
        intensidadActual = intensidad
        if (!avatarListo) return
        val emotionName = emotion.name
        Log.d(TAG, "Emoción → $emotionName ($intensidad)")
        avatarView.setEmotion(emotionName, intensidad)
    }

    private fun aplicarEstadoVisualActual() {
        if (!avatarListo) return
        avatarView.setEmotion(emocionActual.name, intensidadActual)
        avatarView.setListening(estaEscuchando && !estaHablando)
        if (estaHablando) avatarView.startSpeaking() else avatarView.stopSpeaking()
    }

    // ─── Gesto, baile y fiesta ────────────────────────────────────────

    /** Reproduce un gesto suelto, útil para responder a una orden del chat. */
    fun gesto(nombre: String) {
        if (!avatarListo) return
        avatarView.playGesture(nombre)
    }

    /**
     * Empieza a bailar. El ritmo es una estimación (no se analiza el audio), así que
     * se usa para marcar el compás, no para sincronizar con precisión de milisegundos.
     */
    fun bailar(estilo: String = "groove", bpm: Int = 104) {
        if (!avatarListo) return
        avatarView.setMusicState(playing = true, bpm = bpm)
        avatarView.startDance(estilo, bpm)
    }

    fun detenerBaile() {
        if (!avatarListo) return
        avatarView.stopDance()
    }

    fun modoFiesta(encendido: Boolean) {
        if (!avatarListo) return
        avatarView.setPartyMode(encendido)
    }

    /** Refleja el estado real de la reproducción musical del teléfono. */
    /** Solo informa a las luces del ritmo; no arranca ni para el baile. */
    fun setMusicaSonando(sonando: Boolean, bpm: Int) {
        if (!avatarListo) return
        avatarView.setMusicState(sonando, bpm)
    }


    fun actualizarMusica(sonando: Boolean, bpm: Int, estilo: String) {
        if (!avatarListo) return
        avatarView.setMusicState(sonando, bpm)
        if (sonando) avatarView.startDance(estilo, bpm) else avatarView.stopDance()
    }

    /** Mantiene en el avatar el estado real del reconocimiento del micrófono. */
    fun setListening(listening: Boolean) {
        estaEscuchando = listening && !estaHablando
        if (!avatarListo) return
        avatarView.setListening(estaEscuchando)
    }

    /**
     * Inicia lip sync.
     * Llamado desde ChatActivity cuando TTS empieza a hablar.
     */
    fun onTtsStart() {
        estaHablando = true
        estaEscuchando = false
        if (!avatarListo) return
        Log.d(TAG, "Lip sync ON")
        avatarView.setListening(false)
        avatarView.startSpeaking()
    }

    /**
     * Detiene lip sync.
     * Llamado desde ChatActivity cuando TTS termina.
     */
    fun onTtsStop() {
        estaHablando = false
        if (!avatarListo) return
        Log.d(TAG, "Lip sync OFF")
        avatarView.stopSpeaking()
    }

    // ─── Animaciones .vrma importadas ────────────────────────────────

    /**
     * Reproduce un clip real (bucle por defecto).
     *
     * @param bpm ritmo de la canción. El motor ajusta la velocidad del clip para
     *   que su pulso propio caiga sobre ese ritmo.
     */
    fun animar(archivo: String, bucle: Boolean = true, bpm: Int = 0, motivo: String = "manual") {
        if (!motorListo) {
            Log.w(TAG, "Motor no disponible; clip descartado")
            return
        }
        if (!avatarListo) {
            // El VRM todavía está cargando: se guarda y se lanza en onAvatarLoaded.
            clipPendiente = ClipPendiente(archivo, bucle, bpm, motivo)
            Log.i(TAG, "Avatar cargando; clip en espera: $archivo")
            return
        }
        // No se apaga el baile procedural: el motor deja de aplicarlo mientras el
        // clip esté activo y lo retoma al terminar. Si el clip fallara, sigue bailando.
        avatarView.reproducirAnimacion(archivo, bucle, bpm, motivo)
    }

    /** Pide al motor el informe paso a paso de un clip. */
    fun diagnosticar(archivo: String) {
        if (!motorListo) {
            onDiagnostico?.invoke("{\"ok\":false,\"pasos\":[{\"paso\":\"motor\",\"ok\":false,\"detalle\":\"el motor todavía no responde\"}]}")
            return
        }
        if (!avatarListo) {
            onDiagnostico?.invoke("{\"ok\":false,\"pasos\":[{\"paso\":\"avatar\",\"ok\":false,\"detalle\":\"el VRM todavía se está cargando\"}]}")
            return
        }
        avatarView.diagnosticarAnimacion(archivo)
    }

    /** M1: su mundo (cuarto 3D). Fuera del mundo, el overlay de siempre. */
    fun mundo(encender: Boolean) {
        if (!avatarListo) return
        avatarView.setMundo(encender)
    }

    /** M2: gimnasio — empieza una misión medible (tipo + meta: reps o seg). */
    fun entrenar(tipo: String, meta: Int) {
        if (!avatarListo) return
        avatarView.entrenar(tipo, meta)
    }

    /** M2: para la misión; abortar no da XP. */
    fun entrenarParar() {
        if (!avatarListo) return
        avatarView.entrenarParar()
    }

    /** M4: HUD en el mundo. */
    fun hudMundo(texto: String, ok: Boolean) {
        if (!avatarListo) return
        avatarView.hudMundo(texto, ok)
    }

    fun hudMundoOcultar() {
        if (!avatarListo) return
        avatarView.hudMundoOcultar()
    }

    /** M4: validación de sintaxis en el motor. */
    fun validarSintaxis(js: String, onResultado: (Boolean, String) -> Unit) {
        if (!avatarListo) { onResultado(false, "avatar no listo"); return }
        avatarView.validarSintaxis(js, onResultado)
    }

    /** M4: ejecuta código de ella en la arena. */
    fun entrenarHabilidad(js: String) {
        if (!avatarListo) return
        avatarView.entrenarHabilidad(js)
    }

    fun entrenarHabilidadParar() {
        if (!avatarListo) return
        avatarView.entrenarHabilidadParar()
    }

    /** M5: su cuerpo — misión, nivel e interacción con el cuarto. */
    fun cuerpoMision(tipo: String, pasos: List<String>? = null) {
        if (!avatarListo) return
        avatarView.cuerpoMision(tipo, pasos)
    }

    fun cuerpoParar() {
        if (!avatarListo) return
        avatarView.cuerpoParar()
    }

    fun cuerpoNivel(nivel: Int, etapa: Int, etapaCorporal: Int) {
        if (!avatarListo) return
        avatarView.cuerpoNivel(nivel, etapa, etapaCorporal)
    }

    fun interactuar(objeto: String, accion: String) {
        if (!avatarListo) return
        avatarView.interactuar(objeto, accion)
    }

    fun interrumpirReposo() {
        if (!avatarListo) return
        avatarView.interrumpirReposo()
    }

    fun repososAutomaticos(activo: Boolean) {
        repososPedidos = activo
        if (!avatarListo) return
        avatarView.repososAutomaticos(activo)
    }

    // ─── M18-bis — voz → panel de dispositivos y compartir ─────────────────────────
    // Sin gate avatarListo: el documento puede estar listo antes que el VRM
    // (el guard de `if(window.__…)` en el HTML cubre el caso contrario).

    fun dispositivoComandar(id: String, accion: String, nivel: Int?) {
        avatarView.dispositivoComandar(id, accion, nivel)
    }

    fun compartirPorVoz(objeto: String) {
        avatarView.compartirPorVoz(objeto)
    }

    /** M19 — pinta el mapa de recuerdos en el panel de memoria (JSON → HTML). */
    fun pintarMemoria(json: String) {
        avatarView.pintarMemoria(json)
    }

    /** M24 — abre/cierra un panel del dock desde «Herramientas rápidas». */
    fun abrirPanelDock(panel: String) {
        avatarView.abrirPanelDock(panel)
    }

    /**
     * Cambia el ritmo del clip en curso (transición suave, sin reiniciar).
     * `0` devuelve el clip a su velocidad natural: es lo que se manda cuando el
     * ritmo de la canción no está medido y solo se conoce el del hash.
     */
    fun ajustarRitmo(bpm: Int) {
        if (!avatarListo || bpm < 0) return
        avatarView.ajustarRitmo(bpm)
    }

    /** Verdadero cuando el motor terminó de cargar y acepta órdenes. */
    fun estaListo(): Boolean = avatarListo

    /** F4: pide la foto del avatar; vuelve por `onFotoLista` del AvatarView. */
    fun tomarFoto() {
        if (!avatarListo) return
        avatarView.tomarFoto()
    }

    /** F5: reacción a un aviso del sistema (solo el tipo, nunca el texto). */
    fun reaccionarAviso(tipo: String) {
        if (!avatarListo) return
        avatarView.reaccionarAviso(tipo)
    }

    /** F9: ensayo de un clip, unos segundos y de vuelta a reposo. */
    fun ensayarClip(ruta: String, ms: Int = 3000) {
        if (!avatarListo) return
        avatarView.ensayarClip(ruta, ms)
    }

    /**
     * M6: visemas de la palabra en curso. No se guarda nada si el motor no está
     * listo: una palabra ya pronunciada no tiene sentido mandarla tarde.
     */
    fun hablarVisemas(visemasJson: String) {
        if (!avatarListo) return
        avatarView.hablarVisemas(visemasJson)
    }

    /**
     * Ánimo del avatar (M3). Se guarda aunque el motor no esté listo: al cargar el
     * avatar se reenvía, porque si no, el primer mensaje tras abrir la app se perdería.
     */
    fun animo(valor: Float, activo: Boolean) {
        animoPedido = valor.coerceIn(0f, 1f)
        animoActivo = activo
        if (!avatarListo) return
        avatarView.animo(animoPedido, animoActivo)
    }

    /** Lo que hay que mandar al motor en cuanto termine de cargar. */
    internal fun reenviarAnimo() {
        if (!avatarListo) return
        avatarView.animo(animoPedido, animoActivo)
    }

    /**
     * Baila una coreografía (M1): varias piezas encadenadas, sin volver a reposo
     * entre ellas. Es lo que permite usar los clips de menos de 1,5 s y los de
     * más de 35 s, que como baile suelto se descartaban.
     */
    fun bailarCoreografia(piezasJson: String, bpm: Int = 0, bucle: Boolean = true) {
        if (!avatarListo) return
        avatarView.bailarCoreografia(piezasJson, bpm, bucle)
    }

    /** Ejecuta una rutina (M4). `pasosJson` es la lista de pasos en JSON. */
    fun rutina(pasosJson: String) {
        if (!avatarListo) return
        avatarView.ejecutarRutina(pasosJson)
    }

    fun cancelarRutina() {
        if (!avatarListo) return
        avatarView.cancelarRutina()
    }

    /**
     * Corre el autodiagnóstico dentro del avatar (F7). Tarda unos segundos:
     * mueve emociones, gestos y la vista, y al final lo deja todo como estaba.
     */
    fun autodiagnostico(urlClip: String? = null) {
        if (!avatarListo) return
        avatarView.ejecutarAutodiagnostico(urlClip)
    }

    /** Mide los clips que aún no se conocen (F1). El resultado llega por `onClipsMedidos`. */
    fun medirClips(rutas: List<String>) {
        if (!avatarListo) return
        avatarView.medirClips(rutas)
    }

    fun detenerAnimacion() {
        if (!avatarListo) return
        avatarView.detenerAnimacion()
    }

    /** Debe llamarse cada vez que la lista de clips cambia. */
    fun sincronizarAnimaciones(clips: List<Pair<String, String>>) {
        animacionesDisponibles = clips
        if (!avatarListo) return // se reenviará en onAvatarLoaded
        avatarView.sincronizarCatalogo(clips)
    }
}