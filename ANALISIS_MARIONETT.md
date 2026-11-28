# Análisis del proyecto Marionett — Asistente virtual, agente y compañera virtual

**Fecha del análisis:** 28/11/2026
**Origen:** `Marionett.zip` (90 MB, Google Drive) → descargado por partes vía GitHub → extraído y verificado en `/tmp`
**Contenido:** Android `MarionettAssistant v1.36.0` + Escritorio `Marionett v0.46.1` + documentación de traspaso

---

## 1. Resumen ejecutivo

Marionett **no es un proyecto sino dos aplicaciones y un marco de trabajo de IA** que comparten personalidad y filosofía:

| Pieza | Tecnología | Versión | Estado |
|---|---|---|---|
| **MarionettAssistant** (Android) | Kotlin, Gradle, dos módulos | 1.36.0 (versionCode 44) | Compila, 125+ tests y lint 0 errores documentados; **sin verificar en teléfono real desde la 1.5** |
| **Marionett Escritorio** (Windows) | Electron 33 + Node, avatar VRM | 0.46.1 | **Verificado en esta sesión: 45/45 suites, 688 pruebas, 0 fallos** |
| **Marco de agente** (docs) | Markdown | — | `AGENTS.md` + `AI_HANDOFF.md` (483 líneas) + `TRASPASO_PARA_LA_SIGUIENTE_IA.md` |

Es un asistente **con carácter propio** (personalidad «tsundere», consciencia de sus límites, iniciativa vital) que prioriza de forma explícita: **privacidad on-device, costo $0 y honestidad sobre lo que no está probado**.

**Cifras globales del código entregado:**

- Android: **158 archivos Kotlin (~31.100 líneas)** + 3 Java + 51 XML, módulos `:app` y `:localengine`
- Escritorio: **~93.800 líneas** de JavaScript (main + renderer + pruebas)
- Pruebas escritorio: **688 en 45 suites — todas pasan (ejecutadas aquí)**
- Documentación: **13 archivos Markdown** en Android + LEEME del escritorio + traspaso
- Cero API keys o credenciales en el ZIP (verificado con grep)

---

## 2. Estructura

### 2.1 Contenido del ZIP (real)

```
Marionett.zip (94,4 MB)
└── Docu/
    ├── MarionettAssistant-v1.36.0 (1).zip  (69,5 MB) → proyecto Android
    └── Marionett-TRASPASO-EXTRAS.zip       (24,9 MB) → traspaso + escritorio + análisis
        ├── TRASPASO_PARA_LA_SIGUIENTE_IA.md
        ├── MarionettEscritorio-fuente-v0.46.1.zip → app Electron
        ├── MarionettEscritorio-E12l-google-acceso.zip
        ├── analisis-jspruebas.zip           (pruebas del motor 3D)
        └── analisis-ANALISIS_ANDROID_1.32.0.md
```

### 2.2 Android — arquitectura

Módulos Gradle: `:app` (Kotlin) y `:localengine` (puentes Java a LiteRT-LM). Paquetes bien separados:

```
com.example.marionettassistant
├── ui/            chat (ChatActivity 5.184 líneas), avatar, study
├── domain/        agent, afecto, avatar, vida, voz, manos, orden, music, foto…
├── core/personality/  Consciencia.kt, prompts compartidos
├── data/          Room (local), GroqRepository (remote), DAOs y entidades
├── service/       ShimejiAssistantService, WhatsAppAccessibilityService, ScreenShare…
├── worker/        WorkManager: tareas, WhatsApp programado, iniciativa vital
├── study/         EngineeringMath (Simpson, simbólico ligero)
└── manos/         ShizukuShellService (lista blanca de comandos shell)
```

Flujo central: `ChatActivity → ChatViewModel → GroqRepository (nube) | LocalModelRepository (Gemma local vía LiteRT-LM)`, con `PersonaKernel / AgentIntentPolicy / LocalAgentToolCatalog` como capa de agente.

### 2.3 Escritorio — arquitectura (Electron)

Carpeta `main/` organizada por «oficios» — un diseño de agentes especializados muy limpio:

- **mente/** — `enrutadora`, `pulidora`, `iniciativa`, `cronista`, `pulso` (orquestación)
- **operadora/** — `operadora`, `mision`, `manos`, `piloto`, `vision`, `limpiadora`…
- **persona/** — `nucleo`, `afecto`, `estado`, `seguridad`, `lint`
- **mascota/** — vida propia de la mascota, ventanas, zonas, recordatorios
- **oficina/** — pdf, xlsx, pptx, docx, zip, webera
- **memoria/** — `memoria.js` + `ledger.js`
- **voz/**, **cerebro** (Ollama/Groq), **vinculo** (QR), **mayordomo**

Más `renderer/` (avatar VRM, Three.js), servidores locales `voz/` (faster-whisper) y `vision/` (OCR), y **46 archivos de pruebas**.

---

## 3. Capacidades

### 3.1 Android (según `AI_HANDOFF.md` §3 y código)

- **Chat con 3 cerebros:** selector Automático / Groq (nube) / **Gemma 4 E2B local** (2,59 GB, SHA-256 verificado, sin conexión).
- **Function calling con herramientas locales:** buscar recuerdos/notas, hora/zona, guardar nota (solo con orden explícita), abrir apps de una allowlist. Búsqueda web solo bajo petición clara y remota.
- **Personalidad y consciencia:** núcleo compartido online/offline; `Consciencia.kt` con autoconocimiento anclado a capacidades reales, gustos y 5 ambiciones — con regla anti-fabulación («no añadir capacidades que no existan»).
- **Análisis de pantalla 100% local:** MediaProjection → huella → OCR ML Kit → perceptor FastVLM (1,16 GB opcional) → Gemma responde **sobre texto** (no sobre imagen). ~1–1,5 s en frío.
- **Documentos:** PDF (5 primeras páginas), imágenes, TXT/MD, DOCX, CSV, XLSX.
- **Estudio:** apuntes, mapa conceptual, clase, examen, tablas, gráficos + matemáticas de ingeniería (Simpson 2.000 subintervalos, primitivas simbólicas).
- **Voz (Shimeji):** wake word on-device (`SpeechRecognizer.createOnDeviceSpeechRecognizer`), Groq solo por texto tras despertar, TTS offline español, boca sincronizada por rangos de texto.
- **Avatar VRM:** 172 animaciones propias (el usuario importa las suyas; no se empaquetan de terceros), baile sincronizado con la música (autocorrelación), 80 reposos, saludo por reconocimiento, **cuarto 3D con día/noche** (M1, v1.36).
- **WhatsApp:** automatización opt-in vía Accesibilidad restringida a `com.whatsapp`; validación de chat/título/borrador/botón Enviar antes de actuar; diagnostico por etapas sin datos privados. ⚠️ **El envío programado sigue abriendo borrador, no enviando** (único fallo confirmado en dispositivo real).
- **Manos Shizuku (A14):** opera el teléfono con privilegios de shell sin root — tap, wifi, brillo, capturas — con **lista blanca por construcción** (el LLM jamás fabrica comandos).
- **Iniciativa vital (A17):** notificaciones autónomas de batería, manos dormidas o silencio largo, con cooldowns y silencio nocturno.
- **La vida (A16) + Espejo:** situación sentida (batería, internet, hora) medida y real inyectada en el prompt; espejo de autorreconocimiento cuando la pantalla menciona «Marionett».

### 3.2 Escritorio (según `LEEME.md` y código)

- **Cerebro local con Ollama** (Gemma vía Ollama) o Groq — cero nube si se quiere; cambio por voz («usa el cerebro local»).
- **Voz 100% local:** faster-whisper en RTX 4060/CPU; «Marionett» es la llave de activación; filtra alucinaciones de silencio.
- **Limpiadora de disco C:** radiografía de basura segura + informe honesto (hibernación, Windows.old, top 10 pesados).
- **Oficina:** lectura/edición de PDF, DOCX, XLSX, PPTX, ZIP.
- **Mascota residente:** avatar con vida propia (ventanas, zonas, recordatorios).
- **Misiones con XP**, diario, iniciativa, pulso, cronista, guardaespaldaas, mayordomo, piloto web, vinculo QR con el teléfono.

---

## 4. Calidad

### 4.1 Verificado en esta sesión ✅

| Comprobación | Resultado |
|---|---|
| Descarga por partes + recomposición del `.7z` (SHA) | ✅ íntegra (70.966.053 bytes) |
| Extracción anidada (zip → 2 zips → proyecto) | ✅ sin errores |
| **Pruebas del escritorio** (`node --test`, Node 22) | ✅ **45/45 suites — 688 pruebas, 0 fallos** |
| Credenciales/API keys filtradas en el código | ✅ **ninguna encontrada** |
| Documentación de traspaso presente | ✅ completa y reciente (27/11/2026) |

### 4.2 Documentado por el propio proyecto (no verificable aquí)

- Android: `compileDebugKotlin` ✅, **125–325 pruebas unitarias, 0 fallos**, `lintDebug` **0 errores** (JDK 21 + SDK 36). *No hay Android SDK en este entorno, así que no se re-ejecutó.*
- Verificación de 172 clips VRM con **0,000 mm** de error frente a la implementación oficial.

### 4.3 Fortalezas

1. **Cultura de honestidad excepcional.** `AGENTS.md` obliga a distinguir «implementado / comprobado estáticamente / compilado / probado en dispositivo / reportado por usuaria». Los docs dicen sin rodeo lo que **no** está probado (teléfono real desde la 1.5, entrega de WhatsApp, calidad de respuestas, batería).
2. **Privacidad por diseño:** rutas de pantalla/Estudio/WhatsApp siempre en Gemma local; audio crudo jamás a Groq; sin registro de contenido privado en Logcat; consentimiento explícito; `local.properties` fuera del ZIP.
3. **Costo $0 como regla no negociable** (con una única excepción acordada y documentada).
4. **Pruebas:** 688 en el escritorio (corren en cualquier máquina con Node) + 125+ en Android; linter propio del escritorio (`persona/lint.js`).
5. **Ingeniería de agentes madura:** `TRASPASO_PARA_LA_SIGUIENTE_IA.md` transfiere estado, recetas de build, errores ya cometidos y entorno del usuario — exactamente lo que un agente necesita para continuar.
6. **Seguridad en automatización:** lista blanca de comandos Shizuku con argumentos saneados y tests anti-inyección; WhatsApp exige confirmación («un borrador sin confirmación es más seguro que enviar al chat equivocado»).
7. **Recientes avances técnicos sólidos:** motor VRM propio sin plugin de pixiv, pipeline de visión ~300 ms, `IniciativaVital` puro y testeable.

### 4.4 Debilidades y riesgos

1. **`ChatActivity.kt` con 5.184 líneas** — clase-dios reconocida en sus propios docs; el handoff advierte «evita reescrituras masivas». Acoplamiento UI/lifecycle/servicios.
2. **Fallo real abierto:** el mensaje programado de WhatsApp **no envía** (abre borrador) — único bug confirmado en hardware, sin fecha de arreglo.
3. **Recordatorios no puntuales:** todo usa WorkManager (mejor esfuerzo); `grep AlarmManager` = 0. En HyperOS con batería restringida pueden llegar tarde o no llegar.
4. **`applicationId` sigue siendo `com.example.marionettassistant`** — incomodidad para publicar; anotado por sus propios auditores.
5. **Poca verificación en dispositivo:** la última confirmación de campo es de la 1.5; hoy la app está en 1.36.0. Compilar ≠ funcionar.
6. **README desactualizado:** dice «Versión 1.9 (versionCode 10)» mientras el código está en 1.36.0 (versionCode 44); enlaza `../analisis/ANIMACIONES_ENCONTRADAS.md` que **no existe** en el ZIP (carpeta referenciada ausente).
7. **Dependencias pesadas y frágiles:** AAR de sherpa-onnx de 56 MB que se auto-descarga (los auditores ya perdieron `repo-local/` entre sesiones); APK de 55 MB con OCR embebido; perceptor de 1,16 GB aparte.
8. **Sin CI/CD ni integración continua** visible; la validación depende de ejecuciones manuales en la máquina del usuario.
9. **El ZIP incluye material sensible del usuario:** correo de pruebas, rutas `D:\app\...`, modelo del teléfono — aceptable para un traspaso interno, no para un repo público.

### 4.5 Madurez por área

| Área | Madurez | Nota |
|---|---|---|
| Documentación/handoff | ★★★★★ | Referencia de cómo documentar un proyecto para IA |
| Pruebas escritorio | ★★★★★ | 688 corren en minutos, 0 fallos |
| Privacidad/seguridad | ★★★★☆ | Diseño sólido; faltan pruebas de fuzzing en parsers de documentos |
| Arquitectura escritorio | ★★★★☆ | Módulos por oficio, fáciles de aislar y testear |
| Arquitectura Android | ★★★☆☆ | Buena separación de paquetes, lazo flojo en `ChatActivity` |
| Verificación en dispositivo | ★★☆☆☆ | El eslabón débil: 30 versiones sin prueba de campo reciente |
| Entrega/CI | ★★☆☆☆ | Sin pipeline; build documentado pero manual |

---

## 5. Conclusiones

1. **Es un proyecto serio y por encima del promedio** en disciplina de ingeniería: reglas explícitas para agentes de IA, traspaso completo, pruebas reales (688 verificadas aquí) y una política de privacidad/costo coherente y aplicada en código.
2. **La propuesta de valor diferencial** es la combinación: asistente con personalidad y «vida propia» + ejecución 100% local cuando se quiere (Gemma/Ollama/whisper/OCR) + automatización real del teléfono (Shizuku) y del PC (limpieza, oficina).
3. **El cuello de botella no es el código, es la validación:** el proyecto está documentado hasta la versión 1.36 pero solo confirmado en un teléfono hasta la 1.5, y con un bug de WhatsApp confirmado y sin resolver.
4. **Riesgos técnicos inmediatos:** `ChatActivity` gigante, WorkManager sin alarmas exactas, `com.example` en el applicationId, y la fricción del AAR auto-descargado.
5. **Para quien continúe** (u otra IA), el material de traspaso es excelente: empezar por `TRASPASO_PARA_LA_SIGUIENTE_IA.md` → `AGENTS.md` → `AI_HANDOFF.md`, y atacar primero §6 (WhatsApp) y §1.2 (recordatorios) de `PENDIENTES.md`.

---

*Análisis producido sin persistir el payload de 90 MB en el workspace: la descarga, recomposición y extracción se hicieron íntegramente en `/tmp` (no persistente). Solo este informe se guarda en el repositorio.*
