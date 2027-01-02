package com.example.marionettassistant.service

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.app.NotificationCompat
import com.example.marionettassistant.R
import com.example.marionettassistant.domain.estudio.UnaAdmision
import com.example.marionettassistant.domain.vida.SegundoPlano
import com.example.marionettassistant.ui.chat.ChatActivity

/**
 * M45-r18 — el ANDROID del MODO SEGUNDO PLANO:
 *  - [EstudioSegundoPlanoNotif]: la notificación PERSISTENTE del bloque
 *    con cronómetro (setUsesChronometer) y el botón «Terminar bloque».
 *    Sin foreground service: el tiempo es real (inicio del bloque en
 *    prefs) y la notificación solo lo MUESTRA — no hay nada que
 *    matar/reiniciar, y ningún foregroundServiceType de API 34+.
 *  - [EstudioSegundoPlanoReceiver]: cierra el bloque y ANOTA los minutos
 *    aunque el proceso esté en otro estado; deja confirmación breve.
 */
object EstudioSegundoPlanoNotif {

    /** Canal una sola vez; IMPORTANCE_LOW: presente pero silencioso. */
    private fun canal(nm: NotificationManager) {
        nm.createNotificationChannel(
            NotificationChannel(
                SegundoPlano.CANAL_ID,
                "Bloque de estudio en marcha",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "El cronómetro del estudio, visible mientras usas otras apps"
            }
        )
    }

    /** La notificación persistente del bloque en marcha. */
    fun mostrar(context: Context, inicioMs: Long, minTranscurridos: Int) {
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE)
            as? NotificationManager ?: return
        canal(nm)
        val abrir = PendingIntent.getActivity(
            context, 0,
            Intent(context, ChatActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val terminar = PendingIntent.getBroadcast(
            context, 0,
            Intent(context, EstudioSegundoPlanoReceiver::class.java)
                .setAction(SegundoPlano.ACCION_TERMINAR),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        // M45-r19 — el estado se calcula AQUÍ (una sola fuente): minutos
        // anotados hoy (para el bloque N y la meta) y días al examen.
        val store = com.example.marionettassistant.data.local.EstudioUnaStore(context)
        val ahora = System.currentTimeMillis()
        val minHoy = store.minutosDe(UnaAdmision.fechaHoyISO(ahora))
        val texto = SegundoPlano.texto(
            minTranscurridos,
            minHoy,
            UnaAdmision.META_MINUTOS,
            UnaAdmision.diasRestantes(ahora),
            UnaAdmision.BLOQUES_DIA
        )
        val n = NotificationCompat.Builder(context, SegundoPlano.CANAL_ID)
            .setSmallIcon(R.drawable.ic_proactive_marionett)
            .setContentTitle(SegundoPlano.titulo())
            .setContentText(texto)
            .setStyle(NotificationCompat.BigTextStyle().bigText(texto))
            .setWhen(inicioMs)
            .setUsesChronometer(true)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setContentIntent(abrir)
            .addAction(0, "Terminar bloque", terminar)
            .build()
        nm.notify(SegundoPlano.NOTIFICACION_ID, n)
    }

    fun cancelar(context: Context) {
        (context.getSystemService(Context.NOTIFICATION_SERVICE)
            as? NotificationManager)?.cancel(SegundoPlano.NOTIFICACION_ID)
    }

    /**
     * M45-r19 — la barra pasa del bloque al DESCANSO (mismo id: la barra
     * siempre muestra la fase actual). Descartable a mano; al arrancar el
     * bloque siguiente la reemplaza [mostrar].
     */
    fun mostrarDescanso(context: Context) {
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE)
            as? NotificationManager ?: return
        canal(nm)
        val abrir = PendingIntent.getActivity(
            context, 2,
            Intent(context, ChatActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val texto = SegundoPlano.textoDescanso()
        val n = NotificationCompat.Builder(context, SegundoPlano.CANAL_ID)
            .setSmallIcon(R.drawable.ic_proactive_marionett)
            .setContentTitle(SegundoPlano.tituloDescanso())
            .setContentText(texto)
            .setStyle(NotificationCompat.BigTextStyle().bigText(texto))
            .setWhen(System.currentTimeMillis())
            .setUsesChronometer(true)
            .setOnlyAlertOnce(true)
            .setContentIntent(abrir)
            .build()
        nm.notify(SegundoPlano.NOTIFICACION_ID, n)
    }
}

/** El botón «Terminar bloque» de la notificación (y nada más). */
class EstudioSegundoPlanoReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != SegundoPlano.ACCION_TERMINAR) return
        val una = UnaAdmision
        val store = com.example.marionettassistant.data.local.EstudioUnaStore(context)
        val ahora = System.currentTimeMillis()
        val anotado = store.cerrarBloque(ahora, una.fechaHoyISO(ahora))
        EstudioSegundoPlanoNotif.cancelar(context)
        if (anotado != null && anotado > 0) {
            try {
                com.example.marionettassistant.data.local.RegistroDeAcciones(context)
                    .registrar("estudio", "cerré el bloque desde la notificación")
            } catch (_: Exception) {
                // El registro jamás rompe el cierre del bloque.
            }
            val minHoy = store.minutosDe(una.fechaHoyISO(ahora))
            val racha = una.rachaHoy(store.minutosPorDia(), ahora)
            confirmar(
                context,
                SegundoPlano.textoCierre(anotado, minHoy, una.META_MINUTOS, racha)
            )
            // M45-r19 — la barra pasa al descanso cronometrado.
            EstudioSegundoPlanoNotif.mostrarDescanso(context)
        }
    }

    /** Confirmación breve y auto-cancelable tras cerrar el bloque. */
    private fun confirmar(context: Context, texto: String) {
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE)
            as? NotificationManager ?: return
        canal(nm)
        val abrir = PendingIntent.getActivity(
            context, 1,
            Intent(context, ChatActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val n = NotificationCompat.Builder(context, SegundoPlano.CANAL_ID)
            .setSmallIcon(R.drawable.ic_proactive_marionett)
            .setContentTitle("Marionett · bloque cerrado")
            .setContentText(texto)
            .setStyle(NotificationCompat.BigTextStyle().bigText(texto))
            .setContentIntent(abrir)
            .setAutoCancel(true)
            .build()
        nm.notify(SegundoPlano.NOTIFICACION_ID + 1, n)
    }
}
