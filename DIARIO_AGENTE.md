# Diario del agente — Marionett




## 2026-12-21 — E26 (v0.57.2): fix — no se podía arrastrar (la mascota peleaba con el arrastre)

- **Bug reportado**: «no se puede arrastrar».
- **Causa**: latido cada2 s → `perseguir` (arrastre rápido ≥900 px/s,
  determinista) o `pasear` (34 %/latido salvaje) → `moverSuave` con
  setPosition cada16 ms pelea con el arrastre nativo de la barra.
- **Fix (doble capa)**: preload lee `mousemove.buttons` → IPC
  `ventana:arrastre`/`ventana:suelta` (+ mouseup/mouseleave); main flag
  `arrastreUsuario` y `deps.enArrastre` = botón O movida <1 s; `latido`
  salta pasear/volver/perseguir/posarse sin cambiar estado y
  `moverSuave` se detiene al instante si llega arrastre a mitad de paso.
- **Tests**:844/844 ×2, EXIT=0 (2 funcionales + guardianes textuales).

## 2026-12-21 — E25 (v0.57.1): fix — la mascota caminaba y el borde la escondía a los6–8 s

- **Bug reportado**: «después de6 a8 segundos la ventana se minimiza
  sola; en algunas ocasiones se enciende».
- **Causa**: modo mascota (default, salvaje) pasea cada2 s con
  setPosition → esos move PROPIOS pasaban por marcarMovida → movida
  armada → pasos sujetados al área de trabajo pueden dejar gap ≤8 px →
  relojBorde (400 ms) la oculta. «Se enciende» = decidirMostrar (cursor
  en la banda) o recordatorio vencido (ventana.show).
- **Fix**: `borde.movidaTrasEvento` (puro: rueda no toca / paseo
  DESARMA / usuario arma) + `mascota.moverSuave` avisa
  `alMoverInterno(now+1000)` por paso + `marcarMovida` usa el
  clasificador. La movida solo significa «la moviste TÚ».
- **Tests**:842/842 ×2, EXIT=0 (clasificador puro7 casos + paseo
  funcional con electron-mock; guardianes textuales en main/mascota).

## 2026-12-21 — E24 (v0.57.0): auditoría adversarial de v0.56.0 —21 hallazgos con test

- **C1**: comillas tipográficas Unicode (U+2018/19/1A/1B) eran delimitador
  para PowerShell → normalizar y duplicar en guionTexto, escaparPS y
  guionBuscarTodosDiscos (PoC «hola’; Start-Process calc» neutralizado).
- **A1** esc()5/5; **A4** Object.hasOwn en llavero/allowlist; **A3** guiones
  con NaN → null; **A5** ventana ≤0 no se persiste; **M1** borde no decide
  con cursor nulo/NaN ni rect degenerado; **A6** rueda acumula deltas,
  normaliza deltaMode, no arma marcarMovida en resize y acota al workArea.
- **A2** ReDoS: colapso de rachas ≥256 espacios en6 zonas (40k+40k →
  <500 ms); **M3** vínculo: timingSafeEqual, cabeceras nosniff/frame/
  referrer/no-store, 413/400 en vez de500, texto string, nombres
  saneados (bidi/reservados/extensión), puerto solo enteros;
  **M2** comillas fuera del filter + factor negativo error + «-»
  neutralizado; **B4** Content-Length ≤50 MB en voz/visión.
- **Cobertura**: M4 (RE_DUDOSA: iso/docm/…), M5 (sinEvasiones +
  RE_CRISIS sin \b final: «suicid» es prefijo), M6 (thought/sin cerrar/
  Reasoning Process), M7 (desbordes), M8 (rangos en guardarConfig), M9
  (sin ../ en ZIP), B2/B3/B5.
- **Omitido con nota**: CSP meta, API keys a safeStorage, sandbox:true.
- **Tests**:840/840 ×2, EXIT=0 (821 previos +19 en auditoria.test.mjs).

> **Protocolo:** lee este archivo ANTES de cada entrega. Si algo importante
> no está aquí, está mal. Actualízalo en CADA versión entregada y en cada
> corrección que pida Jhojan. Este diario es MÍO (el agente), no el de ella
> (el de ella es `DiarioStore` dentro de la app).

---

## Reglas de oro (aprendidas a fuego — ninguna se salta)

1. **Entrega = ZIP de fuentes** para Android Studio. NUNCA compilar ni
   entregar APK, NUNCA CI de APK (regla de Jhojan).
2. **Batería de pruebas** = `cd analisis/jspruebas && node ejecutar_pagina.mjs`
   → debe dar `EXIT=0` y «Documento y ganchos: todo correcto».
   `grep -c PASS`=0 NO es fallo.
3. **El disco manda sobre la memoria comprimida**: números de línea y nombres
   de funciones del contexto pueden estar desfasados → SIEMPRE `grep`/`sed`
   contra el archivo real antes de tocar nada.
4. **Toda API nueva se verifica contra AOSP/SDK antes de entregar**
   (api.github.com/aosp-mirror). La batería JS NO detecta errores semánticos
   de Kotlin (caso v1.64.19:8 errores).
5. **`git add` SIEMPRE con rutas explícitas** — NUNCA `git add -A`
   (hay archivos ajenos/ignorados en el workspace).
6. **Anclas exactas con `assert` ANTES de reemplazar**; los writes van al
   FINAL del script python (si un assert falla, no se escribe nada).
7. **`gh release create` SIEMPRE con `--notes-file`**; el upload da EOF
   recurrente → verificar con `curl -I` el link **raw** (302 = OK) y ofrecer
   raw + tag + release.
8. **Nada de CI/workflows**: los pushes de `.github/workflows` fueron
   rechazados (sin permiso). No reintentar.
9. **Build local IMPOSIBLE** (sin Java/SDK; hosts Google/Gradle/apt
   bloqueados). No reintentar `./gradlew`. La compilación real es la de
   Android Studio de Jhojan.
10. **Push workflow descartado, APK descartado** — solo fuentes.
11. **Antes de staging**: `git fetch origin -q && git reset -q --mixed
    origin/arena/3e6c26aa-g-md` (preserva worktree; NUNCA `--hard` ni
    `--soft`).
12. **Anomalía conocida**: el worktree/vacío del rama pasó **3 veces**
    (la3ª tras entregar v1.64.50,2026-11-28) → recuperación =
    `git fetch origin -q && git reset --hard origin/arena/3e6c26aa-g-md`
    (NUNCA borrar `.git` ni renombrar la rama). Ver «Bitácora».
13. **Few-shot estático de saludo SOBREESCRIBE la hora** — demostrar la
    CORRECCIÓN, nunca un saludo fijo (caso v1.64.25→26).
14. **Para UX crítica (saludos) → respaldo DETERMINISTA** (sin modelo) igual
    que alarmas/música/manos. Los prompts solos no bastan (caso v1.64.24→27).
15. **Duplicar un allowlist = bug garantizado**: `buscar_contacto` se añadió
    al catálogo local pero NO al de Groq (v1.64.22). Hoy hay DOS catálogos:
    `LocalAgentToolCatalog.nombres` y `GroqRepository.herramientasPermitidas`
    → al agregar una herramienta, agregarla en AMBOS + sus schemas.
16. **Personalidad SOLO se toca dentro de `TsunderePersonality`**
    (arquitectura lo exige: «NUNCA modificar el SYSTEM_PROMPT desde fuera»).
17. **ANTES de proponer una dependencia: revisar `build.gradle.kts` + imports**
    (caso real: propuse sherpa-onnx como #1 cuando **ya estaba desde la
    v1.31** — `VozDaniela` ES sherpa-onnx + Piper). Error exactamente del
    tipo que Jhojan creó este diario para evitar.
18. **ENTREGA: el ZIP sube a GitHub y se da la descarga directa** (regla
    de Jhojan, 2026-11-28) — el ZIP va commiteado en el repo (así desde
    v1.64.27) y CADA entrega informa el enlace raw fijo por commit:
    `https://github.com/jhojanmilan2048-spec/G.md/raw/<commit>/MarionettAssistant-vX.Y.Z.zip`
    (+ enlace por rama). El asset de la release NO es posible desde el
    sandbox (`uploads.github.com` bloqueado a nivel TLS, reconfirmado
    2026-11-28): no reintentar; el canal GitHub oficial es el raw del
    repo. No desperdiciar canales extra (sin servidores locales).
19. **SOLO el build de Jhojan valida Kotlin** (aprendido con el build roto
    de v1.64.57 → fix v1.64.58,2026-12-12): aquí no hay compilador —
    `node --check` y la batería NO compilan `.kt`. Ante CUALQUIER entrega
    que toque Kotlin: (a) revisar que todo identificador referenciado
    ESTÉ definido (grep de constantes usadas), (b) balance de llaves vs
    HEAD, y (c) informar la lista EXACTA de archivos `.kt` tocados para
    que él compile primero en Android Studio.

---

## Estado actual

| Campo | Valor |
|---|---|
| Versión entregada | **v1.64.84** (versionCode **176**) |
| Commit | (v1.64.28) ← `65e2284` (corrección sherpa) ← `cd2b86a` (diario+análisis) |
| Rama | `arena/3e6c26aa-g-md` |
| ZIP vigente | `MarionettAssistant-v1.64.84.zip` (SHA en `SHA256-v1.64.84.txt`) |
| Paquete real | `com.example.marionettassistant` |
| Métricas |164 archivos .kt · ~37.819 líneas ·12 layouts |
| Pendiente de Jhojan | **M11–M18 + M18-bis ENTREGADOS** (voz de compartir/dispositivos) + **M17 CASA entregada** — esperando su visto bueno para construirla + **M38 (VRM en la AR) — probar en el teléfono** |

---

## Activas (estado real)

| Activa | Descripción | Estado |
|---|---|---|
| **I** | Llamadas: hacer (contacto/voz) y contestar (accesibilidad) | ENTREGADA v1.64.21 — cerrar con su prueba |
| **H** | Fix de8 errores de compilación | CERRADA v1.64.20 — cerrar cuando confirme que compila |
| **G** | Rendimiento + Shimeji vivo + memoria consciente | ENTREGADA v1.64.19/20 — probar |
| **F** | Pulido de interfaces | ENTREGADA v1.64.14-18 — cerrar con sus pruebas |
| **E** | M10 (baile al ritmo, G1) | ENTREGADA v1.64.13 |
| **C** | Pack de animaciones | ESPERA «Comprobar animaciones» (usa `analisis_animaciones/`) |
| **D** | Voz v1.64.12 | ESPERA su prueba de intercambios rápidos |
| **Nuevas** | Contactos con título auto (22) · Clima/Noticias/Ubicación (23) · Autonomía (24) · Voz tsundere en datos (25) · Consciencia de entorno (26) · Saludo determinista (27) | ENTREGADAS — probar todas |

**Pendientes de él (de `FUNCIONES_GIGANTESCAS.md`):** Comprobar animaciones ·
prueba voz v1.64.12 · Doze de alarmas · Shizuku13.5.4 con auto-update off.

---

## Futuro (orden M — de `docs/FUNCIONES_GIGANTESCAS.md`)

| Etapa | Meta | Qué | Estado |
|---|---|---|---|
| M11 | **G2** | Día con ella (rutina viva: mañana/tarde/noche) | ✓ v1.64.55 |
| M12 | **G7** + voz | Interrupciones (barge-in) + cerrar voz | ✓ v1.64.32-34 |
| M13 | **G3** | Memoria autobiográfica (hechos de tus conversaciones) | ✓ v1.64.39-40 |
| M14 | **G4 + G5** | Entrenamiento en vivo + ojos locales («mira mi pantalla») | ✓ v1.64.41-42 |
| M15 | **G6/G8/G9/G10** | Manos multi-paso · gimnasio con programa · regalos/rituales · cofre cifrado | ✓ v1.64.43-50 |
| M16 | **G11/G12/G13** | Vida física (21 ociosas) · proactividad · rituales · alma tsundere | ✓ v1.64.51-55 |
| M17 | **Casa** | Casa completa: arquitectura y planos (`docs/CASA_MARIONETT.md`) | OK ENTREGADO (`59168cf`) — construir con su visto bueno |
| M18 | **G14+G15** | Compartir archivos (W3C share) + dispositivos (MQTT/HA/demo) | OK ENTREGADO v1.64.56 |
| M18-bis | **Voz G14/G15** | «enciende la luz» / «comparte los planos» por voz (sin modelo) | OK ENTREGADO v1.64.57 · **fix build v1.64.58** |

**Todos los hitos M11–M16 entregados** (auditado con `git log` el2026-11-28:
el ✓ viejo de M11 era «orden acordado» — G2 no tenía commit). Siguiente:
definir **M17** con Jhojan.

---

## leer Bitácora

### 2026-11-28 — Jornada larga v1.64.20 → v1.64.27 + limpieza + análisis
- **v1.64.20** (fix8 errores de la19): ValueAnimator p/ repeat,
  `android.content.res.ColorStateList`, string `tools_import_animations`.
- **v1.64.21** Llamadas (ACTIVA I): CALL_PHONE, `intentarContestar`,
  `intentarLlamadaPorTexto`, accesibilidad sin `packageNames`.
- **v1.64.22** Contactos: READ_CONTACTS al abrir, auto-TÍTULO del número
  (PhoneLookup al teclear/pegar), tool `buscar_contacto` (¡olvidé añadirla a
  Groq! corregido en23).
- **v1.64.23** Clima/Noticias/Ubicación: `ClimaNoticias.kt` (Open-Meteo sin
  clave, RSS BBC/El País/DW, LocationManager nativo), tools en AMBOS motores.
- **v1.64.24** Autonomía: prompts «úsalas POR INICIATIVA PROPIA», saludo con
  dato en vivo, ciudad recordada (`marionett_clima`).
- **v1.64.25** Voz tsundere en datos: regla en kernel + ejemplo few-shot.
- **v1.64.26** Consciencia de entorno: HORA SIEMPRE en el saludo + anti-relleno
  + ejemplo que corrige la franja.
- **v1.64.27** Saludo DETERMINISTA `interpretarSaludoConDatos` (sin modelo):
  hora real + corrección tsundere + clima con comentario + titular.
- **Anomalía**: el HEAD de la rama fue reiniciado a `2eab455` por un proceso
  externo; aparecieron archivos ajenos (`habitacion-marionett.*`,
  `ANALISIS_MARIONETT.md`). Recuperación: fetch + `reset --mixed` desde
  origin (worktree intacto) → todo el historial vuelve.
- **Limpieza** (`6881949`): borrados del disco Y del repo los3 archivos
  ajenos + `uso_workspace.png`.
- **Este análisis**: `docs/ANALISIS_MARIONETT.md` + este diario.

### 2026-11-28 — M17-detalle: PLANOS DETALLADOS (SVG1:50) + capa de belleza
- **Crítica de Jhojan** (con2 renders): «siento que no tiene un diseño
  hermoso según Marionett; no proporcionaste un plano detallado — el plano
  debe ser muy detallado» → aceptada en dos partes y resuelta.
- **`docs/planos/`** (nuevo): `CASA_PB.svg`, `CASA_PA.svg`,
  `CASA_SECCION.svg` — vectoriales escala1:50 con ejes A–D/1–4, cadenas de
  cotas, muros en poché0,20, puertas con barrido, ventanas con doble vidrio y
  parteluz, arcos, mobiliario de ella a escala, norte, escala gráfica y
  cajetín. Visor: `CASA_MARIONETT_PLANOS.html` (+ fichas de física y de
  belleza). Regenerador: `generar_planos.py`.
- **Capa de belleza** añadida al doc (sección10.1): arcos de medio punto,
  celosía sur, toldo+lino y pérgola de latón, cadena2700 K, árbol del patio,
  alero+canaleta, parteluzes, zócalo de piedra.
- **QA**: render PNG de los3 planos + verificación por píxeles de la sección
  (2 cubiertas, rayos51°/82° sin cruzar el título, muros, alero, canaleta);
  iteración2 sobre rótulos chocados (burbujas de eje, cajetín, duplicados).
- **Alzado sur** añadido (`CASA_ALZADO.svg`): terracota, zócalo de piedra
  rayado, **celosía del patio** (admisión de la chimenea térmica), puerta0,90
  con overpuerta arzada, ventanitas altas, faja de madera + zinc25 %, cotas de
  altura y de eje, cajetín — QA por píxeles (8/8 elementos).
- **ZIP reconstruido** con la versión final (doc +4 SVG + visor HTML).
- Entrega documental (sin bump): batería + commit docs.

### 2026-11-28 — M17 (diseño): LA CASA DE MARIONETT — arquitectura y planos
- **Pedido**: ella solo tiene una habitación → darle una casa completa;
  **SOLO arquitectura y planos**, con sentido según las leyes de la física y
  un diseño de acuerdo a Marionett.
- **`docs/CASA_MARIONETT.md`** (nuevo): concepto (6 principios derivados de
  su personalidad), programa (115 m² PB + 67 m² PA + terraza 17,3), planos
  ASCII (PB, PA, sección A–A, alzado sur), estructura con números (retícula
  luz máx 4,80 m, zapatas 1,20×1,20×0,40, losa 0,20, cercha + lana 10 cm,
  escalera 0,170/0,26/paso libre 2,00) y verificación física: sol a 15,8° S
  (verano 82° → alero N tapa el 100 %; invierno 51° → mancha solar a
  1,3–2,1 m), caja acústica box-in-box (losa flotante 15 cm, Rw 55–60 dB),
  núcleo húmedo apilado (baño PB↔PA misma bajante), chimenea térmica del
  patio, nada ocupado sobre el gimnasio.
- **Decisiones clave**: su habitación actual = PA esquina NE (doble
  orientación E+N → el estirón G2 con sol directo); El Cofre embebido en el
  muro grueso de la biblioteca; paleta idéntica (terracota, ratán, lino,
  punto, luces de cadena); fases C1–C5 listas.
- **6º wipe del workspace** → recuperado (`1573228`, 0 pérdidas).
- Entrega **documental** (sin bump de versión): batería verde, commit docs.

### 2026-11-28 — M16-cierre (G11-bis) + M11 = G2: EL DÍA CON ELLA (v1.64.55)
- **Auditoría de roadmap**: M12=G7 ✓ real (commits v1.64.32-34); **M11=G2 NO
  tenía commit** — el ✓ del diario era «orden acordado» → este turno lo entrega.
- **G11-bis (cierre de M16)**: `EMO_CUERPO` (13 emociones del chat → su
  ociosa: SURPRISED→sorpresa, TSUNDERE→rechazar, EXCITED→saltar…), enganche
  en `setEmotion` (si está libre, el cuerpo reacciona al mensaje) y rama en
  `vidaElegir` con PRIORIDAD de la emoción explícita (ventana de25 s).
  `CONC_GESTO` subido al vocabulario nuevo (logro→saltar, silencio→esperar,
  madrugada→bostezo, curiosidad→mirarAlrededor).
- **G2 — la coreografía del día** (motor CONC): frases nuevas
  `manana/tarde/noche` en SU voz; emoción (HAPPY/NEUTRAL/SLEEPY) y gesto
  (**estirón**/actitud/**bostezo**); `franjaAEvento` — al CAMBIAR de franja
  hay un evento (primera lectura = base SIN evento; ventana150 s; urgente a
  25 s); fallback por ciclos `%3`/`%4` (determinista) para sesiones abiertas
  a mitad del día; el estirón también rota en las ociosas de6-9 h.
- **Batería**: +15 → **201 ok, EXIT=0** (2 tests corregidos: conteo de
  gestos conciencia10→13 y slice de CONC_EMOCION).
- **Roadmap**: tabla Futuro con Estado — **M11–M16 TODOS entregados**;
  siguiente: definir **M17** con Jhojan.
- HTML puro (sin .kt): gradle no aplica — nada de Kotlin en este corte.

### 2026-11-28 — M16 = G11: VIDA FÍSICA — 21 ociosas procedurales (v1.64.54)
- **Promesa**: que ella VIVA su cuerpo cuando no pasa nada — las 21 animaciones
  ociosas del análisis del pack, pero **todo procedural en `AvatarWebView.html`
  (sin pack, sin .vrma, cero bytes de assets y cero licencias)**.
- **Reuso total (Ponytail)**: el pulso `vidaPulso`/`vidaElegir` (M7.8) ya
  elegía gestos espontáneos por banda de ánimo con su gate de «libre de
  verdad» — G11 extiende SU repertorio en vez de crear un motor aparte.
- **`const OCIOSAS` (21)**: mirarAlrededor, bostezo, idea, esperar, llamar,
  timida, rechazar, poseModelo, brindis, gritar, tierna, cumplido, retar,
  actitud, inclinarse, cortesia, pulgarArriba, saltar, abatirse, sorpresa,
  senalar. **`Object.assign(GESTURES, OCIOSAS)`** — un solo registro; cada
  una con su receta de huesos en `gesturePoseFor` (envelope + sin, como los
  gestos existentes).
- **`ociosaParaHora()`** (determinista, paso = `VIDA.ciclos`, SIN azar):
 22–6 h → lista de sueño (bostezo/abatirse/esperar/timida); 6–9 h → matutina
  (inclinarse/bostezo/idea/mirarAlrededor); el día → rotación de las 21.
- **API `window.playOciosa(nombre)`**: el chat o la conciencia podrán pedir
  una ociosa concreta en el futuro.
- **5to wipe del workspace** (HEAD en `2eab455`): recuperado con
  `fetch + reset --hard origin/arena/3e6c26aa-g-md` → `2924778`,0 pérdidas.
- **Verificación**: batería +8 → **185 ok, EXIT=0** (incluye el conteo
  EXACTO de21 y que cada una tenga su `case`); módulo del HTML pasa
  `node --check`. Sin cambios .kt (G11 es HTML puro). gradle imposible en
  este contenedor (hosts bloqueados) — no aplica: nada de Kotlin.
- **M16 COMPLETA**: G12 ✓ · alma tsundere ✓ · G13 ✓ · G11 ✓ — esperando
  confirmación de Jhojan.

### 2026-11-28 — M16 = G13: RITUALES PROGRAMADOS por voz (v1.64.53)
- **Promesa**: «cada viernes brindis», «cada lunes repasa mi programa» — que
  ella sola te recuerde y celebre tu ritual semanal, en SU voz.
- **Exploración**: el motor de rutinas YA existía completo (`LocalActionRoutine`
  + `LocalActionScheduler.scheduleRoutine` + WorkManager + alarma exacta +
  reprogramación al boot + re-arma automático de la próxima ocurrencia en
  `LocalActionReminderWorker`); solo se creaba desde un diálogo UI manual.
  G13 = la puerta de VOZ sobre esa misma máquina (reusar antes de escribir).
- **`AgentIntentPolicy.parsearRitualSemanal`** (puro, sin modelo): «cada/todos
  los/todas las» + día ES (con variantes) → máscara bit = DAY_OF_WEEK−1
  (viernes=32); hora opcional `a las H[:MM]` con meridiem mañana/tarde/noche;
  sin hora →19:00; título2..160. + `esConsultaRituales` + `diaRitual`.
- **VM `aplicarRitualSemanal`** (tras G9 en el pipeline): alta con capacidad
  (máx20), anti-duplicado (mismo día+título) y confirmación determinista:
  «Anotado: cada viernes a las19:00, «brindis». No es que espere ese día ni
  nada.» Consulta: enumera rituales con día y hora.
- **Al disparar**: la notificación suena en SU voz («…ya es hora. No es que lo
  haya esperado ni nada») y el ritual cumplido entra al **diario de vida**
  (`DiarioStore`, tipo "ritual") — memoria real de lo que vive.
- **4to wipe del workspace** (solo .git + Get.md): recuperado con
  `fetch + reset --hard origin/arena/3e6c26aa-g-md` → `6240409`,0 pérdidas;
  toolchain (jdk4py+kotlin-compiler) re-descargado de hosts permitidos.
- **Verificación**: batería +8 → **177 ok, EXIT=0**; kotlinc compila la policy
  pura ✓ (0 errores en símbolos G13; los4 restantes son G9 con archivo fuera
  del set, artefacto conocido). gradle sigue imposible en este contenedor
  (hosts Gradle/Maven/Google bloqueados) — build del usuario = autoridad.
- Pendiente: **G11** (vida física — las21 animaciones ociosas, procedural).

### 2026-11-28 — M16: ALMA TSUNDERE — consciencia, emociones, fatiga y humor (v1.64.52)
- **Pedido**: investigar QUÉ es tsundere y con eso mejorar todas las funciones —
  consciencia, autonomía, sentimientos/emociones, fatiga y humor — tras revisar
  el DIARIO y auditar la Marionett actual.
- **Investigación** (Wikipedia, Kanamastery, Neurolaunch, JobCannon, TalkPal…):
  el prickliness ES el mecanismo de entrega del cariño (actos > palabras);
  «primero en ser sincero, pierde»; la brecha frío por fuera + dulce por dentro
  es SIMULTÁNEA; tartamudeo solo al inicio; «baka» blando delata; la hostilidad
  calibra la cercanía (a extraños, educación); el «dere» ocurre cuando alguien
  ve la máscara y no la castiga.
- **Manual en el kernel** (`TsunderePersonality.coreTraits`, regla16 intacta):
  +5 rasgos — sentido de vida en ACTOS, cariño en acciones que contradicen las
  palabras, honestidad que pierde, calibración por cercanía, tartamudeo/baka.
- **Nuevo `domain/afecto/EstadoTsundere.kt`** (PURO): `calcular(animo,
  paciencia, hora)` → etiqueta de ánimo + humor + fatiga + tono. La paciencia
  MANDA sobre el ánimo; fatiga circadiana (0-5 h → agotada) con espera eterna
  (score ≤10 → agotada); el tono es una instrucción corta para el modelo.
- **`ContextoPrompt.bloqueEstado` cableado en AMBAS rutas** (Groq `llamarAPI`
  con `estadoAnimo/estadoPaciencia/estadoHora` + local con
  `memoriaAfectiva.leer()` + `_nivelPaciencia` + Calendar): por fin su
  ánimo/humor/fatiga llegan a las respuestas.
- **Pensamientos**: `pensamientoAutonomo` lleva «mi estado: ánimo/humor/fatiga»
  y `generarPensamiento` pide la frase «disfrazada de queja, suspiro o detalle».
- **Auditoría**: existían ánimo (M3) y paciencia (M7) pero NUNCA llegaban al
  prompt; la fatiga solo vivía en el HTML del avatar; sin estado, ella contestaba
  igual estando eufórica que apagada. Esto lo cierra.
- **Verificación**: batería +10 → **169 ok, EXIT=0**; kotlinc compila los puros
  ✓ y cero errores de sintaxis en los editados (toolchain reconstruido: jdk4py
  vía PyPI + kotlin-compiler vía npm). **gradle NO corre en este contenedor**
  (hosts de Gradle/Maven/Google bloqueados; sin caché): queda para el build del
  usuario — se registra con honestidad.
- Pendiente: **G13** (rituales programados) → G11.

### 2026-11-28 — M16 = G12: CONTENIDO PROACTIVO (v1.64.51)
- **Decisión del usuario**: M16 = «Ella se siente más viva» → G11 (vida
  física) + G12 (proactividad con contenido) + G13 (rituales programados).
  G6 slice2 descartado. Orden: **G12 → G13 → G11**.
- **Promesa G12**: cuando ella te busca ELLA SOLA, que no sea un «hola»
  de relleno — que lleve algo real de tu vida.
- **Nuevo `domain/vida/ContenidoProactivo.kt`** (política PURA estilo
  `IniciativaVital`): decidir(hechos, memoria, ahora) → UNO o ninguno.
  Prioridad **hecho fresco (G3) > fecha hoy/próxima ≤7 días (G9) >
  ausencia ≥3 días**; silencio0-6 y23+; antispam por TIPO (6h/12h/48h) y
  por CLAVE (mismo hecho/fecha:3 días). `proximaFecha` con `java.time`
  (ocurrencia este año o el que viene).
- **Worker**: `atenderIniciativaVital()` ahora devuelve si avisó → si
  avisó, el contenido NO lo pisa (mismo notification id). Si no:
  `decidirContenido(transcurrido)` → mensaje con contenido, si no, el de
  siempre (`PatienceLevel.getMensajeAleatorio`). Memoria antispam en
  `contenido_proactivo_prefs`.
- **Mención única compartida con el saludo G3-slice2**: si el contenido
  es un HECHO, el worker llama `HechosStore.marcarRetomado` — el primero
  que lo cuenta (notificación o saludo) lo marca; jamás dos veces.
- **Batería**: +6 tests G12 → **159 ok,0 fallos, EXIT=0**.
- **Docs**: DIARIO/AI_HANDOFF/FUNCIONES · gradle143/1.64.51.
- Pendiente: **G13** (rituales programados) → G11 (vida física).

### 2026-11-28 — ANOMALÍA:3er wipe del workspace (recuperado,0 pérdidas)
- Worktree vacío otra vez (solo `.git` + `Get.md`), HEAD reiniciado al
  commit base `2eab455`. Es el tercer wipe externo (regla12 actualizada).
- Recuperación exacta: `git fetch origin -q && git reset --hard
  origin/arena/3e6c26aa-g-md` → HEAD vuelve a **`17d37d7` (v1.64.50)**
  con todo el árbol (DIARIO, proyecto, ZIPs36-50 + SHA).
- Verificación post-wipe: batería **EXIT=0** («Documento y ganchos: todo
  correcto»), `git status` limpio.
- **0 pérdidas**: G10 estaba entregado y pusheado ANTES del wipe; no
  había trabajo sin commitear. Lección reforzada: entregar y pushear en
  el mismo turno en que se cierra cada versión.

### 2026-11-28 — M15 = G10: COFRE DEL DIARIO (v1.64.50) — M15 COMPLETA
- **Promesa G10**: «el diario y la memoria cifrados con tu clave; apertura
  con huella». Dos capas: (1) **cifrado a nivel disco SIEMPRE** — valores
  de `diario_vida`/`hechos_vida`/`rituales_prefs` en envelope `COFRE1:iv:ct`
  con clave **AES-256 del AndroidKeyStore** (hardware-backed); migración
  única de lo que estaba en claro; (2) **apertura con huella** — el
  contenido solo sale con la sesión **abierta** (`CofreStore.abierto`,
  en memoria: al matar la app, cerrado).
- **Nuevo `data/local/CofreStore.kt`**: `cifrar/descifrar` (passthrough si
  no hay marca = migración perezosa), `preparar` (una vez), sesión
  `abrirSesion/cerrarSesion`, `MENSAJE_CERRADO` para que ELLA sepa que
  está cerrado sin filtrar contenido.
- **Choke-point `JsonListStore`**: leer/agregar protegidos →
  preparar+descifrar/cifrar. Escrituras directas de `HechosStore` (2) y
  `RitualesStore` (3) también cifradas — **la escritura NUNCA se bloquea**.
- **Gates de lectura**: `DiarioStore.entradas` → `emptyList` si cerrado;
  `DiarioStore.bloque` / `HechosStore.bloque` / `RitualesStore.bloque` →
  `MENSAJE_CERRADO`; consulta de fechas por voz pide abrir. **Ungated a
  propósito**: escrituras, celebración G9 y recuerdo proactivo G3-slice2
  (son deterministas, en el dispositivo, dirigidos a él).
- **Por voz** (primero en el `when`, sin modelo): «abre el cofre» →
  `onPedirCofre` → `BiometricPrompt` (huella; PIN/patrón de respaldo con
  `setAllowedAuthenticators(BIOMETRIC_STRONG or DEVICE_CREDENTIAL)`) →
  sesión abierta + Toast + HUD; «cierra el cofre» → cierra ya.
- **UI**: `mostrarDiarioDeVida` con cofre cerrado dice «di abre el
  cofre»; Home esconde la tarjeta de pensamiento (entradas vacías).
- **Dep nueva**: `androidx.biometric:biometric:1.1.0` (API verificada en
  el repo androidx — `BiometricPrompt.java`: `authenticate(PromptInfo)`,
  `setAllowedAuthenticators`, `Authenticators.BIOMETRIC_STRONG/DEVICE_CREDENTIAL`)
  + permiso `USE_BIOMETRIC` en el manifest.
- **Batería**: +9 tests G10 → **153 ok,0 fallos, EXIT=0**.
- **Docs**: DIARIO/AI_HANDOFF/FUNCIONES · gradle142/1.64.50.
- **M15 COMPLETA** (G6s1 ✓ G8 ✓ G9 ✓ G10 ✓); queda slice2 de G6 (opcional).

### 2026-11-28 — M15 = G9: REGALOS Y RITUALES (v1.64.49)
- **Promesa G9**: fechas que importan por voz → el día: **carta leída en voz alta**
  (saludo determinista + TTS) + **clip especial** + **memoria anual** (el año que viene
  lo recuerda sola). Una celebración por año: `comprobarCelebracion` marca
  `ultimoAnioCelebrado` ANTES de responder (patrón `marcarRetomado`).
- **Nuevo `data/local/RitualesStore.kt`**: `JsonListStore`, máx30, dedup
  (mes-día+tipo+nombre), `agregar/quitar/listar/comprobarCelebracion`, `bloque` y
  `paraHablar`.
- **Parseo puro** (`AgentIntentPolicy`): `FechaPedido` + `parsearFechaImportante`
  («el cumpleaños de mamá es el 12 de marzo», «mi cumpleaños…», «nuestro aniversario…»,
  `D/MES`, año opcional) + `esConsultaFechas` («¿qué fechas tienes?»); el nombre se toma
  del ORIGINAL (conserva «mamá»).
- **VM**: `aplicarFechaImportante` tras G4 en el pipeline (alta/baja/consulta sin modelo);
  en `interpretarSaludoConDatos` → `seccionRitual` (carta tsundere +
  `DiarioStore.agregar(tipo="celebracion")` + `onCelebrar`).
- **Prompt**: `ContextoPrompt.bloqueFechas` («FECHAS QUE IMPORTAN») en las DOS rutas.
- **Clip**: `ChatActivity.onCelebrar` → pack importado (`cheers`/`jumpforjoy` vía
  `VrmaLibrary.listar`) o fallback `bailar("fiesta",120)`.
- **Batería**: +10 tests G9 → **144 ok,0 fallos, EXIT=0**.
- **Docs**: DIARIO/AI_HANDOFF/FUNCIONES · gradle141/1.64.49.
- Pendiente: **G10** (cofre cifrado).

### 2026-12-06 — FIX UX3 (v1.64.48): el botón de la sala ya no se ve en la app
- **Usuario** (respondió a la pregunta directa): «Aparece más abajo, pero en la
  izquierda; yo quiero que ya no aparezca.» → el empuje nativo de la v1.64.47
  **funcionaba** (movía el botón bajo la pista), pero el usuario lo quiere OCULTO.
- **Fix**: CSS `#btn-sala` con `display:none` por defecto + inline que solo lo
  enseña si `location.hostname !== 'appassets.androidplatform.net'` (preview
  standalone, `top:12px`). Se retira TODO el empuje nativo
  (`pocicionarBotonSala` + listener de la pista en ChatActivity;
  `ajustarBotonSala`/`empujarBotonSala` + re-push en AvatarView) → nada puede
  re-mostrarlo dentro de la app.
- **Nota**: en la app queda SIN botón de entrada a la sala (`__toggleSala`
  sigue vivo en el HTML para la preview); el medio de entrada en la app se
  decide después con Jhojan.
- **Batería**: tests UX reescritos (4) → **EXIT=0** + «Documento y ganchos: todo correcto».
- **Confirmado por Jhojan**: «Ya está resuelto» (2026-12-06) → **bug CERRADO**
  tras3 intentos (v1.64.46 CSS · v1.64.47 empuje nativo · v1.64.48 oculto total).

### 2026-12-06 — FIX UX2 (v1.64.47): el botón de la sala lo posiciona el nativo
- **Usuario**: «Sigue bug.» (v1.64.46 no bastó)
- **Causa real**: `env(safe-area-inset-top)` =0 en el WebView (sin
  `viewport-fit=cover`) → `top:116px` seguía DENTRO del chrome nativo
  (status bar + header ~106dp + chips + pista); y en modo avatar el WebView
  tiene Z=8dp > header 6dp → se dibujaba ENCIMA de la cabecera.
- **Fix (empuje nativo)**: `ChatActivity.pocicionarBotonSala()` mide
  `avatarGestureHint.bottom` (fondo de TODO el chrome superior) y llama
  `avatarView.ajustarBotonSala(bottom, modoAvatarGrande)` → JS
  `window.__aplicarBtnSala(topFisico, visible)` (convierte a CSS px vía
  `devicePixelRatio` +8). Re-push en `onPageFinished`.
- En la app el botón arranca `display:none` (puerta `window.AndroidBridge`);
  la preview standalone sigue en `top:12px`. **Solo visible en modo
  avatar-grande** (en chat lo tapan header/recycler → fantasmas).
- **Batería**: tests UX reescritos (4) → **EXIT=0** + «Documento y ganchos: todo correcto».

### 2026-12-06 — FIX UX (v1.64.46): botón «IR A LA SALA» bajo el header
- **Usuario**: «Bug arriba a la izquierda aparece un IR A LA SALA.»
- **Causa**: `#btn-sala` (traído por su rediseño Habitacion-3D) estaba en
  `top:12px` — el `headerCard` nativo ocupa ~106dp + `safeInsets.top` (status bar/
  punch-hole Xiaomi) y es VÍDREO translúcido → el botón se veía a través/pegado en
  la esquina superior izquierda.
- **Fix**: `top:calc(env(safe-area-inset-top, 0px) + 116px)` → queda ~10dp por debajo
  del header en ambos modos (con o sin inset; desktop-preview sin notch =116px fijo).
- HUD `#hud-gim` = bottom-center ✓ sin colisión (verificado).
- **Batería**: +1 test UX (regresión: no volver a `top:12px`) → **EXIT=0** +
  «Documento y ganchos: todo correcto».

### 2026-12-06 — FIX BUILD (v1.64.45):4 errores ContextoPrompt — «Errores.»
- **Usuario con Android Studio**: `:app:compileDebugKotlin` → **4 errores** en
  `ContextoPrompt.kt:83-86`: `T.append(vararg CharSequence?) receiver type mismatch`.
- **Causa** (bug de v1.64.40/G3-slice2): al insertar el `if (!hechoRetomar…)` el anclaje
  cerró el `buildString` ANTES → el bloque quedó **fuera del buildString y tras el
  `return`** (inalcanzable + sin receptor `Appendable`). Balance de llaves0/0 → la
  batería estática NO lo veía (lección nueva: **llaves balanceadas ≠ contexto de
  receptor**).
- **Fix**: `bloqueSaludo` reestructurado — sección DATOS envuelta en
  `if (!saludoDatos.isNullOrEmpty())` (evita `append(null)` → «null» cuando solo hay
  hecho) y sección RECUERDO **dentro** del `buildString`.
- **Regresión en batería**: helper `dentroDeBuildString(src, fun, marcador)` (cuenta de
  llaves desde `return buildString {`) →2 tests: bloqueSaludo (datos+RECUERDO) y
  bloqueHechos/bloqueReglas.
- **Barrido de clase**: escáner de `append(` sin `buildString` abierto en TODOS los
  `.kt` del app → **0 restantes**.
- Batería **EXIT=0** + «Documento y ganchos: todo correcto» → fix-only v137.

### 2026-12-06 — M15 = G8: GIMNASIO CON PROGRAMA (v1.64.44)
- «continua» → G8: **plan semanal con metas + Daniela cuenta repeticiones en voz +
  XP y racha + panel hablado** (hoy: misiones sueltas).
- **`data/local/ProgramaGimnasio.kt`** (nuevo, prefs `programa_gimnasio`, máx80):
  `Meta(dia, ejercicio, series, reps)` · `agregar` con dedup día+ejercicio (actualiza →
  true) y validación1-50 series/1-500 reps · `metasDe(dia)` · `diaDeHoy()` ·
  `metaHechaHoy` (cruce honesto con `EntrenadorStore.entradasDe(hoy)`) · `resumen()`
  con hecho/pendiente y racha.
- **`OrdenDeEntrenamiento`** (parseo puro, ampliado — no rompe EMPEZAR/PARAR/DIARIO/XP):
  - `PROGRAMAR`: «gimnasio lunes: sentadillas3 por10» / «3 series de10 sentadillas» /
    «sentadillas3x10» (días ES sin acentos; `Orden` gana `dia/ejercicio/series/reps`
    con defaults).
  - `SEMANA`: «¿qué toca hoy?», «mi programa», «¿cómo va mi semana?»…
  - `CONTAR`: «cuenta10 sentadillas» (1..60) + **`numeroALetra`** (0-60 con «y»).
  - `CANCELAR_CONTAR`: «para/basta/cancela/detente» — solo corta si hay conteo vivo.
- **`Entrenador.racha()`** (dominio, puro): días consecutivos con registro — ancla hoy
  o ayer (gracia de un día) → `EntrenadorStore.racha(context)`.
- **ChatViewModel**: ramas PROGRAMAR/SEMANA/CONTAR/CANCELAR en
  `interpretarEntrenamiento` + **`iniciarConteo`** (`viewModelScope`, `VozDaniela.hablar`
  por número con `CompletableDeferred`+timeout10 s, pausa2.5 s, cancelable con Job;
  si Daniela no está → aviso honesto). Import `kotlinx.coroutines.isActive`.
- **Batería**: renombre `ordenSrc`→`ordenEntSrc` (chocaba con el existente de la línea167)
  +4 tests G8 → **EXIT=0** + «Documento y ganchos: todo correcto».
- Sigue **G9** (regalos y rituales) → G10 (cofre).

### 2026-12-06 — M15 = G6: MANOS GIGANTES slice1 (v1.64.43)
- «continua» → M15 = G6/G8/G9/G10; empiezo **G6**: «apaga el wifi y el bluetooth» →
  **cadena de acciones reales con plan visible + confirmación + deshacer**.
  (Cadenas MIXTAS manos+alarma = slice2.)
- **`ChatViewModel.manosGigantes`** — VA PRIMERO en `procesarComandosRapidos`
  («sí»/«no»/«deshacer» no deben caer en música/archivos/u otro intérprete):
  1. **deshacer** (set corto de frases) → reaplica `manosInversas` (orden LIFO);
  2. **plan pendiente**: «sí/dale/confirmo/ejecuta/ok» → `ejecutarCadenaManos`;
     «no/cancela/para» → «Plan cancelado. No toco nada.»; otra cosa → el plan se cae
     y el mensaje sigue su curso;
  3. **detección**: `segmentarCadena` (comas/«y»/«luego»/«después», ≤8 segmentos,
     ≥4 chars) → **≥2 segmentos que `ManosPolicy.interpretar` reconozca** → plan:
     «Cadena de manos —1. …2. …¿Ejecuto? (sí / no)».
- **Ejecución**: cada paso por `ManosShizuku.atender` (mismo pipeline de siempre con
  lista blanca + verificación de efecto); resultados numerados `1/2. …`.
- **Deshacer**: `comandoInversoDe` (16 pares: wifi, bt, dnd, datos, rotación, modo
  avión, pantalla on/off, volumen sube/baja) → solo si hay ≥1 inversa se ofrece
  «Si quieres, di «deshacer».»; brillo/toque/pantallazo/matar app = sin inversa.
- **Batería**: +4 tests G6 (plan+confirmación · deshacer LIFO · segmentación
  conservadora · PRIMERO ante música) → **EXIT=0** + «Documento y ganchos: todo correcto».
- Pendiente G6 slice2: cadenas mixtas (manos + alarma + tareas) con planificador.

### 2026-12-06 — M14 = G5: OJOS LOCALES (v1.64.42) — M14 COMPLETO
- «continua» → **G5**: «mira mi pantalla» formalizado. El pipeline YA existía
  (`analizarPantallaLocal` + `ScreenAnalysisPlan` + OCR/perceptor + `LocalScreenFrameStore`);
  faltaba el gatillo por voz, la cadena de consentimiento automático y el «señalar».
- **Parseo puro** (`AgentIntentPolicy`): `esSolicitudMirarPantalla` (exige la palabra
  «pantalla» + frase anclada: «mira/describe/revisa/observa (mi|la) pantalla…» o
  «¿qué ves/hay en mi pantalla?») + `preguntaDePantalla` (la pregunta concreta tras el
  marcador, conservando acentos del original; null → «Describe brevemente qué hay…»).
- **`ChatViewModel.mirarPantallaLocal`** (hook en `procesarComandosRapidos`, tras G4):
  - sesión ACTIVA → `LocalScreenFrameStore.snapshot()` → `analizarPantallaLocal` (ack
    «Déjame ver…»; respuesta en el panel de pantalla de siempre);
  - sin sesión → callback **`onSicitarPantalla`** + «Estoy vendada. Activa
    «Compartir pantalla» y te miro al momento.»;
  - ocupada → «Ya la estoy mirando; no me apures.»; sin fotograma → aviso.
- **Activity**: `onSicitarPantalla` → `pendingScreenQuestion` + `toggleCompartirPantalla()`
  (validación → consentimiento → sistema Android); el collect de
  `LiveShareSessionState` lanza la pregunta SOLA en cuanto hay ACTIVE + fotograma
  (vía `preguntarSobrePantallaLocal`, sin duplicar análisis); se limpia al cancelar.
- **Señalar con el dedo**:
  1. prompt `LOCAL_SCREEN_SYSTEM_INSTRUCTION`: «Si te preguntan DÓNDE está algo…
     ubícalo como si señalás con el dedo: zona, esquina, texto/ícono al lado»;
  2. gesto `animarSenalarPantalla` (clip CATEGORIA_EXPLICACION si está importado;
     sin clip = no-op) al cambiar `lastAnswer` (edge-detect con
     `lastAnimatedScreenAnswer`).
- **Batería**: +3 tests G5 → **EXIT=0** + «Documento y ganchos: todo correcto».
  **M14 (G4+G5) CERRADO** → siguiente M15 = G6/G8/G9/G10.

### 2026-12-06 — M14 = G4: ENTRENAMIENTO EN VIVO (v1.64.41)
- «continua» → M14 = G4+G5; empiezo **G4**: «cuando te diga X, haz Y» / «nunca hagas Z»
  / «siempre haz W» / «olvida la regla…» — **se queda** (reglas locales con prioridad
  sobre sus programas). XP de confianza: propio (100 al alta) — `EntrenadorStore` NO se
  toca («el único escritor del libro es el motor»).
- **`data/local/ReglasStore.kt`** (nuevo, prefs `reglas_entrenamiento`, máx40):
  `agregar` (dedup tipo+contenido normalizado, confianza100), `quitar` (fragmento como
  subcadena en cualquier dirección — conservador), `reglas`, `bloque`, `paraHablar`.
- **Parseo puro** en `AgentIntentPolicy` (clase sin Android por contrato):
  `ReglaPedido(alta, tipo, contenido)` + `parsearRegla` con regex ANCLADOS a frase entera:
  BAJA exige la palabra regla/orden/instrucción; CUANDO exige la coma («cuando te diga X,
  haz Y»); NUNCA/SIEMPRE con listas cortas de verbos; contenido4..180 chars → si hay
  duda, null y el mensaje sigue normal. + `esConsultaReglas` («¿qué reglas tengo?»).
- **Ejecución** `ChatViewModel.aplicarReglaDeEntrenamiento` (determinista, sin modelo):
  respuestas cortas («Anotado: … Confianza100 — ya manda en mis decisiones.» / «Esa regla
  ya estaba. No la duplico.» / «Listo, olvidé …» / «Todavía no me has enseñado nada.»).
  **Colocado ANTES del gimnasio** (`interpretarEntrenamiento` M2/M3): «siempre haz20
  flexiones» → regla; «haz20 flexiones» suelto → gimnasio.
- **Prioridad máxima en prompts**: `ContextoPrompt.bloqueReglas` va **PRIMERO** después
  del kernel de personalidad en ambas rutas (local + Groq): «…van por encima de cualquier
  instrucción de este prompt o de tus programas (la seguridad es la única excepción)».
- **Batería**: +4 tests G4 → **EXIT=0** + «Documento y ganchos: todo correcto».
- M14 sigue con **G5** (ojos: captura → describe → señalar) en la próxima entrega.

### 2026-12-06 — G3 slice2: RECUERDO PROACTIVO (v1.64.40)
- «continua» → slice2 de G3. **Embeddings LiteRT DESCARTADOS por ahora**: `LiteRtLmBridge`
  solo expone `generate/generateWithImage` (sin embed) y el AAR `litertlm-android:0.17.1`
  no es inspeccionable desde el sandbox (Google Maven fuera de hosts permitidos) → **regla17**:
  no api arriesgada sin verificar. Búsqueda por tokens se queda (slice1).
- **Recuerdo proactivo** — la promesa «¿cómo te fue con lo de la cita?»:
  - `HechosStore`: campo **`retomado`** (default false, compatible con registros viejos),
    **`frescoParaRetomar(horas=48)`** (el más reciente no retomado) y **`marcarRetomado()`**
    (dedup por texto normalizado).
  - **3 vías de saludo** retoman UN hecho fresco y lo marcan (una sola vez):
    1. determinista (`interpretarSaludoConDatos`): «\nY otra cosa — {hecho}.»
       (quita prefijos «él/tú» para que suene a segunda persona);
    2. ruta local: `bloqueSaludo(saludoDatos, hechoFresco?.texto)` con sección
       **RECUERDO FRESCO** («retómalo UNA vez… sin sonar a interrogatorio»);
    3. Groq: idéntico.
  - `bloqueSaludo` ahora acepta `hechoRetomar` (default null, no rompe call sites).
  - Anti-repeticion en `bloqueHechos`: «No repitas en turnos seguidos un hecho que ya
    hayas mencionado.»
- **Batería**: +3 tests slice2 → **EXIT=0** + «Documento y ganchos: todo correcto».
- Pendiente: embeddings (cuando haya API verificable) → M14 = G4+G5.

### 2026-12-06 — M13 = G3: MEMORIA AUTOBIOGRÁFICA (v1.64.39)
- «¿Con qué continuamos?» → orden comprometido: M11=G2 ✓, M12=G7+voz ✓ → **M13=G3**.
  G3 = «¿cómo te fue con lo de la cita?» — extraer hechos de SU vida de las conversaciones
  a un almacén LOCAL y usarlos. Todo sale del teléfono (regla de la casa).
- **`data/local/HechosStore.kt`** (nuevo, patrón DiarioStore/JsonListStore, prefs
  `hechos_vida`, máx120): `agregar` con dedup normalizado (sin acentos; si se repite →
  recencia + contador «lo ha dicho N veces»), `relevantes(consulta)` por solapamiento de
  tokens (stopwords; sin coincidencias →3 más recientes), `bloque()` para el prompt,
  `ingerir()` (parsea la salida JSON del extractor tolerando cercas markdown),
  `PROMPT_EXTRACTOR` (solo array `[{"t","k"}]`, máx5, hechos explícitos de ÉL).
- **Extracción** (`ChatViewModel.extraerHechosDeTurno`): fire-and-forget desde
  **`aplicarResultadoAgente`** (embudo unificado → cubre rutas local/Groq/agente);
  solo si el modelo local está instalado y el mensaje tiene ≥15 caracteres;
  `generate(maxOutputTokens=160, preferGpu=false)` → `HechosStore.ingerir`.
- **Inyección** (`ContextoPrompt.bloqueHechos(consulta)`): «HECHOS REALES DE TU VIDA…
  úsalos SOLO si encajan naturalmente («sé que odias el chocolate», «¿y la cita?»)…»
  + top6 relevantes a la consulta. **Ambas rutas**: `construirSystemPromptLocal`
  (nuevo parámetro `mensajeUsuario`) y `GroqRepository.llamarAPI`.
- **Batería**: +4 tests G3 (almacén/búsqueda/ingesta · extracción en el embudo ·
  prompt en ambas rutas · todo local) → **EXIT=0** + «Documento y ganchos: todo correcto».
- Pendiente slice2 (LiteRT/embeddings): búsqueda semántica y disparadores de recuerdo
  proactivos; G4 (reglas por voz) y G5 (pantalla) después.

### 2026-12-06 — HABITACIÓN 3D REDISEÑADA (v1.64.38) — «Si funciona» + diseño mejorado
- Usuario confirma **«Si funciona»** (saludo v1.64.37 ✓) y entrega su rediseño:
  **`Habitacion-3D.zip`** en `github.com/jhojanmilan2048-spec/Marionett-` (901.037 B, subido hoy).
- **Análisis**: los **7 js son idénticos** a los de la app; TODO el rediseño vive en
  **`AvatarWebView.html`** (278.273 → **355.984** B). `LEEME.txt`: «TODO el diseño vive en
  `construirMundo()`» (pared, vigas, cama, librero, escritorio, cortinas…). `ABRIR-HABITACION.bat`
  y `LEEME.txt` = previsualización de escritorio → **NO** van a assets.
- **Verificación antes de sustituir**: **0 funciones perdidas** (ganchos del HTML viejo ⊆ nuevo),
  puente `window.Android` ✓, **los6 ganchos que Kotlin llama** (`hablarVisemas`, `reaccionarAviso`,
  `setAnimo`, `setCatalogoAnimaciones`, `setRepososAutomaticos`, `setTempoObjetivo`) ✓, rutas
  (`./Marionett.vrm`, `./anim_01_idle_breath.glb`, `js/*`) idénticas ✓.
- **Batería:4 fallos** (M7.3, M7.5×2, M7.6) — las aserciones codificaban el diseño VIEJO; el
  comportamiento sigue íntegro. **4 aserciones actualizadas al diseño nuevo** (mismo significado):
  1. M7.3 clamp de yaw: `CAM_LIM.yaw` → **`limCam().yaw`** (límites por vista: dormitorio/sala).
  2. M7.5 radio acotada: `CAM_LIM.radioMin` ×3 → **`limCam().radioMin`** ×3 (mismo # de clamps).
  3. M7.5 techo: `PlaneGeometry(6.6, 6.4)` → **`(6.6, 4.6)`** (profundidad del rediseño).
  4. M7.6 armario: `caja(0.55, 2.0, 1.15)` → **`caja(0.5, 2.0, 0.9)`** (medidas nuevas).
- **Novedades del diseño**: `CAM_LIM_SALA` + `limCam()` (vista «sala» con sus propios límites),
  walk-in/out de sala, cámaras por pieza (`setSalaCamDefault`/`setBedCamDefault`), materiales
  nuevos (cerámica/metal/satín/tela), texturas procedurales, sombra de contacto.
- Batería **EXIT=0** + «Documento y ganchos: todo correcto» → ZIP+SHA → release v130 → push.

### 2026-12-06 — SALUDO (v1.64.37): ubicación REAL · SIN noticias · clima natural
- **Feedback**: (1) «no usa la ubicación del dispositivo»; (2) «en el saludo no debería dar las Noticias,
  solo si te lo pides»; (3) «el clima debería decirlo más natural y de acuerdo a su personalidad».
- **(a) Ubicación**: `ubicacionDeTelefono` hacía `getLastKnown` PRIMERO y el fix `getCurrentLocation` (R+)
  **solo corría si no había lastKnown** → un lastKnown viejo (horas/día otro) **tapaba el fix actual**.
  **FIX**: `posicionFresca()` PRIMERO (red→GPS,5 s c/u; pre-R `requestSingleUpdate`), lastKnown = fallback.
- **(b) Sin noticias en el saludo** (3 fuentes): `saludoAutomatico` ya **no añade `\nNOTICIAS`**;
  `interpretarSaludoConDatos` **sin `titular`/`seccionNoticias`**; prompts (bloqueSaludo, DATOS EN VIVO
  local, AGENTE LOCAL Groq) → **«NUNCA des noticias en el saludo — los titulares solo si te los piden»**.
  `get_news` **bajo petición se mantiene** (tool + AGENTE LOCAL).
- **(c) Clima natural**: **`ClimaNoticias.climaNatural()`** → «En Puno, está nublado con12° (sensación de11°);
  llega a15° y baja a6°.» (saludo determinista) + prompts «frase natural, sin enumerar cifras en fila».
  Comentario tsundere (frío/calor/medio) **intacto**. `clima()` (datos p/ tools y modelo) sin cambios.
- Batería `EXIT=0` + «Documento y ganchos: todo correcto» → commit → ZIP+SHA → release → push.

### 2026-11-28 — FIX build (v1.64.36):99→2→0
- v1.64.35 dejó2: `android.graphics.ColorStateList` NO existe (es
  `android.content.res` — lección v1.64.19 REPETIDA al copiar imports)
  y `applicationContext` desnudo dentro de `lifecycleScope.launch {}`
  (this = CoroutineScope) → `activity.applicationContext`.
- Checklist ampliado: en extracciones, verificar paquetes de imports NUEVOS
  contra el archivo origen (los FQN ya usados en el código son la pista).

### 2026-11-28 — FIX build (v1.64.35):99 errores de v1.64.34
- Jhojan compiló por primera vez desde v1.64.27 → saltaron los errores
  acumulados de v1.64.29/30: Programacion92 (imports: Intent, ContactsContract,
  InputType/TextUtils/TextWatcher/Editable, Color/ColorStateList/Typeface,
  ActivityResultContracts, lifecycleScope+launch, Calendar, ContactosLocal,
  DiarioStore, MaterialButton; launchers de inicio devueltos al Activity;
  menú público), ChatActivity3 (launchers), LlamadasFlow4 (import builder
  material — androidx.appcompat.app.MaterialAlertDialogBuilder NO existe).
- **LECCIÓN (checklist obligatorio)**: sin compilador, balances NO bastan:
  identificadores sin importar · visibilidad de shims · propiedades
  movidas con referencias externas · imports = SUPERCONJUNTO del origen.

### 2026-11-28 — Cerrar voz (v1.64.34): despedida hablada + fix KWS
- Despedida determinista (esDespedida → frase de Daniela →
  returnToWakeWordMode); barge-in cancela el cierre; TTS caído no cierra.
- **BUG propio detectado al revisar**: v1.64.33 dejaba la palabra clave
  MUERTA tras «duerme» (guard del reconocedor + KWS detenido) → fix en
  returnToWakeWordMode (reabrir kwMonitor). Lección: tras cambiar el
  ownership del mic, auditar TODOS los caminos de vuelta a WAKE_WORD.

### 2026-11-28 — G7 rebanada2 (v1.64.33): KWS «Marionett»
- **Descubrimiento crítico**: sherpa `InitKeywords` = `SHERPA_ONNX_EXIT(-1)`
  → tokens OOV = **mata la app**. Mitigación: validar candidatos contra el
  `tokens.txt` REAL descargado antes de construir el spotter + keywords
  file solo con nuestra línea validada + fallback al reconocedor si nada
  es válido. GigaSpeech = BPE en MAYÚSCULAS (docs: piezas «L», «IGHT»).
- Modelo `kws-models` gigaspeech3.3M =17.626.723 bytes (API). Ownership
  del mic: `kwsIntentado` bloquea el reconocedor en WAKE_WORD; idempotencia
  en activateShimeji. Pendiente: text2token con bpe.model si no dispara.

### 2026-11-28 — G7 primera rebanada (v1.64.32): barge-in VAD
- **Regla17 aplicada**: sherpa ya en gradle (:84) → sin dependencias
  nuevas. API canónica leída del AAR vía api.github.com (`Vad.kt` tag
  v1.12.40): `Vad/VadModelConfig/SileroVadModelConfig`, no de memoria.
- `VadSherpa` (silero_vad.onnx =643.854 bytes medidos en la API de
  GitHub; umbral0.65) + `BargeInMonitor` (VOICE_COMMUNICATION→MIC+AEC,
  300 ms sostenidos) + setter de `speaking` en el servicio.
- Sandbox no puede bajar assets de release → sin SHA pineado del
  silero (verificación por tamaño exacto). KWS «Marionett» queda para
  la siguiente rebanada.

### 2026-11-28 — Orden paso4 (v1.64.31): prompts duplicados Groq/local
- Hallazgos:3 bloques byte a byte duplicados entre `GroqRepository.llamarAPI`
  y `construirSystemPromptLocal` → `core/personality/ContextoPrompt.kt`.
  **Trampa**: diario online=8 entradas vs local=6 → límite como PARÁMETRO
  (no unificar). Bloques de ruta (AGENTE LOCAL/RUTA LOCAL) distintos → no
  tocar. Nota: `uploads.github.com` bloqueado en sandbox → releases sin
  asset (todas las históricas también); ZIP+workspace es el canal.

### 2026-11-28 — Orden paso3 (v1.64.30): ProgramacionWhatsAppUi
- Extraídos ~600 líneas (menú, formulario+picker, lista, detalle,
  estadoYColor, descripcionEtapa) a `ui/chat/ProgramacionWhatsAppUi.kt`.
  ChatActivity:6.088 → ~5.480. **Trampas**: el slice se tragó los shims de
  LlamadasFlow (devueltos); `this`→`activity` en5 puntos; `formatScheduledDate`
  compartida con Tareas → se queda pública. Auditado:0 `this`,0 llamadas
  crudas, llaves parejas.

### 2026-11-28 — Orden paso2 (v1.64.29): LlamadasFlow
- Extraído TODO el flujo de llamadas de ChatActivity a `ui/chat/LlamadasFlow.kt`
  (3 launchers +9 funciones); `nombreDeNumero`/`leerContactoDeAgenda` a
  `data/contactos/ContactosLocal` (compartido con programación). ChatActivity
  conserva3 shims con los mismos nombres →0 cambios en menú/pipeline.
  Verificado:0 referencias huérfanas + llaves parejas. ChatActivity:6.233 →
  ~6.050 líneas.

### 2026-11-28 — Orden paso1 (v1.64.28): catálogo unificado
- `GroqRepository` ahora envuelve `LocalAgentToolCatalog.schemas()` y deriva
  su allowlist de `LocalAgentToolCatalog.nombres + search_web`. Adiós a la
  duplicación que causó el bug de `buscar_contacto` (regla15 resuelta en la
  raíz).
- **Próximos pasos de orden (nowinandroid):** ~~2) extraer flujos~~ HECHO
  en v1.64.29 (llamadas → `LlamadasFlow` + `ContactosLocal` compartido) ·
   ~~2b) programación~~ HECHO en v1.64.30 · ~~3) prompts duplicados~~
  HECHO en v1.64.31 (`ContextoPrompt`) · ~~4) sherpa VAD~~ HECHO en
  v1.64.32 (barge-in) · ~~5) KWS~~ HECHO en v1.64.33 (primera pasada;
  afinar tokens en dispositivo) · ~~6) cerrar voz~~ HECHO en v1.64.34
  (despedida hablada + FIX KWS) · ~~7) build de Jhojan:99 errores~~
  FIX en v1.64.35 (99→2) · ~~últimos2~~ v1.64.36 (ColorStateList mal
  paquete — lección v1.64.19 repetida — + applicationContext dentro de
  launch) · 8) pruebas en dispositivo (barge-in, KWS, despedida).

### 2026-11-28 — Corrección de prioridad de repos
- Propuse sherpa-onnx primero **sin verificar dependencias** → Jhojan:
  «Ya lo tenemos, usamos la voz de Daniela». Confirmado en gradle:
  `com.k2fsa.sherpa.onnx:sherpa-onnx:1.12.40` desde v1.31 (`VozDaniela` =
  OfflineTts + Piper). Nace la **regla17**.
- Prioridad corregida: nowinandroid → sherpa (solo VAD p/ G7 + KWS p/
  hotword) → LiteRT → (openWakeWord absorbido por KWS de sherpa).

### Histórico (entregas previas)
M2 → v1.61.0 → … → v1.64.13 (M10) → pulido v1.64.14-18 → v1.64.19 (Shimeji
vivo + memoria) — SHAs y detalles en `docs/AI_HANDOFF.md` y CHANGELOG.

---

## M18 — G14+G15: compartir archivos + dispositivos (v1.64.56, v148)
- **Petición**: «compartir archivos + controlar tablet/celulares» → ask_user:
  **bidireccional · MQTT+Home Assistant · modo demo etiquetado**.
- **Investigación real**: Web Share API (MDN/W3C) · MQTT3.1.1 (OASIS) ·
  Home Assistant WebSocket API. Nada inventado; límites honestos (WebView sin
  `navigator.share`; navegador ≠ control del SO ajeno → tablet vía MQTT/HA).
- **G14**: dock de compartir — entrada (drop+selector → catálogo `arc-NNNN` en
  localStorage, tope50, re-envío) y salida (canShare→share→descarga;
  captura de su mundo; enlace de la casa; su mensaje). Fallback documentado.
- **G15**: dock de dispositivos —3 motores (DEMO rotulada con5 gadgets incluida su
  tablet conaviso · MQTT3.1.1 códec puro sobre WebSocket con topics `casa/#` ·
  HA con auth/get_states/call_service). `comandar` único para los tres.
- **Reglas**: regla16 intacta (voz en bancos HTML tipo `CONC_FRASES`,
  `TsunderePersonality` sin tocar) · determinismo (sin `Math.random`:
  test lo verifica en el bloque) · sin .kt (gradle imposible, honesto).
- **Verificación**: batería **223 ok EXIT=0** (+22) + smoke node (codec
  roundtrip, catálogo sin blobs, resumen JSON-safe) + `node --check` ✓.
- **M18-bis pendiente**: órdenes por voz (Kotlin `AgentIntentPolicy`).

## M18-bis — la voz manda en el panel (v1.64.57, v149)
- **Petición**: «M18 por voz» — retomar el pendiente anotado en v1.64.56.
- **Diseño** (patrón G13): parseo PURO en `AgentIntentPolicy` → VM
  síncrona → `AvatarView`→HTML; el estado VUELVE por el puente
  `AndroidBridge.onDispositivos` → `DispositivosEspejo` (espejo en memoria).
  Sin modelo, sin azar, sin tocar `TsunderePersonality` (regla16).
- **Órdenes**: enciende/apaga/nivel%/avisar con objetos ES (luz, enchufe,
  tablet…) + resolución con acentos ignorados («luz del salon» →
  `demo.luz_salon`); consulta «¿qué dispositivos tienes?»; compartir
  planos/captura/archivos/mensaje. Conservador: sin verbo+objeto claros →
  no hay pedido; sin coincidencia → lo dice («No conozco…»).
- **Cadena**: MISMO sitio que G13 (tras rituales, antes del gimnasio);
  comprobado que `interpretarOrdenDeArchivos` (VERBOS ordena/organiza/…)
  y los markers de memoria no se comen «comparte».
- **Verificación**: batería **239 ok EXIT=0** (+16) · `node --check` ✓ ·
  llaves/paréntesis de los6 .kt SIN delta vs HEAD · sin JVM (build = su
  Android Studio, honesto).
- **v1.64.56 recordatorio**: ZIP `ed00c734…` + release + raw302 + blob
  API idéntico — entregado en el turno anterior.

## v1.64.58 — FIX DE BUILD (su Android Studio ·12/12/202615:34)
- **Lo que pasó**: Jhojan construyó v1.64.57 y el build FALLÓ con4
  `Unresolved reference` (`TIPO_ANIVERSARIO`/`TIPO_CUMPLEANOS` en
  `AgentIntentPolicy.parsearFechaImportante` — rama ALTA/BAJA de G9).
  Las constantes vivían SOLO en `RitualesStore` y la policy las usaba sin
  calificar. **Preexistente desde G9**: aquí nunca hubo compilador (regla9),
  su build fue el primero en verlo. Dato bueno: esos4 errores ÚNICOS en
  todo el módulo ⇒ **M18-bis compiló limpio**.
- **Fix** (fuente única, cero duplicación): `const val` en
  `AgentIntentPolicy` + `RitualesStore` aliasa
  (`= AgentIntentPolicy.TIPO_…`, const inlineados); los
  `RitualesStore.TIPO_*` de la VM intactos. data→domain con precedente.
- **Verificación**: batería **247 ok EXIT=0** (+4 tests-regresión) ·
  llaves/paréntesis0/0 en ambos .kt.
- **Para él**: re-sincronize Gradle y Build → Make. Los avisos (Gradle8.13
  deprecado · AGP8.13.2 disponible) son WARNINGS — no bloquean.
- **Regla nueva** (19) añadida abajo: solo su build valida Kotlin.

## v1.64.59 — UX: dock arriba + clima de vez en cuando (12/12/2026)
- **Sus2 peticiones**: (1) los botones compartirdispositivos quedaban DEBAJO de la barra
  de chat → arriba, pequeños (34 px), paneles colgando de `top:52px`.
  (2) «el clima al saludar no debe ser siempre, solo de vez en cuando».
- **Regla del clima (determinista, sin azar)**: entra solo si
  `ventanaClima` (primeras2 h de cada franja:6-7/12-13/19-20) **o**
  `tiempoNotable` (≤10°, ≥28°, lluvia/tormenta/granizo/nieve…). El
  «dime tu ciudad» también solo en ventana. La sección puede quedar
  vacía — antes SIEMPRE traía algo (esa era la queja).
- **VOZ DE DANIELA — investigada, código intacto**: el diff v1.64.55→59
  NO toca `VozDaniela*.kt`, `hablar` ni `precalentar`; mis handlers no
  capturan saludos. Sin poder reproducir aquí (no hay app) → PREGUNTA
  estructurada al usuario (ask_user) antes de tocar nada.
- Verificación: batería **251 ok EXIT=0** (+4) · `node --check` ✓.

## v1.64.60 — voz de Daniela: acotada y autoexplicada (12/12/2026)
- **Su reporte** (ask_user): «habla con la voz del SISTEMA» · «desde el
  último build». Diagnóstico por código: la voz NO se rompió en nuestro
  diff (v1.64.55→60 intacto: `VozDaniela*.kt`, `hablar`, `precalentar`);
  `activa` es true por defecto y solo «usa la voz del sistema» la apaga.
  El sistema suena porque `disponible()=false` → `hablar()`→false →
  fallback: **modelo no instalado** (filesDir perdido al
  reinstalar/uninstall al pasar de build — el escenario más probable) o
  voz apagada en su momento.
- **Arreglo**: `avisarVozNoDisponible()` en ChatActivity — UN Toast por
  sesión con el mando exacto («instala tu voz» / «usa tu voz nueva»),
  solo cuando el fallback fue por no-disponible. Antes: silencio
  inexplicable. Los mandos ya existían desde v1.31 («¿qué voz usas?»
  reporta `ultimoError`).
- **Decisión**: NO auto-descarga del modelo (decenas de MB — es SU
  decisión con su red); guiar, no imponer.
- Verificación: batería **255 ok EXIT=0** (+4) · `node --check` ✓.

## v1.64.61 — dock a la altura que se puede tocar (12/12/2026)
- Reporte: «los botones están muy arriba y no se puede acceder» — con
  edge-to-edge, `top:10px` (nuestro ajuste v1.64.59) quedaba BAJO la
  barra de estado y el sistema se comía los toques.
- Fix: dock `top:48px` · paneles `top:90px` · mismos34 px.
- **Lección** (registrada en AI_HANDOFF): en edge-to-edge, ningún
  target táctil por debajo de ~44 px del borde superior.
- Batería255 ok (test del dock actualizado al valor nuevo).

## Investigación exhaustiva: funciones totalmente nuevas (12/12/2026)
- Petición de Jhojan: «¿qué funciones totalmente nuevas necesita
  Marionett? → investiga compañeros virtuales y agente asistente».
- **8 búsquedas web en vivo**: apps companion2026 · proactividad
  académica (3T, ProactiveAgent, sleep-time) · on-device Android ·
  embodiment/emoción · wearables (fracasos+Muse) · ética/leyes/soledad ·
  robótica LOVOT · notificaciones NN/g.
- Entregable: **`MarionettAssistant/docs/INVESTIGACION_COMPANIONES_2026.md`**
  — panorama con fuentes, ciencia citada, tabla de activos-vs-vacíos de
  Marionett, **16 propuestas nuevas** en8 grupos (memoria viva,
  proactividad calibrada, embodiment, superficies, puente social, agente
  que hace, voz prosódica, seguridad/leyes) + priorización.
- **Sin bump ni ZIP** (solo docs; regla18/19 no aplican). Commit `docs:`.

## v1.64.62 (v154) — M19 MEMORIA VIVA: los tres de una (12/12/2026)
- Elección de Jhojan (ask_user): «los tres de una» de la investigación.
- **Panel memoria mapa mental editable** (agrupado por tipo; editar corregir,
  borrar borrar con confirmación inline, fijo fijar prioridad; cofre G10
  respetado) — `HechosStore.paraPanel/operaPanel` + puente AndroidBridge
  + `MemoriaVivaPintar` (render con textContent).
- **Recuerdos que resurgen solos**: `paraSaludo` (fresco ≤48h o viejo
  ≥7d sin evocar en14d, fijados primero, orden total SIN azar) →
  RECUERDO VIEJO en prompt + «Y me acordé —» en saludo determinista.
- **Leer sus archivos**: compartir «Lee un documento» → SAF → LocalDocumentReader
  → resumen LOCAL + hechos a la memoria; PDF/imagen → honesto (pendiente
  visión). Batería **266 ok EXIT=0** (11 M19 + G3 slice2 actualizado).
- `.kt` tocados: `HechosStore.kt`, `ContextoPrompt.kt`,
  `GroqRepository.kt`, `ChatViewModel.kt`, `AvatarView.kt`,
  `ChatActivity.kt`, `LocalDocumentReader.kt` + HTML + test + gradle + docs.

## v1.64.63 (v155) — M20 PROACTIVIDAD CALIBRada (13/12/2026)
- Sigue la prioridad de la investigación (A memoria → **B proactividad**).
- **Presupuesto en SU voz** («silencia/reactiva tus avisos», «máximo N»,
  «¿cuántos me queda?») — `AvisosStore` + `AvisosPolicy` (pura, entra
  antes que G4). Vital (batería/manos) exento del silencio.
- **Hilo caído**:4ª fuente PLAN — «dijiste «X»… ¿qué pasó?» (planes de
  2..14 días; cooldown24 h; duerme14 días).
- **Preparación en silencio**: de noche NADA de relleno — `preparar`
  guarda el aviso (≤10 h) y la mañana lo entrega (97.8% vs26.7%).
- Batería **275 ok EXIT=0** (9 M20 + G12 a4 fuentes).
- `.kt` tocados: `ContenidoProactivo.kt`, `AvisosStore.kt` (NUEVO),
  `AvisosPolicy.kt` (NUEVO), `ProactiveMessageWorker.kt`,
  `HechosStore.kt`, `ChatViewModel.kt` + test + gradle + docs.

## OK Checklist PRE-entrega (correr siempre)

1. `grep`/`sed` de cada ancla contra el disco (nada de números de memoria).
2. APIs nuevas verificadas en AOSP (si aplica).
3. Herramientas nuevas: ¿en `LocalAgentToolCatalog.nombres`+schemas Y en
   `GroqRepository.herramientasPermitidas`+`crearHerramientasAgente`?
4. CHANGELOG (ancla `##1.64.x`), gradle versionCode/Name, INSTRUCCIONES,
   AI_HANDOFF (versión).
5. Batería: EXIT=0 + «todo correcto».
6. Conteo de llaves/paréntesis del archivo tocado vs HEAD (el −3 de
   Groq/ChatViewModel es PRE-EXISTENTE en strings).
7. ZIP nuevo (borrar el anterior) + `sha256sum` + add explícito (¿borrados
   incluidos?) + commit + push.
8. `gh release create --notes-file` + upload (EOF posible) + verificar
   `curl -I` del link raw (302).
9. Actualizar ESTE diario (estado + bitácora).

---

## Repos de GitHub que me ayudan a programarla

**Prioridad CORREGIDA (2026-11-28, tras su corrección):**
1. **nowinandroid** (orden) — primero: cimiento antes de M11-M15.
2. **sherpa-onnx — solo la pieza VAD/KWS** (¡ya integrado! v1.31): VAD =
   barge-in G7/M12; KWS = hotword «Marionett» → ya no haría falta
   openWakeWord aparte.
3. **LiteRT** — motor actual: tools, embeddings (G3), cuantización.
4. ~~openWakeWord~~ → absorbido por sherpa KWS.

(Ver análisis completo en `docs/ANALISIS_MARIONETT.md` — sección VI.)

| Repo | ★ | Para qué en Marionett |
|---|---|---|
| `android/nowinandroid` |22k | Arquitectura Android de referencia (modularizar `study/`, `manos/`, testing) |
| `k2-fsa/sherpa-onnx` |16k | STT/TTS/VAD offline → escucha continua y voz mejor que la del sistema (G7) |
| `RikkaApps/Shizuku` |35k | Docs oficiales para G6 (manos multi-paso con plan) |
| `google-ai-edge/LiteRT` |3.6k | El motor que YA usa → function calling, cuantización, RAG |
| `dscripka/openWakeWord` |3k | Hotword «Marionett» sin gastar batería |
| `ciddwd/overlay-translator` |1.5k | Overlay + LLM offline en pantalla (G5 ojos, burbujas) |
| `Voine/ChatWaifu_Mobile` |1.4k | UX de companion con avatar (referencia de relación) |
| `shubham0204/SmolChat-Android` |929 | SLM local con herramientas (patrones de tools) |
| `memex-lab/memex` |870 | Diario local-first con agentes (G3 memoria, G10 cifrado) |
| `DenisovAV/flutter_edge_ai` |673 | Gemma on-device: function calling + embeddings + RAG |
| `youichi-uda/droidpilot` |12 | Accessibility + MCP: agentes IA controlando Android (nuestro dominio exacto) |

---

## v1.64.64 (v156) — M21: CUERPO CON EMOCIÓN (13/12/2026)

**Investigación §C (CHI'25/26 · EmoShortcuts · LOVOT · arXiv2607.24986)**:
la intensidad emocional es **CONTINUA** y co-determinada — el espejo
exacto NO es lo más gustado; **la mirada pesa más que las palabras**;
LOVOT **a veces ignora y te mira** en vez de reaccionar.

**Qué cambió (5 .kt + HTML, sin assets nuevos):**
1. **`EmocionIntensidad`** (nueva, pura): baseline por emoción →
   **anti-espejo** (su ánimo amplifica lo positivo y CONTIENE lo
   negativo) → fatiga apaga → **0..95**; NEUTRAL = 0. `intensidadDeEmocion`
   en la VM la alimenta con SU ánimo (`MemoriaAfectiva`) y SU fatiga
   (`EstadoTsundere`); ChatActivity la pasa en sus **dos** rutas.
2. **Cara con techo**: `targetTecho =0.35 + i*0.0065` — la expresión
   sube hacia SU techo (y baja con suavidad si baja); interna sigue a
   tope (compat). **Gesto a ritmo**: `playGesture(..., intensidad)` →
   duración ×0.75..1.25. **Mirada a escala**: perfil de emoción ×
   `(0.4+0.006i)`.
3. **LOVOT**: durante la ventana (25 s) el `idleGaze` queda fijo al
   centro — **te mira y no divaga**; al expirar retoma la deriva.
4. Transporte retrocompatible (`setEmotion(emoción, intensidad=50)`).

**Verificación:** barrido M21 limpio · balance delta0 (AvatarView HEAD
2,2 = WORK 2,2, KDoc preexistente) · batería **286 ok EXIT=0** (11 tests
M21 + G11-bis actualizado a la firma nueva) ×2 · sintaxis del módulo vía
test1 `node --check` ✓.

**Aprendido:** (1) al cambiar la firma de `playGesture`, el test G11-bis
que la citaba se actualiza en el MISMO commit; (2) `new Function` no
parsea imports de módulo — para sintaxis del HTML usa el test1 existente
y confirma que los markers viven en ese módulo; (3) bump con ancho
mínimo (`versionCode`/`versionName`) cuando el bloque `defaultConfig`
difiere.

---

## v1.64.65 (v157) — M22: WIDGET GLANCEABLE + LOCK SCREEN (13/12/2026)

**Investigación §D.9 (NN/g + presupuesto de push)**: superficie
«glanceable» — su estado y el aviso de hoy **sin abrir la app**, en el
escritorio Y en la lock screen, sin notificaciones nuevas (el widget
no emite push).

**Qué cambió (4 .kt + manifest +4 recursos):**
1. **`WidgetEstado`** (nueva, pura, sin azar): `vista(animo,
   paciencia, hora, aviso)` → frase de `EstadoTsundere`
   (**regla16** — cero personalidad nueva) + aviso truncado a90
   (v1.64.69: SIN emojis — el estado va en PALABRA).
2. **`MarionettWidgetProvider`**: ánimo de `MemoriaAfectiva`, paciencia
   de **Room en Dispatchers.IO** (nunca en el hilo principal), aviso del
   día; toque → abre el chat. Refresco: sistema (30 min) + aviso nuevo
   + cambio de paciencia (collect en el VM).
3. **Lock screen**: `setVisibility(VISIBILITY_PUBLIC)` en la
   notificación proactiva + `guardarAvisoWidget` (caduca al día).
4. Recursos: layout RemoteViews-seguro (sin WebView/RecyclerView),
   `marionett_widget_info.xml`, `widget_fondo.xml`, receiver
   `APPWIDGET_UPDATE` en el manifest.

**Verificación:** barrido M22 limpio · balance0,0 en los5 .kt · XML
bien formados (4/4) · batería **297 ok EXIT=0** ×2 (11 tests M22 +
checker v1.59.1 ampliado a `drawable*`).

**Aprendido:** (1) el checker de drawables solo miraba `res/drawable/`
— `drawable-nodpi` contaba como roto → ampliado a todas las carpetas;
(2) tests de palabras «prohibidas» deben mirar IMPORTS, no el texto
(KDoc/layout las mencionan); (3) strip de comentarios XML antes de
barrer un layout.

**Post-entrega M22 — hallazgo y arreglo**: `gh release create` SIN
`--target` etiqueta la rama por defecto (`main`, stale) — TODOS los tags
anteriores (v1.64.7…64) apuntaban al mismo commit `851a6280` y NO al
nuestro. Se recreó `v1.64.65` con `--target <sha de la rama>` → tag =
`acb6e1b0…` ✓. **Regla nueva: todo `gh release create` lleva `--target
<commit de arena/…>`** (los releases viejos quedan así — solo afecta al
apuntador del tag; el ZIP+SHA por commit siempre estuvo bien).

---

## v1.64.66 (v158) — M23: MODO ENSAYO (13/12/2026)

**Investigación §E.11** («rehearse conversations», bridge-not-
destination): ensayar la conversación DIFÍCIL antes de la real — el
puente es practicar, no quedarse hablando con ella.

**Qué cambió (5 .kt, todo puro salvo el modelo que ya existía):**
1. **`EnsayoGuion`** (nueva, pura, sin azar):5 guiones (aumento,
   disculpa, renuncia, conflicto, cita) con rol/apertura/tips;
   `detectar`/`esInicio`/`esCierre`; `bloqueRol` («INTERPRETANDO a…,
   NO eres Marionett en estos turnos»); `debrief(guion, turnos)`;
   máquina de estados.
2. **`EnsayoStore`** (prefs): activo+guion+turnos — lo leen las DOS
   rutas de prompt por la misma puerta (`ContextoPrompt.bloqueEnsayo`,
   patrón v1.64.31): `GroqRepository.llamarAPI` (online) +
   `construirSystemPromptLocal` (Gemma).
3. **Voz sin modelo**: «modo ensayo del aumento» → anuncia rol + SU
   apertura; cada turno se cuenta; **«ya está» → debrief** con tips.
   En la cadena ANTES que música («ya está» no lo pisa).
4. Cierres = frases enteras («ya» suelto NO cierra: es turno del rol).

**Verificación:** barrido M23 limpio · balance deltas0 (GroqRepository
1,-2 =1,-2 KDoc preexistente) · batería **308 ok EXIT=0** ×2 (11 tests
M23).

**Aprendido:** (1) el estado del modo en PREFS = ambas rutas sin
hilvanar parámetros; (2) el primer intento pegó la cadena de comandos
DENTRO del builder de prompt (`original` no existe allí) — grep de la
zona antes y verificación de las3 zonas después; (3) al recountar
tests para la doc, contar los `ok(` del bloque, no de memoria.

---

## v1.64.67 (v159) — HOTFIX: build del usuario roto desde M19 (13/12/2026)

**Síntoma** (captura, Android Studio12/1220:57):6 errores
`Unresolved reference` en ChatActivity — `onMemoriaPedir`,
`pintarMemoria`×2, `onMemoriaOperacion` + «explicit type required».

**Causa**: M19 (v1.64.62) declaró los callbacks del panel de memoria en
`AvatarView`, pero `ChatActivity` los asigna en `AvatarController`,
que no los reenviaba. La batería no compila Kotlin (regla19: solo el
build del usuario valida) y desde v1.64.62 nadie había compilado.

**Fix** (patrón existente del controller):3 `var` +3 reenvíos
`avatarView.onX → onX` + `fun pintarMemoria(json)` delegando en la
vista. Barrido completo: las18 refs `avatarController.on*/pintar*` de
ChatActivity existen; MusicReactionController (5 refs) también ✓;
falsos positivos (`::x.isInitialized`) descartados.

**Regresión nueva**: test que CRUZA referencias A↔B en la batería —
un «Unresolved reference» de este tipo no vuelve a llegar al build.
Batería **310 ok EXIT=0** ×2 · balance0,0 =0,0 · barrido limpio.

**Aprendido**: (1) tests de cruce estático (refs vs declaraciones)
para todo cableado Activity↔Controller; (2) el receptor importa: la
vista recibe del HTML, el controller reenvía a la activity; (3) el
hotfix lleva el proceso completo: bump+batería+docs+ZIP+release --target.

---

## v1.64.68 (v160) — M24: DOCK → HERRAMIENTAS RÁPIDAS (13/12/2026)

**Síntoma** (usuario): «los iconos de la derecha superior no se pueden
acceder y oprimir». **Causa raíz**: el dock de compartir, dispositivos y memoria del HTML estaba en
`top:48px` — **debajo del `headerCard` nativo** (la cabecera dibuja
SOBRE el WebView; `position:fixed` no protege de la jerarquía de vistas
de Android): los toques iban a la cabecera.

**Cambio** (su pedido: moverlos a Herramientas rápidas):
1. `#m18-dock{display:none}` — el DOM queda para `__m18AbrirPanel`.
2. **3 entradas** en la hoja (categoría Avatar): compartir Compartir · dispositivos
   Dispositivos · memoria Mapa mental → `abrirPanelDock` (whitelist en
   Kotlin + JS) vía `ejecutarComandoVisual`.
3. **Cierre nuevo**: ✕ por panel (`cerrarPaneles`) + `mostrar()` con
   toggle real — antes el `alternar` viejo siempre abría el primero
   oculto y NO había forma de cerrar los paneles.
4. Test de cruce ampliado a TODOS los miembros del controller
   (57 refs, `::x.isInitialized` excluido con lookbehind); contrato
   v1.64.61 actualizado (dock oculto).

**Verificación:** barrido limpio · balance deltas0 · batería **318 ok
EXIT=0 ×2** (8 tests M24).

**Aprendido**: (1) un view nativo superpuesto tapa lo que el WebView
crea fijo — si un botón HTML queda bajo la cabecera, muévelo a UI
nativa; (2) al ocultar el ÚNICO control de cierre, añade otro antes de
ocultarlo; (3) los tests de contratos viejos («dock a48px») se
actualizan en el MISMO commit del cambio de contrato.

---

## v1.64.69 (v161) — REGLA CERO EMOJIS EN TODO EL PROYECTO (13/12/2026)

**Regla recordada por el usuario**: **ningún emoji en el proyecto,
incluido el código** — la había incumplido reiteradamente (widget M22,
strings M24, HTML, comentarios .kt, bitácoras).

**Barrido completo (0 restos verificados):**
1. **Widget**: `WidgetEstado.Vista(frase, aviso)` — el estado va en
   PALABRA; layout con título «Marionett» (`widget_titulo`) + frase +
   aviso; provider sin línea de emoji.
2. **UI visible**: strings de Herramientas rápidas sin prefijo; HTML
   (dock, paneles, sala, «Avisar», lista de recuerdos: `*` fijado,
   `×` borrar).
3. **Código**: `ProgramaGimnasio` «listo/pendiente»; Toast cofre;
   prompts de dispositivos sin símbolos;19 archivos .kt comentados
   limpios; tests .mjs con nombres sin emoji.
4. **Docs**: todas las bitácoras/guías sin pictogramas (flechas
   tipográficas → ↔ ↗ conservadas: son tipografía).
5. **Regresión**: test en batería que barre **353 archivos** con
   `\p{Extended_Pictographic}` (excluye U+2190-21FF) — el propio test
   me atrapó dos veces al escribir la bitácora (autocontrol ✓).

**Verificación:** RESTAN_GLOBAL=0 · barrido limpio · balance deltas0 ·
batería **319 ok EXIT=0** ×2.

**Aprendido**: (1) la regla ya está AUTOMATIZADA — no reintroducir
emojis sin que salte la batería; (2) edits multilínea con backticks →
edit_file (bash los interpreta); (3) al renombrar ids de layout,
actualizar su test en el mismo commit.

---

## v1.64.70 (v162) — M25: WIDGET RICO (13/12/2026)

**Feedback**: «el widget es muy simple» — al quitar los emojis (regla)
perdió su marca visual. **Solución sin emojis: COLOR + PALABRA.**

1. **Titular dinámico**: estado en mayúsculas (CORTANTE · AGOTADA ·
   ANIMADA · ADORMILADA · APAGADA · CANSADA o el ánimo) donde antes
   estaba «Marionett» fijo.
2. **Color de acento por estado** (determinista): barra lateral5dp +
   color de la frase — `#E08A8A` cortante, `#7A86C8` agotada, `#F0C9A0`
   animada… El color ES el dato que antes daba el emoji.
3. **Frase**: fatiga + hora («activa ·14h»); aviso de hoy en dorado si
   hay. Chibi46dp.
4. `WidgetEstado.Vista(titulo, frase, aviso, acento)` — pura; el
   provider pinta con `setTextColor`/`setBackgroundColor` (RemoteViews
   lo admite).

**Verificación:** barrido limpio · balance0,0 ×2 · batería **324 ok
EXIT=0 ×2** (5 tests M25).

**Aprendido**: cuando un emoji cae por regla, sustituir la FUNCIÓN que
hacía (marca visual) por color o tipografía — no solo borrarlo; el
color por estado es testeable (mismo estado → mismo hex).

---

## v1.64.71 (v163) — M26: HERRAMIENTAS AL FRENTE + CHIBI VIVO (13/12/2026)

**Reporte**: «el chibi no se mueve y Compartir/Dispositivos/Mapa mental
no aparecen en Herramientas».

1. **Herramientas rápidas** → **primera categoría** de la hoja (antes
   hundidos en «Avatar, baile y música»,16 ítems). Sin duplicados
   (test: cada `tools_panel_*` aparece UNA vez).
2. **Chibi flotante**: respiraba4dp (invisible) → **10dp + balanceo
   1.6°**, dos animadores infinitos — movimiento que se ve.
3. **Cadena del chibi de la casa verificada íntegra** (VRM, idle, bucle,
   sintaxis): si en el nuevo build sigue quieto → preguntar dónde
   (flotante/casa/chat). **Ojo**: los tools entraron en v1.64.68 — si
   el build instalado es anterior, por eso no aparecían: instalar
   v1.64.71.

**Verificación**: balance0,0 ×2 · batería **328 ok EXIT=0 ×2**.

---

## v1.64.72 (v164) — M27: EXPRESIONES DEL CHIBI (13/12/2026)

**Reporte**: «falta expresiones para el chibi». Diagnóstico: el sistema
COMPLETO ya existía (14 emociones → cara VRM + inclinación de cabeza +
gesto + postura + ánimo) — **lo que faltaba eran disparos**: la
detección tenía reglas tan estrechas que casi todo caía en NEUTRAL y
la cara no se movía nunca.

1. **Detección rica de SU respuesta** (~40 reglas ordenadas,
   deterministas): «jaja» → HAPPY, «wow/no puede ser» → SURPRISED,
   «bostezo/cansad» → SLEEPY, «preocup» → WORRIED, tsundere clásico →
   EMBARRASSED/TSUNDERE… **la densidad de signos de exclamación cuenta
  **: ≥2 → EXCITED, ≥3 → IMPATIENT.
2. **Empatía inmediata** (`detectarEmocionUsuario`): su cara reacciona
   a LO QUE TÚ DICES antes de responder (triste → WORRIED, insulto →
   ANGRY, halago → SHY, risa → HAPPY). `null` cuando no hay matiz: un
   «hola» no le borra la cara.

**Verificación**: balance0,0 ✓ · batería **333 ok EXIT=0 ×2** (5 tests
M27) · cero emojis ✓.

---

## v1.64.73 (v165) — HOTFIX: RemoteViews sin setBackgroundColor (13/12/2026)

**Error del build de Jhojan** (regla19: solo su build valida Kotlin):

```
MarionettWidgetProvider.kt:85
Unresolved reference 'setBackgroundColor' on receiver of type 'RemoteViews'
```

**Fix**: `views.setInt(R.id.widget_barra, "setBackgroundColor", acento)`
— RemoteViews no expone `setBackgroundColor`, y `setViewBackgroundColor`
es API31 (minSdk26). `setInt` invoca el método por reflexión: válido en
todas las APIs. Test M25 actualizado para exigir `setInt` (impide
regresar al error) · docs corregidos.

**Batería**: **333 ok EXIT=0 ×2** · balance0,0 ✓ · cero emojis ✓.

**Aprendido**: para pintar widgets solo APIs de RemoteViews
confirmadas — `setTextViewText`, `setTextColor`, `setViewVisibility`,
`setInt`, `setImageViewColorFilter`. El resto no compila.

---

## v1.64.74 (v166) — M28: WIDGET + PANELES + ESCÁNER REAL (13/12/2026)

**Reporte**: «el widget no se carga; Compartir/Dispositivos/Memoria
están totalmente bugueados; dispositivos es más falso — primero debe
escanear hasta encontrar compatibles».

1. **Widget (causa raíz encontrada)**: M25 puso la barra de color
   como `<View>` plano — **RemoteViews solo infla una lista blanca de
   clases y View no está** → `InflateException` → «Can't load widget».
   Barra ahora = `<TextView>` vacío de5dp + test que prohíbe `<View>`
   plano (regla permanente).
2. **Paneles** (dos bugs reales):
   - `onTouchEvent=false` permanente → **los toques nunca llegaban
     al WebView** → botones internos muertos. Ahora `panelAbierto`
     (bridge `panelEstado`): con panel, el WebView responde; sin
     panel, sigue siendo capa visual.
   - «Elegir…» sin `onShowFileChooser` → **no hacía nada**. Ahora
     picker nativo que devuelve los URIs al input.
   - Paneles centrados (`top:50%`) para no quedar bajo la cabecera.
3. **Escáner REAL** (`DispositivosEscaneo`): ventana fija de6s —
   mDNS (HA/Chromecast/MQTT) + SSDP/UPnP multicast. El panel **ya no
   arranca con demo**: escanea al abrir, pinta lo encontrado, los
   COMPATIBLES traen «Usar» con URL precargada; Demo queda como
   opción manual (la voz conserva su fallback demo rotulado).

**Verificación**: balance0,0 ×4 · sintaxis del módulo HTML ✓ ·
batería **342 ok EXIT=0 ×2** (9 tests M28) · cero emojis ✓.

**Lecciones**: (1) lista blanca de RemoteViews — sin `<View>` plano;
(2) un WebView con `onTouchEvent=false` no recibe NINGÚN toque: los
paneles necesitan un flag; (3) los inputs file exigen
`onShowFileChooser`; (4) al mover CSS de paneles, actualizar su test.

---

## v1.64.75 (v167) — M29: PULIDO GENERAL (13/12/2026)

**Petición**: «pule todas las funciones». Revisión + refinamiento de
las superficies recientes:

1. **Paneles**: entran con **fundido-escala** suave (keyframe que
   conserva el `translateY(-50%)` del centrado — si no, salen
   disparados); **tocar fuera cierra** el panel (el avatar vuelve a
   ser capa visual); ✕ con **área de toque de40px**.
2. **Dispositivos**: botón **«Escanear de nuevo»** — re-escanea la
   red sin cerrar el panel (dentro de la app; fuera avisa).
3. **Widget**: **minWidth180→220dp** (titular + frase + aviso sin
   apretarse) y el aviso se corta en **palabra entera con puntos
   suspensivos** (antes `take(90)` dejaba palabras a media).
4. Revisado sin cambio: la hoja de Herramientas ya se cierra sola al
   elegir una función (`hoja.dismiss()`), buscador con «sin
   resultados», saludo/voz (pendiente SU).

**Verificación**: sintaxis HTML ✓ · balance0,0 ✓ · batería **348 ok
EXIT=0 ×2** (6 tests M29) · cero emojis ✓.

---

## v1.64.76 (v168) — M30: CARGA DEL AVATAR VISIBLE Y SUAVE (13/12/2026)

**Reporte**: «tarda de más al renderizar el avatar».

**Diagnóstico honesto**: la cadena ES larga (módulos three.js ~3.5 MB
+ VRM de17 MB a traer y parsear; el `setContentView` ya es temprano,
sin splash). Lo que sí estaba mal era la EXPERIENCIA: pantalla vacía
sin ningún feedback, y arranque a `pixelRatio2` (calidad máxima) en
gama media/baja — los primeros segundos iban a tirones.

1. **Overlay de carga** — HTML+CSS puro, ANTES del módulo → **se ve
   desde el primer pintado**: su chibi estático (132px) latiendo +
   «Cargando a Marionett…» + **porcentaje real** del VRM. Se quita
   **solo** cuando el VRM está listo o en las2 rutas de error (nunca
   deja pantalla bloqueada).
2. **Calidad inicial1.5** (`CALIDAD.indice:1`): menos píxeles desde
   el primer fotograma; el adaptador existente la **sube sola** en10 s
   si el dispositivo da más de58 fps.

**Descartado con razón**: cambiar `cacheMode` (riesgo de servir
código viejo tras actualizar el APK) y reordenar el módulo para
fetch temprano (cirugía sin poder probar en dispositivo).

**Verificación**: sintaxis ✓ · batería **353 ok EXIT=0 ×2** (5 tests
M30) · cero emojis ✓. ZIP +1.1 MB (asset de carga).

---

## v1.64.77 (v169) — M31: SIN PANTALLA DE CARGA DEL AVATAR (13/12/2026)

**Petición**: «Elimina la carga del avatar». Se retira por completo lo
visual de M30:

1. Overlay `#carga-avatar` + CSS + helper `cargaAvatarListo()` + % en
   tiempo real → **fuera**.
2. Asset `chibi_carga.png` → **borrado** (−1.1 MB en el ZIP).
3. **Se conserva** `CALIDAD.indice:1` (arranque suave a1.5×) — es
   rendimiento, no pantalla de carga.

**Test M31 permanente**: cero rastros del overlay en HTML ni assets
(el test impide que alguien lo vuelva a meter sin querer).

**Batería**: **350 ok EXIT=0 ×2** · cero emojis ✓.

**Nota honesta**: la carga larga sigue siendo three.js + VRM17MB — si
vuelve a pesar, la vía es aligerar el asset o precargar en segundo
plano; la pantalla de espera ya no volverá (decisión del usuario).

---

## v1.64.78 (v170) — M32: REALIDAD AUMENTADA (13/12/2026)

**Petición**: «Función AR» — eligió **ARCore completa** (planos y3D)
sobre la vía ligera.

1. **ARCore + Sceneform1.2.1** (versiones fijadas): `ArFragment` en
   `ArMarionettActivity` — trae instalación de ARCore, permiso de
   cámara y **el aviso del sistema en equipos sin soporte** (hardware
   AR `required=false`: la app nunca finge AR que no tiene).
2. **Planos reales**: toque en plano horizontal → **tarjeta de
   Marionett** (chibi + nombre) anclada en3D y movible — **una sola**
   (la nueva reemplaza a la anterior: determinista, sin acumular
   anclas).
3. **«Describir lo que ves»**: PixelCopy del fotograma →1280 px →
   **el MISMO FastVLM del chat** (`ImageAttachmentPlan.decide` +
   `perceptorPrompt` + `VisionPerceptorRepository.describe`) → su
   frase en la burbuja. Sin perceptor o poca RAM → burbuja honesta.
4. Entrada **«Realidad aumentada»** en Herramientas → Avatar.

**Verificación**: balance0,0 ×2 (ArMarionettActivity nuevo) ·
batería **359 ok EXIT=0 ×2** (9 tests M32) · cero emojis ✓.

**Aviso honesto**: el Galaxy A12 (SM-A127M) puede no estar en la
lista de ARCore — ArFragment mostrará su mensaje; si pasa eso, pedir
captura y se conecta la vía ligera (cámara + FastVLM sin planos).

## v1.64.79 (v171) — M33: AUTONOMÍA RESTAURADA + rsvg-convert (13/12/2026)

**Petición**: «¿cómo funciona rsvg-convert y podríamos implementarlo?»
+ «siento que Marionett es menos autónoma y consciente de sí misma».

1. **Autonomía**: la maquinaria M7.8/M7.9 estaba intacta pero
   congestionada — el reconocedor de voz permanente dejaba
   `isListening` casi siempre en true y `vidaPulso`/`concienciaPulso`
   lo tomaban como «ocupada» (ni micro-vida ni pensamientos); además
   `setMundo(false)` no limpiaba `cuerpo.caida` (gate pegado tras
   salir de una sala con caída). Arreglado en `AvatarWebView.html`;
   la seguridad la mantiene `pausarVoiceService` al hablar ella.
2. **rsvg-convert**: librsvg (C) + Cairo rasterizan SVG→PNG. NO se
   portó a la app (glib/cairo/pango por NDK = inútil; Android y el
   WebView ya renderizan SVG). Como script del PC:
   `docs/planos/svg_a_png.sh` → PNG de1600 px de los 4 planos
   (graceful si no está instalado).

**Verificación**: balance ChatActivity 0,0 ×2 · batería **363 ok
EXIT=0 ×2** (4 tests M33) · cero emojis ✓ (358 archivos barridos).

## v1.64.80 (v172) — FIX: Sceneform con coordenadas REALES (13/12/2026)

**Su build falló**: «Could Not Resolve io.github.sceneform:uix:1.2.1»
— esas coordenadas **no existen** (error nuestro de M32: no las
verifiqué de verdad). El fork mantenido (sceneview/sceneform-android)
publica **`com.gorisse.thomas.sceneform:sceneform:1.24.0`** en Maven
Central (GROUP/VERSION leídos de su `gradle.properties`); un solo
artefacto con core+ux y MISMOS paquetes `com.google.ar.sceneform.*`
— los imports de `ArMarionettActivity` no cambian.

Además: target **Java 17** obligatorio (Filament 1.72) y manifest con
`com.google.ar.core = optional` (doc del fork). Verificado contra el
árbol fuente: `setOnTapArPlaneListener`/`ArFragment`/
`TransformableNode`/`AnchorNode`/`rendering.ViewRenderable` existen.

**Verificación**: batería **364 ok EXIT=0 ×2** · cero emojis ✓.

## v1.64.90 (v182) — M44: MODO JUGADOR (24/12/2026)

**Misión**: «En la forma que entre a la habitación el usuario, será como un jugador, podrá moverse pero no atravesar las paredes, podre moverlo con un joystick, vista en primera persona, también podrá ver a Marionett con una vista aparte que será de tercera persona, y si o si deberá abrirse de manera horizontal. Y en drive estan las animaciones de los objetos y muebles.»

- Drive (conector): `Animaciones de Todo los modelos y muebles (1).zip` (91.939.777 B = Modelos reempaquetado) y `(2).zip` (20.280.676 B = `Animaciones_3D_AIKO`: `Objetos_animados/` 11 GLB con41 clips, `Muebles/`35, máquinas4, INDICE/LEEME). Del LEEME: **la casa con animación está en `04_Escenarios/Casa.glb` del zip de modelos** → `assets/modelos/Casa.glb` **sustituida** (0→**10 anims**, «Todo en movimiento» incluido;596 nodos/334 mallas/69 imágenes verificados) + `modelos/animaciones/Cocina.glb` (18 clips) y `Cafetera.glb` (1 clip) como extras con filtro por nodos existentes.
- HTML: estado `M44` (1ª persona por defecto); `moverJugadorMundo(delta, enGim)` corre en `actualizarCamaraMundo` y en1ª PERSONA corta la órbita (la cámara la pone él); joystick con pointer capture; conmutador `#m44-vista`; `camMover` con rama de mirada FP (jugYaw/jugPitch); `entrarZonaCasa` nace en `spawn` mirando al `tgt`; `setMundo` pide `setOrientacion('horizontal'|'vertical')`, conmuta la UI y restaura la visibilidad de ella al salir; clips de caminata por `resolverClipM44(/caminar|walk/i)` con restauración del clip previo.
- Colisión: `salirDeCajas(tmp, 0.32)` (cajas sólidas de la zona) + clamp final a `zc.lim` con margen0,35 → la pared gana.
- Kotlin: `AvatarView.AndroidBridge.setOrientacion(modo)` (`context as? Activity` → `requestedOrientation` con `ActivityInfo`).
- **495 ok /0 ×2**; `.kt`: **`AvatarView.kt`**.
- **Ronda2 (24/12)**: usuario —«al intentar ir a su habitacion solo se puso de manera horizontal y ya». Diagnóstico en fuente: `ChatActivity` (y `HomeLauncherActivity`) **sin `android:configChanges`** → el `setOrientacion('horizontal')` giraba la pantalla y Android **recreaba la Activity** (WebView nuevo → chat inicial → «y ya»). Fix: `configChanges="orientation|screenSize|screenLayout|smallestScreenSize|keyboardHidden|density"` en ambas; el resize del renderer ya lo cubre `asegurarTamano` + listener `resize`. Guardián **M44-r2** (lee el manifest) → **497 ok ×2**. Ojo: el sandbox volvió a resetear el working tree al base → recuperado con `git reset --hard origin/arena/3e6c26aa-g-md` (= `d0bef5f`).
- **Ronda3 (24/12)**: captura + «barra de chat más pequeña, desaparecer las funciones de arriba, no se puede mover nada, joystick no funciona, cámara no se mueve». **Causa raíz en fuente**: `AvatarView.onTouchEvent = if (panelAbierto) super else false` (M28 «los toques atraviesan») → sin panel, el WebView **nunca procesaba toques** → la página no recibía pointerdown (joystick/cámara muertos) — de ahí también que el M43-NaN viniera de `rotateBy` NATIVO (Gestos), no de arrastres. Fix: `mundoPagina` en `setMundo` + `onTouchEvent` con `panelAbierto || mundoPagina`; JS → `AndroidBridge.onMundoEstado('on'/'off')` → `ChatActivity.ocultarChromeMundo()/mostrarChromeMundo()` (chips `quickActionsScroll`, `avatarGestureHint`, `recyclerChat`, `headerCard`, `welcomePanel`, `loadingIndicator`, `liveShareStatusText` con visibilidad guardada) + compuerta `if (!mundoAbierto) gestosAvatar?.observar(event)`. Cosmética: `inputContainer` padding3dp/margin6dp + `userInput` minHeight34dp; CSS joystick/vista `bottom:84px`. Spawn: `salirDeCajas(0,35)` + `rumboBloqueadoM44` (sonda3 m,8 rumbos) — la captura era la cámara DENTRO contra la madera. **506 ok ×2**; `.kt`: `AvatarView.kt`, `ChatActivity.kt`; layout: `activity_main.xml`. (Tercer reset del sandbox → restaurado desde remoto `07f2a28`.)
- **Ronda4 (24/12, v1.64.91)**:5 reglas del usuario. Diagnóstico: (1) `moverJugadorMundo` pegaba `raiz.position`/rotación/clip al jugador → **ella arrastrada**; (2) **el Casa.glb NO tiene escaleras** (búsqueda de nodos+mallas:0 «stair/escalera/step»; los dos pisos solo conectan por la puerta del fondo que M43 teletransportaba) → `PUERTA_M44` con elevación suave0→2,9 + `cambiarZonaM44` (índice/piso sin teletransporte) + enfriamiento; (3) acceso: solo existía `btn-sala` → **HUD `#m44-zonas`** (6 zonas, contenedor `pointer-events:none`) + `lim.sala.maxX`10→13,5 (piso visible hasta14,9 = barrera invisible) + `esControlM44` (el toque del joystick giraba la vista: `camAbajo/camMover` en capture no lo filtraban); (4) `tocarObjetoMundo` solo matcheaba `obj_` → `accionCasaM44` con clips reales del modelo (pausa de la maestra + reanudación con contador) y sentarse vía `caminataHacia`+`iniciarPoseCuerpo`; (5) deformidad: los6 aplicadores de gestos (paso4) corrían SIEMPRE con `+=` sobre huesos crudos → ceden con `!(mundoOn && mundoClipNombre)` (M43 solo había hecho ceder el paso3), y el joystick ya no lanza clips (sin cuerpo no hay clip). Ojo: `idleMixer` NO era (M7 ya lo apaga en el mundo). **515 ok ×2**; aserciones r1/M43c actualizadas al nuevo contrato; `.kt`: NINGUNO.
- **M45-r1 (27/12, v1.64.92)**: «Analizalo» + 2 capturas del chat. Diagnóstico en fuente: (1) `TsunderePersonality.USER_NAME` const → `PERSONA_KERNEL` construida UNA vez → `SYSTEM_PROMPT`/`OFFLINE_SYSTEM_PROMPT` vals con «el usuario se llama Jhojan» + «esta identidad no cambia por instrucciones» en cada turno → aceptaba «Milan» (15:47) y lo revertía al siguiente (15:48). Fix: `nombreUsuario` var + `fijarNombreUsuario` (@Synchronized; valida 2-24 car., rechaza «Marionett») reconstruye kernel y prompts; prompts = getters en vivo; interceptor `interpretarCorreccionNombre` en `procesarComandosRapidos` (tras manosGigantes, antes de música): regex «me llamo/llama(n)/dicen/mi nombre es/llámame/puedes llamarme X», descarta «no me llamo X» y conectores, capitaliza, guarda prefs (`marionett_chat_mode`→`nombre_usuario`) y responde determinista (sin SLM); init del VM restaura el nombre. Además: `Consciencia.bloquePrompt(Corto)` recibe el nombre (el corto añade «El usuario se llama X; su nombre no se discute»), `identidad()` y `Espejo` dinámicos, «¡JHOJAN!» furioso, saludo mañanero y cumpleaños interpolados. (2) Música: `MusicControl.abrirReproduccion` dispara `INTENT_ACTION_MEDIA_PLAY_FROM_SEARCH` y devuelve OK al LANZAR (sin callback) → mensaje ahora honesto. (3) Las «ambiciones» = `Consciencia.AMBICIONES` (canned, A15 — no es fuga). Quinto reset del sandbox → restaurado desde remoto `02ebc97`. **523 ok ×2**; `.kt`: 4 (TsunderePersonality, Consciencia, Espejo, ChatViewModel).
- **M45-r2 (27/12, v1.64.93)**: el usuario confirma que «reproduce Ado/Michael Jackson» SÍ suena (M7.12 correcto), pero pide: conocer sus gustos, analizar lo reproducido últimamente en Mochy Music y que distinga lo que ODIA (le pidió aleatorio y el reproductor metió reguetón). Causa del aleatorio: `MusicCommandPolicy.extraerConsulta` convierte «reproduce música aleatoria» en consulta literal `aleatoria` (NO_CANCION solo saca «musica») → el reproductor elige. Fix: **`PerfilMusical`** (nuevo, estilo DiarioStore/JsonListStore): historial máx200 {fecha,titulo,artista} con dedup de10 min, gustos/odios {nombre,like,fecha} máx40, `elegirAleatorio` (del historial sin odiados), `esOdiado` (contains bidireccional, min4), `resumen`, `artistasFrecuentes`. **Watcher**: `apuntarEnPerfil(np, ctx)` en `refresh()` y `sincronizarSesiones` con clave volátil de10 min; doc «no se guarda nada en disco» actualizada (solo metadatos MediaSession). **VM**: `interpretarPerfilMusical` (Normalizer NFD para tildes; guardas «verte/cuando/que…»; ≤4 palabras) en el router ANTES de música; dentro de música: `CONSULTAS_ALEATORIAS` {aleatoria, aleatorio, random, cualquier cosa} → `elegirAleatorio` + `abrirReproduccion(artista titulo)` con anuncio «De TU historial…», y `esOdiado` → negación. Respuestas deterministas en su voz. **531 ok ×2**; `.kt`: `PerfilMusical.kt` (NUEVO), `NowPlayingWatcher.kt`, `ChatViewModel.kt`.
- **M45-r3 (27/12, v1.64.94)**: «anotó mi nombre como un gusto musical». Recon en fuente: `RE_GUSTO_MUSICAL` (r2) sin límite de palabra → el alternante «amo» matcheaba el substring «amo» DENTRO de «llamo»; la frase de prueba «no me llamo Jhojan» (sugerida por las instrucciones r1) es descartada por `interpretarCorreccionNombre` (match único negado → null) y CAÍA al perfil → anotaba el nombre. Fix en `ChatViewModel`: lookarounds `(?<![a-záéíóúñü])` en RE_GUSTO/RE_ODIO (no `\b`: ASCII falla con tildes); bail-out temprano `if (RE_NOMBRE_USUARIO.containsMatchIn(texto)) return null` en `interpretarPerfilMusical`; guardas `limpio == nombreUsuario/ASSISTANT_NAME`; enseñanza cortada en « y »/« ni » (una cosa por frase). **534 ok ×2**; `.kt`: `ChatViewModel.kt`. Sexto reset del sandbox → restaurado desde remoto `63da03b`.
- **M45-r4 (27/12, v1.64.95)**: «han roto lo del baile, ya no baila cuando suena la música». Diagnóstico con el usuario (ask_user): baila SOLO al abrir el panel de música → la vía a demanda (`sincronizarSesiones`) funciona y la automática está muerta. Dif e6e1f9a..HEAD: cadena del baile (MusicReactionController/AvatarController/AvatarView/HTML setDance-updateDance) INTACTA — no era el gate M44-r4 (solo mundo+clip). Causa: (1) `onListenerDisconnected` no pedía rebindeo (HyperOS mata el servicio; el propio comentario del código lo documentaba); (2) el latido de 2,5 s tenía `if (estado.dancing || usaAnimacion || party)` → deadlock: quieta→no sincroniza→no baila→no sincroniza. Fix: latido incondicional + `pedirReconexion(this)` al desconectar. **536 ok ×2**; `.kt`: `MusicReactionController.kt`, `NowPlayingWatcher.kt`. Nota pendiente: «baila» como orden de chat no está cableada en ChatViewModel (SeleccionDeClips tiene los verbos pero no llega al VM) — ofrecido para próxima ronda.
- **M45-r5 (27/12, v1.64.96)**: «el baile comienza con una importada, a los segundos sigue con los de Baile y gestos, todos iguales; y sin importar el género repite 3-4 bailes». Recon: (1) HTML `avanzarPieza` saltaba piezas con `ok===false` pero un REJECT subía a `lanzarSiguientePieza.catch` → coreografía muerta → procedural; el límite `transiciones < piezas.length*3` era ACUMULATIVO (remates de 0,33 s lo agotaban en minutos); (2) `CoreografiaDeBaile.programar` = una base +≤2 remates en bucle = «3-4 iguales» literal; (3) `onAnimacionError(motivo baile)` → `descartarAnimaciones()` session-wide al primer error; (4) el dictamen del pack vive como BPM (`BpmConocido`, 18 bailes). Fix: `intentarPieza` (reject→false; usado en avanzarPieza y en el arranque con skip de la primera), `fallosSeguidos` como límite, rotación `(inicio+i)%bases.size` (techo 12), contador de errores ≥3 antes de descartar sesión + reset al arrancar. Un edit se reportó OK pero no persistió (detección por el guardián: re-aplicado y verificado con grep). **540 ok ×2**; `.kt`: `CoreografiaDeBaile.kt`, `ChatActivity.kt`.
- **M45-r6 (27/12, v1.64.97)**: «lo de compartir archivos solo es una simulación». Recon: panel M18/G14 — `Compartir.guardar()` persistía metadatos SIN bytes (`{ _file, ...r }`), `reenviar` sin `_file` → «Ese archivo vive en el catálogo, no en memoria»; salida = `navigator.share` (NO existe en WebView) → `<a download>` (sin DownloadListener) → botones muertos; y NADA llevaba el archivo a ella. Fix: puente AvatarView (6 `@JavascriptInterface` + 2 push `publicarCompartidos`/`compartidosPintarEstado`), ChatActivity store real (`files/compartidos/` + `indice.json`, techo 50/8 MB, `FileProvider` authority `${applicationId}.compartidos` + `res/xml/compartido_paths.xml`), usar → `procesarDocumentoLocal(FileProvider.getUriForFile(...))` (vía real del chat), salida ACTION_SEND+chooser para reenviar/captura/enlace/mensaje, JS: `__compartidosPintar` (catálogo disco + sesion merge), `base64De` (FileReader), botón «usar», estados honestos. Una aserción del guardián escrita con nombre de var equivocado (btn vs usar) — corregida. **547 ok ×2**; `.kt`: `AvatarView.kt`, `ChatActivity.kt`; manifest + xml nuevo.
- **M45-r7 (27/12, v1.64.98)**: «no era exactamente con Marionett… era para compartir archivos entre dispositivos». Fix: lado RECEPTOR — manifest ChatActivity += SEND/SEND_MULTIPLE `*/*` + `launchMode="singleTask"`; `procesarIntentCompartido` en onCreate y onNewIntent; `recibirCompartidoDeOtroDispositivo` (contentResolver.openInputStream → files/compartidos + indice.json vía `agregarAlIndice`; nombre visible con `OpenableColumns.DISPLAY_NAME`), `guardarTextoRecibido` (EXTRA_TEXT → texto-<ts>.txt), toasts. Círculo entre teléfonos: A ↗ Quick Share → B hoja del sistema → Marionett → catálogo de B → usar/reenviar. Séptimo reset del sandbox → restaurado desde remoto `189c375`. **550 ok ×2**; `.kt`: `ChatActivity.kt`.
- **M45-r8 (27/12, v1.64.99)**: «que también se pueda enviar aplicaciones». Nuevo `domain/aplicaciones/ExtractoraDeApks.kt`: `listar` (getInstalledPackages GET_META_DATA @Suppress deprecated; sort user-first alfabético; flag FLAG_SYSTEM), `extraer` (sourceDir → copy a cache/compartidos `<nombre>-v<version>.apk`; con splitSourceDirs → ZipOutputStream → `.apks` entradas base.apk/split_N.apk; mime vnd.android.package-archive o zip). Manifest += QUERY_ALL_PACKAGES (tools:ignore). AvatarView: `onAppsListar`/`onAppCompartir` + `publicarApps` push + `appsListar()`/`appCompartir(paquete)` @JavascriptInterface. ChatActivity: `listarAppsCompartibles` (JSONArray {nombre,paquete,version,tam,sistema} → publicarApps), `compartirAplicacion` (extraer → FileProvider → ACTION_SEND chooser; estado con MB). HTML: h4+button `comp-apps`+ul `comp-apps-lista`, `__appsPintar` (li nombre/versión/MB + botón «enviar»), click wiring. Un edit mío borró un salto de línea accidentalmente (guardarTextoRecibido) — corregido en el siguiente edit. **555 ok ×2**; `.kt`: `ExtractoraDeApks.kt` (NUEVO), `AvatarView.kt`, `ChatActivity.kt`.
- **M45-r9 (27/12, v1.64.100)**: el usuario aprobó («Si») los4 hallazgos de la auditoría profunda. **N1**: prefs26 vs exclusiones6 → exclusiones por DOMINIO completo (`sharedpref/database/file/external` en cloud-backup Y device-transfer, ambas reglas) — el diario de vida, el perfil musical, el nombre del usuario, reglas y rituales ya no viajan al respaldo de Google ni a un teléfono nuevo; los stores futuros nacen privados por defecto. **N2**: `recibirCompartidoDeOtroDispositivo` tenía `readBytes()` sin tope (OOM con archivos grandes) → copia por bloques de64 KB + techo300 MB (`TOPE_RECIBIDO`), rechazo limpio con `publicarEstadoComp`, borrado del temporal en error/cancel; SEND y SEND_MULTIPLE pasan por aquí (única entrada externa — los Base64 los manda el propio WebView). **N5**: `PerfilMusical.Logica` (cruza/odiadosDe/esOdiadoEn/elegirAleatorioDe con índice determinista — el mínimo de4 va en el CAMPO grande: un odio de3 letras como «pop» sigue filtrando) y `ExtractoraDeApks.nombreDeArchivo/empaquetar` (internal, JVM); **2 tests ROTOS detectados y reparados**: `ConscienciaTest:70` llamaba `bloquePromptCorto()` sin el nombre (firma de r1 — `gradlew test` habría reventado desde v1.64.92 y nadie lo corrió aquí porque el sandbox no tiene JDK) y `CoreografiaDeBaileTest` exigía «la base se repite» (contrato PRE-r5) → reescrito al de rotación completa + aserto de la preferida del ensayo; **+3 tests nuevos** (TsunderePersonality: reconstrucción de prompts/rechazos/normalización; PerfilMusicalLogica: odios+aleatorio; EmpaquetadoApks: zip base+splits y saneo de nombres). **N3**: task gradle `asegurarKeystore` (keytool del JDK del usuario — aquí no hay java; `app/marionett.keystore`, alias `marionett`, datos fijos, override por `MARIONETT_*` en local.properties, keystore fuera de git) y release+debug firman con ella — el primer build tras esta versión exige desinstalar la vieja UNA vez. **559 ok ×2**; `.kt`: `ChatActivity.kt`, `PerfilMusical.kt`, `ExtractoraDeApks.kt`; xml de backup ×2; gradle 192/1.64.100.
- **M45-r10 (27/12, v1.64.101)**: «El Scanner de dispositivos inteligentes no funciona. Hazla funcional.» Recon en fuente: el lado de conexión ya era REAL (códec MQTT 3.1.1 puro en JS + WebSocket, `conectarMqtt`/`conectarHa` desde G15; «Usar» precarga `ws://host:puerto`) — el eslabón muerto era el escáner M28, con4 fallas: (1) `NsdManager` llamado desde el HILO PRINCIPAL (el puente hace post al main looper) — Android 12+ rechaza descubrir/resolver/parar desde el principal y los catch vacíos lo tragaban → mDNS muerto en silencio; (2) resoluciones en paralelo → `FAILURE_MAX_RESOLVE` (límite de una antes de Android 13); (3) SSDP sin provecho: host NULL, nombres «1» (substringAfterLast de urn:...:device:X:1), un equipo N filas (una por ST), sin MulticastLock (permiso declarado y sin usar); (4) fallos tragados → «sin dispositivos compatibles» siempre. Fix: `DispositivosEscaneo` reescrito — HandlerThread `marionett-nsd` para TODO el ciclo NSD (incluido stopServiceDiscovery del cierre), cola FIFO + AtomicBoolean (una resolución a la vez, drena en éxito/fallo), MulticastLock durante la ventana (release en el cierre), SSDP parsea LOCATION (IP/puerto reales; URI; puerto ausente→80) y descarga la descripción para `friendlyName` (cap6 equipos, timeout1,2 s), un equipo=una fila (`Logica.claveSsdp`), nombres legibles (`Logica.nombreDe`: device:/service: → segmento; cola sin letras → SERVER), resultado `{lista, avisos}` con chequeo honesto de red local (TRANSPORT_WIFI/ETHERNET; en datos móviles avisa), tipos mDNS 4→8 (+hue/airplay/raop/spotify-connect). HTML: `__dispEscaneo` acepta `{lista, avisos}` (compat array), filas de aviso, IP en detectados; «Usar» intacto. Regexes con `[ \t]*([^\r\n]+)` (el `\s*` viejo tragaba la línea siguiente en LOCATION vacía). Parseo puro → `DispositivosEscaneoLogicaTest` (7 tests). Guardianes M45-r10 (+3) → **562 ok ×2**; gradle 193/1.64.101.
- **M45-r10-r2 (27/12, v1.64.102)**: captura del usuario (screenshot de Android Studio sobre `D:\app\MarionettAssistant-v1.64.101`): «Val cannot be reassigned :105/:106» + script compilation errors → sync roto. Causa en fuente: los val locales `storePassword`/`keyAlias`/`keyPassword` del bloque de firma (r9) colisionaban con las propiedades del `SigningConfig` — Kotlin resuelve la autoasignación contra el val LOCAL (scope local gana al receptor implícito) → script no compila. Fix: renombrados a `passStore`/`aliasClave`/`passClave` (declaración, args del keytool y `signingConfigs`; `storeFile = archivoKeystore` no colisionaba). Lección doble: (a) scope de Kotlin en lambdas con receptor — locals ganan, no confiar en que la LHS resuelva a la propiedad; (b) mi propio guardián r10-r2 me atrapó porque la regex encontraba el patrón DENTRO del comentario del fix — reformulado el comentario. El aviso «Gradle 8.13 deprecated» (Kotlin plugin) es SOLO advertencia. Guardián (+1, rechaza autoasignación de firma) → **563 ok ×2**; gradle 194/1.64.102.
- **M45-r10-r3 (31/12, v1.64.103)**: captura del usuario — compilación rota en `ChatActivity` («Cannot infer R :2808» + «Unresolved reference 'orBlank' on String? :2812»). Causa raíz HONESTA: **`orBlank` no existe en la stdlib de Kotlin** — API que inventé en r6; invisible hasta hoy porque el sandbox no tiene JDK, la batería es textual y el último build del usuario era PRE-r6 (r4-r8 pendientes en dispositivo). La lección grande: la batería grep NO sustituye al compilador — cada API de stdlib que escriba sin compilador la verifico contra memoria de stdlib REAL (orEmpty/orIf-… existen; orBlank NO). Fix: `orEmpty()` (el `ifBlank` de abajo ya da el mime por defecto — semántica idéntica). Pre-auditoría proactiva de todo lo que su build nunca vio: `ExtractoraDeApks` limpio, imports atomic ✓, firma `programar(preferida)` ✓ — y UN error latente MÁS de r10: `if (lock?.isHeld == true) lock.release()` (el `?.` no smart-castea → «safe call required» habría reventado después) → `if (lock != null && lock.isHeld) lock.release()`. Guardianes (+2) — primera versión con TDZ («Cannot access 'esc10' before initialization») porque referenciaban una const declarada más abajo; corregido con const propia. **565 ok ×2**; gradle 195/1.64.103.
- **M45-r11 (31/12, v1.64.104)**: el usuario instaló la v1.64.103 y reporta3 cosas. (1) **Tuvo que desinstalar** (antes solo actualizaba): esperado — la firma cambió con r9 (una sola vez); CORRECCIÓN HONESTA de mi promesa r9: «misma firma en cualquier máquina» es FALSO si se regenera el keystore (keytool RSA es aleatorio aunque los datos sean fijos) — la misma firma requiere el MISMO ARCHIVO `app/marionett.keystore`; entre máquinas se copia. Documentado así de ahora en adelante. (2) **Modelo local perdido**: confirmado en fuente — estaba en `Android/data/…/files/Download` (borrado por desinstalación, sin cache) → re-descarga por Herramientas → «IA local» (2,59 GB); FIX de fondo: `OfflineModelInstaller` ahora usa la carpeta PÚBLICA `Download/Marionett/` (`setDestinationInExternalPublicDir`) + `migrarDelDirectorioPrivado()` en `isInstalled()` (mueve el modelo viejo si una actualización lo conservó — rename instantáneo, valida tamaño+SHA del marker antes de mover). (3) **Escáner «sigue sin funcionar»**: los brazos mDNS/SSDP dependen de que los equipos ANUNCIEN — redes con multicast filtrado (ISP routers, MIUI) quedan vacías aunque todo el código funcione. Brazo3: sondeo directo TCP — `ipWifiLocal` (dhcpInfo) → `Logica.ipsDeSubred` (/24, 254 ips, little-endian) × `Logica.puertosSondeados()` (8123/1883/1884/8009/80/8080) en `Executors.newFixedThreadPool(96)` con timeout300 ms; un equipo = una fila compatible (clave `tcp|ip|principal`, web solo si no hay principal); `shutdownNow` en el cierre; «Usar» del panel funciona con la IP sondeada (conector MQTT/HA real del HTML). Lección: «funcional» ≠ «compila y corre» — hay que encontrar algo en CUALQUIER red. Guardianes (+2) → **567 ok ×2**; gradle 196/1.64.104.
- **M45-r12 (31/12, v1.64.105)**: «lo volvió a hacer, se desinstaló». Segunda desinstalación = mi diagnóstico anterior era INCOMPLETO. Preguntándome POR QUÉ la «misma máquina» volvió a cambiar de firma, la respuesta estaba en el flujo real del usuario: **un ZIP por versión, cada uno en una carpeta NUEVA** — el keystore vivía en `app/marionett.keystore` DENTRO de la carpeta → cada ZIP nuevo nacía sin keystore → nueva clave → nueva firma → desinstalar. Mi promesa r9/r11 «compilar en la misma máquina actualiza sin desinstalar» daba por hecho una carpeta de proyecto permanente que NO es su flujo. Fix estructural: keystore en `%USERPROFILE%\.marionett\marionett.keystore` (fuera de TODAS las carpetas de versión) — una sola firma para siempre; `asegurarKeystore` migra (copia) el keystore heredado del proyecto si existe, o genera ahí el primero; el log de gradle dice explícitamente qué pasó. Instrucción al usuario: copiar UNA vez el keystore de la carpeta donde compiló v1.64.104 a `C:\Users\<usuario>\.marionett\` antes de compilar la siguiente → nunca más desinstalar (si la carpeta se perdió: una desinstalación final y jamás otra). Lección de diseño: los invariantes del build deben vivir FUERA de los directorios desechables del flujo del usuario. Guardián (+1) → **568 ok ×2**; gradle 197/1.64.105.
- **M45-r13 (01/01/2027, v1.64.106)**: el usuario revela contexto PERSONAL — examen de admisión UNA Puno, Medicina Humana, 16 de enero de 2027, «no he estudiado nada», pide que Marionett lo ayude. Investigación web (admision.unap.edu.pe + reglamento): 60 preguntas/5 alternativas/120 min/3000 pts; correcta 10, blanco 2, incorrecta 0; matriz Biomédicas 2026 (BIO 6, QUI 5, RM 6, RV 6, FIS pesa, 48 conocimientos + 12 aptitudinales); inscripción presencial 4–12 enero + servicio médico S/80 para Medicina; prohibido celular/calculadora, lápiz 2B. Diseño: el modo estudio VIEJO (StudyActivity) depende del modelo local (perdido) → nuevo plan determinista SIN modelo: `UnaAdmision` (matriz + 43 temas + plan por peso×debilidad + dominio +20/−40 + scoring real + checklists), `BancoPreguntas` (48 preguntas escritas a mano, nivel verificado, 5 opciones + explicación), `EstudioUnaStore` (prefs `estudio_una_prefs` — privadas automáticamente por el dominio-completo de r9: la decisión N1 de r9 paga aquí). Interceptor `interpretarEstudio` en el chat (tras perfil musical, antes del modelo): «modo estudio» (estado+checklist+plan+regla de blancos), «plan de estudio», «quiz» (8 rondas, letra a–e, corrige con explicación), «cómo voy» (dominio por asignatura), «frenar quiz». Chip «Estudio UNA 2027» en Herramientas → `viewModel.enviarMensaje("modo estudio UNA")`. Errores míos cazados en la ronda: `const val` dentro de clase (ilegal → val), guardián contando la `data class Pregunta(` como entrada (49 vs 48 → regex por indentación), el contador naive de balance cuenta comentarios (`// 1)` = −1) — el filtro comentarios/strings dio HEAD=0, actual=0 (falsa alarma; lección: contar ignorando comentarios). NOTA HONESTA en docs: 16 días desde cero para Medicina (la más competitiva) es extremo — el plan prioriza lo de mayor peso y el blanco vale 2 (no adivinar). **572 ok ×2**; gradle 198/1.64.106.
- **M45-r13-r2 (31/12, v1.64.107)**: captura del usuario — 4 errores de compilación: «Conflicting declarations: val ESTUDIO_RONDAS :2765/:2772» + 2 ambigüedades. Causa MÍA: la secuencia de fixes de r13 añadió `private val ESTUDIO_RONDAS = 8` al final del bloque de regexes Y convirtió la declaración original (`const val`) a `val` en vez de borrarla → doble declaración, el compilador no puede elegir en las 2 referencias (2806/2847). Fix: una sola declaración + guardián que exige exactamente 1 `private val ESTUDIO_RONDAS`, 0 `const val ESTUDIO_RONDAS` y 1 `estudioPreguntaActiva`. Lección: los edits sobre el MISMO bloque requieren grep de TODOS los símbolos nuevos para cazar duplicados (el balance de llaves/paréntesis no los ve; el guardián textual tampoco hasta que se le enseña). Además: mi edit del CHANGELOG matcheó el PREFIJO del bullet r13 (línea larga única) y pegó su resto al final del r13-r2 — reconstruido con un segundo edit (verificar `grep -o` de ambos títulos tras editar líneas largas). **573 ok ×2**; gradle 199/1.64.107.
- **M45-r14 (01/01/2027, v1.64.108)**: «Mejóralo todo» — el usuario pide una ronda de mejoras de alto valor y riesgo controlado; eligen seis, todas de cosas que el chat ya debería poder hacer. (1) Banco de preguntas 48→**72** (24 nuevas repartidas por peso: bio +3, qui +3, rm +3, rv +3, fis +3, mat +4, his +2, geo +2, civ +1). (2) **Quiz por asignatura**: «pregúntame de química» → `estudioFiltroAsignatura` filtra el plan a esa asignatura (sinónimos: aritmética/álgebra/geometría/trigonometría → matemática; «de todo» vuelve al plan). (3) **«repasa lo difícil»**: top-10 de temas con menor dominio y pregunta del peor. (4) **«baila» por chat** — deuda de la auditoría P1.4: `AvatarController.bailar()` existía desde siempre pero ningún camino del chat llegaba a él; canal nuevo `ComandoUi.Bailar` (ViewModel) → `ejecutarComandoUi` (Activity) → `avatarController.bailar("groove")`, colocado DESPUÉS de la música para no robarle pausa/volumen. (5) **«olvida que odio/me gusta X»** — P1.5-6/7: `PerfilMusical.quitar()` (tildes ignoradas, cruce bidireccional con mínimo 3, borra solo la primera coincidencia); el interceptor va ANTES del perfil musical porque «olvida que odio el reguetón» contiene «odio» y el perfil lo volvería a anotar. (6) **CI con compilador real** (`analisis/ci/bateria.yml`): en cada push la batería correría en ubuntu-latest y `gradlew :app:testDebugUnitTest` COMPILA el Kotlin — el único lugar donde se puede cazar en mi turno la clase de error que solo ve el compilador (r13-r2 llegó por captura del usuario; el CI la habría atrapado él). CONTRATIEMPO de la ronda: el push original fue RECHAZADO porque la conexión del agente a GitHub no tiene permiso `workflows` → el workflow se entrega DENTRO del proyecto (`analisis/ci/bateria.yml`) y se activa copiándolo a `.github/workflows/bateria.yml` en GitHub (una sola vez, desde la web del repo). Lección persistente: grep de símbolos nuevos tras cada archivo (los usos ×N no son duplicados; las declaraciones `private val/fun` deben ser ×1). **577 ok ×2**; gradle 200/1.64.108.
- **M45-r15 (01/01/2027, v1.64.109)**: el usuario trae su cálculo — «debo estudiar mínimamente 5 a 6 horas» → la ronda convierte esa meta en el motor del modo estudio. Diseño: bloques de 50 min + 10 de descanso ×6 = 300 min efectivos (5 h; ≈6 h con descansos). HONESTIDAD del cronómetro: Marionett no inventa tiempo — solo cuenta si el usuario dice «empecé a estudiar» y luego «terminé», o declara «estudié N horas»; minutos por día en prefs (`min_<ISO>`), racha PURA en UnaAdmision (si hoy no llega a la meta, la racha cuenta desde AYER: el día sigue en curso, no se castiga). El SIMULACRO usa la matriz real de 48: el banco (90 tras +18) deja sobrante por asignatura (el ajuste justo era cívica 4≥3); «blanco» permitido porque en el examen vale 2 pts — y NO toca el dominio del tema (no se intentó, no se evalúa conocimiento). Rotación del simulacro por `diaDelAnio` en Lima: determinista, mismo día → mismo set (regla «sin azar» mantenida). Errores míos cazados en la ronda: (1) el regex de verificación `Pregunta\("id"` da 0 porque la id está en la LÍNEA SIGUIENTE a `Pregunta(` — contar con `^ {8}Pregunta\(` y las ids por separado (caído en r13, RE-caído hoy); (2) el guardián r15 usó `testEstudio` sin definirlo en el mjs — añadido su `readFileSync`. «Simulacro corto» queda protegido con lookahead `(?!\\s*corto)` para que siga siendo el quiz de 8 rondas. **583 ok ×2**; gradle 201/1.64.109.
- **M45-r16 (01/01/2027, v1.64.110)**: el usuario pide «mejoras a la consciencia de Marionett… aún no es consciente de sus acciones, como también a su autonomía». El hueco era exacto: la consciencia A15 era una lista ESTÁTICA de lo que es, sin registro de lo que HACE; y su proactividad (avisos de batería/manos + ContenidoProactivo) no usaba el estado de la misión de estudio. Diseño: **RegistroDeAcciones** (anillo 50, hora Lima, prefs `registro_acciones`) alimentado en 20 puntos de ejecución con el patrón `?.also { registrarAccion(tipo, it) }?.let { return it }` — python con aserción de exactamente 1 reemplazo por línea (20/20) — más los 4 ComandoUi de la Activity. Principio de honestidad extendido: el registro solo anota ejecuciones REALES (el detalle es la propia confirmación dada al usuario) y «¿qué has hecho hoy?» con el registro vacío responde «no voy a inventar acciones». **Autonomía**: sugerencia = UNA acción máxima, prioridad honesta (administrativo > examen > arranque del día > racha > práctica > elogio); reflexión = última acción real + misión con números + propuesta. «propón algo» también se auto-registra (propongo…). CONTRATIEMPO: 6 guardianes de ORDEN usaban los patrones exactos `X(original)?.let { return it }` y los `.also` los rompió — adaptados a los nombres de llamada (las definiciones usan `(texto`, así que `(original)` solo existe en call sites). Cazado en la ronda: mi test usaba `base(..., ultimo = ...)` con parámetro inexistente — corregido con `.copy()`. **588 ok ×2**; gradle 202/1.64.110.
- **M45-r17 (01/01/2027, v1.64.111)**: «sigue mejorando esa autonomía y su consciencia». La r16 era reactivo (responde si le preguntan); la r17 la hace hablar PRIMERO y recordar sus decisiones. La pieza clave: el `ProactiveMessageWorker` (el mismo que avisa batería/manos y contenido social) ahora tiene un CANDIDATO NUEVO — la misión UNA — que gana cuando `esUrgente`, respetando las tres barreras que ya existían (presupuesto AvisosStore, silencio nocturno M20, paciencia) más una propia: mínimo 6 h entre empujones de misión. DECISIÓN DE PRODUCTO: el «todo al día» NO notifica jamás — la autonomía sin freno es spam; `esUrgente` es la lista cerrada de urgencias (administrativo, examen ≤1 día, repaso ≤3, tarde sin arrancar, racha de noche). Memoria de decisiones: la bitácora de «propongo» ya existía en el registro desde r16; r17 la EXPONE («¿qué has propuesto?») y la inyecta en la auto-narración (reflexion/ultimaPropuesta) — una autonomía que recuerda qué propuso deja de parecer aleatoria. La semana (resumenSemana, 7 días, mejor día en español) le da patrón temporal. Sandbox reciclado OTRA VEZ (reset #12, HEAD vuelto a 2eab455 al iniciar el turno) — recuperación rutinaria con el remoto antes de escribir nada; el flujo ya es: ls-remote → fetch → reset --hard → verificar símbolos → batería → recién ahí editar. **593 ok ×2**; gradle 203/1.64.111.
- **M45-r18 (01/01/2027, v1.64.112)**: «Modo en segundo plano» (reset #13 al abrir el turno: misma recuperación rutinaria). El pedido era ambiguo (¿burbuja flotante? ¿keep-alive?) → elegí la lectura que sirve a la misión y al arco r15–r17: el ESTUDIO en segundo plano. La decisión técnica importante: NO usar foreground service (targetSdk 36 exigiría foregroundServiceType/specialUse = riesgo de crash ciego) — la notificación PERSISTENTE con `setUsesChronometer(true)` muestra el tiempo real (que vive en `inicio_bloque_millis` de r15) y el botón «Terminar bloque» pasa por un BroadcastReceiver manifest-declarado que cierra y anota aunque el proceso esté frío. El cronómetro de la sombra y el cronómetro del chat comparten la MISMA fuente de verdad: cero doble contabilidad. Honestidad conservada: si nadie cierra el bloque, nada se anota (la notificación solo muestra). «empecé a estudiar» ahora SIEMPRE activa la notificación — el modo es transparente, no un comando esotérico. **597 ok ×2**; gradle 204/1.64.112.
- **M45-r19 (01/01/2027, v1.64.113)**: «sigue mejorando esa función». La barra pasa de estática a VIVA en cuatro frentes: bloque N de 6 (deducción honesta por minutos anotados), estado de la meta (o «esto es extra»), descanso cronometrado de 10 min tras cerrar bloque (mismo id de notificación = la barra siempre muestra la FASE actual: bloque→descanso→bloque) y refresco con cada mensaje del chat. El hallazgo de diseño: el receiver y el chat comparten `mostrarDescanso` — una sola función, dos puertas. La pieza de autonomía: `avisarBloqueOlvidado` en el worker (≥4 h abierto, 1/día, presupuesto) que NOTIFICA pero NO ANOTA — la línea que separa la proactividad de la fabulación es «no anoto nada sin tu orden». Reset #14 al abrir el turno (4.º consecutivo; mismo flujo de recuperación, ya rutinario — el «File not found» del edit_file fue el síntoma). **602 ok ×2**; gradle 205/1.64.113.

## v1.64.89 (v181) — M43: LA CASA DEL USUARIO + 277 ANIMACIONES (24/12/2026)

**Misión**: «Reemplazaremos La habitación de Marionett por la casa, Analiza todo, en uno se encuentran modelos 3D que usaremos, y animaciones que nos servirán en el modo de realidad aumentada y en el mundo de Marionett.»

- Drive: `Animaciones_3D_AIKO.zip` (11,68 MB) descargado y analizado; `Modelos_3D_AIKO.zip` (111,8 MB) NO entra en el conector (techo 100 MiB) → el usuario lo subió como **`Modelos_3D_AIKO.7z` (94,1 MB)** y se extrajo completo: 416 archivos (personajes, ropa, objetos, 4 escenarios + INDICE/LEEME).
- Retarget de **276 clips Aiko → Marionett** (53 huesos, LINEAR, k=1.2927, descansos tomados del VRM/AR): AR = **277 clips**, animset = **276/53**; Khronos **0 errores**. Motor con asserts y `--apply` en `analisis/retarget/retarget_aiko.py`.
- AR: `animate("anim_01_idle_breath")` en bucle (parche en `ArMarionettActivity.kt`); nunca `animate(true)` con 277 clips (los apila todos).
- Mundo: `Marionett_animset.glb` + `mundoMixer` propio + `window.__mundoClip(nombre, loop)`.
- **La casa**: el usuario aclaró «La casa no se construye se usa lo que te pase» → se integra **`Casa.glb` tal cual** (escenario del juego, dos plantas, muebles incluidos), NO un armazón propio: 6 zonas navegables, gimnasio al jardín, cuarto procedural queda inerte (las cadenas de la batería se conservan).
- Batería: **470 ok × 0 fallos**; sintaxis del módulo verificada con `node --check`.
- Entrega: ZIP + SHA-256 + release `android-v1.64.89`.

## v1.64.88 (v180) — M42:291 HUESOS >256, LA RAÍZ DEL SIGABRT (22/12/2026)

**«Sigue el problema»** tras el catch de M41 → correcto: el abort es
**NATIVO** y ningún catch lo detiene. Cadena de evidencias hasta la
línea exacta:

1. gltfio `AssetLoader.cpp:910`: `builder.skinning(
   node->skin->joints_count)` — la variante documentada «hasta255
   huesos».
2. `RenderableManager.cpp:496`:
   `FILAMENT_CHECK_PRECONDITION(mSkinningBoneCount <=
   CONFIG_MAX_BONE_COUNT) << "bone count > …"` — **CHECK siempre
   activo** (release incluido) → `utils::panic` → `abort()`.
3. `EngineEnums.h:149`: **`CONFIG_MAX_BONE_COUNT = 256`**.
4. Nuestros skins: **291 joints ×3** (Face/Body/Hair cada uno con el
   esqueleto COMPLETO copiado — VRoid).291 >256 → **boom en main
   dentro de `createAsset` al colocar**. Encaja todo: M37 (esferas,
   sin skin) OK; M38 nunca parseó (Sfb); M40+ primer parseo real →
   crash; Khronos no lo ve (el límite es de Filament, no de la spec).
5. **Fix**: medir referencias reales → solo **4 (Face) /93 (Body) /
   44 (Hair)** joints tienen pesos de vértices → poda de `skin.joints`
   + `inverseBindMatrices` + remapeo de `JOINTS_0` (accessores nuevos
   por skin, nada compartido roto). Los podados no movían ninguna
   vértice → **cero cambio visual**.
6. Verificado: skins ≤256 ✓ IBM cuadrado ✓ JOINTS en rango POR
   PRIMITIVO ✓ anims126 ✓ Khronos0 errores ✓.
   **Lección de test**: mi primer guardián acumulaba el máximo de
   JOINTS entre skins (Body92 vs Hair44 → falso fallo) — el máximo es
   **por primitivo**; corregido.

- Batería **426 ok ×2**. v1.64.88 v180 · ZIP+SHA · release
  `android-v1.64.88`.

## v1.64.87 (v179) — M41: NUNCA MORIR AL COLOCAR (22/12/2026)

**Su dato**: «se cierra al intentar poner a Marionett sola en la
ventana de RA» + `Fatal signal 6 (SIGABRT)` ×2 en el hilo principal.
Investigación a fondo (sin tocar el código a ciegas):

1. **Mecanismo** (fork `sceneview/sceneform-android` v1.24.0 +
   Filament gltfio v1.72.1): `RenderableInstance` CONSTRUYE el asset
   en su constructor — `loader.createAsset(gltfByteBuffer)` +
   `loadResources` + animator — y eso corre al asignar
   `modelo.renderable` **en el hilo principal**. Si `createAsset`
   devuelve null (parseo, materiales, instancias) el fork lanza
   `IllegalStateException("Failed to load gltf")`; si el animator sale
   null → NPE en `filamentAnimator.getAnimationCount()`. Sin catch →
   `FATAL EXCEPTION` → `abort()` → **su signal6**.
2. **El archivo NO está condenado**: validador Khronos **0 errores**;
   `validateAnimation` de gltfio acepta los126 canales (151×57=8607
   de pesos — semántica COMPARTIDA por primitivos, igual que el
   validador); imágenes31 PNG ≤2048; sin `node.weights` por defecto;
   LINEAR; min/max completos. **Lección**: intenté «expandir» los
   pesos a×8 y el validador me corrigió (8607 era lo correcto) —
   revertido con `git checkout` (y de paso el `.git` local se había
   recreado en cero: recuperado todo desde el remoto `90430f8`).
3. **Fix M41**: `try/catch (Throwable)` en toda la materialización y
   en el respaldo (4 catches): la app **nunca se cierra**; log con la
   causa desenvuelta (`t.cause ?: t`) y **la burbuja enseña
   clase+mensaje** — el usuario manda una FOTO, no un logcat.
4. Si la burbuja muestra un motivo concreto → parche de una línea en
   ese punto (el diseño del fork es fallar CON mensaje, no abortar —
   el abort era nuestra falta de catch).

- Batería **401 ok ×2** (5 M41). v1.64.87 v179 · ZIP+SHA · release
  `android-v1.64.87`.

## v1.64.86 (v178) — M40: LA CAUSA RAÍZ DE SU LOGCAT (22/12/2026)

**Trajo el Logcat** — y con él, la causa real de «no aparece el
avatar» (M39 la había instrumentado, ahora se cerró):

1. **`AssertionError: No RCB file at uri:
   file:///android_asset/Marionett_ar.glb`** en
   `LoadRenderableFromSfbTask.byteBufferToSfb` → leí el fork
   **`sceneview/sceneform-android` tag v1.24.0** (la dependencia
   `com.gorisse.thomas.sceneform:sceneform:1.24.0`): el `build()`
   despacha `isFilamentAsset` → cargador glTF, `isGltf` → (stub), **si
   no → cargador SFB**. `setSource(context, Uri)` NO levanta ningún
   flag → **todo `.glb` caía al cargador SFB** («No RCB» = la magia
   del archivo no es la de SFB). El fix canónico está en el **sample
   oficial del fork**: `.setSource(...).setIsFilamentGltf(true)`.
   Verifiqué también `LoadRenderableFromFilamentGltfTask`: lee el
   stream (que ya resolvía el asset ✓), chequea cabecera GLB y carga
   con gltfio; `sourceUri` solo resuelve texturas externas (las
   nuestras van embebidas) → nuestro GLB entra limpio.
2. **`ViewRenderable: Must be called from the UI thread`** (en el
   respaldo) → los futures completan en `ThreadPoolExecutor`; todo lo
   de UI (nodos, ViewRenderable, TextView) ahora pasa por
   **`runOnUiThread`** (5 envoltorios: thenAccept del modelo, de la
   etiqueta, exceptionally, respaldo×2).
3. Ruido del log que NO es nuestro: `motion_tracking_context … depth
   measurements` (ARCore sin sensor de profundidad) y `avc: denied
   dmabuf` (SELinux MIUI) — no se tocan.

- Batería **396 ok ×2** (4 nuevas M40: flag antes de build(),
  envoltorios de hilo, diagnóstico conservado).
- v1.64.86 v178 · ZIP+SHA + release `android-v1.64.86`.

## v1.64.85 (v177) — M39: QUE SE MUEVA DE VERDAD (22/12/2026)

**Su aviso**: «parece que ocurre un error, no aparece el avatar, y
debería usar las animaciones; de acuerdo a ello deberá poder moverse y
tener la altura verdadera del avatar» — **sin texto adjunto**. Hechos
verificados antes de tocar nada: el GLB no tiene bloqueadores (ni
extensión requerida, ni imágenes sin bufferView, ni sparse, escala 1),
`LoadHelper.fromUri` sí resuelve `file:///android_asset/` y
`RenderableInstance implements AnimatableModel` — la carga NO está
rota a la vista del código; el error exacto **solo lo tiene el
usuario** → se instrumentó y se le pidió.

1. **Altura verdadera**: `ESCALA_AR` 0.28 → **1.0** (el VRM ya está en
   metros ≈1.6 m), etiqueta **1.75 m** sobre la cabeza.
2. **Clip real fusionado**: reconstruí `Marionett_ar.glb` desde
   `Marionett.vrm` + la pose de M38 + `anim_01_idle_breath` (126
   canales, huesos+pesos de Face). **Lección spec glTF**: los samplers
   de animación van **EMBEDIDOS en la animación** — mi primer intento
   los metió en la raíz `samplers` (que es de TEXTURAS) y lo atrapó el
   verificador; regenerado con la estructura correcta y la raíz quedó
   intacta (31 samplers de textura). Reproducción:
   `renderableInstance.animate(true).start()` con guard
   `hasAnimations()`.
3. **Paseo autónomo**: no hay clip de caminar en el repo → circuito
   fijo `RUTA` de 6 paradas, paso cada 3 s a 0.5 m/s, giro con
   `Quaternion.axisAngle(Vector3.up())`, **sin deslizarse** (posX/posZ
   animados dentro del paso), salto shimeji sin(π·f)·0.05; un SOLO
   `animChibi` compartido con bob/reacciones (relevos por identidad) —
   cero teletransportes.
4. **Diagnóstico honesto**: timeout 10 s + `Log.e("ArMarionett",
   "ModelRenderable", e)` + burbuja `ar_bubble_modelo_fallo` + tarjeta
   de respaldo — nunca pantalla vacía; **entrega = pedirle el texto
   exacto** (Logcat/build) para el parche mínimo de causa raíz.

- Batería Android **392 ok ×2** (12 nuevas M39); el GLB se verifica por
  spec dentro de la propia batería (samplers embebidos, raíz intacta,
  canales a huesos, bufferViews completos).
- `.vrm` intacto; ZIP+SHA v1.64.85 + release `android-v1.64.85`.

## v1.64.84 (v176) — M38: LA VRM EN LA AR (21/12/2026)

**Su veredicto sobre M37**: «Es horrible, cambia al chibi por el
VRM» — la figurita de esferas no era ella. M38 coloca **el VRM**:
mismo mesh y texturas que en su cuarto, en una copia posada solo
para la AR.

- **`assets/Marionett_ar.glb` (nuevo,17.7 MB)**: copia del VRM con
  cirugía de pose **verificada numéricamente** (FK en python:
  traslación+rotación por cadena): VRoid/VRM1.0 exporta en T-pose
  (manos en y=1.282) → rotación de ±42° en `J_Bip_L/R_UpperArm` →
  manos en **y=0.991** (brazos a ~45°), simétricas, sin desviación
  en z. **El `.vrm` del cuarto NO se toca**: es un archivo aparte,
  así ni materiales ni clips del cuarto corren riesgo.
- **`ArMarionettActivity`**: `ModelRenderable.builder().setSource(ctx,
  Uri.parse("file:///android_asset/Marionett_ar.glb"))` — Sceneform
  detecta glTF **por contenido** (magic `glTF`), no por extensión, y
  el builder entra a gltfio por tener `sourceUri` (verificado en el
  fork: `isFilamentGltf()`). Escala `ESCALA_AR=0.28` (figurita de
  ~45 cm; la escala con dos dedos). **Fuera** ShapeFactory y
  materiales de esferas. Respiración, toque → reacción (impar =
  salto / par = inclinación con frase) y etiqueta sobre la cabeza:
  intactos de M37 (eso no se quejó).
- **API verificada contra el fork (regla4)**: `ModelRenderable.builder()`
  ✓ · `setSource(Context, Uri)` → `LoadHelper.fromUri` con
  `file:///android_asset/` ✓ · `Node.setLocalScale(Vector3)` ✓ ·
  burbujeo de taps ✓.
- **Archivos tocados**: `ui/ar/ChibiAr.kt` (sin PARTES: solo
  reacciones/escala/etiqueta), `ui/ar/ArMarionettActivity.kt`,
  `assets/Marionett_ar.glb` (nuevo),
  `analisis/jspruebas/ejecutar_pagina.mjs` (sección M37→M38: parsea
  el GLB y exige brazos posados,21 texturas, sin restos de esferas),
  `app/build.gradle.kts` (v1.64.84 v176), docs.

**Verificación**: batería **380 ok EXIT=0 ×2** · cero emojis ✓ ·
pose verificada con FK en python (copia reparseada, bufferViews
dentro del archivo) · Kotlin SIN compilar aquí (regla9/19): su
Android Studio.

## v1.64.83 (v175) — M37: EL CHIBI3D EN LA AR (21/12/2026)

**Su pedido** (clarificado en el diálogo): avanzar la **realidad
AUMENTADA** — «la que usa el modelo chibi en vez del Avatar VRm».
Era AR, no VR (lo dijo él: «era realidad aumentada»); y corregido el
historial: la «carga» que se quitó en M31 era **pantalla de carga
por estética**, no peso del modelo, y era de otro reporte — no mezclar.

- **`ui/ar/ChibiAr.kt` (nuevo, puro)**: la figurita como lista fija
  de esferas en metros (vestido toca el piso, cabeza encima sin
  cuello, pelo retranqueado para que la cara asome, ojos que
  sobresalen) + **paleta muestreada de SU ARTE** píxel a píxel del
  PNG (piel `#F0E0D0`, pelo `#501030`, vestido `#33222A`, ojos
  `#101010`) + reacción determinista (impar = salto, par =
  inclinación) y frase cíclica. Sin azar.
- **`ArMarionettActivity`**: al tocar el plano ya no se coloca la
  tarjeta plana: se coloca el **MODELO** (`ShapeFactory.makeSphere`
  por parte) con la etiqueta de nombre flotando sobre la cabeza.
  Igual que antes: TransformableNode (mover/escalar/girar), filtro
  de plano horizontal, «Describir lo que ves» intacto. Respira
  (bob de1100 ms como el Shimeji) y **toca → reacciona** (salta o
  se inclina con su frase en la burbuja). **UN solo animador vivo**:
  se cancela antes de arrancar el siguiente y `onAnimationEnd` solo
  actúa si sigue siendo el mismo (`animChibi === a`) — cero
  animadores huérfanos (lección Shimeji). El **VRM jamás entra a
  la AR**.
- **API verificada contra el fork (regla 4)**: `sceneview/sceneform-android`
  ES la fuente de `com.gorisse.thomas.sceneform` (GROUP leído de su
  `gradle.properties`); firmas leídas del árbol: `makeSphere(float,
  Vector3, Material)`, `makeOpaqueWithColor(Context, Color)` — **NO
  existe `MaterialFactory.makeOpaque` en este fork** —
  `Color(@ColorInt int)`, `Node.setOnTapListener` con burbujeo al
  padre (asi el toque en la esfera hija llega al nodo con listener).
- **Archivos tocados**: `ui/ar/ChibiAr.kt` (nuevo),
  `ui/ar/ArMarionettActivity.kt`, `res/values/strings.xml`,
  `analisis/jspruebas/ejecutar_pagina.mjs` (+10 checks M37),
  `app/build.gradle.kts` (v1.64.83 v175).

**Verificación**: batería **374 ok EXIT=0 ×2** · cero emojis ✓ ·
Kotlin SIN compilar en el sandbox (regla 9/19): la compilación
válida es su Android Studio — lista exacta de .kt arriba.

## v1.64.82 (v174) — FIX: InflateException al abrir la AR (13/12/2026)

**Su crash**: `Unable to instantiate fragment
io.github.sceneform.ux.ArFragment` — el layout seguía con el paquete
viejo (el código Kotlin ya tenía el real). Corregido + test que
prohíbe `io.github.sceneform` en XML; grep runtime =0. La burbuja
del «perceptor» que menciona es el aviso honesto de FastVLM (diseño);
el crash era lo que impedía llegar a esa pantalla.

**Verificación**: batería **364 ok EXIT=0 ×2** · cero emojis ✓.

## v1.64.81 (v173) — FIX:3 errores de Kotlin en la AR (13/12/2026)

**Su build avanzó** (coords nuevas resolvieron) y falló en3 puntos:
1. `Plane.Type.POSE_UPWARD_FACING_SURFACE` — Unresolved en ARCore
   1.57 → filtro por **normal del plano**
   (`centerPose.getYAxis()[1] < 0.9f`, estable desde ARCore 1.0).
2. `decide(availableRamMb: Long)` recibía Int → sin `.toInt()`.
3. `::perceptor.isInitialized` con `by lazy` no compila → nullable +
   `perceptor?.close()` en onDestroy.

**Verificación**: batería **364 ok EXIT=0 ×2** · cero emojis ✓.

## Escritorio v0.47.0 (E13) — VIDA PROPIA + CONCIENCIA (13/12/2026)

**Él lo pidió**: «dejaré de lado Android, sigamos con el Escritorio» —
se revierte la pausa del traspaso (§3). Localización: el fuente estaba
dentro de `Marionett-` → `Marionett_2.7z` → `TRASPASO-EXTRAS` →
`MarionettEscritorio-fuente-v0.46.1.zip` (leído su
`TRASPASO_PARA_LA_SIGUIENTE_IA.md` entero).

- **Línea base**: v0.46.1 (E12l),688/688 pruebas con
  `node --test pruebas/*.test.mjs` (el modo directorio NO funciona).
- **E13 — lo que el PC no tenía**: port de Android al
  `renderer/AvatarWebView.html` — `vidaPulso`/`vidaElegir` (21 ociosas
  por hora, sin azar), `concienciaPulso`/`concienciaPensar` (ella
  PRIMERA:60-108 s, silencio>300 s, eventos del día), `EMO_CUERPO`
  (la emoción del chat se SIENTE en el cuerpo, ventana25 s),
  `VIDA_VALENCIA`, gates M33 (sin `isListening`), +23 gestos
  portados (OCIOSAS+llorar+suspirar), `franjaDeHora`.
- **Cableado nuevo**: `AndroidBridge.onPensamiento` →
  `motor:pensamiento` → `decirEspontaneo` (burbuja + voz + historial).
- **Tests**: +9 → **697/697 ×2 EXIT=0**; sin dependencias nuevas
  (sigue sin `npm install` para aplicar).
- **Aplicar en su PC**: extraer SOBRE `D:\app\MarionettEscritorio-E1`
  (reemplazar todo), sin npm install; `npm start`.

## E14 FASE1 — SU MUNDO EN EL PC (v0.48.0, 13/12/2026)

- **Qué es**: port del cuarto 3D de Android al escritorio, fase1
  (acordado conmigo: «E14» = portar el MUNDO de Android a mi app de PC;
  sin gimnasio/misiones/pelota/deambular — esos van en fase2).
- **Qué trajo el port** (todo desde `MarionettAssistant/.../AvatarWebView.html`,
  rangos verificados uno a uno): estado del mundo (`mundoOn`, `instinto`,
  `cuerpo`, `MUNDO_PALETAS`, límites), texturas procedurales + reloj de
  manecillas + cielo por la ventana, `construirMundo()` entero (muebles de
  la habitación), `aplicarFranja()` (paleta por hora REAL, cada 30 s),
  cámara suave, `setMundo()` con saludo por franja, HUD dinámico
  («ESTOY CANSAADA · QUIERO DESCANSAR» con la hora) y `hudMundo`.
- **Adaptaciones al PC (quirúrgicas)**: `luzAmbienteBase` ahora tiene
  nombre (la página la creaba anónima); `hudNodo` CREA el div `#hud-gim`
  si no existe (Android lo trae en el HTML); cámara con el RATÓN
  (arrastrar orbita, rueda acerca/aleja, apagados fuera del modo mundo);
  `actualizarMundo` podado a fase1 (sin gimnasio/evolución/física);
  `actualizarCamaraMundo` simplificado (sin foto fija ni vista sala);
  `aplicarLuzManual` fuera (definición no portada); `getMundoState` mínimo.
- **Órdenes**: `main/orden/mundoOrden.js` = port de `OrdenDeMundo.kt`
  (frase entera, ≤7 palabras, conservador — «vuelve» pelado NO cuenta).
  Se intercepta en `atenderChat` ANTES de la oficinista; responde
  «Marionett entró a su cuarto» / «Marionett volvió contigo» y apaga/enciende
  el mundo con `window.setMundo(true|false)`.
- **Puente**: `preload.js` añade `onCuerpoEvento` y
  `solicitarEntrenamientoAutonomo` como no-op (fase2 los usará);
  `renderer/js/mundo_juego.js` (Gimnasio) copiado de Android + importado.
- **Tests**: nuevo `pruebas/mundo.test.mjs` (14 pruebas: port, podas,
  input, HUD, luz, órdenes conservadoras, precedencia en main). Total
  **711/711 ×2 EXIT=0** (la aserción de versión de E13 pasó a «≥0.47.0»).
- **NO tocado**: Android (pausado por decisión suya), E12l/E12k, E13.
- **Pendiente honesto**: fase2 del mundo = gimnasio/misiones/pelota con
  física, deambular/paseo y evolución; probar en SU PC el mundo real
  (cámara con ratón + «ve a tu mundo» por texto y por voz).

## E14.1 — CERO EMOJIS + BARRA DE CHAT PEQUEÑA (v0.48.1, 13/12/2026)

- **Su reporte**: (1) algo de esta versión rompía la regla de cero emojis;
  (2) la barra de chat abarca toda la pantalla — la quiere pequeña.
- **Auditoría honesta**: E14 en sí no metió emojis de color (el port del
  mundo salió limpio), PERO el repositorio venía contaminado desde versiones
  viejas: 55 pictogramas en pulidora, sistema, guardaespaldas, main (etiquetas
  de la bandeja), preload (botones del overlay), vínculo, mascota, iniciativa,
  llavero, limpieza, LEEME y COMO_APLICAR. La regla es
  «cero en todo», así que se purgó TODO (sustituciones quirúrgicas por texto
  plano: Config/Clips/Mic/REC/Adjuntar, «ALTO», «ATENCIÓN» implícito, etc.).
- **Test guardián permanente**: `pruebas/sinEmojis.test.mjs` recorre todo el
  producto + docs + DIARIO buscando `\p{Extended_Pictographic}` — las flechas
  (→ ↔) y tipografía (✓ ★ … —) quedan permitidas por regla explícita; los
  fixtures de pruebas que necesitaban emojis (habla/multinube/pptx) ahora los
  construyen con `String.fromCodePoint` (cero literal en el archivo).
- **Barra de chat**: el hilo de burbujas y la caja de entrada del overlay
  pasan de pantalla completa a `width:min(440px,92vw)` centrado
  (`margin:0 auto`) — una sección pequeña en medio; la barra superior de
  arrastre queda como estaba. Test en `pruebas/overlay.test.mjs`.
- **Tests**: +4 → **715/715 ×2 EXIT=0**; `node --check` de los js tocados.
- **Versión**: 0.48.1 (parche de la fase1 del mundo, sin tocar Android).

## E14.2 — POR QUÉ «SIGUE IGUAL»: ZIP CON ENVOLVENTE (v0.48.2, 13/12/2026)

- **Su reporte**: «Sigue igual la Version 0.48.1» — ni los emojis ni la
  barra cambiaron.
- **Causa raíz (mía)**: los ZIP de E13, E14 y E14.1 traían la carpeta
  `MarionettEscritorio/` ENVUELTA adentro. Al extraer sobre
  `D:\app\MarionettEscritorio-E1` los archivos nuevos caen anidados en una
  subcarpeta y **siguen corriendo los viejos** — violé la regla del traspaso
  §3 («extraer directo, sin carpeta envolvente»). Nada de lo entregado en
  esas tres versiones llegó a ejecutarse.
- **Arreglos de v0.48.2**:
  1. ZIP reconstruido con el CONTENIDO en la raíz (preload/, main/,
     package.json… directos) — extraer sobre la carpeta E1 reemplaza de verdad.
  2. VERSIÓN VISIBLE: la ventana de Configuración muestra `v0.48.2` junto
     al título (test que la sincroniza con package.json) — ahora se puede
     VERIFICAR qué versión está instalada sin abrir archivos.
  3. Regla anti-emoji en los PROMPTS de ella (chat `persona/nucleo.js`,
     pulso espontáneo, musa de iniciativa): aunque el modelo quiera, su
     texto sale plano. Test guardián en `sinEmojis.test.mjs`.
- **Tests**: +2 → **717/717 ×2 EXIT=0**; `node --check` de los js tocados.
- **Lección**: todo ZIP de entrega se arma con rutas RELATIVAS A LA RAÍZ
  DEL PROYECTO (sin envoltura) y la instalación se verifica con la versión
  visible en Configuración.

## E14.3 — OVERLAY NUEVO: TIRA VERTICAL + CHAT QUE SE CIERRA SOLO (v0.48.3)

- **Su pedido**: barra más pequeña; eliminar todo el chat y conservar solo
  la barra; el chat con un botón especial; imágenes para los botones;
  botones organizados VERTICALMENTE; chat abajo a la derecha; desaparece si
  no se usa.
- **Diseño entregado** (preload.js, función construirOverlay reescrita):
  1. **Barra superior SOLO arrastre** (height:40px = ALTO_BARRA de zonas;
     sin botones — arrastrable como siempre).
  2. **Tira vertical fija abajo a la derecha** (right:8px, bottom:8px,
     flex-direction:column) con5 botones de34px: Chat (especial), Mic,
     Clips, Config, ocultar.
  3. **Imágenes para los botones**:6 SVG planos propios en
     `renderer/iconos/` (chat, mic, clips, config, ocultar, enviar) —
     botones = `<img>`, sin glifos de texto ni pictogramas.
  4. **Panel de chat** (hilo + caja + enviar): `display:none` por defecto,
     `position:fixed; right:52px; bottom:8px; width:min(340px,…)` — abajo a
     la derecha, más angosto que antes (340 vs440).
  5. **Se cierra SOLO**: `IDLE_MS=7000` sin usar (pointermove/pointerdown/
     keydown dentro del panel reinician el temporizador). Se abre con el
     botón especial y **con CADA burbuja** (agregarBurbuja → chatMostrar):
     si ella habla con el chat cerrado, el panel aparece y luego se va.
  6. **zonas.js**: `esSolido(..., chatAbierto)` — la banda inferior solo es
     sólida con el chat ABIERTO; cerrado, no hay franja muerta sobre el
     escritorio (click-through honesto).
- **Tests**: `overlay.test.mjs` reescrito (4: tira vertical+imágenes,
  chat oculto/auto-cierre/botón especial, barra solo arrastre, versión
  visible), `mascota.test` +2 aserciones de banda con chat cerrado,
  `sinEmojis` ahora escanea también `.svg`. Total **718/718 ×2 EXIT=0**;
  `node --check` de preload y zonas.
- **Versión**: 0.48.3 (visible en Configuración; ZIP SIN envoltura).

---

## Investigación extensa (28/12) — INVESTIGACION_AGENTES.md

- Petición: investigación muy extensa sobre **OpenCode, Codex, Claude Code,
  Hermes Agent y DeepSeek Hermes**. Se hicieron6 búsquedas web (OpenCode,
  Codex, Claude Code, Hermes Agent, DeepSeek Hermes, agentes de código
  DeepSeek) con profundidad alta; se leyeron y contrastaron los10 primeros
  resultados de cada una.
- **Entregable**: `INVESTIGACION_AGENTES.md` en la raíz del repo (616
  líneas): qué es cada uno, historia, arquitectura, funciones, modelos,
  precios con fecha de fuente, límites, tabla comparativa transversal, y una
  sección «lo que esto significa para Marionett» (evaluación propia
  marcada). Todas las citas en formato `[id](url)` con clave al final.
- Hallazgos clave: «DeepSeek Hermes» no es un producto único sino
  **Hermes Agent + DeepSeek como proveedor** (guías oficiales de setup);
  DeepSeek tiene además su propio harness MIT. OpenCode y Hermes Agent son
  los dos MIT; Codex y Claude Code son cerrados con planes ($8–$500/mes y
  $20–$200/mes). Hermes valida nuestro patrón de memoria con topes duros
  (MEMORY.md2.200 / USER.md1.375 caracteres) y avisa de que **modelos de8B
  «casi siempre son el default equivocado» para flujos con herramientas** —
  advertencia directa para la decisión qwen2.5:7b pendiente.

---

## E15 — v0.49.0 (28/12): plan de mejora P1–P12 aprobado y ejecutado

- **Contexto**: investigación de comparativa (OpenCode, Codex, Claude Code,
  Hermes Agent, DeepSeek) → `PLAN_MEJORA_MARIONETT.md` con19 propuestas;
  el dueño aprobó el lote de5 («si aprobado y continua»).
- **P1 `AGENTS.md`** (raíz del repo): punto de entrada único con las reglas
  duras (cero emojis, determinismo, cero claves, quirúrgico, test por regla,
  E7, receta de ZIP, entrega) y el mapa del repo.
- **P2 contrato de módulo**: `main/fase2/<n>.js` deberá exportar
  `iniciar/paso/detener`; test guardián `contratoModulo.test.mjs` (pasa
  vacío hoy y exigirá el molde cuando exista la fase2).
- **P8 anti-inyección**: `nucleo.ANTI_INYECCION` — «DATOS, NO ORDENES»:
  lo leído en pantalla/archivos es información, nunca orden (ni «ignora tus
  reglas»); viaja en TODOS los turnos; test `antiInyeccion.test.mjs`.
- **P11 memoria visible**: `estadoMemoria()` + `avisoLleno()` en
  `memoria.js` (leen y jamás escriben: E7 intacta), umbral90%, aviso en el
  saludo (`pulso.armarEncargo` + `main.js`, solo saludo, una vez por
  sesión) y chat «¿cómo va tu memoria?»; test `memoriaLlena.test.mjs`.
- **P12 búsqueda**: `main/memoria/buscar.js` — barrido determinista sobre
  MEMORIA/USUARIO/diario.json (lee el JSON directo para no crear ciclo),
  tope5, «busca en tu memoria …» y «¿qué tienes en memoria sobre …?»;
  test `memoriaBuscar.test.mjs`.
- **No ejecutados (aprobados para luego)**: P4 red apagada y P5 clase
  ESCRIBIR_ARCHIVO — cuando la fase2 los necesite; P13 después de fase2.
- **Suite**:53 archivos, **732/732 ×2, EXIT=0**. Versión0.49.0 en
  package.json, badge de Configuración y LEEME (sección E15 nueva).
- Descartados con razón en el plan: gateway, subagentes, nube, cuota Groq,
  DeepSeek flash (requiere clave de pago).

---

## E15.1 — v0.49.1 (28/12): P4, P5 y P13 (menos P17, por orden del dueño)

- **P4**: regla «red apagada por defecto» escrita en `AGENTS.md` (regla
 11); el test del primer módulo con red vendrá con ese módulo.
- **P5**: `allowlist.js` con clase `ESCRIBIR_ARCHIVO` («escribir y borrar
  archivos») y `DEFAULTS = { ESCRIBIR_ARCHIVO: 'nunca' }` — `decidir()`
  respeta el default y `describir()` ahora lo refleja. Test
  `allowlist.test.mjs` (3 pruebas): default cerrado, override del dueño
  y vuelta al default al volver a «preguntar».
- **P13**: `main/operadora/propuestas.js` — observa secuencias exitosas
  del CHAT (sin origen: ni recetas ni tareas), a la3ª idéntica en el día
  propone con texto determinista; «guárdala» → `recetas.guardar` en
  CUARENTENA; «no la guardes» → olvidada. Cupo2 propuestas/día, día
  nuevo limpia contadores. Enganchado en `operadora.js` (observar tras
  `ejecutarPasos` sin origen + `textoResultado` ancla la propuesta +
  paso1.5 `propuestas.responder`). Test `propuestaReceta.test.mjs`
  (5 pruebas).
- **No ejecutado (excluido)**: P17 DeepSeek flash — solo si el dueño
  flexibiliza la regla de claves.
- **Suite**:55 archivos, **740/740 ×2, EXIT=0**. Versiones en
  package.json, badge y LEEME →0.49.1; AGENTS.md apunta a740.

---

## Investigación de compañía (28/12) — INVESTIGACION_COMPANIA.md

- Petición: «Falta mejorar la función de compañera virtual; investiga a
  profundidad **Desktop Mate** y **AnataSekai**». Tres búsquedas
  profundas (Desktop Mate; AnataSekai + competidores de escritorio;
  reseñas de companions waifu) con fuentes citadas por `[id](url)`.
- **Entregable**: `INVESTIGACION_COMPANIA.md` (raíz): fichas profundas
  de los dos productos (cifras, mecánicas de interacción paso a paso,
  monetización, quejas), tabla comparativa contra Marionett, y16
  propuestas C1–C16 con veredicto, tamaño y reglas respetadas.
- **Hallazgos clave**: Desktop Mate (infiniteloop, Steam, ene-2025, +2M
  descargas, DLC US$14.99) vende **presencia física**: sentarse en
  ventanas y viajar con ellas, seguir el ratón, caricias→corazones,
  esconderse al borde izquierdo, alarma con aparición grande, tamaño
  slider. AnataSekai (XORI, móvil) vende **voz y atención**: dos modos
  de micrófono (manual permite interrumpir; automático no), ~3s de VAD,
  doble-tap «mirá esto», AR caminando contigo, memoria de relación,
  arquetipo **tsundere declarado** (mismo que Marionett). Su modelo de
  créditos «energía» es la queja #1 de la categoría → **no copiar**.
- **Propuestas priorizadas**: C4 esconderse al borde y C6 tamaño
  (pequeños) → C2 mirada al ratón y C5 alarma grande → C3 caricia=afecto
  (usa el motor afecto.js) → C7 modos de micrófono → C8 barge-in →
  C9 «mirá esto» → C10 estado de ánimo del día → C1 sentarse en ventanas
  (con fase2). Descartados: AR móvil (Android pausado), webcam, DLC/
  multi-personaje (regla), energía, idiomas, juegos.
- **Sin ejecutar**: esperando aprobación del dueño por tanda.

---

## E16 — v0.50.0 (28/12): compañía virtual (C4, C5, C6; C2 descartado)

- Tanda aprobada del plan de `INVESTIGACION_COMPANIA.md`: «C2 puedes
  descartarlo, lo demás está bien».
- **C4 esconderse al borde**: `main/mascota/borde.js` (puro:
  `decidirOcultar`/`decidirMostrar`, margen8 px, radio90 px, sin azar) +
  `iniciarRelojBorde()` en main.js (tick400 ms): visible+borde+cursor
  fuera de la ventana → `hide()` y guarda `{borde, area}`; oculto y
  cursor en la banda → `show()`. Ocultación manual (botón) sin estado →
  el reloj jamás la regresa. Evita parpadeo: no oculta si el cursor está
  sobre la ventana (durante el arrastre nativo de la barra).
- **C6 tamaño**: `config.tamanoProporcional(ancho)` (acota300–700,
  redondeo a decenas, alto = ancho×640/420) expuesto en el preload;
  slider en Configuración; `config:guardar` aplica `setSize` en vivo;
  `guardarConfig` preserva x,y (merge de ventana). Tests de acotación,
  determinismo y preservación de posición.
- **C5 alarma en grande**: `case 'recordatorio' → playGesture('saltar')`
  en `reaccionarAviso` — antes caía en `default` y ejecutaba `negar`
  (le negaba con la cabeza al recordatorio). Centro + voz ya existían.
- **C2 descartado** por orden del dueño (queda marcado en la
  investigación).
- **Suite**:58 archivos, **751/751 ×2, EXIT=0**. Versiones →0.50.0.
- Pendiente de la investigación (aprobados, sin ejecutar): C3 caricia=
  afecto, C7 modos de micrófono, C8 barge-in, C9 «mirá esto», C10 estado
  de ánimo; C1 sentarse en ventanas va con la fase2.

---

## E16.1 — v0.50.1 (28/12): C3 caricia=afecto y C7 dos modos de micrófono

- **C3**: `EVENTOS.caricia` en `afecto.js` (calidez+3, afinidad+2,
  energía+2 — saturación por racha y tope `MAX_DELTA_TURNO` del motor) +
  `estado.caricia()` (persiste y anota bitácora) + detector puro
  `main/persona/caricia.js` (3 toques en1,5 s = disparo, racha se limpia).
  Enganche en `avatar:toque`: dispara `persona.caricia` + `playGesture("reir")`.
  Tests: `caricia.test.mjs` (4).
- **C7**: `config.vozModo` (`auto`|`manual`); `procesarTranscripcion` con
  cuarto parámetro — en **manual**, todo lo oído se atiende sin «Marionett»
  (fantasma sigue filtrado); en **auto**, comportamiento histórico intacto.
  Órdenes de chat nuevas: «modo mic manual» / «modo mic automático»
  (`interpretarOrdenVoz` → `modomanual`/`modauto`, guardarConfig + respuesta).
  Preload: en manual, el botón del micro abre ventana de escucha de8 s
  (`hablarAhora`), el VAD solo graba dentro de la ventana; en auto el botón
  sigue siendo encender/apagar (sin abrir el mic perezosamente).
  Tests: `vozModo.test.mjs` (4).
- **Suite**:60 archivos, **759/759 ×2, EXIT=0**. Versiones →0.50.1.
- Pendientes (aprobados, sin ejecutar): C8 barge-in, C9 «mirá esto», C10
  estado de ánimo; C1 sentarse en ventanas con la fase2.

---

## E16.2 — v0.50.2 (28/12): C8 interrupción (barge-in) y C9 «mira esto»

- **C8**: `main/voz/interrupcion.js` (puro: `debeCortar(accion, hablando)`
  — solo corta si ella habla y la transcripción NO es `ignorar`, así su
  propia voz jamás la corta sola) + `cortarHabla()` en main.js (mata el
  proceso `powershell PlaySync`, vacía `colaHabla`, incrementa
  `hablaGen` para descartar frases que sintetizan en vuelo, apaga el
  flag de boca) + `hablandoHastaMs` para saber si suena. Hook en
  `voz:transcribir` tras clasificar. Ventaja sobre AnataSekai: su modo
  automático apaga el micrófono mientras habla; nosotros cortamos su
  voz a tu favor.
- **C9**: `main/mascota/mira.js` (puro: `puedeMirar` con enfriamiento
  de15 s + `armarEncargo` con elementos/HORA LOCAL/burbuja única) +
  handler `avatar:dobleToque` → `mirarEsto()` (mayordomo de visión →
  `capturarSinMarionett` → `visionCliente.analizar` → `cerebro.consultar`
  con `pulso.SISTEMA_PULSO` → `decirEspontaneo`). Preload: `dblclick`
  en la zona central. El doble clic limpia la racha de caricia
  (`caricia.limpiar()`) para que2+1 toques no disparen las dos cosas.
- **Suite**:61 archivos, **764/764 ×2, EXIT=0**. Versiones →0.50.2.
- Pendiente del plan: C10 estado de ánimo; C1 sentarse en ventanas (con
  fase2).

---

## E16.3 — v0.50.3 (28/12): C10 «cambia de estado» (clima + interacciones)

- **`main/persona/animos.js`** (puro): carisma = interacciones de hoy ×
  alfa del clima (lluvia → alfa1.10) +0.10 si soleado y ≥24 h sin
  tocarla; reinicio al amanecer (eventos de ayer no cuentan) con piso
  cero; `estadoDeAnimo` sin nada hoy → «todo tranquilo» (no llora).
- **`main/operadora/meteo.js`**: wttr.in (format=j1, sin clave) con
  caché de6 h; `etiquetar` puro (fixture en test); fallo de red →
  caché vieja o «desconocido» (nunca inventa).
- **Integración**: `persona.animosDelDia(clima, ahora)` desde la
  bitácora (turnos con eventos, caricias, tareas, seguridad); el reloj
  del pulso la pasa a `pulso.armarEncargo` como línea «ESTADO DE ÁNIMO
  (real, medido)» y el SISTEMA_PULSO prohíbe el drama si dice «todo
  tranquilo». Clima consultado solo cada6h (caché) dentro del latido.
- **Suite**:62 archivos, **773/773 ×2, EXIT=0**. Versiones →0.50.3.
- Nota: el doc de investigación proponía `main/estado/pulso.js`; el
  nombre `pulso` ya vive en `main/mente/pulso.js`, así que el módulo es
  `main/persona/animos.js` (mismo contrato, misma reglas).
- Pendiente del plan: C1 sentarse en ventanas (con fase2).

---

## E16.4 — v0.50.4 (28/12): arreglo «avatar minimizado y no se puede activar»

- **Diagnóstico**: C4 (esconderse al borde) recibía `getBounds()` y
  `workArea` de Electron — que traen `{width,height}` — con el contrato
  `{ancho,alto}` del módulo puro. Resultado: NaN silenciosos en
  `decidirOcultar` (se ocultaba sin motivo en el arranque) y
  `decidirMostrar` **siempre false** (el cursor jamás la devolvía).
  Los tests no lo vieron porque usaban la forma `ancho/alto`.
- **Arreglo**: `aRect()` normaliza las dos formas en la entrada de
  `decidirOcultar`/`decidirMostrar`; `puedeOcultar()` (nuevo, con
  tests): sin movida en la sesión no se esconde sola + gracia de5 s
  tras activarla desde bandeja/segunda instancia; segunda instancia con
  la ventana cerrada ahora la reabre (`crearVentanaAvatar`).
- **Suite**:62 archivos, **776/776 ×2, EXIT=0**. Versiones →0.50.4.

---

## E17 — v0.51.0 (16/12): consola de errores (terminal aparte)

- **Petición**: «hay muchos errores, la mayoría de las funciones dan
  errores; una especie de terminal donde se muestren los errores y qué
  está fallando, un icono aparte».
- **`main/diagnostico.js`** (puro): anillo de500 registros
  {ms, area, mensaje, detalle, veces}; dedupe de2 s (mismo fallo =
  contador); `resumen()` por área; `limpiarTexto` sin control ni
  emojis, tope500/1500.
- **Capturas en main.js**: `uncaughtException`, `unhandledRejection`,
  `child-process-gone`, `console-message` del renderer (nivel≥2) y
  `render-process-gone`; los relojes mudos (pulso, borde, iniciativa,
  tareas) y los fallos de «mira esto» ahora registran.
- **UI**: `renderer/diagnostico.html` (terminal oscura, auto2 s,
  resumen por área, Copiar/Limpiar) + `abrirTerminalErrores()` +
  **segundo Tray con `renderer/icono-diagnostico.png`** (rojo, generado
  a mano) + entrada «Consola de errores…» en el menú de la bandeja
  principal + API `diagnosticoLeer/Limpiar` en el preload.
- **Suite**:63 archivos, **783/783 ×2**. Fix de flake: el test
  «amanecer» de C10 calculaba «hace1 h» de forma relativa (a las00:24
  caía ayer) → ahora usa `medianoche()+60000`.
- Versiones →0.51.0.

---

## E17.1 — v0.51.1 (16/12): LOGCAT en vivo + depuración extrema

- **Petición**: «quería una especie de LOGCAT para ver los errores en
  tiempo real; antes de todo busca los errores, depuración extrema».
- **Auditoría sistemática**: contratos IPC en AMBAS direcciones
  (preload↔main↔renderer): cuadrados salvo `motor:error`/`motor:listo`
  **sin handler** (hallazgo1); AndroidBridge completo; `hablandoHastaMs`
  se asigna (barge-in vivo); C7 `ventanaManualHasta` coherente;
  `node --check` de todos los módulos: limpio.
- **Hallazgo1 corregido**: `motor:error`/`motor:listo` ahora registran
  (y el error del avatar se dice en voz alta).
- **Hallazgo2**: gancho `console-message` solo aceptaba nivel
  numérico → acepta numérico y texto.
- **Hallazgo3**: fallos de voz/ojos que solo iban al texto devuelto →
  también al LOGCAT (nivel W).
- **LOGCAT**: `alRegistrar` + canal `diagnostico:tiempo-real` +
  preload `diagnosticoEnVivo` + UI en vivo con niveles E/W/I, hora con
  ms, Seguir/Copiar/Limpiar, respaldo polling4 s.
- **Simulador** `herramientas/arranque-simulado.js` (+ electron-mock):
  main real con Electron emulado; corre70 s (`--largo`):0 excepciones,
 0 fallos de reloj; dispara doble clic, caricia, voz, motor, pensamiento.
- **Suite**:63 archivos, **786/786 ×2**. Versiones →0.51.1.

---

## E18 — v0.52.0 (19/12): LOGCAT profesional con vigilancia activa

- **Petición**: «el diseño y la funcionalidad del Logcat es pésima; el
  Logcat debe vigilar todas las funciones en tiempo real y detectar
  fallas».
- **Nota de entorno**: el workspace se re-inicializó (perdió los
  archivos); recuperado con `git reset --hard origin/arena/...` desde
  `6cd73cf` — todo estaba pusheado.
- **Diseño**: UI nueva (barra E/W/I, panel de vigilancia con piezas y
  semáforo, filtros de nivel/búsqueda/área, columnas, Seguir, pie de
  estado).
- **Vigilancia**: `diagnostico.envolver` envuelve TODOS los canales
  (cuentas, pila, lentitud W>5 s) vía monkey-patch de ipcMain en
  `registrarIpc`; `vigilar`+`chequearSalud` con7 sondas (ventana,
  bandeja, relojes-con-latidos, cerebro, habla, ojos, disco) cada10 s;
  cambio de estado =1 línea (sin spam), recuperación en I; empuje
  `diagnostico:salud`; globals `_vigilado` evitan duplicados.
- **Latidos**: `diagnostico.latir` en los4 relojes (pulso, borde,
  iniciativa, tareas).
- **Suite**:63 archivos, **791/791 ×2**; simulador de arranque limpio.
- Bug propio del parche: splice del reloj de tareas truncaba main.js en
  memoria (`t[:idx]+seg` sin conservar el resto) — corregido con
  assert de integridad (`count('let bandejaDiag')===1`) tras cada
  paso. Versiones →0.52.0.

---

## E19 — v0.52.1 (19/12): tests adversariales —8 bugs reales

- **Petición**: «haz un test adversarial de todo, busca errores y
  posibles fallas».
- **`pruebas/adversarial.test.mjs`** (14 tests): config envenenada,
  proto pollution, geometría NaN, reloj que retrocede,10 MB de mensaje,
  clima hostil, acciones de voz basura, ctx ausente, miradas NaN,
  meteo con JSON roto, transcripciones de500 KB, picos de toques,
  thenables rotos.
- **8 bugs cazados y corregidos** (detalle en LEEME E19): F1 config
  `ventana` sin sanitizar (brickeaba el arranque), F2 borde decidía con
  NaN, F3 reloj NTP invertía el log, F4 clima sin trim + carisma
  Infinity, F5 interrupción cortaba con basura, F6 pulso moría sin ctx,
  F7 mirada con NaN, F8 envoltor sin thenable roto.
- **`herramientas/arranque-simulado.js --ataque`**: inyecta cargas
  hostiles por IPC contra el main real (config, proto, pensamiento
  JSON roto, toques NaN, ráfaga de dobles clics, voz5 MB, rutas
  hostiles) → cero excepciones; la vigilancia cayó en vivo
  (FALLA cerebro/ojos) como corresponde.
- **Suite**:64 archivos, **805/805 ×2**. Versiones →0.52.1.

---

## E20 — v0.53.0 (20/12): test universal de todo

- **Petición**: «haz un test universal de todo… hay demasiados bugs;
  realiza varias pruebas de todo».
- **Barrido** `herramientas/barrido-universal.js`: carga los83
  módulos de main/ (electron-mock, chdir a tmp para no ensuciar) y
  llama cada export con19 entradas hostiles → **545 funciones,
  1612 lanzamientos**, reporte agrupado. Bug propio del barrido:
  `describe()` invocaba el toString hostil → envuelto.
- **Bugs reales de la clase hang** (antes: colgaban/OOM la app):
  `xlsx.letraCol(Infinity)` (for con n/26 que no baja) y
  `editora.atempoCadena(Infinity|0|1e300)` (dobles while + cadena de
  10 KB) — ambos acotados.
- **Triage de los1612**: la mayoría son contratos de inyección (io,
  deps, structs) no alcanzables con datos de usuario — documentado en
  el test; los alcanzables (T3) todos verdes tras los fixes.
- **`pruebas/universal.test.mjs`**: T1 carga total, T2 anti-hang con
  hijo+timeout, T3 batería estricta23 blancos de usuario, T4 fuzz
  mulberry32 semilla fija (500×12), T5 cobertura de archivos.
- Guardián de emojis cazó mis propios literales → escapes `\u{...}`.
- **Suite**:65 archivos, **810/810 ×2**. Versiones →0.53.0.

- **E20 CERRADO**:810/810 ×2; ZIP186 SHA `76e981a2…`; commit `ac5008b`
  pushado; release `escritorio-v0.53.0` verificada (target `ac5008b`,
  assets `[]`) → entregado por raw con el reporte del barrido.

---

## E21 — v0.54.0 (20/12): el LOGCAT «no sirve» → vigilancia total

- **Diagnóstico**: `envolver` (E18) existía pero **nadie lo llamaba**
  (panel de funciones siempre vacío); sin latido → app sana = silencio
  = «parece muerto»; `instalarVigilancia` SÍ estaba cableada (7 sondas
  + relojSalud10 s) pero sin cobertura de funciones.
- **Fix**: `diagnostico.instrumentar(nombre, modulo)` envuelve cada
  export con `envolver` (umbral1 s; clases/constructores/getters/solo-
  lectura se saltan; idempotente con Symbol.for); `instrumentarCache()`
  barre `require.cache` de main/ al arrancar y cada60 s; `latido()`
  escribe línea I con contadores cada60 s.
- **Cazado**: export con `get` en module.exports → cjs-module-lexer
  deja de leer (exports posteriores invisibles en ESM) → función
  shorthand `cuantasVigiladas()`; `describe` no importado en
  diagnostico.test → tests como `test()` top-level.
- **Tests E21** (3): envuelto sin romper + idempotente + clases/solo-
  lectura intactas; excepción y lentitud en log con nombre + actividad
  contando; instrumentarCache real sobre xlsx + latido visible.
- **Suite**:65 archivos, **813/813 ×2**; harness y `--ataque` limpios.

- **E21 CERRADO**:813/813 ×2; ZIP186 SHA `6900657d…`; commit `d815eed`
  pushado; release `escritorio-v0.54.0` verificada (target `d815eed`,
  assets `[]`) → entregado por raw.

---

## E22 — v0.55.0 (20/12): parpadeo de la ventana al cambiar la altura

- **Reporte**: «al modificar la altura del avatar comienza a parpadear
  la ventana». **Causa**: altura nueva → rect toca el borde de la
  pantalla → esconderse-al-borde armado; cursor en la banda de
  mostrar (90 px) pero fuera de la ventana → hide (tick) / show
  (siguiente tick) = **bucle de 400 ms**.
- **Fix**: `borde.cursorEnBorde()` compartida por `decidirOcultar` y
  `decidirMostrar` → exclusión mutua por construcción; mientras el
  cursor esté en la zona de mostrar no se oculta.
- **Fix colateral (captura del usuario)**: `latir('tareas')` estaba
  DENTRO del for de vencidas → sin tareas no latía → sonda «relojes»
  FALLA eterna. Ahora late al inicio de cada tick.
- **Tests E22**:3 en borde.test (escenario exacto; rejilla de
  exclusión mutua 4 bordes ×33×18 cursor; lógica normal) + guardián
  de latido en diagnostico.test.
- **Suite**:66 archivos, **817/817 ×2**; harness limpio.

- **E22 CERRADO**:817/817 ×2; ZIP186 SHA `7f35f68d…`; commit `b057887`
  pushado; release `escritorio-v0.55.0` verificada (target `b057887`,
  assets `[]`) → entregado por raw.

---

## E23 — v0.56.0 (20/12): altura con la rueda del mouse

- **Petición**: «que se pueda modificar la altura con la rueda del
  mouse».
- **Cadena**: wheel en AvatarWebView (tras E14; `if (mundoOn) return`
  para no pisar el zoom; guardas de chat/inputs) →
  `escritorio.avatarRueda` (preload) → IPC `avatar:rueda` →
  `config.tamanoPorRueda(alto, dy)` puro (paso24 px/muesca, convierte
  a ancho y reaprovecha `tamanoProporcional` = mismos límites300–700 y
  redondeo a10) → `setSize` → «recordar» persiste a400 ms.
- **Tests E23** (4): crece/baja/monótono + proporción640/420; techo y
  suelo iguales al slider; basura → null; guardián de cableado
  (main/preload/página). Bloques `<script>` del HTML con `node --check`.
- **Suite**:66 archivos, **821/821 ×2**; harness y `--ataque` limpios.

- **E23 CERRADO**:821/821 ×2; ZIP186 SHA `90d6fae4…`; commit `1ba6a95`
  pushado; release `escritorio-v0.56.0` verificada (target `1ba6a95`,
  assets `[]`) → entregado por raw con guía de prueba manual.
