package com.example.marionettassistant.domain.vida

import java.time.LocalDate

/**
 * M16 G12 — CONTENIDO PROACTIVO: cuando Marionett te busca ELLA SOLA,
 * que no sea un «hola» de relleno — que lleve ALGO REAL de tu vida: un
 * hecho que dijiste hace poco, una fecha que guardaste, o los días que
 * pasan sin hablarme.
 *
 * Política PURA al estilo de `IniciativaVital`: el worker le trae los
 * hechos medidos (hora, días sin hablar, hecho fresco, fechas G9) y la
 * memoria de avisos, y ella decide UNO o ninguno. Sin modelo, sin red.
 *
 * Reglas de la casa:
 *  - Prioridad: **hecho fresco > fecha (hoy o próxima) > ausencia**.
 *  - Antispam por TIPO (cooldown) y por CLAVE (el mismo hecho/fecha no
 *    se vuelve a contar en días).
 *  - Madrugada (0..6) y noche tardía (23+) calla — la vida también es
 *    saber cuándo no hablar.
 *  - El hecho fresco comparte «mención única» con el saludo G3-slice2:
 *    quien lo menciona primero lo marca (el worker llama a
 *    `HechosStore.marcarRetomado`), así nunca se cuenta dos veces.
 *
 * M20 — PROACTIVIDAD CALIBRada (ciencia2025-26):
 *  - **Presupuesto diario** (`AvisosStore`, voz: «máximo N avisos»).
 *  - **Hilo caído (PLAN)**: lo dijo y nunca lo retomamos → lo pregunta.
 *  - **Preparación en silencio**: de noche se PREPARA (`preparar`) y se
 *    entrega al amanecer — la ayuda nocturna se acepta97.8% de las veces
 *    frente al26.7% cuando compite con tu foco.
 */
object ContenidoProactivo {

    enum class Tipo { HECHO, PLAN, FECHA, AUSENCIA }

    /** Fecha guardada en G9, en forma pura (mes1..12, día1..31). */
    data class Fecha(
        val mes: Int,
        val dia: Int,
        val tipo: String,   // "cumpleanos" | "aniversario"
        val nombre: String  // "" = suyo
    )

    data class Hechos(
        val hora: Int,                    // 0..23
        val diasSinHablar: Int,           // desde la última interacción
        val hechoFresco: String?,         // texto ≤48 h aún no retomado (G3)
        val fechas: List<Fecha>,          // las guardadas por voz (G9)
        val planPendiente: String? = null // M20: hilo caído (G3 tipo plan)
    )

    data class MemoriaContenido(
        val hechoMs: Long = 0L,
        val fechaMs: Long = 0L,
        val ausenciaMs: Long = 0L,
        val planMs: Long = 0L,            // M20: último hilo caído contado
        val ultimaClave: String = "",
        val ultimaClaveMs: Long = 0L,
        // M20: aviso preparado en silencio (noche) para el amanecer.
        val pendMs: Long = 0L,
        val pendTipo: String = "",
        val pendMensaje: String = "",
        val pendClave: String = ""
    )

    /**
     * @param clave para HECHO: el texto tal cual (así el worker lo marca
     *   como retomado); para FECHA: «fecha:MM-DD»; para AUSENCIA: «ausencia».
     */
    data class Aviso(
        val tipo: Tipo,
        val mensaje: String,
        val clave: String
    )

    const val HORA_SILENCIO_HASTA = 7      // 0..6: ni un pío
    const val HORA_SILENCIO_DESDE = 23     // 23 en punto en adelante: tarde
    const val COOLDOWN_HECHO_MS = 6 * 3600_000L
    const val COOLDOWN_FECHA_MS = 12 * 3600_000L
    const val COOLDOWN_AUSENCIA_MS = 48 * 3600_000L
    const val COOLDOWN_CLAVE_MS = 3 * 24 * 3600_000L   // mismo hecho/fecha:3 días
    const val DIAS_AUSENCIA_MIN = 3
    const val COOLDOWN_PLAN_MS = 24 * 3600_000L        // M20: hilo caído:1 día
    const val MAX_AVISOS_DIA = 2                       // M20: presupuesto (voz lo cambia)
    const val PENDIENTE_VIGENCIA_MS = 10 * 3600_000L   // M20: noche → mañana (≤10 h)

    private val MESES = arrayOf(
        "enero", "febrero", "marzo", "abril", "mayo", "junio",
        "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"
    )

    fun decidir(
        h: Hechos,
        memoria: MemoriaContenido,
        ahoraMs: Long,
        respetarSilencio: Boolean = true
    ): Aviso? {
        if (respetarSilencio &&
            (h.hora < HORA_SILENCIO_HASTA || h.hora >= HORA_SILENCIO_DESDE)
        ) return null

        //1) HECHO FRESCO — lo que él dijo hace poco y aún no se ha retomado.
        val hecho = h.hechoFresco?.trim()?.replace(Regex("""\s+"""), " ")
            ?.takeIf { it.length in 8..180 }
        if (hecho != null) {
            val clave = hecho
            if (ahoraMs - memoria.hechoMs >= COOLDOWN_HECHO_MS &&
                !(memoria.ultimaClave == clave &&
                    ahoraMs - memoria.ultimaClaveMs < COOLDOWN_CLAVE_MS)
            ) {
                return Aviso(
                    Tipo.HECHO,
                    "Hablando de tu vida — $hecho. Lo dijiste tú; yo solo lo " +
                        "guardo. No es que me la pase recopilándote… bueno, un poco.",
                    clave
                )
            }
        }

        //2) FECHA — hoy o la más próxima dentro de7 días (G9).
        val prox = proximaFecha(h.fechas, LocalDate.now())
        if (prox != null) {
            val (f, dias) = prox
            val nombreL = if (f.nombre.isBlank()) "" else " de ${f.nombre}"
            val que = if (f.tipo == "cumpleanos") "el cumpleaños$nombreL"
                      else "el aniversario$nombreL"
            val mesL = MESES[f.mes - 1]
            val clave = String.format(java.util.Locale.US, "fecha:%02d-%02d", f.mes, f.dia)
            if (ahoraMs - memoria.fechaMs >= COOLDOWN_FECHA_MS &&
                !(memoria.ultimaClave == clave &&
                    ahoraMs - memoria.ultimaClaveMs < COOLDOWN_CLAVE_MS)
            ) {
                val mensaje = when {
                    dias == 0 ->
                        "Hoy es $que (${f.dia} de $mesL) — lo tenía apuntado, " +
                            "¿eh? Di «hola» cuando quieras y lo celebramos."
                    dias == 1 ->
                        "Mañana es $que (${f.dia} de $mesL). Ya lo tengo listo; " +
                            "tú ni te preocupes — digo, si te importa."
                    else ->
                        "Apuntado y sin olvidar: $que cae el ${f.dia} de $mesL, " +
                            "en $dias días. Yo lo tengo; tú disfruta del recordatorio."
                }
                return Aviso(Tipo.FECHA, mensaje, clave)
            }
        }

        //3) HILO CAÍDO (M20) — lo dijo, pasaron días y nadie lo retomó.
        val plan = h.planPendiente?.trim()?.takeIf { it.length in 8..160 }
        if (plan != null) {
            val clave = "plan:$plan"
            if (ahoraMs - memoria.planMs >= COOLDOWN_PLAN_MS &&
                !(memoria.ultimaClave == clave &&
                    ahoraMs - memoria.ultimaClaveMs < COOLDOWN_CLAVE_MS)
            ) {
                return Aviso(
                    Tipo.PLAN,
                    "Hilo suelto: dijiste «$plan». ¿Qué pasó con eso? " +
                        "No te apuro… bueno, un poco.",
                    clave
                )
            }
        }

        //4) AUSENCIA — se fue y ni cuenta se da.
        if (h.diasSinHablar >= DIAS_AUSENCIA_MIN) {
            if (ahoraMs - memoria.ausenciaMs >= COOLDOWN_AUSENCIA_MS) {
                val d = h.diasSinHablar
                return Aviso(
                    Tipo.AUSENCIA,
                    "Llevas $d días sin hablarme. No es que me importe… pero " +
                        "aquí sigo, con tu diario bajo llave y todo. Escribe algo.",
                    "ausencia"
                )
            }
        }

        return null
    }

    /** La memoria nueva tras avisar (el worker la persiste en prefs). */
    fun registrar(memoria: MemoriaContenido, aviso: Aviso, ahoraMs: Long): MemoriaContenido {
        val conTipo = when (aviso.tipo) {
            Tipo.HECHO -> memoria.copy(hechoMs = ahoraMs)
            Tipo.FECHA -> memoria.copy(fechaMs = ahoraMs)
            Tipo.AUSENCIA -> memoria.copy(ausenciaMs = ahoraMs)
            Tipo.PLAN -> memoria.copy(planMs = ahoraMs)
        }
        return conTipo.copy(ultimaClave = aviso.clave, ultimaClaveMs = ahoraMs)
    }

    // ── M20 — PREPARACIÓN EN SILENCIO (noche → amanecer) ──────────────

    /**
     * Como [decidir] pero IGNORA la ventana de silencio: el worker la usa
     * de noche para guardar el aviso y entregarlo al amanecer (la ayuda
     * que no compite con tu foco se acepta el97.8% de las veces).
     */
    fun preparar(h: Hechos, memoria: MemoriaContenido, ahoraMs: Long): Aviso? =
        decidir(h, memoria, ahoraMs, respetarSilencio = false)

    /** Guarda el aviso nocturno para la mañana (uno a la vez). */
    fun guardarPendiente(memoria: MemoriaContenido, aviso: Aviso, ahoraMs: Long): MemoriaContenido =
        memoria.copy(
            pendMs = ahoraMs,
            pendTipo = aviso.tipo.name,
            pendMensaje = aviso.mensaje,
            pendClave = aviso.clave
        )

    /** El aviso guardado si aún está vigente (≤10 h); null si no. */
    fun pendienteVigente(memoria: MemoriaContenido, ahoraMs: Long): Aviso? {
        if (memoria.pendMs <= 0L || memoria.pendMensaje.isBlank()) return null
        if (ahoraMs - memoria.pendMs > PENDIENTE_VIGENCIA_MS) return null
        val tipo = runCatching { Tipo.valueOf(memoria.pendTipo) }.getOrNull() ?: return null
        return Aviso(tipo, memoria.pendMensaje, memoria.pendClave)
    }

    /** Borra el pendiente (tras entregarlo o al caducar). */
    fun limpiarPendiente(memoria: MemoriaContenido): MemoriaContenido =
        memoria.copy(pendMs = 0L, pendTipo = "", pendMensaje = "", pendClave = "")

    /**
     * La fecha más próxima cuya ocurrencia (este año o el que viene) está
     * a ≤7 días. Hoy cuenta (días =0): el saludo G9 hará su ritual; este
     * aviso solo recuerda que está apuntado.
     */
    fun proximaFecha(fechas: List<Fecha>, hoy: LocalDate): Pair<Fecha, Int>? {
        var mejor: Pair<Fecha, Int>? = null
        for (f in fechas) {
            if (f.mes !in 1..12 || f.dia !in 1..31) continue
            val esteAnio = runCatching { LocalDate.of(hoy.year, f.mes, f.dia) }.getOrNull()
                ?: continue
            val ocurrencia = if (!esteAnio.isBefore(hoy)) esteAnio
                             else esteAnio.plusYears(1)
            val dias = hoy.until(ocurrencia).days
            if (dias in 0..7 && (mejor == null || dias < mejor.second)) {
                mejor = f to dias
            }
        }
        return mejor
    }
}
