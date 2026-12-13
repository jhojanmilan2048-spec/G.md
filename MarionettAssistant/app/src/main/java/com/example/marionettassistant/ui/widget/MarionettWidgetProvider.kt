package com.example.marionettassistant.ui.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.view.View
import android.widget.RemoteViews
import com.example.marionettassistant.AppDatabase
import com.example.marionettassistant.R
import com.example.marionettassistant.data.local.AvisosStore
import com.example.marionettassistant.data.local.MemoriaAfectiva
import com.example.marionettassistant.domain.afecto.WidgetEstado
import com.example.marionettassistant.ui.chat.ChatActivity
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import java.util.Calendar

/**
 * M22 — WIDGET de pantalla de inicio: su estado glanceable (emoji +
 * frase) + el último aviso proactivo de hoy, sin abrir la app.
 *
 * Ciencia (NN/g): superficie glanceable = estar donde él está; el aviso
 * vive en el widget Y en la lock screen (misma información, sin ruido
 * extra). Periodicidad del sistema + actualizaciones explícitas cuando
 * cambia su paciencia o sale un aviso.
 */
class MarionettWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(
        context: Context,
        manager: AppWidgetManager,
        ids: IntArray
    ) {
        ids.forEach { id -> pintar(context, manager, id) }
    }

    companion object {
        private val alcance = CoroutineScope(SupervisorJob() + Dispatchers.IO)

        /** Refresca todos los widgets colocados (si no hay ninguno, no hace nada). */
        fun actualizar(context: Context) {
            val app = context.applicationContext
            val manager = AppWidgetManager.getInstance(app) ?: return
            val ids = manager.getAppWidgetIds(
                ComponentName(app, MarionettWidgetProvider::class.java)
            )
            if (ids.isEmpty()) return
            ids.forEach { id -> pintar(app, manager, id) }
        }

        private fun pintar(context: Context, manager: AppWidgetManager, id: Int) {
            val animo = try {
                MemoriaAfectiva(context).leer()
            } catch (_: Exception) {
                0.5f
            }
            val hora = Calendar.getInstance().get(Calendar.HOUR_OF_DAY)
            val aviso = AvisosStore.avisoWidgetHoy(context)
            val views = RemoteViews(context.packageName, R.layout.widget_marionett)
            // La paciencia vive en Room (fuente de verdad): se lee en IO y
            // el widget se pinta al terminar — nunca en el hilo principal.
            alcance.launch {
                val paciencia = try {
                    AppDatabase.getDatabase(context).conversationDao()
                        .getPatienceLevel() ?: 100
                } catch (_: Exception) {
                    100
                }
                val vista = WidgetEstado.vista(animo, paciencia, hora, aviso)
                val acento = try {
                    android.graphics.Color.parseColor(vista.acento)
                } catch (_: Exception) {
                    android.graphics.Color.rgb(200, 208, 224)
                }
                // M25 — widget rico: titular del estado, color de acento
                // en la barra y en la frase, y el aviso si hay.
                views.setTextViewText(R.id.widget_titulo, vista.titulo)
                views.setTextViewText(R.id.widget_frase, vista.frase)
                views.setTextColor(R.id.widget_frase, acento)
                // RemoteViews NO tiene setBackgroundColor (y
                // setViewBackgroundColor es API31; minSdk26): setInt
                // invoca el método por reflexión — funciona siempre.
                views.setInt(R.id.widget_barra, "setBackgroundColor", acento)
                if (vista.aviso == null) {
                    views.setViewVisibility(R.id.widget_aviso, View.GONE)
                } else {
                    views.setViewVisibility(R.id.widget_aviso, View.VISIBLE)
                    views.setTextViewText(R.id.widget_aviso, vista.aviso)
                }
                val abrir = PendingIntent.getActivity(
                    context, 0,
                    Intent(context, ChatActivity::class.java),
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                views.setOnClickPendingIntent(R.id.widget_raiz, abrir)
                manager.updateAppWidget(id, views)
            }
        }
    }
}
