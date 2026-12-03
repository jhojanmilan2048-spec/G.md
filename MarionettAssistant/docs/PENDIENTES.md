# Qué falta pulir en Marionett

Auditoría del 3 de noviembre de 2026, versión 1.9. Todo lo que sigue está comprobado sobre el
código, no de memoria: se indica cómo se verificó cada punto.

**Estado medido:** 69 archivos Kotlin · 127 pruebas unitarias, 0 fallos · 141 avisos de lint,
0 errores · 0 pruebas instrumentadas · 21 MB de assets.

---

## 1. Lo que está roto de verdad (prioridad máxima)

### 1.1 Los mensajes programados de WhatsApp no se envían

Es el único fallo **confirmado en un dispositivo real**: el mensaje abre WhatsApp con el texto en
el compositor, pero no se envía, y queda con estado «Requiere revisión en WhatsApp». Viene de la
1.1 y sigue abierto.

- **Qué falta:** confirmar en el teléfono de la persona qué código de etapa guarda
  `WhatsAppSendDiagnostics` (distingue «nadie atendió» de «se intentó y falló una comprobación»).
- **Riesgo de arreglarlo a ciegas:** quitar barreras de seguridad para forzar el envío puede
  mandar mensajes duplicados o a la persona equivocada.

### 1.2 Los recordatorios y los envíos programados no son puntuales

> **Mitigado en la 1.64.0 (M9.1):** se añadió `AlarmaExacta`
> (`setExactAndAllowWhileIdle` + re-armado tras reinicio + obra expedida al
> disparar), con WorkManager como red de seguridad. Falta confirmarlo en el
> teléfono de la persona usuaria.

`grep AlarmManager` en todo `app/src/main/java` devuelve **cero**. Todo se apoya en WorkManager
(`setInitialDelay` en `WhatsAppScheduledMessageScheduler.kt:35` y `LocalActionScheduler.kt:98`),
que es de **mejor esfuerzo**: en un POCO con HyperOS y batería restringida puede llegar minutos
tarde o no ejecutarse hasta que se abre la app.

- **Qué falta:** `AlarmManager.setExactAndAllowWhileIdle` + `SCHEDULE_EXACT_ALARM` (o
  `USE_EXACT_ALARM` si el caso de uso lo justifica), con gestión del permiso en Android 13+.
- **Afecta a:** «recordame a las 8», mensajes programados y rutinas.

### 1.3 Corregido durante esta auditoría

| Fallo | Gravedad | Estado |
|---|---|---|
| **El avatar se deformaba al TERMINAR un clip** (saludo): `restaurarReposo()` mezclaba pose de mundo con pose local y, con la escena rotada 180° del VRM 0.x, dejaba cada hueso girado 180° (pie a 2,31 m) | **Total** | Corregido en 1.16: usa `quatLocal`/`posLocal`; 172/172 clips verificados |
| **El avatar se deformaba y quedaba girado**: gestos y mirada sumaban rotaciones cada fotograma sin base limpia (135° en 10 s), el giro no tenía tope y el zoom dejaba la cámara dentro de la malla | **Alta** | Corregido en 1.14: base `quatLocal` por fotograma, tope ±135°, zoom 4,2–6,4, recentrado a los 7 s, `aspect` asegurado |
| **«Comprobar animaciones» fallaba en el primer paso**: el diagnóstico le pasaba a `parseGlb()` un `.vrma` ya interpretado (era `cargarVrmaDesdeUrl` quien interpretaba). Solo afectaba al diagnóstico | Media | Corregido en 1.12: `interpretarDato()` acepta `ArrayBuffer`, vistas o el objeto interpretado |
| **Ninguna animación `.vrma` se reproducía** (ni el baile con música): `vrm.userData` no existe en three-vrm 2.0.3 y la captura de la pose de reposo lanzaba `TypeError` dentro de un `try/catch` silencioso | **Total** | Corregido en 1.11: `WeakMap` por avatar, respaldo al baile procedural y diálogo de diagnóstico paso a paso |
| `MarionettMusica` guardaba `bpm_<título\|artista>` en claro y **se respaldaba en Google Drive** | Contradecía la promesa «no guarda nada» | Corregido: se guarda un hash (`huellaTema`) y el archivo se excluye del respaldo |
| Tras la 1.9 **no se podía detener** una animación lanzada a mano (se quedaba en bucle para siempre) | Visible | Corregido: «Detener» es la primera opción de la lista |

---

## 2. Avatar y música (lo último trabajado)

| Punto | Qué pasa | Coste de arreglarlo |
|---|---|---|
| **Tirón al empezar un baile** | Medir tempo + suelo + cierre de un clip de 15 s tarda **94 ms en Node**; en un WebView de móvil, 300–500 ms. Se nota justo cuando arranca la música | Medio: precalcular en segundo plano o guardar el resultado en caché |
| **21 animaciones sin uso automático** | Sentarse (15), Otros (5), Combate (1) | Necesita decisión de producto: ¿cuándo se sienta? |
| **BPM de la canción** | Viene del hash del título o del marcador manual; **no se analiza el audio** | Alto: exigiría `RECORD_AUDIO` + `Visualizer` (deprecada) |
| **BPM del clip** | Autocorrelación: acierta en 62 de 63, pero en clips con partes lentas y rápidas da una media | Bajo: se mitiga con el marcador manual |
| **Suelo** | Corrección del 70–90 %; quedan 1–2 cm de tolerancia y no hay IK de pies | Medio |
| **Peso de assets** | 21 MB: 17 MB del VRM + 3,4 MB de three.js | Bajo: Drake/meshopt en el VRM; tree-shaking de three |
| **Lip-sync durante un clip** | **Funciona** (usa `expressionManager`, no huesos). Mi nota de la 1.7 decía que se suspendía: era incorrecta | — |

---

## 3. Calidad de ingeniería

| Punto | Evidencia | Por qué importa |
|---|---|---|
| **Cero pruebas instrumentadas** | `androidTest/` solo tiene la plantilla | Nada que toque Android real (Accesibilidad de WhatsApp, servicios, WebView, workers) tiene red |
| **`ChatActivity` de 4.130 líneas, `ChatViewModel` de 1.999** | 32 % del código de la app en dos archivos | Cada versión toca ahí; el riesgo de regresión crece |
| **Sin pruebas** | `GroqRepository`, `LocalDocumentReader`, `WhatsAppScheduledMessageWorker`, `ShimejiAssistantService`, `ChatViewModel`, `VisionPerceptorInstaller`, `OfflineModelInstaller` | Son justo los que fallan de formas difíciles |
| **R8 desactivado** | `isMinifyEnabled = false` | APK más grande, sin ofuscación; también deja el `applicationId` en `com.example.marionettassistant` |
| **Sin firma, sin Git, sin CI** | No hay `signingConfig` ni `.git` | No se puede publicar ni volver atrás con seguridad |
| **Room sin esquema** | `exportSchema = false` | Sin migraciones verificables al cambiar entidades |
| **141 avisos de lint** | 43 `UseKtx`, 19 dependencias desactualizadas, 16 recursos sin usar, 4 `DrawAllocation` en `FunctionPlotView`, 3 `SetTextI18n` en `ChatActivity` | Ninguno rompe, pero esconden los que sí importan |
| **Sin medir en hardware** | — | Batería, RAM, arranque en frío, tamaño real del APK: todo desconocido |

---

## 4. Producto

- **Idioma único.** Todo en español; `Typos` marca «comando» como errata en inglés. Si algún día
  se distribuye fuera, hay que sacar textos de `strings.xml` (y hay 3 `SetTextI18n` en `ChatActivity`).
- **El paquete de animaciones no se puede redistribuir.** Limitación legal, no técnica: la app las
  importa en el teléfono de quien las tenga. Detalle en `analisis/ANIMACIONES_ENCONTRADAS.md`.
- **`applicationId` de ejemplo.** Cambiarlo después de publicar es imposible: hay que decidirlo antes.

---

## 5. Orden recomendado

1. **WhatsApp programado** (1.1) — es lo único que la persona ya reportó como roto.
2. **Alarmas exactas** (1.2) — sin esto, «programar» no es confiable en su teléfono.
3. **Pruebas instrumentadas mínimas** (3) — una por flujo crítico: envío, permiso, worker.
4. **Partir `ChatActivity`** (3) — antes de añadir una función grande más.
5. **Tirón del baile** (2) — es cosmético pero se nota en cada canción.
6. **Decidir R8, firma, `applicationId` y Git** (3) — cuando haya intención de distribuir.

Lo que **no** recomiendo tocar todavía: el análisis de audio real (permiso de micrófono para un
baile no compensa) y el IK de pies (mejora marginal para el riesgo que añade).
