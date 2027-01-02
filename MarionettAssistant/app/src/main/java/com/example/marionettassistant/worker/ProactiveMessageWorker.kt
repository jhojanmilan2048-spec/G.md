package com.example.marionettassistant.worker

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.Manifest
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import androidx.work.*
import com.example.marionettassistant.AppDatabase
import com.example.marionettassistant.R
import kotlinx.coroutines.CancellationException
import com.example.marionettassistant.domain.model.PatienceLevel
import com.example.marionettassistant.domain.vida.ContenidoProactivo
import com.example.marionettassistant.ui.chat.ChatActivity
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.util.concurrent.TimeUnit

private fun intervaloMinutos(nivel: PatienceLevel): Long = when (nivel) {
    PatienceLevel.PATIENT      -> 30L
    PatienceLevel.ANNOYED      -> 15L
    PatienceLevel.ANGRY        -> 15L
    PatienceLevel.TSUNDERE_MAX -> 15L // WorkManager mínimo es 15 min
}

/**
 * ProactiveMessageWorker.kt
 * ─────────────────────────────────────────────────────────────────────────────
 * Worker que envía notificaciones proactivas según:
 *   1. Tiempo transcurrido desde la última interacción (Room).
 *   2. Nivel de paciencia actual (Room conversation_metadata).
 *
 * Lógica combinada:
 *   - PATIENT     (≥30 min)   → notifica si paciencia > 50
 *   - ANNOYED     (≥2 horas)  → notifica siempre
 *   - ANGRY       (≥6 horas)  → notifica con prioridad alta
 *   - TSUNDERE_MAX(≥24 horas) → notifica con prioridad máxima
 *
 * Frecuencia adaptativa:
 *   - PATIENT     → cada 30 minutos
 *   - ANNOYED     → cada 15 minutos
 *   - ANGRY       → cada 15 minutos
 *   - TSUNDERE_MAX→ cada 15 minutos (mínimo de WorkManager)
 */
class ProactiveMessageWorker(
    private val context: Context,
    workerParams: WorkerParameters
) : CoroutineWorker(context, workerParams) {

    companion object {
        const val CHANNEL_ID      = "marionett_proactive"
        const val CHANNEL_NAME    = "Marionett te habla"
        const val NOTIFICATION_ID = 1001
        const val WORK_NAME       = "marionett_proactive_work"

        // A17 — memoria antispam de la iniciativa vital.
        private const val PREFS_VIDA = "vida_iniciativa_prefs"
        private const val CLAVE_AVISO_URGENTE = "aviso_bateria_urgente_ms"
        private const val CLAVE_AVISO_BAJA = "aviso_bateria_baja_ms"
        private const val CLAVE_AVISO_MANOS = "aviso_manos_ms"
        private const val CLAVE_MANOS_LISTAS = "manos_listas_alguna_vez"

        // M16 G12 — memoria antispam del CONTENIDO proactivo.
        private const val PREFS_CONTENIDO = "contenido_proactivo_prefs"
        private const val CLAVE_C_HECHO = "contenido_hecho_ms"
        private const val CLAVE_C_FECHA = "contenido_fecha_ms"
        private const val CLAVE_C_AUSENCIA = "contenido_ausencia_ms"
        private const val CLAVE_C_PLAN = "contenido_plan_ms"
        private const val CLAVE_C_CLAVE = "contenido_ultima_clave"
        private const val CLAVE_C_CLAVE_MS = "contenido_ultima_clave_ms"
        // M20: aviso preparado en la noche para el amanecer.
        private const val CLAVE_C_PEND_MS = "contenido_pend_ms"
        private const val CLAVE_C_PEND_TIPO = "contenido_pend_tipo"
        private const val CLAVE_C_PEND_MENSAJE = "contenido_pend_mensaje"
        private const val CLAVE_C_PEND_CLAVE = "contenido_pend_clave"
        // M45-r17 — memoria antispam del empujón de la MISIÓN (6 h mínimo).
        private const val CLAVE_MISION_MS = "mision_ms"
        // M45-r19 — el aviso de BLOQUE OLVIDADO es máximo UNO por día.
        private const val CLAVE_OLVIDO_DIA = "bloque_olvido_dia"

        // ── Claves de InputData ───────────────────────────────────────
        private const val KEY_PATIENCE_LEVEL = "patience_level"

        /**
         * Programa el Worker con frecuencia adaptativa según PatienceLevel.
         * Lo llaman el ViewModel al cambiar la paciencia y el Worker al cambiar la cadencia.
         */
        fun schedule(context: Context, nivel: PatienceLevel = PatienceLevel.PATIENT) {
            val intervalo = intervaloMinutos(nivel)

            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.NOT_REQUIRED)
                .build()

            val inputData = Data.Builder()
                .putString(KEY_PATIENCE_LEVEL, nivel.name)
                .build()

            val workRequest = PeriodicWorkRequestBuilder<ProactiveMessageWorker>(
                intervalo, TimeUnit.MINUTES
            )
                .setConstraints(constraints)
                .setInputData(inputData)
                .setInitialDelay(intervalo, TimeUnit.MINUTES)
                .build()

            // UPDATE cambia intervalo/input sin cancelar una ejecución activa ni reiniciar el ancla temporal.
            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                WORK_NAME,
                ExistingPeriodicWorkPolicy.UPDATE,
                workRequest
            )
        }

        /**
         * Cancela el Worker.
         * Llama esto cuando el usuario abre la app (en ChatViewModel.init).
         */
        fun cancel(context: Context) {
            WorkManager.getInstance(context).cancelUniqueWork(WORK_NAME)
        }
    }

    override suspend fun doWork(): Result {
        return withContext(Dispatchers.IO) {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                    ContextCompat.checkSelfPermission(
                        context,
                        Manifest.permission.POST_NOTIFICATIONS
                    ) != PackageManager.PERMISSION_GRANTED
                ) {
                    return@withContext Result.success()
                }

                // A17 — Iniciativa vital: ANTES del juego de paciencia,
                // porque corre aunque jamás haya habido conversación.
                val vitalAviso = try {
                    atenderIniciativaVital()
                } catch (e: CancellationException) {
                    throw e
                } catch (_: Exception) {
                    // La vida no debe tumbar al worker de paciencia.
                    false
                }

                // M45-r19 — BLOQUE OLVIDADO: si el cronómetro del estudio
                // lleva ≥4 h abierto, avisar UNA vez al día y SIN anotar
                // nada (honestidad: el tiempo lo cierra el usuario).
                try {
                    avisarBloqueOlvidado()
                } catch (_: Exception) {
                }

                val database        = AppDatabase.getDatabase(context)
                val conversationDao = database.conversationDao()

                // 1. Obtener metadata desde Room
                val metadata = conversationDao.getMetadataSync()
                    ?: return@withContext Result.success()

                // 2. Calcular tiempo transcurrido
                val ahora        = System.currentTimeMillis()
                val transcurrido = ahora - metadata.lastInteractionTimestamp

                // 3. Obtener nivel de paciencia desde Room (fuente de verdad)
                val pacienciaActual = conversationDao.getPatienceLevel() ?: 100

                // 4. Determinar nivel según tiempo y frecuencia actualmente programada
                val nivelTiempo = PatienceLevel.fromTimeSinceLastInteraction(transcurrido)
                val nivelProgramado = inputData.getString(KEY_PATIENCE_LEVEL)
                    ?.let { nombre ->
                        runCatching { PatienceLevel.valueOf(nombre) }.getOrNull()
                    }
                val frecuenciaActual = nivelProgramado?.let { intervaloMinutos(it) }
                val frecuenciaNecesaria = intervaloMinutos(nivelTiempo)

                // 5. Lógica combinada: tiempo + paciencia
                val debeNotificar = debeNotificar(
                    nivelTiempo     = nivelTiempo,
                    pacienciaActual = pacienciaActual,
                    transcurrido    = transcurrido
                )

                if (debeNotificar) {
                    // 6. M16 G12 — CONTENIDO primero (si la iniciativa vital no
                    // avisó en este ciclo): algo real de su vida; sin contenido,
                    // el de siempre (PatienceLevel).
                    // M20 — presupuesto diario (AvisosStore: «silencia tus
                    // avisos» / «máximo N avisos») y silencio nocturno REAL:
                    // la noche PREPARA el aviso y la mañana lo entrega.
                    val puedeAvisar = com.example.marionettassistant.data.local
                        .AvisosStore.puedeAvisar(context)
                    val horaSocial = java.util.Calendar.getInstance()
                        .get(java.util.Calendar.HOUR_OF_DAY)
                    val enSilencio = horaSocial < ContenidoProactivo.HORA_SILENCIO_HASTA ||
                        horaSocial >= ContenidoProactivo.HORA_SILENCIO_DESDE
                    // M45-r17 — AUTONOMÍA DE MISIÓN PRIMERO: si hay algo
                    // urgente del plan UNA (inscripción, víspera, tarde sin
                    // arrancar, racha en riesgo), eso sale antes que el
                    // contenido social — con presupuesto y antispam de 6 h.
                    val avisoMision = if (vitalAviso || !puedeAvisar || enSilencio) null
                        else try { decidirAvisoMision() } catch (_: Exception) { null }
                    val contenido = if (vitalAviso || !puedeAvisar) null
                        else try { decidirContenido(transcurrido, enSilencio) }
                            catch (_: Exception) { null }
                    when {
                        avisoMision != null -> {
                            enviarNotificacion(avisoMision, nivelTiempo)
                            com.example.marionettassistant.data.local
                                .AvisosStore.registrarAviso(context)
                        }
                        contenido != null -> {
                            enviarNotificacion(contenido.mensaje, nivelTiempo)
                            com.example.marionettassistant.data.local
                                .AvisosStore.registrarAviso(context)
                        }
                        enSilencio || !puedeAvisar -> {
                            // M20 — saber cuándo NO hablar también es cariño
                            // (y el presupuesto es suyo: lo pone él por voz).
                        }
                        else -> {
                            enviarNotificacion(
                                PatienceLevel.getMensajeAleatorio(nivelTiempo),
                                nivelTiempo
                            )
                            com.example.marionettassistant.data.local
                                .AvisosStore.registrarAviso(context)
                        }
                    }
                }

                // Solo reemplaza el trabajo si cambia la cadencia o su input falta/es inválido.
                // Evita que el Worker cancele y reprograme su propia ejecución en cada ciclo.
                if (frecuenciaActual != frecuenciaNecesaria) {
                    schedule(context, nivelTiempo)
                }

                Result.success()

            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Result.retry()
            }
        }
    }

    /**
     * A17 — Mide los hechos (batería, carga, manos), consulta a la política
     * pura (IniciativaVital) y, si ella decide hablar, notifica y persiste
     * la memoria antispam. Todo determinista; cero modelos.
     */
    private fun atenderIniciativaVital(): Boolean {
        val prefs = context.getSharedPreferences(PREFS_VIDA, Context.MODE_PRIVATE)
        val estado = com.example.marionettassistant.data.local
            .AndroidAgentStateMonitor(context).snapshot(localModelInstalled = false)

        val manos = try {
            when (com.example.marionettassistant.manos.ManosShizuku.estado()) {
                com.example.marionettassistant.manos.ManosShizuku.Estado.LISTO -> true
                com.example.marionettassistant.manos.ManosShizuku.Estado.APAGADO -> false
                else -> null
            }
        } catch (_: Throwable) { null }
        if (manos == true && !prefs.getBoolean(CLAVE_MANOS_LISTAS, false)) {
            prefs.edit().putBoolean(CLAVE_MANOS_LISTAS, true).apply()
        }

        val memoria = com.example.marionettassistant.domain.vida.IniciativaVital.MemoriaAvisos(
            urgenteMs = prefs.getLong(CLAVE_AVISO_URGENTE, 0L),
            bajaMs = prefs.getLong(CLAVE_AVISO_BAJA, 0L),
            manosMs = prefs.getLong(CLAVE_AVISO_MANOS, 0L)
        )
        val ahora = System.currentTimeMillis()
        val hora = java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY)
        val aviso = com.example.marionettassistant.domain.vida.IniciativaVital.decidir(
            com.example.marionettassistant.domain.vida.IniciativaVital.Hechos(
                bateria = estado.batteryLevel,
                cargando = estado.isCharging,
                manosDespiertas = manos,
                manosAntesListas = prefs.getBoolean(CLAVE_MANOS_LISTAS, false)
            ),
            memoria, ahora, hora
        ) ?: return false

        enviarNotificacion(aviso.mensaje, PatienceLevel.PATIENT)
        val nueva = com.example.marionettassistant.domain.vida.IniciativaVital
            .registrar(memoria, aviso.tipo, ahora)
        prefs.edit()
            .putLong(CLAVE_AVISO_URGENTE, nueva.urgenteMs)
            .putLong(CLAVE_AVISO_BAJA, nueva.bajaMs)
            .putLong(CLAVE_AVISO_MANOS, nueva.manosMs)
            .apply()
        return true
    }

    /**
     * M16 G12 — CONTENIDO PROACTIVO: hechos medidos (hora, días sin
     * hablar, hecho fresco G3, fechas G9, hilo caído M20) → política pura
     * `ContenidoProactivo` decide UNO o ninguno; la memoria antispam se
     * persiste en prefs. Si el contenido es un HECHO, se marca como
     * retomado (mención única junto al saludo G3-slice2).
     *
     * M20 — con [enSilencio] (0-6 /23+) NO se notifica: si hay candidato
     * se PREPARA (`preparar`) y la primera pasada de la mañana lo entrega
     * (≤10 h). El tope diario lo pone AvisosStore antes de llegar aquí.
     */
    /**
     * M45-r17 — la MISIÓN de estudio como contenido proactivo: construye
     * el estado real (tienda + registro) y, si `Autonomia.esUrgente`,
     * devuelve LA sugerencia más urgente. Antispam: mínimo 6 h entre
     * empujones de misión; el «todo al día» NUNCA notifica.
     */
    /**
     * M45-r19 — el cronómetro del bloque quedó abierto ≥4 h (se olvidó
     * cerrarlo): aviso honesto UNA vez al día. NO cierra ni anota nada:
     * el tiempo lo cierra el usuario («terminé» o el botón de la barra).
     */
    private fun avisarBloqueOlvidado(): Boolean {
        val store = com.example.marionettassistant.data.local.EstudioUnaStore(context)
        val inicio = store.inicioBloque()
        if (inicio <= 0L) return false
        val ahora = System.currentTimeMillis()
        val horas = ((ahora - inicio) / 3_600_000L).toInt()
        if (horas < 4) return false
        if (!com.example.marionettassistant.data.local.AvisosStore.puedeAvisar(context)) {
            return false
        }
        val prefs = context.getSharedPreferences(PREFS_CONTENIDO, Context.MODE_PRIVATE)
        val diaHoy = java.time.LocalDate.now().toEpochDay().toInt()
        if (prefs.getInt(CLAVE_OLVIDO_DIA, -1) == diaHoy) return false
        prefs.edit().putInt(CLAVE_OLVIDO_DIA, diaHoy).apply()
        val cal = java.util.Calendar.getInstance().apply { timeInMillis = inicio }
        val horaInicio = String.format(
            java.util.Locale.US, "%02d:%02d",
            cal.get(java.util.Calendar.HOUR_OF_DAY),
            cal.get(java.util.Calendar.MINUTE)
        )
        enviarNotificacion(
            "Dejaste el cronómetro del bloque abierto desde las $horaInicio " +
                "($horas h). No anoto nada sin tu orden: «terminé» aquí o el " +
                "botón «Terminar bloque» de la barra.",
            PatienceLevel.PATIENT
        )
        com.example.marionettassistant.data.local.AvisosStore.registrarAviso(context)
        try {
            com.example.marionettassistant.data.local.RegistroDeAcciones(context)
                .registrar("estudio", "avisé del cronómetro olvidado ($horas h)")
        } catch (_: Exception) {
        }
        return true
    }

    private fun decidirAvisoMision(): String? {
        val autonomia = com.example.marionettassistant.domain.vida.Autonomia
        val una = com.example.marionettassistant.domain.estudio.UnaAdmision
        val ahora = System.currentTimeMillis()
        val prefs = context.getSharedPreferences(PREFS_CONTENIDO, Context.MODE_PRIVATE)
        if (ahora - prefs.getLong(CLAVE_MISION_MS, 0L) < autonomia.INTERVALO_MISION_MS) {
            return null
        }
        val store = com.example.marionettassistant.data.local.EstudioUnaStore(context)
        val reg = com.example.marionettassistant.data.local.RegistroDeAcciones(context)
        val hora = java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY)
        val hoyISO = una.fechaHoyISO(ahora)
        val estado = autonomia.EstadoMision(
            diasRestantes = una.diasRestantes(ahora),
            minutosHoy = store.minutosDe(hoyISO),
            metaMinutos = una.META_MINUTOS,
            racha = una.rachaHoy(store.minutosPorDia(), ahora),
            diasDesdeUltimoSimulacro = store.simulacros().lastOrNull()?.let { s ->
                try {
                    java.time.temporal.ChronoUnit.DAYS.between(
                        java.time.LocalDate.parse(s.fecha),
                        java.time.LocalDate.parse(hoyISO)
                    ).toInt().coerceAtLeast(0)
                } catch (_: Exception) {
                    null
                }
            },
            respondidas = store.totales().first,
            hora = hora,
            ultimoAcciones = reg.ultimas(1).firstOrNull()?.detalle,
            fechaISO = hoyISO,
            ventanaInscripcion = autonomia.ventanaInscripcion(hoyISO)
        )
        if (!autonomia.esUrgente(estado)) return null
        val mensaje = autonomia.sugerencia(estado)
        prefs.edit().putLong(CLAVE_MISION_MS, ahora).apply()
        return mensaje
    }

    private fun decidirContenido(
        transcurrido: Long,
        enSilencio: Boolean = false
    ): ContenidoProactivo.Aviso? {
        val ahora = System.currentTimeMillis()
        val hora = java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY)
        val prefs = context.getSharedPreferences(PREFS_CONTENIDO, Context.MODE_PRIVATE)
        val memoria = ContenidoProactivo.MemoriaContenido(
            hechoMs = prefs.getLong(CLAVE_C_HECHO, 0L),
            fechaMs = prefs.getLong(CLAVE_C_FECHA, 0L),
            ausenciaMs = prefs.getLong(CLAVE_C_AUSENCIA, 0L),
            planMs = prefs.getLong(CLAVE_C_PLAN, 0L),
            ultimaClave = prefs.getString(CLAVE_C_CLAVE, "") ?: "",
            ultimaClaveMs = prefs.getLong(CLAVE_C_CLAVE_MS, 0L),
            pendMs = prefs.getLong(CLAVE_C_PEND_MS, 0L),
            pendTipo = prefs.getString(CLAVE_C_PEND_TIPO, "") ?: "",
            pendMensaje = prefs.getString(CLAVE_C_PEND_MENSAJE, "") ?: "",
            pendClave = prefs.getString(CLAVE_C_PEND_CLAVE, "") ?: ""
        )

        // M20 — la mañana entrega lo que la noche preparó (≤10 h).
        val pendiente = if (!enSilencio)
            ContenidoProactivo.pendienteVigente(memoria, ahora) else null
        val aviso: ContenidoProactivo.Aviso
        var base = memoria
        if (pendiente != null) {
            aviso = pendiente
            base = ContenidoProactivo.limpiarPendiente(memoria)
        } else {
            val hechoFresco = try {
                com.example.marionettassistant.data.local.HechosStore
                    .frescoParaRetomar(context)?.texto
            } catch (_: Exception) { null }
            val planPendiente = try {
                com.example.marionettassistant.data.local.HechosStore
                    .planParaRetomar(context)
            } catch (_: Exception) { null }
            val fechas = try {
                com.example.marionettassistant.data.local.RitualesStore.listar(context)
                    .map { ContenidoProactivo.Fecha(it.mes, it.dia, it.tipo, it.nombre) }
            } catch (_: Exception) { emptyList() }
            val h = ContenidoProactivo.Hechos(
                hora = hora,
                diasSinHablar = (transcurrido / 86_400_000L).toInt(),
                hechoFresco = hechoFresco,
                fechas = fechas,
                planPendiente = planPendiente
            )
            val candidato = if (enSilencio) ContenidoProactivo.preparar(h, memoria, ahora)
                else ContenidoProactivo.decidir(h, memoria, ahora)
            if (candidato == null) return null
            if (enSilencio) {
                // M20 — PREPARACIÓN EN SILENCIO: se guarda para la mañana
                // y esta noche no se notifica nada.
                guardarContenido(
                    prefs,
                    ContenidoProactivo.guardarPendiente(memoria, candidato, ahora)
                )
                return null
            }
            aviso = candidato
        }

        // Mención única: el primero que lo cuenta (saludo o notificación)
        // lo marca como retomado.
        if (aviso.tipo == ContenidoProactivo.Tipo.HECHO) {
            try {
                com.example.marionettassistant.data.local.HechosStore
                    .marcarRetomado(context, aviso.clave)
            } catch (_: Exception) { }
        }
        // M20 — el hilo caído duerme14 días tras contarse (evocación).
        if (aviso.tipo == ContenidoProactivo.Tipo.PLAN) {
            try {
                com.example.marionettassistant.data.local.HechosStore
                    .marcarEvocado(context, aviso.clave.removePrefix("plan:"))
            } catch (_: Exception) { }
        }

        val nueva = ContenidoProactivo.registrar(base, aviso, ahora)
        guardarContenido(prefs, nueva)
        return aviso
    }

    /** M20 — un solo sitio que escribe la memoria del contenido. */
    private fun guardarContenido(
        prefs: android.content.SharedPreferences,
        n: ContenidoProactivo.MemoriaContenido
    ) {
        prefs.edit()
            .putLong(CLAVE_C_HECHO, n.hechoMs)
            .putLong(CLAVE_C_FECHA, n.fechaMs)
            .putLong(CLAVE_C_AUSENCIA, n.ausenciaMs)
            .putLong(CLAVE_C_PLAN, n.planMs)
            .putString(CLAVE_C_CLAVE, n.ultimaClave)
            .putLong(CLAVE_C_CLAVE_MS, n.ultimaClaveMs)
            .putLong(CLAVE_C_PEND_MS, n.pendMs)
            .putString(CLAVE_C_PEND_TIPO, n.pendTipo)
            .putString(CLAVE_C_PEND_MENSAJE, n.pendMensaje)
            .putString(CLAVE_C_PEND_CLAVE, n.pendClave)
            .apply()
    }

    /**
     * Lógica combinada: decide si notificar según tiempo Y paciencia.
     *
     * Reglas:
     * - PATIENT:      solo notifica si paciencia > 50 (Marionett aún aguanta)
     * - ANNOYED:      notifica siempre (ya está molesta)
     * - ANGRY:        notifica siempre (está furiosa)
     * - TSUNDERE_MAX: notifica siempre (modo silencio dramático)
     * - Menos de 30 min: nunca notifica
     */
    private fun debeNotificar(
        nivelTiempo:     PatienceLevel,
        pacienciaActual: Int,
        transcurrido:    Long
    ): Boolean {
        // Menos de 30 minutos → nunca notificar
        if (transcurrido < PatienceLevel.PATIENT.threshold) return false

        return when (nivelTiempo) {
            PatienceLevel.PATIENT      -> pacienciaActual > 50
            PatienceLevel.ANNOYED      -> true
            PatienceLevel.ANGRY        -> true
            PatienceLevel.TSUNDERE_MAX -> true
        }
    }

    // ─── Notificación ─────────────────────────────────────────────────

    private fun enviarNotificacion(mensaje: String, nivel: PatienceLevel) {
        val notificationManager = context.getSystemService(
            Context.NOTIFICATION_SERVICE
        ) as NotificationManager

        val canalId = obtenerIdCanal(nivel)
        crearCanal(notificationManager, nivel, canalId)

        val intent = Intent(context, ChatActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                    Intent.FLAG_ACTIVITY_CLEAR_TASK
        }

        val pendingIntent = PendingIntent.getActivity(
            context,
            0,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        // Título y prioridad según nivel
        val (titulo, prioridad) = when (nivel) {
            PatienceLevel.PATIENT      ->
                "Marionett" to NotificationCompat.PRIORITY_LOW
            PatienceLevel.ANNOYED      ->
                "Marionett está molesta..." to NotificationCompat.PRIORITY_DEFAULT
            PatienceLevel.ANGRY        ->
                "¡Marionett está furiosa!" to NotificationCompat.PRIORITY_HIGH
            PatienceLevel.TSUNDERE_MAX ->
                "..." to NotificationCompat.PRIORITY_HIGH
        }

        val notification = NotificationCompat.Builder(context, canalId)
            .setSmallIcon(R.drawable.ic_proactive_marionett)
            .setLargeIcon(obtenerIconoGrandeMarionett())
            .setColor(Color.rgb(123, 14, 38))
            .setContentTitle(titulo)
            .setContentText(mensaje)
            .setStyle(NotificationCompat.BigTextStyle().bigText(mensaje))
            .setPriority(prioridad)
            // M22 — glanceable en la LOCK SCREEN (mismo aviso, sin abrir la app).
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(pendingIntent)
            .setAutoCancel(true)
            .build()

        notificationManager.notify(NOTIFICATION_ID, notification)
        // M22 — el aviso también vive en el widget de pantalla de inicio.
        com.example.marionettassistant.data.local.AvisosStore
            .guardarAvisoWidget(context, mensaje)
        com.example.marionettassistant.ui.widget.MarionettWidgetProvider
            .actualizar(context)
    }

    /**
     * Usa la ilustración de la app como icono grande en el panel de notificaciones.
     * El icono pequeño anterior es una silueta monocroma diseñada para la barra de estado.
     */
    private fun obtenerIconoGrandeMarionett(): Bitmap? = try {
        val drawable = context.packageManager.getApplicationIcon(context.packageName)
        val size = context.resources.getDimensionPixelSize(android.R.dimen.notification_large_icon_width)
        Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888).also { bitmap ->
            drawable.setBounds(0, 0, size, size)
            drawable.draw(Canvas(bitmap))
        }
    } catch (_: Exception) {
        null
    }

    private fun obtenerIdCanal(nivel: PatienceLevel): String =
        "${CHANNEL_ID}_${nivel.name.lowercase()}"

    private fun crearCanal(
        notificationManager: NotificationManager,
        nivel: PatienceLevel,
        canalId: String
    ) {
        // Importancia adaptativa según nivel
        val importancia = when (nivel) {
            PatienceLevel.PATIENT      -> NotificationManager.IMPORTANCE_LOW
            PatienceLevel.ANNOYED      -> NotificationManager.IMPORTANCE_DEFAULT
            PatienceLevel.ANGRY        -> NotificationManager.IMPORTANCE_HIGH
            PatienceLevel.TSUNDERE_MAX -> NotificationManager.IMPORTANCE_HIGH
        }

        val nombreCanal = when (nivel) {
            PatienceLevel.PATIENT      -> "Marionett · paciente"
            PatienceLevel.ANNOYED      -> "Marionett · molesta"
            PatienceLevel.ANGRY        -> "Marionett · enojada"
            PatienceLevel.TSUNDERE_MAX -> "Marionett · modo silencio"
        }
        val channel = NotificationChannel(
            canalId,
            nombreCanal.ifBlank { CHANNEL_NAME },
            importancia
        ).apply {
            description = "Notificaciones proactivas de Marionett"
            setShowBadge(true)
        }
        notificationManager.createNotificationChannel(channel)
    }
}