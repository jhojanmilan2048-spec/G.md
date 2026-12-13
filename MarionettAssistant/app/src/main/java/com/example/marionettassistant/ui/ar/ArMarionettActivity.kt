package com.example.marionettassistant.ui.ar

import android.app.ActivityManager
import android.content.Context
import android.graphics.Bitmap
import android.os.Handler
import android.os.Looper
import android.view.PixelCopy
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import com.example.marionettassistant.R
import com.example.marionettassistant.data.local.ImageAttachmentPlan
import com.example.marionettassistant.data.local.VisionPerceptorInstaller
import com.example.marionettassistant.data.local.VisionPerceptorRepository
import com.google.ar.core.Anchor
import com.google.ar.sceneform.AnchorNode
import com.google.ar.sceneform.ux.ArFragment
import com.google.ar.sceneform.ux.TransformableNode
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream

/**
 * M32 — REALIDAD AUMENTADA (petición: «Función AR» con ARCore):
 *
 * - Planos reales del mundo: tocas un plano horizontal y colocas la
 *   tarjeta de Marionett (chibi + nombre como ViewRenderable en3D).
 *   Una sola tarjeta a la vez (determinista: la nueva reemplaza a la
 *   anterior, nada de acumular anclas).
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
    private var tarjeta: AnchorNode? = null

    override fun onCreate(savedInstanceState: android.os.Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_ar)

        burbuja = findViewById(R.id.ar_burbuja)
        fragment = supportFragmentManager.findFragmentById(R.id.ar_fragment) as ArFragment

        // Toca un plano horizontal → su tarjeta ahí (reemplaza la anterior).
        fragment.setOnTapArPlaneListener { hitResult, plane, _ ->
            // Solo superficies horizontales hacia arriba (piso/mesa): la
            // normal del plano apunta a +Y. Se evita Plane.Type — sus
            // constantes cambiaron entre versiones de ARCore (su build
            // dio «Unresolved reference POSE_UPWARD_FACING_SURFACE»);
            // centerPose.getYAxis() es estable desde ARCore 1.0.
            if (plane.centerPose.getYAxis()[1] < 0.9f) {
                return@setOnTapArPlaneListener
            }
            colocarTarjeta(hitResult.createAnchor())
        }

        findViewById<TextView>(R.id.ar_describir).setOnClickListener {
            describirLoQueVeo()
        }
        findViewById<TextView>(R.id.ar_cerrar).setOnClickListener { finish() }
    }

    private fun colocarTarjeta(anchor: Anchor) {
        // Una sola tarjeta: la anterior se suelta primero.
        tarjeta?.let { vieja ->
            vieja.anchor?.detach()
            vieja.setParent(null)
            tarjeta = null
        }
        val nodo = AnchorNode(anchor)
        val escena = fragment.arSceneView?.scene ?: run {
            anchor.detach()
            return
        }
        nodo.setParent(escena)
        com.google.ar.sceneform.rendering.ViewRenderable.builder()
            .setView(this, R.layout.ar_tarjeta)
            .build()
            .thenAccept { renderable ->
                renderable.isShadowReceiver = false
                val hijo = TransformableNode(fragment.transformationSystem)
                hijo.renderable = renderable
                hijo.setParent(nodo)
                hijo.select()
                tarjeta = nodo
            }
            .exceptionally {
                burbuja.text = getString(R.string.ar_bubble_fallo)
                nodo.anchor?.detach()
                null
            }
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
        tarjeta?.anchor?.detach()
        perceptor?.close()
        perceptor = null
        super.onDestroy()
    }
}
