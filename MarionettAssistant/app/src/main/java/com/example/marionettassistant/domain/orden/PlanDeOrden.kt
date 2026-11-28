package com.example.marionettassistant.domain.orden

/**
 * Modelo del Ordenador de archivos (1.29).
 *
 * Todo lo que Marionett piensa hacer con el almacenamiento se expresa primero
 * como un [PlanDeOrden]: una lista de acciones concretas y justificadas. El
 * plan es un dato puro — se puede construir y verificar en pruebas unitarias
 * sin tocar ningún archivo real — y el ejecutor lo aplica después tal cual.
 *
 * Regla de oro: el plan NUNCA contiene un borrado directo. Lo que sobra va a
 * la papelera (`Marionett/Papelera/<fecha>/`) y ahí vive 30 días antes de que
 * el purgado automático lo elimine de verdad. Un falso positivo siempre tiene
 * ventana de rescate.
 */

/** Un archivo tal y como lo vio el escáner. Ruta siempre absoluta. */
data class ArchivoEscaneado(
    val ruta: String,
    val nombre: String,
    val extension: String,
    val tamanoBytes: Long,
    val modificadoEpochMs: Long,
    /** Carpeta raíz de la que cuelga (p. ej. "Download"), para las reglas por origen. */
    val zona: String
)

/** Por qué se decidió cada acción; se muestra tal cual en el resumen. */
enum class TipoDeAccion {
    /** Llevar el archivo a su carpeta por categoría (Imágenes, Documentos…). */
    MOVER,
    /** Cambiar el nombre críptico por uno legible (propuesto por Gemma local). */
    RENOMBRAR,
    /** Copia exacta de otro archivo: a la papelera. */
    CUARENTENA_DUPLICADO,
    /** Descarga rota, temporal o archivo vacío antiguo: a la papelera. */
    CUARENTENA_BASURA,
    /** Carpeta de una app que ya no está instalada: a la papelera. */
    CUARENTENA_RESIDUO
}

/** Una acción concreta del plan. `destino` es ruta absoluta final. */
data class AccionDeOrden(
    val tipo: TipoDeAccion,
    val origen: String,
    val destino: String,
    val motivo: String,
    val bytes: Long = 0L
)

/** El plan completo, con utilidades de resumen para el chat y los diálogos. */
data class PlanDeOrden(val acciones: List<AccionDeOrden>) {

    val movimientos get() = acciones.count { it.tipo == TipoDeAccion.MOVER }
    val renombrados get() = acciones.count { it.tipo == TipoDeAccion.RENOMBRAR }
    val duplicados get() = acciones.count { it.tipo == TipoDeAccion.CUARENTENA_DUPLICADO }
    val basura get() = acciones.count { it.tipo == TipoDeAccion.CUARENTENA_BASURA }
    val residuos get() = acciones.count { it.tipo == TipoDeAccion.CUARENTENA_RESIDUO }

    /** Bytes que quedarían en papelera (lo que el usuario "recupera" al vaciarla). */
    val bytesACuarentena: Long
        get() = acciones.filter {
            it.tipo == TipoDeAccion.CUARENTENA_DUPLICADO ||
                it.tipo == TipoDeAccion.CUARENTENA_BASURA ||
                it.tipo == TipoDeAccion.CUARENTENA_RESIDUO
        }.sumOf { it.bytes }

    fun estaVacio() = acciones.isEmpty()

    /** Resumen en una frase, listo para el chat. */
    fun resumen(): String {
        if (estaVacio()) return "No encontré nada que ordenar: tu almacenamiento ya está en orden."
        val partes = mutableListOf<String>()
        if (movimientos > 0) partes += "$movimientos para archivar por categoría"
        if (renombrados > 0) partes += "$renombrados con nombre nuevo legible"
        if (duplicados > 0) partes += "$duplicados duplicados a papelera"
        if (basura > 0) partes += "$basura temporales o rotos a papelera"
        if (residuos > 0) partes += "$residuos restos de apps desinstaladas a papelera"
        val mb = bytesACuarentena / (1024 * 1024)
        val espacio = if (mb > 0) " (~$mb MB recuperables)" else ""
        return partes.joinToString(", ") + espacio
    }
}
