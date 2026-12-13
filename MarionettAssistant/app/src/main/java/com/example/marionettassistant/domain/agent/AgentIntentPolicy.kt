package com.example.marionettassistant.domain.agent

import java.text.Normalizer
import java.util.Locale

/**
 * Reglas pequeñas y deterministas para limitar las herramientas locales del agente.
 * Esta clase no ejecuta acciones ni accede a datos de Android.
 */
object AgentIntentPolicy {

    private val stopWords = setOf(
        "que", "como", "cuando", "donde", "cual", "cuales", "quien", "quienes",
        "para", "sobre", "desde", "entre", "esto", "esta", "este", "esas", "esos",
        "con", "por", "una", "uno", "unos", "unas", "los", "las", "del", "al",
        "mis", "tus", "sus", "les", "me", "te", "se", "nos", "era", "fue", "hay", "dice"
    )

    private val memoryIntentMarkers = setOf(
        "nota", "notas", "txt",
        "memoria", "recuerdo", "recuerdos", "recuerdas", "anote", "anotaste",
        "guarde", "guardaste", "mencione", "mencionaste", "dije", "dijiste",
        "conte", "contaste", "hablamos", "importado", "importe", "pregunte", "preguntaste", "chat", "historial",
        "conversacion", "conversaciones", "charla", "history", "conversation", "notes",
        "remember", "recall", "said", "told",
        "mentioned", "dijimos", "mencionamos", "comentamos"
    )
    private val localFileMarkers = setOf("archivo", "archivos", "documento", "documentos", "file", "files", "document")
    private val localFileContextMarkers = setOf(
        "mi", "mis", "mio", "mia", "mios", "mias", "my", "mine", "own", "importado", "importe",
        "importaste", "subi", "subiste", "cargue", "cargaste", "adjunte", "adjuntaste", "uploaded", "imported", "attached"
    )
    private val webSearchVerbs = setOf(
        "busca", "buscar", "busques", "busque", "busquen", "busqueda", "investiga", "investigar",
        "investigue", "investiguen", "consulta", "consultar", "consultes", "consulten", "encuentra",
        "encontrar", "search", "searching", "find", "lookup", "research"
    )
    private val webSourceMarkers = setOf("web", "internet", "google", "online", "enlinea", "browser")
    private val freshnessMarkers = setOf(
        "hoy", "actual", "actualmente", "actualizado", "actualizada", "ultima", "ultimas", "ultimo",
        "ultimos", "reciente", "recientes", "recientemente", "latest", "current", "today", "recent", "now", "breaking"
    )
    private val newsMarkers = setOf("noticia", "noticias", "novedad", "novedades", "news", "latest", "breaking")
    private val liveTopicMarkers = setOf("clima", "weather", "pronostico", "forecast", "bolsa", "stock", "acciones")
    private val freshTopicMarkers = setOf(
        "precio", "price", "cotizacion", "exchange", "rate", "dolar", "dollar", "sol", "version",
        "release", "resultado", "resultados", "population", "poblacion", "presidente"
    )
    private val localDateTimeMarkers = setOf("hora", "fecha", "date", "time", "clock")
    private val questionMarkers = setOf("que", "quien", "quienes", "cuando", "donde", "como", "cual", "cuales", "cuanto", "cuanta", "cuantos", "cuantas", "what", "who", "when", "where", "which", "how")
    private val negativeWebUse = Regex(
        """(?iu)\b(?:sin|without)\s+(?:(?:usar|utilizar|consultar|buscar|navegar|acceder|use|using|search(?:ing)?|browse|browsing|access(?:ing)?|consult(?:ing)?|look\s+up|going)\s+){1,2}(?:(?:la|el|the)\s+)?(?:web|internet|google|online|browser)\b"""
    )
    private val negativeWebSource = Regex(
        """(?iu)\b(?:sin|without)\s+(?:(?:la|el|the)\s+)?(?:web|browser)\b"""
    )
    private val negatedWebCommand = Regex(
        """(?iu)\b(?:no|not|never)\s+(?:(?:me|te|lo|la|the)\s+)?(?:busques?|buscar|busquen|investigues?|investigar|consultes?|consultar|uses?|utilices?|utilize|search|browse|access|consult|navigate|look\s+up)\b.{0,24}\b(?:web|internet|google|online|browser)\b"""
    )
    private val webNegationNormalizer = Regex(
        """(?iu)\b(?:do|does|did)\s+not\b|\b(?:don|doesn|didn|can|couldn|wouldn|shouldn|mustn|won)['’]t\b|\bcannot\b"""
    )

    private val explicitLocalRequest = Regex(
        """(?iu)\b(?:offline|off\s*line|localmente|en\s+(?:modo\s+)?local|solo\s+local|(?:usa|usar|utiliza|utilizar|ejecuta|ejecutar|use|using|run)\s+(?:el\s+)?modelo\s+local|(?:use|using|run)\s+(?:the\s+)?local\s+model|sin\s+(?:internet|conexion|nube)|without\s+(?:internet|cloud|groq)|locally|on[- ]device|no\s+(?:uses|use)\s+(?:groq|cloud|la\s+nube)|don['’]?t\s+use\s+(?:groq|the\s+cloud))\b"""
    )

    private val noteWriteCommands = setOf(
        "guarda", "guardar", "guardame", "guardalo", "guardala", "guardalos", "guardalas", "guardes", "guarde", "guarden",
        "anota", "anotar", "anotame", "anotalo", "anotala", "anotes", "anote", "anoten",
        "apunta", "apuntar", "apuntame", "apuntalo", "apuntala", "apuntes", "apunte", "apunten"
    )

    private val noteCompoundTaskWords = setOf(
        "archivo", "archivos", "documento", "documentos", "txt", "resumen", "resume",
        "resumir", "traduce", "traducir", "analiza", "analizar", "busca", "buscar",
        "lee", "leer", "extrae", "extraer", "compara", "comparar", "explica", "explicar",
        "dime", "consulta", "consultar", "abre", "abrir", "inicia", "iniciar", "lanza",
        "lanzar", "ejecuta", "ejecutar", "calendario", "recordatorio", "alarma", "alarm"
    )

    private val openImperativeWords = setOf("abre", "abreme", "inicia", "lanza", "ejecuta")
    private val openEnglishCommands = setOf("open", "launch", "start", "run")
    private val openInfinitiveWords = setOf(
        "abrir", "abrirme", "iniciar", "lanzar", "ejecutar", "open", "launch", "start", "run", "ver"
    )
    private val openRequestWords = setOf(
        "quiero", "quisiera", "necesito", "puedes", "podrias", "podria", "gustaria",
        "can", "could", "please", "want", "need"
    )
    private val negationWords = setOf("no", "nunca", "jamas", "not", "never", "dont")
    private val noteContextWords = setOf(
        "que", "como", "cuando", "when", "why", "significa", "significado", "palabra", "frase", "ejemplo",
        "imagina", "imaginemos", "supongamos", "dije", "dijiste", "dijo", "mencione", "quieres", "quiere", "quieren",
        "mencionaste", "if", "say", "said", "si", "deberia", "deberias", "deberiamos",
        "debo", "puedo", "conviene", "recomiendas", "recomienda", "seria", "should", "whether"
    )
    private val openContextWords = setOf(
        "ejemplo", "ejemplos", "imagina", "imaginemos", "imagine", "suppose",
        "supongamos", "hipotetico", "hipotetica", "dije", "dijiste", "dijo",
        "mencione", "mencionaste", "said", "saying", "digo", "dijera", "dijese",
        "frase", "palabra", "significa", "significado", "say", "should", "would", "might", "maybe",
        "deberia", "deberias", "deberiamos", "debo", "puedo", "conviene", "recomiendas", "seria",
        "will", "going", "gonna", "si", "tell", "tells", "dime", "decir", "decirme", "ask", "asked"
    )
    private val hypotheticalOpenRequest = Regex(
        "\\b(?:what\\s+if|if\\s+i\\s+(?:say|said)|si\\s+(?:yo\\s+)?(?:digo|dijera|dijese))\\b"
    )
    private val simpleOpenFillerWords = setOf(
        "la", "el", "app", "aplicacion", "de", "por", "favor", "puedes", "podrias",
        "podria", "quiero", "quisiera", "necesito", "mi", "en", "ahora", "telefono", "celular",
        "google", "online", "can", "could", "please", "the", "you", "i"
    )

    private val alarmTargets = setOf("alarma", "alarm", "despertador")
    private val alarmDirectCommands = setOf(
        "pon", "ponme", "configura", "configurame", "programa", "programame", "establece",
        "estableceme", "activa", "activame", "despierta", "despiertame", "wake", "set"
    )
    private val alarmInfinitives = setOf(
        "poner", "configurar", "programar", "establecer", "activar", "despertar"
    )
    private val alarmFillerWords = setOf(
        "a", "las", "la", "el", "una", "un", "me", "por", "favor", "para", "en", "de",
        "an", "the", "for", "am", "pm", "at", "my", "up", "please", "you", "quiero",
        "quisiera", "puedes", "podrias"
    )
    private val calendarActions = setOf(
        "abre", "abrir", "crea", "creame", "crear", "agenda", "agendar", "agendame",
        "programa", "programame", "programar", "pon", "ponme", "anade", "anadir", "añade",
        "add", "create", "open", "schedule"
    )
    private val calendarTargets = setOf(
        "calendario", "calendar", "evento", "event", "cita", "appointment", "reunion", "meeting",
        "compromiso", "recordatorio", "reminder"
    )
    private val calendarSecondaryActions = setOf(
        "busca", "buscar", "dime", "di", "consulta", "consultar", "guarda", "guardar",
        "anota", "anotar", "apunta", "apuntar", "resume", "resumir", "traduce", "traducir",
        "inicia", "iniciar", "lanza", "lanzar", "ejecuta", "ejecutar", "tell", "tells",
        "say", "said", "ask", "search", "find", "look", "check", "get", "fetch", "summarize",
        "translate", "save", "store", "write", "play", "start", "run"
    )

    private val separators = Regex("[^\\p{L}\\p{N}]+")
    private val combiningMarks = Regex("\\p{M}+")

    /**
     * Saludos del día (buenos días…) — disparan el dato en vivo automático
     * (clima + noticias) en la respuesta de ella: autonomía v1.64.24.
     * Conservador: frases cortas que empiezan con un saludo.
     */
    fun esSaludoDelDia(texto: String): Boolean {
        val t = texto.lowercase().trim().trim('¿', '¡', ' ', '.', '!', '?', ',', ':')
        if (t.isEmpty() || t.length > 45) return false
        val prefijos = listOf(
            "buenos días", "buen dia", "buen día",
            "buenas tardes", "buenas noches", "buenas", "hola"
        )
        // Contiene («hey buenos días») además de igualar o empezar.
        return prefijos.any {
            t == it || t.startsWith("$it ") || t.startsWith("$it,") || t.contains(" $it")
        }
    }

    fun normalizar(texto: String): String = Normalizer
        .normalize(texto.lowercase(Locale.ROOT), Normalizer.Form.NFD)
        .replace(combiningMarks, "")

    // ── G4 — ENTRENAMIENTO EN VIVO (parseo puro; la ejecución vive en
    // ChatViewModel/ReglasStore). Conservador: frases ENTERAS ancladas. ──

    data class ReglaPedido(
        val alta: Boolean,     // true = guardar; false = olvidar
        val tipo: String,      // "cuando" | "nunca" | "siempre" | "" (baja)
        val contenido: String
    )

    private fun contenidoLimpio(bruto: String): String? {
        val c = bruto.trim()
            .trim('¿', '¡', '.', '!', '?', ';', ':', ',', '"', '„')
            .replace(Regex("\\s+"), " ")
            .trim()
        return if (c.length in 4..180) c else null
    }

    /**
     * «cuando te diga X, haz Y» · «nunca hagas Z» · «siempre haz W» ·
     * «olvida la regla …». null si no es UN pedido de regla claro
     * (cualquier duda → null y el mensaje sigue su camino normal).
     */
    fun parsearRegla(solicitud: String): ReglaPedido? {
        val n = normalizar(solicitud).trim()
        if (n.isEmpty() || n.length > 240) return null

        // BAJA — exige la palabra regla/orden/instrucción (conservadora).
        val baja = Regex(
            """^(?:olvida|borra|elimina|quita|desactiva|ya\s+no\s+quieras?)\s+""" +
            """(?:la\s+)?(?:regla|orden|instruccion)\s+(?:sobre\s+|que\s+|para\s+|de\s+|a\s+)?(.+)$"""
        ).find(n)
        if (baja != null) {
            val c = contenidoLimpio(baja.groupValues[1]) ?: return null
            return ReglaPedido(alta = false, tipo = "", contenido = c)
        }

        // CUANDO — exige la coma («cuando te diga X, haz Y»).
        val cuando = Regex(
            """^(?:cuando|si)\s+(?:te\s+)?(?:diga|digo|se\s+diga|lo\s+diga)\s+(.+?)\s*,\s*""" +
            """(?:haz|hazme|di|dime|responde|respondeme|contesta|haga)\s+(.+)$"""
        ).find(n)
        if (cuando != null) {
            val gatillo = contenidoLimpio(cuando.groupValues[1]) ?: return null
            val accion = contenidoLimpio(cuando.groupValues[2]) ?: return null
            return ReglaPedido(
                alta = true, tipo = "cuando",
                contenido = "cuando te diga «$gatillo», $accion"
            )
        }

        // NUNCA.
        val nunca = Regex(
            """^(?:nunca|ya\s+nunca|que\s+nunca)\s+(?:hagas|haga|hables|digas|ignores)\s+(.+)$"""
        ).find(n)
        if (nunca != null) {
            val c = contenidoLimpio(nunca.groupValues[1]) ?: return null
            return ReglaPedido(alta = true, tipo = "nunca", contenido = c)
        }

        // SIEMPRE — verbos de pedido cortos (el resto no es orden de regla).
        val siempre = Regex(
            """^siempre\s+(?:haz|hazme|di|dime|responde|respondeme|contesta|recuerda|avisa)\s+(.+)$"""
        ).find(n)
        if (siempre != null) {
            val c = contenidoLimpio(siempre.groupValues[1]) ?: return null
            return ReglaPedido(alta = true, tipo = "siempre", contenido = c)
        }

        return null
    }

    // ── G5 — OJOS LOCALES: «mira mi pantalla…» (parseo puro). ──

    /**
     * «mira/describe/revisa mi pantalla…» o «¿qué ves en mi pantalla?».
     * Conservador: exige la palabra «pantalla» y frase anclada — cualquier
     * duda → false y el mensaje sigue su camino normal.
     */
    fun esSolicitudMirarPantalla(solicitud: String): Boolean {
        val n = normalizar(solicitud).trim()
        if (n.isEmpty() || n.length > 240) return false
        val marcador = Regex(
            """^(?:mira|describe|revisa|observa)\s+(?:mi|la)\s+pantalla"""
        )
        val consulta = Regex(
            """^(?:que ves|que hay)\s+en\s+(?:mi|la)\s+pantalla$"""
        )
        return marcador.containsMatchIn(n) || consulta.containsMatchIn(n)
    }

    /**
     * La pregunta CONCRETA tras el marcador (conserva acentos y mayúsculas
     * del original): «mira mi pantalla, ¿dónde está el botón?» → «¿dónde
     * está el botón?». null = pregunta genérica (la usa el llamador).
     */
    fun preguntaDePantalla(solicitud: String): String? {
        val m = Regex(
            """(?i)^\s*[¿¡]?\s*(?:mira|describe|revisa|observa)\s+(?:mi\s+|la\s+)?""" +
            """pantalla\b[^,;:]*[,;:]*\s*(.*)$"""
        ).find(solicitud) ?: return null
        val resto = m.groupValues[1]
            .trim()
            .trim('¿', '?', '¡', '!', '.', ',', ';', ':')
            .trim()
        return if (resto.length in 4..400) resto else null
    }

    /** «¿qué reglas tengo?» / «¿cuáles órdenes me has guardado?» */
    fun esConsultaReglas(solicitud: String): Boolean {
        val n = normalizar(solicitud).trim()
        return Regex(
            """^(?:que|cuales)\s+(?:reglas|ordenes|instrucciones)\s+""" +
            """(?:tengo|hay|me\s+has\s+guardado|me\s+has\s+enseñado)"""
        ).containsMatchIn(n)
    }

    // ── G9 — FECHAS QUE IMPORTAN (parseo puro; la ejecución vive en
    // ChatViewModel/RitualesStore). Conservador: fechas ENTERAS ancladas. ──

    data class FechaPedido(
        val alta: Boolean,     // true = guardar; false = olvidar
        val tipo: String,      // "cumpleanos" | "aniversario"
        val nombre: String,    // "" = suyo («mi cumpleaños»)
        val dia: Int,
        val mes: Int,          // 1..12
        val anioDesde: Int     // 0 si no se dijo
    )

    /** Valores de tipo de fecha — FUENTE ÚNICA (RitualesStore los aliasa).
     *  v1.64.58: aquí estaban usados sin definir → build roto (4 errores). */
    const val TIPO_CUMPLEANOS = "cumpleanos"
    const val TIPO_ANIVERSARIO = "aniversario"

    private val MESES_ES = mapOf(
        "enero" to 1, "febrero" to 2, "marzo" to 3, "abril" to 4,
        "mayo" to 5, "junio" to 6, "julio" to 7, "agosto" to 8,
        "septiembre" to 9, "setiembre" to 9, "octubre" to 10,
        "noviembre" to 11, "diciembre" to 12
    )

    /**
     * «el cumpleaños de mamá es el 12 de marzo» · «mi cumpleaños es el 5 de mayo» ·
     * «nuestro aniversario es el 1 de junio» · «cumpleaños de papá 5/05» ·
     * «olvida el cumpleaños de mamá». null si no es UN pedido de fecha claro
     * (cualquier duda → null y el mensaje sigue su camino normal).
     *
     * El nombre se extrae del original (conserva acentos: «mamá» no
     * viaja como «mama»); la estructura se parsea normalizada.
     */
    fun parsearFechaImportante(solicitud: String): FechaPedido? {
        val n = normalizar(solicitud)
            .trim('¿', '¡', '«', '»', '"', '\'', ' ', '.', '!', '?', ',', ':')
        if (n.isEmpty() || n.length > 200) return null

        // BAJA — exige la palabra cumpleaños/aniversario (conservadora).
        // La fecha es opcional: sin ella, la VM resuelve por tipo+nombre.
        val baja = Regex(
            """^(?:olvida|borra|elimina|quita)\s+(?:el\s+)?""" +
            """(?:cumpleanos|cumple|aniversario)(?:\s+de\s+([^,.;:]+))?$"""
        ).find(n)
        if (baja != null) {
            val nombre = nombreEnOriginal(solicitud)
                ?: baja.groupValues[1]?.trim()?.takeIf { it.length in 2..40 }
                ?: ""
            val tipo = if (baja.value.contains("aniversario")) TIPO_ANIVERSARIO
                       else TIPO_CUMPLEANOS
            val f = Regex(
                """(\d{1,2})\s*(?:de\s+|/)\s*([a-z]+|\d{1,2})"""
            ).find(n)
            val dia = f?.groupValues?.get(1)?.toIntOrNull()?.takeIf { it in 1..31 } ?: 0
            val mes = f?.groupValues?.get(2)?.let { mesDe(it) } ?: 0
            return FechaPedido(alta = false, tipo = tipo, nombre = nombre,
                dia = dia, mes = mes, anioDesde = 0)
        }

        // ALTA — «…cumpleaños [de X] [es] el D de MES [de AAAA]» o «D/MES».
        val alta = Regex(
            """^(?:guarda|recuerda|apunta|anota|anade|fija)?\s*(?:que\s+)?""" +
            """(?:el\s+)?(?:(mi|nuestro|nuestra)\s+)?""" +
            """(cumpleanos|cumple|aniversario)""" +
            """(?:\s+de\s+([^,.;:]+?))?""" +
            """\s+(?:es\s+)?(?:el\s+)?(\d{1,2})\s*(?:de\s+|/)\s*""" +
            """([a-z]+|\d{1,2})(?:\s+(?:de\s+)?(\d{4}))?\s*[.!?]?$"""
        ).find(n) ?: return null

        val tipo = if (alta.groupValues[2].startsWith("aniversario")) TIPO_ANIVERSARIO
                   else TIPO_CUMPLEANOS
        val dia = alta.groupValues[4].toIntOrNull() ?: return null
        val mes = mesDe(alta.groupValues[5]) ?: return null
        if (dia !in 1..31) return null
        val anio = alta.groupValues[6].toIntOrNull() ?: 0
        if (anio != 0 && anio !in 1900..2100) return null

        // Nombre: «de X» en el original si lo hay; si no, el posesivo manda "".
        val nombre = nombreEnOriginal(solicitud)
            ?: alta.groupValues[3]?.trim()?.takeIf { it.length in 2..40 }
            ?: ""
        return FechaPedido(alta = true, tipo = tipo, nombre = nombre,
            dia = dia, mes = mes, anioDesde = anio)
    }

    private fun mesDe(token: String): Int? =
        token.toIntOrNull()?.takeIf { it in 1..12 }
            ?: MESES_ES[token.lowercase(Locale.ROOT)]

    /** «cumpleaños de mamá» → «mamá» (del texto ORIGINAL, con acentos). */
    private fun nombreEnOriginal(solicitud: String): String? {
        val m = Regex(
            """(?i)(?:cumpleaños|cumple|aniversario)\s+de\s+""" +
            """([^,.;:]+?)(?=\s+es\s+|\s+(?:el\s+)?\d|\s*$)"""
        ).find(solicitud) ?: return null
        val limpio = m.groupValues[1].trim()
            .trim('¿', '¡', '?', '!', '.', ',', ';', ':')
            .replace(Regex("""\s+"""), " ")
        return limpio.takeIf { it.length in 2..40 }
    }

    /** «¿qué fechas tienes?» / «¿recuerdas mis cumpleaños?» (conservador). */
    fun esConsultaFechas(solicitud: String): Boolean {
        val n = normalizar(solicitud)
            .trim('¿', '¡', '«', '»', '"', '\'', ' ', '.', '!', '?', ',', ':')
        if (n.isEmpty() || n.length > 80) return false
        return Regex(
            """^(?:que|cuales|dime|cuenta)\s+(?:fechas|cumpleanos|aniversarios)""" +
            """(?:\s+(?:tienes|guardadas|recuerdas|llevas))?"""
        ).containsMatchIn(n) ||
        Regex(
            """^recuerdas\s+(?:mis\s+)?(?:fechas|cumpleanos|aniversarios)"""
        ).containsMatchIn(n)
    }

    fun terminosBusqueda(texto: String): List<String> = normalizar(texto)
        .split(separators)
        .filter { it.length >= 3 && it !in stopWords }
        .distinct()
        .take(8)

    /** Solo permite consultar recuerdos si el mensaje actual alude a datos guardados. */
    fun permiteBuscarMemoria(solicitudActual: String): Boolean {
        val palabras = normalizar(solicitudActual).split(separators)
        val referenciaALoDicho = palabras.any { it in setOf("say", "tell") } && "did" in palabras
        return palabras.any { it in memoryIntentMarkers } || referenciaALoDicho ||
            (palabras.any { it in localFileMarkers } && palabras.any { it in localFileContextMarkers })
    }

    // ── G13 — RITUALES SEMANALES: «cada viernes brindis» ─────────────────────

    /** Pedido de ritual semanal: máscara de días (bit = DAY_OF_WEEK − 1), hora y título. */
    data class RitualSemanal(
        val daysMask: Int,
        val hora: Int,
        val minuto: Int,
        val titulo: String
    )

    /** Hora por defecto cuando no la dicen: 19:00 — la noche de él. */
    const val RITUAL_HORA_DEFECTO = 19

    /** Día ES → bit de la máscara (domingo = 0 … sábado = 6; el bit es DAY_OF_WEEK − 1). */
    private val DIAS_RITUAL = mapOf(
        "domingo" to 0, "doming" to 0,
        "lunes" to 1, "lune" to 1,
        "martes" to 2, "marte" to 2,
        "miercoles" to 3, "miercole" to 3,
        "jueves" to 4, "jueve" to 4,
        "viernes" to 5, "vierne" to 5,
        "sabado" to 6, "sab" to 6
    )

    private val NOMBRES_DIA = listOf(
        "domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"
    )

    /**
     * «cada viernes brindis» / «todos los martes a las 8 gym» → [RitualSemanal].
     * Conservador: exige «cada/todos los/todas las» + día ES + título (2..160).
     * Hora opcional (`a las H[:MM]` + mañana/tarde/noche); sin hora →19:00.
     */
    fun parsearRitualSemanal(solicitud: String): RitualSemanal? {
        val n = normalizar(solicitud)
            .trim('¿', '¡', '«', '»', '"', '\'', ' ', '.', '!', '?', ',', ':')
        if (n.isEmpty() || n.length > 200) return null
        val m = Regex(
            """^(?:cada|todos los|todas las)\s+([a-z]+)""" +
                """(?:\s+a\s+las\s*(\d{1,2})(?:[:\s](\d{2}))?""" +
                """(?:\s+(?:de\s+la\s+)?(manana|tarde|noche))?)?""" +
                """\s+(.+)$"""
        ).find(n) ?: return null
        val bit = DIAS_RITUAL[m.groupValues[1]] ?: return null
        var hora = m.groupValues[2].toIntOrNull() ?: RITUAL_HORA_DEFECTO
        val minuto = m.groupValues[3].toIntOrNull() ?: 0
        if (minuto !in 0..59) return null
        when (m.groupValues[4]) {
            "tarde", "noche" -> if (hora in 1..11) hora += 12
            // «de la mañana»: la hora se queda como está
        }
        if (hora !in 0..23) return null
        val titulo = m.groupValues[5].trim()
            .trim('¿', '¡', '?', '!', '.', ',', ';', ':')
            .replace(Regex("""\s+"""), " ")
        if (titulo.length !in 2..160) return null
        return RitualSemanal(
            daysMask = 1 shl bit,
            hora = hora,
            minuto = minuto,
            titulo = titulo
        )
    }

    /** Nombre del día de una máscara de UN solo bit (null si no lo es). */
    fun diaRitual(daysMask: Int): String? {
        if (daysMask !in 1..127 || (daysMask and (daysMask - 1)) != 0) return null
        return NOMBRES_DIA[Integer.numberOfTrailingZeros(daysMask)]
    }

    /** «¿qué rituales tienes?» / «lista mis rituales» (conservador). */
    fun esConsultaRituales(solicitud: String): Boolean {
        val n = normalizar(solicitud)
            .trim('¿', '¡', '«', '»', '"', '\'', ' ', '.', '!', '?', ',', ':')
        if (n.isEmpty() || n.length > 80) return false
        return Regex(
            """^(?:que|cuales|dime|lista|cuenta)\s+(?:mis\s+|tus\s+)?rituales"""
        ).containsMatchIn(n)
    }

    // ── M18-bis — DISPOSITIVOS por voz (G15): parseo PURO y conservador.
    //    «enciende la luz del salón» / «apaga el enchufe» / «sube la luz
    //    al70%» / «avísame en la tablet». Sin modelo, sin azar. ──

    /** Pedido de dispositivo: acción (encender|apagar|nivel|avisar) + objeto. */
    data class DispositivoPedido(
        val accion: String,
        val nombre: String?,
        val nivel: Int?
    )

    private val dispositivoObjetos = setOf(
        "luz", "luces", "lampara", "lamparas", "bombilla", "enchufe", "enchufes",
        "tomacorriente", "tablet", "celular", "movil", "telefono", "sensor",
        "dispositivo", "dispositivos", "ventilador", "salon", "cuarto",
        "escritorio", "dormitorio", "cocina", "bano"
    )
    private val dispositivoEncender = setOf(
        "enciende", "encender", "encienda", "prende", "prender", "prend",
        "activa", "activar", "conecta", "conectar"
    )
    private val dispositivoApagar = setOf(
        "apaga", "apagar", "apague", "apagues", "apaguen", "apago",
        "desconecta", "desconectar", "desconecto"
    )
    private val dispositivoNivel = setOf(
        "sube", "subir", "suba", "baja", "bajar", "baje", "pon", "pone",
        "poner", "ponga", "aumenta", "aumentar", "reduce", "reducir",
        "ajusta", "ajustar"
    )
    private val dispositivoAvisar = setOf("avisa", "avisame", "aviseme", "avisar")
    private val dispositivoDestinoAviso = setOf("tablet", "celular", "movil", "telefono")

    fun parsearDispositivo(solicitud: String): DispositivoPedido? {
        val t = normalizar(solicitud)
        if (t.isEmpty() || t.length > 120) return null
        val pos = dispositivoObjetos
            .mapNotNull { p -> t.indexOf(p).takeIf { i -> i >= 0 } }
            .minOrNull() ?: return null // conservador: sin objeto no hay pedido
        val nivel = Regex("""(\d{1,3})\s*%""").find(t)
            ?.groupValues?.get(1)?.toIntOrNull()?.coerceIn(0, 100)
        val tiene = { verbos: Set<String> -> verbos.any { v -> t.contains(v) } }
        val accion = when {
            tiene(dispositivoAvisar) &&
                dispositivoDestinoAviso.any { d -> t.contains(d) } -> "avisar"
            nivel != null && tiene(dispositivoNivel) -> "nivel"
            tiene(dispositivoApagar) -> "apagar"
            tiene(dispositivoEncender) -> "encender"
            else -> return null // conservador: verbo claro o nada
        }
        val nombre = t.substring(pos)
            .replace(Regex("""\s+(?:a|al)\s*\d{1,3}\s*%?$"""), "")
            .trim(' ', '.', ',', '?', '!', '¿', '¡')
            .ifEmpty { null }
        return DispositivoPedido(accion = accion, nombre = nombre, nivel = nivel)
    }

    /**
     * M18-bis — empareja el nombre hablado con los ids/nombres VIVOS del
     * panel de dispositivos. Conservador: sin coincidencia → null (la VM lo dice claro).
     * Acentos ignorados; «luz del salon» casa con «demo.luz_salon».
     */
    fun resolverDispositivo(nombre: String?, candidatos: List<String>): String? {
        if (nombre == null || candidatos.isEmpty()) return null
        // Alias del habla: «lámpara»/«bombilla» SON «luz» para ella.
        fun ali(s: String): String = normalizar(s)
            .replace(Regex("""\b(?:lamparas?|bombillas?)\b"""), "luz")
        val n = ali(nombre)
        candidatos.find { ali(it) == n }?.let { return it }
        candidatos.find { c ->
            val nc = ali(c)
            nc.contains(n) || n.contains(nc)
        }?.let { return it }
        val nTok = n.split(Regex("[^a-z0-9]+"))
            .filter { it.isNotEmpty() && it !in stopWords && it.length > 2 }
        if (nTok.isEmpty()) return null
        return candidatos.find { c ->
            // Mismo filtro en los tokens del candidato: sin él, «la» (de
            // «Sensor de la sala») casa con «lampara» por subcadena.
            val cTok = ali(c).split(Regex("[^a-z0-9]+"))
                .filter { it.isNotEmpty() && it !in stopWords && it.length > 2 }
            nTok.all { a -> cTok.any { b -> b.contains(a) || a.contains(b) } }
        }
    }

    /** «¿qué dispositivos tienes?» / «estado de los dispositivos». */
    fun esConsultaDispositivos(solicitud: String): Boolean {
        val n = normalizar(solicitud)
            .trim('¿', '¡', '«', '»', '"', '\'', ' ', '.', '!', '?', ',', ':')
        if (n.isEmpty() || n.length > 80) return false
        return Regex(
            """^(?:que|cuales|dime|lista|muestra|cuenta)\s+(?:los\s+|las\s+|mis\s+|tus\s+)?dispositivos"""
        ).containsMatchIn(n) || Regex(
            """^(?:estado|como\s+esta)\s+(?:de\s+)?(?:los\s+|las\s+|mis\s+|tus\s+)?dispositivos"""
        ).containsMatchIn(n)
    }

    // ── M18-bis — COMPARTIR por voz (G14): «comparte los planos». ──

    /** Devuelve el objeto a compartir: planos|captura|archivos|mensaje. */
    fun parsearCompartir(solicitud: String): String? {
        val t = normalizar(solicitud)
        if (t.isEmpty() || t.length > 120) return null
        if (!Regex("""\bcompart\w*\b""").containsMatchIn(t)) return null
        return when {
            "plano" in t || "casa" in t -> "planos"
            "captura" in t || "foto" in t || "pantalla" in t -> "captura"
            "archivo" in t || "documento" in t -> "archivos"
            "mensaje" in t || "texto" in t -> "mensaje"
            else -> null // conservador: «comparte» suelto no basta
        }
    }

    /** Solo habilita la búsqueda web ante petición de búsqueda o una pregunta claramente actual. */
    fun esSolicitudBusquedaWeb(solicitud: String): Boolean {
        val normalizada = webNegationNormalizer.replace(normalizar(solicitud), "not")
        if (negativeWebUse.containsMatchIn(normalizada) ||
            negativeWebSource.containsMatchIn(normalizada) ||
            negatedWebCommand.containsMatchIn(normalizada)
        ) return false

        val palabras = normalizada.split(separators)
        val indiceBusqueda = palabras.indexOfFirst { it in webSearchVerbs }
        val fuenteWeb = palabras.any { it in webSourceMarkers }
        val referenciaLocal = permiteBuscarMemoria(solicitud)

        if (indiceBusqueda >= 0) {
            val negada = palabras.take(indiceBusqueda).takeLast(4).any {
                it in negationWords || it == "sin"
            }
            if (negada) return false
            if (fuenteWeb) return true
            if (!referenciaLocal) return true
        }
        if (referenciaLocal || fuenteWeb && indiceBusqueda < 0) return false

        val pregunta = solicitud.contains('?') || palabras.any { it in questionMarkers }
        val temaVivo = palabras.any { it in liveTopicMarkers }
        if (temaVivo) return true
        val noticia = palabras.any { it in newsMarkers }
        if (noticia) return true

        val fechaOHoraLocal = palabras.any { it in localDateTimeMarkers }
        if (fechaOHoraLocal) return false
        val actualidad = palabras.any { it in freshnessMarkers }
        val temaActual = palabras.any { it in freshTopicMarkers }
        return pregunta && (actualidad || temaActual)
    }

    /** Elige procesamiento en el dispositivo solo ante una preferencia local explícita. */
    fun esSolicitudSoloLocal(solicitud: String): Boolean =
        explicitLocalRequest.containsMatchIn(normalizar(solicitud))

    /** Un sustantivo como «nota» no equivale a una orden para escribir una nota. */
    fun esOrdenGuardarNota(solicitud: String): Boolean {
        val normalizado = normalizar(solicitud).trim()
        if (normalizado.startsWith("nota:")) return true

        val palabras = normalizado.split(separators)
        val indicesOrden = palabras.mapIndexedNotNull { indice, palabra ->
            indice.takeIf { palabra in noteWriteCommands }
        }
        val indiceOrden = indicesOrden.firstOrNull() ?: return false
        val palabrasPrevias = palabras.take(indiceOrden)
        if (palabrasPrevias.any { it in negationWords }) return false
        if (indicesOrden.drop(1).any { indice ->
                palabras[indice] !in setOf("guardar", "anotar", "apuntar") &&
                    palabras.subList((indice - 4).coerceAtLeast(0), indice).any { it in negationWords }
            }
        ) return false
        val contexto = palabrasPrevias.filter { it in noteContextWords }
        if (contexto.isEmpty()) return true

        val preambulo = palabrasPrevias.dropLastWhile { it == "me" }
        val ultimoContextoEsSubjuntivo = preambulo.lastOrNull() == "que" &&
            preambulo.dropLast(1).lastOrNull() in setOf("quiero", "quisiera", "necesito", "gustaria") &&
            contexto.all { it == "que" }
        return ultimoContextoEsSubjuntivo
    }

    /** Los pedidos de varios pasos pasan al agente; las notas simples siguen siendo locales. */
    fun esOrdenGuardarNotaSimple(solicitud: String): Boolean {
        if (!esOrdenGuardarNota(solicitud)) return false
        val normalizado = normalizar(solicitud).trim()
        if (normalizado.startsWith("nota:")) return true
        val palabras = normalizado.split(separators)
        return palabras.none { it in noteCompoundTaskWords }
    }

    fun extraerContenidoNota(solicitud: String): String {
        val prefijo = Regex(
            """(?iu)^\s*[¿¡]?\s*(?:(?:por\s+favor|please)\s*[,;:]?\s*)?(?:(?:quiero|quisiera|necesito|me\s+gustar[ií]a|puedes|podr[ií]as|podr[ií]a)\s+(?:que\s+)?)?(?:me\s+)?(?:nota(?:s)?\s*:\s*|guardar|gu[aá]rda(?:me|lo|la|los|las)?|guardes|guarde|guarden|anotar|an[oó]ta(?:me|lo|la)?|anotes|anote|anoten|apuntar|ap[uú]nta(?:me|lo|la)?|apuntes|apunte|apunten)(?:\s+(?:que|esto|eso|lo\s+siguiente))?\s*[:;,]?\s*"""
        )
        val contenido = prefijo.replaceFirst(solicitud.trim(), "")
            .trim()
            .trim(',', ';', ':', '.', '!', '?')
        return if (normalizar(contenido) in setOf("esto", "eso", "lo siguiente")) {
            ""
        } else {
            contenido
        }
    }

    /** Un lanzamiento solo se autoriza si el mensaje actual lo pide de forma afirmativa. */
    fun esOrdenAbrirApp(solicitud: String, app: String): Boolean {
        val normalizado = normalizar(solicitud)
            .replace("don't", "dont")
            .replace("don’t", "dont")
        if (hypotheticalOpenRequest.containsMatchIn(normalizado)) return false
        val palabras = normalizado.split(separators)
        if (palabras.any { it in negationWords }) return false

        val aliasApp = when (normalizar(app)) {
            "youtube" -> setOf("youtube", "yt")
            "minecraft" -> setOf("minecraft")
            "albion" -> setOf("albion", "albiononline")
            "drive" -> setOf("drive")
            else -> return false
        }
        val indiceApp = palabras.indexOfFirst { it in aliasApp }
        if (indiceApp < 0) return false
        val verbos = openImperativeWords + openInfinitiveWords
        val indiceVerbo = palabras.indexOfFirst { it in verbos }
        if (indiceVerbo < 0 || indiceVerbo > indiceApp) return false

        val prefijo = palabras.take(indiceVerbo)
        if (prefijo.any { it in openContextWords || it in setOf("como", "how") }) return false
        val hayPreguntaInformativa = prefijo.any { it in setOf("que", "what", "which") }
        if (hayPreguntaInformativa) return false

        val esImperativoEspanol = palabras.take(indiceApp).any { it in openImperativeWords }
        val esComandoDirectoIngles = palabras[indiceVerbo] in openEnglishCommands &&
            prefijo.all { it in setOf("please", "kindly") }
        val peticionEspanola = prefijo.any {
            it in setOf("quiero", "quisiera", "necesito", "puedes", "podrias", "podria", "gustaria")
        }
        val peticionIngles = "please" in prefijo ||
            (prefijo.any { it in setOf("can", "could") } && "you" in prefijo) ||
            (prefijo.any { it in setOf("want", "need") } && "i" in prefijo)
        val esPeticionConInfinitivo = palabras.take(indiceApp).any { it in openInfinitiveWords } &&
            (peticionEspanola || peticionIngles)
        return esImperativoEspanol || esComandoDirectoIngles || esPeticionConInfinitivo
    }

    /** Solo comandos sencillos se resuelven sin pasar por el modelo. */
    fun esOrdenAbrirAppSimple(solicitud: String, app: String): Boolean {
        if (!esOrdenAbrirApp(solicitud, app)) return false
        val palabras = normalizar(solicitud).split(separators)
        val palabrasApp = when (normalizar(app)) {
            "youtube" -> setOf("youtube", "yt")
            "minecraft" -> setOf("minecraft")
            "albion" -> setOf("albion", "albiononline")
            "drive" -> setOf("drive", "google")
            else -> emptySet()
        }
        val permitidas = palabrasApp + openImperativeWords + openInfinitiveWords +
            openRequestWords + simpleOpenFillerWords
        return palabras.size <= 10 && palabras.all { it in permitidas }
    }

    private fun esConsultaCapacidadEnPrimeraPersona(palabras: List<String>): Boolean =
        palabras.any { it in setOf("can", "could", "may") } && "i" in palabras

    /** Solo comandos inequívocos de alarma llegan a la ruta rápida que abre el reloj del sistema. */
    fun esOrdenAlarmaSimple(solicitud: String): Boolean {
        val palabras = normalizar(solicitud).split(separators)
        if (palabras.any { it in negationWords || it in openContextWords } ||
            esConsultaCapacidadEnPrimeraPersona(palabras)
        ) return false
        if (permiteBuscarMemoria(solicitud) || palabras.any { it in setOf("como", "how", "que", "what") }) {
            return false
        }

        val indiceTarget = palabras.indexOfFirst { it in alarmTargets }
        val indiceDespertar = palabras.indexOfFirst { it in setOf("despierta", "despiertame", "wake") }
        val comandoDirecto = palabras.indexOfFirst { it in alarmDirectCommands }
        val comandoInfinitivo = palabras.indexOfFirst { it in alarmInfinitives }
        val indiceComando = when {
            comandoDirecto >= 0 -> comandoDirecto
            comandoInfinitivo >= 0 && palabras.any { it in openRequestWords } -> comandoInfinitivo
            else -> indiceDespertar
        }
        if (indiceComando < 0) return false
        if (indiceTarget < 0 && indiceDespertar < 0) return false
        if (indiceTarget >= 0 && indiceComando > indiceTarget) return false

        val palabrasPermitidas = alarmTargets + alarmDirectCommands + alarmInfinitives +
            alarmFillerWords + openRequestWords
        return palabras.all { it in palabrasPermitidas || it.all { caracter -> caracter.isDigit() } }
    }

    /** El calendario solo se abre ante una orden explícita, no por mencionar su nombre. */
    fun esOrdenCalendarioSimple(solicitud: String): Boolean {
        val palabras = normalizar(solicitud).split(separators)
        if (palabras.any { it in negationWords || it in openContextWords } ||
            esConsultaCapacidadEnPrimeraPersona(palabras)
        ) return false
        if (permiteBuscarMemoria(solicitud) || palabras.any { it in setOf("como", "how", "que", "what") }) {
            return false
        }

        val indiceAccion = palabras.indexOfFirst { it in calendarActions }
        val indiceObjetivo = palabras.indexOfFirst { it in calendarTargets }
        if (indiceAccion < 0 || indiceObjetivo < 0 || indiceAccion > indiceObjetivo) return false
        if (palabras.count { it in calendarActions } != 1) return false
        return palabras.none { it in calendarSecondaryActions }
    }

    fun puntuarCoincidencias(terminos: List<String>, texto: String): Int {
        if (terminos.isEmpty()) return 0
        val contenidoNormalizado = normalizar(texto)
        return terminos.count { contenidoNormalizado.contains(it) }
    }

    /** Devuelve un fragmento acotado alrededor de la primera coincidencia aproximada. */
    fun fragmento(texto: String, terminos: List<String>, maxCaracteres: Int): String {
        if (texto.isEmpty() || maxCaracteres <= 0) return ""
        if (texto.length <= maxCaracteres) return texto.replace(Regex("\\s+"), " ").trim()

        val contenidoNormalizado = normalizar(texto)
        val posicion = terminos
            .mapNotNull { termino -> contenidoNormalizado.indexOf(termino).takeIf { it >= 0 } }
            .minOrNull()
            ?.coerceAtMost(texto.length)
            ?: 0

        var inicio = (posicion - maxCaracteres / 3).coerceAtLeast(0)
        if (inicio > 0) {
            val siguienteEspacio = texto.indexOf(' ', inicio)
            if (siguienteEspacio in 0 until (inicio + 40).coerceAtMost(texto.length)) {
                inicio = siguienteEspacio + 1
            }
        }
        val fin = minOf(texto.length, inicio + maxCaracteres)
        val prefijo = if (inicio > 0) "…" else ""
        val sufijo = if (fin < texto.length) "…" else ""
        return (prefijo + texto.substring(inicio, fin).replace(Regex("\\s+"), " ").trim() + sufijo)
            .take(maxCaracteres + 2)
    }
}
