# Auditoría exhaustiva de funciones — versión Android

**Fecha:** 27 de diciembre de 2026 · **Versión auditada:** v1.64.99 (build 191)
**Método:** lectura de fuente, no de memoria. Cada punto marca su evidencia:
**[F]** verificado en fuente (línea/archivo concreto) · **[T]** cubierto por test automatizado
(JVM o batería JS) · **[D]** solo confirmable en el teléfono (tu build es la autoridad).

---

## 1. Cifras de hoy (medidas, no recordadas)

| Métrica | Hoy | En la auditoría de nov (v1.9) |
|---|---|---|
| Archivos Kotlin | 177 | 69 |
| Líneas Kotlin | 41.445 | 19.104 |
| Archivos de test JVM | 60 | 20 |
| Aserciones de la batería JS (página) | 555 ok / 0 | (no existía) |
| `ChatActivity.kt` | **6.132 líneas** | 4.130 |
| `ChatViewModel.kt` | **3.880 líneas** | 1.999 |
| Motor del avatar (HTML, script inline) | 9.533 líneas | 1.952 |
| Peso de `assets/` | **99 MB** (modelos: 31) | 21 MB |
| Dependencias declaradas | 22 | 22 (19 desactualizadas según lint) |
| R8/minify | **desactivado** | desactivado |
| Pruebas instrumentadas | **0** | 0 |
| Herramientas en el dock «Herramientas» | 34 | — |
| Permisos en el manifest | 26 | — |

Conclusión de las cifras: la app **triplicó** su código en 7 semanas y el riesgo se concentró
en 3 archivos (`ChatActivity` 6.132 + `ChatViewModel` 3.880 + `AvatarWebView.html` 9.533 =
~46 % de todo el código lógico). Lo demás está bien repartido en módulos pequeños.

---

## 2. Mapa completo de funciones y estado

### 2.1 Chat, personalidad y cerebro local
| Función | Estado | Evidencia |
|---|---|---|
| Motor Automático/Groq/Gemma (LiteRT-LM 0.17.1, 1 motor compartido + Mutex) | OK [F] | `LocalModelRepository`, selector persistente |
| Personalidad tsundere con nombre del usuario dinámico (M45-r1/r3) | OK [T] | `TsunderePersonality.fijarNombreUsuario` + 8 aserciones r1/r3 |
| Consciencia (gustos/ambiciones deterministas, diseño A15) | OK [F] | `Consciencia.responder` |
| Memoria (Room, hechos, cofre con huella, diario vivo, memoria viva M19) | OK [F] | `MemoriaDao`, `HechosStore`, `CofreStore`, `DiarioStore` |
| Entrenamiento en vivo («cuando te diga X…») | OK [F] | `ReglasStore`, interceptor G4 |
| Descarga de Gemma con SHA-256 + consentimiento | OK [F] | `OfflineModelInstaller` |
| Pantalla local (MediaProjection → Gemma, 1.280 px, volátil) + OCR | OK [F] | `ScreenShareSessionService`, `ScreenOcrReader` |
| Documentos locales (PDF/DOCX/CSV/XLSX/TXT) | OK [F] [D] | `LocalDocumentReader`; límites de tamaño declarados |

**Pulible:** los prompts offline son compactos por diseño — con Gemma E2B la calidad de
respuestas de herramienta (function calling) local es limitada; el catálogo de herramientas
locales es pequeño (recuerdos/hora/nota/abrir app). Ampliar el catálogo local es producto, no bug.

### 2.2 Voz
| Función | Estado | Evidencia |
|---|---|---|
| TTS offline español «Daniela» + lip-sync (visemas) | OK [F] [D] | `VozDaniela`, `Visemas` (test) |
| Shimeji flotante con STT on-device + wake/sleep | OK [F] [D] | `ShimejiAssistantService`; no arranca tras BOOT [F] (declarado) |
| KWS/VAD Sherpa | OK [F] | `KwSherpa`, `VadSherpa`, `KwMonitor` |
| Barge-in (interrumpir a ella hablando) | OK [F] | `BargeInMonitor` |

**Pulible:** reconocimiento por segmentos (no DSP continuo) gasta batería — medir en hardware
y ofrecer «modo económico» (wake word solo al abrir la app).

### 2.3 Avatar y animaciones
| Función | Estado | Evidencia |
|---|---|---|
| Avatar VRM con emociones, mirada, gestos, vida autónoma (M7.8/7.9) | OK [T][D] | HTML motor + tests |
| Clips `.vrma` importados (medición, favoritos, vetos, ensayos) | OK [F] | `MetadatosClips`, `PreferenciasClips`, `VrmaLibrary` |
| Coreografía con rotación de todas las bases + salto de piezas rotas (M45-r5) | OK [T] | `CoreografiaDeBaile` + aserciones r5 |
| Baile automático con la música (latido incondicional + rebindeo, M45-r4) | OK [T] [D-pendiente] | `MusicReactionController` + 2 aserciones r4 |
| BPM por clip (dictamen cuadro a cuadro del pack, 18 bailes) | OK [F] | `BpmConocido` |
| Poses corporales/misiones (M6), rutinas (M4), foto (F4) | OK [F] | `Cuerpo`, `Rutinas`, `FotoAvatar` |

**Pulible:** el dictamen del pack es solo BPM (ritmo); falta el mapa **clip → género**
(kpop/urbano/lento…) que se dictaminó a mano — convertirlo en archivo de datos
(`BpmConocido` ya es el patrón a seguir) y usarlo junto al género del perfil musical.

### 2.4 Música
| Función | Estado | Evidencia |
|---|---|---|
| Órdenes de música (play/pausa/vol/búsqueda) con política conservadora | OK [T] | `MusicCommandPolicy` (test) |
| Búsqueda por artista al reproductor conectado (Mochy) | OK [F] [D] | `MusicControl.abrirReproduccion` |
| Aviso honesto de búsqueda (sin callback, r1) | OK [T] | — |
| Perfil musical: historial real + gustos/odios + aleatorio propio (M45-r2/r3) | OK [T] [D-pendiente] | `PerfilMusical` + 9 aserciones |
| Reproductor propio (Mochy UI) | OK [F] [D] | `ReproductorActivity` |
| Detector de pulso con micrófono (M2) | OK [F] [D] | `AnalisisDePulso`, `DetectorDePulso` |

### 2.5 Casa / mundo 3D del jugador (M39–M44)
| Función | Estado | Evidencia |
|---|---|---|
| Casa completa (`Casa.glb` tal cual), 6 zonas, HUD de zonas | OK [T][D-pendiente] | HTML `ZONAS_CASA` |
| Jugador independiente (ella NPC observable), 1ª/3ª, subida a pie por la puerta (M44-r4) | OK [T][D-pendiente] | +10 aserciones r4 |
| Muebles tocables (clips del modelo) y sentarse | OK [T][D-pendiente] | `accionCasaM44` |
| Deformidad del clip corregida (gestos ceden al clip) | OK [T] | gate paso 4 |
| Día/noche, sombras, gimnasio (M4x previos) | OK [F][D] | — |

**Nota honesta:** la subida entre pisos es un **elevador por la puerta del fondo** porque el
modelo no trae escaleras (verificado: 528 nodos). Si aparece una casa con escaleras reales,
conectar ahí es ~30 líneas.

### 2.6 Realidad aumentada (M41/M42)
| Función | Estado | Evidencia |
|---|---|---|
| AR con el VRM (filament, retarget 277 clips) | OK [F] | `ArMarionettActivity`, `ChibiAr` |
| Crash SIGABRT al abrir AR sola | **fix entregado, sin confirmar en dispositivo** [D] | M41b abierto |

### 2.7 Manos (Shizuku) — pilotar apps
| Función | Estado | Evidencia |
|---|---|---|
| Manos coordinadas (planes por nodos, gestos) | OK [F][D] | `ManosShizuku`, `ManosPolicy` (test), `RecuperadorNodos` (test) |
| Servicio Shizuku + recuperador | OK [F] | `ShizukuShellService`, `RecuperadorShizukuService` |

### 2.8 WhatsApp
| Función | Estado | Evidencia |
|---|---|---|
| Comandos `@Marionett` por Accesibilidad + Gemma local | OK [F][D] | `WhatsAppAccessibilityService` |
| Programado: abre WhatsApp y deja borrador | **ROTO CONFIRMADO — problema abierto #1** | §6 de AI_HANDOFF: 7 hipótesis por verificar (Accesibilidad ligada, carreras, IDs de WhatsApp, HyperOS) |

Es el único defecto confirmado en dispositivo que sigue abierto desde la v1.9. Tiene
diagnóstico legible por etapas (`WhatsAppSendDiagnostics`) — el siguiente paso es LEER esa
etapa en tu teléfono y decidir con dato, no a ciegas.

### 2.9 Archivos, compartir y aplicaciones
| Función | Estado | Evidencia |
|---|---|---|
| Ordenador de archivos (reglas, duplicados, residuos, papelera, deshacer) | OK [T] | 8 archivos de test en `domain/orden` |
| Documentos → pregunta/recordar | OK [F][D] | `procesarDocumentoLocal` |
| Compartir archivos REAL: disco + hoja nativa + «usar» (M45-r6) | OK [T][D-pendiente] | FileProvider + store |
| Receptor del sistema (entre dispositivos): SEND/SEND_MULTIPLE (M45-r7) | OK [T][D-pendiente] | manifest + `procesarIntentCompartido` |
| Enviar APLICACIONES (APK/.apks) (M45-r8) | OK [T][D-pendiente] | `ExtractoraDeApks` |
| **Instalar** los APK recibidos desde Marionett | NO EXISTE | haría falta «instalar apps desconocidas» |

### 2.10 Estudio, juegos, vida, servicios
| Función | Estado | Evidencia |
|---|---|---|
| Estudio (apuntes, mapa, exámenes, gráficas reales, Simpson) | OK [T][D] | `StudyPrompts`, `EngineeringMath` (tests) |
| Juegos (catálogo, boost, rendimiento, diario) | OK [T] | 3 tests en `domain/juegos` |
| Vida: proactivos, avisos, rituales/cumpleaños, iniciativa | OK [T][D] | `IniciativaVital`, `AvisosPolicy` |
| Alarmas exactas (M9.1) + re-armado tras reinicio | OK [F][D-pendiente] | `AlarmaExacta` (test de reprogramación) |
| Recordatorios/rutinas (WorkManager red de seguridad) | OK [F] | `LocalActionScheduler` |
| Widget de estado | OK [F] | `MarionettWidgetProvider` |
| Dispositivos: escáner real mDNS (HA/MQTT detectados) | OK [F] [D-pendiente] | `DispositivosEscaneo` — conectarse a MQTT/HA depende de configuración tuya |
| Clima/noticias remotas | OK [F] [D] | `ClimaNoticias` (solo por petición clara) |

---

## 3. Qué mejorar y pulir (priorizado)

### P0 — roto confirmado o sin confirmar (atacar primero)
1. **WhatsApp programado no envía (deja borrador).** Con diagnóstico ya construido:
   reproducir, leer `whatsapp_stage_*` y decidir por etapa (`SERVICE_TIMEOUT` vs
   `TITLE_MISMATCH` vs `KEYGUARD_LOCKED`). Coste: bajo-medio UNA vez tengamos la etapa;
   a ciegas, alto y riesgoso (envíos duplicados).
2. **Confirmar en tu teléfono lo entregado del 27/12** (r4 baile automático, r5 coreografía,
   r6-r8 compartir/apps, perfil musical, nombre). Todo tiene test de fuente pero **tu build
   es la autoridad**: una lista de 6 pruebas de 1 minuto está en `INSTRUCCIONES_PRUEBA` §14-22.
3. **Crash AR (M41b)**: el fix está entregado; falta tu confirmación.

### P1 — pulido real (valor/riesgo claro)
4. **Comando «baila» en el chat**: los verbos existen (`SeleccionDeClips`) y el conmutador
   manual existe, pero la palabra no llega al motor. Cablear = 1 interceptor en el VM +
   `musicReactionController` manual. Coste: bajo.
5. **«Olvida que te gusta X» / «olvida todo»** para el perfil musical (r2 no tiene borrado).
   Coste: bajo (`PerfilMusical.borrar` + interceptor).
6. **Instalar APKs recibidos**: botón «instalar» en el catálogo con
   `REQUEST_INSTALL_PACKAGES` y confirmación del sistema. Coste: medio.
7. **Transferencia directa entre teléfonos sin Quick Share**: servidor HTTP local + QR
   (Wi-Fi directo, sin nube). Coste: medio-alto (servicio + UI), pero es EL complemento
   natural de r7/r8 y no depende de OEM.
8. **Partir los 3 gigantes** (ChatActivity 6.132, ChatViewModel 3.880, HTML 9.533):
   los interceptores del VM ya son candidatas naturales a clases puras (`PoliticaNombre`,
   `PoliticaPerfilMusical`, `PoliticaMusica`) — así vuelven a ser testeables sin Android.
   El HTML se puede separar en `assets/js/*.js` (el motor ya tiene loader para `js/`).
   Coste: medio; riesgo controlado con los 555 test + 60 JVM.
9. **Dictamen clip → género explícito** (kpop/urbano/lento…) + usar el género del perfil
   musical para elegir bases. Coste: bajo-medio (archivo de datos + regla en
   `CoreografiaDeBaile.programar`).
10. **Tirón al arrancar un baile** (medir+suelo ~300-500 ms en móvil): precalcular en
    segundo plano al importar. Coste: medio.
11. **applicationId `com.example.marionettassistant`**: ella misma lo dice en sus
    ambiciones. Cambiarlo DESPUÉS de publicar es imposible — decidir nombre final
    (p. ej. `com.marionett.assistant`) y aplicarlo con refactor de paquete. Coste: medio
    (find&replace + pruebas), hacerlo antes de distribuir.
12. **R8/minify + firma + esquema Room exportable**: APK más pequeño (99 MB de assets
    comprimen), ofuscación, migraciones verificables. Coste: medio (reglas keep para el
    puente JS y LiteRT).

### P2 — higiene
13. Lint (141 avisos: 43 UseKtx, 16 recursos sin usar, 4 DrawAllocation), dependencias
    desactualizadas (19), i18n de textos duros (solo si se distribuye fuera).
14. Peso: Drake/meshopt en el VRM, tree-shaking de three.js, y mover los packs enormes
    (Casa/animset) a descarga opcional como ya se hace con Gemma. Coste: medio.

---

## 4. Herramientas que necesitamos

### 4.1 En la app (producto)
| Herramienta | Para qué | Coste |
|---|---|---|
| **Panel de «Salud»** | Un solo lugar que diga el estado de cada sistema: acceso a notificaciones (conectado o no — hoy solo en el panel de música), Accesibilidad WhatsApp, Shizuku, alarmas exactas, modelo local instalado, n.º de compartidos, clips medidos, ARCore. Con botón «arreglar» por línea (abre el ajuste). Elimina el «no sé por qué no funciona». | Medio |
| **Instalador de APK recibidos** | Completar el círculo de r8. | Medio |
| **Transferencia directa (QR + HTTP local)** | Compartir sin Quick Share ni nube. | Medio-alto |
| **Borrado de perfil musical** | «olvida que te gusta X» / «olvida todo». | Bajo |
| **Comando «baila»** | Ella ejecuta el baile por chat. | Bajo |
| **Exportar/importar ajustes** | Un JSON con nombre, gustos/odios, reglas, rituales → pasar de teléfono a teléfono (acompaña a compartir). | Bajo-medio |
| **Modo económico de batería** | Wake word y sondeo condicionados; medir impacto. | Medio |

### 4.2 De ingeniería (proceso)
| Herramienta | Para qué | Coste |
|---|---|---|
| **GitHub Actions CI** | En cada push: `node ejecutar_pagina.mjs` (555 aserciones) + `./gradlew testDebugUnitTest` (60 archivos) + `lint`. Hoy los tests solo corren cuando yo lo hago a mano. | Bajo (repo público = gratis) |
| **Pruebas instrumentadas mínimas** | 1 por flujo crítico que hoy no tiene red: intent SHARE recibido (r7), FileProvider sale bien (r6), extracción de APK (r8), alarma exacta dispara, Accesibilidad WhatsApp liga. | Medio-alto |
| **Script de release** | Un `release.sh` que haga: batería → tests → versión → commit → ZIP → SHA → push → release `gh`. La cadena manual de hoy tardó 10 min y ya se cortó un push por timeout. | Bajo |
| **Partir los gigantes** | Ver P1.8. | Medio |
| **Lint baseline** | Congelar los 141 avisos actuales para que los NUEVOS se vean solos. | Bajo |
| **Medición en hardware** | Batería (24 h con Shimeji on/off), RAM (Gemma 2,59 GB), arranque en frío. Perfilado real del POCO. | Dispositivo |
| **Documento de decisión de distribución** | applicationId definitivo, firma (keystore), política de versiones. | Bajo |

---

## 5. Orden recomendado

1. **P0.2 — tu confirmación del 27/12** (6 pruebas de 1 minuto) — decide si las rondas
   r4-r8 cerraron o si volvemos a esas funciones.
2. **P0.1 — WhatsApp programado**: reproducir → leer etapa → arreglo dirigido.
3. **P1.4 + P1.5 + P1.6** («baila», olvidar gustos, instalar APKs): tres entregas baratas
   que completan funciones ya abiertas.
4. **4.2 CI** — que nada llegue a tu teléfono sin las 615 verificaciones corriendo solas.
5. **P1.11 + P1.12** (applicationId, R8, firma) — antes de pensar en distribuir.
6. **P1.8 — partir los gigantes** — antes de añadir más funciones grandes.
7. Transferencia directa QR, panel de Salud, dictamen de género, tirón del baile.

**No recomendado tocar todavía:** análisis real de audio para BPM (permiso de grabación por
un baile no lo compensa — misma conclusión de la auditoría de noviembre), IK de pies, y
sustituir el TTS/STT actuales sin medir batería primero.
