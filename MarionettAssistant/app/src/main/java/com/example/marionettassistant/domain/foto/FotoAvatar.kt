package com.example.marionettassistant.domain.foto


/**
 * Decodifica la foto que llega del motor (F4).
 *
 * El WebView entrega la captura como data URL (`data:image/png;base64,....`). Esta clase la
 * valida y la convierte en bytes PNG listos para `MediaStore`. Está separada de la pantalla
 * para poder probarla a secas: la parte difícil de una foto no es guardarla, es no guardar
 * basura cuando el motor devuelve algo raro.
 */
object FotoAvatar {

    private const val PREFIJO = "data:image/png;base64,"

    /** Cabecera PNG real: 8 bytes que no dependen de nadie. */
    private val CABECERA_PNG = byteArrayOf(
        0x89.toByte(), 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A
    )

    /** Una foto de menos de 1 KB es un canvas vacío o un render negro: no vale. */
    const val BYTES_MINIMOS = 1024

    /**
     * Convierte la data URL en bytes PNG, o `null` si no es una foto de verdad.
     *
     * Rechaza: prefijo que no es PNG, base64 corrupto, resultados diminutos y bytes que no
     * empiezan con la cabecera PNG. Todo con `null`, nunca con excepción: la foto es un
     * extra, no puede tumbar la pantalla.
     */
    fun decodificar(dataUrl: String?): ByteArray? {
        val texto = dataUrl?.trim() ?: return null
        if (!texto.startsWith(PREFIJO)) return null
        val base64 = texto.removePrefix(PREFIJO)
        if (base64.isEmpty()) return null
        val bytes = try {
            // java.util.Base64 (API 26+; minSdk 29): funciona igual en el teléfono y
            // en las pruebas unitarias, donde android.util.Base64 es un stub.
            java.util.Base64.getMimeDecoder().decode(base64)
        } catch (e: IllegalArgumentException) {
            return null
        }
        if (bytes.size < BYTES_MINIMOS) return null
        if (!empiezaConCabeceraPng(bytes)) return null
        return bytes
    }

    /** Nombre del archivo: fecha legible, sin segundos raros ni caracteres que molesten. */
    fun nombreDeArchivo(epochMs: Long): String {
        // Formato fijo a mano para no depender de Locale: marionett_20261108_153045.png
        val s = java.util.Calendar.getInstance().apply { timeInMillis = epochMs }
        fun dos(n: Int) = if (n < 10) "0$n" else "$n"
        val fecha = "${s.get(java.util.Calendar.YEAR)}" +
            dos(s.get(java.util.Calendar.MONTH) + 1) +
            dos(s.get(java.util.Calendar.DAY_OF_MONTH))
        val hora = dos(s.get(java.util.Calendar.HOUR_OF_DAY)) +
            dos(s.get(java.util.Calendar.MINUTE)) +
            dos(s.get(java.util.Calendar.SECOND))
        return "marionett_${fecha}_$hora.png"
    }

    private fun empiezaConCabeceraPng(bytes: ByteArray): Boolean {
        if (bytes.size < CABECERA_PNG.size) return false
        for (i in CABECERA_PNG.indices) {
            if (bytes[i] != CABECERA_PNG[i]) return false
        }
        return true
    }
}
