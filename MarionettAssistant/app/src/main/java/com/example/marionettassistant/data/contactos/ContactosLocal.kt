package com.example.marionettassistant.data.contactos

import android.content.Context
import android.net.Uri
import android.provider.ContactsContract

/**
 * Agenda compartida (v1.64.29 — orden nowinandroid): funciones puras de
 * contactos usadas por el flujo de LLAMADAS y por el formulario de
 * PROGRAMACIÓN de WhatsApp (antes duplicadas en ChatActivity).
 */
object ContactosLocal {

    /** Título real de un número (PhoneLookup) — «sabe el título del número». */
    fun nombreDeNumero(context: Context, numero: String): String? {
        val limpio = numero.replace(Regex("[^+0-9]"), "")
        if (limpio.length < 6) return null
        return try {
            val filtro = Uri.withAppendedPath(
                ContactsContract.PhoneLookup.CONTENT_FILTER_URI,
                Uri.encode(limpio)
            )
            context.contentResolver.query(
                filtro,
                arrayOf(ContactsContract.PhoneLookup.DISPLAY_NAME),
                null, null, null
            )?.use { c -> if (c.moveToFirst()) c.getString(0) else null }
        } catch (_: Exception) { null }
    }

    /** Número + nombre (PhoneLookup: como está guardado en la agenda). */
    fun leerContactoDeAgenda(context: Context, uri: Uri): Pair<String, String?>? {
        val numero = try {
            context.contentResolver.query(
                uri,
                arrayOf(ContactsContract.CommonDataKinds.Phone.NUMBER),
                null, null, null
            )?.use { c ->
                if (c.moveToFirst()) c.getString(0) else null
            }
        } catch (_: Exception) { null }
        if (numero.isNullOrBlank()) return null
        val nombre = try {
            val filtro = Uri.withAppendedPath(
                ContactsContract.PhoneLookup.CONTENT_FILTER_URI,
                Uri.encode(numero.trim())
            )
            context.contentResolver.query(
                filtro,
                arrayOf(ContactsContract.PhoneLookup.DISPLAY_NAME),
                null, null, null
            )?.use { c -> if (c.moveToFirst()) c.getString(0) else null }
        } catch (_: Exception) { null }
        return numero.trim() to nombre
    }
}
