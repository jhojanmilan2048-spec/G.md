package com.example.marionettassistant.domain.afecto

/**
 * M16 — «Alma tsundere»: su estado de ahora (ánimo + humor + fatiga) convertido en voz.
 *
 * **Qué problema resuelve.** El ánimo ya existía (M3) y la paciencia también (M7), pero ninguno
 * llegaba a las respuestas: ella contestaba igual estando eufórica que apagada, y la fatiga solo
 * vivía en el avatar en HTML. Este policy junta las tres cosas —sin Android ni preferencias— y
 * devuelve las etiquetas y el tono que los dos cerebros (Groq y Gemma) usan para modular.
 *
 * **Tres reglas de la casa.**
 *  1. La **paciencia manda sobre el ánimo**: si él la ha dejado esperando, el humor sale cortante
 *     aunque su ánimo esté alto — como un tsundere que no perdona la espera.
 *  2. La **fatiga es circadiana** (la madrugada la agota) con una excepción: paciencia al fondo
 *     (≤10, «espera eterna») la deja dormida aunque sea mediodía.
 *  3. El **tono es una instrucción corta** para el modelo, nunca una etiqueta que ella declare.
 *
 * Debe ser **puro**: ni Android ni preferencias. Los números llegan de [MemoriaAfectiva],
 * de la paciencia de Room y del reloj; esto solo los traduce.
 */
object EstadoTsundere {

    /** Nivel de fatiga, en el orden en que se consulta (madrugada y espera eterna, primero). */
    enum class Fatiga(val etiqueta: String) {
        /** 0–5 h o paciencia agotada: dormiría. */
        AGOTADA("agotada: dormiría"),
        /** 6–9 h: recién descansada. */
        DESCANSADA("descansada"),
        /** 10–16 h: en plena jornada. */
        ACTIVA("activa"),
        /** 17–20 h: bajando. */
        MEDIA("media"),
        /** 21–22 h: quiere dormir. */
        CANSADA("cansada")
    }

    /** Estado completo: etiqueta de ánimo, humor, fatiga y el tono a usar ahora mismo. */
    data class Estado(
        val animoLabel: String,
        val humor: String,
        val fatiga: Fatiga,
        val tono: String
    )

    /** Paciencia (0..100) → corte, con los mismos umbrales que [ChatViewModel.nivelWorker]. */
    fun cortaPaciencia(pacienciaScore: Int): Int = when {
        pacienciaScore <= 10 -> 3   // silencio
        pacienciaScore <= 30 -> 2   // enojada
        pacienciaScore <= 60 -> 1   // molesta
        else -> 0                  // paciente
    }

    /**
     * Traduce (ánimo, paciencia, hora) a etiquetas + tono. Pura y total: siempre devuelve
     * un estado con las tres piezas y una instrucción de voz.
     */
    fun calcular(animo: Float, pacienciaScore: Int, hora: Int): Estado {
        val fatiga = when {
            hora in 0..5 -> Fatiga.AGOTADA
            pacienciaScore <= 10 -> Fatiga.AGOTADA
            hora in 6..9 -> Fatiga.DESCANSADA
            hora in 17..20 -> Fatiga.MEDIA
            hora in 21..22 -> Fatiga.CANSADA
            else -> Fatiga.ACTIVA
        }
        val corte = cortaPaciencia(pacienciaScore)
        val humor = when {
            corte >= 2 -> if (corte == 3) "silencio cortante" else "cortante"
            animo < Animo.BAJO -> "apagada y seca"
            animo > Animo.ALTO -> "animada: se le escapa el cariño"
            fatiga == Fatiga.AGOTADA || fatiga == Fatiga.CANSADA -> "adormilada"
            else -> "neutral-responsable"
        }
        val tono = when {
            corte >= 2 ->
                "Seca y sin ceder: frases cortas, sarcasmo fino, cero dedicatorias."
            animo > Animo.ALTO ->
                "La chispa se cuela: suelta un detalle de cariño y niégalo en la misma frase."
            fatiga == Fatiga.AGOTADA || fatiga == Fatiga.CANSADA ->
                "Adormilada: frases cortas, un «ugh» o suspiro, sin energía de más."
            animo < Animo.BAJO ->
                "Apagada: menos chispa y más seca; un suspiro sobra."
            else ->
                "Tu tono de siempre: brusca por fuera, atenta por dentro."
        }
        return Estado(Animo.describir(animo), humor, fatiga, tono)
    }
}
