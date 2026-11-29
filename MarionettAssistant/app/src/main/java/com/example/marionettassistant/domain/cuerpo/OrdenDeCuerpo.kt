package com.example.marionettassistant.domain.cuerpo

import com.example.marionettassistant.domain.habilidades.TextoPlano

/**
 * M5 — órdenes de SU primera misión: el cuerpo. Puro y determinista.
 * El Activity las resuelve en el motor; el chat responde con texto fijo.
 * Ojo con el orden: «entrena saltos» es del GIMNASIO (OrdenDeEntrenamiento
 * se consulta antes); aquí solo entra lo que habla de cuerpo/caminar.
 */
object OrdenDeCuerpo {

    enum class Tipo { CONOCER, USAR, CAMINAR, INVENTAR, CONSULTAR, ACTUAL }

    data class Orden(val tipo: Tipo)

    fun interpretar(texto: String): Orden? {
        val t = TextoPlano.normalizar(texto)

        // Consultas (sin modelo): cifras reales de su progreso.
        if (Regex("""\b(que nivel|en que etapa|como va tu cuerpo|nivel.*cuerpo|cuerpo.*nivel|etapa)\b""")
                .containsMatchIn(t) && Regex("""\b(cuerpo|etapa|nivel)\b""").containsMatchIn(t)) {
            return Orden(Tipo.CONSULTAR)
        }

        // Etapas de la misión.
        if (Regex("""\b(inventa[r]?|crea[r]?|pensar)\b.*\b(movimiento|movimientos|por tu cuenta|propios)\b""").containsMatchIn(t) ||
            Regex("""\bmovimientos por tu cuenta\b""").containsMatchIn(t)
        ) return Orden(Tipo.INVENTAR)

        if (Regex("""\b(aprende|aprendiendo|practica|practicar|entrena|entrenar)\b.*\bcaminar\b""").containsMatchIn(t) ||
            Regex("""\b(caminar|camina)\b""").containsMatchIn(t) && Regex("""\b(aprende|practica|entrena|mision|primera)\b""").containsMatchIn(t)
        ) return Orden(Tipo.CAMINAR)

        if (Regex("""\b(conoce|conocer|reconoce|reconocer|estudia)\b.*\bcuerpo\b""").containsMatchIn(t)) {
            return Orden(Tipo.CONOCER)
        }
        if (Regex("""\b(primera mision|mision del cuerpo)\b""").containsMatchIn(t)) {
            return Orden(Tipo.ACTUAL)
        }

        if (Regex("""\b(usar|usa|usar)\b.*\b(cuerpo|cuarto)\b""").containsMatchIn(t) ||
            Regex("""\busa tu cuerpo\b""").containsMatchIn(t)
        ) return Orden(Tipo.USAR)

        // Genérico: «entrena tu cuerpo» → la etapa que le toque.
        if (Regex("""\bentrena[r]?\b.*\bcuerpo\b""").containsMatchIn(t) ||
            Regex("""\btu cuerpo\b""").containsMatchIn(t) && Regex("""\b(entrena|mision|primera|para)\b""").containsMatchIn(t)
        ) return Orden(Tipo.ACTUAL)

        return null
    }

    /** Etapa actual → id que entiende el motor (`window.cuerpoMision`). */
    fun motorDe(etapa: Int): String = Cuerpo.etapa(etapa).id
}
