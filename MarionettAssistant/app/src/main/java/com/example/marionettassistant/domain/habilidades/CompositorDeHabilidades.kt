package com.example.marionettassistant.domain.habilidades

/**
 * M4 — CREAR habilidades: ella compone habilidades nuevas SOLO a partir de
 * capacidades reales (nada de capacidades fantasma) o programa código de
 * verdad (JS validado y ejecutado en arena sin puentes).
 */
data class HabilidadCreada(
    val id: String,
    val nombre: String,
    val primitivas: List<String>, // vacío si es de código
    val tipo: String,             // "compuesta" | "codigo"
    val archivo: String? = null,  // solo código: archivo .js en almacenamiento
    val xpPorUnidad: Int = 4
)

object CompositorDeHabilidades {

    /** Única cantera: capacidades REALES del catálogo. */
    val PRIMITIVAS_PERMITIDAS: Set<String> = setOf(
        "saltos", "sentadillas", "correr", "memoria", "identidad"
    )

    /** Tope de XP por unidad en cualquier habilidad creada (antiinflación). */
    const val XP_MAXIMO = 6
    const val XP_COMPUESTA = 4

    /**
     * Compone una habilidad desde primitivas reales.
     * @returns null si el nombre es inválido o hay primitivas fantasma.
     */
    fun componer(nombre: String, primitivas: List<String>): HabilidadCreada? {
        val limpio = saneaNombre(nombre) ?: return null
        val prims = primitivas
            .map { TextoPlano.normalizar(it) }
            .filter { it.isNotBlank() }
            .distinct()
        if (prims.isEmpty() || prims.size > 3) return null
        if (!prims.all { it in PRIMITIVAS_PERMITIDAS }) return null
        val id = "creada_" + slug(limpio)
        return HabilidadCreada(
            id = id,
            nombre = limpio,
            primitivas = prims,
            tipo = "compuesta",
            xpPorUnidad = XP_COMPUESTA.coerceAtMost(XP_MAXIMO)
        )
    }

    /** Habilidad de CÓDIGO ya validada (sintaxis verificada antes de llamar). */
    fun deCodigo(nombre: String, archivo: String): HabilidadCreada? {
        val limpio = saneaNombre(nombre) ?: return null
        return HabilidadCreada(
            id = "creada_" + slug(limpio),
            nombre = limpio,
            primitivas = emptyList(),
            tipo = "codigo",
            archivo = archivo,
            xpPorUnidad = XP_COMPUESTA.coerceAtMost(XP_MAXIMO)
        )
    }

    private fun saneaNombre(nombre: String): String? {
        val limpio = nombre
            .replace(Regex("[^A-Za-záéíóúñÁÉÍÓÚÑ0-9 \\-]"), " ")
            .replace(Regex("\\s+"), " ")
            .trim()
            .take(40)
        return if (limpio.length < 3) null else limpio
    }

    fun slug(nombre: String): String =
        TextoPlano.normalizar(nombre).replace(' ', '_').take(32)
}
