package com.example.marionettassistant.domain.orden

import java.util.Calendar
import java.util.Locale

/**
 * El cerebro determinista del Ordenador: convierte lo que vio el escáner en
 * un [PlanDeOrden]. Puro de principio a fin: ni toca disco ni conoce Android;
 * el hash y la lista de paquetes instalados se inyectan.
 *
 * Prioridades (un archivo cae en la primera que aplique):
 *   1. Basura (temporales, descargas rotas, vacíos fríos) → papelera.
 *   2. Duplicado exacto de otro → papelera (el original no se toca).
 *   3. Archivo suelto en zona de desorden → mover a su carpeta por categoría.
 * El renombrado con Gemma se decide DESPUÉS de mover, sobre el plan ya hecho,
 * porque necesita leer contenido (eso ya no es asunto de esta clase).
 */
object PlanificadorDeOrden {

    /** Raíz del almacenamiento que el planificador antepone a los destinos relativos. */
    fun construir(
        archivos: List<ArchivoEscaneado>,
        carpetasRaiz: List<String>,
        paquetesInstalados: Set<String>,
        raizAlmacenamiento: String,
        papeleraDelDia: String,
        ahoraMs: Long,
        hasher: (ArchivoEscaneado) -> String?,
        /** Primeros bytes del archivo para clasificar por CONTENIDO (1.30). */
        lectorCabecera: (ArchivoEscaneado) -> ByteArray? = { null }
    ): PlanDeOrden {
        val acciones = mutableListOf<AccionDeOrden>()
        val yaDecididos = mutableSetOf<String>()

        // 1) Basura: temporales y vacíos fríos.
        archivos.filter { ClasificadorArchivos.esBasura(it, ahoraMs) }.forEach { archivo ->
            acciones += AccionDeOrden(
                tipo = TipoDeAccion.CUARENTENA_BASURA,
                origen = archivo.ruta,
                destino = "$papeleraDelDia/${archivo.nombre}",
                motivo = if (archivo.tamanoBytes == 0L) "archivo vacío desde hace días"
                else "temporal o descarga incompleta",
                bytes = archivo.tamanoBytes
            )
            yaDecididos += archivo.ruta
        }

        // 2) Duplicados exactos entre lo que queda.
        val vivos = archivos.filter { it.ruta !in yaDecididos }
        DetectorDuplicados.encontrar(vivos, hasher).forEach { grupo ->
            grupo.copias.forEach { copia ->
                acciones += AccionDeOrden(
                    tipo = TipoDeAccion.CUARENTENA_DUPLICADO,
                    origen = copia.ruta,
                    destino = "$papeleraDelDia/${copia.nombre}",
                    motivo = "idéntico a ${grupo.original.nombre}",
                    bytes = copia.tamanoBytes
                )
                yaDecididos += copia.ruta
            }
        }

        // 3) Los demás: a su carpeta por categoría REAL (el contenido manda
        //    sobre la extensión, 1.30) y año-mes.
        archivos.filter { it.ruta !in yaDecididos }.forEach { archivo ->
            val categoria = ClasificadorArchivos.categoriaReal(archivo, lectorCabecera(archivo))
            val anoMes = anoMesDe(archivo.modificadoEpochMs)
            val destinoRelativo = ClasificadorArchivos.destinoDe(archivo, anoMes, categoria)
            val destino = "$raizAlmacenamiento/$destinoRelativo/${archivo.nombre}"
            // si ya vive donde le toca, no hay nada que hacer
            if (destino != archivo.ruta) {
                val discrepa = categoria != ClasificadorArchivos.categoriaDe(archivo.extension)
                acciones += AccionDeOrden(
                    tipo = TipoDeAccion.MOVER,
                    origen = archivo.ruta,
                    destino = destino,
                    motivo = "archivar ${categoria.name.lowercase(Locale.ROOT)} de ${archivo.zona}" +
                        if (discrepa) " (detectado por contenido, el nombre engañaba)" else "",
                    bytes = archivo.tamanoBytes
                )
            }
        }

        // 4) Residuos de apps desinstaladas (carpetas enteras).
        DetectorResiduos.encontrar(carpetasRaiz, paquetesInstalados).forEach { residuo ->
            acciones += AccionDeOrden(
                tipo = TipoDeAccion.CUARENTENA_RESIDUO,
                origen = "$raizAlmacenamiento/${residuo.carpeta}",
                destino = "$papeleraDelDia/${residuo.carpeta}",
                motivo = "la app ${residuo.paqueteAusente} ya no está instalada"
            )
        }

        return PlanDeOrden(acciones)
    }

    fun anoMesDe(epochMs: Long): String {
        val cal = Calendar.getInstance().apply { timeInMillis = epochMs }
        return String.format(
            Locale.ROOT, "%04d-%02d",
            cal.get(Calendar.YEAR), cal.get(Calendar.MONTH) + 1
        )
    }
}
