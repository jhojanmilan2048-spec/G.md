package com.example.marionettassistant.domain.music

import android.content.Context
import android.net.Uri
import android.provider.MediaStore

/**
 * Una canción del teléfono tal y como la enumera MediaStore.
 * Solo datos planos; nada de reproducción (eso es [Reproductor]).
 */
data class Cancion(
    val id: Long,
    val titulo: String,
    val artista: String,
    val duracionMs: Long,
    val uri: Uri
)

/**
 * MusicaLocal.kt — M7.11
 * ──────────────────────
 * Biblioteca de música **local**: lee las canciones que el sistema marca
 * como música (`IS_MUSIC != 0`) y las devuelve ordenadas por título.
 *
 * Inspirado en cómo los reproductores modernos (p. ej. Mochy-Music) separan
 * «biblioteca» de «motor»; **sin copiar código de terceros** (Mochy es
 * GPL-3.0) y sin dependencias nuevas: MediaStore de plataforma.
 *
 * Permisos: `READ_MEDIA_AUDIO` (A13+) o `READ_EXTERNAL_STORAGE` (≤A12);
 * los pide la activity, nunca en silencio.
 */
object MusicaLocal {

    /** Toda la música del teléfono, por título. Vacío si no hay permiso. */
    fun escanear(context: Context): List<Cancion> {
        val out = ArrayList<Cancion>(64)
        val projection = arrayOf(
            MediaStore.Audio.Media._ID,
            MediaStore.Audio.Media.TITLE,
            MediaStore.Audio.Media.ARTIST,
            MediaStore.Audio.Media.DURATION,
            MediaStore.Audio.Media.IS_MUSIC
        )
        val seleccion = "${MediaStore.Audio.Media.IS_MUSIC} != 0"
        val orden = "${MediaStore.Audio.Media.TITLE} COLLATE NOCASE ASC"
        try {
            context.contentResolver.query(
                MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,
                projection,
                seleccion,
                null,
                orden
            )?.use { c ->
                val iId = c.getColumnIndexOrThrow(MediaStore.Audio.Media._ID)
                val iTitulo = c.getColumnIndexOrThrow(MediaStore.Audio.Media.TITLE)
                val iArtista = c.getColumnIndexOrThrow(MediaStore.Audio.Media.ARTIST)
                val iDuracion = c.getColumnIndexOrThrow(MediaStore.Audio.Media.DURATION)
                while (c.moveToNext()) {
                    val duracion = c.getLong(iDuracion)
                    if (duracion <= 0) continue   // entradas rotas o en cero
                    val id = c.getLong(iId)
                    val uri = Uri.withAppendedPath(
                        MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,
                        id.toString()
                    )
                    out += Cancion(
                        id = id,
                        titulo = c.getString(iTitulo) ?: "Sin título",
                        artista = c.getString(iArtista) ?: "Artista desconocido",
                        duracionMs = duracion,
                        uri = uri
                    )
                }
            }
        } catch (_: SecurityException) {
            return emptyList()   // sin permiso: biblioteca vacía, sin ruido
        } catch (_: Throwable) {
            return emptyList()
        }
        return out
    }

    /** `01:23:45` o `01:23` — para las barras de tiempo. */
    fun formatoTiempo(ms: Long): String {
        val totalSeg = (ms / 1000).toInt()
        val h = totalSeg / 3600
        val m = (totalSeg % 3600) / 60
        val s = totalSeg % 60
        return if (h > 0) {
            String.format(java.util.Locale.US, "%d:%02d:%02d", h, m, s)
        } else {
            String.format(java.util.Locale.US, "%02d:%02d", m, s)
        }
    }
}
