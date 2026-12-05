package com.example.marionettassistant.ui.home

import android.app.ActivityManager
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Color
import android.content.res.ColorStateList
import android.graphics.drawable.Drawable
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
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
import com.example.marionettassistant.data.local.CuerpoStore
import com.example.marionettassistant.data.local.DiarioStore
import com.example.marionettassistant.data.local.EntrenadorStore
import com.example.marionettassistant.data.local.MemoriaAfectiva
import com.example.marionettassistant.data.local.PartidasStore
import com.example.marionettassistant.domain.afecto.Animo
import com.example.marionettassistant.domain.cuerpo.Cuerpo
import com.example.marionettassistant.domain.juegos.BoostJuegos
import com.example.marionettassistant.domain.juegos.CatalogoJuegos
import com.example.marionettassistant.domain.juegos.DiarioPartidas
import com.example.marionettassistant.domain.music.NowPlaying
import com.example.marionettassistant.manos.ManosShizuku
import com.example.marionettassistant.service.NowPlayingWatcher
import com.example.marionettassistant.ui.avatar.AvatarView
import com.google.android.material.button.MaterialButton
import java.text.Normalizer
import java.util.Calendar
import java.util.Locale
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

/**
 * HomeLauncherActivity.kt — M8.3 + M8.5 + M8.6
 * ──────────────────────────────────────────────────
 * **El cuarto de Marionett como pantalla de inicio — MUCHO detalle.**
 *
 * M8.3: `CATEGORY_HOME` reversible y su [AvatarView] a pantalla completa.
 * M8.5: reloj, píldoras, pensamiento, música, partidas, dock y cajón.
 * M8.6 — «mucho mucho más detalle»:
 *  - reloj **con segundos** (tick1 s) y fecha con **semana + día del año**;
 *  - píldoras con **color semántico** (batería verde/ámbar/rojo, Shizuku
 *    verde) y RAM **libre/total**;
 *  - tarjetas con **título**: pensamiento con **«hace X · tipo»**,
 *    música con la **app fuente**, partidas de **hoy** y de la **semana**;
 *  - **pie**: versión real (PackageManager) + **tiempo encendido**;
 *  - cajón con **secciones A-Z** (sin acentos), **contador de apps** y
 *    cabecera «Tus aplicaciones»;
 *  - chips de juegos con **«Ver todos →»** y **degradados** de
 *    legibilidad sobre el cuarto.
 */
class HomeLauncherActivity : AppCompatActivity() {

    private lateinit var contenedorAvatar: FrameLayout
    private lateinit var avatar: AvatarView
    private lateinit var hora: TextView
    private lateinit var segundos: TextView
    private lateinit var fecha: TextView
    private lateinit var frase: TextView
    private lateinit var filaJuegos: LinearLayout
    private lateinit var botonInicio: Button
    private lateinit var botonSalir: Button
    private lateinit var footer: TextView

    private lateinit var pillBateria: TextView
    private lateinit var pillRam: TextView
    private lateinit var pillShizuku: TextView
    private lateinit var cardPensamiento: View
    private lateinit var pensamiento: TextView
    private lateinit var pensamientoMeta: TextView
    private lateinit var cardMusica: View
    private lateinit var musicaTexto: TextView
    private lateinit var cardPartidas: View
    private lateinit var partidas: TextView

    private lateinit var drawer: LinearLayout
    private lateinit var buscar: EditText
    private lateinit var listaApps: RecyclerView
    private lateinit var conteoApps: TextView

    private lateinit var cardEstado: View
    private lateinit var estadoAnimo: TextView
    private lateinit var estadoCuerpo: TextView
    private lateinit var barraRelleno: View
    private lateinit var barraResto: View

    private val relojHandler = Handler(Looper.getMainLooper())
    private var avatarDestruido = false
    private var jobMusica: Job? = null
    private var callbacksAtras: OnBackPressedCallback? = null
    private var versionApp: String = ""

    private lateinit var adaptadorApps: AdaptadorApps
    private var apps: List<AppCasa> = emptyList()

    /** Tick de1 s: segundos vivos (el detalle del reloj). */
    private val ticReloj = object : Runnable {
        override fun run() {
            pintarReloj()
            relojHandler.postDelayed(this, 1_000L)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_home)

        contenedorAvatar = findViewById(R.id.homeAvatarContenedor)
        avatar = findViewById(R.id.homeAvatar)
        hora = findViewById(R.id.homeHora)
        segundos = findViewById(R.id.homeSegundos)
        fecha = findViewById(R.id.homeFecha)
        frase = findViewById(R.id.homeFrase)
        filaJuegos = findViewById(R.id.homeFilaJuegos)
        botonInicio = findViewById(R.id.homeHacerInicio)
        botonSalir = findViewById(R.id.homeSalirInicio)
        footer = findViewById(R.id.homeFooter)
        pillBateria = findViewById(R.id.homePillBateria)
        pillRam = findViewById(R.id.homePillRam)
        pillShizuku = findViewById(R.id.homePillShizuku)
        cardPensamiento = findViewById(R.id.homeCardPensamiento)
        pensamiento = findViewById(R.id.homePensamiento)
        pensamientoMeta = findViewById(R.id.homePensamientoMeta)
        cardMusica = findViewById(R.id.homeCardMusica)
        musicaTexto = findViewById(R.id.homeMusicaTexto)
        cardPartidas = findViewById(R.id.homeCardPartidas)
        partidas = findViewById(R.id.homePartidas)
        drawer = findViewById(R.id.homeDrawer)
        buscar = findViewById(R.id.homeBuscar)
        listaApps = findViewById(R.id.homeListaApps)
        conteoApps = findViewById(R.id.homeConteoApps)
        cardEstado = findViewById(R.id.homeCardEstado)
        estadoAnimo = findViewById(R.id.homeEstadoAnimo)
        estadoCuerpo = findViewById(R.id.homeEstadoCuerpo)
        barraRelleno = findViewById(R.id.homeBarraRelleno)
        barraResto = findViewById(R.id.homeBarraResto)

        versionApp = try {
            packageManager.getPackageInfo(packageName, 0).versionName ?: "?"
        } catch (t: Throwable) {
            "?"
        }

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
        cardPartidas.setOnClickListener { abrirPanel() }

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
        relojHandler.postDelayed(ticReloj, 1_000L)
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
        pintarEstadoDeElla()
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

    // ─── M8.6: reloj con segundos + fecha con semana/día ─────────────

    private fun pintarReloj() {
        val cal = Calendar.getInstance()
        // Cada tic (1 s) solo reescribe lo que cambió de verdad.
        val nuevaHora = String.format(
            Locale.US, "%02d:%02d",
            cal.get(Calendar.HOUR_OF_DAY), cal.get(Calendar.MINUTE)
        )
        if (hora.text?.toString() != nuevaHora) hora.text = nuevaHora
        val nuevosSegundos = String.format(Locale.US, ":%02d", cal.get(Calendar.SECOND))
        if (segundos.text?.toString() != nuevosSegundos) segundos.text = nuevosSegundos

        val dias = arrayOf(
            "domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"
        )
        val meses = arrayOf(
            "enero", "febrero", "marzo", "abril", "mayo", "junio",
            "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"
        )
        val nuevaFecha = buildString {
            append(dias[cal.get(Calendar.DAY_OF_WEEK) - 1]).append(' ')
            append(cal.get(Calendar.DAY_OF_MONTH)).append(" de ")
            append(meses[cal.get(Calendar.MONTH)])
            append(" · semana ").append(cal.get(Calendar.WEEK_OF_YEAR))
            append(" · día ").append(cal.get(Calendar.DAY_OF_YEAR))
        }
        if (fecha.text?.toString() != nuevaFecha) fecha.text = nuevaFecha

        val nuevoFooter = getString(R.string.home_footer, versionApp, tiempoEncendido())
        if (footer.text?.toString() != nuevoFooter) footer.text = nuevoFooter
    }

    private fun tiempoEncendido(): String {
        val ms = SystemClock.elapsedRealtime()
        val dias = ms / 86_400_000L
        val horas = (ms % 86_400_000L) / 3_600_000L
        return if (dias > 0) "$dias d $horas h" else "${ms / 3_600_000L} h"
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

    // ─── M8.5/M8.6: píldoras de estado con color semántico ────────────

    @Suppress("DEPRECATION")
    private fun leerBateria(): Pair<Int, Boolean>? {
        // Sticky ACTION_BATTERY_CHANGED: mismos datos que BatteryManager
        // (nivel/escala/estado) sin depender de esa clase — mismo patrón
        // que AndroidAgentStateMonitor.readBatteryIntent.
        val bruto = runCatching {
            registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        }.getOrNull() ?: return null
        val nivel = bruto.getIntExtra("level", -1)
        val escala = bruto.getIntExtra("scale", 100)
        val estado = bruto.getIntExtra("status", 1) // 1..5;2 = cargando
        if (nivel < 0 || escala <= 0) return null
        val pct = (nivel * 100 / escala).coerceIn(0, 100)
        return pct to (estado == 2)
    }

    private fun pintarEstado() {
        val bateria = leerBateria()
        val pct = bateria?.first ?: -1
        val cargando = bateria?.second == true
        if (pct in 0..100) {
            pillBateria.text = getString(
                if (cargando) R.string.home_bateria_carga else R.string.home_bateria, pct
            )
            val colorBateria = when {
                cargando -> ContextCompat.getColor(this, R.color.marionett_success)
                pct >= 50 -> ContextCompat.getColor(this, R.color.marionett_text)
                pct >= 20 -> ContextCompat.getColor(this, R.color.marionett_gold)
                else -> ContextCompat.getColor(this, R.color.marionett_error)
            }
            pillBateria.setTextColor(colorBateria)
            pillBateria.compoundDrawableTintList = ColorStateList.valueOf(colorBateria)
            pillBateria.visibility = View.VISIBLE
        } else {
            pillBateria.visibility = View.GONE
        }

        val am = getSystemService(ACTIVITY_SERVICE) as ActivityManager
        val memoria = ActivityManager.MemoryInfo().also { am.getMemoryInfo(it) }
        val libre = BoostJuegos.formatoGb(memoria.availMem)
        val total = BoostJuegos.formatoGb(memoria.totalMem)
        pillRam.text = getString(R.string.home_pill_ram, "$libre/$total")
        pillRam.compoundDrawableTintList = ColorStateList.valueOf(
            ContextCompat.getColor(this, R.color.marionett_text)
        )
        pillRam.visibility = View.VISIBLE

        val listo = ManosShizuku.estado() == ManosShizuku.Estado.LISTO
        pillShizuku.text = getString(
            if (listo) R.string.home_shizuku_ok else R.string.home_shizuku_no
        )
        val colorShizuku = ContextCompat.getColor(
            this,
            if (listo) R.color.marionett_success else R.color.marionett_muted
        )
        pillShizuku.setTextColor(colorShizuku)
        pillShizuku.compoundDrawableTintList = ColorStateList.valueOf(colorShizuku)
    }

    // ─── M8.6: su pensamiento con «hace X · tipo» ─────────────────────

    private fun pintarPensamiento() {
        val ultimo = DiarioStore.entradas(this, 1).lastOrNull()
        if (ultimo == null || ultimo.texto.isBlank()) {
            cardPensamiento.visibility = View.GONE
        } else {
            pensamiento.text = getString(
                R.string.home_pensamiento, ultimo.texto.take(140)
            )
            pensamientoMeta.text = getString(
                R.string.home_pensamiento_meta,
                DiarioPartidas.hace(System.currentTimeMillis(), ultimo.fecha),
                ultimo.tipo
            )
            cardPensamiento.visibility = View.VISIBLE
        }
    }

    // ─── M8.6: partidas de HOY y de la semana ─────────────────────────

    private fun pintarPartidas() {
        val semana = DiarioPartidas.deLaSemana(
            PartidasStore.ultimas(this, 40),
            System.currentTimeMillis()
        )
        if (semana.isEmpty()) {
            cardPartidas.visibility = View.GONE
            return
        }
        val inicioHoy = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }.timeInMillis
        val hoy = semana.filter { it.inicio >= inicioHoy }
        val parteSemana = getString(
            R.string.panel_diario_resumen, DiarioPartidas.resumen(semana)
        )
        partidas.text = if (hoy.isEmpty()) {
            parteSemana
        } else {
            getString(R.string.home_hoy, DiarioPartidas.resumen(hoy)) + " · " + parteSemana
        }
        cardPartidas.visibility = View.VISIBLE
    }

    // ─── M8.7: lo que se lee de ella (ánimo, cuerpo, XP) ───────────────

    /**
     * Tarjeta «ELLA AHORA»: ánimo (ya enfriado por [MemoriaAfectiva]),
     * etapa corporal con **barra de progreso** hacia el siguiente umbral,
     * nivel 1..10 y XP real — todo determinista desde lo medido.
     */
    private fun pintarEstadoDeElla() {
        val animo = MemoriaAfectiva(this).resumen().animo
        estadoAnimo.text = getString(
            R.string.home_estado_animo,
            Animo.describir(animo),
            Animo.bandaDeReposo(animo)
        )

        val etapa = CuerpoStore.etapaCorporal(this)
        val practica = CuerpoStore.practicaSeg(this)
        val umbrales = Cuerpo.UMBRALES_ETAPA_CORPORAL
        var linea = getString(
            R.string.home_estado_cuerpo,
            CuerpoStore.nivel(this),
            EntrenadorStore.xpTotal(this),
            Cuerpo.nombreEtapaCorporal(etapa)
        )

        var p = 100
        if (etapa >= umbrales.lastIndex) {
            linea += getString(R.string.home_estado_max)
        } else {
            val actual = umbrales[etapa]
            val siguiente = umbrales[etapa + 1]
            p = if (siguiente > actual) {
                (((practica - actual) * 100) / (siguiente - actual)).coerceIn(0, 100)
            } else {
                100
            }
            val faltan = (siguiente - practica).coerceAtLeast(1)
            linea += getString(
                R.string.home_estado_proximo, faltan,
                Cuerpo.nombreEtapaCorporal(etapa + 1)
            )
        }
        estadoCuerpo.text = linea

        (barraRelleno.layoutParams as LinearLayout.LayoutParams).weight = p.toFloat()
        (barraResto.layoutParams as LinearLayout.LayoutParams).weight = (100 - p).toFloat()
        cardEstado.visibility = View.VISIBLE
    }

    // ─── M8.5/M8.6: suena ahora, con la app fuente ────────────────────

    private fun observarMusica() {
        jobMusica?.cancel()
        jobMusica = lifecycleScope.launch {
            NowPlayingWatcher.nowPlaying.collect { np -> pintarMusica(np) }
        }
    }

    private fun pintarMusica(np: NowPlaying?) {
        if (np != null && np.isPlaying) {
            val etiqueta = if (np.title.isNullOrBlank()) {
                np.sourceLabel()
            } else {
                "${np.describe()} · ${np.sourceLabel()}"
            }
            musicaTexto.text = getString(R.string.home_musica_ahora, etiqueta)
            cardMusica.visibility = View.VISIBLE
        } else {
            cardMusica.visibility = View.GONE
        }
    }

    // ─── M8.6: cajón con secciones A-Z y contador ─────────────────────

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
        pintarApps(apps)
    }

    private fun filtrarApps(texto: String) {
        val q = texto.trim().lowercase()
        pintarApps(
            if (q.isEmpty()) apps
            else apps.filter { it.nombre.lowercase().contains(q) }
        )
    }

    /** Apps → filas con cabecera de letra (A, B, C…) + contador. */
    private fun pintarApps(filtradas: List<AppCasa>) {
        val filas = mutableListOf<Elemento>()
        var letraActual = ""
        for (app in filtradas) {
            val letra = letraDe(app.nombre)
            if (letra != letraActual) {
                letraActual = letra
                filas += Elemento.Titulo(letra)
            }
            filas += Elemento.App(app)
        }
        adaptadorApps.pintar(filas)
        conteoApps.text = getString(R.string.home_drawer_conteo, filtradas.size)
    }

    /** Primera letra en mayúscula SIN acentos (Á→A, Ñ→N); raro → «#». */
    private fun letraDe(nombre: String): String {
        val base = Normalizer.normalize(nombre, Normalizer.Form.NFD)
            .replace(Regex("\\p{M}"), "")
        val c = base.firstOrNull()?.uppercaseChar() ?: return "#"
        return if (c in 'A'..'Z') c.toString() else "#"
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

    // ─── Juegos rápidos + «Ver todos →» ───────────────────────────────

    private fun cargarJuegosRapidos() {
        val juegos = CatalogoJuegos.desde(packageManager).take(6)
        filaJuegos.removeAllViews()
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
        if (juegos.isNotEmpty()) {
            val verTodos = MaterialButton(this).apply {
                text = getString(R.string.home_ver_todos)
                textSize = 12f
                isAllCaps = false
                setTextColor(ContextCompat.getColor(context, R.color.marionett_gold))
                backgroundTintList = ContextCompat.getColorStateList(
                    context, R.color.marionett_surface_raised
                )
                layoutParams = LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, alto
                )
                setOnClickListener { abrirPanel() }
            }
            filaJuegos.addView(verTodos)
        }
        filaJuegos.visibility = if (juegos.isEmpty()) View.GONE else View.VISIBLE
    }

    // ─── Adaptador del cajón: sección + app ───────────────────────────

    private data class AppCasa(
        val nombre: String,
        val paquete: String,
        val icono: Drawable
    )

    private sealed class Elemento {
        data class Titulo(val letra: String) : Elemento()
        data class App(val datos: AppCasa) : Elemento()
    }

    private class AdaptadorApps(
        private val alTocar: (String) -> Unit
    ) : RecyclerView.Adapter<RecyclerView.ViewHolder>() {

        private var items: List<Elemento> = emptyList()

        fun pintar(nuevos: List<Elemento>) {
            items = nuevos
            notifyDataSetChanged()
        }

        override fun getItemViewType(position: Int): Int =
            if (items[position] is Elemento.Titulo) 0 else 1

        override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): RecyclerView.ViewHolder {
            val inflador = android.view.LayoutInflater.from(parent.context)
            return if (viewType == 0) {
                FilaLetra(inflador.inflate(R.layout.item_letra_casa, parent, false))
            } else {
                FilaApp(inflador.inflate(R.layout.item_app_casa, parent, false))
            }
        }

        override fun getItemCount(): Int = items.size

        override fun onBindViewHolder(holder: RecyclerView.ViewHolder, position: Int) {
            when (val elemento = items[position]) {
                is Elemento.Titulo -> (holder as FilaLetra).texto.text = elemento.letra
                is Elemento.App -> {
                    val fila = holder as FilaApp
                    fila.icono.setImageDrawable(elemento.datos.icono)
                    fila.nombre.text = elemento.datos.nombre
                    fila.paquete.text = elemento.datos.paquete
                    fila.itemView.setOnClickListener { alTocar(elemento.datos.paquete) }
                }
            }
        }

        class FilaLetra(v: View) : RecyclerView.ViewHolder(v) {
            val texto: TextView = v.findViewById(R.id.letraTexto)
        }

        class FilaApp(v: View) : RecyclerView.ViewHolder(v) {
            val icono: ImageView = v.findViewById(R.id.appIcono)
            val nombre: TextView = v.findViewById(R.id.appNombre)
            val paquete: TextView = v.findViewById(R.id.appPaquete)
        }
    }
}
