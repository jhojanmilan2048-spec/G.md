package com.example.marionettassistant.domain.afecto

/**
 * Lee un mensaje y decide qué le hace al ánimo (M3).
 *
 * No es análisis de sentimiento de verdad ni pretende serlo: es un puñado de señales claras en
 * español (es-PE) que mueven una aguja. Con eso basta, porque el ánimo se mueve despacio y una
 * señal equivocada se corrige sola en las siguientes conversaciones.
 *
 * Reglas de la casa:
 * - **Nunca mira lo que escribe la persona para juzgarla**: no guarda nada del texto, solo la señal.
 * - **Gana la señal más fuerte**, no se suman: un mensaje que dice «me muero de risa» no vale
 *   doble; vale lo mismo que una risa.
 * - **La tristeza pesa más que la alegría.** Es deliberado: acompañar a alguien que lo pasa mal
 *   importa más que celebrando un chiste, y así el ánimo se inclina a escuchar.
 */
object AnalisisAfectivo {

    /** Un mensaje por debajo de esto es una respuesta corta, no una conversación. */
    const val CARACTERES_MONOSILABO = 4

    /** Palabras de una sola respuesta que no aportan nada al ánimo. */
    private val MONOSILABOS = setOf(
        "ok", "oki", "okay", "vale", "ya", "si", "sí", "no", "nop", "nada", "bien",
        "aja", "ajá", "mm", "mmm", "hola", "hey", "jaja", "jeje"
    )

    private val RISAS = listOf(
        "jaja", "jeje", "jiji", "lol", "xd", "\uD83D\uDE02", "\uD83E\uDE23", "me rio", "me río",
        "qué gracia", "que gracia", "gracioso", "graciosa", "me muero de risa"
    )

    private val ENTUSIASMO = listOf(
        "genial", "increíble", "increible", "excelente", "me encanta", "encantó",
        "por fin", "qué bueno", "que bueno", "vamos", "bieeen", "buenísimo",
        "buenisimo", "espectacular", "perfecto", "qué alegría", "que alegria", "!!"
    )

    private val CARINO = listOf(
        "gracias", "te quiero", "te extraño", "te extrañé", "te extrañe",
        "buenas noches", "buenos días", "buenos dias", "cuídate", "cuidate",
        "qué lindo", "que lindo", "me gusta", "te veo bien", "estoy bien"
    )

    private val QUEJA = listOf(
        "cansado", "cansada", "agotado", "agotada", "me duele", "odio", "fastidia",
        "qué mal", "que mal", "aburrido", "aburrida", "estresado", "estresada",
        "estoy harto", "estoy harta", "no aguanto", "molesto", "molesta", "fatal"
    )

    private val TRISTEZA = listOf(
        "triste", "deprimido", "deprimida", "quiero llorar", "llorar", "me siento solo",
        "me siento sola", "nadie me", "muy mal", "desanimado", "desanimada",
        "sin ganas", "no tengo ganas", "me siento vacío", "me siento vacio"
    )

    /** Lo que ha movido un mensaje, con el motivo, para poder explicarlo y probarlo. */
    data class Lectura(
        val senal: Animo.Senal,
        val motivo: String
    )

    /**
     * Clasifica un mensaje.
     *
     * El orden de consulta va de lo más fuerte a lo más débil: primero la tristeza, luego la risa,
     * luego el entusiasmo, luego el cariño, y al final la queja. La queja va detrás del cariño a
     * propósito: «gracias, estoy cansada pero gracias» es más gratitud que queja.
     */
    fun leer(texto: String?): Lectura {
        val original = texto?.trim().orEmpty()
        if (original.isEmpty()) return Lectura(Animo.Senal.NEUTRA, "mensaje vacío")
        // Se busca sin acentos ni mayúsculas; las risas en mayúscula cuentan igual.
        val normalizado = normalizar(original)

        TRISTEZA.firstOrNull { normalizado.contains(it) }?.let {
            return Lectura(Animo.Senal.TRISTEZA, "tristeza: «$it»")
        }
        RISAS.firstOrNull { normalizado.contains(it) }?.let {
            return Lectura(Animo.Senal.RISA, "risa: «$it»")
        }
        ENTUSIASMO.firstOrNull { normalizado.contains(it) }?.let {
            return Lectura(Animo.Senal.ENTUSIASMO, "entusiasmo: «$it»")
        }
        CARINO.firstOrNull { normalizado.contains(it) }?.let {
            return Lectura(Animo.Senal.CARINO, "cariño: «$it»")
        }
        QUEJA.firstOrNull { normalizado.contains(it) }?.let {
            return Lectura(Animo.Senal.QUEJA, "queja: «$it»")
        }
        // Una carcajada de signos cuenta como risa aunque no haya palabras.
        if (original.count { it == '!' } >= 3) {
            return Lectura(Animo.Senal.ENTUSIASMO, "tres o más exclamaciones")
        }
        // Respuesta corta y seca: no alimenta el ánimo, lo deja caer despacio.
        val palabras = normalizado.split(' ', ',', '.', '?', ';', ':').filter { it.isNotBlank() }
        if (original.length <= CARACTERES_MONOSILABO || (palabras.size == 1 && palabras[0] in MONOSILABOS)) {
            return Lectura(Animo.Senal.MONOSILABO, "respuesta corta")
        }
        return Lectura(Animo.Senal.NEUTRA, "sin señal clara")
    }

    /** Minúsculas y sin tildes, para que «QUE MAL» y «qué mal» cuenten igual. */
    private fun normalizar(texto: String): String {
        val sb = StringBuilder(texto.length)
        for (c in texto.lowercase()) {
            val limpio = when (c) {
                'á', 'à', 'ä', 'â' -> 'a'
                'é', 'è', 'ë', 'ê' -> 'e'
                'í', 'ì', 'ï', 'î' -> 'i'
                'ó', 'ò', 'ö', 'ô' -> 'o'
                'ú', 'ù', 'ü', 'û' -> 'u'
                'ñ' -> 'n'
                else -> c
            }
            sb.append(limpio)
        }
        return sb.toString()
    }
}
