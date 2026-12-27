package com.example.marionettassistant.service

import android.content.ComponentName
import android.content.Context
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.service.notification.NotificationListenerService
import android.util.Log
import android.service.notification.StatusBarNotification
import com.example.marionettassistant.domain.avisos.ReaccionAvisos
import com.example.marionettassistant.domain.music.NowPlaying
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import com.example.marionettassistant.data.local.PerfilMusical

/**
 * NowPlayingWatcher.kt
 * ─────────────────────────────────────────────────────────────────────────────
 * Lee lo que suena en el teléfono para que el avatar baile y para poder darle
 * órdenes a la app de música (Spotify, Pulsar o cualquier otra).
 *
 * Se apoya en [NotificationListenerService], que es la única forma limpia en
 * Android de leer la sesión de medios de **otra** app sin pedir el audio. La
 * persona lo habilita a mano en Ajustes → Notificaciones → Acceso a
 * notificaciones; nunca se pide por sorpresa y la app funciona igual sin ello.
 *
 * Lo que se lee es solo: paquete, título, artista y si está reproduciendo. **No
 * se lee el contenido de las notificaciones**. M45-r2: de lo que SUENA se
 * apunta título/artista/fecha en el perfil musical (`PerfilMusical`, máximo200
 * pistas) para gustos, odios y el «aleatorio» propio — nada de audio ni texto.
 *
 * **Hay dos caminos, y esto es importante:**
 *
 *  1. **Sonreo periódico** (cada 1,5 s) mientras el sistema tiene el servicio
 *     vinculado. Sirve para que el avatar se entere sola de los cambios.
 *  2. **Consulta a demanda** ([sincronizarSesiones]), que funciona siempre que
 *     haya acceso a notificaciones, **aunque el servicio no esté vivo**. Es la
 *     que se usa al ejecutar una orden: antes dependía del sondeo y, si HyperOS
 *     había matado el servicio, la orden contestaba «no hay ninguna app
 *     sonando» con la música a todo volumen.
 */
class NowPlayingWatcher : NotificationListenerService() {

    /**
     * F5: el avatar reacciona a que *pasó algo* en el teléfono — nunca a *qué*.
     *
     * De cada notificación se usa el paquete y la categoría declarada, y nada
     * más: el texto no se lee ni viaja. La clasificación y el límite de una
     * reacción cada 3 s viven en [ReaccionAvisos], que es puro y está probado.
     */
    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        val n = sbn ?: return
        if (n.isOngoing) return   // persistentes: música, descargas vivas, teclado
        val tipo = ReaccionAvisos.clasificar(n.packageName, n.notification?.category) ?: return
        val ahora = System.currentTimeMillis()
        synchronized(bloqueo) {
            if (!ReaccionAvisos.permitida(ultimoAvisoMs, ahora)) return
            ultimoAvisoMs = ahora
        }
        _ultimoAviso.value = Aviso(tipo.clave, ahora)
    }

    private val handler = Handler(Looper.getMainLooper())
    private var polling = false

    private val poll = object : Runnable {
        override fun run() {
            if (!polling) return
            refresh()
            handler.postDelayed(this, POLL_INTERVAL_MS)
        }
    }

    override fun onListenerConnected() {
        Log.i(TAG, "Acceso a notificaciones concedido; se vigila la reproducción.")
        conectado = true
        polling = true
        handler.removeCallbacks(poll)
        handler.post(poll)
    }

    override fun onListenerDisconnected() {
        Log.i(TAG, "Acceso a notificaciones retirado.")
        conectado = false
        stopPolling()
        publicar(null)
        _nowPlaying.value = null
        // M45-r4: HyperOS mata el vínculo sin avisar; sin esto, el sondeo
        // moría para siempre hasta reabrir la app. `pedirReconexion` ya
        // comprueba el permiso y que no esté conectado; si el sistema
        // rebindea, onListenerConnected reanuda el sondeo solo.
        pedirReconexion(this)
    }

    override fun onDestroy() {
        conectado = false
        stopPolling()
        super.onDestroy()
    }

    private fun stopPolling() {
        polling = false
        handler.removeCallbacks(poll)
    }

    /** Lee las sesiones activas y publica la que tiene prioridad. */
    private fun refresh() {
        val activa = leerSesionActiva(this)
        publicar(activa)
        val np = activa?.let { leerNowPlaying(it) }
        _nowPlaying.value = np
        apuntarEnPerfil(np, this)
    }

    companion object {
        private const val TAG = "NowPlayingWatcher"
        private const val POLL_INTERVAL_MS = 1_500L

        private val _nowPlaying = MutableStateFlow<NowPlaying?>(null)

        // M45-r2: la última pista apuntada al perfil (para no re-apuntar cada1,5 s).
        @Volatile private var ultimaClavePerfil: String? = null
        @Volatile private var ultimaClavePerfilMs = 0L

        /** F5: el último aviso clasificado. La marca de tiempo distingue repetidos. */
        data class Aviso(val tipo: String, val enMs: Long)

        private val _ultimoAviso = MutableStateFlow<Aviso?>(null)

        /** F5: avisos del sistema ya clasificados y limitados (tipo, nunca texto). */
        val ultimoAviso: StateFlow<Aviso?> = _ultimoAviso.asStateFlow()

        @Volatile
        private var ultimoAvisoMs = 0L

        /** Última sesión de medios conocida; es la que recibe las órdenes. */
        @Volatile
        private var controlador: MediaController? = null
        private val bloqueo = Any()

        /** Si el sistema tiene el servicio vinculado ahora mismo. */
        @Volatile
        var conectado: Boolean = false
            private set

        /** Última canción conocida; `null` si no suena nada o no hay permiso. */
        val nowPlaying: StateFlow<NowPlaying?> = _nowPlaying.asStateFlow()

        /**
         * `true` si Marionett tiene acceso a las notificaciones. No se puede
         * comprobar consultando al servicio: hay que leer la lista de
         * componentes habilitados.
         */
        fun isPermissionGranted(context: Context): Boolean {
            val esperado = ComponentName(context, NowPlayingWatcher::class.java)
            val habilitados = Settings.Secure.getString(
                context.contentResolver,
                "enabled_notification_listeners"
            ).orEmpty()
            if (habilitados.isBlank()) return false
            return habilitados.split(':').any { entrada ->
                val componente = ComponentName.unflattenFromString(entrada)
                componente != null && componente == esperado
            }
        }

        /** Componente que hay que abrir en los ajustes del sistema. */
        fun settingsComponent(context: Context): ComponentName =
            ComponentName(context, NowPlayingWatcher::class.java)

        /**
         * Consulta las sesiones activas **en este momento**, sin depender del
         * sondeo ni de que el servicio siga vivo. Deja el resultado publicado.
         *
         * @return `true` si se pudo consultar (haya o no música).
         */
        fun sincronizarSesiones(context: Context): Boolean {
            if (!isPermissionGranted(context)) return false
            val activa = leerSesionActiva(context)
            publicar(activa)
            val np = activa?.let { leerNowPlaying(it) }
            _nowPlaying.value = np
            apuntarEnPerfil(np, context)
            return true
        }

        /**
         * M45-r2: apunta lo que SUENA en el perfil musical (título/artista/
         * fecha; máximo200 pistas). Solo metadatos de MediaSession — nunca
         * audio ni contenido de notificaciones. La MISMA pista que sigue
         * sonando no se re-apunta durante10 minutos (el sondeo corre cada
         * 1,5 s; el dedup fino lo hace `PerfilMusical.registrar`).
         */
        private fun apuntarEnPerfil(np: NowPlaying?, context: Context) {
            if (np == null || !np.isPlaying) return
            val clave = (np.artist.orEmpty() + "|" + np.title.orEmpty())
                .lowercase(java.util.Locale.ROOT)
            val ahora = System.currentTimeMillis()
            if (clave == ultimaClavePerfil && ahora - ultimaClavePerfilMs < 10 * 60_000L) return
            ultimaClavePerfil = clave
            ultimaClavePerfilMs = ahora
            PerfilMusical.registrar(context, np.title, np.artist)
        }

        /**
         * Pide al sistema que vuelva a vincular el servicio. En HyperOS y otros
         * fabricantes agresivos el vínculo se pierde y sin esto no se recupera
         * hasta reiniciar. No hace nada si no hay permiso.
         */
        fun pedirReconexion(context: Context) {
            if (!isPermissionGranted(context) || conectado) return
            try {
                requestRebind(settingsComponent(context))
                Log.i(TAG, "Se pidió reconectar el servicio de notificaciones.")
            } catch (e: Exception) {
                Log.w(TAG, "No se pudo pedir reconexión: ${e.message}")
            }
        }

        /** Sesión activa, o `null` si no hay música. La usa [MusicControl]. */
        fun controladorActivo(): MediaController? = controlador

        /**
         * Todas las sesiones con audio, para el diagnóstico en pantalla.
         * Devuelve paquete, si suena y qué canción, sin guardar nada.
         */
        fun listarSesiones(context: Context): List<String> {
            if (!isPermissionGranted(context)) return emptyList()
            val manager = context.getSystemService(Context.MEDIA_SESSION_SERVICE)
                as? MediaSessionManager ?: return emptyList()
            return try {
                manager.getActiveSessions(settingsComponent(context)).map { controller ->
                    val meta = controller.metadata
                    val titulo = meta?.getString(MediaMetadata.METADATA_KEY_TITLE)
                    val sonando = controller.playbackState?.state == PlaybackState.STATE_PLAYING
                    "${controller.packageName} · ${if (sonando) "sonando" else "en pausa"}" +
                        (titulo?.takeIf { it.isNotBlank() }?.let { " · $it" } ?: "")
                }
            } catch (e: Exception) {
                listOf("error: ${e::class.simpleName}")
            }
        }

        // ─── Interno ─────────────────────────────────────────────────────

        private fun leerSesionActiva(context: Context): MediaController? {
            if (!isPermissionGranted(context)) return null
            val manager = context.getSystemService(Context.MEDIA_SESSION_SERVICE)
                as? MediaSessionManager ?: return null
            val sesiones = try {
                manager.getActiveSessions(settingsComponent(context))
            } catch (e: SecurityException) {
                // Ocurre si el acceso se revocó mientras el servicio seguía vivo.
                Log.w(TAG, "Sin permiso para leer sesiones: ${e::class.simpleName}")
                return null
            } catch (e: Exception) {
                Log.w(TAG, "No se pudieron leer las sesiones: ${e::class.simpleName}")
                return null
            }
            return sesiones.firstOrNull { estaSonando(it.playbackState) }
                ?: sesiones.firstOrNull { it.metadata != null }
        }

        /**
         * Guarda la sesión activa. `getActiveSessions` devuelve instancias nuevas
         * en cada consulta, así que se comparan por **sesión** y no por objeto:
         * si es la misma, se conserva el controlador que ya tenemos.
         *
         * `MediaController` no tiene `release()`: se suelta la referencia y ya
         * está (nunca se registran callbacks en él, así que no queda nada colgado).
         */
        private fun publicar(nuevo: MediaController?) {
            synchronized(bloqueo) {
                val actual = controlador
                val mismaSesion = actual != null && nuevo != null &&
                    runCatching { actual.sessionToken == nuevo.sessionToken }.getOrDefault(false)
                if (!mismaSesion) controlador = nuevo
            }
        }

        private fun estaSonando(state: PlaybackState?): Boolean =
            state != null && state.state == PlaybackState.STATE_PLAYING

        private fun leerNowPlaying(controller: MediaController): NowPlaying? {
            val metadata = controller.metadata
            val titulo = metadata?.getString(MediaMetadata.METADATA_KEY_TITLE)
            val artista = metadata?.getString(MediaMetadata.METADATA_KEY_ARTIST)
                ?: metadata?.getString(MediaMetadata.METADATA_KEY_ALBUM_ARTIST)
            val paquete = controller.packageName ?: return null
            // Sin título ni artista no hay nada útil que reaccionar.
            if (titulo.isNullOrBlank() && artista.isNullOrBlank()) return null
            return NowPlaying(
                packageName = paquete,
                title = titulo,
                artist = artista,
                isPlaying = estaSonando(controller.playbackState)
            )
        }
    }
}
