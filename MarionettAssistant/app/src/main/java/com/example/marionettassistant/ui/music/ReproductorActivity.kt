package com.example.marionettassistant.ui.music

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import com.google.android.material.button.MaterialButton
import android.widget.SeekBar
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import com.example.marionettassistant.R
import com.example.marionettassistant.domain.music.Cancion
import com.example.marionettassistant.domain.music.MusicaLocal
import com.example.marionettassistant.domain.music.Reproductor
import com.example.marionettassistant.service.MusicControl
import kotlinx.coroutines.launch

/**
 * ReproductorActivity.kt — M7.11
 * ──────────────────────────────
 * Pantalla del reproductor **propio** de Marionett: biblioteca local
 * (MediaStore) + controles completos (play/pausa, anterior/siguiente,
 * salto, repetición NO/TODO/UNA, aleatorio).
 *
 * Inspirada en la separación de biblioteca/estado de los reproductores
 * modernos (Mochy-Music); código propio, sin dependencias nuevas.
 *
 * La pantalla solo **pinta** el estado de [Reproductor] (flujo): si el
 * usuario se va a otra pantalla, la música sigue sonando.
 */
class ReproductorActivity : AppCompatActivity() {

    private lateinit var titulo: TextView
    private lateinit var artista: TextView
    private lateinit var tiempoPos: TextView
    private lateinit var tiempoDur: TextView
    private lateinit var barra: SeekBar
    private lateinit var btnPlay: MaterialButton
    private lateinit var btnAnterior: Button
    private lateinit var btnSiguiente: Button
    private lateinit var btnRepetir: Button
    private lateinit var btnAleatorio: Button
    private lateinit var vacio: TextView
    private lateinit var lista: RecyclerView
    private lateinit var adaptador: AdaptadorCanciones

    private var biblioteca: List<Cancion> = emptyList()
    private var barraArrastrada = false

    private val permisoAudio: String
        get() = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            Manifest.permission.READ_MEDIA_AUDIO
        } else {
            Manifest.permission.READ_EXTERNAL_STORAGE
        }

    private val pedirPermiso =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { concedido ->
            if (concedido) cargarBiblioteca() else mostrarSinPermiso()
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_reproductor)

        titulo = findViewById(R.id.playerTitulo)
        artista = findViewById(R.id.playerArtista)
        tiempoPos = findViewById(R.id.playerTiempoPos)
        tiempoDur = findViewById(R.id.playerTiempoDur)
        barra = findViewById(R.id.playerBarra)
        btnPlay = findViewById(R.id.playerPlay)
        btnAnterior = findViewById(R.id.playerAnterior)
        btnSiguiente = findViewById(R.id.playerSiguiente)
        btnRepetir = findViewById(R.id.playerRepetir)
        btnAleatorio = findViewById(R.id.playerAleatorio)
        vacio = findViewById(R.id.playerVacio)
        lista = findViewById(R.id.playerLista)

        findViewById<Button>(R.id.playerVolver).setOnClickListener { finish() }

        // M7.12 — conexión: abrir el reproductor en línea (Mochy-Music).
        findViewById<Button>(R.id.playerEnLinea).setOnClickListener {
            val resultado = MusicControl.abrirReproduccion(this, null)
            if (resultado != MusicControl.Resultado.OK) {
                Toast.makeText(this, R.string.player_online_missing, Toast.LENGTH_LONG).show()
            }
        }

        adaptador = AdaptadorCanciones { posicion -> alTocarCancion(posicion) }
        lista.layoutManager = LinearLayoutManager(this)
        lista.adapter = adaptador

        btnPlay.setOnClickListener { Reproductor.toggle(this) }
        btnAnterior.setOnClickListener { Reproductor.anterior(this) }
        btnSiguiente.setOnClickListener { Reproductor.siguiente(this) }
        btnRepetir.setOnClickListener { Reproductor.ciclarRepeticion() }
        btnAleatorio.setOnClickListener { Reproductor.alternarAleatorio() }

        barra.setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
            override fun onProgressChanged(sb: SeekBar?, progreso: Int, deUsuario: Boolean) {
                if (deUsuario) {
                    tiempoPos.text = MusicaLocal.formatoTiempo(
                        (progreso.toLong() * duracionActual()) / 1000L
                    )
                }
            }

            override fun onStartTrackingTouch(sb: SeekBar?) {
                barraArrastrada = true
            }

            override fun onStopTrackingTouch(sb: SeekBar?) {
                barraArrastrada = false
                val dur = duracionActual()
                if (dur > 0) {
                    Reproductor.irA((sb?.progress ?: 0) * dur / 1000L)
                }
            }
        })

        observarEstado()
        pedirYMusica()
    }

    private fun duracionActual(): Long {
        val d = Reproductor.estado.value.duracionMs
        return if (d > 0) d else 1L
    }

    // Estado anterior: no reescribir vistas en cada tic de posición (el estado
    // puede emitir4 veces por segundo mientras suena una canción).
    private var ultimoReproduciendo: Boolean? = null
    private var ultimaRepeticion: Reproductor.Repeticion? = null
    private var ultimoAleatorio: Boolean? = null
    private var ultimoIndicePintado: Int? = null

    private fun observarEstado() {
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                Reproductor.estado.collect { estado ->
                    val nuevoTitulo = estado.actual?.titulo ?: getString(R.string.player_idle)
                    if (titulo.text?.toString() != nuevoTitulo) titulo.text = nuevoTitulo
                    val nuevaArtista =
                        estado.actual?.artista ?: getString(R.string.player_idle_artist)
                    if (artista.text?.toString() != nuevaArtista) artista.text = nuevaArtista
                    if (estado.reproduciendo != ultimoReproduciendo) {
                        ultimoReproduciendo = estado.reproduciendo
                        if (estado.reproduciendo) {
                            btnPlay.setText(R.string.player_pause)
                            btnPlay.setIconResource(R.drawable.icono_pausa)
                        } else {
                            btnPlay.setText(R.string.player_play)
                            btnPlay.setIconResource(R.drawable.icono_play)
                        }
                    }
                    if (estado.repeticion != ultimaRepeticion) {
                        ultimaRepeticion = estado.repeticion
                        btnRepetir.setText(
                            when (estado.repeticion) {
                                Reproductor.Repeticion.NO -> R.string.player_repeat_off
                                Reproductor.Repeticion.TODO -> R.string.player_repeat_all
                                Reproductor.Repeticion.UNA -> R.string.player_repeat_one
                            }
                        )
                    }
                    if (estado.aleatorio != ultimoAleatorio) {
                        ultimoAleatorio = estado.aleatorio
                        btnAleatorio.setText(
                            if (estado.aleatorio) R.string.player_shuffle_on
                            else R.string.player_shuffle_off
                        )
                    }
                    val dur = estado.duracionMs
                    if (dur > 0) {
                        val pos = estado.posicionMs.coerceAtMost(dur)
                        if (!barraArrastrada) {
                            barra.progress = ((pos * 1000L) / dur).toInt()
                        }
                        val tPos = MusicaLocal.formatoTiempo(pos)
                        if (tiempoPos.text?.toString() != tPos) tiempoPos.text = tPos
                        val tDur = MusicaLocal.formatoTiempo(dur)
                        if (tiempoDur.text?.toString() != tDur) tiempoDur.text = tDur
                    } else {
                        if (!barraArrastrada) barra.progress = 0
                        if (tiempoPos.text?.toString() != "00:00") tiempoPos.text = "00:00"
                        val tDur = MusicaLocal.formatoTiempo(estado.actual?.duracionMs ?: 0L)
                        if (tiempoDur.text?.toString() != tDur) tiempoDur.text = tDur
                    }
                    // La biblioteca solo se repinta al cambiar el índice: antes se
                    // reataba en cada tic de posición.
                    if (estado.indice != ultimoIndicePintado) {
                        ultimoIndicePintado = estado.indice
                        adaptador.pintar(biblioteca, estado.indice)
                    }
                }
            }
        }
    }

    private fun pedirYMusica() {
        val concedido = ContextCompat.checkSelfPermission(this, permisoAudio) ==
            PackageManager.PERMISSION_GRANTED
        if (concedido) cargarBiblioteca() else pedirPermiso.launch(permisoAudio)
    }

    private fun cargarBiblioteca() {
        biblioteca = MusicaLocal.escanear(this)
        vacio.visibility = if (biblioteca.isEmpty()) View.VISIBLE else View.GONE
        lista.visibility = if (biblioteca.isEmpty()) View.GONE else View.VISIBLE
        if (Reproductor.estado.value.canciones.isEmpty()) {
            Reproductor.cargarLista(biblioteca)
        }
        adaptador.pintar(biblioteca, Reproductor.estado.value.indice)
    }

    private fun mostrarSinPermiso() {
        vacio.text = getString(R.string.player_no_permission)
        vacio.visibility = View.VISIBLE
        lista.visibility = View.GONE
    }

    private fun alTocarCancion(posicion: Int) {
        if (posicion !in biblioteca.indices) return
        Reproductor.reproducirLista(this, biblioteca, posicion)
    }

    private class AdaptadorCanciones(
        private val alTocar: (Int) -> Unit
    ) : RecyclerView.Adapter<AdaptadorCanciones.Fila>() {

        private var items: List<Cancion> = emptyList()
        private var actual: Int = -1

        fun pintar(lista: List<Cancion>, indice: Int) {
            if (items === lista && actual == indice) return   // sin rebind inútil en cada tic
            items = lista
            actual = indice
            notifyDataSetChanged()
        }

        override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): Fila {
            val vista = LayoutInflater.from(parent.context)
                .inflate(R.layout.item_cancion, parent, false)
            return Fila(vista)
        }

        override fun getItemCount(): Int = items.size

        override fun onBindViewHolder(holder: Fila, position: Int) {
            val cancion = items[position]
            holder.titulo.text = cancion.titulo
            holder.artista.text = cancion.artista
            holder.duracion.text = MusicaLocal.formatoTiempo(cancion.duracionMs)
            holder.itemView.alpha = if (position == actual) 1.0f else 0.72f
            holder.itemView.setOnClickListener {
                val pos = holder.bindingAdapterPosition
                if (pos != RecyclerView.NO_POSITION) alTocar(pos)
            }
        }

        class Fila(vista: View) : RecyclerView.ViewHolder(vista) {
            val titulo: TextView = vista.findViewById(R.id.cancionTitulo)
            val artista: TextView = vista.findViewById(R.id.cancionArtista)
            val duracion: TextView = vista.findViewById(R.id.cancionDuracion)
        }
    }
}
