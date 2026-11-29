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
        VOLUMEN_SUBE, VOLUMEN_BAJA, AVION_ON, AVION_OFF,
        DATOS_ON, DATOS_OFF, ROTACION_ON, ROTACION_OFF, PANTALLA_ON,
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

    /** Ruta de pantallazo aceptada: solo [A-Za-z0-9/_.:-] y termina en .png. */
    private val RE_RUTA_PANTALLAZO = Regex("^[A-Za-z0-9/_.:-]+\\.png$")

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

        // A14.6 — más interruptores con verificación de efecto.
        if (Regex("^(enciende|prende|activa|conecta|pon) (el )?modo avion$").matches(t)) return Orden(Accion.AVION_ON)
        if (Regex("^(apaga|desactiva|desconecta|quita) (el )?modo avion$").matches(t)) return Orden(Accion.AVION_OFF)
        if (Regex("^(enciende|prende|activa|conecta|pon) (los |el )?datos( moviles)?$").matches(t)) return Orden(Accion.DATOS_ON)
        if (Regex("^(apaga|desactiva|desconecta|quita) (los |el )?datos( moviles)?$").matches(t)) return Orden(Accion.DATOS_OFF)
        if (Regex("^(activa|enciende|pon) (la )?rotacion( (automatica|auto))?$").matches(t)) return Orden(Accion.ROTACION_ON)
        if (Regex("^(desactiva|apaga|quita) (la )?rotacion( (automatica|auto))?$").matches(t)) return Orden(Accion.ROTACION_OFF)

        // Volumen de medios (sin inyección de toques).
        if (Regex("^(sube|subele|subeme|mas) (el )?volumen$").matches(t)) return Orden(Accion.VOLUMEN_SUBE)
        if (Regex("^(baja|bajele|bajeme|menos) (el )?volumen$").matches(t)) return Orden(Accion.VOLUMEN_BAJA)

        // Navegación física y pantalla.
        if (Regex("^(vuelve|dale|ve|regresa) (hacia )?atras$").matches(t)) return Orden(Accion.ATRAS)
        if (Regex("^(ve|llevame|vamos|regresa) al (inicio|escritorio|home)$").matches(t)) return Orden(Accion.INICIO)
        if (Regex("^(enciende|prende) (la )?pantalla$").matches(t)) return Orden(Accion.PANTALLA_ON)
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
            require(rutaPantallazo.isNotBlank() && RE_RUTA_PANTALLAZO.matches(rutaPantallazo)) {
                "ruta de pantallazo inválida"
            }
            // Además de capturar, se pide a la galería que indexe el archivo:
            // sin esto el «efecto visible» no llega y parece que no pasó nada.
            // Si el ROM no admite el escaneo, `|| :` no falla la orden.
            "mkdir -p \$(dirname $rutaPantallazo) && screencap -p $rutaPantallazo" +
                " && { am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE" +
                " -d file://$rutaPantallazo >/dev/null 2>&1 || :; }"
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
        // A14.6 — volumen de medios vía MediaSessionService (no inyecta
        // toques: en Xiaomi no pide el candado de depuración USB).
        Accion.VOLUMEN_SUBE -> "cmd media_session volume --stream 3 --adj raise"
        Accion.VOLUMEN_BAJA -> "cmd media_session volume --stream 3 --adj lower"
        Accion.AVION_ON -> "cmd connectivity airplane-mode enable"
        Accion.AVION_OFF -> "cmd connectivity airplane-mode disable"
        Accion.DATOS_ON -> "svc data enable"
        Accion.DATOS_OFF -> "svc data disable"
        Accion.ROTACION_ON -> "settings put system accelerometer_rotation 1"
        Accion.ROTACION_OFF -> "settings put system accelerometer_rotation 0"
        // KEYCODE_WAKEUP (224): enciende SIN alternar (26 apagaría si ya está off).
        Accion.PANTALLA_ON -> "input keyevent 224"
        Accion.ESTADO -> throw IllegalArgumentException("ESTADO no ejecuta shell")
    }

    // ── A14.1 — Verificación de efecto (solo LECTURA) ────────────────

    /** Resultado de leer el estado real del teléfono tras un comando. */
    enum class Veredicto { CONFIRMADO, SIN_CAMBIO, SIN_DATO }

    /**
     * Comando de SOLO LECTURA que comprueba si el efecto llegó al sistema.
     * Misma disciplina que [comandoShell]: plantillas fijas con argumentos
     * ya saneados. Devuelve null cuando no hay nada honesto que comprobar
     * (atrás, inicio, pantalla, toque: no tienen estado legible) — quien
     * llama conserva entonces la confirmación de siempre.
     */
    fun comandoVerificacion(orden: Orden, rutaPantallazo: String = ""): String? = when (orden.accion) {
        Accion.PANTALLAZO -> {
            require(rutaPantallazo.isNotBlank() && RE_RUTA_PANTALLAZO.matches(rutaPantallazo)) {
                "ruta de pantallazo inválida"
            }
            "test -s $rutaPantallazo && echo EXISTE || echo FALTA"
        }
        Accion.MATAR_APP -> {
            val p = requireNotNull(orden.paquete) { "falta el paquete" }
            require(PAQUETES.containsValue(p) || RE_PAQUETE_CRUDO.matches(p)) { "paquete fuera de la lista blanca" }
            // pidof: 0 = vivo (no surtió), 1 = ya no corre, 127 = no existe (dato no fiable).
            "pidof $p >/dev/null 2>&1; echo RC=\$?"
        }
        Accion.WIFI_ON, Accion.WIFI_OFF -> "settings get global wifi_on"
        Accion.BLUETOOTH_ON, Accion.BLUETOOTH_OFF -> "settings get global bluetooth_on"
        Accion.DND_ON, Accion.DND_OFF -> "settings get global zen_mode"
        Accion.BRILLO -> {
            val n = requireNotNull(orden.nivel) { "falta el nivel" }
            require(n in 0..100) { "brillo fuera de 0..100" }
            "settings get system screen_brightness"
        }
        Accion.AVION_ON, Accion.AVION_OFF -> "settings get global airplane_mode_on"
        Accion.DATOS_ON, Accion.DATOS_OFF -> "settings get global mobile_data"
        Accion.ROTACION_ON, Accion.ROTACION_OFF -> "settings get system accelerometer_rotation"
        Accion.ATRAS, Accion.INICIO, Accion.PANTALLA_OFF, Accion.PANTALLA_ON,
        Accion.TOCAR, Accion.VOLUMEN_SUBE, Accion.VOLUMEN_BAJA, Accion.ESTADO -> null
    }

    /**
     * Interpreta la respuesta completa del comando de verificación
     * (`"OK:<salida>"` o `"ERR…"`). Nunca lanza: ante cualquier duda
     * devuelve [Veredicto.SIN_DATO] — no se adivina, se confiesa.
     */
    fun evaluarVerificacion(orden: Orden, respuesta: String?): Veredicto {
        if (respuesta == null || !respuesta.startsWith("OK:")) return Veredicto.SIN_DATO
        val v = respuesta.removePrefix("OK:").trim()
        return when (orden.accion) {
            Accion.PANTALLAZO -> when {
                v.contains("EXISTE") -> Veredicto.CONFIRMADO
                v.contains("FALTA") -> Veredicto.SIN_CAMBIO
                else -> Veredicto.SIN_DATO
            }
            Accion.MATAR_APP -> when (Regex("RC=(\\d+)").find(v)?.groupValues?.get(1)) {
                "0" -> Veredicto.SIN_CAMBIO // seguía vivo: el cierre no surtió
                "1" -> Veredicto.CONFIRMADO // ya no corre
                else -> Veredicto.SIN_DATO  // pidof ausente o salida rara
            }
            // wifi_on: 0 = apagado, 1 = encendido; cualquier otra lectura
            // (p. ej. «null») se confiesa como SIN_DATO, no se interpreta.
            Accion.WIFI_OFF -> when (v) {
                "0" -> Veredicto.CONFIRMADO
                "1" -> Veredicto.SIN_CAMBIO
                else -> Veredicto.SIN_DATO
            }
            Accion.WIFI_ON -> when (v) {
                "1" -> Veredicto.CONFIRMADO
                "0" -> Veredicto.SIN_CAMBIO
                else -> Veredicto.SIN_DATO
            }
            Accion.BLUETOOTH_OFF -> when (v) {
                "0" -> Veredicto.CONFIRMADO
                "1" -> Veredicto.SIN_CAMBIO
                else -> Veredicto.SIN_DATO
            }
            Accion.BLUETOOTH_ON -> when (v) {
                "1" -> Veredicto.CONFIRMADO
                "0" -> Veredicto.SIN_CAMBIO
                else -> Veredicto.SIN_DATO
            }
            // zen_mode: 0 = apagado; 1/2/3 = encendido (prioridad/solo nada/alarmas).
            Accion.DND_OFF -> when (v) {
                "0" -> Veredicto.CONFIRMADO
                "1", "2", "3" -> Veredicto.SIN_CAMBIO
                else -> Veredicto.SIN_DATO
            }
            Accion.DND_ON -> when (v) {
                "0" -> Veredicto.SIN_CAMBIO
                "1", "2", "3" -> Veredicto.CONFIRMADO
                else -> Veredicto.SIN_DATO
            }
            Accion.BRILLO -> {
                val leido = v.toIntOrNull()
                val esperado = orden.nivel?.let { (it * 255) / 100 }
                when {
                    leido == null || esperado == null -> Veredicto.SIN_DATO
                    kotlin.math.abs(leido - esperado) <= 10 -> Veredicto.CONFIRMADO
                    else -> Veredicto.SIN_CAMBIO
                }
            }
            // airplane_mode_on / mobile_data / accelerometer_rotation: 1 = activo.
            Accion.AVION_ON, Accion.DATOS_ON, Accion.ROTACION_ON -> when (v) {
                "1" -> Veredicto.CONFIRMADO
                "0" -> Veredicto.SIN_CAMBIO
                else -> Veredicto.SIN_DATO
            }
            Accion.AVION_OFF, Accion.DATOS_OFF, Accion.ROTACION_OFF -> when (v) {
                "0" -> Veredicto.CONFIRMADO
                "1" -> Veredicto.SIN_CAMBIO
                else -> Veredicto.SIN_DATO
            }
            // Sin lectura posible: nunca se inventa un veredicto.
            Accion.ATRAS, Accion.INICIO, Accion.PANTALLA_OFF, Accion.PANTALLA_ON,
            Accion.TOCAR, Accion.VOLUMEN_SUBE, Accion.VOLUMEN_BAJA,
            Accion.ESTADO -> Veredicto.SIN_DATO
        }
    }

    /**
     * Respuesta honesta cuando el comando terminó bien pero el sistema no
     * cambió. `valor` es lo que devolvió la lectura, tal cual: la persona
     * ve el dato, no una interpretación suavizada.
     */
    fun mensajeSinCambio(orden: Orden, valor: String): String = when (orden.accion) {
        Accion.PANTALLAZO -> "El comando salió, pero no se creó el archivo de la captura." +
            (if (valor.isBlank()) "" else " (lectura: $valor)") +
            " Repítela; si vuelve a pasar, dime qué ves en pantalla."
        Accion.MATAR_APP -> "El comando salió, pero ${nombreDe(orden.paquete)} sigue corriendo según el teléfono."
        Accion.WIFI_ON -> "El comando salió, pero el wifi sigue apagado (wifi_on=$valor). Repítela; si insiste, puede ser HyperOS."
        Accion.WIFI_OFF -> "El comando salió, pero el wifi sigue encendido (wifi_on=$valor). Repítela; si insiste, puede ser HyperOS."
        Accion.BLUETOOTH_ON -> "El comando salió, pero el bluetooth sigue apagado (bluetooth_on=$valor)."
        Accion.BLUETOOTH_OFF -> "El comando salió, pero el bluetooth sigue encendido (bluetooth_on=$valor)."
        Accion.DND_ON -> "El comando salió, pero el modo no molestar sigue apagado (zen_mode=$valor)."
        Accion.DND_OFF -> "El comando salió, pero el modo no molestar sigue encendido (zen_mode=$valor)."
        Accion.BRILLO -> {
            val pct = valor.toIntOrNull()?.let { (it * 100) / 255 }
            if (pct != null) "El comando salió, pero el brillo quedó en el $pct% (leyendo $valor de 255), no en el ${orden.nivel}% que pediste."
            else "El comando salió, pero el brillo no quedó en el ${orden.nivel}% (lectura: $valor)."
        }
        Accion.AVION_ON -> "El comando salió, pero el modo avión sigue apagado (airplane_mode_on=$valor)."
        Accion.AVION_OFF -> "El comando salió, pero el modo avión sigue encendido (airplane_mode_on=$valor)."
        Accion.DATOS_ON -> "El comando salió, pero los datos móviles siguen apagados (mobile_data=$valor)."
        Accion.DATOS_OFF -> "El comando salió, pero los datos móviles siguen encendidos (mobile_data=$valor)."
        Accion.ROTACION_ON -> "El comando salió, pero la rotación automática sigue apagada (accelerometer_rotation=$valor)."
        Accion.ROTACION_OFF -> "El comando salió, pero la rotación automática sigue encendida (accelerometer_rotation=$valor)."
        else -> "El comando salió, pero el estado no cambió" +
            (if (valor.isBlank()) "." else " (lectura: $valor).")
    }

    /** Las acciones que simulan toques: en Xiaomi exigen el candado extra. */
    fun usaInput(accion: Accion): Boolean =
        accion in setOf(Accion.ATRAS, Accion.INICIO, Accion.PANTALLA_OFF, Accion.PANTALLA_ON, Accion.TOCAR)

    /** Confirmación corta para el chat cuando el comando salió bien. */
    fun confirmacion(orden: Orden): String = when (orden.accion) {
        Accion.PANTALLAZO -> "Pantallazo tomado. Lo dejé en Imágenes/Marionett de tu galería" +
            " (si tarda en aparecer, ábrelo en Archivos → Pictures → Marionett)."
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
        Accion.VOLUMEN_SUBE -> "Volumen subido."
        Accion.VOLUMEN_BAJA -> "Volumen bajado."
        Accion.AVION_ON -> "Modo avión activado."
        Accion.AVION_OFF -> "Modo avión desactivado."
        Accion.DATOS_ON -> "Datos móviles activados."
        Accion.DATOS_OFF -> "Datos móviles desactivados."
        Accion.ROTACION_ON -> "Rotación automática activada."
        Accion.ROTACION_OFF -> "Rotación automática desactivada."
        Accion.PANTALLA_ON -> "Pantalla encendida."
        Accion.ESTADO -> ""
    }

    private fun nombreDe(paquete: String?): String =
        PAQUETES.entries.firstOrNull { it.value == paquete }?.key ?: (paquete ?: "esa app")
}
