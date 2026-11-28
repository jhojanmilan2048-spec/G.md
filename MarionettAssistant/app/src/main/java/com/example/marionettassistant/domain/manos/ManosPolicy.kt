package com.example.marionettassistant.domain.manos

import java.util.Locale

/**
 * A14 — Las manos de Marionett (Shizuku).
 *
 * Política DETERMINISTA de las órdenes que tocan el teléfono con los
 * privilegios de shell que presta Shizuku. Dos reglas de la casa:
 *
 * 1. El LLM JAMÁS fabrica un comando de shell. Solo esta política
 *    convierte frases en [Orden], y solo [comandoShell] convierte una
 *    [Orden] en texto de comando — con argumentos saneados. Lista
 *    blanca por construcción: lo que no está aquí, no existe.
 * 2. Conservadora como MusicCommandPolicy: preguntas y frases largas
 *    no se interceptan (un falso positivo le roba el mensaje al
 *    modelo). La única pregunta permitida es por el estado de Shizuku.
 */
object ManosPolicy {

    enum class Accion {
        PANTALLAZO, MATAR_APP,
        WIFI_ON, WIFI_OFF, BLUETOOTH_ON, BLUETOOTH_OFF,
        DND_ON, DND_OFF, BRILLO,
        ATRAS, INICIO, PANTALLA_OFF, TOCAR,
        ESTADO
    }

    data class Orden(
        val accion: Accion,
        val paquete: String? = null,
        val nivel: Int? = null,
        val x: Int? = null,
        val y: Int? = null
    )

    /** Apps conocidas por nombre amistoso → paquete real. */
    val PAQUETES: Map<String, String> = mapOf(
        "whatsapp" to "com.whatsapp",
        "spotify" to "com.spotify.music",
        "youtube" to "com.google.android.youtube",
        "chrome" to "com.android.chrome",
        "brave" to "com.brave.browser",
        "instagram" to "com.instagram.android",
        "facebook" to "com.facebook.katana",
        "tiktok" to "com.zhiliaoapp.musically",
        "telegram" to "org.telegram.messenger",
        "gmail" to "com.google.android.gm",
        "discord" to "com.discord",
        "maps" to "com.google.android.apps.maps",
        "minecraft" to "com.mojang.minecraftpe",
        "albion" to "com.albiononline"
    )

    /** Un paquete escrito a mano debe PARECER paquete: a.b.c en minúsculas. */
    private val RE_PAQUETE_CRUDO = Regex("^[a-z][a-z0-9_]*(\\.[a-z0-9_]+){2,}$")

    private fun normalizar(texto: String): String =
        texto.lowercase(Locale.ROOT)
            .replace('á', 'a').replace('é', 'e').replace('í', 'i')
            .replace('ó', 'o').replace('ú', 'u')
            // OJO: el punto NO se borra en el interior («com.ejemplo.app» es
            // un paquete); solo cae el punto final de la frase.
            .replace(Regex("[¡!¿,;]"), " ")
            .replace(Regex("\\s+"), " ")
            .trim()
            .trimEnd('.')

    fun interpretar(texto: String): Orden? {
        val t = normalizar(texto)
        if (t.isEmpty()) return null

        // Estado de Shizuku: la ÚNICA pregunta que se intercepta.
        if (Regex("\\bshizuku\\b").containsMatchIn(t)) return Orden(Accion.ESTADO)
        if (t == "tienes manos?" || t == "tienes manos" || t == "estado de tus manos") return Orden(Accion.ESTADO)

        // Conservadora: preguntas y párrafos siguen su curso al modelo.
        if (texto.contains("?")) return null
        if (t.split(" ").size > 8) return null

        // Pantallazo — frases anchas (regla del 26/11: mismas ganas, otras palabras).
        if (Regex("^(toma|tomame|saca|sacame|haz|hazme|captura)( un| una)?( |foto (de )?)?(pantallazo|captura( de pantalla)?|screenshot|la pantalla)$")
                .matches(t)
        ) return Orden(Accion.PANTALLAZO)

        // Matar una app: solo si la app se reconoce (nombre amistoso o paquete).
        Regex("^(mata|cierra|fuerza el cierre de|detiene?|apaga) (la app |la aplicacion )?([a-z0-9._ ]+)$")
            .find(t)?.let { m ->
                val cruda = m.groupValues[3].trim()
                val paquete = PAQUETES[cruda] ?: cruda.takeIf { RE_PAQUETE_CRUDO.matches(it) }
                if (paquete != null) return Orden(Accion.MATAR_APP, paquete = paquete)
            }

        // Interruptores: wifi, bluetooth, no molestar.
        val enciende = "(enciende|prende|activa|conecta|pon)"
        val apaga = "(apaga|desactiva|desconecta|quita)"
        if (Regex("^$enciende (el )?(wifi|wi-fi)$").matches(t)) return Orden(Accion.WIFI_ON)
        if (Regex("^$apaga (el )?(wifi|wi-fi)$").matches(t)) return Orden(Accion.WIFI_OFF)
        if (Regex("^$enciende (el )?bluetooth$").matches(t)) return Orden(Accion.BLUETOOTH_ON)
        if (Regex("^$apaga (el )?bluetooth$").matches(t)) return Orden(Accion.BLUETOOTH_OFF)
        if (Regex("^$enciende (el |el modo )?no molestar$").matches(t)) return Orden(Accion.DND_ON)
        if (Regex("^$apaga (el |el modo )?no molestar$").matches(t)) return Orden(Accion.DND_OFF)

        // Brillo al N (por ciento).
        Regex("^(pon|sube|baja|ajusta|deja) (el )?brillo (al? )?(\\d{1,3})( ?%| por ?ciento)?$")
            .find(t)?.let { m ->
                val n = m.groupValues[4].toIntOrNull() ?: return@let
                if (n in 0..100) return Orden(Accion.BRILLO, nivel = n)
            }

        // Navegación física y pantalla.
        if (Regex("^(vuelve|dale|ve|regresa) (hacia )?atras$").matches(t)) return Orden(Accion.ATRAS)
        if (Regex("^(ve|llevame|vamos|regresa) al (inicio|escritorio|home)$").matches(t)) return Orden(Accion.INICIO)
        if (Regex("^(apaga|bloquea) (la )?pantalla$").matches(t) || t == "bloquea el telefono")
            return Orden(Accion.PANTALLA_OFF)

        // Toque crudo: «toca 540 1200» / «toca en 540, 1200» (semilla del A16).
        Regex("^(toca|presiona|pulsa) (en )?(\\d{1,5})[ ,]+(\\d{1,5})$")
            .find(t)?.let { m ->
                val x = m.groupValues[3].toIntOrNull(); val y = m.groupValues[4].toIntOrNull()
                if (x != null && y != null && x <= 10000 && y <= 10000)
                    return Orden(Accion.TOCAR, x = x, y = y)
            }

        return null
    }

    /**
     * El ÚNICO fabricante de comandos. Argumentos ya saneados por
     * [interpretar]; aquí además se acotan por si alguien construye la
     * Orden a mano. Lanza IllegalArgumentException ante cualquier cosa
     * fuera de la lista blanca — jamás ejecuta texto libre.
     */
    fun comandoShell(orden: Orden, rutaPantallazo: String = ""): String = when (orden.accion) {
        Accion.PANTALLAZO -> {
            require(rutaPantallazo.isNotBlank() && Regex("^[A-Za-z0-9/_.:-]+\\.png$").matches(rutaPantallazo)) {
                "ruta de pantallazo inválida"
            }
            "mkdir -p \$(dirname $rutaPantallazo) && screencap -p $rutaPantallazo"
        }
        Accion.MATAR_APP -> {
            val p = requireNotNull(orden.paquete) { "falta el paquete" }
            require(PAQUETES.containsValue(p) || RE_PAQUETE_CRUDO.matches(p)) { "paquete fuera de la lista blanca" }
            "am force-stop $p"
        }
        Accion.WIFI_ON -> "svc wifi enable"
        Accion.WIFI_OFF -> "svc wifi disable"
        // Android 13+ retiró `svc bluetooth`; el cmd nuevo primero y el viejo de repuesto.
        Accion.BLUETOOTH_ON -> "cmd bluetooth_manager enable || svc bluetooth enable"
        Accion.BLUETOOTH_OFF -> "cmd bluetooth_manager disable || svc bluetooth disable"
        Accion.DND_ON -> "cmd notification set_dnd priority"
        Accion.DND_OFF -> "cmd notification set_dnd off"
        Accion.BRILLO -> {
            val n = requireNotNull(orden.nivel) { "falta el nivel" }
            require(n in 0..100) { "brillo fuera de 0..100" }
            val crudo = (n * 255) / 100
            "settings put system screen_brightness_mode 0 && settings put system screen_brightness $crudo"
        }
        Accion.ATRAS -> "input keyevent 4"
        Accion.INICIO -> "input keyevent 3"
        Accion.PANTALLA_OFF -> "input keyevent 26"
        Accion.TOCAR -> {
            val x = requireNotNull(orden.x); val y = requireNotNull(orden.y)
            require(x in 0..10000 && y in 0..10000) { "coordenadas fuera de pantalla" }
            "input tap $x $y"
        }
        Accion.ESTADO -> throw IllegalArgumentException("ESTADO no ejecuta shell")
    }

    /** Las acciones que simulan toques: en Xiaomi exigen el candado extra. */
    fun usaInput(accion: Accion): Boolean =
        accion in setOf(Accion.ATRAS, Accion.INICIO, Accion.PANTALLA_OFF, Accion.TOCAR)

    /** Confirmación corta para el chat cuando el comando salió bien. */
    fun confirmacion(orden: Orden): String = when (orden.accion) {
        Accion.PANTALLAZO -> "Pantallazo tomado. Lo dejé en Imágenes/Marionett de tu galería."
        Accion.MATAR_APP -> "Listo, maté ${nombreDe(orden.paquete)}."
        Accion.WIFI_ON -> "Wifi encendido."
        Accion.WIFI_OFF -> "Wifi apagado."
        Accion.BLUETOOTH_ON -> "Bluetooth encendido."
        Accion.BLUETOOTH_OFF -> "Bluetooth apagado."
        Accion.DND_ON -> "No molestar activado. Silencio, por fin."
        Accion.DND_OFF -> "No molestar desactivado."
        Accion.BRILLO -> "Brillo al ${orden.nivel}%."
        Accion.ATRAS -> "Atrás."
        Accion.INICIO -> "Al inicio."
        Accion.PANTALLA_OFF -> "Pantalla apagada."
        Accion.TOCAR -> "Toqué en ${orden.x}, ${orden.y}."
        Accion.ESTADO -> ""
    }

    private fun nombreDe(paquete: String?): String =
        PAQUETES.entries.firstOrNull { it.value == paquete }?.key ?: (paquete ?: "esa app")
}
