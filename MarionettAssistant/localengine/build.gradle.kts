plugins {
    alias(libs.plugins.android.library)
}

android {
    namespace = "com.example.marionettassistant.localengine"
    compileSdk = 36

    defaultConfig {
        minSdk = 26
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_1_8
        targetCompatibility = JavaVersion.VERSION_1_8
    }
}

dependencies {
    // API Kotlin de LiteRT-LM encapsulada en este módulo Java; Room se procesa
    // con KSP en el módulo principal.
    implementation("com.google.ai.edge.litertlm:litertlm-android:0.17.1")
}
