package com.example.marionettassistant.service

import android.app.SearchManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioManager
import android.provider.MediaStore
import android.util.Log
import com.example.marionettassistant.domain.music.MusicCommandPolicy

/**
 * MusicControl.kt
 * ─────────────────────────────────────────────────────────────────────────────
 * Da órdenes a la app que esté sonando: Spotify, Pulsar o cualquier otra.
 *
 * **Cómo funciona:** en Android, toda app que reproduce audio publica una
 * *sesión de medios* con botones de transporte (play, pausa, siguiente…).
 * Marionett ya tiene acceso a esas sesiones por el [NowPlayingWatcher], que
 * existe para que el avatar baile. Aquí solo se pulsan esos mismos botones.
 *
 * **Lo que NO hace y no puede hacer sin claves de terceros:**
 *  - leer la lista de reproducción,
 *  - saber qué sonará después.
 *
 * **M7.12 — buscar por nombre SÍ** (sin claves de Spotify): se usa la
 * orden del sistema `MEDIA_PLAY_FROM_SEARCH`, que Mochy-Music atiende con
 * su `VoicePlayActivity` (pensada para asistentes: «play … on mochy»).
 * Ver [abrirReproduccion].
 *
 * **El volumen** no depende de la sesión: se cambia en el teléfono, así que
 * funciona aunque no haya ninguna app sonando.
 */
object MusicControl {

    private const val TAG = "MusicControl"

    enum class Resultado {
        OK,
        /** No hay ninguna app de música con sesión activa. */
        SIN_SESION,
        /** Falta el acceso a notificaciones: sin él no se puede ver ni tocar la sesión. */
        SIN_PERMISO,
        /** El teléfono no tiene servicio de audio. */
        SIN_AUDIO,
        /** La app cerró la orden (sesión muerta, por ejemplo). */
        ERROR
    }

    /**
     * Ejecuta la orden. Debe llamarse desde el hilo principal: las sesiones de
     * medios viven en el hilo principal y sus llamadas son IPC.
     */
    fun ejecutar(context: Context, accion: MusicCommandPolicy.Accion): Resultado {
        if (accion == MusicCommandPolicy.Accion.SUBIR_VOLUMEN ||
            accion == MusicCommandPolicy.Accion.BAJAR_VOLUMEN ||
            accion == MusicCommandPolicy.Accion.SILENCIAR
        ) {
            return cambiarVolumen(context, accion)
        }

        // Se consulta la sesión en el momento: no se depende de que el sondeo
        // esté vivo. Antes, si el sistema había matado el servicio, esto
        // contestaba «no hay nada sonando» con la música a todo volumen.
        if (!NowPlayingWatcher.isPermissionGranted(context)) return Resultado.SIN_PERMISO
        NowPlayingWatcher.sincronizarSesiones(context)
        val controlador = NowPlayingWatcher.controladorActivo() ?: return Resultado.SIN_SESION
        return try {
            when (accion) {
                MusicCommandPolicy.Accion.REPRODUCIR -> controlador.transportControls.play()
                MusicCommandPolicy.Accion.PAUSAR -> controlador.transportControls.pause()
                MusicCommandPolicy.Accion.SIGUIENTE -> controlador.transportControls.skipToNext()
                MusicCommandPolicy.Accion.ANTERIOR -> controlador.transportControls.skipToPrevious()
                else -> return Resultado.ERROR
            }
            Resultado.OK
        } catch (e: Exception) {
            // Una sesión puede morir entre que se elige y se usa: no es un fallo grave.
            Log.w(TAG, "No se pudo ejecutar $accion: ${e.message}")
            Resultado.ERROR
        }
    }

    private fun cambiarVolumen(context: Context, accion: MusicCommandPolicy.Accion): Resultado {
        val audio = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
            ?: return Resultado.SIN_AUDIO
        return try {
            when (accion) {
                MusicCommandPolicy.Accion.SUBIR_VOLUMEN ->
                    audio.adjustStreamVolume(
                        AudioManager.STREAM_MUSIC,
                        AudioManager.ADJUST_RAISE,
                        AudioManager.FLAG_SHOW_UI
                    )
                MusicCommandPolicy.Accion.BAJAR_VOLUMEN ->
                    audio.adjustStreamVolume(
                        AudioManager.STREAM_MUSIC,
                        AudioManager.ADJUST_LOWER,
                        AudioManager.FLAG_SHOW_UI
                    )
                MusicCommandPolicy.Accion.SILENCIAR ->
                    audio.setStreamVolume(
                        AudioManager.STREAM_MUSIC,
                        0,
                        AudioManager.FLAG_SHOW_UI
                    )
                else -> return Resultado.ERROR
            }
            Resultado.OK
        } catch (e: SecurityException) {
            // Algunos fabricantes restringen el volumen en segundo plano.
            Log.w(TAG, "Sin permiso para cambiar el volumen: ${e.message}")
            Resultado.ERROR
        }
    }

    // ─── M7.12: conexión con Mochy-Music (reproductor en línea) ───────

    /** Paquetes de Mochy-Music (release y sufijos de desarrollo), en orden. */
    private val PAQUETES_CONECTADOS = listOf(
        "com.mochyy.mochymusic",
        "com.mochyy.mochymusic.debug",
        "com.mochyy.mochymusic.profileable",
        "com.mochyy.mochymusic.fast"
    )

    /**
     * Abre el **reproductor en línea** con la canción pedida.
     *
     * Con consulta: envía `MEDIA_PLAY_FROM_SEARCH` con `SearchManager.QUERY`.
     * El primero en aceptar es **Mochy-Music** — su `VoicePlayActivity`
     * recibe la query y se la pasa a su servicio Media3, que busca y
     * reproduce (igual que «hey google, play … on mochy»); si no está
     * instalado, lo intenta con cualquier otro reproductor que entienda la
     * orden (Spotify, Pulsar…). Nadie la acepta → [Resultado.SIN_SESION].
     *
     * Sin consulta: solo abre el reproductor conectado (listo para play).
     */
    fun abrirReproduccion(context: Context, consulta: String?): Resultado {
        val texto = consulta?.trim().orEmpty()
        val pm = context.packageManager

        if (texto.isEmpty()) {
            // Abrir el lanzador del reproductor conectado (ACTION_MAIN +
            // LAUNCHER por paquete; la constante Intent.ACTION_MUSIC_PLAYER
            // no existe en el SDK, por eso no se usa).
            for (paquete in PAQUETES_CONECTADOS) {
                val abrir = Intent(Intent.ACTION_MAIN).apply {
                    addCategory(Intent.CATEGORY_LAUNCHER)
                    setPackage(paquete)
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                if (abrir.resolveActivity(pm) != null) return lanzar(context, abrir)
            }
            return Resultado.SIN_SESION
        }

        val busqueda = Intent(MediaStore.INTENT_ACTION_MEDIA_PLAY_FROM_SEARCH).apply {
            putExtra(SearchManager.QUERY, texto)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }

        // 1) El conectado primero: Mochy-Music.
        for (paquete in PAQUETES_CONECTADOS) {
            val intent = Intent(busqueda).setPackage(paquete)
            if (intent.resolveActivity(pm) != null) return lanzar(context, intent)
        }
        // 2) Cualquier otro reproductor que acepte la orden del sistema.
        if (busqueda.resolveActivity(pm) != null) return lanzar(context, busqueda)
        return Resultado.SIN_SESION
    }

    private fun lanzar(context: Context, intent: Intent): Resultado = try {
        context.startActivity(intent)
        Resultado.OK
    } catch (e: Exception) {
        Log.w(TAG, "No pude abrir el reproductor en línea: ${e.message}")
        Resultado.ERROR
    }

    /** ¿Hay dónde buscar música en línea? (estado para el diálogo). */
    fun hayReproductorEnLinea(context: Context): Boolean =
        nombreReproductorEnLinea(context) != null

    /** Nombre del reproductor en línea que se usaría, o `null` si no hay. */
    fun nombreReproductorEnLinea(context: Context): String? {
        val pm = context.packageManager
        val busqueda = Intent(MediaStore.INTENT_ACTION_MEDIA_PLAY_FROM_SEARCH)
        val objetivos = PAQUETES_CONECTADOS.map { Intent(busqueda).setPackage(it) } +
            listOf(busqueda)
        for (intent in objetivos) {
            // Intent.resolveActivity devuelve ComponentName (no ResolveInfo).
            val resuelto = intent.resolveActivity(pm) ?: continue
            return try {
                val info = pm.getApplicationInfo(resuelto.packageName, 0)
                pm.getApplicationLabel(info).toString()
            } catch (e: Exception) {
                resuelto.packageName.substringAfterLast('.')
            }
        }
        return null
    }

    /** Nombre legible de la app que está sonando, para contestar en el chat. */
    fun nombreDeLaAppQueSuena(context: Context): String? {
        val paquete = NowPlayingWatcher.controladorActivo()?.packageName ?: return null
        return try {
            val info = context.packageManager.getApplicationInfo(paquete, 0)
            context.packageManager.getApplicationLabel(info).toString()
        } catch (e: Exception) {
            paquete.substringAfterLast('.')
        }
    }
}
