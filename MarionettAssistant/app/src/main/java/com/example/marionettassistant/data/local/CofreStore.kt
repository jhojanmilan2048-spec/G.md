package com.example.marionettassistant.data.local

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import android.util.Log
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * M15 G10 — COFRE DEL DIARIO (cifrado local + apertura con huella).
 *
 * Dos capas, cada una con su trabajo:
 *
 * 1. **Cifrado a nivel disco** (siempre activo, sin fricción): los valores
 *    de diario/memoria/fechas se guardan cifrados con una clave AES-256
 *    del **AndroidKeyStore** (hardware-backed, no exportable). Nadie los
 *    lee desde una copia de backup, ADB o forensia sin pasar por el
 *    Keystore del dispositivo. La migración cifra lo que ya existía en
 *    claro la primera vez que se usa.
 *
 * 2. **Apertura con huella** (la promesa G10): el contenido SOLO sale a
 *    la conversación/UI con la sesión **abierta** (`abierto`), y se abre
 *    con `BiometricPrompt` (huella, o PIN/patrón del dispositivo como
 *    «clave» de respaldo). La sesión vive en memoria: al morir el
 *    proceso, el cofre queda CERRADO — la próxima vez, huella otra vez.
 *
 * Por qué la capa2 es de sesión y no por-operación: el diario se escribe
 * en cada evento (pensamiento, gimnasio, celebración) — exigir huella en
 * cada escritura sería inutilizable. La huella abre la LECTURA; la
 * escritura siempre es posible porque el dato va cifrado a disco.
 *
 * Contrato:
 *  - `cifrar`/`descifrar` transparentes para los stores (envelope
 *    `COFRE1:iv:ct`); `descifrar` con passthrough: lo que no lleva la
 *    marca se lee tal cual (migración perezosa + compatibilidad).
 *  - `MENSAJE_CERRADO` lo devuelven los `bloque*` para que ELLA sepa que
 *    el cofre está cerrado, sin filtrar una línea de contenido.
 *  - Escrituras NUNCA se bloquean (van cifradas igual).
 */
object CofreStore {

    private const val TAG = "CofreStore"
    private const val ALIAS = "marionett_cofre_v1"
    private const val MARCA = "COFRE1:"
    private const val PROVIDER = "AndroidKeyStore"

    /** Prefs cuyos VALORES van cifrados a disco. */
    private val PROTEGIDOS = setOf("diario_vida", "hechos_vida", "rituales_prefs")

    /** Lo que ella ve en el prompt cuando el cofre está cerrado. */
    const val MENSAJE_CERRADO =
        "\n\n🔒 COFRE CERRADO: tu diario, tu memoria y tus fechas están bajo " +
        "llave; NO inventes ni menciones su contenido. Si te lo piden, pide " +
        "que diga «abre el cofre» — él pone la huella y entonces podrás " +
        "usarlos. No repitas este aviso en turnos seguidos."

    /** Sesión abierta (en memoria; al morir el proceso, cerrada). */
    @Volatile
    var abierto: Boolean = false
        private set

    fun abrirSesion() {
        abierto = true
        Log.i(TAG, "Cofre ABIERTO (sesión en memoria)")
    }

    fun cerrarSesion() {
        abierto = false
        Log.i(TAG, "Cofre cerrado")
    }

    fun estaProtegido(prefsName: String): Boolean = prefsName in PROTEGIDOS

    // ── Cifrado a nivel disco (capa1, siempre) ───────────────────────

    private fun clave(): SecretKey? = try {
        val ks = KeyStore.getInstance(PROVIDER).apply { load(null) }
        (ks.getKey(ALIAS, null) as? SecretKey) ?: generarClave()
    } catch (t: Throwable) {
        Log.w(TAG, "Keystore no disponible: ${t.message}")
        null
    }

    private fun generarClave(): SecretKey? = try {
        val spec = KeyGenParameterSpec.Builder(
            ALIAS,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .setRandomizedEncryptionRequired(true)
            .build()
        KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, PROVIDER)
            .apply { init(spec) }
            .generateKey()
    } catch (t: Throwable) {
        Log.w(TAG, "No pude generar la clave del cofre: ${t.message}")
        null
    }

    /** Envuelve un valor en claro (`COFRE1:iv:ct`). Sin Keystore → tal cual (no romper). */
    fun cifrar(texto: String): String {
        val k = clave() ?: return texto
        return try {
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.ENCRYPT_MODE, k)
            MARCA +
                Base64.encodeToString(cipher.iv, Base64.NO_WRAP) + ":" +
                Base64.encodeToString(
                    cipher.doFinal(texto.toByteArray(Charsets.UTF_8)), Base64.NO_WRAP
                )
        } catch (t: Throwable) {
            Log.w(TAG, "No pude cifrar: ${t.message}")
            texto
        }
    }

    /** Abre un valor. Sin marca COFRE1 → se devuelve tal cual (migración perezosa). */
    fun descifrar(bruto: String): String {
        if (!bruto.startsWith(MARCA)) return bruto
        val k = clave() ?: return ""
        return try {
            val cuerpo = bruto.removePrefix(MARCA)
            val i = cuerpo.indexOf(':')
            if (i <= 0) return ""
            val iv = Base64.decode(cuerpo.substring(0, i), Base64.NO_WRAP)
            val ct = Base64.decode(cuerpo.substring(i + 1), Base64.NO_WRAP)
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, k, GCMParameterSpec(128, iv))
            String(cipher.doFinal(ct), Charsets.UTF_8)
        } catch (t: Throwable) {
            Log.w(TAG, "No pude descifrar: ${t.message}")
            ""
        }
    }

    // ── Migración única: lo que estaba en claro pasa a cifrado ───────

    @Volatile
    private var migrado = false

    /** Cifra en el sitio todo lo que estaba en claro en los prefs protegidos. */
    fun preparar(context: Context) {
        if (migrado) return
        synchronized(this) {
            if (migrado) return
            try {
                for (nombre in PROTEGIDOS) {
                    val prefs = context.applicationContext
                        .getSharedPreferences(nombre, Context.MODE_PRIVATE)
                    val editor = prefs.edit()
                    var cambios = false
                    for ((k, v) in prefs.all) {
                        if (v is String && !v.startsWith(MARCA)) {
                            editor.putString(k, cifrar(v))
                            cambios = true
                        }
                    }
                    if (cambios) editor.apply()
                }
                Log.i(TAG, "Cofre preparado: datos históricos cifrados")
            } catch (t: Throwable) {
                Log.w(TAG, "Migración del cofre falló: ${t.message}")
            }
            migrado = true
        }
    }
}
