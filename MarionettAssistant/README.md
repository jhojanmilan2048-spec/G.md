# MarionettAssistant

Aplicación Android de asistente conversacional, con rutas locales y online, estudio, avatar interactivo y automatizaciones locales. El código es Kotlin/Android, con módulos `:app` y `:localengine`.

## Lectura recomendada

Si vas a continuar el desarrollo con una IA o incorporarte al proyecto:

1. Lee primero [`AGENTS.md`](AGENTS.md): reglas de trabajo y límites que no se deben romper.
2. Lee [`docs/AI_HANDOFF.md`](docs/AI_HANDOFF.md): estado, arquitectura, decisiones de producto, archivos clave, validación y problema actual de WhatsApp.
3. Consulta las guías de cada función en la sección de documentación de ese handoff.

## Build rápido

- Android SDK Platform 36.
- JDK 21 (el wrapper está configurado para solicitarlo).
- Gradle Wrapper 8.13; Android Gradle Plugin 8.13.2; Kotlin 2.4.21.
- Mínimo Android 8/API 26; `targetSdk` 36.

Desde la raíz:

```bash
./gradlew :app:compileDebugKotlin --no-daemon
./gradlew :app:testDebugUnitTest :app:lintDebug :app:assembleDebug --no-daemon
```

Para ejecución instrumental se necesita un teléfono o emulador:

```bash
./gradlew :app:connectedDebugAndroidTest --no-daemon
```

La primera compilación puede requerir descarga de Gradle/JDK/dependencias y configuración de `local.properties`. No se incluyen SDK, APK ni credenciales en el ZIP.

## Estado del artefacto

Versión **1.9** (`versionCode 10`). Verificada el 03/11/2026 con JDK 21 + Android SDK 36:

| Comprobación | Resultado |
|---|---|
| `:app:compileDebugKotlin` | ✅ correcto |
| `:app:testDebugUnitTest` | ✅ 125 pruebas, 0 fallos |
| `:app:lintDebug` | ✅ **0 errores** (142 avisos) |
| `:app:assembleDebug` | ⏭️ no ejecutado (se verifica con pruebas y lint) |

Cambios de esta versión en [`CHANGELOG.md`](CHANGELOG.md). **No está probada en un teléfono
real**: la última confirmación de campo es de la 1.5.

En 1.9 Marionett usa **151 de las 172 animaciones importadas por sí solo**: baila con la música
(sincronizado), cambia de postura cuando está ocioso (80 reposos, de los que 9 se hacen una sola
vez porque no cierran en bucle) y saluda cuando lo saludás de verdad.

En 1.8 el avatar reproduce **animaciones `.vrma` reales sincronizadas con la música**: cada clip
tiene su ritmo medido por autocorrelación del rebote de cadera y se reproduce a la velocidad que
lo encaja con la canción, con marcador de pulso manual para corregir cuando haga falta. Además los
pies ya no se hunden (corrección de suelo por fotograma).

En 1.7 el avatar reproduce **animaciones `.vrma` reales** que se importan desde el teléfono
(archivos sueltos o un `.zip`): 14 emociones, 11 gestos procedurales, 5 bailes de fórmula, modo
fiesta y reacción automática a lo que suene. El cargador es propio (`assets/js/vrma-loader.js`):
no hizo falta actualizar el motor ni añadir el plugin de pixiv. Verificado con **0,000 mm** de
error frente a la implementación oficial en 172 clips.

**La app se entrega sin animaciones de terceros**: los paquetes que circulan mezclan material de
pago y coreografías con derechos. Importarlas en el propio teléfono sí es posible y es lo que
hace la app. Detalle en [`analisis/ANIMACIONES_ENCONTRADAS.md`](../analisis/ANIMACIONES_ENCONTRADAS.md).

En el chat se pueden **adjuntar imágenes** (botón de imagen junto al campo de texto). La foto
no se envía a ninguna nube: se reduce en el teléfono, se le reconoce el texto y, con el
perceptor instalado, se describe lo que se ve; el motor de chat recibe solo ese texto.

El análisis de pantalla ya no manda la imagen a Gemma: usa huella de pantalla → OCR de
ML Kit → descripción del perceptor FastVLM → respuesta de **Gemma sobre texto**. Se mide
en ~1–1,5 s en frío y <300 ms si la pantalla no cambió (antes 10–30 s). Para activarlo hay
que descargar el perceptor una vez desde **Herramientas → Perceptor visual rápido**
(1,16 GB); sin él, el análisis funciona igual con OCR solo. El APK pasa a 55 MB porque
el modelo de OCR viaja dentro para funcionar sin conexión. Lo que **no** está verificado: ejecución en un teléfono físico, envío real de WhatsApp y calidad de las respuestas de Groq/Gemma. El flujo de WhatsApp programado se rediseñó para reintentar y para dejar un diagnóstico por etapas; falta confirmarlo en el dispositivo de la persona usuaria (ver [`docs/AI_HANDOFF.md`](docs/AI_HANDOFF.md) §6).
