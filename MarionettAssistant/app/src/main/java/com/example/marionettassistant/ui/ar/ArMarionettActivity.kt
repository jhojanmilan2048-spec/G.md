package com.example.marionettassistant.ui.ar

import android.animation.Animator
import android.animation.AnimatorListenerAdapter
import android.animation.ObjectAnimator
import android.animation.ValueAnimator
import android.app.ActivityManager
import android.content.Context
import android.graphics.Bitmap
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.PixelCopy
import android.view.animation.LinearInterpolator
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import com.example.marionettassistant.R
import com.example.marionettassistant.data.local.ImageAttachmentPlan
import com.example.marionettassistant.data.local.VisionPerceptorInstaller
import com.example.marionettassistant.data.local.VisionPerceptorRepository
import com.google.ar.core.Anchor
import com.google.ar.sceneform.AnchorNode
import com.google.ar.sceneform.Node
import com.google.ar.sceneform.math.Quaternion
import com.google.ar.sceneform.math.Vector3
import com.google.ar.sceneform.rendering.ModelRenderable
import com.google.ar.sceneform.ux.ArFragment
import com.google.ar.sceneform.ux.TransformableNode
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream

private const val TAG_AR = "ArMarionett"

/**
 * M32 — REALIDAD AUMENTADA (petición: «Función AR» con ARCore):
 *
 * - Planos reales del mundo: tocas un plano horizontal y colocas a
 *   Marionett (M38: EL VRM — copia posada `Marionett_ar.glb`, brazos
 *   a45°, con la tarjeta de nombre flotando sobre la cabeza; M37, la
 *   figurita de esferas, la rechazó el dueño: «es horrible»). El
 *   `.vrm` del cuarto NO se toca.
 *   Una sola Marionett a la vez (determinista: la nueva reemplaza a
 *   la anterior, nada de acumular anclas).
 * - «Describir lo que ves»: captura el fotograma AR (PixelCopy) y se
 *   lo pasa al MISMO perceptor FastVLM del chat (ImageAttachmentPlan +
 *   VisionPerceptorRepository) — su respuesta sale en la burbuja.
 *   Sin perceptor instalado o con poca RAM, lo dice honestamente.
 *
 * En equipos SIN ARCore, el ArFragment muestra el aviso del sistema:
 * la app no finge soporte que no tiene.
 */
class ArMarionettActivity : AppCompatActivity() {

    private lateinit var fragment: ArFragment
    private lateinit var burbuja: TextView
    private val alcance = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private val installer by lazy { VisionPerceptorInstaller(applicationContext) }
    // Null hasta que se usa: así onDestroy puede cerrarlo con ? sin
    // crearlo (el by lazy + isInitialized no compila: isInitialized
    // solo existe en lateinit).
    private var perceptor: VisionPerceptorRepository? = null
    private var colocado: AnchorNode? = null
    private var grupoChibi: Node? = null
    private var animChibi: ValueAnimator? = null
    private var animModelo: ObjectAnimator? = null
    private var toquesChibi = 0
    // Posición local de la figurita sobre el ancla (la escriben el
    // paseo, el bob y las reacciones — siempre los tres la respetan).
    private var posX = 0f
    private var posZ = 0f
    private var indiceRuta = 0
    private var modeloListo = false
    private var respaldoColocado = false
    private val reloj = Handler(Looper.getMainLooper())
    private var paseoPendiente: Runnable? = null
    private var timeoutModelo: Runnable? = null

    override fun onCreate(savedInstanceState: android.os.Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_ar)

        burbuja = findViewById(R.id.ar_burbuja)
        fragment = supportFragmentManager.findFragmentById(R.id.ar_fragment) as ArFragment

        // Toca un plano horizontal → su chibi3D ahí (reemplaza al anterior).
        fragment.setOnTapArPlaneListener { hitResult, plane, _ ->
            // Solo superficies horizontales hacia arriba (piso/mesa): la
            // normal del plano apunta a +Y. Se evita Plane.Type — sus
            // constantes cambiaron entre versiones de ARCore (su build
            // dio «Unresolved reference POSE_UPWARD_FACING_SURFACE»);
            // centerPose.getYAxis() es estable desde ARCore 1.0.
            if (plane.centerPose.getYAxis()[1] < 0.9f) {
                return@setOnTapArPlaneListener
            }
            colocarChibi(hitResult.createAnchor())
        }

        findViewById<TextView>(R.id.ar_describir).setOnClickListener {
            describirLoQueVeo()
        }
        findViewById<TextView>(R.id.ar_cerrar).setOnClickListener { finish() }
    }

    private fun colocarChibi(anchor: Anchor) {
        // Una sola Marionett: la anterior se suelta primero.
        colocado?.let { vieja ->
            vieja.anchor?.detach()
            vieja.setParent(null)
            colocado = null
        }
        animChibi?.cancel(); animChibi = null
        animModelo?.cancel(); animModelo = null
        paseoPendiente?.let { reloj.removeCallbacks(it) }; paseoPendiente = null
        timeoutModelo?.let { reloj.removeCallbacks(it) }; timeoutModelo = null
        grupoChibi = null
        toquesChibi = 0
        posX = 0f; posZ = 0f; indiceRuta = 0
        modeloListo = false; respaldoColocado = false
        val nodo = AnchorNode(anchor)
        val escena = fragment.arSceneView?.scene ?: run {
            anchor.detach()
            return
        }
        nodo.setParent(escena)
        colocado = nodo

        // Movible/escalable como siempre: ella (VRM posado) + etiqueta.
        val movible = TransformableNode(fragment.transformationSystem)
        movible.setParent(nodo)
        movible.select()
        val grupo = Node()
        grupo.setParent(movible)
        grupoChibi = grupo
        movible.setOnTapListener { _, _ -> reaccionarChibi() }

        // M39: diagnóstico honesto — si el modelo no llega en10 s,
        // se dice la causa real (Logcat) y se muestra la tarjeta:
        // jamás pantalla vacía sin explicación.
        val expirado = Runnable {
            if (!modeloListo && !respaldoColocado) {
                Log.e(TAG_AR, "ModelRenderable: tiempo agotado cargando Marionett_ar.glb")
                burbuja.text = getString(R.string.ar_bubble_modelo_fallo)
                colocarEtiquetaRespaldo(nodo, grupo)
            }
        }
        timeoutModelo = expirado
        reloj.postDelayed(expirado, 10_000L)

        // Ella: el VRM (copia posada con su clip idle fusionado) —
        // mismo mesh y texturas que en su cuarto; el .vrm no se toca.
        //
        // M40 (causa raíz de SU Logcat): en sceneform 1.24.0, sin
        // setIsFilamentGltf(true) el builder manda el .glb al cargador
        // SFB → «No RCB file at uri» y el modelo NUNCA aparece. Con el
        // flag va al cargador glTF (gltfio), igual que el sample
        // oficial del fork (ArFragment/MainFragment).
        ModelRenderable.builder()
            .setSource(this, Uri.parse("file:///android_asset/Marionett_ar.glb"))
            .setIsFilamentGltf(true)
            .build()
            .thenAccept { renderable ->
                // El future completa en hilo de fondo (ThreadPoolExecutor
                // en su log): todo lo de UI va al hilo principal.
                runOnUiThread {
                    timeoutModelo?.let { reloj.removeCallbacks(it) }; timeoutModelo = null
                    if (respaldoColocado) {
                        Log.e(TAG_AR, "ModelRenderable: el modelo llegó tarde (ya había respaldo)")
                        return@runOnUiThread
                    }
                    // M41 (su SIGABRT al colocar): asignar renderable
                    // CONSTRUYE el asset en ESTE hilo (createAsset +
                    // materiales + animator); si algo devuelve null el
                    // fork lanza IllegalStateException("Failed to load
                    // gltf") o NPE y la app moría sin más. Atrapado aquí:
                    // jamás se cierra — log + burbuja con el motivo real.
                    try {
                        modeloListo = true
                        val modelo = Node()
                        modelo.setParent(grupo)
                        modelo.setLocalScale(
                            Vector3(ChibiAr.ESCALA_AR, ChibiAr.ESCALA_AR, ChibiAr.ESCALA_AR)
                        )
                        modelo.renderable = renderable
                        // Respiración real: el clip idle DENTRO del GLB
                        // (AnimatableModel: duración del clip, en bucle).
                        val instancia = modelo.renderableInstance
                        if (instancia.hasAnimations()) {
                            // M43: el GLB ahora trae 277 clips (idle + 276
                            // retargeteados de Aiko); animate(true) = ofAllAnimations
                            // los apilaría TODOS. Idle por nombre, en bucle, con
                            // auto-cancel del fork para mantener UN solo animador.
                            animModelo = instancia.animate("anim_01_idle_breath").also {
                                it.repeatCount = ValueAnimator.INFINITE
                                it.start()
                            }
                        }
                        // El nombre de siempre, flotando sobre su cabeza.
                        com.google.ar.sceneform.rendering.ViewRenderable.builder()
                            .setView(this, R.layout.ar_tarjeta)
                            .build()
                            .thenAccept { etiquetaRenderable ->
                                runOnUiThread {
                                    etiquetaRenderable.isShadowReceiver = false
                                    val etiqueta = Node()
                                    etiqueta.setParent(grupo)
                                    etiqueta.setLocalPosition(
                                        Vector3(0f, ChibiAr.Y_ETIQUETA, 0f)
                                    )
                                    etiqueta.renderable = etiquetaRenderable
                                }
                            }
                            .exceptionally { null }
                        burbuja.text = getString(R.string.ar_bubble_chibi_colocado)
                        iniciarBob(grupo)
                        programarPaseo(grupo)
                    } catch (t: Throwable) {
                        val causa = t.cause ?: t
                        Log.e(TAG_AR, "ModelRenderable: fallo al materializar el modelo", causa)
                        modeloListo = false
                        respaldoColocado = true
                        burbuja.text =
                            getString(R.string.ar_bubble_modelo_fallo) + "\n" +
                            causa.javaClass.simpleName +
                            (causa.message?.let { ": $it" } ?: "")
                        try {
                            colocarEtiquetaRespaldo(nodo, grupo)
                        } catch (t2: Throwable) {
                            Log.e(TAG_AR, "Respaldo: no se pudo montar la tarjeta", t2)
                        }
                    }
                }
            }
            .exceptionally { error ->
                // El log vale desde cualquier hilo; lo de UI al principal
                // (ViewRenderable.build() exige hilo principal — su log).
                Log.e(TAG_AR, "ModelRenderable: no se pudo cargar Marionett_ar.glb", error)
                runOnUiThread {
                    timeoutModelo?.let { reloj.removeCallbacks(it) }; timeoutModelo = null
                    if (!respaldoColocado) {
                        burbuja.text = getString(R.string.ar_bubble_modelo_fallo)
                        respaldoColocado = true
                        colocarEtiquetaRespaldo(nodo, grupo)
                    }
                }
                null
            }
    }

    /**
     * Respaldo: si el modelo no carga, la tarjeta de siempre aparece
     * igual — algo se ve y la burbuja dice la causa real. Siempre en
     * hilo principal: ViewRenderable.build() lo exige (M40, su log).
     */
    private fun colocarEtiquetaRespaldo(nodo: AnchorNode, grupo: Node) {
        runOnUiThread {
            try {
                com.google.ar.sceneform.rendering.ViewRenderable.builder()
                    .setView(this, R.layout.ar_tarjeta)
                    .build()
                    .thenAccept { renderable ->
                        runOnUiThread {
                            try {
                                renderable.isShadowReceiver = false
                                val etiqueta = Node()
                                etiqueta.setParent(grupo)
                                etiqueta.setLocalPosition(Vector3(0f, ChibiAr.Y_ETIQUETA, 0f))
                                etiqueta.renderable = renderable
                            } catch (t: Throwable) {
                                Log.e(TAG_AR, "Respaldo: no se pudo montar la tarjeta", t)
                            }
                        }
                    }
                    .exceptionally { null }
            } catch (t: Throwable) {
                Log.e(TAG_AR, "Respaldo: ViewRenderable no pudo construirse", t)
            }
        }
    }

    /**
     * M39 — PASEO AUTÓNOMO: cada3 s da un paso al siguiente punto de
     * la ruta fija (sin azar), girando hacia donde va y con un salto
     * corto en cada paso (no hay clip de caminar: el salto es su
     * estilo shimeji, y los pies no se deslizan). UN solo animador
     * del grupo vivo: el paseo, el bob y las reacciones se relevan.
     */
    private fun programarPaseo(grupo: Node) {
        val siguiente = Runnable { caminarAlSiguiente(grupo) }
        paseoPendiente = siguiente
        reloj.postDelayed(siguiente, 3_000L)
    }

    private fun caminarAlSiguiente(grupo: Node) {
        if (!modeloListo || colocado == null) return
        val destino = ChibiAr.RUTA[indiceRuta % ChibiAr.RUTA.size]
        indiceRuta += 1
        val dx = destino[0] - posX
        val dz = destino[1] - posZ
        val dist = kotlin.math.sqrt(dx * dx + dz * dz)
        if (dist < 0.05f) {
            programarPaseo(grupo)
            return
        }
        val angulo = Math.toDegrees(kotlin.math.atan2(dx.toDouble(), dz.toDouble())).toFloat()
        val anterior = animChibi
        val cam = ValueAnimator.ofFloat(0f, 1f).apply {
            duration = ChibiAr.duracionPaseo(dist)
            interpolator = LinearInterpolator()
            addUpdateListener { a ->
                val f = a.animatedValue as Float
                posX = destino[0] - dx * (1f - f)
                posZ = destino[1] - dz * (1f - f)
                val salto = kotlin.math.sin(Math.PI * f).toFloat() * 0.05f
                grupo.setLocalPosition(Vector3(posX, salto, posZ))
                grupo.setLocalRotation(Quaternion.axisAngle(Vector3.up(), angulo))
            }
            addListener(object : AnimatorListenerAdapter() {
                override fun onAnimationEnd(a: Animator) {
                    if (animChibi === a) {
                        posX = destino[0]; posZ = destino[1]
                        grupo.setLocalPosition(Vector3(posX, 0f, posZ))
                        grupo.setLocalRotation(Quaternion.axisAngle(Vector3.up(), 0f))
                        iniciarBob(grupo)
                        programarPaseo(grupo)
                    }
                }
            })
        }
        animChibi = cam
        anterior?.cancel()
        cam.start()
    }

    /**
     * Respiración (el mismo balanceo del Shimeji): UN solo animador
     * por estado, cancelado antes de arrancar el siguiente — jamás
     * animadores huérfanos compitiendo por el mismo nodo.
     */
    private fun iniciarBob(grupo: Node) {
        val bob = ValueAnimator.ofFloat(0f, 1f).apply {
            duration = 1100
            repeatCount = ValueAnimator.INFINITE
            repeatMode = ValueAnimator.REVERSE
            addUpdateListener { a ->
                val f = a.animatedValue as Float
                grupo.setLocalPosition(Vector3(posX, (f - 0.5f) * 0.024f, posZ))
            }
        }
        animChibi = bob
        bob.start()
    }

    /** Tocada → reacción determinista (impar = salto, par = inclina). */
    private fun reaccionarChibi() {
        val grupo = grupoChibi ?: return
        toquesChibi += 1
        burbuja.text = ChibiAr.frasePara(toquesChibi)
        val anterior = animChibi
        val rebote = ChibiAr.reaccionPara(toquesChibi)
        val nuevo = ValueAnimator.ofFloat(0f, 1f).apply {
            duration = if (rebote == ChibiAr.Reaccion.SALTO) 620L else 720L
            interpolator = LinearInterpolator()
            addUpdateListener { a ->
                val f = a.animatedValue as Float
                if (rebote == ChibiAr.Reaccion.SALTO) {
                    val y = kotlin.math.sin(Math.PI * f).toFloat() * 0.10f
                    grupo.setLocalPosition(Vector3(posX, y, posZ))
                } else {
                    val g = (kotlin.math.sin(2.0 * Math.PI * f) * 10.0).toFloat()
                    grupo.setLocalRotation(Quaternion.axisAngle(Vector3.forward(), g))
                }
            }
            addListener(object : AnimatorListenerAdapter() {
                override fun onAnimationEnd(a: Animator) {
                    // Solo si NOSOTROS seguimos siendo el animador vivo:
                    // si un toque nuevo o el cierre nos reemplazó, callar.
                    if (animChibi === a) {
                        grupo.setLocalPosition(Vector3(posX, 0f, posZ))
                        grupo.setLocalRotation(Quaternion.axisAngle(Vector3.forward(), 0f))
                        iniciarBob(grupo)
                    }
                }
            })
        }
        animChibi = nuevo
        anterior?.cancel()
        nuevo.start()
    }

    /**
     * Captura el fotograma AR (PixelCopy de la ventana) y se lo pasa
     * al perceptor con el MISMO plan/prompt que el chat — la AR no
     * inventa otro camino de visión.
     */
    private fun describirLoQueVeo() {
        val ancho = fragment.arSceneView?.width ?: 0
        val alto = fragment.arSceneView?.height ?: 0
        if (ancho == 0 || alto == 0) return
        burbuja.text = getString(R.string.ar_bubble_describiendo)
        val bitmap = Bitmap.createBitmap(ancho, alto, Bitmap.Config.ARGB_8888)
        PixelCopy.request(window, bitmap, { resultado ->
            if (resultado != PixelCopy.SUCCESS) {
                bitmap.recycle()
                burbuja.text = getString(R.string.ar_bubble_fallo)
                return@request
            }
            val pequena = reducir(bitmap)
            val bytes = ByteArrayOutputStream().use { salida ->
                pequena.compress(Bitmap.CompressFormat.JPEG, 85, salida)
                salida.toByteArray()
            }
            pequena.recycle()
            describirConPerceptor(bytes)
        }, Handler(Looper.getMainLooper()))
    }

    private fun reducir(src: Bitmap): Bitmap {
        val max = 1280
        val escala = minOf(
            max.toFloat() / src.width, max.toFloat() / src.height, 1f
        )
        if (escala >= 1f) return src
        val w = (src.width * escala).toInt().coerceAtLeast(1)
        val h = (src.height * escala).toInt().coerceAtLeast(1)
        val out = Bitmap.createScaledBitmap(src, w, h, true)
        if (out != src) src.recycle()
        return out
    }

    private fun describirConPerceptor(bytes: ByteArray) {
        val info = ActivityManager.MemoryInfo()
        (getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager)
            .getMemoryInfo(info)
        val plan = ImageAttachmentPlan.decide(
            perceptorInstalled = installer.isInstalled(),
            availableRamMb = info.availMem / (1024 * 1024),
            lowMemory = info.lowMemory
        )
        if (!plan.usePerceptor) {
            burbuja.text = if (!installer.isInstalled()) {
                getString(R.string.ar_bubble_instalar)
            } else {
                getString(R.string.ar_bubble_fallo)
            }
            return
        }
        alcance.launch {
            val visor = perceptor ?: VisionPerceptorRepository(applicationContext, installer)
                .also { perceptor = it }
            val texto = withContext(Dispatchers.IO) {
                visor.describe(
                    imageBytes = bytes,
                    prompt = ImageAttachmentPlan.perceptorPrompt(null)
                )
            }
            burbuja.text = texto ?: getString(R.string.ar_bubble_fallo)
        }
    }

    override fun onDestroy() {
        alcance.cancel()
        animChibi?.cancel(); animChibi = null
        animModelo?.cancel(); animModelo = null
        paseoPendiente?.let { reloj.removeCallbacks(it) }; paseoPendiente = null
        timeoutModelo?.let { reloj.removeCallbacks(it) }; timeoutModelo = null
        colocado?.anchor?.detach()
        perceptor?.close()
        perceptor = null
        super.onDestroy()
    }
}
