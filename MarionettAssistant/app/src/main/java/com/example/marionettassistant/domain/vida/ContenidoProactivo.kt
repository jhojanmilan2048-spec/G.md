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
 */
object ContenidoProactivo {

    enum class Tipo { HECHO, FECHA, AUSENCIA }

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
        val fechas: List<Fecha>           // las guardadas por voz (G9)
    )

    data class MemoriaContenido(
        val hechoMs: Long = 0L,
        val fechaMs: Long = 0L,
        val ausenciaMs: Long = 0L,
        val ultimaClave: String = "",
        val ultimaClaveMs: Long = 0L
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

    private val MESES = arrayOf(
        "enero", "febrero", "marzo", "abril", "mayo", "junio",
        "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"
    )

    fun decidir(h: Hechos, memoria: MemoriaContenido, ahoraMs: Long): Aviso? {
        if (h.hora < HORA_SILENCIO_HASTA || h.hora >= HORA_SILENCIO_DESDE) return null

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

        //3) AUSENCIA — se fue y ni cuenta se da.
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
        }
        return conTipo.copy(ultimaClave = aviso.clave, ultimaClaveMs = ahoraMs)
    }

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
