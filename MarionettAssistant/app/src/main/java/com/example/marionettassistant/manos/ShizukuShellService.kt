package com.example.marionettassistant.manos

import kotlin.system.exitProcess

/**
 * A14 — El brazo ejecutor. Shizuku arranca esta clase en un proceso
 * con uid de SHELL (los privilegios de ADB). No toca nada de la app:
 * recibe un comando ya fabricado por ManosPolicy, lo corre con un
 * tope de 15 s y devuelve la salida. Sin estado, sin sorpresas.
 */
class ShizukuShellService : IShizukuShell.Stub() {

    override fun destroy() {
        exitProcess(0)
    }

    override fun ejecutar(comando: String?): String {
        if (comando.isNullOrBlank()) return "ERR-1:comando vacío"
        return try {
            val proceso = ProcessBuilder("sh", "-c", comando)
                .redirectErrorStream(true)
                .start()
            val salida = StringBuilder()
            val lector = Thread {
                proceso.inputStream.bufferedReader().forEachLine { linea ->
                    if (salida.length < 4000) salida.append(linea).append('\n')
                }
            }
            lector.start()
            val termino = esperar(proceso, 15_000L)
            if (!termino) {
                proceso.destroyForcibly()
                return "ERR-2:el comando no terminó en 15 s"
            }
            lector.join(1_000L)
            val codigo = proceso.exitValue()
            if (codigo == 0) "OK:${salida.toString().trim()}"
            else "ERR$codigo:${salida.toString().trim()}"
        } catch (e: Exception) {
            "ERR-3:${e.message ?: e.javaClass.simpleName}"
        }
    }

    /** waitFor con timeout sin depender de APIs nuevas (minSdk 26 lo trae,
     *  pero el proceso shell corre fuera del framework: mejor a mano). */
    private fun esperar(proceso: Process, maxMs: Long): Boolean {
        val limite = System.currentTimeMillis() + maxMs
        while (System.currentTimeMillis() < limite) {
            try {
                proceso.exitValue()
                return true
            } catch (_: IllegalThreadStateException) {
                Thread.sleep(100L)
            }
        }
        return false
    }
}
