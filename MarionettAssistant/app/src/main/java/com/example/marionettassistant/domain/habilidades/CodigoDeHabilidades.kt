package com.example.marionettassistant.domain.habilidades

/**
 * M4 — bloques de CÓDIGO de verdad: el modelo escribe
 * ```marionett-habilidad …JS… ``` y el intérprete los extrae del texto
 * (antes de guardarlo/mostrarlo), valida la sintaxis en el motor y solo
 * entonces la habilidad existe. Puro y testeable.
 */
object CodigoDeHabilidades {

    const val ETIQUETA = "marionett-habilidad"
    private val BLOQUE = Regex(
        """```$ETIQUETA\s*\n([\s\S]*?)```""",
        RegexOption.IGNORE_CASE
    )

    /** Extrae todos los bloques de código (cuerpo JS puro). */
    fun extraer(texto: String): List<String> =
        BLOQUE.findAll(texto).map { it.groupValues[1].trim() }.filter { it.isNotBlank() }.toList()

    /** El texto que se muestra/guarda en el chat: sin los bloques. */
    fun limpiar(texto: String): String =
        BLOQUE.replace(texto, "")
            .replace(Regex("\n{3,}"), "\n\n")
            .trim()

    /** Nombre «// nombre: X» del código, si viene; si no, el sugerido. */
    fun nombreDe(codigo: String, porDefecto: String?): String? {
        val m = Regex("""//\s*nombre\s*:\s*(.+)""", RegexOption.IGNORE_CASE).find(codigo)
        val nombre = m?.groupValues?.get(1)?.trim()?.take(40)
        return when {
            nombre != null && nombre.length >= 3 -> nombre
            else -> porDefecto
        }
    }
}
