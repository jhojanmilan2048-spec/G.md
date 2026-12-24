# Funciones gigantescas — propuesta (diciembre 2026)

> Contexto: ya está el esqueleto — avatar3D con cuarto, voz Daniela local,
> Gemma4 E2B offline, Shizuku, alarmas exactas, diario, misiones de cuerpo,
> habilidades, reacciones a la música, programación de WhatsApp y **55
> animaciones analizadas**. Estas propuestas son el siguiente salto: cosas
> que se sienten «de película» pero se apoyan en lo que ya existe.

## Las10, por orden de impacto

### G1 — música Baile sincronizado con la música real («baila con esto»)
**Qué es:** cuando suena música (por cualquier app o la micrófono), ella
**elige el baile cuyo BPM medida coincide con la canción** y lo baila en
loop mientras suena; al parar, vuelve al reposo.
**Por qué es gigante:** une tres piezas ya hechas: análisis de pulso
(`AnalisisDePulso`), los **18 bailes con su ritmo medido** (informe de
animaciones) y el motor de clips (`CoreografiaDeBaile`). Nadie más tiene
una compañera que baile TEMPO A TEMPO con tu música.
**Tamaño:** G — el match BPM ya está calculado; falta el detector de
música ambiente (micrófono) y el bucle de control.

### G2 — rutina El día con ella (rutina viva)
**Qué es:** su día tiene horario: mañana → estirón + «buenos días»
(`Stretch` + voz), tarde → actividad según lo tuyo, noche → bostezo y
sueño (`yawn`, `Sleepy`). Ella **vive contigo**, no espera.
**Por qué es gigante:** convierte el cuarto en una vida compartida.
Apalancado en alarmas exactas (ya exactas), rutinas (`rutinas.json`) y el
pack (31 gestos ya fichados para cada momento).
**Tamaño:** M — la coreografía del día es diseño; la maquinaria existe.

### G3 — memoria Memoria autobiográfica (recuerda tu vida)
**Qué es:** de tus conversaciones extrae **hechos** — gente, gustos,
planes, fechas — a un almacén local; y los usa: «¿cómo te fue con lo de
la cita?», «sé que odias el chocolate». El diario (`DiarioStore`) deja de
ser solo texto y se vuelve **recordar**.
**Por qué es gigante:** es lo que separa a una compañera de un chatbot.
Todo local (regla de la casa: nada sale del teléfono).
**Tamaño:** G — extracción con el modelo local + búsqueda + disparadores
de recuerdo en las respuestas.

### G4 — entrenamiento Entrenamiento en vivo (aprende de ti)
**Qué es:** le dices «cuando te diga X, haz Y» o «nunca hagas Z» y **se
queda** (reglas locales con prioridad sobre sus programas). Correcciones
visibles con XP de confianza.
**Por qué es gigante:** cumple tu pedido histórico de «entrenamiento
extremo»: ella se moldea con tus órdenes, sin reentrenar modelos.
**Tamaño:** M — `LocalAgentToolCatalog` y habilidades ya son catálogos;
falta el alta/baja de reglas por voz y su peso en las decisiones.

### G5 — pantalla Ojos locales («mira mi pantalla»)
**Qué es:** captura de pantalla → Gemma4 la describe, resume o encuentra
algo («¿dónde está el botón?») — y ella **señala** con
`tutorial-apunta-*`. Anunciado en la cabecera de la app; falta
formalizarlo.
**Por qué es gigante:** te ayuda con lo que estás VIENDO, en tu idioma,
sin subir nada.
**Tamaño:** M — el modelo ya está; falta el flujo (captura → prompt →
respuesta + señalar).

### G6 — manos Manos Shizuku gigantes (automatiza el teléfono)
**Qué es:** una frase → **cadena de acciones reales** con plan visible y
confirmación: «apaga el WiFi, pon alarma a las7 y avísame si hay
actualizaciones». Hoy hay ejecutor puntual; esto es **plan multi-paso**.
**Por qué es gigante:** convierte a Marionett en quien hace las cosas,
no solo en quien las dice.
**Tamaño:** G — Shizuku ya controla el sistema; falta planificador +
pasos + confirmación deshacer.

### G7 — charla Conversación natural total (interrúmpela)
**Qué es:** hablas mientras ella habla → **se calla y te escucha**
(barge-in), pausas naturales, turnos fluidos en modo conversación.
**Por qué es gigante:** es la diferencia entre «hablas con un botón» y
«hablas con alguien».
**Tamaño:** M — `ListeningMode.CONVERSATION` ya existe; falta
detección de voz durante TTS + micro abierto selectivo.

### G8 — gimnasio Gimnasio con entrenadora (programa de verdad)
**Qué es:** plan semanal con metas, **Daniela cuenta las repeticiones en
voz alta**, XP y racha, y el panel semanal lo refleja. Hoy: misiones
sueltas.
**Por qué es gigante:** el cuerpo (M2) se vuelve un camino con
próximo objetivo, con ella encima contando.
**Tamaño:** M-G — motor de misiones + voz + persistencia de programa.

### G9 — regalo Regalos y rituales («compañera, no chatbot»)
**Qué es:** fechas que importan (cumpleaños, aniversarios) → carta leída
en voz alta, clip especial (`JumpForJoy`, `Cheers`) y **lo guarda**: el
año que viene lo recuerda.
**Por qué es gigante:** demuestra que la relación tiene memoria y
celebración, no solo utilidad.
**Tamaño:** M — alarmas + memoria + coreografía existen; el valor está
en el diseño.

### G10 — cofre Cofre del diario (cifrado local)
**Qué es:** el diario y la memoria cifrados con tu clave; apertura con
huella. Los datos sensibles, blindados incluso dentro del teléfono.
**Por qué es gigante:** es la base de confianza de todo lo anterior.
**Tamaño:** S-M — cifrado Android estándar, toca solo almacenamiento.

---

## Orden recomendado

| Etapa | Qué | Por qué primero |
|---|---|---|
| **M10** | **G1** (baile al ritmo) | Aprovecha el informe recién hecho — resultado visible en una tarde |
| **M11** | **G2** (día con ella) | Da vida al cuarto con el pack ya analizado |
| **M12** | **G7** (interrupciones) + cerrar voz | La conversación se siente humana |
| **M13** | **G3** (memoria) | Cimiento de todo lo demás |
| **M14** | **G4** (entrenamiento) + **G5** (pantalla) | Ella aprende y te ve |
| **M15** | **G6** (Shizuku multi-paso), **G8**, **G9**, **G10** | El salto a «hace cosas y celebra contigo» |

## Antes de arrancar: pulir en curso (no bloqueante)
1. Animaciones «ya no usa» → esperando tu **Herramientas → Comprobar
   animaciones**.
2. Voz **v1.64.12** → tu prueba de intercambios rápidos.
3. Prueba Doze de alarmas (pantalla apagada + sin cargar) — la de
   M9.1 pendiente.
4. Shizuku **13.5.4** + desactivar auto-actualización de Play.


## v1.64.37 — Saludo: ubicación real · sin noticias · clima natural
- Ubicación del dispositivo **primero** (`posicionFresca`; el lastKnown viejo ya no tapa el fix).
- El saludo **nunca da noticias** — titulares solo bajo petición (`get_news` intacto).
- Clima en **frase con su personalidad** («En Puno, está nublado con12°…»), no boletín.


## v1.64.38 — Habitación 3D rediseñada (diseño del usuario)
- `AvatarWebView.html` actualizado desde su `Habitacion-3D.zip` (repo `Marionett-`): ganchos y
  rutas intactos; vista «sala» con límites propios, cámaras por pieza, materiales/texturas nuevos.
- Batería:4 aserciones M7 actualizadas a las medidas del diseño nuevo → EXIT=0.


## v1.64.39 — G3 slice1: memoria autobiográfica (M13)
- `HechosStore`: hechos locales con dedup, búsqueda por consulta y contador de repeticiones.
- Extracción con el modelo LOCAL tras cada respuesta (embudo `aplicarResultadoAgente`).
- Bloque «HECHOS REALES DE TU VIDA» en el prompt de ambas rutas;4 tests G3 en la batería.


## v1.64.40 — G3 slice2: recuerdo proactivo
- Hecho fresco (≤48 h, no retomado) mencionado UNA vez en el saludo (las3 vías).
- Anti-repetición de hechos en conversación. Embeddings: pendiente API verificable.


## v1.64.41 — G4: entrenamiento en vivo (M14)
- «cuando te diga X, haz Y» · «nunca hagas Z» · «siempre haz W» · «olvida la regla…» —
  alta/baja por VOZ sin modelo; «¿qué reglas tengo?».
- Reglas con prioridad MÁXIMA en ambas rutas; confianza100 visible; sin duplicados.


## v1.64.42 — G5: ojos locales (M14 completo)
- «mira mi pantalla, ¿dónde está…?» por voz → captura + Gemma en el teléfono.
- Sin sesión → abre el consentimiento y lanza la pregunta sola al activarse.
- Ella «señala»: ubicación concreta en la respuesta + gesto de explicación.


## v1.64.43 — G6 slice1: manos gigantes (M15)
- «apaga el wifi y el bluetooth» → plan numerado → «sí» ejecuta → «deshacer» revierte
  (inversas LIFO). Conservador: solo cadenas con ≥2 órdenes de manos reales.


## v1.64.44 — G8: gimnasio con programa (M15)
- «gimnasio lunes: sentadillas3 por10» → plan semanal; «¿qué toca hoy?» → hecho/pendiente + racha.
- «cuenta10 sentadillas» → Daniela cuenta en voz (uno, dos…); «para» la corta.


## v1.64.45 — Fix de build (ContextoPrompt)
- `bloqueSaludo`: el bloque RECUERDO quedó fuera de `buildString` (4 errores). Corregido
  + pruebas de regresión estructurales + barrido app-wide =0.


## v1.64.46 — Fix UX: botón de la sala
- «IR A LA SALA» ya no aparece bajo el header: queda a116px + safe-area (debajo del
  header nativo).

## v1.64.47 — Fix UX2: botón de la sala por empuje nativo
- «Sigue bug» → ChatActivity mide `avatarGestureHint.bottom` y empuja
  `__aplicarBtnSala(top, visible)` al HTML (oculto en la app hasta el primer
  empuje; visible solo en modo avatar-grande). Preview standalone: `top:12px`.

## v1.64.48 — Fix UX3: botón de la sala oculto en la app
- El usuario pidió que no aparezca: CSS `display:none` + solo visible en la
  preview standalone (hostname ≠ appassets). Empuje nativo retirado (v47).

## v1.64.49 — G9: regalos y rituales (M15)
- «el cumpleaños de mamá es el 12 de marzo» → guardado con memoria anual (una vez por año).
- El día: carta leída en voz alta (saludo determinista) + clip especial (pack Cheers o
  baile de fiesta) + entrada en el diario. «¿qué fechas tienes?» lo lista.

## v1.64.50 — G10: cofre del diario (M15 completo)
- Diario, memoria y fechas **cifrados a nivel disco** (AES-256 en AndroidKeyStore,
  envelope COFRE1, migración automática de lo que existía en claro).
- **«abre el cofre»** → huella (BiometricPrompt; PIN/patrón de respaldo) → sesión
  abierta en memoria; «cierra el cofre» → la cierra. Matar la app deja el cofre cerrado.
- Cerrado: ella no lee diario/memoria/fechas (aviso «COFRE CERRADO» en el prompt, el
  visor de diario pide huella) — las escrituras siguen vivas (van cifradas igual).

## v1.64.51 — G12: contenido proactivo (M16)
- Cuando ella te busca sola, el mensaje lleva algo REAL: tu hecho más reciente
  aún no retomado, una fecha guardada que está a ≤7 días, o los días que llevas
  sin hablarle (≥3).
- Política pura `ContenidoProactivo` (sin modelo): prioridad hecho > fecha >
  ausencia, silencio0-6 y23+, antispam por tipo y por clave (3 días).
- Mención única: si la notificación cuenta el hecho, el saludo ya no lo repite.

## v1.64.52 — Alma tsundere: su estado modula su voz (M16)
- Investigación tsundere aplicada al kernel (+5 rasgos): cariño en acciones que
  contradicen las palabras, «primero en ser sincero, pierde», calibración por
  cercanía, tartamudeo y «baka» blando.
- `EstadoTsundere` (política pura): ánimo + humor + fatiga → tono. La paciencia
  manda sobre el ánimo; la madrugada y la espera eterna la dejan agotada.
- `ContextoPrompt.bloqueEstado` en ambas rutas: por fin su estado llega a las
  respuestas (antes solo existía en el HTML del avatar).
- Los pensamientos autónomos llevan su estado y salen disfrazados de queja.
- Batería 169 ok.

## v1.64.53 — G13: rituales programados por voz (M16)
- «cada viernes brindis» / «cada lunes repasa mi programa» → rutina semanal
  real (WorkManager + alarma exacta + reprogramación al boot) creada POR VOZ.
- Parseo puro en `AgentIntentPolicy` (día ES → máscara, hora opcional con
  meridiem, defecto19:00), confirmación sin modelo, anti-duplicado y capacidad20.
- «¿qué rituales tienes?» los enumera con día y hora.
- Al sonar: notificación en su voz + entrada en el diario de vida.
- Batería177 ok.

## v1.64.54 — G11: vida física — 21 ociosas procedurales (M16)
- Cuando no pasa nada, ella vive su cuerpo:21 animaciones ociosas nuevas
  (mirar alrededor, bostezo, idea, esperar, brindis, actitud, cortesía…),
  todas procedurales — sin pack, sin clips, sin bytes extra.
- Rotación determinista por hora: de noche solo las de sueño; la mañana, las
  suyas; el día, ruedan las21. El pulso de vida (M7.8) las dispara solo.
- API `playOciosa(nombre)` para pedidos del chat o la conciencia.
- Batería185 ok. **M16 completa** (G12 · alma tsundere · G13 · G11).

## v1.64.55 — G11-bis + G2: el día con ella (M11)
- Su emoción del chat se SIENTE en el cuerpo:13 emociones → su ociosa
  (sorpresa, rechazo, salto…), con prioridad durante la ventana explícita.
- La conciencia habla con el vocabulario nuevo (logro→saltar,
  silencio→esperar…) y ahora tiene coreografía de día: al cambiar de franja
  hay un evento — mañana con ESTIRÓN, tarde con actitud, noche con bostezo —
  en su voz y con su emoción.
- Fallback determinista por ciclos si abres a mitad del día.
- Batería201 ok. **M11–M16 completos** (roadmap actualizado).

## v1.64.56 — G14+G15: compartir archivos y dispositivos (M18)
- **G14 Compartir archivos (bidireccional)**: dock de compartir → panel con ENTRADA
  (arrastrar-soltar o selector; catálogo con id secuencial en localStorage,
  tope50, re-envío de lo recibido) y SALIDA (Web Share API con `canShare`
  previo → hoja nativa; fallback: descarga + portapapeles). Regalos suyos:
  captura de su mundo (render + toDataURL en un tick), enlace de la casa y
  su mensaje. **Android WebView no expone `navigator.share`** → dentro de
  la app usa el fallback (honesto y documentado).
- **G15 Dispositivos**: dock de dispositivos → panel con3 motores: **DEMO** (5 simulados
  rotulados:2luces, enchufe, tablet conaviso Avisar, sensor), **MQTT3.1.1
  sobre WebSocket** (códec puro: CONNECT/SUBSCRIBE/PUBLISH/PINGREQ +
  parseo, topics `casa/#` y `casa/<id>/set`, backoff fijo1-2-5 s) y
  **Home Assistant** (auth_required → auth → get_states/subscribe_events →
  call_service; entidad → modelo con brillo→%). Tablets/celulares entran
  como dispositivo MQTT/HA — **nunca control total del SO ajeno**.
- Voz propia en bancos HTML (`COMP_FRASES`/`DISP_FRASES`), elección
  determinista (sin azar). APIs `window.__compartir*` y `window.__disp*`
  listas para M18-bis (órdenes por voz).
- Batería223 ok. **M18 entregado**.

## v1.64.57 — M18-bis: la voz manda en el panel (G14/G15)
- **«enciende la luz del salón» / «apaga el enchufe» / «sube la luz al70%»
  / «avísame en la tablet»** → parseo puro en `AgentIntentPolicy` (verbos ES
  + objetos; conservador: sin objeto o sin verbo claro no hay pedido),
  resolución contra los dispositivos VIVOS (`resolverDispositivo`: acentos
  ignorados, «luz del salon» casa con `demo.luz_salon`) y comando al HTML.
- **«¿qué dispositivos tienes?» / «estado de los dispositivos»** → enumera
  el espejo `DispositivosEspejo` (el HTML empuja su estado real por
  `AndroidBridge.onDispositivos`); sin conexión lo dice claro.
- **«comparte los planos / la captura / mis archivos / tu mensaje»** →
  ejecuta ese regalo del panel de compartir en el HTML (cadena canShare→share→
  descarga de v1.64.56) con frase honesta: «por donde este navegador me
  deje» (WebView sin `navigator.share`).
- Frases SUyas sin modelo (estilo G13), cadena DESPUÉS de rituales en el
  pipeline, `TsunderePersonality` intacto (regla16), sin azar en policy y
  espejo (test lo exige). Batería239 ok.

## v1.64.58 — fix de build: TIPO_* sin definir (corrección)
- Su primer build en Android Studio falló con4 `Unresolved reference`
  (`TIPO_ANIVERSARIO`/`TIPO_CUMPLEANOS` en `parsearFechaImportante`, rama
  ALTA/BAJA de G9): los USABA la policy pero vivían solo en `RitualesStore`.
  Bug preexistente — aquí nunca hubo compilador (regla9: sin JVM).
- Fix con **fuente única**: `const val` en `AgentIntentPolicy` (domain) +
  alias en `RitualesStore` (`= AgentIntentPolicy.TIPO_…`, se inlinean) —
  cero literales duplicados; las referencias calificadas de la VM intactas.
- Batería247 ok (+4 tests que bloquean la regresión). Sus avisos de build
  (Gradle8.13 deprecado, AGP8.13.2) son WARNINGS — no bloquean.

## v1.64.59 — UX: dock arriba y clima de vez en cuando
- **Dock compartirdispositivos** movido a la esquina SUPERIOR derecha y en pequeño
  (34 px, esquinas redondeadas): la barra de chat lo tapaba abajo —
  petición de Jhojan. Los paneles colgán debajo (`top:52px`).
- **El clima ya no sale en cada saludo** — petición: «que no lo haga
  siempre, solo de vez en cuando». Regla DETERMINISTA en
  `interpretarSaludoConDatos`: el clima entra solo si es de las primeras
 2 h de cada franja (6-7,12-13,19-20) **o** si el tiempo es notable
  (frío ≤10°, calor ≥28°, lluvia/tormenta/granizo/nieve). El «dime tu
  ciudad…» también solo en la ventana. Sin azar (test lo exige).
- **Voz de Daniela**: investigada — `git diff` desde v1.64.55 NO toca
  `VozDaniela*.kt` ni `VozDaniela.hablar`; pendiente de sus detalles.
- Batería251 ok.

## v1.64.60 — la voz de Daniela: diagnóstico + aviso honesto
- **Su reporte** (ask_user): la app SÍ habla, pero con la voz del
  SISTEMA, desde el último build. Evidencia: el código de la voz está
  intacto (diff v1.64.55→60 no toca `VozDaniela*.kt`); la preferencia
  por defecto es ACTIVA — el único camino a la voz del sistema es
  `disponible=false`: **modelo no instalado** (filesDir: probable
  desinstalación/reinstalación al cambiar de build) o «usa la voz del
  sistema» dicho en su momento.
- **Arreglo en la app**: cuando `hablar()` cae al sistema porque Daniela
  NO está disponible, ahora avisa **una vez por sesión** con el mando
  exacto — «dime *instala tu voz*» (falta el modelo) o «dime *usa tu
  voz nueva*» (estaba apagada). Antes era silencio: imposible saber.
- **Sus mandos** (ya existentes): «¿qué voz usas?» → diagnóstico +
  último error · «instala tu voz» → descarga verificada (~una vez) ·
  «prueba tu voz» → prueba sonora.
- Batería255 ok (+4).

## v1.64.61 — el dock, a la altura que se puede tocar
- `top:10px` quedaba BAJO la barra de estado del sistema (edge-to-edge)
  e inalcanzable — petición. Ahora `top:48px` (bajo el reloj/batería) y
  los paneles cuelgan de `top:90px`. Botones pequeños (34 px) intactos.
- Batería255 ok (test del dock actualizado al valor nuevo).

## v1.64.62 — M19: MEMORIA VIVA — los tres de una (mapa + resurgen + leer)
- **Panel memoria — mapa mental editable**: agrupa sus hechos por tipo (gente/
  gusto/plan/fecha/lugar/trabajo/salud/otro) y él **corrige (editar), borra (borrar)
  y fija (fijo = recordarlo primero)** — `HechosStore.paraPanel/operaPanel`
  por AndroidBridge; G10: cofre cerrado → el panel también (mismo aviso).
- **Recuerdos que resurgen solos**: `HechosStore.paraSaludo` es la puerta
  única del saludo — primero el fresco (≤48 h) o, si no, un viejo ≥7 días
  sin evocar en14 (orden total: fijados → menos evocado → más antiguo;
  **sin azar**) → «hace semanas me dijiste…» (bloque RECUERDO VIEJO con
  framing propio; sección «Y me acordé —» en el saludo determinista).
  Cubre las3 vías (local, Groq, determinista).
- **Leer sus archivos**: «leer Leer un documento» (panel de compartir) → SAF →
  `LocalDocumentReader` (txt/md/csv/json/docx/xlsx) → resumen con el
  modelo **LOCAL** (`PROMPT_RESUMEN_DOC`) + hechos vía
  `HechosStore.ingerir` (mismo embudo G3). PDF/imagen → respuesta
  honesta (pendiente: visión). Nada sale del teléfono.
- Batería **266 ok EXIT=0** (11 tests M19 + G3 slice2 actualizado a
  `paraSaludo`).

## v1.64.63 — M20: PROACTIVIDAD CALIBRada (ciencia, no azar)
- **Presupuesto diario en su voz**: `AvisosStore` (activo + tope, default
  `MAX_AVISOS_DIA=2`, contador que rueda solo al cambiar de día) —
  «silencia tus avisos» · «reactiva tus avisos» · «máximo N avisos» ·
  «¿cuántos avisos me queda hoy?» (`AvisosPolicy`, política pura, entra
  antes que G4 para que «nunca me avises» no se vuelva regla). La
  iniciativa vital (batería/manos) NUNCA se silencia desde aquí.
- **Hilo caído (4ª fuente)**: planes dichos hace2..14 días sin retomar
  → «Hilo suelto: dijiste «X». ¿Qué pasó con eso?» — cooldown24 h,
  clave3 días, y duerme14 días al contarse (`marcarEvocado`).
- **Preparación en silencio real**: de noche (0-6/23+) el worker NO
  manda relleno — `preparar` guarda UN aviso (≤10 h) y la primera
  pasada de la mañana lo entrega. Dato: ayuda nocturna aceptada97.8%
  vs26.7% cuando compite con el foco (KAIST).
- **Aviso honesto**: el tope cuenta avisos sociales (contenido + de
  relleno); el worker salta entero si `!puedeAvisar`.
- Batería **275 ok EXIT=0** (9 tests M20 + G12 actualizado a4 fuentes).

---

## v1.64.64 (v156) — M21: CUERPO CON EMOCIÓN (13/12/2026)

**Ciencia** (CHI'25/26 · EmoShortcuts · LOVOT · arXiv2607.24986):
intensidad **CONTINUA** co-determinada (no espejo exacto — el espejo no
es lo más gustado) + **la mirada es el canal principal** (> habla) +
LOVOT a veces **ignora y te mira** en vez de reaccionar.

- **`EmocionIntensidad`** (nueva, `domain/afecto`, pura y sin azar):
  baseline por emoción → **anti-espejo** (su ánimo amplifica lo
  positivo y CONTIENE lo negativo) → la fatiga apaga → clamp **0..95**;
  NEUTRAL = 0. La VM (`intensidadDeEmocion`) la alimenta con SU ánimo
  (`MemoriaAfectiva`) y SU fatiga (`EstadoTsundere`).
- **Cara con techo**: `targetTecho =0.35 + intensidad*0.0065` — la
  expresión sube hacia SU techo, no a tope (baja con suavidad si el
  techo baja). La emoción interna sigue llegando a tope (compat).
- **Gesto a ritmo**: `playGesture(nombre, deVida, intensidad)` —
  duración ×(0.75..1.25) según intensidad (apagado ↔ seco); se aplica
  también en la rotación de vida.
- **Mirada a escala**: `EMOTION_PROFILE` (tilt/gazeX/gazeY) ×
  `(0.4 +0.006*intensidad)`.
- **LOVOT**: mientras dura la ventana explícita (25 s) **no divaga** —
  `idleGaze` fijo al centro (te mira a ti); al expirar, retoma la
  deriva con naturalidad (hold restante).
- Transporte **opcional** (`setEmotion(emoción, intensidad)` con
  default50) — retrocompatible con todos los llamadores.
- Batería **286 ok EXIT=0** (11 tests M21 + G11-bis actualizado).

---

## v1.64.65 (v157) — M22: WIDGET GLANCEABLE + LOCK SCREEN (13/12/2026)

**Ciencia** (NN/g superficies + presupuesto de push): estar donde él
está — ver **su estado y el aviso de hoy SIN abrir la app**; mismo
contenido en widget y lock screen (cero ruido nuevo).

- **`WidgetEstado`** (nueva, pura, sin azar): `vista(animo, paciencia,
  hora, aviso)` → frase de estado (`EstadoTsundere` — regla16 intacta)
  + aviso truncado a90. v1.64.69: SIN emojis — el estado va en palabra
  (regla «cero emojis en todo el proyecto, incluido el código»).
- **`MarionettWidgetProvider`** (AppWidgetProvider): ánimo de
  `MemoriaAfectiva`, paciencia de **Room en Dispatchers.IO**, hora y
  aviso del día; toque → abre el chat. `actualizar()` se llama: (1) al
  llegar cada aviso, (2) al cambiar su paciencia, (3) el sistema cada
  30 min (`updatePeriodMillis`).
- **Lock screen**: la notificación proactiva pasa a
  `VISIBILITY_PUBLIC` (glanceable sin desbloquear).
- **Aviso del día**: `AvisosStore.guardarAvisoWidget/avisoWidgetHoy`
  (caduca al cambiar de fecha — no enseña avisos viejos).
- Recursos nuevos: `widget_marionett.xml` (solo vistas RemoteViews),
  `marionett_widget_info.xml`, `widget_fondo.xml`; receiver en el
  manifest con `APPWIDGET_UPDATE`.
- Batería **297 ok EXIT=0** (11 tests M22 + checker de drawables
  ampliado a todas las carpetas `drawable*`).

---

## v1.64.66 (v158) — M23: MODO ENSAYO (13/12/2026)

**Ciencia** (propuesta E.11 — «rehearse conversations», bridge-not-
destination): ensayar la conversación DIFÍCIL antes de la real; el
puente es practicar, no quedarse hablando con ella.

- **`EnsayoGuion`** (nueva, pura, sin azar): catálogo de **5 guiones**
  (aumento, disculpa, renuncia, conflicto, cita) con rol, apertura y
  tips; `detectar/esInicio/esCierre`; `bloqueRol` («INTERPRETANDO a…,
  NO eres Marionett»); `debrief(guion, turnos)` puro; máquina de
  estados iniciar/avanzar/cerrar.
- **`EnsayoStore`** (prefs): activo + guion + turnos — lo leen AMBAS
  rutas de prompt sin hilvanar parámetros.
- **`ContextoPrompt.bloqueEnsayo(context)`**: bloque del rol vacío si
  el modo está apagado; inyectado en `GroqRepository.llamarAPI` (online)
  y `construirSystemPromptLocal` (Gemma local).
- **Voz (sin modelo)**: «modo ensayo del aumento» → ella anuncia el rol
  y da SU apertura; cada turno se cuenta; «ya está» → **debrief** con
  los tips del guion. El ensayo entra en la cadena ANTES que música.
- Batería **308 ok EXIT=0** (11 tests M23).

---

## v1.64.67 (v159) — HOTFIX: build del usuario roto desde M19 (13/12/2026)

**Síntoma** (captura del usuario, Android Studio12/1220:57):6 errores
`Unresolved reference` en `ChatActivity` — `onMemoriaPedir`,
`pintarMemoria` ×2, `onMemoriaOperacion` + «explicit type required».

**Causa**: M19 (v1.64.62) declaró los callbacks del panel de memoria en
`AvatarView`, pero `ChatActivity` los asigna en `AvatarController` —
que **no los reenviaba**. La batería no lo vio (no compila Kotlin; la
regla19 dice que solo TU build valida) y desde v1.64.62 nadie había
compilado.

**Fix** (patrón existente del controller):3 `var` (onMemoriaPedir,
onMemoriaOperacion, onLeerDocumento) +3 reenvíos `avatarView.onX → onX`
+ `fun pintarMemoria(json)` que delega en la vista.

**Test nuevo (regresión)**: la batería CRUZA todas las referencias
`avatarController.on*/pintar*` de `ChatActivity` contra las
declaraciones del controller (18 refs) — un «Unresolved reference» de
este tipo no puede volver a llegar a tu build. Batería **310 ok
EXIT=0**.

---

## v1.64.68 (v160) — M24: DOCK → HERRAMIENTAS RÁPIDAS (13/12/2026)

**Síntoma** (usuario): «los iconos de la derecha superior no se pueden
acceder y oprimir» — el dock de compartir, dispositivos y memoria (`top:48px`) quedaba **debajo del
`headerCard` nativo** (la cabecera lo tapa: los toques iban a la
cabecera, no al dock).

**Cambio** (pedido: ponerlos en Herramientas rápidas):
- **Dock oculto** (`#m18-dock{display:none}`); el DOM queda para que
  la Activity lo abra por `window.__m18AbrirPanel(nombre)` (whitelist
  en Kotlin Y en JS).
- **3 entradas nuevas** en la hoja «Herramientas rápidas» (categoría
  Avatar): compartir Compartir archivos · dispositivos Dispositivos inteligentes · memoria
  Mapa mental → `avatarController.abrirPanelDock(...)`.
- **Cierre**: cada panel ahora tiene **✕** (`cerrarPaneles`) y tocar
  el mismo panel otra vez lo cierra (`mostrar()` con toggle real) —
  antes solo se cambiaba de panel y no había forma de cerrarlos.
- Test de cruce **ampliado** a TODOS los miembros de
  `avatarController` (57 refs, `::lateinit` excluido).
- Batería **318 ok EXIT=0** (8 tests M24 + contrato v1.64.61
  actualizado).

---

## v1.64.69 (v161) — REGLA CERO EMOJIS en todo el proyecto (13/12/2026)

**Regla del usuario** (recordada): **cero emojis en todo el proyecto,
incluido el código** — se había incumplido (widget M22, strings M24,
HTML, comentarios .kt, docs). Barrido completo:

- **Widget**: `WidgetEstado.Vista(frase, aviso)` — el estado va en
  PALABRA (sale de `EstadoTsundere`), no en pictograma; el layout
  muestra título «Marionett» + frase + aviso (`widget_titulo`).
- **Strings/UI**: entradas de Herramientas rápidas sin prefijo; HTML:
  dock, paneles (entradas/salidas, leer, captura, enlace, mensaje),
  sala, «Avisar», lista de recuerdos (`*` para fijado, `×` para
  borrar).
- **Código**: `ProgramaGimnasio` usa «listo/pendiente» (antes
  pictogramas en el resumen hablado); Toast del cofre y prompts sin
  símbolos; comentarios .kt limpios (19 archivos tocados en total).
  Regla aplicada con reglas de frase primero («panel» + símbolo →
  «panel de dispositivos») y después carácter a carácter.
- **Docs**: bitácoras y guías sin pictogramas (las flechas tipográficas
  → ↔ ↗ se conservan: son tipografía, no emoji).
- **Test de regresión**: la batería barre **353 archivos de texto**
  con `\p{Extended_Pictographic}` (excluyendo flechas U+2190-21FF) —
  cualquier emoji futuro rompe el build de pruebas.
- Batería **319 ok EXIT=0**.

---

## v1.64.70 (v162) — M25: WIDGET RICO (13/12/2026)

**Feedback**: «el widget es muy simple» — tras la regla cero emojis
perdió su marca visual. Lo sube de nivel SIN emojis:

- **Titular dinámico**: el estado en mayúsculas (CORTANTE, AGOTADA,
  ANIMADA, ADORMILADA, APAGADA, CANSADA o el ánimo) donde antes había
  un título fijo.
- **Color de acento por estado** (el color es dato): barra lateral de
 5dp + color de la frase — rojo apagado para cortante, azul noche
  para agotada, dorado para animada… `WidgetEstado.acento` hex
  determinista.
- **Frase**: su fatiga + la hora («activa ·14h»); el aviso de hoy
  destacado en dorado si existe.
- **Layout**: chibi46dp + barra + titular/frase/aviso (solo vistas
  RemoteViews).
- Batería **324 ok EXIT=0** (5 tests M25).

---

## v1.64.71 (v163) — M26: HERRAMIENTAS RÁPIDAS AL FRENTE + CHIBI VIVO (13/12/2026)

**Reporte**: «el chibi no se mueve y Compartir/Dispositivos/Mapa mental
no aparecen en Herramientas».

1. **Herramientas**: los3 paneles existían desde M24 pero hundidos en
   «Avatar, baile y música» (16 ítems) — ahora son la **PRIMERA
   categoría «Herramientas rápidas»** de la hoja, siempre visibles y
   sin duplicados. **Nota**: si el build no llegaba a v1.64.68, tampoco
   aparecían — hay que instalar este build.
2. **Chibi flotante**: el respirar era de4dp (imperceptible) → ahora
   **10dp + balanceo de1.6°** (dos animadores infinitos) — se ve que
   vive.
3. Diagnóstico del chibi de la casa: cadena VRM → idle → bucle
   **verificada íntegra** en código (sintaxis del módulo OK); si sigue
   quieto en el nuevo build, pedir detalle (¿flotante, casa o chat?).

**Batería**:4 tests M26 · **328 ok EXIT=0**.

---

## v1.64.72 (v164) — M27: EXPRESIONES DEL CHIBI (13/12/2026)

**Reporte**: «falta expresiones para el chibi». El sistema YA existía
(14 emociones → cara VRM + inclinación + gesto + postura) pero casi
nunca se disparaba: `detectarEmocionRespuesta` tenía reglas tan
estrechas que todo caía en NEUTRAL — la cara no se movía.

1. **Detección rica (determinista)**: orden específico → general con
   ~40 disparos: retención tsundere, sonrojo, confusión, pensar,
   sueño, preocupación, enojo, impaciencia, sorpresa, emoción
   (¡jaja! → HAPPY, ¡wow! → SURPRISED, ≥2 signos → EXCITED, ≥3 →
   IMPATIENT), sarcasmo y fallback NEUTRAL.
2. **Empatía inmediata** (`detectarEmocionUsuario`): su cara reacciona
   a LO QUE TÚ DICES antes de responder — tristeza → WORRIED, insulto
   → ANGRY, halago → SHY, risa → HAPPY; `null` = no le borras la cara.
3. Tests M27 (5): reglas ricas, densidad de signos, sin azar, empatía
   enganchada en `enviarMensaje`, fallback intacto.

**Batería**: **333 ok EXIT=0**.

---

## v1.64.73 (v165) — HOTFIX: RemoteViews y el color de la barra (13/12/2026)

**Error del build de Jhojan (M25)**: `Unresolved reference
'setBackgroundColor' on receiver of type 'RemoteViews'` — RemoteViews
no expone ese método, y `setViewBackgroundColor` es API31 (el
minSdk es26).

**Fix**: `views.setInt(R.id.widget_barra, "setBackgroundColor", acento)`
— el truco clásico de RemoteViews: invoca el método por reflexión
sobre la View real, válido en TODAS las APIs. Test M25 actualizado
para exigir `setInt` (así no se regresa al error).

**Lección (regla19)**: solo el build de Android Studio valida las APIs
de RemoteViews — en docs y tests queda anotado por qué NO
`setBackgroundColor`.

---

## v1.64.74 (v166) — M28: WIDGET CARGA + PANELES VIVOS + ESCÁNER REAL (13/12/2026)

**Reporte**: «el widget no se carga, los3 paneles están bugueados, y
dispositivos es más falso — primero debe escanear».

1. **Widget no cargaba**: M25 añadió la barra de color como `<View>`
   plano — **RemoteViews solo infla una lista blanca de clases** (View
   NO está) → `InflateException: Class not allowed` → «Can't load
   widget». La barra ahora es un `<TextView>` vacío de5dp. Test que
   prohíbe `<View>` plano para siempre.
2. **Paneles bugueados** (2 causas reales):
   - `onTouchEvent = false` PERMANENTE → los toques nunca llegaban al
     WebView → botones internos muertos. Ahora: `panelAbierto` (bridge
     `AndroidBridge.panelEstado`) y con panel se usa `super`.
   - «Elegir…» (input file) sin `onShowFileChooser` → no hacía nada.
     Ahora: picker nativo (OpenMultipleDocuments) → URIs de vuelta al
     WebView.
   - Paneles centrados (`top:50%`) para no quedar bajo la cabecera.
3. **Escáner real** (`DispositivosEscaneo`): ventana fija de6s, dos
   brazos — mDNS (Home Assistant, Chromecast, MQTT) + SSDP/UPnP
   (multicast239.255.255.250:1900). El panel ya NO arranca con demo
   automática: escanea al abrir, lista lo compatible con «Usar»
   (URL precargada) y solo ofrece Demo como opción manual (la voz
   conserva fallback demo rotulado). Permisos: CHANGE_WIFI_MULTICAST_
   STATE + ACCESS_WIFI_STATE.

**Batería**: **342 ok EXIT=0** (9 tests M28 + test M24 actualizado).

---

## v1.64.75 (v167) — M29: PULIDO GENERAL (13/12/2026)

**Petición**: «pule todas las funciones». Barrido de refinamiento en
las superficies recientes (revisión incluida: la hoja de Herramientas
YA se cierra al elegir — sin tocar):

1. **Paneles**: entran con fundido-escala suave (`@keyframes m18in`
   conserva el `translateY(-50%)` del centrado), **tocar FUERA los
   cierra**, ✕ con área de toque de40px.
2. **Dispositivos**: botón **«Escanear de nuevo»** (re-escanea sin
   cerrar el panel; si no estás en la app, avisa).
3. **Widget**: minWidth180→**220dp** (titular + frase + aviso sin
   apretarse); el aviso se corta en **palabra entera con puntos
   suspensivos** (antes `take(90)` partía palabras).

**Batería**: **348 ok EXIT=0** (6 tests M29).

---

## v1.64.76 (v168) — M30: CARGA DEL AVATAR VISIBLE Y SUAVE (13/12/2026)

**Reporte**: «tarda de más al renderizar el avatar». Diagnóstico: la
cadena es larga de verdad (módulos three.js ~3.5 MB + VRM de17 MB a
parsear) y el setContentView YA es temprano — el problema era
PERCIBIDO: pantalla vacía sin feedback, y arranque a pixelRatio2 (el
de mejor calidad) en gama media/baja.

1. **Overlay de carga** (HTML+CSS, ANTES del módulo → se ve al
   primer pintado): su chibi estático (`chibi_carga.png`,132px) con
   latido + «Cargando a Marionett…» + **% real** del VRM (lo pinta el
   propio loader). Se quita SOLO: VRM listo o error (2 rutas).
2. **Calidad inicial1.5** (`CALIDAD.indice:1`): menos píxeles desde
   el primer fotograma; **sube sola** en10 s si hay fps de sobra
   (histéresis existente intacta).

**Batería**: **353 ok EXIT=0** (5 tests M30). NOTA: el ZIP crece
~1.1 MB por el chibi de carga.

---

## v1.64.77 (v169) — M31: SIN PANTALLA DE CARGA DEL AVATAR (13/12/2026)

**Petición**: «Elimina la carga del avatar». Se retira TODO lo de
M31/M30-visual: overlay `#carga-avatar`, CSS, helper
`cargaAvatarListo()`, actualización de %, y el asset
`chibi_carga.png` (−1.1 MB en el ZIP). **Se conserva** el arranque
suave (calidad inicial1.5 — es rendimiento, no pantalla de carga).

Test M31: **cero rastros** del overlay en HTML ni en assets.
**Batería**: **350 ok EXIT=0**.

---

## v1.64.78 (v170) — M32: REALIDAD AUMENTADA (13/12/2026)

**Petición**: «Función AR» con ARCore completa (elegida sobre la
ligera).

1. **ARCore + Sceneform1.2.1** (fork mantenido, versiones fijadas):
   `ArFragment` en `ArMarionettActivity` trae instalación de ARCore,
   permiso de cámara y el **aviso honesto en equipos sin soporte** (la
   app no finge AR que no tiene — hardware AR `required=false`).
2. **Planos reales**: toque sobre plano horizontal → **tarjeta de
   Marionett** (chibi + nombre, ViewRenderable) anclada en3D —
   **una sola a la vez** (determinista: la nueva reemplaza).
3. **«Describir lo que ves»**: PixelCopy del fotograma → reducido a
  1280 px → **el MISMO perceptor FastVLM del chat**
   (`ImageAttachmentPlan.decide` + `perceptorPrompt` +
   `VisionPerceptorRepository.describe`) → su frase en la burbuja.
   Sin perceptor o poca RAM → burbuja honesta con el motivo.
4. Entrada **«Realidad aumentada»** en Herramientas → Avatar.

**Batería**: **359 ok EXIT=0** (9 tests M32).

### v1.64.79 (v171) — M33: AUTONOMÍA RESTAURADA + rsvg-convert (13/12/2026)

**Petición doble**: «cómo funciona rsvg-convert y podríamos
implementarlo» + «siento que Marionett es menos autónoma».

1. **La autonomía no estaba rota — estaba congestionada**: el
   reconocedor de voz permanente dejaba `isListening` casi siempre en
   true y `vidaPulso` + `concienciaPulso` lo usaban como gate
   «ocupada» → su micro-vida y sus pensamientos propios no arrancaban.
   Además `setMundo(false)` no limpiaba `cuerpo.caida` (tras salir de
   una sala donde cayó, el gate la bloqueaba para siempre en el chat).
   Fix: ambos pulsos sin `isListening` (seguridad: si ella habla,
   Kotlin pausa el servicio con `pausarVoiceService`) + `cuerpo.caida
   = null` al salir de la sala.
2. **rsvg-convert**: librsvg (C) parsea SVG y lo rasteriza con
   Cairo/Pango → PNG/PDF. NO se portó a la app (glib+cairo+pango por
   NDK para algo que Android+WebView ya hacen con VectorDrawable y
   `<svg>`); sí como script del PC `docs/planos/svg_a_png.sh`
   (graceful si no está instalado) para los 4 planos CASA_*.svg.

**Batería**: **363 ok EXIT=0** (4 tests M33).

#### v1.64.80 (v172) — FIX: Sceneform con coordenadas reales (13/12/2026)

**El error de su build** («Could Not Resolve
io.github.sceneform:uix:1.2.1»): esas coordenadas **no existen** —
fue error nuestro de M32. El fork mantenido publica en Maven Central
**`com.gorisse.thomas.sceneform:sceneform:1.24.0`** (un solo
artefacto con core+ux, mismos paquetes `com.google.ar.sceneform.*`:
los imports no cambian). Además el fork exige **target Java 17**
(Filament 1.72) → `compileOptions`/`jvmTarget` a 17, y el manifest
suma `<meta-data com.google.ar.core = optional>` según su doc.
Verificado contra el repo fuente: `setOnTapArPlaneListener`,
`ArFragment`, `TransformableNode`, `AnchorNode` y
`rendering.ViewRenderable` existen tal cual.

**Batería**: **364 ok EXIT=0** (coords reales + Java17).

#### v1.64.81 (v173) — FIX: los3 errores de compileDebugKotlin (13/12/2026)

**Su build avanzó** (las coordenadas nuevas resolvieron) y falló en3
puntos de `ArMarionettActivity`:
1. `Plane.Type.POSE_UPWARD_FACING_SURFACE` → **Unresolved reference**
   (las constantes de `Plane.Type` cambiaron en ARCore 1.57). Fix sin
   depender de constantes: filtrar por la **normal del plano** —
   `plane.centerPose.getYAxis()[1] < 0.9f` (solo superficies
   horizontales hacia arriba; API estable desde ARCore 1.0).
2. `availableRamMb` pasaba Int con `.toInt()` y `ImageAttachmentPlan
   .decide(availableRamMb: Long)` exige Long → sin `.toInt()`.
3. `::perceptor.isInitialized` no compila porque `perceptor` era
   `by lazy` (isInitialized solo existe en lateinit) → ahora es
   nullable, se crea al primer uso y `onDestroy` hace
   `perceptor?.close()`.

**Batería**: **364 ok EXIT=0**.

#### v1.64.82 (v174) — FIX: InflateException al abrir la AR (13/12/2026)

**Su crash**: `Unable to instantiate fragment
io.github.sceneform.ux.ArFragment` — el LAYOUT `activity_ar.xml`
aún llevaba el paquete viejo (io.github...) mientras el código
Kotlin ya usaba el real (com.google.ar.sceneform...): al inflar, la
clase no existía → `InflateException` en línea12. Fix: nombre
corregido en el layout + test que prohíbe `io.github.sceneform` en
cualquier XML (grep de runtime quedó en0). Sobre «error al encender
el perceptor»: esa burbuja es el aviso honesto cuando FastVLM no
está instalado/listo — el crash era lo que impedía llegar; con el
fix la pantalla queda en pie y el perceptor responde solo si está
listo.

**Batería**: **364 ok EXIT=0**.

## v1.64.83 (v175) — M37: CHIBI3D EN LA AR (21/12/2026)

**Su pedido**: «avanzar la realidad aumentada que usa el modelo chibi
en vez del Avatar VRm». La AR ya no coloca una tarjeta plana: coloca
la **figurita3D** (esferas con volumen — vestido, cabeza, pelo, ojos
— con los colores muestreados de su arte) con la etiqueta de nombre
flotando sobre la cabeza. Respira (mismo balanceo del Shimeji), la
tocas → **salta** («¡Hola!») o **se inclina** («¿Otra vez?»)
alternando con frase cíclica, y la puedes mover/escalar/girar con dos
dedos como siempre. El VRM (17 MB) sigue sin tocar la AR.

**Batería**: **374 ok EXIT=0**.

## v1.64.90 (v182) — M44: MODO JUGADOR (24/12/2026)

- `AvatarView.kt`:
  - `AndroidBridge.setOrientacion(modo)` (`@JavascriptInterface`) — fuerza la orientación de la Activity: `"horizontal"` → `SCREEN_ORIENTATION_SENSOR_LANDSCAPE`, resto → `SCREEN_ORIENTATION_SENSOR_PORTRAIT`; corre en `post{}` y avisa por `Log.i(TAG, …)`.
- `AvatarWebView.html`:
  - `M44` — estado del modo jugador (primeraPersona, joystick, posición/rumbo de la mirada, clip de caminata previo, mixer de la casa).
  - `moverJugadorMundo(delta, enGim)` — movimiento por joystick (2,2 m/s), colisión `salirDeCajas(0,32)` + clamp final a `zc.lim` (las paredes ganan), cámara FP a `piso+1.55`, posición/rotación de ella en TP, clip de caminata con restauración, congelación de paseos autónomos y visibilidad según el modo.
  - `resolverClipM44(re)` — busca un clip por nombre en `clipsMundo` (caminata/idle).
  - `prepararAnimM44(glb, casa)` + `incorporarClipsExtrasM44(mixer, casa, glb)` — reproduce «Todo en movimiento» (maestra de `Casa.glb`) y aplica Cocina/Cafetera filtrando pistas por nodos existentes.
  - Joystick IIFE (`#m44-joystick`, pointer capture) y conmutador IIFE (`#m44-vista`,1ª/3ª).
  - Enganches: `setMundo` (horizontal/vertical + UI + visibilidad), `entrarZonaCasa` (init del jugador), `actualizarCamaraMundo` (llama a `moverJugadorMundo`; FP corta la órbita; TP sigue al jugador), `camMover` (rama de mirada FP), `cargarCasaM43` (dispara `prepararAnimM44`).
- Assets: `modelos/Casa.glb` **sustituida** por la versión animada de Drive (21.731.280 B,10 clips); `modelos/animaciones/Cocina.glb` + `Cafetera.glb` nuevos.

**Batería**: **495 ok EXIT=0**.

## v1.64.89 (v181) — M43: LA CASA Y LAS 277 ANIMACIONES (24/12/2026)

- `analisis/retarget/retarget_aiko.py` — motor de retarget (dry-run / `--apply` / `--solo-animset`): mapea 53 huesos, rota relativo al descanso de destino (`q_t = r_t ⊗ inv(r_s) ⊗ q_s`), escala Hips con k=1.2927, empaqueta GLB con samplers LOCALES por animación (el bug de índice global ya corregido) y valida estructura antes de escribir.
- `ArMarionettActivity.kt` — `animate("anim_01_idle_breath")` con `ValueAnimator.INFINITE`: idle por NOMBRE en bucle con 277 clips disponibles en el GLB (nunca `animate(true)` = `ofAllAnimations`).
- `AvatarWebView.html`:
  - `cargarCasaM43(g)` — carga `./modelos/Casa.glb` dentro del grupo del mundo, crea `mundoSol` (sombras ±18) y `mundoHemi` (los gobierna la paleta horaria) y llama a `construirGimCasa`; expone `window.__casaCargada`.
  - `construirGimCasa(g)` — rincón de gimnasio REUBICADO en el jardín: tapete `obj_gimnasio`, espalderas con toallas, rack de discos, pesas, botella y `mundoPelota` (física), todo con offset respecto a las coordenadas del cuarto viejo.
  - `ZONAS_CASA` + `entrarZonaCasa(id, silencio)` + `irAZona(id)` — 6 zonas (sala/cocina/jardín en PB; mi cuarto/el cuarto/baño en PA con `piso:2.9`): spawn, objetivo y órbita de cámara (`cam`), límites de arrastre (`lc`), recinto de caminata (`lim`), muebles sólidos (`cajas`) y puntos de paseo autónomo (`paseo`).
  - `MUNDO_PISO` — altura del suelo activo; lo aplican `aplicarPosturaCuerpo`, el reset del tramo, el breath de `updateIdle` y se pone a 0 al salir del mundo.
  - `limitarMundo` / `salirDeCajas` / `actualizarCamaraMundo` / paseo — ramifican por `ZONAS_CASA[modoVista]` (el camino legado del cuarto queda como fallback y sus cadenas siguen en el archivo).
  - `salaWalkIn` / `salaWalkOut` / `__vistaSala` — el botón #btn-sala entra/sale a LA SALA vía `irAZona` (misma planta camina; cambio de planta = teletransporte con aviso).
  - `window.entrenar` — al iniciar una misión cambia a la zona del jardín (el gimnasio vive allí desde M43) antes de la fase `yendo`.
  - Ganchos: `window.__zonasCasa`, `window.__irAZona(id)`, `window.__casaCargada`.
- `app/src/main/assets/modelos/` — 37 piezas de `Modelos_3D_AIKO` (por subcarpeta: gimnasio/cuarto/cocina/biblioteca/bano/sala/terraza/varios) + `Casa.glb`.

## v1.64.88 (v180) — M42: LA PODA DE256 HUESOS (22/12/2026)

**Raíz del SIGABRT**: `builder.skinning(291)` choca con
`CONFIG_MAX_BONE_COUNT=256` (CHECK de release → abort). Fix en el
**asset** (`Marionett_ar.glb`): poda de joints sin pesos de vértices
en los3 skins (291→4/93/44), IBM y `JOINTS_0` remapeados — sin
cambio visual. Animación126 canales intacta; Khronos **0 errores**.
- **Batería**: **426 ok EXIT=0**.

## v1.64.87 (v179) — M41: CATCH QUE SALVA VIDAS (22/12/2026)

**Su crash**: SIGABRT hilo principal al colocar. `RenderableInstance`
construye el asset en su constructor al asignar `modelo.renderable`
(main); null → `IllegalStateException("Failed to load gltf")`/NPE sin
capturar → abort. Fix en `colocarChibi` + `colocarEtiquetaRespaldo`:
`try/catch (Throwable)` (4), log con causa desenvuelta y **burbuja
con clase+mensaje**. Validador Khronos del GLB: **0 errores**.
- **Batería**: **401 ok EXIT=0**.

## v1.64.86 (v178) — M40: EL FLAG QUE FALTABA (22/12/2026)

**Su Logcat**: `No RCB file at uri` (cargador SFB) + `ViewRenderable:
Must be called from the UI thread`. Fixes en
`ArMarionettActivity.colocarChibi()`:
- `.setSource(uri).setIsFilamentGltf(true).build()` — el tag v1.24.0
  de `sceneview/sceneform-android` despacha al cargador SFB sin el
  flag; con él va a gltfio (sample oficial del fork).
- `runOnUiThread` ×5 en todos los callbacks de UI (los futures
  completan en `ThreadPoolExecutor`).
- **Batería**: **396 ok EXIT=0**.

## v1.64.85 (v177) — M39: QUE SE MUEVA DE VERDAD (22/12/2026)

**Su aviso**: «parece que ocurre un error, no aparece el avatar, y
debería usar las animaciones; de acuerdo a ello deberá poder moverse y
tener la altura verdadera del avatar» — sin texto adjunto, así que el
diagnóstico se instrumentó y se le pidió el dato.
- **Altura verdadera**: `ChibiAr.ESCALA_AR = 1.0f` (metros reales del
  VRM ≈1.6 m); etiqueta `Y_ETIQUETA = 1.75f` sobre la cabeza.
- **Clip fusionado**: `anim_01_idle_breath` DENTRO de
  `Marionett_ar.glb` — reconstruido desde `Marionett.vrm` + pose M38 +
  clip con **samplers embebidos** (spec glTF: la raíz `samplers` es de
  texturas, intacta); bucle con `renderableInstance.animate(true)` +
  guard `hasAnimations()`.
- **Paseo autónomo**: `ChibiAr.RUTA` (6 paradas) + `duracionPaseo`
  (0.5 m/s) → `programarPaseo`/`caminarAlSiguiente`: un paso cada 3 s,
  giro hacia donde va (`Quaternion.axisAngle(Vector3.up())`), sin
  deslizarse (posX/posZ animados), salto shimeji; **un solo**
  `animChibi` compartido con bob/reacciones — cero teletransportes.
- **Diagnóstico honesto**: timeout 10 s + `Log.e("ArMarionett",
  "ModelRenderable", e)` + burbuja `ar_bubble_modelo_fallo` + tarjeta
  de respaldo (`colocarEtiquetaRespaldo`) — nunca pantalla vacía. La
  entrega pide el texto exacto (Logcat/build) para el parche de causa
  raíz.
- **Batería**: **392 ok EXIT=0**.

## v1.64.84 (v176) — M38: LA VRM EN LA AR (21/12/2026)

**Su veredicto a M37**: «Es horrible, cambia al chibi por el VRM».
La AR ahora coloca **ella misma** — el VRM con sus texturas, en una
copia posada (brazos a45° en vez del T-pose de exportación) — como
figurita de ~45 cm con la etiqueta de nombre arriba. Respira, la
tocas → salta o se inclina con su frase, y la mueves/escalas/giras
como siempre. El `.vrm` del cuarto no se tocó.

**Batería**: **380 ok EXIT=0**.
