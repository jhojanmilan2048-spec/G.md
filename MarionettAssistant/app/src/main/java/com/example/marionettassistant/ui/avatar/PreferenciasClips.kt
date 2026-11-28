package com.example.marionettassistant.ui.avatar

import android.content.Context
import androidx.core.content.edit

/**
 * Favoritos y vetos de la persona sobre sus animaciones.
 *
 * Se guarda **solo el nombre del archivo**, nada más: ni el clip, ni cuándo se
 * vio, ni cuántas veces. Es una lista de preferencias, no un historial.
 *
 * Va en `SharedPreferences` y no en Room a propósito: son dos conjuntos de
 * cadenas, no hace falta una tabla y así no hay migración que pueda fallar.
 */
object PreferenciasClips {

    private const val PREF = "MarionettClips"
    private const val CLAVE_FAVORITOS = "favoritos"
    private const val CLAVE_VETADOS = "vetados"

    private fun prefs(context: Context) =
        context.getSharedPreferences(PREF, Context.MODE_PRIVATE)

    fun favoritos(context: Context): Set<String> =
        prefs(context).getStringSet(CLAVE_FAVORITOS, emptySet())?.toSet() ?: emptySet()

    fun vetados(context: Context): Set<String> =
        prefs(context).getStringSet(CLAVE_VETADOS, emptySet())?.toSet() ?: emptySet()

    fun esFavorito(context: Context, archivo: String): Boolean = archivo in favoritos(context)

    fun esVetado(context: Context, archivo: String): Boolean = archivo in vetados(context)

    /** Marca o desmarca. Un favorito vetado deja de ser favorito: no se contradicen. */
    fun alternarFavorito(context: Context, archivo: String): Boolean {
        val actuales = favoritos(context).toMutableSet()
        val ahoraFavorito = if (actuales.contains(archivo)) {
            actuales.remove(archivo); false
        } else {
            actuales.add(archivo); true
        }
        prefs(context).edit { putStringSet(CLAVE_FAVORITOS, actuales) }
        if (ahoraFavorito) quitarVeto(context, archivo)
        return ahoraFavorito
    }

    /** Marca o desmarca el veto. Vetar quita el favorito, por la misma razón. */
    fun alternarVetado(context: Context, archivo: String): Boolean {
        val actuales = vetados(context).toMutableSet()
        val ahoraVetado = if (actuales.contains(archivo)) {
            actuales.remove(archivo); false
        } else {
            actuales.add(archivo); true
        }
        prefs(context).edit { putStringSet(CLAVE_VETADOS, actuales) }
        if (ahoraVetado) quitarFavorito(context, archivo)
        return ahoraVetado
    }

    private fun quitarFavorito(context: Context, archivo: String) {
        val actuales = favoritos(context).toMutableSet()
        if (actuales.remove(archivo)) {
            prefs(context).edit { putStringSet(CLAVE_FAVORITOS, actuales) }
        }
    }

    private fun quitarVeto(context: Context, archivo: String) {
        val actuales = vetados(context).toMutableSet()
        if (actuales.remove(archivo)) {
            prefs(context).edit { putStringSet(CLAVE_VETADOS, actuales) }
        }
    }

    /** Borra las dos listas. Lo usa «Restablecer» de Ajustes. */
    fun limpiar(context: Context) {
        prefs(context).edit { remove(CLAVE_FAVORITOS); remove(CLAVE_VETADOS) }
    }
}
