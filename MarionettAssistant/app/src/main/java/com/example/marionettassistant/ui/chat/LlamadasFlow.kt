package com.example.marionettassistant.ui.chat

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.ContactsContract
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import androidx.core.content.ContextCompat
import com.example.marionettassistant.R
import com.example.marionettassistant.data.contactos.ContactosLocal
import com.example.marionettassistant.service.WhatsAppAccessibilityService
import java.util.Locale

/**
 * Flujo de LLAMADAS (v1.64.29 — extraído de ChatActivity, orden nowinandroid):
 * picker de agenda, confirmación, marcado (CALL_PHONE → fallback al marcador)
 * y contestación automática.
 *
 * Se crea como PROPIEDAD del Activity para registrar los launchers antes de
 * onCreate. ChatActivity delega tres puntos con los mismos nombres (menú y
 * pipeline de envío no cambian).
 */
class LlamadasFlow(private val activity: ChatActivity) {

    /** (nombre, número) esperando el permiso CALL_PHONE. */
    private var llamadaPendiente: Pair<String, String>? = null
    /** Eligiendo contacto desde Herramientas. */
    private var agendaPendienteDeLlamada = false
    /** Nombre pedido por voz/texto esperando permiso de contactos. */
    private var nombreLlamadaVoz: String? = null

    private val permisoLlamadaLauncher = activity.registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { concedido ->
        val pendiente = llamadaPendiente
        llamadaPendiente = null
        if (pendiente != null) marcarDirecto(pendiente.first, pendiente.second, concedido)
    }

    private val permisoAgendaLlamadaLauncher = activity.registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { concedido ->
        if (!concedido) {
            agendaPendienteDeLlamada = false
            nombreLlamadaVoz = null
            Toast.makeText(activity, R.string.call_contacts_needed, Toast.LENGTH_LONG).show()
            return@registerForActivityResult
        }
        val voz = nombreLlamadaVoz
        nombreLlamadaVoz = null
        when {
            voz != null -> resolverContacto(voz)
            agendaPendienteDeLlamada -> {
                agendaPendienteDeLlamada = false
                elegirContactoParaLlamar()
            }
        }
    }

    private val contactoLlamadaLauncher = activity.registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { resultado ->
        val uri = resultado.data?.data
        if (uri == null) return@registerForActivityResult
        val contacto = ContactosLocal.leerContactoDeAgenda(activity, uri)
        if (contacto == null) {
            Toast.makeText(activity, R.string.call_contact_unreadable, Toast.LENGTH_LONG).show()
            return@registerForActivityResult
        }
        dialogarLlamada(contacto.second ?: contacto.first, contacto.first)
    }

    /** Herramientas → Llamar a un contacto. */
    fun pedirLlamarAContacto() {
        if (ContextCompat.checkSelfPermission(activity, Manifest.permission.READ_CONTACTS) ==
            PackageManager.PERMISSION_GRANTED
        ) {
            elegirContactoParaLlamar()
        } else {
            agendaPendienteDeLlamada = true
            permisoAgendaLlamadaLauncher.launch(Manifest.permission.READ_CONTACTS)
        }
    }

    private fun elegirContactoParaLlamar() {
        runCatching {
            contactoLlamadaLauncher.launch(
                Intent(Intent.ACTION_PICK, ContactsContract.CommonDataKinds.Phone.CONTENT_URI)
            )
        }.onFailure {
            Toast.makeText(activity, R.string.call_contact_unreadable, Toast.LENGTH_LONG).show()
        }
    }

    private fun dialogarLlamada(nombre: String, numero: String) {
        // Si solo hay número (marcado a mano o por voz), buscar el título real.
        val titulo = if (nombre == numero || nombre.count { it.isDigit() } >= 6) {
            ContactosLocal.nombreDeNumero(activity, numero) ?: nombre
        } else {
            nombre
        }
        MaterialAlertDialogBuilder(activity)
            .setTitle(R.string.call_confirm_title)
            .setMessage(activity.getString(R.string.call_confirm_message, titulo, numero))
            .setPositiveButton(R.string.call_confirm_yes) { _, _ ->
                ejecutarLlamada(titulo, numero)
            }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    /** Pide CALL_PHONE si hace falta; con él marca directo, sin él abre el marcador. */
    private fun ejecutarLlamada(nombre: String, numero: String) {
        val limpio = numero.replace(Regex("[^+0-9]"), "")
        if (limpio.length < 6) {
            Toast.makeText(activity, R.string.call_invalid_number, Toast.LENGTH_LONG).show()
            return
        }
        val concedido = ContextCompat.checkSelfPermission(activity, Manifest.permission.CALL_PHONE) ==
            PackageManager.PERMISSION_GRANTED
        if (concedido) {
            marcarDirecto(nombre, limpio, true)
        } else {
            llamadaPendiente = nombre to limpio
            permisoLlamadaLauncher.launch(Manifest.permission.CALL_PHONE)
        }
    }

    /** ACTION_CALL verificado en AOSP; sin permiso → ACTION_DIAL (marcador). */
    private fun marcarDirecto(nombre: String, limpio: String, directa: Boolean) {
        val accion = if (directa) Intent.ACTION_CALL else Intent.ACTION_DIAL
        try {
            activity.startActivity(Intent(accion, Uri.parse("tel:$limpio")))
            com.example.marionettassistant.data.local.DiarioStore.agregar(
                activity, "llamada",
                if (directa) "Llamó a $nombre" else "Marcó el número de $nombre"
            )
        } catch (_: Exception) {
            Toast.makeText(activity, R.string.call_failed, Toast.LENGTH_LONG).show()
        }
    }

    /** «llama a mamá» / «contesta la llamada» — devuelve true si lo tomó. */
    fun intentarLlamadaPorTexto(texto: String): Boolean {
        val t = texto.trim().lowercase(Locale.ROOT)
        if ((t.contains("contesta") || t.contains("contestar")) && t.contains("llamad")) {
            val contesto = WhatsAppAccessibilityService.instancia
                ?.intentarContestar(forzar = true) ?: false
            Toast.makeText(
                activity,
                if (contesto) R.string.call_answered else R.string.call_no_incoming,
                Toast.LENGTH_SHORT
            ).show()
            return true
        }
        val m = Regex("\\b(?:llama|llamar|marca|marcar)\\s+(?:al|a la|a)\\s+(.{2,60})$")
            .find(t) ?: return false
        val nombre = m.groupValues[1].trim().trimEnd('.', ',', '!', '?')
        if (nombre.isEmpty()) return false
        if (nombre.any { it.isDigit() }) {
            dialogarLlamada(nombre, nombre)
            return true
        }
        if (ContextCompat.checkSelfPermission(activity, Manifest.permission.READ_CONTACTS) ==
            PackageManager.PERMISSION_GRANTED
        ) {
            resolverContacto(nombre)
        } else {
            nombreLlamadaVoz = nombre
            permisoAgendaLlamadaLauncher.launch(Manifest.permission.READ_CONTACTS)
        }
        return true
    }

    /** Busca por nombre en la agenda (LIKE) y confirma antes de marcar. */
    private fun resolverContacto(nombre: String) {
        val proyeccion = arrayOf(
            ContactsContract.CommonDataKinds.Phone.NUMBER,
            ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME
        )
        val cursor = try {
            activity.contentResolver.query(
                ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                proyeccion,
                ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME + " LIKE ?",
                arrayOf("%$nombre%"),
                null
            )
        } catch (_: Exception) { null }
        cursor?.use { c ->
            if (c.moveToFirst()) {
                dialogarLlamada(c.getString(1) ?: nombre, c.getString(0))
                return
            }
        }
        Toast.makeText(activity, R.string.call_no_match, Toast.LENGTH_LONG).show()
    }

    /** Herramientas → Contestar llamadas (automático). */
    fun alternarContestarLlamadas() {
        val prefs = activity.getSharedPreferences("MarionettLlamadas", Context.MODE_PRIVATE)
        val activado = !prefs.getBoolean("contestar_activo", false)
        if (activado && WhatsAppAccessibilityService.instancia == null) {
            Toast.makeText(activity, R.string.call_need_accessibility, Toast.LENGTH_LONG).show()
            activity.abrirAjustesAccesibilidad()
            return
        }
        prefs.edit().putBoolean("contestar_activo", activado).apply()
        Toast.makeText(
            activity,
            if (activado) R.string.call_answer_on else R.string.call_answer_off,
            Toast.LENGTH_SHORT
        ).show()
        com.example.marionettassistant.data.local.DiarioStore.agregar(
            activity, "llamada",
            if (activado) "Activó el contestar llamadas" else "Apagó el contestar llamadas"
        )
    }
}
