package com.example.marionettassistant.ui.home

import android.content.Intent
import android.content.pm.ApplicationInfo
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import com.example.marionettassistant.R
import com.example.marionettassistant.ui.avatar.AvatarView
import com.google.android.material.button.MaterialButton
import java.util.Calendar
import java.util.Locale

/**
 * HomeLauncherActivity.kt — M8.3
 * ──────────────────────────────
 * **El cuarto de Marionett como pantalla de inicio.**
 *
 * Es un launcher de verdad (`CATEGORY_HOME`): al pulsar el botón de
 * inicio, el sistema pregunta y Marionett queda como casa — **sin
 * trampas**: el propio panel ofrece «Salir del modo inicio» (ajustes del
 * home) y «Hacer mi pantalla de inicio» (selector del sistema), así que
 * es un toggle reversible siempre.
 *
 * La pantalla es su [AvatarView] a pantalla completa (el mismo motor VRM
 * del chat, con su propio ciclo de vida: se destruye al irse para no
 * comerse la RAM y se reconstruye al volver). Encima, nada pesado:
 * hora/fecha, una frase suya por franja horaria (determinista, sin
 * azar), hasta 6 juegos rápidos y los accesos a Chat/Juegos/Música.
 */
class HomeLauncherActivity : AppCompatActivity() {

    private lateinit var contenedorAvatar: FrameLayout
    private lateinit var avatar: AvatarView
    private lateinit var hora: TextView
    private lateinit var fecha: TextView
    private lateinit var frase: TextView
    private lateinit var filaJuegos: LinearLayout
    private lateinit var botonInicio: Button
    private lateinit var botonSalir: Button

    private val relojHandler = Handler(Looper.getMainLooper())
    private var avatarDestruido = false

    private val ticReloj = object : Runnable {
        override fun run() {
            pintarReloj()
            relojHandler.postDelayed(this, 20_000L)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_home)

        contenedorAvatar = findViewById(R.id.homeAvatarContenedor)
        avatar = findViewById(R.id.homeAvatar)
        hora = findViewById(R.id.homeHora)
        fecha = findViewById(R.id.homeFecha)
        frase = findViewById(R.id.homeFrase)
        filaJuegos = findViewById(R.id.homeFilaJuegos)
        botonInicio = findViewById(R.id.homeHacerInicio)
        botonSalir = findViewById(R.id.homeSalirInicio)

        findViewById<Button>(R.id.homeChat).setOnClickListener {
            startActivity(Intent(this, com.example.marionettassistant.ui.chat.ChatActivity::class.java))
        }
        findViewById<Button>(R.id.homeJuegos).setOnClickListener {
            startActivity(Intent(this, com.example.marionettassistant.ui.juegos.PanelJuegosActivity::class.java))
        }
        findViewById<Button>(R.id.homeMusica).setOnClickListener {
            startActivity(Intent(this, com.example.marionettassistant.ui.music.ReproductorActivity::class.java))
        }
        botonInicio.setOnClickListener {
            // Selector del sistema: ahí se elige Marionett como inicio y
            // se puede cambiar después desde los ajustes del propio home.
            startActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME))
        }
        botonSalir.setOnClickListener {
            startActivity(Intent(Settings.ACTION_HOME_SETTINGS))
        }

        pintarReloj()
        cargarFrase()
        cargarJuegosRapidos()
    }

    override fun onStart() {
        super.onStart()
        if (avatarDestruido) recrearAvatar()
        relojHandler.postDelayed(ticReloj, 20_000L)
    }

    override fun onResume() {
        super.onResume()
        try {
            avatar.onResume()
        } catch (t: Throwable) {
            // WebView ya liberada: se reconstruye en el próximo onStart
        }
        pintarModoInicio()
        pintarReloj()
    }

    override fun onPause() {
        try {
            avatar.onPause()
        } catch (t: Throwable) {
        }
        super.onPause()
    }

    override fun onStop() {
        // Devolver la RAM al chat: el cuarto se reconstruye al volver.
        liberarAvatar()
        super.onStop()
    }

    override fun onDestroy() {
        relojHandler.removeCallbacks(ticReloj)
        super.onDestroy()
    }

    // ─── El cuarto con ciclo de vida propio ───────────────────────────

    private fun liberarAvatar() {
        if (avatarDestruido) return
        avatarDestruido = true
        try {
            (avatar.parent as? ViewGroup)?.removeView(avatar)
            avatar.destroy()
        } catch (t: Throwable) {
            // ya estaba liberada
        }
    }

    private fun recrearAvatar() {
        val nuevo = AvatarView(this)
        nuevo.isClickable = false
        nuevo.isFocusable = false
        nuevo.importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
        contenedorAvatar.addView(
            nuevo,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        )
        avatar = nuevo
        avatarDestruido = false
        try {
            nuevo.onResume()
        } catch (t: Throwable) {
        }
    }

    // ─── Lo de encima: hora, frase y modos ────────────────────────────

    private fun pintarReloj() {
        val cal = Calendar.getInstance()
        hora.text = String.format(
            Locale.US, "%02d:%02d",
            cal.get(Calendar.HOUR_OF_DAY), cal.get(Calendar.MINUTE)
        )
        val dias = arrayOf("dom", "lun", "mar", "mié", "jue", "vie", "sáb")
        val meses = arrayOf(
            "ene", "feb", "mar", "abr", "may", "jun",
            "jul", "ago", "sep", "oct", "nov", "dic"
        )
        fecha.text = buildString {
            append(dias[cal.get(Calendar.DAY_OF_WEEK) - 1]).append(' ')
            append(cal.get(Calendar.DAY_OF_MONTH)).append(' ')
            append(meses[cal.get(Calendar.MONTH)])
        }
    }

    /** Frase por franja horaria: misma hora, misma frase (sin azar). */
    private fun cargarFrase() {
        val h = Calendar.getInstance().get(Calendar.HOUR_OF_DAY)
        frase.text = when (h) {
            in 5..11 -> "Buenos días. La casa está despierta, como tú."
            in 12..17 -> "Buenas tardes. Si vas a jugar, yo ordeno el camino."
            in 18..22 -> "Buenas noches. Quédate; no hago ruido."
            else -> "Todavía despierta… pasa, la habitación es tuya."
        }
    }

    private fun pintarModoInicio() {
        val resuelto = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
            .resolveActivity(packageManager)
        val soyInicio = resuelto?.activityInfo?.packageName == packageName
        botonInicio.visibility = if (soyInicio) View.GONE else View.VISIBLE
        botonSalir.visibility = if (soyInicio) View.VISIBLE else View.GONE
    }

    // ─── Juegos rápidos (los mismos del panel) ────────────────────────

    private fun cargarJuegosRapidos() {
        val intencion = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val juegos = packageManager.queryIntentActivities(intencion, 0)
            .mapNotNull { r ->
                val ai = r.activityInfo?.applicationInfo ?: return@mapNotNull null
                if (ai.category != ApplicationInfo.CATEGORY_GAME) return@mapNotNull null
                r.loadLabel(packageManager).toString() to ai.packageName
            }
            .distinctBy { it.second }
            .sortedBy { it.first.lowercase() }
            .take(6)

        filaJuegos.removeAllViews()
        filaJuegos.visibility = if (juegos.isEmpty()) View.GONE else View.VISIBLE
        val d = resources.displayMetrics.density
        val alto = (38 * d).toInt()
        val margen = (7 * d).toInt()
        for ((nombre, paquete) in juegos) {
            val chip = MaterialButton(this).apply {
                text = nombre
                textSize = 12f
                isAllCaps = false
                setTextColor(ContextCompat.getColor(context, R.color.marionett_text))
                backgroundTintList = ContextCompat.getColorStateList(
                    context, R.color.marionett_surface_raised
                )
                layoutParams = LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, alto
                ).apply { marginEnd = margen }
                setOnClickListener { lanzarJuego(paquete) }
            }
            filaJuegos.addView(chip)
        }
    }

    private fun lanzarJuego(paquete: String) {
        val lanzador = packageManager.getLaunchIntentForPackage(paquete) ?: return
        lanzador.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        startActivity(lanzador)
    }
}
