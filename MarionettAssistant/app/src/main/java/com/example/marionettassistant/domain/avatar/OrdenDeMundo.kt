package com.example.marionettassistant.domain.avatar

import java.util.Locale

/**
 * M1 — «ve a tu mundo» / «vuelve conmigo»: reconocimiento puro de la
 * orden de entrar o salir del cuarto 3D. Conservador como siempre:
 * frase entera y corta; lo dudoso lo contesta el modelo.
 */
object OrdenDeMundo {

    /** true = entrar, false = salir, null = no es orden de mundo. */
    fun interpretar(texto: String): Boolean? {
        val t = texto.lowercase(Locale.ROOT)
            .replace('á', 'a').replace('é', 'e').replace('í', 'i')
            .replace('ó', 'o').replace('ú', 'u')
            .replace(Regex("[¡!¿?.,;]"), " ")
            .replace(Regex("\\s+"), " ")
            .trim()
        if (t.split(" ").size > 7) return null
        if (RE_ENTRAR.matches(t)) return true
        if (RE_SALIR.matches(t)) return false
        return null
    }

    private val RE_ENTRAR = Regex(
        "^(ve|vete|entra|anda|pasa) (a|para) tu (mundo|cuarto|casa|habitacion)$|" +
            "^(muestrame|ensename|quiero ver) tu (mundo|cuarto|casa|habitacion)$|" +
            "^abre tu (mundo|cuarto)$"
    )
    // Ojo: nada de verbos pelados («vuelve», «sal») — robarían mensajes.
    private val RE_SALIR = Regex(
        "^(sal|salte) (de|del) tu (mundo|cuarto|casa|habitacion)$|" +
            "^(vuelve|regresa) (conmigo|aqui|al chat)$|^cierra tu (mundo|cuarto)$"
    )
}
