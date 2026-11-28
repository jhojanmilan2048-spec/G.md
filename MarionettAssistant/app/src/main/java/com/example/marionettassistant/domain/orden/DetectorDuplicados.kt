package com.example.marionettassistant.domain.orden

/**
 * Duplicados exactos, por contenido — nunca por nombre.
 *
 * Dos pasadas baratas: primero agrupa por tamaño (dos archivos de distinto
 * tamaño no pueden ser iguales, y así casi nunca hay que hashear), y solo
 * dentro de cada grupo de tamaño repetido calcula el hash real. El hash lo
 * aporta quien llama (`hasher`): en la app es SHA-256 del archivo; en las
 * pruebas, una lambda — por eso este objeto es puro y testeable.
 */
object DetectorDuplicados {

    data class GrupoDuplicado(
        /** El que se queda: el más antiguo (su fecha es la del contenido original). */
        val original: ArchivoEscaneado,
        /** Las copias que van a papelera. */
        val copias: List<ArchivoEscaneado>
    )

    /**
     * @param archivos candidatos (ya filtrados por el escáner).
     * @param hasher devuelve el hash hex del contenido, o null si no se pudo
     *   leer (ese archivo queda fuera: ante la duda, no se toca).
     */
    fun encontrar(
        archivos: List<ArchivoEscaneado>,
        hasher: (ArchivoEscaneado) -> String?
    ): List<GrupoDuplicado> {
        val grupos = mutableListOf<GrupoDuplicado>()
        archivos
            .filter { it.tamanoBytes > 0 }
            .groupBy { it.tamanoBytes }
            .values
            .filter { it.size > 1 }
            .forEach { mismoTamano ->
                mismoTamano
                    .mapNotNull { archivo -> hasher(archivo)?.let { hash -> hash to archivo } }
                    .groupBy({ it.first }, { it.second })
                    .values
                    .filter { it.size > 1 }
                    .forEach { iguales ->
                        val porAntiguedad = iguales.sortedWith(
                            compareBy({ it.modificadoEpochMs }, { it.ruta })
                        )
                        grupos += GrupoDuplicado(
                            original = porAntiguedad.first(),
                            copias = porAntiguedad.drop(1)
                        )
                    }
            }
        return grupos.sortedBy { it.original.ruta }
    }
}
