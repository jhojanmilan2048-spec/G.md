import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    alias(libs.plugins.ksp)
}

// ── Leer local.properties FUERA del bloque android ───────────────────────────
val localProperties = Properties().apply {
    val file = rootProject.file("local.properties")
    if (file.exists()) file.inputStream().use { load(it) }
}

android {
    namespace = "com.example.marionettassistant"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.example.marionettassistant"
        minSdk = 26
        targetSdk = 36
        versionCode = 199
        versionName = "1.64.107"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"

        // Clave de desarrollo desde local.properties; no es un secreto en el APK.
        buildConfigField(
            "String",
            "GROQ_API_KEY",
            "\"${localProperties.getProperty("GROQ_API_KEY") ?: ""}\""
        )
    }

    // ── Pruebas unitarias: heap acotado (el entorno de CI tiene 2 GB) ──
    testOptions {
        unitTests.all { it.maxHeapSize = "512m" }
    }

    // ── Habilitar generación de BuildConfig ───────────────────────────
    buildFeatures {
        buildConfig = true
        // A14: el contrato IShizukuShell del servicio de manos es AIDL.
        aidl = true
    }

    androidResources {
        noCompress.addAll(
            listOf("bin", "json", "params", "so",
                "txt", "ndarray", "task", "tflite", "gguf")
        )
    }

    // ── M45-r9 (N3) + M45-r12: FIRMA ESTABLE ─────────────────────────────
    // r12 — LECCIÓN del «se desinstaló OTRA vez»: el keystore vivía DENTRO
    // de la carpeta del proyecto, y el flujo real del usuario es un ZIP por
    // versión en una carpeta NUEVA → cada carpeta nacía sin keystore →
    // gradle generaba OTRA clave → firma distinta → Android exigía
    // desinstalar en CADA versión. Ahora el keystore vive en el DIRECTORIO
    // DEL USUARIO (%USERPROFILE%\.marionett\): TODAS las carpetas de
    // versión comparten la MISMA firma para siempre. Si una compilación
    // anterior dejó un keystore en el proyecto, se MIGRA (copia) al
    // directorio del usuario para no cambiar la firma ya instalada.
    // Personalízalo con MARIONETT_STORE_FILE / MARIONETT_STORE_PASSWORD /
    // MARIONETT_KEY_ALIAS / MARIONETT_KEY_PASSWORD en local.properties.
    val keystoreDelUsuario = File(
        System.getProperty("user.home") ?: ".",
        ".marionett" + File.separator + "marionett.keystore"
    )
    val keystoreHeredadoDelProyecto = File(projectDir, "marionett.keystore")
    val storeFileProp = localProperties.getProperty("MARIONETT_STORE_FILE")
    val archivoKeystore = storeFileProp?.let { file(it) } ?: keystoreDelUsuario
    // Nombres SIN colisión (r10-r2): storePassword/keyAlias/keyPassword son
    // propiedades del SigningConfig — un val local con el mismo nombre hace
    // que Kotlin resuelva la autoasignación contra el val LOCAL (no contra
    // la propiedad del receptor) y el sync muere con «Val cannot be
    // reassigned». Los locals se llaman passStore/aliasClave/passClave.
    val passStore = localProperties.getProperty("MARIONETT_STORE_PASSWORD") ?: "marionett2026"
    val aliasClave = localProperties.getProperty("MARIONETT_KEY_ALIAS") ?: "marionett"
    val passClave = localProperties.getProperty("MARIONETT_KEY_PASSWORD") ?: passStore

    val asegurarKeystore = tasks.register("asegurarKeystore") {
        outputs.file(archivoKeystore)
        onlyIf { !archivoKeystore.exists() }
        doLast {
            archivoKeystore.parentFile.mkdirs()
            val heredado = keystoreHeredadoDelProyecto
            if (heredado.isFile) {
                // Firma ya usada en una compilación anterior de ESTA máquina:
                // se conserva (mismo archivo → misma firma → update sin desinstalar).
                heredado.copyTo(archivoKeystore, overwrite = true)
                logger.lifecycle(
                    "M45-r12: keystore MIGRADO desde ${heredado.absolutePath} → " +
                        "${archivoKeystore.absolutePath} (misma firma: la update entra sin desinstalar)."
                )
            } else {
                val javaHome = System.getProperty("java.home")
                    ?: throw GradleException("No hay java.home: no puedo crear el keystore.")
                val bin = File(javaHome, "bin")
                val keytool = File(bin, "keytool.exe").takeIf { it.exists() } ?: File(bin, "keytool")
                val comando = listOf(
                    keytool.absolutePath,
                    "-genkeypair", "-v",
                    "-keystore", archivoKeystore.absolutePath,
                    "-alias", aliasClave,
                    "-keyalg", "RSA", "-keysize", "2048", "-validity", "10950",
                    "-storepass", passStore,
                    "-keypass", passClave,
                    "-dname", "CN=Marionett Assistant, OU=Personal, O=Marionett, C=PE"
                )
                val proceso = ProcessBuilder(comando).redirectErrorStream(true).start()
                val salida = proceso.inputStream.bufferedReader().readText()
                if (proceso.waitFor() != 0) {
                    throw GradleException("No pude crear el keystore: $salida")
                }
                logger.lifecycle(
                    "M45-r12: keystore creado en ${archivoKeystore.absolutePath} — " +
                        "esta carpeta del usuario sobrevive TODAS las versiones: de ahora " +
                        "en adelante las updates entran SIN desinstalar. GUÁRDALO también " +
                        "en un lugar seguro: sin él, una reinstalación desde cero exige desinstalar."
                )
            }
        }
    }
    tasks.matching { it.name.startsWith("validateSigning") || it.name.startsWith("assemble") || it.name.startsWith("bundle") }
        .configureEach { dependsOn(asegurarKeystore) }

    signingConfigs {
        create("release") {
            storeFile = archivoKeystore
            storePassword = passStore
            keyAlias = aliasClave
            keyPassword = passClave
        }
    }

    buildTypes {
        debug {
            // La misma firma estable en debug: instalar por ZIP desde cualquier
            // máquina ya no exige desinstalar la anterior. OJO: la PRIMERA
            // instalación tras esta versión sí exige desinstalar la vieja (una vez).
            signingConfig = signingConfigs.getByName("release")
        }
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("release")
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        // M33-fix: Sceneform 1.24.0 trae Filament 1.72 (bytecode Java
        // 17) — el fork exige target 17; AGP8 ya corre en JDK 17.
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

}

kotlin {
    compilerOptions {
        jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17)
    }
}

dependencies {
    implementation(project(":localengine"))

    // v1.31 — La voz de Daniela (sherpa-onnx corre las voces Piper en el
    // teléfono, 100% local). El AAR es el OFICIAL de k2-fsa, servido desde
    // el repo Maven LOCAL del proyecto (repo-local/, ver settings.gradle.kts);
    // lo baja DESCARGAR_AAR.ps1 porque no existe en Maven Central.
    implementation("com.k2fsa.sherpa.onnx:sherpa-onnx:1.12.40")
    // Para desempacar el modelo .tar.bz2 que publica k2-fsa.
    implementation("org.apache.commons:commons-compress:1.26.1")

    // A14 — Las manos: Shizuku presta los privilegios de shell (ADB) sin root.
    // api = llamadas; provider = el puente que Shizuku necesita en el manifest.
    implementation("dev.rikka.shizuku:api:13.1.5")
    implementation("dev.rikka.shizuku:provider:13.1.5")

    implementation("androidx.core:core-ktx:1.12.0")
    implementation("androidx.webkit:webkit:1.10.0")
    implementation("androidx.appcompat:appcompat:1.6.1")
    // G10 — cofre del diario: apertura con huella (BiometricPrompt con
    // PIN/patrón del dispositivo como respaldo). Fuente verificada en el
    // repo androidx (biometric/BiometricPrompt.java).
    implementation("androidx.biometric:biometric:1.1.0")
    implementation("com.google.android.material:material:1.11.0")
    implementation("androidx.constraintlayout:constraintlayout:2.1.4")

    // M32/M33 — REALIDAD AUMENTADA: ARCore + Sceneform (fork mantenido
    // por Thomas Gorisse / SceneView). Coordenadas REALES publicadas en
    // Maven Central (GROUP=... sceneform, VERSION=1.24.0) — las
    // io.github.sceneform:*:1.2.1 que usé primero NO EXISTEN y su
    // build falló con «Could not find». Un solo artefacto con core+ux;
    // conserva los paquetes com.google.ar.sceneform.* (imports intactos).
    implementation("com.gorisse.thomas.sceneform:sceneform:1.24.0")

    // Corrutinas y ciclo de vida
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.7.3")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.7.0")

    // Room usa KSP para leer símbolos Kotlin sin el parser de metadatos de KAPT.
    val room_version = "2.8.5"
    implementation("androidx.room:room-runtime:$room_version")
    implementation("androidx.room:room-ktx:$room_version")
    ksp("androidx.room:room-compiler:$room_version")

    // WorkManager
    implementation("androidx.work:work-runtime-ktx:2.9.0")

    implementation("androidx.lifecycle:lifecycle-viewmodel-ktx:2.7.0")
    implementation("androidx.activity:activity-ktx:1.9.0")
    implementation("androidx.recyclerview:recyclerview:1.3.2")

    // Cliente HTTP para el chat online Groq; la pantalla local no usa red.
    implementation("com.squareup.okhttp3:okhttp:4.12.0")

    // OCR on-device para el análisis de pantalla rápido: reconoce el texto visible en
    // 30–120 ms y evita que Gemma tenga que mirar la imagen. No envía nada a la red.
    implementation("com.google.mlkit:text-recognition:16.0.1")

    testImplementation("junit:junit:4.13.2")
    // `org.json` en el android.jar de pruebas es un STUB: devuelve nulo o lanza
    // «not mocked». Sin esta dependencia, cualquier prueba que parsee JSON pasa
    // sin comprobar nada (o falla por una razón que no es la suya).
    testImplementation("org.json:json:20240303")
    androidTestImplementation("androidx.test.ext:junit:1.1.5")
    androidTestImplementation("androidx.test.espresso:espresso-core:3.5.1")
}