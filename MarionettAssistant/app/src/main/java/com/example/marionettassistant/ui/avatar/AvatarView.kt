package com.example.marionettassistant.ui.avatar

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.pm.ActivityInfo
import android.net.Uri
import android.util.AttributeSet
import android.util.Log
import android.view.MotionEvent
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.ConsoleMessage
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewAssetLoader
import java.io.ByteArrayInputStream
import java.io.File
import org.json.JSONObject

/**
 * AvatarView.kt
 * ─────────────────────────────────────────────────────────────────────────────
 * WebView personalizado que renderiza el avatar VRM de Marionett
 * usando Three.js + @pixiv/three-vrm dentro de AvatarWebView.html
 *
 * Comunicación bidireccional:
 *   Kotlin → JS : evaluateJavascript con expresión validada y valor JSON
 *   JS → Kotlin : AndroidBridge.onAvatarLoaded()
 */
@SuppressLint("SetJavaScriptEnabled")
class AvatarView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null
) : WebView(context, attrs) {

    companion object {
        private const val TAG = "AvatarView"
        private const val ASSET_HOST = "appassets.androidplatform.net"
        private const val HTML_PATH =
            "https://appassets.androidplatform.net/assets/AvatarWebView.html"
        private val VALID_EMOTIONS = setOf(
            "NEUTRAL", "HAPPY", "TSUNDERE", "ANGRY", "EMBARRASSED",
            "WORRIED", "SARCASTIC", "IMPATIENT", "SURPRISED",
            "SHY", "CONFUSED", "THINKING", "SLEEPY", "EXCITED"
        )

        /** Gestos que el motor del avatar sabe reproducir. */
        val VALID_GESTURES = setOf(
            "saludar", "pensar", "avergonzar", "aburrirse", "dormir",
            "reir", "negar", "asentir", "encogerse", "estirar", "confundida"
        )

        /** Estilos de baile procedurales del motor. */
        val VALID_DANCES = setOf("groove", "rebote", "balanceo", "giro", "fiesta")
    }

    private val assetLoader by lazy {
        WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(context))
            // Las animaciones importadas viven en filesDir/anim y se sirven en
            // /anim/: mismo origen que la página, así `fetch` funciona sin CORS.
            .addPathHandler(
                "/anim/",
                WebViewAssetLoader.InternalStoragePathHandler(context, VrmaLibrary.carpeta(context))
            )
            .build()
    }

    @Volatile
    private var released = false

    // ─── Callbacks hacia AvatarController ────────────────────────────
    var onAvatarLoaded   : (() -> Unit)?       = null
    var onLoadProgress   : ((Int) -> Unit)?    = null
    var onAvatarError    : ((String) -> Unit)? = null
    var onEngineReady    : (() -> Unit)?       = null
    var onAnimacionIniciada: ((String) -> Unit)? = null
    var onMisionCumplida  : ((String) -> Unit)? = null
    var onHabilidadEvento  : ((String) -> Unit)? = null
    var onEntrenamientoAutonomo: (() -> Unit)? = null
    var onObjetoTocado: ((String) -> Unit)? = null
    var onCuerpoEvento: ((String) -> Unit)? = null
    var onPensamiento: ((String) -> Unit)? = null   // M7.9: conciencia
    var onMundoEstado: ((Boolean) -> Unit)? = null  // M44-r3: mundo abierto/cerrado
    var onDispositivos: ((String) -> Unit)? = null  // M18-bis: espejo del panel de dispositivos
    var onMemoriaPedir: (() -> Unit)? = null        // M19: el panel de memoria pide el mapa
    var onMemoriaOperacion: ((String) -> Unit)? = null // M19: editar/borrar/fijar
    var onLeerDocumento: (() -> Unit)? = null       // M19: «lee un documento» (SAF)
    var onAnimacionError   : ((String) -> Unit)? = null
    var onDiagnosticoListo : ((String) -> Unit)? = null
    var onClipsMedidos     : ((String) -> Unit)? = null
    /** F4: llega la foto del avatar como data URL PNG. */
    var onFotoLista        : ((String) -> Unit)? = null

    // ─── M45-r6 · Compartir archivos REAL (entrada/salida) ─────────────
    /** Un archivo compartido al panel llegó en base64: se guarda en disco. */
    var onCompartidoGuardar: ((nombre: String, tipo: String, base64: String) -> Unit)? = null
    /** El panel pide el catálogo REAL (persistente) de compartidos. */
    var onCompartidoListar: (() -> Unit)? = null
    /** Sacar un compartido por la hoja nativa (ACTION_SEND). */
    var onCompartidoCompartir: ((ruta: String) -> Unit)? = null
    /** Dárselo a Marionett AHORA (lector + pregunta + análisis). */
    var onCompartidoAbrir: ((ruta: String) -> Unit)? = null
    /** Salida de texto real (enlace/mensaje) por la hoja nativa. */
    var onCompartidoTexto: ((texto: String) -> Unit)? = null
    /** Captura de su mundo: PNG base64 → hoja nativa. */
    var onCompartidoCaptura: ((nombre: String, base64: String) -> Unit)? = null
    /** M45-r8: el panel pide la lista de apps instaladas para enviarlas. */
    var onAppsListar: (() -> Unit)? = null
    /** M45-r8: extraer el APK de una app y sacarlo por la hoja nativa. */
    var onAppCompartir: ((paquete: String) -> Unit)? = null

    // ─── M28 · paneles vivos + escáner + selector de archivos ────────
    /** true = hay un panel abierto: entonces SÍ toma los toques. */
    @Volatile var panelAbierto: Boolean = false
    /** M44-r3: en el mundo los toques son de la PÁGINA (joystick, cámara). */
    @Volatile var mundoPagina: Boolean = false

    /** La Activity debe lanzar el picker nativo (onShowFileChooser). */
    var onFileChooserPedir: (() -> Unit)? = null
    private var fileChooser: ValueCallback<Array<Uri>>? = null

    /** El panel de Dispositivos pide escanear la red. */
    var onDispositivosEscanear: (() -> Unit)? = null

    init {
        configurarWebView()
        cargarHTML()
    }

    // ─── Configuración ────────────────────────────────────────────────

    private fun configurarWebView() {
        settings.apply {
            javaScriptEnabled                = true
            domStorageEnabled                = true
            allowFileAccess                  = false
            allowContentAccess               = false
            mixedContentMode                 = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            cacheMode                        = WebSettings.LOAD_NO_CACHE
            mediaPlaybackRequiresUserGesture = false
        }

        setBackgroundColor(0x00000000)

        webChromeClient = object : WebChromeClient() {
            override fun onConsoleMessage(
                consoleMessage: ConsoleMessage
            ): Boolean {
                Log.d(TAG, "JS: ${consoleMessage.message()} " +
                        "[${consoleMessage.sourceId()}:" +
                        "${consoleMessage.lineNumber()}]")
                return true
            }

            // M28 — sin esto, «Elegir…» (input type=file) no hacía nada:
            // el WebView pide el picker a la Activity y ésta devuelve
            // los URIs por devolverFileChooser.
            override fun onShowFileChooser(
                view: WebView?,
                callback: ValueCallback<Array<Uri>>?,
                params: FileChooserParams?
            ): Boolean {
                fileChooser?.onReceiveValue(null)
                fileChooser = callback
                val pedido = onFileChooserPedir
                if (pedido == null || released) {
                    fileChooser = null
                    return false
                }
                pedido.invoke()
                return true
            }
        }

        webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView?,
                request: WebResourceRequest
            ): WebResourceResponse? {
                return if (esAssetConfiable(request.url)) {
                    assetLoader.shouldInterceptRequest(request.url)
                } else {
                    respuestaBloqueada()
                }
            }

            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest
            ): Boolean {
                // El puente JavaScript queda expuesto solo al documento local principal;
                // no permitimos navegación externa ni iframes.
                return !request.isForMainFrame || !esDocumentoPrincipalConfiable(request.url)
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                Log.d(TAG, "HTML cargado correctamente")
            }
        }

        addJavascriptInterface(AndroidBridge(), "AndroidBridge")
    }

    private fun esAssetConfiable(uri: Uri): Boolean =
        uri.scheme == "https" &&
                uri.host == ASSET_HOST &&
                (uri.path?.startsWith("/assets/") == true ||
                        uri.path?.startsWith("/anim/") == true)

    private fun esDocumentoPrincipalConfiable(uri: Uri): Boolean =
        uri.scheme == "https" &&
                uri.host == ASSET_HOST &&
                uri.path == "/assets/AvatarWebView.html"

    private fun respuestaBloqueada() = WebResourceResponse(
        "text/plain",
        "UTF-8",
        403,
        "Forbidden",
        emptyMap(),
        ByteArrayInputStream(ByteArray(0))
    )

    private fun cargarHTML() {
        loadUrl(HTML_PATH)
    }

    // ─── Control desde Kotlin ─────────────────────────────────────────

    /**
     * Cambia la expresión del avatar según Emotion
     */
    fun setEmotion(emotion: String, intensidad: Int = 50) {
        if (released) return
        if (emotion !in VALID_EMOTIONS) {
            Log.w(TAG, "Emoción rechazada: valor no permitido")
            return
        }
        val emotionJson = JSONObject.quote(emotion)
        val i = intensidad.coerceIn(0, 95)
        post {
            if (released) return@post
            evaluateJavascript(
                "if(window.setEmotion) window.setEmotion($emotionJson, $i)",
                null
            )
        }
    }

    fun startSpeaking() {
        if (released) return
        post {
            if (released) return@post
            evaluateJavascript(
                "if(window.setSpeaking) window.setSpeaking(true)",
                null
            )
        }
    }

    fun stopSpeaking() {
        if (released) return
        post {
            if (released) return@post
            evaluateJavascript(
                "if(window.setSpeaking) window.setSpeaking(false)",
                null
            )
        }
    }

    fun reactToTap(normalizedX: Float = 0.5f, normalizedY: Float = 0.5f) {
        if (!normalizedX.isFinite() || !normalizedY.isFinite()) return
        val x = normalizedX.coerceIn(0f, 1f)
        val y = normalizedY.coerceIn(0f, 1f)
        ejecutarComandoVisual("if(window.reactToTap) window.reactToTap($x, $y)")
    }

    fun updateInteractionFocus(normalizedX: Float, normalizedY: Float) {
        if (!normalizedX.isFinite() || !normalizedY.isFinite()) return
        val x = normalizedX.coerceIn(0f, 1f)
        val y = normalizedY.coerceIn(0f, 1f)
        ejecutarComandoVisual("if(window.setInteractionFocus) window.setInteractionFocus($x, $y)")
    }

    fun clearInteractionFocus() =
        ejecutarComandoVisual("if(window.clearInteractionFocus) window.clearInteractionFocus()")

    fun setListening(listening: Boolean) {
        ejecutarComandoVisual("if(window.setListening) window.setListening($listening)")
    }

    fun rotateBy(radians: Float) {
        if (!radians.isFinite()) return
        ejecutarComandoVisual("if(window.rotateAvatarBy) window.rotateAvatarBy($radians)")
    }

    fun zoomAvatarBy(scale: Float) {
        if (!scale.isFinite() || scale <= 0f) return
        ejecutarComandoVisual("if(window.zoomAvatarBy) window.zoomAvatarBy($scale)")
    }

    fun resetView() = ejecutarComandoVisual("if(window.resetAvatarView) window.resetAvatarView()")

    /** M7.3: arrastre vertical nativo → inclinación de la cámara del mundo. */
    fun inclinarCamara(deltaRad: Float) {
        if (!deltaRad.isFinite()) return
        ejecutarComandoVisual("if(window.inclinarCamara) window.inclinarCamara($deltaRad)")
    }

    /** M7.3: modo entrenamiento extremo (práctica ×3, dolor ×2). */
    fun modoExtremo(on: Boolean) =
        ejecutarComandoVisual("if(window.modoExtremo) window.modoExtremo($on)")

    /** M7.4: conmutador de 3 modos — normal | extremo | evolucion. */
    fun modoEntrenamiento(nombre: String) {
        val n = when (nombre) {
            "extremo", "evolucion" -> nombre
            else -> "normal"
        }
        ejecutarComandoVisual("if(window.modoEntrenamiento) window.modoEntrenamiento('$n')")
    }

    /** M7.4: lee el modo activo (0 normal · 1 extremo · 2 evolución). */
    fun leerModoEntrenamiento(callback: (Int) -> Unit) {
        evaluateJavascript(
            "(function(){try{var m=localStorage.getItem('mundoModo');" +
                "if(m==='evolucion')return '2';if(m==='extremo')return '1';" +
                "return localStorage.getItem('mundoExtremo')==='1'?'1':'0';" +
                "catch(e){return '0';}})()"
        ) { callback(it.trim('"').toIntOrNull() ?: 0) }
    }

    /** M1: entra o sale de su mundo (el cuarto 3D con día/noche y paseo). */
    fun setMundo(encender: Boolean) {
        // M44-r3: mientras el mundo está abierto, la página recibe los
        // toques (sin esto el joystick y la cámara1ª/3ª no respondían:
        // onTouchEvent devolvía false y el evento se descartaba).
        mundoPagina = encender
        ejecutarComandoVisual("if(window.setMundo) window.setMundo($encender)")
    }

    /** M2: empieza una misión medible en el gimnasio (tipo + meta: reps o seg). */
    fun entrenar(tipo: String, meta: Int) =
        ejecutarComandoVisual(
            "if(window.entrenar) window.entrenar(${JSONObject.quote(tipo)}, ${meta.coerceAtLeast(0)})"
        )

    /** M2: para la misión (abortar no da XP). */
    fun entrenarParar() =
        ejecutarComandoVisual("if(window.entrenarParar) window.entrenarParar()")

    /** M4: HUD en el mundo (drills, creaciones, autonomía). */
    fun hudMundo(texto: String, ok: Boolean) =
        ejecutarComandoVisual(
            "if(window.hudMundo) window.hudMundo(${JSONObject.quote(texto)}, ${if (ok) "true" else "false"})"
        )

    fun hudMundoOcultar() =
        ejecutarComandoVisual("if(window.hudMundoOcultar) window.hudMundoOcultar()")

    /** M4: valida la sintaxis de su código en el motor (sin ejecutarlo). */
    fun validarSintaxis(js: String, onResultado: (Boolean, String) -> Unit) {
        if (released) { onResultado(false, "vista liberada"); return }
        val payload = JSONObject.quote(js)
        post {
            if (released) { onResultado(false, "vista liberada"); return@post }
            evaluateJavascript(
                "(function(){try{new Function($payload);return 'ok';}" +
                    "catch(e){return 'ERR:' + String((e && e.message) || e);}})()",
                android.webkit.ValueCallback { r ->
                    val limpio = (r ?: "ERR:sin respuesta").trim('"')
                    if (limpio == "ok") onResultado(true, "")
                    else onResultado(false, limpio.removePrefix("ERR:"))
                }
            )
        }
    }

    /** M4: ejecuta su código en la arena (Worker sin red/bridge). */
    fun entrenarHabilidad(js: String) =
        ejecutarComandoVisual(
            "if(window.entrenarHabilidad) window.entrenarHabilidad(${JSONObject.quote(js)})"
        )

    fun entrenarHabilidadParar() =
        ejecutarComandoVisual("if(window.entrenarHabilidadParar) window.entrenarHabilidadParar()")

    /** M5: su cuerpo — misión (etapa), nivel real e interacción con el cuarto. */
    fun cuerpoMision(tipo: String, pasos: List<String>? = null) {
        val arr = if (pasos == null) "null" else org.json.JSONArray(pasos).toString()
        ejecutarComandoVisual(
            "if(window.cuerpoMision) window.cuerpoMision(${JSONObject.quote(tipo)}, $arr)"
        )
    }

    fun cuerpoParar() =
        ejecutarComandoVisual("if(window.cuerpoParar) window.cuerpoParar()")

    fun cuerpoNivel(nivel: Int, etapa: Int, etapaCorporal: Int) =
        ejecutarComandoVisual(
            "if(window.cuerpoNivel) window.cuerpoNivel($nivel, $etapa, $etapaCorporal)"
        )

    fun interactuar(objeto: String, accion: String) =
        ejecutarComandoVisual(
            "if(window.interactuar) window.interactuar(" +
                "${JSONObject.quote(objeto)}, ${JSONObject.quote(accion)})"
        )

    /** Reproduce un gesto concreto (saludar, pensar, avergonzarse…). */
    fun playGesture(gesture: String) {
        if (gesture !in VALID_GESTURES) {
            Log.w(TAG, "Gesto rechazado: valor no permitido")
            return
        }
        ejecutarComandoVisual(
            "if(window.playGesture) window.playGesture(${JSONObject.quote(gesture)})"
        )
    }

    /** Empieza un baile procedural; el ritmo es estimado, no detectado del audio. */
    fun startDance(style: String, bpm: Int) {
        val elegido = if (style in VALID_DANCES) style else "groove"
        val ritmo = bpm.coerceIn(60, 180)
        ejecutarComandoVisual(
            "if(window.setDance) window.setDance(${JSONObject.quote(elegido)}, $ritmo)"
        )
    }

    fun stopDance() = ejecutarComandoVisual("if(window.stopDance) window.stopDance()")

    /** Luces y partículas sincronizadas con el baile. */
    fun setPartyMode(enabled: Boolean) =
        ejecutarComandoVisual("if(window.setPartyMode) window.setPartyMode($enabled)")

    /** Informa al motor si hay música: sin música, el baile automático se detiene. */
    fun setMusicState(playing: Boolean, bpm: Int) =
        ejecutarComandoVisual(
            "if(window.setMusicState) window.setMusicState($playing, ${bpm.coerceIn(60, 180)})"
        )

    private fun ejecutarComandoVisual(script: String) {
        if (released) return
        post {
            if (released) return@post
            evaluateJavascript(script, null)
        }
    }

    /**
     * M28 — el avatar es una capa visual: sin panel, los toques
     * atraviesan (comportamiento de siempre). Con un panel ABIERTO,
     * los toques son del WebView — si no, los botones de
     * Compartir/Dispositivos/Memoria no respondían («bugueados»).
     */
    @SuppressLint("ClickableViewAccessibility")
    override fun onTouchEvent(event: MotionEvent): Boolean =
        if (panelAbierto || mundoPagina) super.onTouchEvent(event) else false

    // ─── JavascriptInterface (JS → Kotlin) ────────────────────────────

    @Suppress("unused") // Invocado desde el documento local mediante @JavascriptInterface.
    // ─── Animaciones .vrma ───────────────────────────────────────────

    /**
     * Reproduce un clip. `ruta` viene de `VrmaLibrary.Clip.ruta`:
     * `anim/archivo.vrma` (importado) o `assets/anim/archivo.vrma` (incluido).
     */
    fun reproducirAnimacion(
        ruta: String,
        bucle: Boolean = true,
        bpm: Int = 0,
        motivo: String = "manual"
    ) {
        if (released) return
        val limpio = ruta.replace("..", "").trimStart('/')
        val permitida = limpio.startsWith("anim/") || limpio.startsWith("assets/anim/")
        if (!permitida || !limpio.endsWith(".vrma", ignoreCase = true)) {
            Log.w(TAG, "Ruta de animación rechazada")
            return
        }
        val url = "https://$ASSET_HOST/$limpio"
        val nombreJson = JSONObject.quote(File(limpio).nameWithoutExtension.replace('-', ' '))
        post {
            if (released) return@post
            evaluateJavascript(
                "if(window.playVrma) window.playVrma(${JSONObject.quote(url)}, $nombreJson, $bucle, $bpm, ${JSONObject.quote(motivo)})",
                null
            )
        }
    }

    /** Ajusta el ritmo del clip en curso sin reiniciarlo. */
    fun ajustarRitmo(bpm: Int) {
        // 0 es válido: significa «no estirar el clip» (vuelve a 1,0×).
        if (released || bpm < 0) return
        post { if (!released) evaluateJavascript("if(window.setTempoObjetivo) window.setTempoObjetivo($bpm)", null) }
    }

    /** F4: pide la foto; el resultado vuelve por `onFotoLista` (el puente). */
    fun tomarFoto() {
        if (released) return
        post { if (!released) evaluateJavascript("if(window.tomarFoto) window.tomarFoto()", null) }
    }

    /** M18-bis — voz → panel de dispositivos (G15): comando de dispositivo, fuego y olvido. */
    fun dispositivoComandar(id: String, accion: String, nivel: Int?) = ejecutarComandoVisual(
        "if(window.__dispComandar) window.__dispComandar(" +
            "${JSONObject.quote(id)}, ${JSONObject.quote(accion)}, ${nivel ?: "null"})"
    )

    /** M18-bis — voz → compartir (G14): objeto = planos|captura|archivos|mensaje. */
    fun compartirPorVoz(objeto: String) = ejecutarComandoVisual(
        "if(window.__compartirPorVoz) window.__compartirPorVoz(${JSONObject.quote(objeto)})"
    )

    /** M28 — el escáner terminó: la lista viaja al panel en JSON. */
    fun avisarEscaneo(json: String) = ejecutarComandoVisual(
        "if(window.__dispEscaneo) window.__dispEscaneo(${JSONObject.quote(json)})"
    )

    /** M45-r6 — el catálogo REAL de compartidos viaja al panel en JSON. */
    fun publicarCompartidos(json: String) = ejecutarComandoVisual(
        "if(window.__compartidosPintar) window.__compartidosPintar(${JSONObject.quote(json)})"
    )

    /** M45-r6 — estado del panel Compartir (guardado / descartado / error). */
    fun compartidosPintarEstado(texto: String) = ejecutarComandoVisual(
        "if(window.__compartidosEstado) window.__compartidosEstado(${JSONObject.quote(texto)})"
    )

    /** M45-r8 — la lista de apps instaladas viaja al panel en JSON. */
    fun publicarApps(json: String) = ejecutarComandoVisual(
        "if(window.__appsPintar) window.__appsPintar(${JSONObject.quote(json)})"
    )

    /**
     * M28 — la Activity devuelve los URIs del picker nativo al WebView
     * (onShowFileChooser): el input type=file recibe sus archivos y el
     * flujo de Compartir sigue normal.
     */
    fun devolverFileChooser(uris: List<Uri>) {
        val cb = fileChooser ?: return
        fileChooser = null
        cb.onReceiveValue(if (uris.isEmpty()) null else uris.toTypedArray())
    }

    /** M24 — los3 paneles del dock (oculto, bajo la cabecera) viven ahora
     *  en «Herramientas rápidas»; la Activity llega al HTML por aquí. */
    fun abrirPanelDock(panel: String) {
        if (panel !in setOf("compartir", "dispositivos", "memoria")) return
        ejecutarComandoVisual(
            "if(window.__m18AbrirPanel) window.__m18AbrirPanel(${JSONObject.quote(panel)})"
        )
    }

    /** F5: una reacción pequeña a un aviso del sistema. Solo viaja el tipo. */
    fun reaccionarAviso(tipo: String) {
        if (released) return
        val literal = org.json.JSONObject.quote(tipo)
        post {
            if (!released) {
                evaluateJavascript("if(window.reaccionarAviso) window.reaccionarAviso($literal)", null)
            }
        }
    }

    /** F9: ensayo de un clip — unos segundos y de vuelta a reposo. */
    fun ensayarClip(ruta: String, ms: Int) {
        if (released) return
        val literal = org.json.JSONObject.quote(ruta)
        val msSeguro = ms.coerceIn(1000, 10000)
        post {
            if (!released) {
                evaluateJavascript("if(window.ensayarClip) window.ensayarClip($literal, $msSeguro)", null)
            }
        }
    }

    /**
     * M6: la palabra que el TTS pronuncia ahora, convertida en visemas (JSON).
     * Llega una vez por palabra; mandarla por `post` mantiene el orden con el resto.
     */
    fun hablarVisemas(visemasJson: String) {
        if (released || visemasJson.isEmpty()) return
        val literal = org.json.JSONObject.quote(visemasJson)
        post {
            if (!released) {
                evaluateJavascript("if(window.hablarVisemas) window.hablarVisemas($literal)", null)
            }
        }
    }

    /**
     * Fija el ánimo del avatar (M3): un valor de 0 a 1 que tiñe emoción, reposo y
     * cada cuánto hace algo por su cuenta. `activo = false` lo apaga del todo.
     */
    fun animo(valor: Float, activo: Boolean) {
        if (released) return
        val v = valor.coerceIn(0f, 1f)
        post {
            if (!released) {
                evaluateJavascript("if(window.setAnimo) window.setAnimo($v, $activo)", null)
            }
        }
    }

    /** Baila una coreografía (M1): piezas encadenadas sin volver a reposo. */
    fun bailarCoreografia(piezasJson: String, bpm: Int, bucle: Boolean) {
        if (released) return
        val literal = org.json.JSONObject.quote(piezasJson)
        val bpmSeguro = if (bpm > 0) bpm else 0
        post {
            if (!released) {
                evaluateJavascript(
                    "if(window.bailarCoreografia) window.bailarCoreografia($literal, $bpmSeguro, $bucle)",
                    null
                )
            }
        }
    }

    /** Ejecuta una rutina (M4): una lista de pasos que el motor encadena solo. */
    fun ejecutarRutina(pasosJson: String) {
        if (released) return
        val literal = org.json.JSONObject.quote(pasosJson)
        post {
            if (!released) {
                evaluateJavascript(
                    "if(window.ejecutarRutina) window.ejecutarRutina($literal)",
                    null
                )
            }
        }
    }

    /** Corta la rutina en curso, si la hay. */
    fun cancelarRutina() {
        if (released) return
        post { if (!released) evaluateJavascript("if(window.cancelarRutina) window.cancelarRutina()", null) }
    }

    /**
     * Lanza el autodiagnóstico dentro de la propia página (F7). El informe llega
     * por `onDiagnosticoListo`, el mismo camino que ya usa el diagnóstico de un
     * clip concreto.
     */
    fun ejecutarAutodiagnostico(urlClip: String?) {
        if (released) return
        val arg = if (urlClip == null) "null" else org.json.JSONObject.quote(urlClip)
        post {
            if (!released) {
                evaluateJavascript(
                    "if(window.ejecutarDiagnostico) window.ejecutarDiagnostico($arg)",
                    null
                )
            }
        }
    }

    /**
     * Pide al motor que mida una lista de clips sin ponerlos (F1). El resultado
     * llega por `onClipsMedidos`.
     */
    fun medirClips(rutas: List<String>) {
        if (released || rutas.isEmpty()) return
        val json = org.json.JSONArray(rutas).toString()
        val jsonLiteral = org.json.JSONObject.quote(json)
        post {
            if (!released) {
                evaluateJavascript(
                    "if(window.medirClips) window.medirClips($jsonLiteral)",
                    null
                )
            }
        }
    }

    /** Corta un reposo espontáneo si la persona empieza a escribir o a hablar. */
    fun interrumpirReposo() {
        if (released) return
        post { if (!released) evaluateJavascript("if(window.interrumpirReposo) window.interrumpirReposo()", null) }
    }

    fun repososAutomaticos(activo: Boolean) {
        if (released) return
        post { if (!released) evaluateJavascript("if(window.setRepososAutomaticos) window.setRepososAutomaticos($activo)", null) }
    }

    /** Recorre todo el camino de un clip y devuelve el informe al callback. */
    fun diagnosticarAnimacion(ruta: String) {
        if (released) return
        val limpio = ruta.replace("..", "").trimStart('/')
        val permitida = limpio.startsWith("anim/") || limpio.startsWith("assets/anim/")
        if (!permitida || !limpio.endsWith(".vrma", ignoreCase = true)) {
            onDiagnosticoListo?.invoke("{\"ok\":false,\"pasos\":[{\"paso\":\"ruta\",\"ok\":false,\"detalle\":\"ruta rechazada\"}]}")
            return
        }
        post {
            if (released) return@post
            evaluateJavascript(
                "if(window.diagnosticarVrma) window.diagnosticarVrma(${JSONObject.quote("https://$ASSET_HOST/$limpio")})",
                null
            )
        }
    }

    fun detenerAnimacion() {
        if (released) return
        post { if (!released) evaluateJavascript("if(window.stopVrma) window.stopVrma()", null) }
    }

    /** Manda al motor la lista de clips con su categoría para que la recuerde. */
    fun sincronizarCatalogo(clips: List<Pair<String, String>>) {
        if (released) return
        val json = clips.joinToString(prefix = "[", postfix = "]") { (ruta, categoria) ->
            "{\"ruta\":${JSONObject.quote(ruta)},\"categoria\":${JSONObject.quote(categoria)}}"
        }
        post {
            if (released) return@post
            evaluateJavascript("if(window.setCatalogoAnimaciones) window.setCatalogoAnimaciones(${JSONObject.quote(json)})", null)
        }
    }

    /** M19: pinta el mapa mental en el panel de memoria (JSON de HechosStore). */
    fun pintarMemoria(json: String) {
        post {
            if (released) return@post
            evaluateJavascript(
                "if(window.MemoriaVivaPintar) window.MemoriaVivaPintar(${JSONObject.quote(json)})",
                null
            )
        }
    }

    inner class AndroidBridge {
        /**
         * M44: el mundo del jugador se abre SIEMPRE en horizontal y se
         * devuelve a vertical al salir. La orientación la manda la Activity
         * (dueña de `requestedOrientation`); el WebView solo lo pide.
         * `modo`: "horizontal" | cualquier otra cosa = vertical.
         */
        @JavascriptInterface
        fun setOrientacion(modo: String) {
            val act = context as? Activity ?: return
            Log.i(TAG, "setOrientacion: $modo")
            post {
                act.requestedOrientation = if (modo == "horizontal") {
                    ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                } else {
                    ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT
                }
            }
        }

        /**
         * M44-r3: la página avisa si el mundo está abierto para que la
         * Activity aparte el chrome del chat (chips, hint, mensajes): esas
         * vistas nativas se pintan ENCIMA del WebView.
         */
        @JavascriptInterface
        fun onMundoEstado(estado: String) {
            val encender = estado == "on"
            Log.i(TAG, "onMundoEstado: $estado")
            post { onMundoEstado?.invoke(encender) }
        }

        @JavascriptInterface
        fun onVrmaStarted(info: String) {
            Log.i(TAG, "Clip iniciado: $info")
            post { onAnimacionIniciada?.invoke(info) }
        }

        @JavascriptInterface
        fun onClipsMedidos(json: String) {
            if (released) return
            post { if (!released) onClipsMedidos?.invoke(json) }
        }

        @JavascriptInterface
        fun onDiagnostico(info: String) {
            // Llega de `window.diagnosticarVrma` mediante un segundo paso:
            // el WebView no devuelve promesas a Kotlin, así que se publica aquí.
            post { onDiagnosticoListo?.invoke(info) }
        }

        @JavascriptInterface
        fun onFoto(dataUrl: String) {
            if (released) return
            post { if (!released) onFotoLista?.invoke(dataUrl) }
        }

        @JavascriptInterface
        fun onVrmaError(mensaje: String) {
            Log.w(TAG, "Clip rechazado: $mensaje")
            post { onAnimacionError?.invoke(mensaje) }
        }

        @JavascriptInterface
        fun onMisionCumplida(json: String) {
            // M2: la única puerta de XP del universo (misión COMPLETADA).
            if (released) return
            post { if (!released) onMisionCumplida?.invoke(json) }
        }

        @JavascriptInterface
        fun onHabilidadEvento(json: String) {
            // M4: progreso/resultado de su código en la arena.
            if (released) return
            post { if (!released) onHabilidadEvento?.invoke(json) }
        }

        @JavascriptInterface
        fun solicitarEntrenamientoAutonomo() {
            // M4/autonomía: está libre en su mundo y quiere entrenar sola.
            if (released) return
            post { if (!released) onEntrenamientoAutonomo?.invoke() }
        }

        @JavascriptInterface
        fun onObjetoTocado(json: String) {
            // M5: tocó/uso un objeto de SU cuarto (reacción real, con propósito).
            if (released) return
            post { if (!released) onObjetoTocado?.invoke(json) }
        }

        @JavascriptInterface
        fun onCuerpoEvento(json: String) {
            // M6: dolor, caída o fallo de alcance — hechos reales de su cuerpo.
            if (released) return
            post { if (!released) onCuerpoEvento?.invoke(json) }
        }

        @JavascriptInterface
        fun onPensamiento(json: String) {
            // M7.9: conciencia — ella inicia conversación sola.
            if (released) return
            post { if (!released) onPensamiento?.invoke(json) }
        }

        @JavascriptInterface
        fun onDispositivos(json: String) {
            // M18-bis: el panel de dispositivos empuja su estado para que la voz lea en frío.
            if (released) return
            post { if (!released) onDispositivos?.invoke(json) }
        }

        @JavascriptInterface
        fun memoriaPedir() {
            // M19: el panel de memoria se abrió — pide el mapa mental al Kotlin.
            if (released) return
            post { if (!released) onMemoriaPedir?.invoke() }
        }

        @JavascriptInterface
        fun memoriaOperacion(json: String) {
            // M19: corregir/borrar/fijar un recuerdo desde el panel de memoria.
            if (released) return
            post { if (!released) onMemoriaOperacion?.invoke(json) }
        }

        // ── M45-r6 · Compartir archivos REAL ──────────────────────────────

        @JavascriptInterface
        fun compartidoGuardar(nombre: String, tipo: String, base64: String) {
            // La página manda el archivo en base64: el Kotlin lo escribe en
            // files/compartidos y devuelve el catálogo real por el puente.
            if (released) return
            post { if (!released) onCompartidoGuardar?.invoke(nombre, tipo, base64) }
        }

        @JavascriptInterface
        fun compartidoListar() {
            // El catálogo que sobrevive a recargar la página (disco, no JS).
            if (released) return
            post { if (!released) onCompartidoListar?.invoke() }
        }

        @JavascriptInterface
        fun compartidoCompartir(ruta: String) {
            // Sacar el archivo por la hoja nativa (FileProvider + ACTION_SEND).
            if (released) return
            post { if (!released) onCompartidoCompartir?.invoke(ruta) }
        }

        @JavascriptInterface
        fun compartidoAbrir(ruta: String) {
            // Dárselo a Marionett AHORA: lector + pregunta + análisis real.
            if (released) return
            post { if (!released) onCompartidoAbrir?.invoke(ruta) }
        }

        @JavascriptInterface
        fun compartirTextoDesdeHtml(texto: String) {
            // «Enlace de la casa» / «Su mensaje»: hoja nativa de texto.
            if (released) return
            post { if (!released) onCompartidoTexto?.invoke(texto) }
        }

        @JavascriptInterface
        fun compartirCaptura(nombre: String, base64: String) {
            // Captura de su mundo: PNG en base64 → hoja nativa.
            if (released) return
            post { if (!released) onCompartidoCaptura?.invoke(nombre, base64) }
        }

        @JavascriptInterface
        fun appsListar() {
            // M45-r8: enviar APLICACIONES — pedir la lista de instaladas.
            if (released) return
            post { if (!released) onAppsListar?.invoke() }
        }

        @JavascriptInterface
        fun appCompartir(paquete: String) {
            // M45-r8: extraer el APK y sacarlo por la hoja nativa.
            if (released) return
            post { if (!released) onAppCompartir?.invoke(paquete) }
        }

        @JavascriptInterface
        fun leerDocumento() {
            // M19: «lee un documento» — SAF en la Activity, todo local.
            if (released) return
            post { if (!released) onLeerDocumento?.invoke() }
        }

        /** M28 — el HTML avisa si hay panel abierto (para los toques). */
        @JavascriptInterface
        fun panelEstado(abierto: Boolean) {
            panelAbierto = abierto
        }

        /** M28 — el panel de Dispositivos pide el escaneo de la red. */
        @JavascriptInterface
        fun dispositivosEscanear() {
            if (released) return
            post { if (!released) onDispositivosEscanear?.invoke() }
        }

        @JavascriptInterface
        fun onEngineReady() {
            if (released) return
            Log.d(TAG, "Motor Three.js listo")
            post { if (!released) onEngineReady?.invoke() }
        }

        @JavascriptInterface
        fun onAvatarLoaded() {
            if (released) return
            Log.d(TAG, "Avatar VRM cargado")
            post { if (!released) onAvatarLoaded?.invoke() }
        }

        @JavascriptInterface
        fun onLoadProgress(progress: Int) {
            if (released) return
            Log.d(TAG, "Carga VRM: $progress%")
            post { if (!released) onLoadProgress?.invoke(progress) }
        }

        @JavascriptInterface
        fun onAvatarError(error: String) {
            if (released) return
            Log.e(TAG, "Error VRM: $error")
            post { if (!released) onAvatarError?.invoke(error) }
        }
    }

    // ─── Lifecycle ────────────────────────────────────────────────────

    /** Destruye el WebView solo cuando la Activity termina, no en un detach temporal. */
    fun release() {
        if (released) return
        released = true
        stopLoading()
        removeJavascriptInterface("AndroidBridge")
        onAvatarLoaded = null
        onLoadProgress = null
        onAvatarError = null
        onEngineReady = null
        onMisionCumplida = null
        onHabilidadEvento = null
        onEntrenamientoAutonomo = null
        onObjetoTocado = null
        onCuerpoEvento = null
        onPensamiento = null
        (parent as? ViewGroup)?.removeView(this)
        destroy()
    }

}
