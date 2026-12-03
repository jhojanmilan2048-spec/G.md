package com.example.marionettassistant.core.util

import java.security.MessageDigest

/**
 * Auditoría Ponytail (1.59.0): el hex del digesto estaba escrito4 veces
 * (2 instaladores, EjecutorDeOrden, VozDaniela) — una sola función.
 */
fun digestoHex(digest: MessageDigest): String =
    digest.digest().joinToString("") { "%02x".format(it) }
