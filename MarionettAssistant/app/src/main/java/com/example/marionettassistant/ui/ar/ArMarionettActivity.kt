package com.example.marionettassistant.ui.ar

import android.animation.Animator
import android.animation.AnimatorListenerAdapter
import android.animation.ValueAnimator
import android.app.ActivityManager
import android.content.Context
import android.graphics.Bitmap
import android.os.Handler
import android.os.Looper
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
import com.google.ar.sceneform.rendering.Color
import com.google.ar.sceneform.rendering.MaterialFactory
import com.google.ar.sceneform.rendering.ShapeFactory
import com.google.ar.sceneform.ux.ArFragment
import com.google.ar.sceneform.ux.TransformableNode
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.util.concurrent.CompletableFuture

/**
 * M32 — REALIDAD AUMENTADA (petición: «Función AR» con ARCore):
 *
 * - Planos reales del mundo: tocas un plano horizontal y colocas a
 *   Marionett como CHIBI3D (M37: modelo de esferas con volumen, paleta
 *   de tu arte — piel/pelo/vestido/ojos — con la tarjeta de nombre
 *   flotando sobre la cabeza). El Avatar VRM jamás entra a la AR.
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
    private var toquesChibi = 0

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
        animChibi?.cancel()
        animChibi = null
        grupoChibi = null
        toquesChibi = 0
        val nodo = AnchorNode(anchor)
        val escena = fragment.arSceneView?.scene ?: run {
            anchor.detach()
            return
        }
        nodo.setParent(escena)
        colocado = nodo

        // Movible/escalable como siempre, pero su contenido es el
        // modelo: el chibi3D de ChibiAr (nunca el VRM) + la etiqueta.
        val movible = TransformableNode(fragment.transformationSystem)
        movible.setParent(nodo)
        movible.select()
        val grupo = Node()
        grupo.setParent(movible)
        grupoChibi = grupo
        movible.setOnTapListener { _, _ -> reaccionarChibi() }

        // Materiales del arte (4 colores) y luego las esferas.
        val colores = intArrayOf(
            ChibiAr.COLOR_PIEL, ChibiAr.COLOR_PELO,
            ChibiAr.COLOR_VESTIDO, ChibiAr.COLOR_OJOS
        )
        val futuros = colores.map { c ->
            MaterialFactory.makeOpaqueWithColor(this, Color(c))
        }
        CompletableFuture.allOf(*futuros.toTypedArray())
            .thenAccept {
                val mats = futuros.map { f -> f.join() }
                ChibiAr.PARTES.forEach { parte ->
                    val idx = when (parte.colorArgb) {
                        ChibiAr.COLOR_PIEL -> 0
                        ChibiAr.COLOR_PELO -> 1
                        ChibiAr.COLOR_VESTIDO -> 2
                        else -> 3
                    }
                    val hijo = Node()
                    hijo.setParent(grupo)
                    hijo.renderable = ShapeFactory.makeSphere(
                        parte.radio,
                        Vector3(parte.x, parte.y, parte.z),
                        mats[idx]
                    )
                }
                // El nombre de siempre, ahora flotando sobre su cabeza.
                com.google.ar.sceneform.rendering.ViewRenderable.builder()
                    .setView(this, R.layout.ar_tarjeta)
                    .build()
                    .thenAccept { renderable ->
                        renderable.isShadowReceiver = false
                        val etiqueta = Node()
                        etiqueta.setParent(grupo)
                        etiqueta.setLocalPosition(
                            Vector3(0f, ChibiAr.Y_ETIQUETA, 0f)
                        )
                        etiqueta.renderable = renderable
                    }
                    .exceptionally { null }
                burbuja.text = getString(R.string.ar_bubble_chibi_colocado)
                iniciarBob(grupo)
            }
            .exceptionally {
                burbuja.text = getString(R.string.ar_bubble_fallo)
                nodo.anchor?.detach()
                null
            }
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
                grupo.setLocalPosition(Vector3(0f, (f - 0.5f) * 0.024f, 0f))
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
                    grupo.setLocalPosition(Vector3(0f, y, 0f))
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
                        grupo.setLocalPosition(Vector3(0f, 0f, 0f))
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
        animChibi?.cancel()
        animChibi = null
        colocado?.anchor?.detach()
        perceptor?.close()
        perceptor = null
        super.onDestroy()
    }
}
