package com.example.marionettassistant.ui.juegos

import android.app.ActivityManager
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.ImageView
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import com.example.marionettassistant.R
import com.example.marionettassistant.data.local.DiarioStore
import com.example.marionettassistant.data.local.PartidasStore
import com.example.marionettassistant.domain.juegos.BoostJuegos
import com.example.marionettassistant.domain.juegos.DiarioPartidas
import com.example.marionettassistant.domain.juegos.Partida
import com.example.marionettassistant.domain.juegos.RendimientoJuegos
import com.example.marionettassistant.manos.ManosShizuku
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * PanelJuegosActivity.kt — M8.1
 * ─────────────────────────────
 * «Juegos y rendimiento»: lista los juegos del teléfono (categoría
 * `CATEGORY_GAME`), y al tocar uno ejecuta **boost** antes de lanzarlo:
 *
 *  1. Limpieza de segundo plano (`killBackgroundProcesses` sobre los apps
 *     con lanzador, sin tocarnos ni persistentes);
 *  2. **No Molestar** si hay acceso (se restaura al salir);
 *  3. **Modo rendimiento** con **Shizuku** (`cmd game mode performance`)
 *     — la API `GameManager.setGameMode` está oculta para apps normales;
 *  4. Lanza el juego.
 *
 * Al volver, lee los fps reales con `dumpsys gfxinfo` **vía Shizuku**
 * ([ManosShizuku.comandoPanel]) y clasifica: fluido / regular / tirones.
 * Sin Shizuku el panel funciona igual, solo no mide fps (dice por qué).
 */
class PanelJuegosActivity : AppCompatActivity() {

    private data class Juego(val nombre: String, val paquete: String)

    private lateinit var frase: TextView
    private lateinit var estadoRam: TextView
    private lateinit var estadoShizuku: TextView
    private lateinit var estadoDnd: TextView
    private lateinit var estadoBoost: TextView
    private lateinit var vacio: TextView
    private lateinit var lista: RecyclerView
    private lateinit var adaptador: AdaptadorJuegos

    private var juegos: List<Juego> = emptyList()
    private val metricas = HashMap<String, RendimientoJuegos.Metrica>()
    private var ultimoPaquete: String? = null
    /** M8.4 — inicio de la sesión que se está jugando ahora (0 = ninguna). */
    private var inicioPartida = 0L
    private var nombrePartida: String? = null
    private var dndFiltroPrevia: Int? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_panel_juegos)

        frase = findViewById(R.id.panelFrase)
        estadoRam = findViewById(R.id.panelRam)
        estadoShizuku = findViewById(R.id.panelShizuku)
        estadoDnd = findViewById(R.id.panelDnd)
        estadoBoost = findViewById(R.id.panelBoost)
        vacio = findViewById(R.id.panelVacio)
        lista = findViewById(R.id.panelLista)

        findViewById<Button>(R.id.panelVolver).setOnClickListener { finish() }
        findViewById<Button>(R.id.panelDndAcceso).setOnClickListener {
            startActivity(Intent(android.provider.Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS))
        }

        adaptador = AdaptadorJuegos { juego -> boostYLanzar(juego) }
        lista.layoutManager = LinearLayoutManager(this)
        lista.adapter = adaptador

        cargarJuegos()
        pintarEstado()
    }

    override fun onResume() {
        super.onResume()
        pintarEstado()
        pintarDiario()
        medirUltimo()
        // El juego ya terminó: se devuelve el No Molestar a como estaba.
        restaurarDnd()
    }

    override fun onDestroy() {
        restaurarDnd()
        super.onDestroy()
    }

    /** Juegos instalados: apps con lanzador cuya categoría es JUEGO. */
    private fun cargarJuegos() {
        val intencion = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val lanzables = packageManager.queryIntentActivities(intencion, 0)
        juegos = lanzables
            .mapNotNull { r ->
                val ai = r.activityInfo?.applicationInfo ?: return@mapNotNull null
                if (ai.category != ApplicationInfo.CATEGORY_GAME) return@mapNotNull null
                Juego(r.loadLabel(packageManager).toString(), ai.packageName)
            }
            .distinctBy { it.paquete }
            .sortedBy { it.nombre.lowercase() }
        vacio.visibility = if (juegos.isEmpty()) View.VISIBLE else View.GONE
        lista.visibility = if (juegos.isEmpty()) View.GONE else View.VISIBLE
        adaptador.pintar(juegos, metricas)
    }

    private fun pintarEstado() {
        val am = getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        val memoria = ActivityManager.MemoryInfo().also { am.getMemoryInfo(it) }
        val gb = memoria.availMem / (1024.0 * 1024.0 * 1024.0)
        estadoRam.text = getString(
            R.string.panel_ram,
            String.format(java.util.Locale.US, "%.1f GB", gb)
        )

        estadoShizuku.text = when (ManosShizuku.estado()) {
            ManosShizuku.Estado.LISTO -> getString(R.string.panel_shizuku_listo)
            ManosShizuku.Estado.SIN_PERMISO -> getString(R.string.panel_shizuku_sin_permiso)
            ManosShizuku.Estado.APAGADO -> getString(R.string.panel_shizuku_apagado)
        }

        val nm = getSystemService(NotificationManager::class.java)
        val conAcceso = nm?.isNotificationPolicyAccessGranted == true
        estadoDnd.text = getString(
            if (conAcceso) R.string.panel_dnd_acceso_ok else R.string.panel_dnd_acceso_no
        )
        findViewById<Button>(R.id.panelDndAcceso).visibility =
            if (conAcceso) View.GONE else View.VISIBLE
    }

    private fun boostYLanzar(juego: Juego) {
        estadoBoost.setText(R.string.panel_boost_limpiando)
        lifecycleScope.launch {
            val limpieza = withContext(Dispatchers.Default) { limpiarSegundoPlano(juego.paquete) }
            val modo = withContext(Dispatchers.Default) { activarModoRendimiento(juego.paquete) }
            val dnd = activarDnd()
            ultimoPaquete = juego.paquete
            estadoBoost.text = buildString {
                append(getString(R.string.panel_boost_listo, limpieza))
                if (modo != null) {
                    append(" · ").append(getString(R.string.panel_modo_ok, modo))
                }
                if (dnd) append(" · ").append(getString(R.string.panel_dnd_ok))
            }
            frase.setText(R.string.panel_frase_salida)
            val lanzador = packageManager.getLaunchIntentForPackage(juego.paquete)
            if (lanzador != null) {
                // M8.4: aquí empieza la partida que el diario recordará.
                inicioPartida = System.currentTimeMillis()
                nombrePartida = juego.nombre
                lanzador.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                startActivity(lanzador)
            } else {
                estadoBoost.setText(R.string.panel_sin_lanzador)
            }
        }
    }

    /**
     * Pasa la escoba por los apps con lanzador: `killBackgroundProcesses`
     * solo mata lo que esté en segundo plano (el sistema lo garantiza).
     * Nuestro paquete y los persistentes ni se tocan.
     */
    /**
     * M8.2 — limpieza REAL: la API de siempre (`killBackgroundProcesses`)
     * y, con Shizuku, `am kill` a las apps de terceros con más RSS en
     * segundo plano — midiendo **procesos y RAM libre antes/después**.
     */
    private suspend fun limpiarSegundoPlano(paqueteJuego: String): String {
        val am = getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        val intencion = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val vistos = mutableSetOf(packageName)
        var recorridas = 0
        for (r in packageManager.queryIntentActivities(intencion, 0)) {
            val paq = r.activityInfo?.applicationInfo?.packageName ?: continue
            if (!vistos.add(paq)) continue
            val ai = try {
                packageManager.getApplicationInfo(paq, 0)
            } catch (e: Exception) {
                continue
            }
            if (ai.flags and ApplicationInfo.FLAG_PERSISTENT != 0) continue
            recorridas++
            try {
                am.killBackgroundProcesses(paq)
            } catch (e: Exception) {
                // fabricantes que restringen: no pasa nada, se sigue
            }
        }
        val partes = mutableListOf(getString(R.string.panel_limpieza, recorridas))
        val ramAntes = ramLibre()

        if (ManosShizuku.estado() == ManosShizuku.Estado.LISTO) {
            val ps1 = ManosShizuku.comandoPanel(this, "ps -A -o RSS,NAME")
            val pm3 = ManosShizuku.comandoPanel(this, "pm list packages -3")
            if (ps1 != null && pm3 != null) {
                val procesos = BoostJuegos.procesos(ps1)
                val terceros = BoostJuegos.paquetesDeTerceros(pm3)
                if (procesos.isNotEmpty() && terceros.isNotEmpty()) {
                    val rss = BoostJuegos.rssPorPaquete(procesos)
                    val objetivos = BoostJuegos.candidatos(
                        rss, terceros, setOf(packageName, paqueteJuego)
                    )
                    if (objetivos.isNotEmpty()) {
                        // Un solo IPC: el shell (sh -c) hace la ronda entera
                        // de `am kill` — solo apps de terceros, mayor RSS.
                        val orden = objetivos.joinToString(" ")
                        ManosShizuku.comandoPanel(
                            this, "for p in $orden; do am kill \$p; done"
                        )
                        partes.add(0, getString(R.string.panel_am_kill, objetivos.size))
                    }
                    val ps2 = ManosShizuku.comandoPanel(this, "ps -A -o RSS,NAME")
                    if (ps2 != null) {
                        val n2 = BoostJuegos.procesos(ps2).size
                        partes.add(1, getString(R.string.panel_delta_proc, procesos.size, n2))
                    }
                }
            }
        }

        val ramDespues = ramLibre()
        partes += getString(
            R.string.panel_delta_ram,
            BoostJuegos.formatoGb(ramAntes),
            BoostJuegos.formatoGb(ramDespues),
            BoostJuegos.deltaRam(ramAntes, ramDespues)
        )
        return partes.joinToString(" · ")
    }

    private fun ramLibre(): Long {
        val am = getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        val m = ActivityManager.MemoryInfo().also { am.getMemoryInfo(it) }
        return m.availMem
    }

    /**
     * Modo rendimiento del juego: la API directa suele estar reservada a
     * apps de sistema, así que con Shizuku se pide `cmd game` de verdad.
     * Si ninguno lo admite, `null` (el boost de limpieza/DND ya valió).
     */
    private suspend fun activarModoRendimiento(paquete: String): String? {
        val salidaShizuku = ManosShizuku.comandoPanel(
            this, "cmd game mode performance $paquete"
        )?.trim().orEmpty()
        val raro = salidaShizuku.startsWith("ERR") ||
            salidaShizuku.contains("Unknown", ignoreCase = true) ||
            salidaShizuku.contains("usage", ignoreCase = true) ||
            salidaShizuku.contains("not found", ignoreCase = true) ||
            salidaShizuku.contains("exception", ignoreCase = true)
        if (salidaShizuku.isNotEmpty() && !raro) return "Shizuku"
        // `GameManager.setGameMode` NO es API pública (está oculta en el
        // SDK): sin Shizuku, el modo rendimiento no se pide — el resto del
        // boost (limpieza + DND) sigue funcionando.
        return null
    }

    private fun activarDnd(): Boolean {
        val nm = getSystemService(NotificationManager::class.java) ?: return false
        if (!nm.isNotificationPolicyAccessGranted) return false
        return try {
            // El getter se llama getCurrentInterruptionFilter (no getInterruptionFilter).
            if (dndFiltroPrevia == null) dndFiltroPrevia = nm.getCurrentInterruptionFilter()
            nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_NONE)
            true
        } catch (t: Throwable) {
            false
        }
    }

    private fun restaurarDnd() {
        val previo = dndFiltroPrevia ?: return
        dndFiltroPrevia = null
        try {
            val nm = getSystemService(NotificationManager::class.java) ?: return
            if (nm.isNotificationPolicyAccessGranted) {
                nm.setInterruptionFilter(previo)
            }
        } catch (t: Throwable) {
            // sin acceso: lo que quedó activado se apaga solo en el sistema
        }
    }

    /** Al volver del juego: fps reales vía `dumpsys gfxinfo` + Shizuku. */
    private fun medirUltimo() {
        val paquete = ultimoPaquete ?: return
        lifecycleScope.launch {
            val salida = withContext(Dispatchers.Default) {
                ManosShizuku.comandoPanel(
                    this@PanelJuegosActivity, "dumpsys gfxinfo $paquete"
                )
            }
            var medidaDeEstaVuelta: RendimientoJuegos.Metrica? = null
            if (salida != null && salida.contains("Total frames rendered")) {
                val m = RendimientoJuegos.parsearGfxInfo(salida)
                metricas[paquete] = m
                adaptador.pintar(juegos, metricas)
                medidaDeEstaVuelta = m
                frase.text = getString(
                    R.string.panel_frase_vuelta,
                    RendimientoJuegos.frase(RendimientoJuegos.clasificar(m))
                )
            } else if (ManosShizuku.estado() == ManosShizuku.Estado.LISTO) {
                frase.setText(R.string.panel_frase_sin_datos)
            }
            // M8.4 — la partida terminó: apúntala en el diario y déjala
            // su pregunta (aunque no hubiera Shizuku para medir fps).
            if (inicioPartida > 0L) registrarPartida(medidaDeEstaVuelta)
        }
    }

    /**
     * M8.4 — apunta la sesión y deja la entrada en el diario de VIDA
     * (`DiarioStore`), que es la que ella usa para preguntarte en el chat.
     */
    private fun registrarPartida(m: RendimientoJuegos.Metrica?) {
        val paquete = ultimoPaquete ?: return
        val inicio = inicioPartida
        if (inicio <= 0L) return
        val suavidad = m?.let { RendimientoJuegos.clasificar(it).name } ?: ""
        val partida = Partida(
            paquete = paquete,
            nombre = nombrePartida ?: paquete,
            inicio = inicio,
            fin = System.currentTimeMillis(),
            suavidad = suavidad
        )
        PartidasStore.agregar(this, partida)
        DiarioStore.agregar(this, "partida", DiarioPartidas.frasePara(partida))
        inicioPartida = 0L
        nombrePartida = null
        pintarDiario()
    }

    /** M8.4 — la sección «Diario de partidas» del panel. */
    private fun pintarDiario() {
        val lista = findViewById<TextView>(R.id.panelDiarioLista)
        val resumen = findViewById<TextView>(R.id.panelDiarioResumen)
        val partidas = PartidasStore.ultimas(this, 5).asReversed()
        val semana = DiarioPartidas.deLaSemana(partidas, System.currentTimeMillis())
        resumen.text = if (semana.isEmpty()) getString(R.string.panel_diario_vacio)
        else getString(R.string.panel_diario_resumen, DiarioPartidas.resumen(semana))
        lista.removeAllViews()
        val ahora = System.currentTimeMillis()
        for (p in partidas.take(3).reversed()) {
            val fila = TextView(this).apply {
                text = getString(
                    R.string.panel_diario_fila,
                    p.nombre,
                    DiarioPartidas.duracion(p),
                    DiarioPartidas.hace(ahora, p.fin)
                )
                setTextSize(android.util.TypedValue.COMPLEX_UNIT_SP, 13f)
                setTextColor(getColor(R.color.marionett_text))
                setPadding(0, (4 * resources.displayMetrics.density).toInt(), 0, 0)
            }
            lista.addView(fila)
        }
    }

    private class AdaptadorJuegos(
        private val alTocar: (Juego) -> Unit
    ) : RecyclerView.Adapter<AdaptadorJuegos.Fila>() {

        private var items: List<Juego> = emptyList()
        private var metricas: Map<String, RendimientoJuegos.Metrica> = emptyMap()

        fun pintar(juegos: List<Juego>, metricas: Map<String, RendimientoJuegos.Metrica>) {
            items = juegos
            this.metricas = metricas
            notifyDataSetChanged()
        }

        override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): Fila {
            val vista = LayoutInflater.from(parent.context)
                .inflate(R.layout.item_juego, parent, false)
            return Fila(vista)
        }

        override fun getItemCount(): Int = items.size

        override fun onBindViewHolder(holder: Fila, position: Int) {
            val juego = items[position]
            holder.nombre.text = juego.nombre
            val m = metricas[juego.paquete]
            holder.estado.text = if (m != null) {
                RendimientoJuegos.resumen(m)
            } else {
                holder.itemView.context.getString(R.string.panel_toca_boost)
            }
            try {
                holder.icono.setImageDrawable(
                    holder.itemView.context.packageManager.getApplicationIcon(juego.paquete)
                )
            } catch (e: Exception) {
                holder.icono.setImageResource(R.mipmap.ic_launcher)
            }
            holder.itemView.setOnClickListener { alTocar(juego) }
        }

        class Fila(vista: View) : RecyclerView.ViewHolder(vista) {
            val icono: ImageView = vista.findViewById(R.id.juegoIcono)
            val nombre: TextView = vista.findViewById(R.id.juegoNombre)
            val estado: TextView = vista.findViewById(R.id.juegoEstado)
        }
    }
}
