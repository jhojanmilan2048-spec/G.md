package com.example.marionettassistant.domain.avatar

/**
 * Cuándo merece la pena lanzar una animación importada.
 *
 * Es lógica pura a propósito: así se puede probar sin Android y no acaba
 * decidiendo el motor 3D con heurísticas imposibles de revisar.
 */
object AnimationTriggers {

    /** Saludos que la gente escribe de verdad, en español de Perú. */
    private val SALUDOS = listOf(
        "hola", "holi", "holis", "buenas", "buenos dias", "buenos días", "buen día",
        "buenas tardes", "buenas noches", "qué tal", "que tal", "qué hubo", "que hubo",
        "hey", "saludos", "cómo estás", "como estas", "cómo va", "como va",
        "aló", "alo", "qué cuentas", "que cuentas", "buenass"
    )

    /** Lo único que puede ir después de un saludo sin que deje de ser saludo. */
    private val VOCATIVOS = setOf(
        "marionett", "marionet", "a todos", "todos", "a todas", "todas",
        "amiga", "amigo", "crack", "profe", "bienvenida", "bienvenido"
    )

    /** Despedidas: también merecen un gesto. */
    private val DESPEDIDAS = listOf(
        "adiós", "adios", "chau", "chao", "hasta luego", "nos vemos", "bye", "hasta pronto"
    )

    /**
     * Un saludo solo cuenta si el mensaje es corto y **empieza** por el saludo.
     * «Hola, ¿me explicas la tarea de física?» no es un saludo: es una pregunta.
     */
    fun esSaludo(texto: String?): Boolean {
        val limpio = normalizar(texto)
        if (limpio.isBlank() || limpio.length > 40) return false
        // una pregunta o una petición no es un saludo, aunque empiece igual
        if (limpio.contains("?") || limpio.contains("¿")) return false
        return coincideSolo(limpio, SALUDOS)
    }

    fun esDespedida(texto: String?): Boolean {
        val limpio = normalizar(texto)
        if (limpio.isBlank() || limpio.length > 40) return false
        if (limpio.contains("?") || limpio.contains("¿")) return false
        return coincideSolo(limpio, DESPEDIDAS)
    }

    /**
     * «Buenas, necesito ayuda» empieza con un saludo pero pide algo. Solo cuenta
     * si **después** del saludo no queda nada, o a lo sumo un vocativo.
     */
    private fun coincideSolo(limpio: String, lista: List<String>): Boolean {
        val encontrado = lista
            .filter { limpio == it || limpio.startsWith("$it ") || limpio.startsWith("$it,") || limpio.startsWith("$it!") }
            .maxByOrNull { it.length }
            ?: return false
        val resto = limpio.removePrefix(encontrado)
            .trim(' ', ',', '!', '.', '…', '-')
        if (resto.isEmpty()) return true
        return VOCATIVOS.contains(resto)
    }

    /**
     * Una explicación de verdad: la respuesta enumera pasos o instrucciones.
     * Se pide más de una señal para no gesticular en cada respuesta larga.
     */
    fun esExplicacion(respuesta: String?): Boolean {
        val texto = respuesta?.trim().orEmpty()
        // Una respuesta de dos frases no es una explicación; tres pasos, sí.
        if (texto.length < 120) return false
        var señales = 0
        val bajo = texto.lowercase()

        if (Regex("(?m)^\\s*\\d+[.)]\\s+").findAll(texto).count() >= 2) señales += 2
        if (listOf("paso 1", "paso 2", "primer paso", "segundo paso").any { bajo.contains(it) }) señales += 2
        // «primero / luego / por último» encadenados ya son una explicación
        if (listOf("primero,", "primero ", "luego,", "luego ", "después,", "despues,", "por último", "por ultimo")
                .count { bajo.contains(it) } >= 2) señales += 2
        if (listOf("guiones", "pasos:", "instrucciones", "tutorial", "cómo hacer", "como hacer").any { bajo.contains(it) }) señales += 1
        if (Regex("(?m)^\\s*[-•*]\\s+").findAll(texto).count() >= 3) señales += 1

        return señales >= 2
    }

    private fun normalizar(texto: String?): String = texto
        ?.trim()
        ?.lowercase()
        ?.replace(Regex("^[¡!¿?\\s]+"), "")
        ?.replace(Regex("\\s+"), " ")
        .orEmpty()
}
