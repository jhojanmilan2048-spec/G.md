pluginManagement {
    repositories {
        google {
            content {
                includeGroupByRegex("com\\.android.*")
                includeGroupByRegex("com\\.google.*")
                includeGroupByRegex("androidx.*")
            }
        }
        mavenCentral()
        gradlePluginPortal()
    }
}
plugins {
    id("org.gradle.toolchains.foojay-resolver-convention") version "1.0.0"
}
// ---------------------------------------------------------------------------
// v1.31 — El motor de la voz de Daniela (sherpa-onnx, AAR oficial de k2-fsa)
// no existe en Maven Central y pesa 56 MB, así que no viaja en la entrega:
// este bloque lo BAJA SOLO la primera vez (durante el Sync) y lo verifica
// byte a byte contra su SHA-256 antes de aceptarlo. Sin pasos manuales.
// ---------------------------------------------------------------------------
run {
    val version = "1.12.40"
    val shaEsperado = "a7699d6a2e638a38791b2459cb0099c7577e6e5fca6b8ae916742c872a618b82"
    val carpeta = File(rootDir, "repo-local/com/k2fsa/sherpa/onnx/sherpa-onnx/$version")
    val aar = File(carpeta, "sherpa-onnx-$version.aar")

    fun sha256De(f: File): String {
        val md = java.security.MessageDigest.getInstance("SHA-256")
        f.inputStream().use { entrada ->
            val tope = ByteArray(1 shl 16)
            while (true) {
                val n = entrada.read(tope)
                if (n < 0) break
                md.update(tope, 0, n)
            }
        }
        return md.digest().joinToString("") { "%02x".format(it) }
    }

    if (!aar.isFile || sha256De(aar) != shaEsperado) {
        if (aar.isFile) {
            println("El motor de voz estaba corrupto: lo bajo de nuevo...")
            aar.delete()
        } else {
            println("Primera vez: bajando el motor de la voz de Daniela (sherpa-onnx $version, ~56 MB)...")
        }
        carpeta.mkdirs()
        val bajando = File(carpeta, "sherpa-onnx-$version.aar.bajando")
        try {
            java.net.URI("https://github.com/k2-fsa/sherpa-onnx/releases/download/v$version/sherpa-onnx-$version.aar")
                .toURL().openStream().use { entrada ->
                    bajando.outputStream().use { salida -> entrada.copyTo(salida) }
                }
        } catch (e: Exception) {
            bajando.delete()
            throw GradleException(
                "No pude bajar el motor de la voz de Daniela (¿hay internet?). " +
                    "Revisa la conexión y dale a Sync otra vez. Detalle: ${e.message}"
            )
        }
        val sha = sha256De(bajando)
        if (sha != shaEsperado) {
            bajando.delete()
            throw GradleException(
                "La descarga del motor de voz llegó corrupta (sha $sha). Dale a Sync otra vez."
            )
        }
        if (!bajando.renameTo(aar)) {
            throw GradleException("No pude mover ${bajando.name} a su sitio. Dale a Sync otra vez.")
        }
        println("Motor de voz bajado y VERIFICADO byte a byte: ${aar.name}")
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
        // v1.31 — repositorio Maven LOCAL del proyecto: sirve el AAR de
        // sherpa-onnx (motor de la voz de Daniela) que no existe en Maven
        // Central. El AAR lo baja DESCARGAR_AAR.ps1 (SHA-256 verificado).
        // Nota: declarado como repo de verdad (y no files(...) en el módulo)
        // porque AGP 8 tiene un fallo conocido con AAR locales sueltos:
        // «Null extracted folder for artifact».
        maven {
            url = uri("repo-local")
            content { includeGroup("com.k2fsa.sherpa.onnx") }
        }
    }
}

rootProject.name = "MarionettAssistant"
include(":app", ":localengine")