# Borradores archivados

Estos archivos estaban directamente en `app/`, fuera del source set Android estándar. No se compilan en la aplicación; la fuente activa es `app/src/main/`.

Se conservan aquí para no perder el material original y para evitar confundirlos con la implementación activa. Son snapshots antiguos: `kotlin/Groqrepository.kt` usa el modelo retirado `llama-3.1-8b-instant` y contiene un placeholder literal (`TU_API_KEY_AQUI`); no es una clave real y ese archivo no debe usarse como configuración. `assets/cerebro.tflite` es un modelo sin vocabulario/etiquetas integrado con la app; no se ejecutaba y se archivó fuera del APK. Los archivos vacíos y scripts `.main.kts` estaban sin implementación.
