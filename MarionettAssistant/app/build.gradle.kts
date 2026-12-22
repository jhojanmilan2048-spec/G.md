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
        versionCode = 177
        versionName = "1.64.85"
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

    buildTypes {
        release {
            isMinifyEnabled = false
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