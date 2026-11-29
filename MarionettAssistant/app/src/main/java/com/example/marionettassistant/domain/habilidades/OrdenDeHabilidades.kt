package com.example.marionettassistant.domain.habilidades

/**
 * M4 — intérprete conservador de órdenes de habilidades (patrón
 * OrdenDeMundo/OrdenDeEntrenamiento): normaliza, limita palabras, regex
 * alternas; `null` = no es suya y no roba el mensaje.
 *
 * Nota de flujo: «entrena saltos/sentadillas/correr» lo YA lo reclama
 * `OrdenDeEntrenamiento` (gimnasio); este intérprete se consulta DESPUÉS
 * y no debe devolver esos tipos en EMPEZAR-simple (el Activity resuelve
 * el resto contra el catálogo y las habilidades creadas).
 */
object OrdenDeHabilidades {

    enum class Accion {
        ENTRENAR,        // drill (memoria/identidad) o habilidad creada
        CREAR_COMPUESTA, // compone desde primitivas reales
        CREAR_CODIGO,    // pide código JS de verdad (bloque marionett-habilidad)
        LISTAR,          // catálogo + XP por habilidad
        APRENDIZAJE,     // diario de identidad: quién es hoy
        NADA
    }

    data class Orden(
        val accion: Accion,
        val habilidad: String? = null,
        val nombre: String? = null,
        val primitivas: List<String> = emptyList(),
        val descripcion: String? = null
    )

    private val PRIMITIVAS =
        CompositorDeHabilidades.PRIMITIVAS_PERMITIDAS

    fun interpretar(texto: String): Orden? {
        val t = TextoPlano.normalizar(texto)
        if (t.isBlank()) return null
        val palabras = t.split(' ')
        if (palabras.size > 12) return null // «el gimnasio de mi pueblo…» no roba

        // ── consultas ──
        if (Regex("""(que has aprendido|quien eres|cuentame|cuentate|tu identidad|diario de identidad|en que te has convertido)""").containsMatchIn(t)) {
            return Orden(Accion.APRENDIZAJE)
        }
        if (Regex("""(lista|muestra|cual es|cuales son|dime).*habilidad""").containsMatchIn(t)) {
            return Orden(Accion.LISTAR)
        }

        // ── crear ──
        if (Regex("""\b(crea|creame|crearemos|inventa|programa|escribe)\b.*\bhabilidad\b""").containsMatchIn(t) ||
            Regex("""\bhabilidad nueva\b""").containsMatchIn(t)) {
            val esCodigo = Regex("""\b(codigo|javascript|script|funcion|programa|js)\b""").containsMatchIn(t)
            val prims = PRIMITIVAS.filter { s -> t.contains(Regex("""\b${s}\b""")) }.toList()
            val nombre = nombreSugerido(t)
            val descripcion = t
            return when {
                !esCodigo && prims.isNotEmpty() ->
                    Orden(Accion.CREAR_COMPUESTA, nombre = nombre, primitivas = prims)
                esCodigo ->
                    Orden(Accion.CREAR_CODIGO, nombre = nombre, descripcion = descripcion)
                prims.isEmpty() && !esCodigo && Regex("""\bcrea|\binventa""").containsMatchIn(t) ->
                    // «crea una habilidad para…» sin primitivas → programa la solución.
                    Orden(Accion.CREAR_CODIGO, nombre = nombre, descripcion = descripcion)
                else -> Orden(Accion.CREAR_COMPUESTA, nombre = nombre, primitivas = prims)
            }
        }

        // ── entrenar (cuerpo NO: ya lo reclama OrdenDeEntrenamiento) ──
        val mEntrena = Regex("""\b(entrena|entrenar|practica|ejercita)\b\s*(.*)""").find(t)
        if (mEntrena != null) {
            val cola = mEntrena.groupValues[2].trim()
            if (cola.isNotEmpty() &&
                !Regex("""\b(saltos|sentadillas|correr|el gimnasio|gimnasio)\b""").containsMatchIn(cola)
            ) {
                // «entrena memoria» / «entrena <habilidad creada>»: el Activity
                // resuelve la palabra contra catálogo y habilidades creadas.
                val clave = cola.split(' ').firstOrNull { it.length >= 3 } ?: cola
                return Orden(Accion.ENTRENAR, habilidad = clave)
            }
        }
        return null
    }

    /**
     * Texto que el Activity AÑADE al mensaje de creación de código para que
     * el modelo responda con el bloque ` ```marionett-habilidad `.
     */
    fun sufijoParaCodigo(nombre: String?): String = """
 |[SISTEMA — no lo repitas] Eres Marionett programando una habilidad nueva.
 |Responde EXCLUSIVAMENTE con un bloque de código así:
 |```marionett-habilidad
 |// nombre: ${nombre ?: "habilidad"}
 |// la función ctx.completar(medida) da por terminada la habilidad;
 |// ctx.avance(n) reporta progreso. Sin red, sin window, sin puentes.
 |```
 |Sin texto fuera del bloque.""".trimMargin()

    private fun nombreSugerido(t: String): String? {
        val m = Regex("""\b(?:llamada|llamado|nombre|llamalo|nombrala)\s+([a-záéíóúñ0-9 ]{3,40})""").find(t)
        if (m != null) return m.groupValues[1].trim()
        val m2 = Regex("""habilidad\s+(?:para|de|que|llamada)\s+([a-záéíóúñ0-9 ]{3,40})""").find(t)
        return m2?.groupValues?.get(1)?.trim()
    }
}
