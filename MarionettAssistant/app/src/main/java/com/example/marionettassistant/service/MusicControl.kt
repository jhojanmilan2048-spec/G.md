package com.example.marionettassistant.service

import android.content.Context
import android.media.AudioManager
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
 *  - buscar una canción por nombre (eso pide la API Web de Spotify),
 *  - leer la lista de reproducción,
 *  - saber qué sonará después.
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
