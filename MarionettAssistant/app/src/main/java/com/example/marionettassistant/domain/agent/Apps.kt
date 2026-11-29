package com.example.marionettassistant.domain.agent

/**
 * A14.6 — Apertura de CUALQUIER app instalada por nombre amistoso.
 *
 * Puro (sin Android): quien tenga el `PackageManager` aporta la lista
 * [Instalado] (etiqueta + paquete) y aquí se resuelve el texto de la persona.
 * El manifiesto declara `<queries>` con MAIN/LAUNCHER para que esa lista
 * vea todas las apps con ícono (Android 11+ restringe el resto).
 *
 * Conservador por diseño: excluye lo que otros detectores del chat ya
 * manejan (calendario, alarma, «abre tu mundo»…) — ante la duda devuelve
 * null y la frase sigue su camino normal, nunca se adivina.
 */
object Apps {

    /** Etiqueta + paquete de una app con actividad de lanzador. */
    data class Instalado(val etiqueta: String, val paquete: String)

    /** Destinos reservados a otros detectores del chat. */
    private val EXCLUIR = setOf(
        "calendario", "calendar", "alarma", "alarm", "despertador",
        "mundo", "cuarto"
    )

    private val RE_ABRIR = Regex(
        "^(abre|abreme|abrir|abrirme|lanza|lanzame|inicia|iniciame|" +
            "ejecuta|ejecutame|ver|abre me|open|launch|launches|start|starts) " +
            "(el |la |los |las |mi |my )?(.+)$"
    )

    /** Relleno frecuente del final de la frase («…por favor»). */
    private val RELLENOS_FIN = setOf("por favor", "please")

    /**
     * Extrae el nombre de la app de una frase ya normalizada
     * (minúsculas y sin acentos). Devuelve null si no es una orden de
     * apertura o si el destino está reservado.
     */
    fun candidato(textoNormalizado: String): String? {
        val t = textoNormalizado.trim()
        val m = RE_ABRIR.find(t) ?: return null
        var destino = (m.groupValues[3]).trim()
        for (relleno in RELLENOS_FIN) {
            if (destino.endsWith(" $relleno")) destino = destino.dropLast(relleno.length + 1).trim()
        }
        if (destino.isEmpty()) return null
        if (excluido(destino)) return null
        return destino
    }

    /** ¿El destino pertenece a otro detector (calendario, alarma, mundo…)? */
    fun excluido(destino: String): Boolean {
        val n = limpiar(destino)
        return n in EXCLUIR || limpiar(destino).startsWith("tu ") ||
            destino.trim().startsWith("tu ")
    }

    /**
     * Resuelve [nombre] contra [instalados]: primero igualdad exacta
     * (etiqueta o paquete), luego prefijo de etiqueta, luego contenido.
     * Se ignoran acentos y mayúsculas. Null = no encontrada (o reservada).
     */
    fun resolver(nombre: String, instalados: List<Instalado>): Instalado? {
        val n = limpiar(nombre)
        if (n.isEmpty() || excluido(nombre)) return null
        val ordenados = instalados.sortedBy { limpiar(it.etiqueta) }
        ordenados.firstOrNull { limpiar(it.etiqueta) == n || it.paquete == n }?.let { return it }
        ordenados.firstOrNull { limpiar(it.etiqueta).startsWith(n) }?.let { return it }
        return ordenados.firstOrNull { limpiar(it.etiqueta).contains(n) }
    }

    /** Minúsculas, sin acentos, sin artículos/relleno inicial de app. */
    private fun limpiar(texto: String): String {
        var n = AgentIntentPolicy.normalizar(texto).trim()
        for (prefijo in listOf(
            "app de ", "aplicacion de ", "la app de ", "app ", "aplicacion ",
            "el ", "la ", "los ", "las ", "mi ", "my "
        )) {
            if (n.startsWith(prefijo)) {
                n = n.removePrefix(prefijo).trim()
                break
            }
        }
        return n
    }
}
