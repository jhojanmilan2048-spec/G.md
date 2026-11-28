# Auditoría del código de MarionettAssistant

**Fecha:** 6 de noviembre de 2026 · **Base:** 1.12 → 1.13
**Alcance:** todo el proyecto, módulo por módulo.

| Módulo | Archivos | Líneas |
|---|---|---|
| `:app` — Kotlin | 69 | 19.104 |
| `:localengine` — Java | 3 | 611 |
| Motor del avatar — JS/HTML propio | 2 | 1.952 |
| Librerías de terceros (no auditadas) | 4 | 63.845 |
| Pruebas | 20 | 1.692 |

**Método:** inventario de las 834 funciones Kotlin, rastreo automatizado de 24 patrones de riesgo
(`!!`, `runBlocking`, `catch` vacíos, I/O en hilo principal, `CoroutineScope` sin cancelar, JSON sin
comprobar…), y **lectura completa** de los módulos donde han aparecido los fallos reales: avatar,
música, importación, envío programado y servicio de notificaciones.

**Lo que esta auditoría NO puede decir:** nada sobre comportamiento en tu teléfono. Sigue sin haber
pruebas instrumentadas. Todo lo de abajo es estático (leído) o verificado con el motor JS en Node.

---

## 1. Fallos que causaban los síntomas que ya viste

### 1.1 · El motor nunca recibía la lista de animaciones al arrancar — **corregido**

`actualizarCatalogoAnimaciones()` solo se llamaba **después de importar** (`procesarImportacionAnimaciones`).
Al reiniciar la app, el motor JS arrancaba con la lista vacía.

Consecuencias, todas reales:

- `vrma.reposos` vacío → **ningún reposo automático**, aunque tuvieras 80 importados.
- `bailesDisponibles = 0` → la música **nunca** elegía un clip, siempre baile procedural.
- El interruptor «Reposos: sí/no» se guardaba pero el motor no lo recibía en esa sesión.

**Arreglo:** se sincroniza el catálogo en `onCreate`, no solo tras importar
(`ChatActivity.kt`, tras `observarErroresDeAnimacion()`).

### 1.2 · «Avatar listo» se declaraba antes de que el avatar existiera — **corregido**

`onEngineReady()` lo emite el motor JS **al final del script**, en cuanto Three.js está cargado
(`AvatarWebView.html:1272`). El VRM son 17 MB y se carga **después**, de forma asíncrona.
Pero `AvatarController` hacía:

```kotlin
avatarView.onEngineReady = { avatarListo = true }   // ← motor ≠ avatar
```

Cualquier clip pedido en esa ventana se rechazaba con **«el avatar todavía no está listo»**, y se
perdía para siempre: al terminar la carga solo se reenviaba el catálogo, nunca el clip.
Esto pasaba de verdad al abrir la app con música sonando.

**Arreglo:** dos banderas separadas (`motorListo` / `avatarListo`) y una **cola de un clip
pendiente** que se reproduce en `onAvatarLoaded`. También se aplica ahí el valor de reposos.

### 1.3 · El respaldo al baile procedural nunca se activaba con música — **corregido**

El observador pedía el baile así:

```kotlin
avatarController.animar(elegido, bucle = true, bpm = estado.bpm)   // motivo = "manual"
```

El manejador de errores de la 1.11 solo reacciona a `motivo == "baile"`. Resultado: si el clip
fallaba con música, **no** se caía al baile procedural. El respaldo existía y no servía.

**Arreglo:** `motivo = "baile"`.

### 1.4 · `ritmoManual(bpm)` escribía en vez de leer — **corregido (eliminado)**

```kotlin
fun ritmoManual(bpm: Int): Boolean = guardarRitmoManual(bpm)
```

Un *getter* con nombre de lectura que guardaba. No tenía llamadas, pero era una trampa para
cualquiera que lo usara después (incluido yo). Eliminado; el ritmo calibrado se lee con
`bpmCalibrado()`.

### 1.5 · `contains("ly")` clasificaba animaciones por accidente — **corregido**

```kotlin
n.contains("sit") || n.contains("ly") -> "Sentarse"
```

«Jelly», «Only», «Family» caían en *Sentarse*. Ahora `lying` / `lazy`, que era la intención.

### 1.6 · Lectura de la biblioteca en el hilo principal — **corregido**

`VrmaLibrary.bailes()` recorre `filesDir` y `assets` **en cada emisión** del estado de música, y se
llamaba desde `lifecycleScope.launch` (hilo principal). Ahora va por `Dispatchers.IO`.

---

## 2. Fallo grave que sigue abierto: el envío programado de WhatsApp

Esta vez encontré **por qué** falla, no solo que falla.

`WhatsAppScheduledMessageWorker.doWork()` termina así:

```kotlin
applicationContext.startActivity(
    WhatsAppScheduledMessageScheduler.createWhatsAppIntent(message)
)
WhatsAppScheduledMessagePrefs.recordStage(..., WA_OPEN_REQUESTED)
Result.success()
```

**Desde Android 10, un Worker en segundo plano no puede abrir actividades.** La llamada no lanza
excepción: el sistema la descarta en silencio. Por eso el worker se declara «correcto» y la etapa
se queda clavada en `WA_OPEN_REQUESTED`: es exactamente el cuadro que describías.

Exenciones posibles, y el estado de cada una en el proyecto:

| Vía | Estado |
|---|---|
| Permiso «dibujar sobre otras apps» | **Declarado** en el manifest (`SYSTEM_ALERT_WINDOW`), pero si el usuario no lo concedió no exime. Es la vía que ya existe y probablemente la que falla |
| Servicio de accesibilidad conectado | El servicio **está** y es el que hace el envío; un servicio accesible vinculado por el sistema sí está exento. Depende de que esté realmente conectado, no solo «habilitado» en Ajustes |
| Alarma exacta | **No implementada**: cero `AlarmManager`, sin `SCHEDULE_EXACT_ALARM`. Por eso además los avisos no son puntuales en HyperOS |

**Arreglo propuesto (no aplicado todavía, cambia arquitectura):** mover el `startActivity` del
worker al `WhatsAppAccessibilityService` (exento, porque el sistema lo tiene vinculado), disparado
por un `PendingIntent` de `AlarmManager.setExactAndAllowWhileIdle`, con comprobación de
`canScheduleExactAlarms()` y caída a WorkManager si lo deniegan. Son ~150 líneas y toca el manifest.

**No lo apliqué a ciegas** porque no puedo probarlo en tu teléfono y un cambio así, mal hecho, deja
de enviar también los avisos que hoy sí llegan (tarde, pero llegan). Decime si lo hago.

---

## 3. Hallazgos medios (documentados, sin tocar)

| # | Dónde | Qué es | Riesgo |
|---|---|---|---|
| 3.1 | `ChatViewModel` → `LocalToolDispatcher` → `LiteRtLmBridge.generate` | `runBlocking(Dispatchers.IO)` dentro de una llamada que es `synchronized` en el motor. Si una herramienta volviera a llamar al motor, se bloquea | Bloqueo del hilo del motor. Deuda ya anotada en `CHANGELOG:706` |
| 3.2 | `VrmaLibrary.importarZip` | `readBytesAcotados` lanza `IllegalStateException` si un elemento pasa de 40 MB y **aborta el lote entero**. `ChatActivity` lo captura y muestra «importación fallida» sin decir cuál | Importar 172 clips y perder todo por uno corrupto |
| 3.3 | `NowPlayingWatcher` | Sondeo cada 1,5 s en el hilo principal, sin fin mientras el servicio viva. `_nowPlaying` es estático y sobrevive a la muerte del servicio | Batería; canción «fantasma» tras reiniciar el servicio |
| 3.4 | `EngineeringMath` | Sin guardas de dominio: `x/0` → `Infinity`, `sqrt(-1)` → `NaN`, `ln(0)` → `-Infinity`. El graficador los dibuja como huecos o basura | Gráficas incorrectas, no cuelgues |
| 3.5 | `AvatarView.release()` | No limpia `onAnimacionIniciada`, `onAnimacionError`, `onDiagnosticoListo` | Fuga leve al cerrar la pantalla |
| 3.6 | 7 archivos | `CoroutineScope(...)` creados sin `cancel()` asociado a un ciclo de vida | Trabajo que sobrevive a su pantalla |
| 3.7 | `ScreenShareSessionService` | `captureThread!!` y creación del `HandlerThread` sin sincronizar, desde hilos distintos | `NPE` posible en re-conexión rápida |

## 4. Hallazgos bajos

- **43 `lateinit`** en `ChatActivity` (33), `StudyActivity` (5) y `FunctionGraphActivity` (5). Sin
  `isInitialized` fuera de los sitios ya protegidos.
- **81 `Toast`** sin `try` (en Android 12+ `Toast` no lanza si no hay ventana, así que es cosmético).
- **141 avisos de lint**, 0 errores. Los grandes: `UseKtx` 43, `GradleDependency` 19,
  `UseTomlInstead` 19, `UnusedResources` 15.
- **`ChatActivity` 4.215 líneas y 142 funciones**; `ChatViewModel` 2.000 y 53. Es el 32 % del
  código en dos archivos. No tiene ningún fallo por sí mismo, pero es donde más caro sale cada
  error mío.

## 5. Lo que revisé y **descarté** (falsos positivos)

En una auditoría, lo que se descarta también es resultado:

| Sospecha | Veredicto |
|---|---|
| El interruptor «Reposos: sí/no» no guardaba | **Falso.** Es una propiedad con *getter/setter* que persiste en `MarionettAnimaciones` y avisa al controlador |
| 37 `JSONObject.getString` podían lanzar al leer prefs corruptas | **Falso** en `WhatsAppScheduledMessagePrefs`: `readLocked` está envuelto en `runCatching` y usa `opt*`. El regex contaba también `getString` de `SharedPreferences` |
| `:localengine` tenía carreras | **Falso.** Todos los métodos públicos del puente son `synchronized` |
| Las 6 excepciones de `VrmaLibrary` escapaban | **Falso** en la ruta de UI: `procesarImportacionAnimaciones` las captura |
| Fuga de la Activity por el puente JS | **Falso.** `release()` llama a `removeJavascriptInterface` y `destroy()` |

---

## 6. Estado tras los arreglos

- `testDebugUnitTest`: **127 pruebas, 0 fallos**.
- `lintDebug`: **0 errores, 141 avisos**.
- Los 4 fallos del bloque 1 están corregidos; el bloque 2 (WhatsApp) queda **diagnosticado y
  propuesto**, pendiente de tu decisión.

## 7. Lo que sigo sin poder garantizar

1. **Nada está probado en el Poco X7 Pro.** Las pruebas son unitarias (JVM) y mías en Node.
2. **Cero pruebas instrumentadas** (`androidTest` solo tiene la plantilla). Todo lo que toca
   Android de verdad —WebView, servicios, accesibilidad, WorkManager— no tiene red.
3. Sin pruebas: `GroqRepository`, `LocalDocumentReader`, workers de WhatsApp,
   `ShimejiAssistantService`, `ChatViewModel`, `VisionPerceptorInstaller`, `OfflineModelInstaller`.

Los arreglos de hoy nacen de leer el código, no de verlo funcionar. La confirmación real es la
pantalla del teléfono.
