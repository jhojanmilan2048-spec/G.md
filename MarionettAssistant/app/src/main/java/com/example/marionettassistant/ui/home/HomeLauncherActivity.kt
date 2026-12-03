package com.example.marionettassistant.ui.home

import android.app.ActivityManager
import android.app.BatteryManager
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.graphics.drawable.Drawable
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.text.Editable
import android.text.TextWatcher
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.lifecycle.lifecycleScope
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import com.example.marionettassistant.R
import com.example.marionettassistant.data.local.DiarioStore
import com.example.marionettassistant.data.local.PartidasStore
import com.example.marionettassistant.domain.juegos.BoostJuegos
import com.example.marionettassistant.domain.juegos.CatalogoJuegos
import com.example.marionettassistant.domain.juegos.DiarioPartidas
import com.example.marionettassistant.domain.music.NowPlaying
import com.example.marionettassistant.manos.ManosShizuku
import com.example.marionettassistant.service.NowPlayingWatcher
import com.example.marionettassistant.ui.avatar.AvatarView
import com.google.android.material.button.MaterialButton
import java.util.Calendar
import java.util.Locale
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

/**
 * HomeLauncherActivity.kt — M8.3 + M8.5
 * ────────────────────────────────────────
 * **El cuarto de Marionett como pantalla de inicio — con detalle.**
 *
 * M8.3: `CATEGORY_HOME` reversible («Salir del modo inicio») y su
 * [AvatarView] a pantalla completa con ciclo de vida propio.
 *
 * M8.5 — «el launcher era basura» → ahora es un launcher de verdad:
 *  - widget de reloj: hora grande + fecha larga en español;
 *  - píldoras de estado: **batería** (BatteryManager), **RAM libre**
 *    (reusa [BoostJuegos.formatoGb]) y **Shizuku** ([ManosShizuku]);
 *  - su frase por franja (determinista) y **su último pensamiento**
 *    ([DiarioStore]) — toca y abres el chat;
 *  - **«♪ suena ahora»** observando [NowPlayingWatcher] (toque → reproductor);
 *  - **resumen de partidas de la semana** ([PartidasStore] +
 *    [DiarioPartidas]) — toque → el panel;
 *  - chips de juegos, **dock de4** (Chat · Juegos · Música ·
 *    **Aplicaciones**) y **cajón con buscador** (todas las apps con
 *    lanzador, icono + filtro).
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

    private lateinit var pillBateria: TextView
    private lateinit var pillRam: TextView
    private lateinit var pillShizuku: TextView
    private lateinit var cardPensamiento: View
    private lateinit var pensamiento: TextView
    private lateinit var cardMusica: View
    private lateinit var musicaTexto: TextView
    private lateinit var partidas: TextView

    private lateinit var drawer: LinearLayout
    private lateinit var buscar: EditText
    private lateinit var listaApps: RecyclerView

    private val relojHandler = Handler(Looper.getMainLooper())
    private var avatarDestruido = false
    private var jobMusica: Job? = null
    private var callbacksAtras: OnBackPressedCallback? = null

    private lateinit var adaptadorApps: AdaptadorApps
    private var apps: List<AppCasa> = emptyList()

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
        pillBateria = findViewById(R.id.homePillBateria)
        pillRam = findViewById(R.id.homePillRam)
        pillShizuku = findViewById(R.id.homePillShizuku)
        cardPensamiento = findViewById(R.id.homeCardPensamiento)
        pensamiento = findViewById(R.id.homePensamiento)
        cardMusica = findViewById(R.id.homeCardMusica)
        musicaTexto = findViewById(R.id.homeMusicaTexto)
        partidas = findViewById(R.id.homePartidas)
        drawer = findViewById(R.id.homeDrawer)
        buscar = findViewById(R.id.homeBuscar)
        listaApps = findViewById(R.id.homeListaApps)

        findViewById<Button>(R.id.homeChat).setOnClickListener { abrirChat() }
        findViewById<Button>(R.id.homeJuegos).setOnClickListener { abrirPanel() }
        findViewById<Button>(R.id.homeMusica).setOnClickListener { abrirReproductor() }
        findViewById<MaterialButton>(R.id.homeApps).setOnClickListener { abrirDrawer() }
        findViewById<MaterialButton>(R.id.homeCerrar).setOnClickListener { cerrarDrawer() }
        botonInicio.setOnClickListener {
            // Selector del sistema: ahí se elige Marionett como inicio y
            // se puede cambiar después desde los ajustes del propio home.
            startActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME))
        }
        botonSalir.setOnClickListener {
            startActivity(Intent(Settings.ACTION_HOME_SETTINGS))
        }

        cardPensamiento.setOnClickListener { abrirChat() }
        cardMusica.setOnClickListener { abrirReproductor() }
        partidas.setOnClickListener { abrirPanel() }

        // Cajón: lista + filtro por texto.
        adaptadorApps = AdaptadorApps { paquete ->
            cerrarDrawer()
            CatalogoJuegos.lanzar(this, paquete)
        }
        listaApps.layoutManager = LinearLayoutManager(this)
        listaApps.adapter = adaptadorApps
        buscar.addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) = Unit
            override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) = Unit
            override fun afterTextChanged(s: Editable?) = filtrarApps(s?.toString() ?: "")
        })

        // Atrás cierra el cajón antes de salir.
        callbacksAtras = object : OnBackPressedCallback(false) {
            override fun handleOnBackPressed() = cerrarDrawer()
        }
        onBackPressedDispatcher.addCallback(this, callbacksAtras!!)

        pintarReloj()
        cargarFrase()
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
        pintarEstado()
        pintarPensamiento()
        pintarPartidas()
        cargarJuegosRapidos()
        observarMusica()
    }

    override fun onPause() {
        jobMusica?.cancel()
        jobMusica = null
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
        jobMusica?.cancel()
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

    // ─── Widget de reloj ──────────────────────────────────────────────

    private fun pintarReloj() {
        val cal = Calendar.getInstance()
        hora.text = String.format(
            Locale.US, "%02d:%02d",
            cal.get(Calendar.HOUR_OF_DAY), cal.get(Calendar.MINUTE)
        )
        val dias = arrayOf(
            "domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"
        )
        val meses = arrayOf(
            "enero", "febrero", "marzo", "abril", "mayo", "junio",
            "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"
        )
        fecha.text = buildString {
            append(dias[cal.get(Calendar.DAY_OF_WEEK) - 1]).append(' ')
            append(cal.get(Calendar.DAY_OF_MONTH)).append(" de ")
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

    // ─── M8.5: píldoras de estado (batería · RAM · Shizuku) ───────────

    private fun pintarEstado() {
        val bm = getSystemService(BatteryManager::class.java)
        val pct = bm?.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY) ?: -1
        if (pct in 0..100) {
            val cargando = bm?.getIntProperty(BatteryManager.BATTERY_PROPERTY_STATUS) ==
                BatteryManager.BATTERY_STATUS_CHARGING
            pillBateria.text = getString(
                if (cargando) R.string.home_bateria_carga else R.string.home_bateria, pct
            )
            pillBateria.visibility = View.VISIBLE
        } else {
            pillBateria.visibility = View.GONE
        }

        val am = getSystemService(ACTIVITY_SERVICE) as ActivityManager
        val memoria = ActivityManager.MemoryInfo().also { am.getMemoryInfo(it) }
        pillRam.text = getString(R.string.home_pill_ram, BoostJuegos.formatoGb(memoria.availMem))
        pillRam.visibility = View.VISIBLE

        pillShizuku.text = when (ManosShizuku.estado()) {
            ManosShizuku.Estado.LISTO -> getString(R.string.home_shizuku_ok)
            else -> getString(R.string.home_shizuku_no)
        }
    }

    // ─── M8.5: su último pensamiento (toque → chat) ───────────────────

    private fun pintarPensamiento() {
        val ultimo = DiarioStore.entradas(this, 1).lastOrNull()?.texto
        if (ultimo.isNullOrBlank()) {
            cardPensamiento.visibility = View.GONE
        } else {
            pensamiento.text = getString(R.string.home_pensamiento, ultimo.take(140))
            cardPensamiento.visibility = View.VISIBLE
        }
    }

    // ─── M8.5: partidas de la semana (toque → panel) ──────────────────

    private fun pintarPartidas() {
        val semana = DiarioPartidas.deLaSemana(
            PartidasStore.ultimas(this, 40),
            System.currentTimeMillis()
        )
        if (semana.isEmpty()) {
            partidas.visibility = View.GONE
        } else {
            partidas.text = getString(
                R.string.panel_diario_resumen, DiarioPartidas.resumen(semana)
            )
            partidas.visibility = View.VISIBLE
        }
    }

    // ─── M8.5: «♪ suena ahora» (observa NowPlayingWatcher) ────────────

    private fun observarMusica() {
        jobMusica?.cancel()
        jobMusica = lifecycleScope.launch {
            NowPlayingWatcher.nowPlaying.collect { np -> pintarMusica(np) }
        }
    }

    private fun pintarMusica(np: NowPlaying?) {
        if (np != null && np.isPlaying) {
            musicaTexto.text = getString(R.string.home_musica_ahora, np.describe())
            cardMusica.visibility = View.VISIBLE
        } else {
            cardMusica.visibility = View.GONE
        }
    }

    // ─── M8.5: cajón de aplicaciones con buscador ─────────────────────

    private fun abrirDrawer() {
        drawer.visibility = View.VISIBLE
        if (apps.isEmpty()) cargarApps()
        callbacksAtras?.isEnabled = true
    }

    private fun cerrarDrawer() {
        drawer.visibility = View.GONE
        if (buscar.text.isNotEmpty()) buscar.setText("")
        callbacksAtras?.isEnabled = false
    }

    private fun cargarApps() {
        val intencion = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        apps = packageManager.queryIntentActivities(intencion, 0)
            .mapNotNull { r ->
                val ai = r.activityInfo?.applicationInfo ?: return@mapNotNull null
                AppCasa(
                    r.loadLabel(packageManager).toString(),
                    ai.packageName,
                    r.loadIcon(packageManager)
                )
            }
            .distinctBy { it.paquete }
            .sortedBy { it.nombre.lowercase() }
        adaptadorApps.pintar(apps)
    }

    private fun filtrarApps(texto: String) {
        val q = texto.trim().lowercase()
        adaptadorApps.pintar(
            if (q.isEmpty()) apps
            else apps.filter { it.nombre.lowercase().contains(q) }
        )
    }

    // ─── Modo de inicio y accesos ─────────────────────────────────────

    private fun pintarModoInicio() {
        val resuelto = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
            .resolveActivity(packageManager)
        val soyInicio = resuelto?.packageName == packageName
        botonInicio.visibility = if (soyInicio) View.GONE else View.VISIBLE
        botonSalir.visibility = if (soyInicio) View.VISIBLE else View.GONE
    }

    private fun abrirChat() {
        startActivity(Intent(this, com.example.marionettassistant.ui.chat.ChatActivity::class.java))
    }

    private fun abrirPanel() {
        startActivity(Intent(this, com.example.marionettassistant.ui.juegos.PanelJuegosActivity::class.java))
    }

    private fun abrirReproductor() {
        startActivity(Intent(this, com.example.marionettassistant.ui.music.ReproductorActivity::class.java))
    }

    // ─── Juegos rápidos (los mismos del panel) ────────────────────────

    private fun cargarJuegosRapidos() {
        val juegos = CatalogoJuegos.desde(packageManager).take(6)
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
                setOnClickListener {
                    CatalogoJuegos.lanzar(this@HomeLauncherActivity, paquete)
                }
            }
            filaJuegos.addView(chip)
        }
    }

    private data class AppCasa(
        val nombre: String,
        val paquete: String,
        val icono: Drawable
    )

    private class AdaptadorApps(
        private val alTocar: (String) -> Unit
    ) : RecyclerView.Adapter<AdaptadorApps.Fila>() {

        private var items: List<AppCasa> = emptyList()

        fun pintar(nuevos: List<AppCasa>) {
            items = nuevos
            notifyDataSetChanged()
        }

        override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): Fila =
            Fila(
                android.view.LayoutInflater.from(parent.context)
                    .inflate(R.layout.item_app_casa, parent, false)
            )

        override fun getItemCount(): Int = items.size

        override fun onBindViewHolder(holder: Fila, position: Int) {
            val app = items[position]
            holder.icono.setImageDrawable(app.icono)
            holder.nombre.text = app.nombre
            holder.itemView.setOnClickListener { alTocar(app.paquete) }
        }

        class Fila(v: View) : RecyclerView.ViewHolder(v) {
            val icono: ImageView = v.findViewById(R.id.appIcono)
            val nombre: TextView = v.findViewById(R.id.appNombre)
        }
    }
}
