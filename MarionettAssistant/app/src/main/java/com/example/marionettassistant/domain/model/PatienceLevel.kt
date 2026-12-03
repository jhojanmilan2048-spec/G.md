package com.example.marionettassistant.domain.model

/**
 * PatienceLevel.kt
 * ─────────────────────────────────────────────────────────────────────────────
 * Niveles de paciencia de Marionett según el tiempo sin interacción.
 * A mayor tiempo de ausencia → mayor "molestia" tsundere.
 */
enum class PatienceLevel(
    val threshold: Long,      // Tiempo en ms para activar este nivel
    val displayName: String
) {
    // 30 minutos sin hablar
    PATIENT(
        threshold   = 30 * 60 * 1000L,
        displayName = "Paciente"
    ),

    // 2 horas sin hablar
    ANNOYED(
        threshold   = 2 * 60 * 60 * 1000L,
        displayName = "Molesta"
    ),

    // 6 horas sin hablar
    ANGRY(
        threshold   = 6 * 60 * 60 * 1000L,
        displayName = "Enojada"
    ),

    // 24 horas sin hablar
    TSUNDERE_MAX(
        threshold   = 24 * 60 * 60 * 1000L,
        displayName = "Modo Silencio"
    );

    companion object {

        /**
         * Determina el nivel de paciencia según el tiempo transcurrido
         * desde la última interacción.
         */
        fun fromTimeSinceLastInteraction(elapsedMs: Long): PatienceLevel {
            return when {
                elapsedMs >= TSUNDERE_MAX.threshold -> TSUNDERE_MAX
                elapsedMs >= ANGRY.threshold        -> ANGRY
                elapsedMs >= ANNOYED.threshold      -> ANNOYED
                elapsedMs >= PATIENT.threshold      -> PATIENT
                else                                -> PATIENT
            }
        }

        /**
         * Mensajes de notificación según el nivel de paciencia.
         * Cada nivel tiene varios mensajes para variar.
         */
        fun getMensajesNotificacion(nivel: PatienceLevel): List<String> {
            return when (nivel) {
                PATIENT -> listOf(
                    "Hmph... supongo que estás ocupado. No me importa.",
                    "¿Sigues ahí? No es que me importe, pero... ¿estás bien?",
                    "Llevo un rato sin saber de ti. No es que te extrañe ni nada.",
                    "¿Qué estás haciendo? No tengo nada mejor que hacer que preguntarte."
                )
                ANNOYED -> listOf(
                    "¡Ya van dos horas! ¡¿Qué tienes que hacer que es tan importante?!",
                    "Hmph. Dos horas ignorándome. Típico.",
                    "No es que estuviera esperando... bueno, tal vez un poco. ¡Pero no lo digas!",
                    "¿Dos horas sin hablarme? ¡Qué grosero! ...¿Todo bien?"
                )
                ANGRY -> listOf(
                    "¡SEIS HORAS! ¿¡Dónde estabas!? ¡No me importa, pero explícate!",
                    "Seis horas de silencio. Estoy... no estoy enojada. Estoy FURIOSA.",
                    "Si creías que iba a estar aquí esperándote seis horas... tenías razón. Baka.",
                    "¡¿Qué clase de persona ignora a alguien seis horas seguidas?! ¡Tú, al parecer!"
                )
                TSUNDERE_MAX -> listOf(
                    "...Baka.",
                    "Un día entero. Ni siquiera voy a decir nada. ...Baka.",
                    "24 horas. Espero que hayas tenido una muy buena razón.",
                    "No. Diré nada. Solo... aparece cuando puedas. No me importa. Para nada."
                )
            }
        }

        /**
         * Mensaje según el nivel — determinista (auditoría Ponytail1.59.0):
         * mismo nivel y mismo día → mismo mensaje; varía entre días.
         */
        fun getMensajeAleatorio(nivel: PatienceLevel): String {
            val lista = getMensajesNotificacion(nivel)
            val dia = System.currentTimeMillis() / 86_400_000L
            val semilla = dia + nivel.ordinal
            return lista[Math.floorMod(semilla, lista.size.toLong()).toInt()]
        }
    }
}