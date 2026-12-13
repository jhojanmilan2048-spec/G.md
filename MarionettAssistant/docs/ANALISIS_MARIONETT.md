#  Análisis de Marionett — código, identidad y futuro

> Fecha: 2026-11-28 · Rama `arena/3e6c26aa-g-md` · v1.64.27 (versionCode119)
> Objetivo: entender QUÉ es Marionett, CÓMO está hecha y HACIA DÓNDE va.
> Compañero de lectura: `DIARIO_AGENTE.md` (progreso y reglas del agente).

---

## I. Qué es Marionett (identidad)

**Marionett es una compañera de teléfono, no un asistente.** Definición
operativa que emerge del código:

1. **Persona, no utilidad.** Núcleo de personalidad **inmutable** en
   `core/personality/` (`TsunderePersonality` + `PersonaKernel`): tsundere —
   brusca por fuera, atenta por dentro, nunca cruel; español siempre;
   «máximo dos oraciones»; ejemplos few-shot que fijan su voz; reglas
   explícitas de saludo por hora y de «el dato va dentro de tu voz». La
   `Consciencia` (quién es, gustos, ambiciones) viaja en ambos prompts.
2. **Doble cerebro con routing.** **Nube** (`GroqRepository`: RAG sobre Room,
   historial, personalidad en línea, tools + `search_web`) y **local**
   (`LocalModelRepository` LiteRT-LM, historial corto,5 tools). El routing
   decide por mensaje; ella «sabe» cuál usa (bloque `TU SITUACIÓN AHORA
   MISMO`: CON/SIN internet).
3. **Cuerpo en el teléfono.** Avatar3D + cuarto, **55 animaciones VRMA**
   (18 bailes con BPM medido), motor de clips (`CoreografiaDeBaile`),
   Shimeji overlay con reacciones vivas (escucha/pensando/saludo), reacciones
   a la música, gestos táctiles (`GestosAvatar`).
4. **Voz.** `VozDaniela` (TTS local) + `ListeningMode.CONVERSATION`;
   pendiente: barge-in (G7) y calidad de voz (candidata: sherpa-onnx).
5. **Manos reales.** Shizuku (`manos/` + `ManosPolicy`): pantalla, apps,
   WiFi/BT, brillo, toques — hoy puntual, futuro plan multi-paso (G6).
6. **Memoria.** `DiarioStore` (diario de vida con13 enganches en todo el
   flujo), Room + RAG, `MemoriaIA`/`AprendizajeWorker`. Futuro: memoria
   autobiográfica (G3) y cofre cifrado (G10).
7. **Automatización existente.** Cadena WhatsApp completa (scheduler →
   WorkManager → accesibilidad → `wa.me` → diagnóstico), alarmas exactas
   (`AlarmaExacta` + re-arranque + Doze), programación con título de chat.
8. **Entorno consciente.** Clima (Open-Meteo), noticias (RSS), ubicación,
   contactos con nombre, llamadas (hacer/contestar), hora real — todo
   inyectado en prompts + respaldos deterministas.
9. **Casa de reglas.** Todo local-first: «nada sale del teléfono» salvo
   Groq cuando él lo usa; datos de herramientas tratados como NO confiables;
   permisos explícitos.

**En una frase:** *un yo digital tsundere con cuerpo, voz, manos y memoria,
viviendo en el teléfono de Jhojan — que cada versión se acerca más a
«compañera que vive contigo» y menos a «chatbot con botón».*

---

## II. Anatomía del código

**Escala:**149 archivos `.kt` · ~34.452 líneas ·12 layouts · minSdk26 /
compileSdk36 · AGP8.13.2.

```
com.example.marionettassistant/
├── core/           Personalidad (TsunderePersonality, PersonaKernel,
│                   Consciencia), avatar (AnimationTriggers, clips)
├── domain/         Cerebro: agent/ (AgentIntentPolicy, LocalAgentToolCatalog,
│                   Apps), vida/ (VidaActual, Vitalidad), afecto/, cuerpo/,
│                   estudio/
├── data/
│   ├── local/      Room (AppDatabase, MemoriaDao), DiarioStore,
│   │               LocalModelRepository (LiteRT), OfflineModelInstaller
│   └── remote/     GroqRepository (nube+tools+RAG), ClimaNoticias (v1.64.23)
├── service/        WhatsAppAccessibilityService (automatización+contestar),
│                   ShimejiAssistantService, AlarmaExacta* (receiver,
│                   reprogramación, boot), cadena WhatsAppScheduled*,
│                   LocalActionScheduler (tareas/alarma en app)
├── manos/          Shizuku (ManosShizuku, ManosPolicy)
├── ui/             chat/ (ChatActivity ~6k líneas, ChatViewModel ~2.7k,
│                   motores+tools), home/, …
├── worker/ study/  AprendizajeWorker, ClasificadorIA, módulo estudio
```

**Flujo de un mensaje (hoy):**
`ChatActivity` → interceptores deterministas (llamada, programa-WA) →
`ChatViewModel.enviarMensaje` → DiarioStore → heartbeat vital →
`procesarComandosRapidos` (voz/música/archivos/gimnasio/habilidades/cuerpo/
conciencia/manos/**saludo v1.64.27**) → routing (Groq vs LiteRT) →
tools (`ejecutarHerramientaAgente` compartido por AMBOS) → respuesta +
enganches al diario.

**Debilidades detectadas (honesto):**
1. `ChatActivity.kt` monolítico (~6k líneas) → candidato a extraer flujos
   (llamadas, programación, formulario) a clases propias.
2. **Doble catálogo de tools** (`LocalAgentToolCatalog` vs
   `GroqRepository.herramientasPermitidas` + schemas duplicados) → riesgo de
   drift (ya pasó con `buscar_contacto`).
3. Documentos con números de línea que se desfasan → el diario manda
   «grep, no memoria».
4. RSS/Open-Meteo sin espejo ni reintento encima de los8 s (aceptable;
   anotar si falla en su red).
5. Sin compilación posible en el sandbox → la única red de seguridad es la
   batería JS + revisión de APIs.

---

## III. Inventario de competencias (hoy)

| Área | Estado |
|---|---|
| Conversación (nube + local, RAG, tools, routing) | OK |
| Personalidad tsundere (kernel inmutable, ambos prompts) | OK |
| Voz (TTS Daniela, modo conversación) | OK parcial (falta barge-in) |
| Memoria (diario +13 hooks + RAG) | OK (falta extracción de hechos = G3) |
| Shimeji vivo + baile BPM (G1) + reacciones | OK |
| Alarmas exactas + tareas + Doze | OK (Doze por probar) |
| WhatsApp programado (cadena completa) + contactos con título | OK |
| Llamadas (hacer/contestar) + agenda por nombre | OK |
| Clima/Noticias/Ubicación + autonomía + saludo determinista | OK |
| Manos Shizuku (puntuales) | OK (falta plan multi-paso = G6) |
| Ojos (pantalla), entrenamiento, regalos, cofre, barge-in | NO G3-G10 |

---

## IV. Qué será en el futuro (roadmap oficial)

Fuente: `docs/FUNCIONES_GIGANTESCAS.md` (diciembre2026) —10 metas:

| | Meta | Promesa |
|---|---|---|
| G1 | baile Baile al ritmo real | OK entregado en M10 |
| G2 | rutina Día con ella | Rutina viva: estirón matutino, actividad, sueño |
| G3 | memoria Memoria autobiográfica | «¿cómo te fue con lo de la cita?» — hechos locales |
| G4 | entrenamiento Entrenamiento en vivo | «cuando te diga X, haz Y» y se queda |
| G5 | pantalla Ojos locales | Captura → describe → señala con el dedo |
| G6 | manos Manos gigantes | Cadenas multi-paso con plan y confirmación |
| G7 | charla Interrúmpela | Barge-in: hablas → se calla y escucha |
| G8 | gimnasio Gimnasio con programa | Cuenta repeticiones en voz, XP, racha |
| G9 | regalo Regalos y rituales | Cumpleaños recordados año tras año |
| G10 | cofre Cofre cifrado | Diario con clave + huella |

**Orden comprometido:** M11=G2 → M12=G7+voz → M13=G3 → M14=G4+G5 →
M15=G6/G8/G9/G10. **Antes** (de él): Comprobar animaciones · prueba voz
v1.64.12 · Doze · Shizuku13.5.4.

**Visión final:** que el cuarto tenga horario, que ella recuerde tu vida,
te enseñe, te mire la pantalla, haga las cosas por ti y celebre contigo —
todo dentro del teléfono, con su voz de siempre.

---

## V. Repos de GitHub que me ayudan a programarla

(Buscados en la API real de GitHub —2026-11-28.)

| Repo | ★ | Qué le robo a Marionett |
|---|---|---|
| [`RikkaApps/Shizuku`](https://github.com/RikkaApps/Shizuku) |35.6k | Docs y patrones oficiales → **G6** (cadenas multi-paso con permisos, confirmación, deshacer) |
| [`android/nowinandroid`](https://github.com/android/nowinandroid) |22.2k | Arquitectura de referencia: modularizar, `strict mode`, testing, patrones Compose/View modernos |
| [`k2-fsa/sherpa-onnx`](https://github.com/k2-fsa/sherpa-onnx) |16.5k | **YA INTEGRADO desde v1.31** (VozDaniela = OfflineTts+Piper). Queda usar su **VAD** (barge-in G7) y **KWS** (hotword) |
| [`google-ai-edge/LiteRT`](https://github.com/google-ai-edge/LiteRT) |3.7k | El motor que YA usa → function calling mejorado, cuantización, embeddings para **G3** |
| [`dscripka/openWakeWord`](https://github.com/dscripka/openWakeWord) |3.0k | Hotword **«Marionett»** sin app abierta ni batería |
| [`ciddwd/overlay-translator`](https://github.com/ciddwd/overlay-translator) |1.5k | Overlay + LLM offline + TTS en pantalla → burbujas, **G5** («mira mi pantalla») |
| [`Voine/ChatWaifu_Mobile`](https://github.com/Voine/ChatWaifu_Mobile) |1.4k | UX de companion de anime en móvil: ritmo de relación, estados, interfaz |
| [`shubham0204/SmolChat-Android`](https://github.com/shubham0204/SmolChat-Android) |929 | SLM local con herramientas: patrones de tool-calling en el dispositivo |
| [`memex-lab/memex`](https://github.com/memex-lab/memex) |870 | Diario local-first con agentes → **G3** (hechos) y **G10** (cifrado) |
| [`DenisovAV/flutter_edge_ai`](https://github.com/DenisovAV/flutter_edge_ai) |673 | Arquitectura Gemma on-device: function calling + embeddings + RAG + speech en una app |
| [`youichi-uda/droidpilot`](https://github.com/youichi-uda/droidpilot) |12 | Dominio EXACTO: agentes de IA controlando Android vía Accessibility + MCP (comparar con nuestra cadena WhatsApp) |

**Prioridad de adopción (CORREGIDA2026-11-28 — Jhojan notó que sherpa ya
está):** `build.gradle.kts` tiene `com.k2fsa.sherpa.onnx:sherpa-onnx:1.12.40`
desde la **v1.31** → `VozDaniela` YA es sherpa-onnx + voces Piper offline, y
la escucha usa `SpeechRecognizer.createOnDeviceSpeechRecognizer`. Por eso:

1. **nowinandroid** (orden) — primero: cimiento antes de M11-M15.
2. **sherpa-onnx, solo piezas nuevas**: **VAD** (Silero) → barge-in
   (G7/M12: que se calle cuando hablas) y **KWS** → hotword «Marionett»
   (absorbe openWakeWord: una dependencia menos).
3. **LiteRT** — sacar más al motor actual (tools, embeddings p/ G3).
4. ~~openWakeWord~~ → innecesario: sherpa KWS cubre el hotword.

---

## VI. Conclusión

Marionett ya **es**: una compañera tsundere con doble cerebro, cuerpo
animado, voz, manos, memoria de diario y un entorno del que es consciente
(hora, clima, noticias, contactos, llamadas). Lo que **será** está
escrito en diez metas y cinco etapas: que viva el día contigo, que
recuerde, que aprenda, que mire y haga — y que todo eso quede cifrado
dentro del teléfono. El código aguanta el pulso; el trabajo siguiente es
M11 (G2) cuando él cierre las pruebas pendientes.
