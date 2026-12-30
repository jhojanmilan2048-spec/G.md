# Auditoría profunda — barrido estático completo de la versión Android

**Fecha:** 27 de diciembre de 2026 · **Base:** v1.64.99 (build 191) + commit de auditoría `1f1a50d`
**Qué es esto:** el complemento línea a línea de `AUDITORIA_FUNCIONES_2026-12.md`. Aquí no se
repiten conclusiones: todo lo de abajo salió de un barrido automatizado + lectura puntual del
código de hoy. Cada punto lleva su ubicación exacta.

---

## 1. Método del barrido

Sobre las 41.445 líneas Kotlin y 9.533 del motor JS: patrones de riesgo (`!!`, `runBlocking`,
`GlobalScope`, `catch` vacíos, fugas de `Handler`, `printStackTrace`, deprecaciones), los 26
permisos y 8 componentes exportados del manifest contra su consumidor real, las reglas de
respaldo (`backup_rules`/`data_extraction_rules`) contra los 26 archivos de
`SharedPreferences` reales, cobertura de tests por clase, peso de assets, gradle/firma/CI, y
las 34 herramientas del dock. **No se ejecutó nada en dispositivo** — lo dinámico sigue
siendo suyo.

---

## 2. HALLAZGO MAYOR — el respaldo de Android sube datos personales a la nube

**Evidencia:** `AndroidManifest.xml:98` declara `allowBackup="true"`. Las reglas de exclusión
(`res/xml/backup_rules.xml` y `data_extraction_rules.xml`) excluyen: Room, el modelo local,
`external`, y **solo 6 prefs** (`marionett_whatsapp_automation`,
`marionett_scheduled_whatsapp_messages`, `marionett_local_actions`, `MarionettShimeji`,
`MarionettMusica`, `MarionettAnimaciones`).

Pero en el código hay **26 archivos de SharedPreferences**. Los NO excluidos (viajan al
respaldo de Google, y a la transferencia de dispositivo si Android la ejecuta):

| Prefs | Qué contiene de verdad (verificado en fuente) |
|---|---|
| `diario_vida` | **Diario de vida de Marionett: texto personal con fechas** (`DiarioStore.kt:23`) |
| `perfil_musical` | **Historial con TÍTULOS de canciones y artistas** (`PerfilMusical.kt:28` — la promesa de r2 era «solo metadatos»; en el dispositivo local se cumple, pero el backup los sube) |
| `marionett_chat_mode` | **El nombre del usuario** («Milan», r1) (`ChatViewModel.kt:2648`) |
| `rituales_prefs` | Cumpleaños y aniversarios con fechas |
| `reglas_entrenamiento` | Las reglas que le enseñaste («cuando te diga X…») |
| `identidad_prefs`, `hechos_vida` | Hechos sobre personas/gustos/planes |
| `entrenador_prefs`, `programa_gimnasio` | XP, nivel, rutina de gimnasio |
| `habilidades_prefs`, `ensayo_prefs`, `avisos_prefs`, `alarma_exacta_prefs`, `partidas_casa`, `marionett_cuerpo`, `voz_daniela` | Estado de habilidades, ensayos, avisos, alarma, partidas, cuerpo |
| `MarionettOrden` | Diario de orden con **rutas de archivos** |
| `MarionettLlamadas`, `MarionettPulso`, `MarionettParejasBaile`, `MarionettInterfaz`, `MarionettSession` | Llamadas, huellas de ritmo (hash, no título), parejas, interfaz, timestamps |

El encabezado de la app dice «chat y pantalla sin nube» — y es verdad para el modelo y el
chat, pero el respaldo silencioso de Android contradice el espíritu. **Fix: 10 minutos, sin
riesgo** — añadir las ~20 exclusiones a `backup_rules.xml` y `data_extraction_rules.xml`
(cloud-backup y device-transfer). Alternativa más dura: `allowBackup="false"`.

**La clave de Groq, aparte:** vive en `local.properties` (`app/build.gradle.kts:30-31`) y
**NO está en git** (verificado con `git ls-files`) — correcto. En el APK compilado sí es
legible por ingeniería inversa; para distribución local es aceptable.

---

## 3. El receptor de compartir (r7) no tiene tope de tamaño

`ChatActivity.kt:2928`: `contentResolver.openInputStream(uri)?.use { it.readBytes() }` —
**carga el archivo completo en memoria**. Una app que comparta un vídeo de 4 GB a Marionett
produce OOM/cierre. La salida (r8) sí respeta el techo de 8 MB del catálogo, pero la entrada
no tiene ninguno.

**Fix:** copia por bloques a archivo con tope (propuesta: 300 MB para vídeo/audio con
aviso, o el mismo 8 MB si el catálogo manda) y rechazo temprano por `File.length()` cuando
el Uri lo exponga. Coste: bajo.

---

## 4. Patrones de riesgo en Kotlin (con ubicaciones exactas)

| Patrón | Cuenta | Ubicaciones / nota |
|---|---|---|
| `!!` (aserción nula) | **7** | `Entrenador.kt:117` (`ultima()!!`), `OrdenDeEntrenamiento.kt:38` (regex `!!`), `AvisosPolicy.kt:39` (`num!!`), `RecuperadorShizukuService.kt:182` (`fila!!`), `ScreenShareSessionService.kt:274` (`captureThread!!`), `HomeLauncherActivity.kt:196`, y `AnalisisAfectivo.kt:36` (literal `"!!"`, no cuenta). Los 6 reales son reemplazables por `?: return null` — riesgo de crash en bordes |
| `runBlocking` | **1 uso** | `ChatViewModel.kt:1379` — dentro de `LocalToolDispatcher`: la callback de herramientas de LiteRT-LM es síncrona, y ahí se bloquea el hilo del motor para ejecutar la herramienta. Funciona (el motor no corre en el hilo IO), pero es el único punto donde un cambio del motor podría colgar el chat. Mitigación a futuro: pre-calcular herramientas antes de la sesión |
| `GlobalScope` | **0** | Limpio |
| `printStackTrace` | **1** | `MarionettService.kt:191` — sustituir por `Log.w(TAG, ...)` |
| `catch` con cuerpo vacío | **28 Kotlin** | Top: `KwMonitor.kt` (7), `RecuperadorShizukuService.kt` (6), `ClimaNoticias.kt` (4), `ChatViewModel.kt` (3), `DispositivosEscaneo.kt` (2), `HomeLauncherActivity.kt` (2), `ProactiveMessageWorker.kt` (2), `Reproductor.kt` (1). Regla de oro del proyecto («loguear y seguir») no se aplica en esos 28 |
| `postDelayed` vs `removeCallbacks` | **31 vs 21** | 10 candidatos a fuga de Handler. Revisar en servicios de larga vida (`ShimejiAssistantService`, `BargeInMonitor`, `KwMonitor`, `ScreenShareSessionService`) que el par cancelar exista en `onDestroy` |
| `@Suppress("DEPRECATION")` | **23** | La mayoría conscientes (comparar paquetes, `getParcelableExtra`, `getInstalledPackages`). Listarlas en el lint baseline para que no crezcan sin revisión |
| TODO/FIXME/HACK | **0** | Limpio |

---

## 5. Motor JS (9.533 líneas inline)

| Métrica | Valor | Nota |
|---|---|---|
| APIs públicas `window.*` | **105** | La superficie del puente: candidata a inventario congelado (test que falle si desaparece una que Kotlin llama) |
| `eval` / `new Function` | **0** | Limpio |
| `console.*` | **36** | Gate en release (flag de debug) para no ruido en logcat |
| `catch` vacíos | **3 + 14 solo-comentario** | Los 3 vacíos son de arranque (guardas legítimas); los 14 con comentario documentan el «por qué se ignora» — aceptable, pero conviene `console.debug` condicional |
| `setInterval` | **1** (`pingTimer` del panel Dispositivos, `AvatarWebView.html:9111`) | No se vio `clearInterval` en el mismo bloque: verificar que el ping muere al desconectar/cerrar el panel (fuga de red a un broker muerto) |
| `localStorage` | **3 claves** (`mundoModo`, `mundoExtremo`, `evolucionEstado`) | Sin datos personales ✓ |
| Estructura | Todo inline | La partición a `assets/js/*.js` (el loader ya existe — `js/vrma-loader.js`, `js/diagnostico.js`) es el camino de P1.8 sin tocar Kotlin |

---

## 6. Cobertura de tests — el hueco exacto

**174 clases/objetos declarados · 50 con test · 124 sin test.** Los de por vida JVM están
bien elegidos (políticas puras). Los que NO tienen ninguna red y SON los que fallan en
dispositivo:

| Clase crítica sin test | Por qué importa |
|---|---|
| `TsunderePersonality` (kernel r1) | El nombre dinámico/recarga de prompts — más nuevo y delicado |
| `PerfilMusical` (r2) | Historial/gustos/odios/aleatorio — reglas de negocio puras testeables SIN Android |
| `ExtractoraDeApks` (r8) | Extracción con splits — lógica de rutas testable con archivos reales en JVM |
| `MusicReactionController` | La decisión del baile (r4) — extraer la parte pura a un objeto testeable |
| `ChatViewModel` (3.880 líneas) | Los interceptores r1-r3 (nombre/perfil/aleatorio) son regex puras — barato de testear |
| `GroqRepository`, `LocalDocumentReader`, `OfflineModelInstaller` | Red/extracción — necesitan instrumentadas o servidores falsos |
| `NowPlayingWatcher`, `MusicControl`, 4 workers, servicios | Android puro — pruebas instrumentadas mínimas (el gap de siempre) |

**Los 3 primeros son baratos**: son objetos puros Kotlin — ~3 archivos de test.

---

## 7. Assets: 99 MB — qué es cada cosa y qué se puede adelgazar

| Archivo | Peso | Uso | Optimización |
|---|---|---|---|
| `Marionett_ar.glb` | **32 MB** | Modelo AR (M39+) | Draco/meshopt: 50-70 % menos es típico en GLB con texturas |
| `modelos/Casa.glb` | 21 MB | Casa M43/M44 | Ídem; o descarga bajo demanda (patrón Gemma ya existe: SHA-256 + consentimiento) |
| `Marionett.vrm` | 17 MB | El avatar del chat | Drake/meshopt (la auditoría de nov ya lo apuntaba) |
| `Marionett_animset.glb` | 15 MB | Retarget AR | Ídem |
| `js/three-vrm.module.js` + `three.module.js` | 3,3 MB | Motor | Tree-shaking no aplica a UMD; opcional build propio |
| `anim_01_idle_breath.glb` | 440 KB | Idle del AR | OK |
| HTML + varios | ~0,5 MB | — | OK |

R8 desactivado + APK sin comprimir assets: el APK final ronda ~100 MB. Con Draco en los 4
GLB se estima **30-40 MB**. Coste: medio (regenerar GLB con herramientas offline, verificar
visual).

---

## 8. Gradle, firma y entrega (lo que afecta TU instalación)

| Punto | Hoy | Consecuencia |
|---|---|---|
| AGP 8.13.2 · Kotlin 2.4.21 · Gradle 8.13 · SDK 36 · minSdk 26 · JVM 17 | Moderno ✓ | Nada que hacer |
| **`signingConfig`: NO HAY** | Compila con la clave de DEBUG de cada máquina | **Las actualizaciones por ZIP entre builds de máquinas distintas fallan la instalación** («app no instalada»: firma distinta). Con la instalación por ZIP repetida, esto es la causa clásica de desinstalar+instalar. Un keystore fijo (aunque sea local a tu PC) estabiliza las updates |
| R8/minify | desactivado | APK más grande; con la firma conviene activar R8 + reglas keep para el puente JS y LiteRT |
| CI | **0 workflows** en `.github/` | Los 555 checks JS + 60 test JVM solo corren cuando yo los ejecuto a mano. GitHub Actions es gratis en repo público: ~15 líneas de YAML |
| Room `exportSchema` | (pendiente confirmar; en nov era false) | Migraciones verificables cuando cambien entidades |

---

## 9. Componentes exportados (8) — superficie y justificación

| Componente | Exportado por | Veredicto |
|---|---|---|
| `ChatActivity` | LAUNCHER + SEND/SEND_MULTIPLE (r7) | Legítimo (receptor de compartir); el tope del §3 lo endurece |
| `HomeLauncherActivity` | LAUNCHER | Legítimo |
| `NowPlayingWatcher` | NotificationListenerService | Ligado por el sistema; requerido |
| `WhatsAppAccessibilityService` | AccessibilityService | Ligado por el sistema; requerido |
| `RecuperadorShizukuService` | Servicio Shizuku (con permiso del sistema) | Legítimo |
| `MarionettWidgetProvider` | APPWIDGET_UPDATE | Legítimo |
| `AlarmaExactaBootReceiver` | BOOT_COMPLETED | Legítimo (re-armar alarmas) |
| Receiver `MY_PACKAGE_REPLACED` | Sistema | Legítimo |

Permiso nuevo r8 `QUERY_ALL_PACKAGES`: justificado por distribución fuera de tienda (mismo
criterio que `MANAGE_EXTERNAL_STORAGE`). Los 26 permisos tienen consumidor real (verificado
por módulo en la auditoría parte 1; ninguno huérfano encontrado en este barrido).

---

## 10. Código muerto / limpieza

| Ítem | Evidencia | Acción |
|---|---|---|
| Stub `isGltf` | **0 consumidores** (rastreo completo) | Borrar |
| `Reproductor.kt` / `MusicaLocal.kt` | Tienen consumidores (ReproductorActivity, MusicControl) | Vivos — no tocar |
| `LlamadasFlow.kt` | Consumido por ChatActivity + WhatsAppAccessibility | Vivo |
| `js/mundo_juego.js` | Referenciado desde `Entrenador.kt` (por nombre) | Vivo — las referencias por nombre no las pilla el IDE: documentado aquí para que nadie lo borre |
| Recursos sin usar | 16 (lint de nov, probablemente similar hoy) | `./gradlew lint` en CI los lista |

---

## 11. Las 34 herramientas del dock — inventario (todas cableadas)

Grupos verificados en `ChatActivity.kt:833-889`: **Paneles** (Compartir, Dispositivos,
Memoria) · **Chat** (cambiar motor, buscar, memoria, tareas/acciones, documentos, tamaño de
texto, llamar contacto, contestar llamadas) · **IA local** (control del modelo, visión
rápida) · **3D** (AR, baile y gestos, mi reproductor, música y reacciones, panel de juegos,
pantalla de inicio, animaciones, importar, borrar, ritmo y canción, ánimo, foto, ensayo,
modo extremo) · **Orden** (ordenar, automático, papelera, deshacer) · **Diagnóstico**
(comprobar animaciones, diagnóstico de música).

**Ninguna muerta.** Las dependencias externas honestas: «Dispositivos» necesita TU broker
(MQTT/HA) y sin él cae a demo; «AR» necesita ARCore; «Clima/noticias» necesita red y
petición clara.

---

## 12. Plan consolidado (incorpora los hallazgos nuevos)

| # | Acción | Coste | Cambio respecto a la parte 1 |
|---|---|---|---|
| **N1** | **Exclusiones de backup para las ~20 prefs personales** (§2) | 10 min | NUEVO — hallazgo mayor de privacidad |
| **N2** | **Tope de tamaño en el receptor SEND** (§3) | Bajo | NUEVO — OOM con archivos grandes |
| P0.1 | WhatsApp programado: reproducir → leer etapa → arreglo dirigido | Medio | Igual (sigue #1 funcional) |
| P0.2 | Tus 6 confirmaciones del 27/12 en dispositivo | — | Igual |
| P1.4-6 | «baila» por chat · «olvida que te gusta X» · instalar APKs | Bajo | Igual |
| P1.7 | Transferencia directa QR/HTTP local | Medio-alto | Igual |
| **N3** | **Keystore fijo** (§8) — las updates por ZIP dejan de romper | Bajo | NUEVO — afecta tu instalación semanal |
| P1.8 | Partir los 3 gigantes (HTML → `assets/js/*.js`; VM → políticas puras) | Medio | Con las 3 clases nuevas de test del §6 como primeros pasos |
| **N4** | **CI (GitHub Actions)**: batería JS + test JVM + lint en cada push | Bajo | NUEVO — verificado: no hay workflows |
| **N5** | Tests para `PerfilMusical`, `TsunderePersonality`, `ExtractoraDeApks` | Bajo | NUEVO — 3 archivos, son puras |
| P1.9-12 | Dictamen género · tirón del baile · applicationId · R8 | Medio | Igual |
| P2 | Lint baseline · 28 catches con log · 10 Handlers en parejas · Draco en los 4 GLB | Medio | Ampliado con §4 |

**Orden:** N1 (10 min) → N2+N5 (una ronda) → P0.1 → N3 → N4 → resto según prioridad tuya.

---

## 13. Lo que este barrido NO pudo ver

Todo lo dinámico: si HyperOS mata servicios en tu POCO con qué frecuencia, RAM real con
Gemma abierto, batería con Shimeji 24 h, tirón real del baile en el WebView del teléfono,
y el comportamiento de WhatsApp instalado. Eso requiere el dispositivo — las 6 pruebas de
1 minuto de `INSTRUCCIONES_PRUEBA` §14-22 y el logcat del envío programado son el siguiente
dato que falta.
