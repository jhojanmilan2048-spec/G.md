package com.example.marionettassistant.ui.chat

import android.Manifest
import android.app.DatePickerDialog
import android.app.TimePickerDialog
import android.content.pm.PackageManager
import android.os.Build
import android.text.InputFilter
import android.text.format.DateFormat
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.core.content.ContextCompat
import com.example.marionettassistant.R
import com.example.marionettassistant.service.AlarmaExacta
import com.example.marionettassistant.service.ScheduledWhatsAppMessage
import com.example.marionettassistant.service.WhatsAppAutomationPrefs
import com.example.marionettassistant.service.WhatsAppScheduledMessageInput
import com.example.marionettassistant.service.WhatsAppScheduledMessagePrefs
import com.example.marionettassistant.service.WhatsAppScheduledMessageScheduler
import com.example.marionettassistant.service.WhatsAppSendDiagnostics
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID

/**
 * Programación de WhatsApp (v1.64.30 — extraído de ChatActivity, orden
 * nowinandroid): menú, formulario con picker de agenda, lista y detalle.
 *
 * Se crea como PROPIEDAD del Activity (registra sus launchers antes de
 * onCreate). ChatActivity conserva una delegación con el mismo nombre.
 * Dependencias del Activity (se llaman vía `activity.`):
 * mostrarControlWhatsApp, isWhatsAppAccessibilityEnabled,
 * solicitarPermisoNotificaciones y formatScheduledDate (compartida con Tareas).
 */
class ProgramacionWhatsAppUi(private val activity: ChatActivity) {

    private fun mostrarMenuProgramacionWhatsApp() {
        val actions = arrayOf(
            activity.getString(R.string.whatsapp_schedule_new),
            activity.getString(R.string.whatsapp_schedule_manage)
        )
        MaterialAlertDialogBuilder(activity)
            .setTitle(R.string.whatsapp_schedule_menu_title)
            .setItems(actions) { _, index ->
                when (index) {
                    0 -> iniciarProgramacionWhatsApp()
                    1 -> mostrarMensajesProgramados()
                }
            }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    private fun iniciarProgramacionWhatsApp() {
        if (!WhatsAppAutomationPrefs.isEnabled(activity) || !activity.isWhatsAppAccessibilityEnabled()) {
            MaterialAlertDialogBuilder(activity)
                .setTitle(R.string.whatsapp_schedule_button)
                .setMessage(R.string.whatsapp_schedule_access_required)
                .setPositiveButton(R.string.whatsapp_schedule_enable_access) { _, _ ->
                    activity.mostrarControlWhatsApp()
                }
                .setNegativeButton(android.R.string.cancel, null)
                .show()
            return
        }
        if (!WhatsAppScheduledMessageScheduler.isWhatsAppInstalled(activity)) {
            Toast.makeText(activity, R.string.whatsapp_schedule_not_installed, Toast.LENGTH_LONG).show()
            return
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(activity, Manifest.permission.POST_NOTIFICATIONS) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            Toast.makeText(activity, R.string.whatsapp_schedule_notifications_required, Toast.LENGTH_LONG).show()
            activity.solicitarPermisoNotificaciones()
            return
        }
        mostrarFormularioProgramarWhatsApp()
    }

    // ── Agenda para programar WhatsApp (v1.64.7) ──────────────────────
    private var waPhoneInput: EditText? = null
    private var waTitleInput: EditText? = null
    private var contactoPendiente = false

    /** v1.64.22: pide la agenda AL ABRIR — sin ella solo hay números, sin nombres. */
    private val contactosInicioLauncher = activity.registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { concedido ->
        if (!concedido) {
            Toast.makeText(activity, R.string.contacts_permission_needed, Toast.LENGTH_LONG).show()
        }
    }

    /** v1.64.23: ubicación para clima/dónde está (se usa al abrir; sin ella, ciudad a mano). */
    private val ubicacionInicioLauncher = activity.registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { concedido ->
        if (!concedido) {
            Toast.makeText(activity, R.string.location_permission_needed, Toast.LENGTH_LONG).show()
        }
    }

    private val contactosPermisoLauncher = activity.registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { concedido ->
        if (concedido) {
            if (contactoPendiente) lanzarSelectorContacto()
        } else {
            Toast.makeText(activity, R.string.whatsapp_schedule_contact_no_permission, Toast.LENGTH_LONG).show()
        }
        contactoPendiente = false
    }

    private val contactosLauncher = activity.registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val uri = result.data?.data
        if (uri == null) return@registerForActivityResult
        val contacto = ContactosLocal.leerContactoDeAgenda(activity, uri)
        if (contacto == null) {
            Toast.makeText(activity, R.string.whatsapp_schedule_contact_failed, Toast.LENGTH_LONG).show()
            return@registerForActivityResult
        }
        val (numeroCrudo, nombre) = contacto
        val limpio = numeroCrudo.replace(Regex("[^0-9+]"), "")
        val conPais = when {
            limpio.startsWith("+") -> limpio
            limpio.startsWith("00") -> "+" + limpio.drop(2)
            else -> limpio
        }
        waPhoneInput?.setText(conPais)
        if (!nombre.isNullOrBlank()) waTitleInput?.setText(nombre)
        if (!conPais.startsWith("+") && !conPais.startsWith("00")) {
            Toast.makeText(activity, R.string.whatsapp_schedule_contact_no_country, Toast.LENGTH_LONG).show()
        } else {
            Toast.makeText(activity, R.string.whatsapp_schedule_contact_filled, Toast.LENGTH_LONG).show()
        }
    }

    private fun lanzarSelectorContacto() {
        runCatching {
            contactosLauncher.launch(
                Intent(Intent.ACTION_PICK, ContactsContract.CommonDataKinds.Phone.CONTENT_URI)
            )
        }.onFailure {
            Toast.makeText(activity, R.string.whatsapp_schedule_contact_failed, Toast.LENGTH_LONG).show()
        }
    }

    private fun mostrarFormularioProgramarWhatsApp() {
        val density = activity.resources.displayMetrics.density
        fun dp(v: Int) = (v * density).toInt()
        val phoneInput = EditText(activity).apply {
            hint = activity.getString(R.string.whatsapp_schedule_phone_hint)
            inputType = android.text.InputType.TYPE_CLASS_PHONE
            setText("+51 ")
            filters = arrayOf(InputFilter.LengthFilter(25))
        }
        val chatTitleInput = EditText(activity).apply {
            hint = activity.getString(R.string.whatsapp_schedule_chat_title_hint)
            inputType = android.text.InputType.TYPE_CLASS_TEXT or
                android.text.InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
            filters = arrayOf(InputFilter.LengthFilter(WhatsAppScheduledMessageInput.MAX_CHAT_TITLE_CHARS))
        }
        val messageInput = EditText(activity).apply {
            hint = activity.getString(R.string.whatsapp_schedule_message_hint)
            inputType = android.text.InputType.TYPE_CLASS_TEXT or
                android.text.InputType.TYPE_TEXT_FLAG_MULTI_LINE or
                android.text.InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
            minLines = 3
            maxLines = 5
            filters = arrayOf(InputFilter.LengthFilter(WhatsAppScheduledMessagePrefs.MAX_MESSAGE_CHARS))
        }
        val scheduledAt = Calendar.getInstance().apply {
            add(Calendar.MINUTE, 5)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        val scheduleLabel = TextView(activity).apply {
            textSize = 15f
            setTextColor(activity.getColor(R.color.marionett_gold))
            typeface = android.graphics.Typeface.DEFAULT_BOLD
        }
        // Botón contornado con el oro de la app (antes gris material genérico).
        fun botónContornado(texto: Int) = MaterialButton(activity).apply {
            setText(texto)
            isAllCaps = false
            setTextColor(activity.getColor(R.color.marionett_gold))
            strokeColor = android.content.res.ColorStateList.valueOf(activity.getColor(R.color.marionett_border))
            strokeWidth = dp(1)
            backgroundTintList =
                android.content.res.ColorStateList.valueOf(android.graphics.Color.TRANSPARENT)
        }
        val dateButton = botónContornado(R.string.whatsapp_schedule_date_button)
        val timeButton = botónContornado(R.string.whatsapp_schedule_time_button)
        val contactButton = Button(activity).apply {
            setText(R.string.whatsapp_schedule_pick_contact)
            isAllCaps = false
            setTextColor(activity.getColor(R.color.marionett_gold))
            backgroundTintList =
                android.content.res.ColorStateList.valueOf(android.graphics.Color.TRANSPARENT)
        }

        fun updateScheduleLabel() {
            scheduleLabel.text = SimpleDateFormat("EEE d MMM yyyy · HH:mm", Locale.getDefault())
                .format(Date(scheduledAt.timeInMillis))
        }
        updateScheduleLabel()

        dateButton.setOnClickListener {
            DatePickerDialog(
                activity,
                { _, year, month, day ->
                    scheduledAt.set(Calendar.YEAR, year)
                    scheduledAt.set(Calendar.MONTH, month)
                    scheduledAt.set(Calendar.DAY_OF_MONTH, day)
                    updateScheduleLabel()
                },
                scheduledAt.get(Calendar.YEAR),
                scheduledAt.get(Calendar.MONTH),
                scheduledAt.get(Calendar.DAY_OF_MONTH)
            ).apply {
                datePicker.minDate = Calendar.getInstance().apply {
                    set(Calendar.HOUR_OF_DAY, 0)
                    set(Calendar.MINUTE, 0)
                    set(Calendar.SECOND, 0)
                    set(Calendar.MILLISECOND, 0)
                }.timeInMillis
            }.show()
        }
        timeButton.setOnClickListener {
            TimePickerDialog(
                activity,
                { _, hour, minute ->
                    scheduledAt.set(Calendar.HOUR_OF_DAY, hour)
                    scheduledAt.set(Calendar.MINUTE, minute)
                    scheduledAt.set(Calendar.SECOND, 0)
                    scheduledAt.set(Calendar.MILLISECOND, 0)
                    updateScheduleLabel()
                },
                scheduledAt.get(Calendar.HOUR_OF_DAY),
                scheduledAt.get(Calendar.MINUTE),
                DateFormat.is24HourFormat(activity)
            ).show()
        }

        // Aviso corto arriba y el texto completo a un toque: antes el párrafo
        // largo venía siempre y tapaba el formulario.
        val notaCorta = TextView(activity).apply {
            text = activity.getString(R.string.whatsapp_schedule_short_note)
            textSize = 13f
            setTextColor(activity.getColor(R.color.marionett_muted))
        }
        val detallesTexto = TextView(activity).apply {
            text = activity.getString(R.string.whatsapp_schedule_instructions)
            textSize = 13f
            setTextColor(activity.getColor(R.color.marionett_muted))
            visibility = View.GONE
        }
        val detallesBoton = TextView(activity).apply {
            text = activity.getString(R.string.whatsapp_schedule_more_details)
            textSize = 13f
            setTextColor(activity.getColor(R.color.marionett_gold))
            setOnClickListener {
                val abierto = detallesTexto.visibility == View.VISIBLE
                detallesTexto.visibility = if (abierto) View.GONE else View.VISIBLE
                text = activity.getString(
                    if (abierto) R.string.whatsapp_schedule_more_details
                    else R.string.whatsapp_schedule_hide_details
                )
            }
        }
        val form = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            val padding = dp(20)
            setPadding(padding, dp(4), padding, 0)
            fun addField(view: View, margen: Int = 8) {
                addView(view, LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT
                ).apply { bottomMargin = dp(margen) })
            }
            fun seccion(texto: Int) {
                addView(TextView(activity).apply {
                    text = activity.getString(texto)
                    textSize = 11f
                    letterSpacing = 0.08f
                    setTextColor(activity.getColor(R.color.marionett_gold_soft))
                    typeface = android.graphics.Typeface.DEFAULT_BOLD
                    setPadding(0, dp(10), 0, dp(2))
                }, LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT
                ))
            }
            addField(notaCorta, 0)
            addField(detallesBoton, 2)
            addField(detallesTexto, 4)
            seccion(R.string.whatsapp_schedule_section_destino)
            addField(phoneInput)
            addField(contactButton)
            addField(chatTitleInput)
            seccion(R.string.whatsapp_schedule_section_mensaje)
            addField(messageInput)
            seccion(R.string.whatsapp_schedule_section_cuando)
            addField(scheduleLabel, 4)
            addView(LinearLayout(activity).apply {
                orientation = LinearLayout.HORIZONTAL
                addView(dateButton, LinearLayout.LayoutParams(
                    0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f
                ).apply { rightMargin = dp(4) })
                addView(timeButton, LinearLayout.LayoutParams(
                    0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f
                ).apply { leftMargin = dp(4) })
            }, LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(8) })
        }

        contactButton.setOnClickListener {
            if (ContextCompat.checkSelfPermission(activity, Manifest.permission.READ_CONTACTS) ==
                PackageManager.PERMISSION_GRANTED
            ) {
                lanzarSelectorContacto()
            } else {
                contactoPendiente = true
                contactosPermisoLauncher.launch(Manifest.permission.READ_CONTACTS)
            }
        }
        waPhoneInput = phoneInput
        waTitleInput = chatTitleInput
        // v1.64.22: si el número existe en tu agenda, el TÍTULO se rellena solo
        // (aunque el número se teclee o se pegue). El título que escribas tú se respeta.
        var tituloAuto: String? = null
        val buscarTituloRunnable = Runnable {
            if (waTitleInput == null) return@Runnable
            val actual = chatTitleInput.text?.toString()?.trim().orEmpty()
            if (actual.isNotEmpty() && actual != tituloAuto) return@Runnable
            val nombre = ContactosLocal.nombreDeNumero(activity, phoneInput.text?.toString().orEmpty())
                ?: return@Runnable
            tituloAuto = nombre
            chatTitleInput.setText(nombre)
        }
        phoneInput.addTextChangedListener(object : android.text.TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
            override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
            override fun afterTextChanged(s: android.text.Editable?) {
                phoneInput.removeCallbacks(buscarTituloRunnable)
                val digitos = s?.toString()?.count { it.isDigit() } ?: 0
                if (digitos >= 7) phoneInput.postDelayed(buscarTituloRunnable, 500)
            }
        })

        val dialog = MaterialAlertDialogBuilder(activity)
            .setTitle(R.string.whatsapp_schedule_dialog_title)
            .setView(form)
            .setPositiveButton(R.string.whatsapp_schedule_confirm, null)
            .setNegativeButton(android.R.string.cancel, null)
            .create()
        dialog.setOnDismissListener {
            waPhoneInput = null
            waTitleInput = null
        }
        dialog.setOnShowListener {
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                val phone = WhatsAppScheduledMessageInput.normalizePhoneNumber(
                    phoneInput.text?.toString().orEmpty()
                )
                if (phone == null) {
                    phoneInput.error = activity.getString(R.string.whatsapp_schedule_invalid_phone)
                    return@setOnClickListener
                }
                var expectedTitle = WhatsAppScheduledMessageInput.normalizeChatTitle(
                    chatTitleInput.text?.toString().orEmpty()
                )
                if (expectedTitle == null) {
                    // Título vacío: si el número está en la agenda, su nombre lo sabe ella.
                    val auto = ContactosLocal.nombreDeNumero(activity, phone)
                    if (auto != null) {
                        chatTitleInput.setText(auto)
                        expectedTitle = WhatsAppScheduledMessageInput.normalizeChatTitle(auto)
                    }
                }
                if (expectedTitle == null) {
                    chatTitleInput.error = activity.getString(R.string.whatsapp_schedule_invalid_title)
                    return@setOnClickListener
                }
                val text = WhatsAppScheduledMessageInput.normalizeMessage(
                    messageInput.text?.toString().orEmpty()
                )
                if (text == null) {
                    messageInput.error = activity.getString(R.string.whatsapp_schedule_invalid_message)
                    return@setOnClickListener
                }
                val now = System.currentTimeMillis()
                if (!WhatsAppScheduledMessageInput.isTimeValid(scheduledAt.timeInMillis, now)) {
                    Toast.makeText(activity, R.string.whatsapp_schedule_invalid_time, Toast.LENGTH_LONG).show()
                    return@setOnClickListener
                }
                val record = ScheduledWhatsAppMessage(
                    id = UUID.randomUUID().toString(),
                    phoneNumber = phone,
                    expectedChatTitle = expectedTitle,
                    messageText = text,
                    scheduledAtMillis = scheduledAt.timeInMillis,
                    createdAtMillis = now
                )
                dialog.dismiss()
                activity.lifecycleScope.launch {
                    val scheduled = withContext(Dispatchers.IO) {
                        WhatsAppScheduledMessageScheduler.schedule(applicationContext, record)
                    }
                    if (scheduled) {
                        com.example.marionettassistant.data.local.DiarioStore.agregar(
                            activity, "whatsapp", "Programó un mensaje de WhatsApp"
                        )
                        Toast.makeText(activity, R.string.whatsapp_schedule_created, Toast.LENGTH_LONG).show()
                        AlarmaExacta.avisarSiNoPuede(activity)
                    } else {
                        val activeCount = WhatsAppScheduledMessagePrefs.getAll(activity)
                            .count { it.status in setOf(
                                WhatsAppScheduledMessagePrefs.STATUS_PENDING,
                                WhatsAppScheduledMessagePrefs.STATUS_DUE,
                                WhatsAppScheduledMessagePrefs.STATUS_SENDING,
                                WhatsAppScheduledMessagePrefs.STATUS_NEEDS_ATTENTION
                            ) }
                        val error = if (activeCount >= WhatsAppScheduledMessagePrefs.MAX_ACTIVE_SCHEDULES) {
                            R.string.whatsapp_schedule_limit
                        } else R.string.whatsapp_schedule_error
                        Toast.makeText(activity, error, Toast.LENGTH_LONG).show()
                    }
                }
            }
        }
        dialog.show()
    }

    private fun mostrarMensajesProgramados() {
        val allMessages = WhatsAppScheduledMessagePrefs.getAll(activity)
            .filter { it.status != WhatsAppScheduledMessagePrefs.STATUS_CANCELLED }
        val activeStatuses = setOf(
            WhatsAppScheduledMessagePrefs.STATUS_PENDING,
            WhatsAppScheduledMessagePrefs.STATUS_DUE,
            WhatsAppScheduledMessagePrefs.STATUS_SENDING,
            WhatsAppScheduledMessagePrefs.STATUS_NEEDS_ATTENTION
        )
        val messages = allMessages.filter { it.status in activeStatuses }
            .sortedBy { it.scheduledAtMillis }
            .take(20) + allMessages.filterNot { it.status in activeStatuses }
            .sortedByDescending { it.scheduledAtMillis }
            .take((20 - allMessages.count { it.status in activeStatuses }).coerceAtLeast(0))
        if (messages.isEmpty()) {
            MaterialAlertDialogBuilder(activity)
                .setTitle(R.string.whatsapp_schedule_menu_title)
                .setMessage(R.string.whatsapp_schedule_empty)
                .setPositiveButton(android.R.string.ok, null)
                .show()
            return
        }
        // Lista con tarjetas: título + hora dorada arriba, vista previa y estado
        // de color con el número al lado (antes: filas de texto plano sin jerarquía).
        val density = activity.resources.displayMetrics.density
        fun dp(v: Int) = (v * density).toInt()
        val lista = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(4), dp(20), dp(4))
        }
        val ripple = activity.obtainStyledAttributes(intArrayOf(android.R.attr.selectableItemBackground))
            .getResourceId(0, 0)
        messages.forEachIndexed { index, message ->
            val (estadoTexto, estadoColor) = estadoYColor(message.status)
            val fila = LinearLayout(activity).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(0, dp(10), 0, dp(10))
                setBackgroundResource(ripple)
                isClickable = true
                isFocusable = true
                setOnClickListener { mostrarDetalleMensajeProgramado(message) }
            }
            val cabecera = LinearLayout(activity).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
            }
            val titulo = TextView(activity).apply {
                text = message.expectedChatTitle
                textSize = 15f
                setTextColor(activity.getColor(R.color.marionett_text))
                typeface = android.graphics.Typeface.DEFAULT_BOLD
                maxLines = 1
                ellipsize = android.text.TextUtils.TruncateAt.END
            }
            val hora = TextView(activity).apply {
                text = activity.formatScheduledDate(message.scheduledAtMillis)
                textSize = 12f
                setTextColor(activity.getColor(R.color.marionett_gold))
                setPadding(dp(8), 0, 0, 0)
            }
            cabecera.addView(titulo, LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f
            ))
            cabecera.addView(hora, LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT
            ))
            val vistaPrevia = TextView(activity).apply {
                text = message.messageText
                textSize = 13f
                setTextColor(activity.getColor(R.color.marionett_muted))
                maxLines = 1
                ellipsize = android.text.TextUtils.TruncateAt.END
            }
            val pie = LinearLayout(activity).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
            }
            val estado = TextView(activity).apply {
                text = estadoTexto
                textSize = 12f
                setTextColor(activity.getColor(estadoColor))
                typeface = android.graphics.Typeface.DEFAULT_BOLD
            }
            val numero = TextView(activity).apply {
                text = message.phoneNumber
                textSize = 12f
                setTextColor(activity.getColor(R.color.marionett_muted))
                maxLines = 1
                ellipsize = android.text.TextUtils.TruncateAt.END
            }
            pie.addView(estado, LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f
            ))
            pie.addView(numero, LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 0.6f
            ).apply { gravity = Gravity.END })
            val contenido = LinearLayout(activity).apply {
                orientation = LinearLayout.VERTICAL
                addView(cabecera, LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
                ))
                addView(vistaPrevia, LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
                ).apply { topMargin = dp(2) })
                addView(pie, LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
                ).apply { topMargin = dp(4) })
            }
            fila.addView(contenido, LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
            ))
            lista.addView(fila, LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
            ))
            if (index < messages.lastIndex) {
                lista.addView(View(activity).apply {
                    setBackgroundColor(activity.getColor(R.color.marionett_border))
                }, LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, dp(1)
                ))
            }
        }
        MaterialAlertDialogBuilder(activity)
            .setTitle(R.string.whatsapp_schedule_menu_title)
            .setView(lista)
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    /** Texto y color del estado; lo comparten la lista y el detalle. */
    private fun estadoYColor(status: String): Pair<String, Int> = when (status) {
        WhatsAppScheduledMessagePrefs.STATUS_PENDING ->
            activity.getString(R.string.whatsapp_schedule_status_pending) to R.color.marionett_muted
        WhatsAppScheduledMessagePrefs.STATUS_DUE ->
            activity.getString(R.string.whatsapp_schedule_status_due) to R.color.marionett_gold
        WhatsAppScheduledMessagePrefs.STATUS_SENDING ->
            activity.getString(R.string.whatsapp_schedule_status_sending) to R.color.marionett_gold
        WhatsAppScheduledMessagePrefs.STATUS_SENT ->
            activity.getString(R.string.whatsapp_schedule_status_sent) to R.color.marionett_success
        WhatsAppScheduledMessagePrefs.STATUS_CANCELLED ->
            activity.getString(R.string.whatsapp_schedule_status_cancelled) to R.color.marionett_muted
        else ->
            activity.getString(R.string.whatsapp_schedule_status_attention) to R.color.marionett_error
    }

    private fun mostrarDetalleMensajeProgramado(message: ScheduledWhatsAppMessage) {
        val status = estadoYColor(message.status).first
        val diagnostico = descripcionEtapa(message.stage)
        val details = buildString {
            append(activity.formatScheduledDate(message.scheduledAtMillis))
            append("\n+").append(message.phoneNumber)
            append("\n").append(message.expectedChatTitle)
            append("\n\n").append(message.messageText)
            append("\n\n").append(status)
            if (diagnostico != null) {
                append("\n").append(activity.getString(R.string.whatsapp_schedule_diagnostic))
                append(" ").append(diagnostico)
            }
        }
        val canCancel = message.status in setOf(
            WhatsAppScheduledMessagePrefs.STATUS_PENDING,
            WhatsAppScheduledMessagePrefs.STATUS_DUE,
            WhatsAppScheduledMessagePrefs.STATUS_NEEDS_ATTENTION
        )
        val builder = MaterialAlertDialogBuilder(activity)
            .setTitle(message.expectedChatTitle)
            .setMessage(details)
            .setNegativeButton(android.R.string.cancel, null)
        if (canCancel) {
            builder.setPositiveButton(R.string.whatsapp_schedule_cancel_confirm) { _, _ ->
                val cancelled = WhatsAppScheduledMessageScheduler.cancel(activity, message.id)
                Toast.makeText(
                    activity,
                    if (cancelled) R.string.whatsapp_schedule_cancelled else R.string.whatsapp_schedule_cancel_failed,
                    Toast.LENGTH_LONG
                ).show()
            }
        } else {
            builder.setPositiveButton(android.R.string.ok, null)
        }
        builder.show()
    }

    /** Traduce el código de etapa guardado a una explicación breve, sin datos privados. */
    private fun descripcionEtapa(stage: String?): String? = when (stage) {
        WhatsAppSendDiagnostics.WORKER_STARTED -> activity.getString(R.string.whatsapp_stage_worker_started)
        WhatsAppSendDiagnostics.WA_OPEN_REQUESTED -> activity.getString(R.string.whatsapp_stage_wa_open_requested)
        WhatsAppSendDiagnostics.SERVICE_CLAIMED -> activity.getString(R.string.whatsapp_stage_service_claimed)
        WhatsAppSendDiagnostics.ROOT_FOUND -> activity.getString(R.string.whatsapp_stage_root_found)
        WhatsAppSendDiagnostics.TITLE_OK -> activity.getString(R.string.whatsapp_stage_title_ok)
        WhatsAppSendDiagnostics.TEXT_OK -> activity.getString(R.string.whatsapp_stage_text_ok)
        WhatsAppSendDiagnostics.SEND_FOUND -> activity.getString(R.string.whatsapp_stage_send_found)
        WhatsAppSendDiagnostics.CLICK_OK -> activity.getString(R.string.whatsapp_stage_click_ok)
        WhatsAppSendDiagnostics.SCREEN_OFF -> activity.getString(R.string.whatsapp_stage_screen_off)
        WhatsAppSendDiagnostics.KEYGUARD_LOCKED -> activity.getString(R.string.whatsapp_stage_keyguard_locked)
        WhatsAppSendDiagnostics.ACCESSIBILITY_OFF -> activity.getString(R.string.whatsapp_stage_accessibility_off)
        WhatsAppSendDiagnostics.WHATSAPP_MISSING -> activity.getString(R.string.whatsapp_stage_whatsapp_missing)
        WhatsAppSendDiagnostics.SERVICE_TIMEOUT -> activity.getString(R.string.whatsapp_stage_service_timeout)
        WhatsAppSendDiagnostics.TITLE_MISMATCH -> activity.getString(R.string.whatsapp_stage_title_mismatch)
        WhatsAppSendDiagnostics.TEXT_MISMATCH -> activity.getString(R.string.whatsapp_stage_text_mismatch)
        WhatsAppSendDiagnostics.SEND_NOT_FOUND -> activity.getString(R.string.whatsapp_stage_send_not_found)
        WhatsAppSendDiagnostics.CLICK_FAILED -> activity.getString(R.string.whatsapp_stage_click_failed)
        WhatsAppSendDiagnostics.WA_OPEN_FAILED -> activity.getString(R.string.whatsapp_stage_wa_open_failed)
        WhatsAppSendDiagnostics.CANCELLED -> activity.getString(R.string.whatsapp_stage_cancelled)
        else -> null
    }
}
