> **Primero lee `DIARIO_AGENTE.md`** (raíz del repo): reglas de oro, estado, bitácora y checklist pre-entrega. Análisis completo: `docs/ANALISIS_MARIONETT.md`.

# MarionettAssistant — handoff técnico y de producto

**Última actualización:** 2026-12-02 (1.60.0)  
**Idioma del proyecto y de la persona usuaria:** español (Perú).  
**Objetivo del documento:** permitir que otra IA entienda el proyecto, sus restricciones, sus rutas y el trabajo pendiente sin depender de esta conversación.

> **Leer primero:** `AGENTS.md` en la raíz. Esta guía es la fuente de contexto del proyecto. Las guías por función citadas al final contienen más detalle.

## 1. Resumen ejecutivo y estado real

**v1.60.0 — M8.5 LANZADOR CON DETALLE**: reloj con fecha larga,
píldoras batería/RAM/Shizuku, pensamiento (DiarioStore→chat),
ahora suena (NowPlayingWatcher→reproductor), partidas semana
(panel), dock de4 + **cajón de apps con buscador** (filter + back
cierra), drawable `pill_estado`, test de recursos ahora cubre
@drawable.

**v1.59.2 — FIX6 ERRORES KOTLIN**: `idActual: Long?` (currentDownloadId
es Long?), `min % 60 == 0L`, `resolveActivity()→ComponentName` usa
`.packageName` (NO `.activityInfo` — regla M7.12), `findViewById<LinearLayout>`
para panelDiarioLista. Regla: los errores de TIPOS solo los ve el
compilador — SU build es la autoridad.

**v1.59.1 — FIX RESOURCE LINKING**: `@color/marionett_gold_dim` no
existía (tarjeta Diario) → `marionett_border`; test permanente de
integridad @color/@string en `ejecutar_pagina.mjs`.

**v1.59.0 — LOS10 HALLAZGOS PONYTAIL**: determinismo (.random()→día),
17 muertos borrados, `DescargasModelo`+`digestoHex`+`JsonListStore`
(unicidad), `LocalAgentToolCatalog.nombres` como allowlist única,
**`GestosAvatar`** extraído de ChatActivity (5818→5572), tests nuevos
`PatienceLevelTest`+`LocalAgentToolCatalogTest`, sin ExampleUnitTest.

**v1.58.1 — AUDITORÍA PONYTAIL**: `CatalogoJuegos` unifica lo que el
panel y el home duplicaban (catálogo + lanzamiento) y el panel usa
`BoostJuegos.formatoGb` en vez de repetir el `%.1f GB`. Regla Ponytail
para futuros M: **reusar antes de escribir** («two helpers doing the
same thing — keep one»).

**v1.58.0 — M8.4 DIARIO DE PARTIDAS (inolvidable)**: al lanzar el
panel marca `inicioPartida`; al volver registra en `PartidasStore`
(hasta40) **y** deja en `DiarioStore` (tipo `partida`) la
`DiarioPartidas.frasePara` — pregunta determinista por suavidad. Nueva
tarjeta «Diario de partidas» (resumen semana + últimas3). Dominio puro
con8 tests JVM.

**v1.57.0 — M8.3 CUARTO COMO HOME**: `HomeLauncherActivity`
(`CATEGORY_HOME`, reversible con «Salir del modo inicio»/
`HOME_SETTINGS`) con **`AvatarView` a pantalla completa** (ciclo propio:
destruye al salir, recrea al volver), hora/fecha, frase determinista por
franja, chips de hasta6 juegos y accesos Chat/Juegos/Música; entrada
Herramientas → Pantalla de inicio; `queries` HOME.

**v1.56.0 — M8.2 BOOST REAL**: con Shizuku, `ps -A -o RSS,NAME` +
`pm list packages -3` → `am kill` (un solo IPC `for…done`) a terceros
por RSS (tope 25, excluye nuestra app y el juego) y **stats antes/después**
(procesos A→B, RAM X→Y±Δ) en la línea de boost — `BoostJuegos` (8 tests
JVM). Salidas `ERR` del shell ya no cuentan como modo rendimiento.

**v1.55.0 — M8.1 JUEGOS Y RENDIMIENTO**: panel «Juegos y rendimiento»
(`PanelJuegosActivity`, juegos por `CATEGORY_GAME`) con boost al lanzar:
limpieza (`killBackgroundProcesses`), No Molestar (restaurado al salir) y
modo rendimiento (`GameManager` → Shizuku `cmd game mode performance`).
Al volver: fps reales con `dumpsys gfxinfo` vía
`ManosShizuku.comandoPanel` → `RendimientoJuegos` clasifica
fluido/regular/tirones (9 tests JVM). Permisos:
`KILL_BACKGROUND_PROCESSES`, `ACCESS_NOTIFICATION_POLICY`.

**v1.54.0 — M7.12 CONEXIÓN MOCHY**: «reproduce \<canción\>» en el chat →
`interpretarOrden` (query) → `MusicControl.abrirReproduccion` →
`MEDIA_PLAY_FROM_SEARCH`+`SearchManager.QUERY` primero a
**Mochy-Music** (`VoicePlayActivity`, hecha para asistentes; busca y
reproduce en línea), si no a quien responda. `<queries>` en manifest;
estado en el diálogo de música; botón «En línea» en el reproductor.
Sin copiar código GPL de Mochy (solo su interfaz de intents).

**v1.53.0 — M7.11 VOZ + REPRODUCTOR**: (1) fix «al iniciar no usa la
voz de Daniela» — `esperarMotor` (hasta 2 s), reintento en segundo plano
tras fallo de carga (máx. 5) y espera de la bandera `sintetizando`
(600 ms) en `VozDaniela.hablar`; (2) **reproductor propio**
(`MusicaLocal` + `Reproductor` + `ReproductorActivity`, entrada
Herramientas → Mi reproductor): MediaPlayer de plataforma sin deps
nuevas, biblioteca MediaStore con permiso en pantalla, play/pausa,
saltos, salto por barra, repetición NO/TODO/UNA y aleatorio; música
seguida al salir de la pantalla. Sin copiar código de Mochy-Music
(GPL-3.0); v1 sin notificación de sistema (siguiente paso).

**v1.52.0 — M7.10 MEMORIA VIVA**: (1) payload de `onPensamiento`
gana `animo`+`franja`; (2) `GroqRepository.generarPensamiento(contexto)`
— turno corto vía `llamarAPI` con instrucción «PIENSO EN VOZ ALTA…»,
sin historial/herramientas; (3) `DiarioStore` (nuevo,
`data/local/DiarioStore.kt`: SharedPreferences JSON, máx.60 entradas
fecha+tipo+texto, `bloque()` para prompt) escrito desde ChatActivity
(cuerpo/caída y logro de misión) y desde
`ChatViewModel.pensamientoAutonomo(json)` (pensamiento final, tras la
LLM con respaldo fijo); (4) `bloque(DiarioStore)` inyectado en
`llamarAPI` (online) y `construirSystemPromptLocal` (offline) →
continuidad entre sesiones. Pruebas:107/107 + todo correcto + SIN
ERRORES (assert de contexto real en carga_real).

**v1.51.0 — M7.9 CONCIENCIA**: «se siente sin conciencia» →
iniciativa+atención+continuidad. JS: `CONC`/`concienciaPulso`/
`concienciaPensar` en animate (periodo60–108 s sin azar; prioridades
caida<60s > logro/rango > silencio>300s > madrugada > ánimo >
cansancio > curiosidad/general), `CONC_FRASES` (40 frases tsundere),
`concienciaContacto()` desde `setEmotion`/`reactToTap`, eventos desde
`iniciarCaida`/`completarMisionCuerpo`/rank-up. Puente nuevo
`AndroidBridge.onPensamiento(json)` → AvatarView/Controller →
ChatActivity `pensamientoLlegado` (enfriamiento45 s, no interrumpe
Loading/Speaking/TTS, aplica emoción) → ChatViewModel
`pensamientoAutonomo` → `saveMessage` → burbuja+TTS+historial
(continuidad). Hooks `__concEstado/__concPoner/__concPulso/
__concPensar`; harness registra `onPensamiento`. Pruebas:106/106 +
todo correcto + SIN ERRORES (5 tests de conciencia).

**v1.50.0 — M7.8 VIDA AUTÉNTICA**: fix «se bugueo sus expresiones»
(la sincronía del cuerpo pisaba la emoción del mensaje) + prioridad
`emocionExplicitaRestante` (Kotlin25 s) vs `emocionInterna` +
`fijarEmocion/aplicarEmocionInterna/descontarEmocionExplicita`.
Motor `VIDA` (animo0..1 con valencia por emoción, eventos ±, deriva):
`vidaPulso` en animate → `vidaElegir` por banda (≥0.62 ríe `reir`,
≤0.36 llora `llorar`/`suspirar` — gestos NUEVOS con pose de sollozo —,
medio micro-gestos), periodos por sin() SIN azar. Postura emocional en
`applyInteractiveHeadPose` (sad encorvada/happy erguida/angry tensa).
`playGesture(name, deVida)`: los gestos de vida no congelan paseo/
gym (`gestoDeVida` excluido de las puertas L1865/L1883). Hooks
`__vidaEstado/__vidaPoner/__vidaInterna/__vidaAvanzar/__vidaPulso`.
Pruebas:105/105 + todo correcto + SIN ERRORES (5 tests de
comportamiento M7.8 en carga_real).

**v1.49.0 — M7.7**: detalle EXTREMO en los muebles — sub-piezas por
mueble en `construirMundo` (bloque «M7.7: DETALLE EXTREMO» + puerta
inline): puerta con bisagras/placa/junta en `partesPuerta` (giran con
la hoja), librero con listones+base+libros tumbados, cama con
costura/patas/canales, mesita con doble tirador, escritorio con
cajón/teclado/cuaderno/lápices, silla con almohadilla/botones,
cortinas con pliegues como HIJOS de la cortina, guardarropa con
paneles, sillón capitoné, flecos de alfombra, bujes del rack,
travesaños del banco y rosácea de la lámpara.104/104 + todo correcto
+ SIN ERRORES.

**v1.48.0 — M7.6**: 2ª pasada de detalle de la habitación —15
grupos nuevos en `construirMundo` (bloque «M7.6: MÁS DETALLE»):
guardarropa, rincón de lectura (sillón+alfombra oval+lámpara de pie
con PointLight), luces de cadena sobre la cabecera (14 bombillas +
luz), corcho con notas, percha con camisa, interruptor+regleta,
zapatillas de gimnasio, maceta colgante, ventilador de techo, pelota
de pilates, mancuernas y borde de alfombra. Decorativas: sin prefijo
`obj_` (los toques siguen mapeando solo a OBJ_POS). Pruebas:103/103 +
todo correcto + SIN ERRORES.

**v1.47.0 — M7.5 (feedback del usuario)**: (1) **freeze tras
caerse** («se levanta y ya no se mueve»): `iniciarCaida` tiraba
`caminata.alLlegar` y ponía `'quieta'`; la misión caminar avanza por
callbacks de llegada → nadie reanudaba y el paseo está bloqueado con
misión activa. Fix: la caída ya **no toca** la caminata (la rama de
caída gobierna la raíz el tiempo que dure); al levantarse continúa
hacia el mismo destino. Reproducido con el test nuevo (código viejo:
`quieta`/`1.7→1.7`; fix: `camina`/`3.6→13.6`). (2) **Encuadre
inicial**: era frontal plano a6.4 m (borde del piso + vacío en cuadro)
→ ahora `MUNDO_CAM_DEF = yaw0.42 pitch0.30 radio4.6` + `CAM_LIM`
(yaw±1.15, pitch0.10–0.78, radio2.6–5.4) + piso6.4 + techo nuevo.
(3) **Detalle**: 10 piezas (fotos, macetas, despertador, zapatillas,
alfombrilla, mochila, libros al suelo, pizarra, cesta, cartel).
Pruebas:102/102 + todo correcto + SIN ERRORES.

**v1.46.1 (crash reportado)**: `DetectorDePulso` tumbaba la app con
`AIOOBE length=10 index=10` en `bucleDeLectura`: la energía se
acumulaba indexada por MUESTRA (`dentro` hasta 160) en un array de
10 tramas por bloque → fix `sumas[dentro]`→`sumas[trama]` + hilo
blindado (`InterruptedException` capturado y `catch` global que apaga
el detector, según el contrato de la clase). Lección: en este bucle,
`dentro` cuenta muestras (0..159) y `trama` indexa el array (0..9);
no confundir los dos contadores.

**v1.46.0 — M7.4 (feedback del usuario)**: **Modo Evolución** —
eficiencia hasta **×1000** como SISTEMA (no un multiplicador fijo):
9 rangos por práctica bruta (×2→×1000; umbrales 0/20/60/140/300/600/
1100/2000/3400 s), racha ×2 a los 120 s continuos (se pierde al caer o
a los 15 s parado), metas de vida cotidiana (mover 60 s, practicar
120 s, tocar 5 objetos → +60 s de bono), sin tiempo muerto (energía
gasta ×0.5 y regenera ×2), resiliencia al dolor (+0.04 por lastimadura,
umbral ×0.5→×0.75). Persistido en `localStorage` (`mundoModo`,
`evolucionEstado`). Herramientas → «Modo de entrenamiento» con 3
opciones; `window.modoExtremo` sigue vivo como envoltorio. Pruebas:
100/100 + todo correcto + carga_real SIN ERRORES.

**v1.45.0 — M7.3 (feedback del usuario)**: (1) **la cámara por fin
se mueve en el celular** — causa raíz: `AvatarView` es un `WebView` con
`onTouchEvent=false`, así que el navegador nunca ve toques y todo debe
entrar por la capa nativa de `ChatActivity`; ahora horizontal orbita,
vertical inclina (eje 2, que no se usaba), pellizco hace zoom, doble
toque resetea y el toque hace raycast de objetos (`tocarObjetoMundo`).
(2) **La deformación imposible murió**: `HUESOS_CON_OFFSET` no tenía
piernas (el `+=` acumulaba cada frame → split de las capturas); además
`vigilarDeformacion` compara cada hueso contra `LIMITES_ANATOMICOS` y,
si se pasa → `dolorCuerpo('posición imposible')` (diario + cara + 5 s
de enfriamiento). (3) **Modo entrenamiento extremo**
(Herramientas→Avatar, persistido): práctica ×3, envolvente ×0.55,
caídas cada mitad. Pruebas: 98/98 + todo correcto + carga_real SIN
ERRORES.

**v1.44.0 — M7.2 (feedback del usuario)**: la cámara se mueve de
verdad en el celular (gestos en `window` + `touch-action:none`); la
caída **nunca se congela** (poseTick antes del return del gimnasio);
ella anima **sus propios huesos** (`updateCuerpoPropio`: piernas,
brazos al paso, pelvis/columna; brazos abajo con calibración del signo
— adiós pose T y adiós arrastre) sin clips importados; **instinto de
supervivencia** determinista (esquiva con energía, absorbe con
equilibrio, cae si se agota, avisa cansancio) expuesto en
`getMundoState().instinto`; saludo por la hora real al entrar y
emoción facial coherente con su estado (WORRIED si cansada, HAPPY
caminando). **No hay redes neuronales** en el producto (el LLM del chat
no controla el cuerpo); la ruta de aprendizaje motor está descrita en
la sección «Ruta de aprendizaje motor» de este documento.
Pruebas: 94/94 + todo correcto + carga_real SIN ERRORES.

**v1.43.0 — M7.1 (feedback del usuario)**: la física **ya la afecta a
ella** (empujón/tombo por la pelota con raíz intacta, muebles sólidos
que nadie atraviesa, límites respetados tras el impacto); **existen
día/noche/hora reales**: 6 franjas con la hora del teléfono, luces base
que bajan de noche, cielo vivo por la ventana (sol/luna/estrellas),
reloj de pared con manecillas reales y hora en el HUD; **la cámara sí
se mueve en el teléfono** (`touch-action: none` + captura de puntero;
gestos con nombre y hooks `__camSim`/`__camOrbit`); **borrado múltiple**
de animaciones (casillas + «todas» + una confirmación); habitación con
detalle de las fotos (pared terracota con yeso, ratán, capas de cama,
bombillas colgantes, banco+runner, pampas, repisa con libros).
Pruebas: 90/90 + todo correcto + carga_real SIN ERRORES.

**v1.42.0 — M7 (spec del usuario)**: en **su mundo** no corre NADA
importado ni el idle (solo movimientos propios: misiones, paseo, poses,
gestos; `playVrma`/`ensayarClip` rechazan con motivo y entrar corta el
clip activo); **progresión bebé → humano normal restaurada** (arranca
arrastrándose 0.55/−0.3/0.4 y llega a caminar humano en etapas 3+, con
`Etapa` CONOCER→USAR→CAMINAR→INVENTAR); **físicas reales** en el cuarto
(gravedad, rebote, rozamiento, empuje al chocar con ella — deterministas,
paso fijo 1/60); **cámara movible** (arrastre = órbita, rueda/pellizco =
zoom, tap = interactuar, reset al entrar); habitación mejorada con
**fotos de referencia reales** (vigas, alfombra vintage, repisa
iluminada, cama crema/terracota, ratán); **«Borrar animaciones
importadas»** en Herramientas (solo `!incluida`, confirmación, `borrar` +
refresco del catálogo). VRM sin tocar (raíz + emociones faciales).
Pruebas: `prueba_mundo` 85/85, `ejecutar_pagina` todo correcto,
`carga_real` SIN ERRORES (incluye negativa de clip y física de la
pelota: caída, asentado, rebote de pared).

**Estado anterior — v1.41.0 — M6.3 (histórico)**: ella **empieza caminando** con
postura humana normal (escala 1 / inclinación 0 siempre; la progresión es
velocidad 0.8→1.8), **se mueve AUTÓNOMA por su cuarto** (paseo determinista
de6 puntos/esperas fijas) y esos segundos se acumulan como práctica real
(`CuerpoStore.acumularPractica`, sin XP) → `Etapa` reordenada a
CAMINAR→CONOCER→USAR→INVENTAR (motorDe y XP `cuerpo_+id` siguen cuadrando).
Dolor/caídas/alcance/umbrales intactos («lo demás»). El harness
`carga_real.mjs` ya simula ~90 s con reloj falso y verifica el
`{"tipo":"practica"}` del paseo.
**v1.40.2 — dos bugs críticos cazados con el nuevo test de carga real**
(`carga_real.mjs`, ejecuta la página en Node): (1) `getMundoState` sin cerrar
desde M2 → bloque M4 entero muerto tras `return` (gimnasio/HUD/habilidades
fantasma); (2) `currentVrm.userData` undefined (three-vrm no lo crea) →
`setMundo(true)` tiraba en `sombraMundo` = el «Uncaught TypeError: Can…» del
usuario y **mató el sync M6.1** (por eso las proporciones seguían mal).
Restaurados ambos cierres/guards; el toast ahora muestra stack (2 líneas).
Reglas para el futuro: **cualquier cambio en el motor pasa por
`carga_real.mjs`** (no basta node --check: este bug sobrevivía a pruebas
estáticas porque solo se ve ejecutando la página).
**v1.40.1 — fix visual de proporciones** (bug «se ve cortada / proporciones
raras»): `cuerpoNivel` solo se mandaba en algunos caminos — entrar al mundo
desde gimnasio/objetos/autonomía la dejaba en etapa 0 (escala 0.45 + inclinación
−0.35). Fix: **pull al entrar** (motor emite `{tipo:'sincronizar'}` →
`sincronizarCuerpo()`), sync también en hooks de gimnasio/objetos, **reset de
escala/inclinación al salir** del mundo, y postura de bebé suavizada a
0.55/0.70/0.87 (−0.30/−0.18/−0.07) en Kotlin + motor con paridad testeada.

**Actualización 1.40.0 (M6 — aprende como un bebé):** piso seguro (poses
por ESCALA, jamás Y negativa; caminata `max(0,…)`), progresión de bebé
humano en 6 etapas (`Cuerpo.EtapaCorporal`, umbrales 0/60/180/360/600/900
s de práctica real) que cambia postura/velocidad visibles; **dolor**
(`Cuerpo.deformaria` ↔ `dolorCuerpo`: para, retrocede, rechaza sin XP y
anota en el diario); **caídas** deterministas (`intervaloCaida` 12/25 s →
`iniciarCaida` → se levanta → diario); **alcance** por etapa
(`noLlega` ↔ fallo «no llego todavía» en `reaccionObjeto`, meta USAR
alcanzable). Puente nuevo `onCuerpoEvento`; sync completo con
`sincronizarCuerpo()` (nivel+etapa+etapaCorporal). Paridad Kotlin↔motor
testeada. Pruebas **80/80** y **33/33**. `versionCode` 58.

**Actualización 1.39.0 (M5 — su cuerpo y su cuarto):** sin azar (gestos
aleatorios eliminados, reposos en rotación fija, caminata solo con
propósito) y sin saltitos (seno firmado con amplitud por **nivel real**
1..10 = segundos de caminata medidos). Primera misión de 4 etapas:
`conocer` (5 poses de raíz) → `usar` (3 objetos) → `caminar` (30 s reales)
→ `inventar` (movimientos propios deterministas), XP en
`Entrenador.CUERPO` y etapa solo avanza si la misión ES la suya
(`CuerpoStore.misionCumplida`). Interacción con TODO el cuarto + ventana:
toque (raycast `obj_*`) o voz (`OrdenDeObjetos`) → `window.interactuar`
camina hasta el objeto y reacciona (puerta con bisagra-grupo, cortinas,
lámpara manual, reloj con hora real…); cada una es un hecho en el diario
(`onObjetoTocado`). Autonomía prioriza el cuerpo. Puntos de entrada:
`domain/cuerpo/` (`Cuerpo`, `OrdenDeCuerpo`, `OrdenDeObjetos`),
`CuerpoStore`, hooks en `ChatActivity` + `interpretarCuerpo` en el VM.
Pruebas **70/70** y **27/27**. `versionCode` 57.

**Actualización 1.38.1 (fix):** `OrdenDeHabilidades` línea 53 — el
`filter` del catálogo de primitivas no declaraba el parámetro del lambda
(`$s` sin resolver). Único error de `compileDebugKotlin` de 1.38.0;
`versionCode` 56.

**Actualización 1.38.0 (M4 — capacidades, creación, identidad,
autonomía):** entrenamiento de TODAS sus capacidades medibles: drills de
memoria/identidad (`Entrenador.HABILIDADES`, XP solo con hecho verificado,
`HabilidadStore.drill` con 3 intentos); **crear**: composición de primitivas
reales (`CompositorDeHabilidades`) y **código JS de verdad** suyo (bloque
` ```marionett-habilidad `, validado con `new Function`, guardado en
`files/habilidades/*.js`, ejecutado en Worker SIN red/bridge; XP = tiempo
REAL medido por Kotlin, 1–30 s × ppu); **diario de identidad** solo con
hechos reales (`IdentidadStore` → «¿qué has aprendido?» determinista);
**autonomía** (`solicitarEntrenamientoAutonomo` a los ~45 s de reposo → elige
la menos entrenada con cooldown 10 min; «para» cancela todo). Punto de entrada:
`ChatViewModel.interpretarHabilidades`/`verificarDrillActivo` +
`ChatActivity.autonomiaSolicitada/validarYGuardarCodigo`. Pruebas **56/56**
y **26/26** (+5 suites Kotlin). `versionCode` 55.

**Actualización 1.37.1 (calidad visual del cuarto):** cuarto rediseñado
CON DETALLE (piso de madera texturizado, zócalos, ventana con montantes y
cortinas, puerta con picaporte, librero con libros, cama completa, escritorio
con laptop y silla, planta, reloj, póster, alfombra, lámpara colgante; rincón
de gimnasio con espalderas, rack con barra y discos, pesas, espejo) + luz
real (sol con sombras que sombrea también a ella, lámparas de noche, paletas
de franja con sol/lámparas). Entrenamiento VISIBLE: paso vivo en la caminata
(nada de deslizarse), salto 0.26 m con squash & stretch, sentadilla profunda
y correr con rodillas; cámara encuadrada SOLO durante la misión (con fix del
drift de la vista ociosa), ella se gira de frente y un **HUD** cuenta
«SALTOS 7/10» + celebración «¡MISIÓN CUMPLIDA! +XP». Pausa/salir → pose
neutra. Pruebas **44/44** y **22/22** (+17 checks de calidad). `versionCode`
54.

**Actualización 1.37.0 (M2+M3 — su gimnasio):** rincón de gimnasio en
`AvatarWebView.html` (tapete + mancuernas) + lógica pura `js/mundo_juego.js`
(`MISIONES`, `xpDe`, `Gimnasio`). **M2 — misiones MEDIBLES + XP honesto:**
«entrena saltos/sentadillas 15/correr 30 segundos» o «ve al gimnasio» (si
fuera del mundo, entra sola); una rep = un ciclo REAL contado por el motor,
correr cuenta segundos reales, meta acotada (3–60 reps / 5–300 s) y a la
vista en `getMundoState`; el ÚNICO camino a XP es
`AndroidBridge.onMisionCumplida` al completar, con fórmula única `xpDe`
(saltos/sentadillas 2/rep, correr 1/seg) y `EntrenadorStore` que **recalcula
al cargar** (prefs manipuladas no inflan); abortar (parar/salir) sin premio;
mismas puertas de la vida propia (pausado/gesto/baile/habla congelan).
**M3 — libertad + diario verificable:** «ve al gimnasio»/«entrena» sin tipo →
`elegirTipo()` (la que menos entrena hoy; empates: rotación del día);
«muéstrame tu diario» / «¿cuánto XP tienes?» →
`ChatViewModel.interpretarEntrenamiento` con cifras del libro + sello
«Verificado», SIEMPRE sin modelo. Nuevos puros con tests:
`domain/entrenamiento/OrdenDeEntrenamiento.kt` + `Entrenador.kt` +
`data/local/EntrenadorStore.kt`; tests `OrdenDeEntrenamientoTest` (6) +
`EntrenadorTest` (7) → **275 tests**. Ganchos: `ChatActivity`
(EMPEZAR/PARAR tras el bloque del mundo + wiring `onMisionCumplida`),
`ChatViewModel` (DIARIO/XP), `Consciencia.CUERPO` + línea del gimnasio,
`AvatarController/AvatarView` (callbacks con guard `released`).
**Banco JS recreado y en verde** en `analisis/jspruebas/`:
`prueba_mundo.mjs` (31/31: lógica, contrato JS↔Kotlin, invariantes TDZ/
raíz-solo/salida limpia) + `ejecutar_pagina.mjs` (18/18: `node --check` del
módulo + APIs + ganchos); **sin navegador en el sandbox** → la escena real
la verifica el dispositivo. `versionCode` **53**.

**Actualización 1.36.0 (M1 — su mundo):** modo cuarto 3D en AvatarWebView.html
(`setMundo`/`getMundoState`), día/noche por hora real, deambular raíz-solo con las
puertas de la vida propia. Reglas: los huesos NO se tocan al pasear (solo
scene.position/rotation); variables del mundo declaradas ANTES de animate() (TDZ 1.15);
al salir SIEMPRE posición origen + initialAvatarYaw + resetAvatarView; correr
`analisis/jspruebas/prueba_mundo.mjs` y `ejecutar_pagina.mjs` ante cualquier cambio del
motor. Ruta CERRADA en 1.37.0: M2 (misiones medibles + XP honesto) y M3 (libertad +
diario verificable) hechos — ver Actualización 1.37.0.


**Actualización 1.35.0 (A17 — iniciativa vital):** `IniciativaVital` (pura) decide avisos
autónomos por notificación: batería urgente/baja (5%/15%, cooldowns 2 h/6 h, cargar
cancela), manos Shizuku dormidas tras reinicio (12 h, solo si antes estuvieron LISTAS),
silencio 0–6 h. Injerto al inicio de `ProactiveMessageWorker.doWork` con try aislado;
memoria antispam en prefs `vida_iniciativa_prefs`. Reglas: un aviso por ciclo como
máximo; jamás inventar hechos no medidos; no añadir avisos nuevos sin cooldown y sin
respetar el silencio nocturno.


**Actualización 1.34.0 (A16 — la vida):** `domain/vida/` {Vitalidad, Espejo, VidaActual}.
El ViewModel «late» al inicio de cada turno (AgentSelfState + ManosShizuku.estado() + hora)
y ambos prompts reciben «TU SITUACIÓN AHORA MISMO» (internet/cerebro, batería, manos,
franja) + transición consumible («se te fue el internet», batería ≤15 sin cargar,
«enchufaron»). El Espejo inyecta autorreconocimiento en la ruta OCR de pantalla cuando el
texto contiene «Marionett». Reglas: solo verdades MEDIDAS llegan al prompt (nada de que el
modelo adivine el entorno); la transición se menciona una vez; sin OCR no hay espejo (la
ruta de visión pura no afirma presencia de ella). VidaActual.reiniciar() es solo de tests.


**Actualización 1.33.0 (A15 — la Consciencia):** `core/personality/Consciencia.kt` (pura):
autoconocimiento anclado a capacidades REALES + límites honestos, gustos/disgustos propios
y 5 ambiciones ordenadas (la 1.ª apunta al A16). Responde ella misma las preguntas canónicas
sobre sí (conservadora, frase entera) vía `procesarComandosRapidos`; el alma viaja en ambos
prompts (bloque completo en Groq, corto <600 chars en Gemma, anexados en TsunderePersonality).
Reglas: no añadir capacidades que no existan en el código (anti-fabulación con prueba);
no recitar el bloque; cualquier capacidad nueva (p. ej. A16) debe añadirse a CUERPO.


**Actualización 1.36.8 (A14.8 — Recuperador de Shizuku):** el usuario eligió el
camino C (automático total). `service/RecuperadorShizukuService.kt` (servicio de
Accesibilidad + `@xml/recuperador_shizuku_service` + strings label/descripción +
`<service>` con `BIND_ACCESSIBILITY_SERVICE` en el manifiesto) rehace solo: wifi
(`Settings.Panel.ACTION_WIFI` → interruptor; respaldo notificaciones → tile corto),
depuración inalámbrica (`adb_wifi_enabled==0` → Opciones de desarrollador → fila
«Depuración inalámbrica» → switch) y el botón «Start»/«Iniciar» de Shizuku oficial
hasta `pingBinder()` (en 13.5.4 «Iniciar» abre el diálogo mDNS de `AdbDialogFragment`: scroll al botón, clic, botón-puerto si aparece, espera de `StarterActivity`; trazas en `logcat -s Recuperador`; fix 3: cierra Ajustes y reordena el chat antes de lanzar — Android bloqueaba en silencio el arranque desde segundo plano (BAL)); éxito → Toast + `REORDER_TO_FRONT` al chat (try/catch); fallo →
Toast con el paso exacto que se quedó. Matcher puro `service/RecuperadorNodos.kt`
(textos verificados en RikkaApps/Shizuku 13.5.4: `home_start_wireless_adb.xml` y
`WadbNotEnabledDialogFragment`; match por texto — «Reiniciar» no cuenta) con test
`RecuperadorNodosTest` → **27 tests**. Disparador: `ManosShizuku` rama APAGADO →
`solicitar()`; sin servicio activo la petición queda pendiente y la guía añade la
línea de activación (Ajustes → Accesibilidad). Límites: emparejado perdido = manual;
tile de respaldo asume HyperOS; `BACK` solo con Ajustes/Sistema encima. `versionCode` 52. **Probado en el POCO X7 Pro**: la cadena completa corre sola (confirmado por el usuario).

**Actualización 1.36.7 (A14.7 — wifi mata a Shizuku):** el usuario
confirmó la mecánica: sin wifi Android apaga la depuración inalámbrica →
muere la sesión adb → muere el servidor Shizuku → mueren los servicios
«manos» (inherente al modo inalámbrico; sin root/USB no hay alternativa).
`ManosShizuku`: (1) `AVISO_WIFI_MATA_SHIZUKU` se añade a la respuesta de
WIFI_OFF y AVION_ON; (2) estado APAGADO + WIFI_ON/AVION_ON →
`GUIA_DORMIDO_POR_WIFI` (recuperación concreta) en vez de la guía genérica;
(3) WIFI_OFF + «el proceso murió» → mensaje honesto del escenario
esperado. `versionCode` 51; política intacta (21 tests).

**Actualización 1.36.6 (A14.6 — abrir cualquier app, más manos):** tres
quejas del usuario en POCO X7 Pro. (1) «abre X» solo funcionaba con apps de
la lista: `<queries>` declaraba 5 paquetes fijos → añadido MAIN/LAUNCHER +
`Apps` (resolutor puro por etiqueta) para chat y agente. (2) «vuelve atrás»
y «toca en X,Y» cerraban Marionett: la inyección le pegaba al chat en
primer plano → `ComandoUi.PonerSegundoPlano` + `moveTaskToBack` antes de
inyectar (callback `ManosShizuku.antesDeInyectar`); si persiste un crash
real, recoger `adb logcat -d -b crash` (causa no confirmada sin log). (3)
«comandos limitados» → +9 órdenes (avión, datos, rotación, volumen,
pantalla ON) con verificación. `versionCode` 50; tests 13+4+4.

**Actualización 1.36.5 (A14.5 — diagnóstico cerrado):** el logcat del
usuario confirmó el NPE de ROM (`LoadedApk.makeApplicationInner`, igual que
#2629 —su mismo modelo—): la **Shizuku 13.6.0** falla en MediaTek/HyperOS
porque el helper nace sin `bindApplication()` y `getProcessName()` es null
(Shizuku-API **PR #80**; fix **PR #610** cerrado sin merge; sin release
corregida). Solución: **Shizuku 13.5.4** (confirmada en HyperOS). El aviso
de «sin conexión» ahora la indica cuando el Registro muestra ese NPE.
`versionCode` 49; `ManosPolicy` y las 13 pruebas sin cambios.

**Actualización 1.36.4 (A14.4 — reintento que relanza):** con el pre-wake
de A14.3 el usuario siguió fallando en Shizuku **13.5** (#1198 no aplica).
Leído `UserServiceManager`: un arranque muerto en silencio deja el registro
`starting=true` **30 s** y en ese lapso todo `bindUserService` solo espera
**sin relanzar** — el reintento de A14.2 era inútil en ese caso.
`limpiarEnlace()` (unbind con `remove=true`) borra el registro antes de
**cada** intento. El aviso manda el paso decisivo — **reiniciar Shizuku con
la app ABIERTA** (el puente necesita el binder que el servidor le pasa al
arrancar) — y pide la línea «ShizukuServiceStarter» del Registro de Shizuku
(«provider is null» = puente; «NPE makeApplication» = ROM, #1198).
`versionCode` 48; `ManosPolicy` y las 13 pruebas sin cambios.

**Actualización 1.36.3 (A14.3 — puente del enlace):** con el servidor Shizuku
en LISTO y permiso concedido, `bindUserService` no conectaba («sin conexión (2
intentos)»). El fuente de Shizuku muestra que el proceso «manos» entrega su
binder **a través de la app Shizuku** (proveedor `sendUserService`; issue
RikkaApps/Shizuku#475, confirmado por RikkaW: «Shizuku app helps UserService to
send its binder to Shizuku server»). `ManosShizuku.despertarAppShizuku` envía
antes del primer enlace un broadcast dirigido (`rikka.shizuku.intent.action.REQUEST_BINDER`
→ componente `moe.shizuku.manager.receiver.ShizukuReceiver`, con
`FLAG_INCLUDE_STOPPED_PACKAGES`) que arranca ese proceso sin abrir interfaz. El
aviso de fallo (`avisoFalloEnlace`) distingue «sin conexión» (puente: abrir
Shizuku; si fue tras tocar el wifi → issue #2443: **13.6.0 deja los UserService
colgados tras cambios de wifi — workaround reinstalar 13.5.4**; reiniciar
Shizuku) de «el proceso murió al ejecutar» (no se repite nada). Issues de
contexto: #2629 (bindUserService nunca conecta en POCO X7 Pro), #2753
(autorización rota tras reiniciar el servidor en HyperOS 2). Corregido 400→500
ms en la descripción de A14.1. `versionCode` 47. Sin cambios en `ManosPolicy`
(13 pruebas).

**Actualización 1.36.2 (A14.2 — enlace recuperable):** en `ManosShizuku`,
`ejecutarComando` devuelve ahora `ResultadoShell` (Ok/Fallo con causa) y
reintenta **una vez** el enganche al proceso «manos» —releyendo la conexión
tardía; segundo intento con tope de 5 s— antes de avisar. **La ejecución no se
repite jamás**: si el servicio murió en medio de un comando, se informa con la
excepción, no se vuelve a pulsar. El aviso al chat incluye la causa concreta y
los pasos (esperar/repetir; Shizuku Detener → Iniciar). Deriva de un informe
real en el POCO: «No pude engancharme…» con Shizuku en LISTO tras instalar
1.36.1. `versionCode` 46. Sin cambios en `ManosPolicy` ni en las 13 pruebas.

**Actualización 1.36.1 (A14.1 — verificación de efecto):** el `OK:` del shell solo
acreditaba que el proceso terminó, no que el teléfono cambió. Tras cada orden,
`ManosPolicy.comandoVerificacion` (lista blanca, solo lectura) y `evaluarVerificacion`
leen `wifi_on`/`bluetooth_on`/`zen_mode`/`screen_brightness`/`test -s`/`pidof` y la
respuesta distingue CONFIRMADO / SIN_CAMBIO (muestra el dato leído) / SIN_DATO (se
confiesa); 3 reintentos con 500 ms. El pantallazo pide además el escaneo de galería
(`MEDIA_SCANNER_SCAN_FILE || :`). Sin lectura posible (atrás/inicio/pantalla/toque)
se mantiene la confirmación de siempre. `versionCode` 45. Pruebas: `ManosPolicyTest`
(13). Pendiente de probar en el POCO X7 Pro.

**Actualización 1.32.0 (A14 — manos Shizuku):** Marionett opera el teléfono con los
privilegios de shell que presta Shizuku (sin root): pantallazo a galería, `am force-stop`,
wifi/bluetooth/no molestar/brillo, atrás/inicio/apagar pantalla y `input tap` (semilla del
piloto visual). Reglas: el LLM jamás fabrica comandos — solo `ManosPolicy.comandoShell`
(lista blanca por construcción, argumentos saneados, pruebas anti-inyección); política
conservadora (preguntas y >8 palabras van al modelo, única excepción: estado de Shizuku);
sin órdenes destructivas en la lista. Piezas: `domain/manos/ManosPolicy.kt` (pura),
`manos/ShizukuShellService.kt` (uid shell, AIDL, tope 15 s), `manos/ManosShizuku.kt`
(estado/permiso/enlace y guías HyperOS: reinicio de Shizuku, candado Xiaomi del input).
Enchufe en `procesarComandosRapidos` tras archivos. Leer `docs/MANOS_SHIZUKU.md` antes de
tocar esto. Pendiente: probar en el POCO X7 Pro real.


MarionettAssistant es una app Android escrita principalmente en Kotlin. Combina chat online/offline, Gemma local, análisis privado de pantalla y documentos, estudio de ingeniería, automatización local de WhatsApp, recordatorios y un avatar conversacional. El proyecto tiene dos módulos Gradle: `:app` y `:localengine`.

La mayor parte del alcance acordado está implementada en el código fuente.

**Estado de validación real (04/11/2026, versión 1.11):** 127 pruebas unitarias y lint sin errores; antes, 31/10/2026 (versión 1.1): se instaló JDK 21 + Android SDK Platform 36 en un entorno de análisis y se ejecutó la cadena completa. Resultado: `compileDebugKotlin` correcto, **53 pruebas unitarias con 0 fallos**, **`lintDebug` con 0 errores** (antes 14) y APK debug generado. La primera compilación requería más memoria de la disponible (1,9 GB) y hubo que añadir swap; con 8 GB no hace falta.

Lo que **sigue sin verificarse**: ejecución en hardware, entrega real de WhatsApp, calidad de las respuestas de los modelos, consumo de batería y pruebas instrumentadas. No confundas «compila y pasa tests» con «probado en un teléfono».

### Informe más reciente de la persona usuaria

La persona usuaria indica que **probó las funciones y funcionan correctamente, salvo programar mensajes de WhatsApp**. Al llegar la hora, WhatsApp se abre automáticamente con el mensaje en el compositor, pero no se envía. En Marionett, la programación aparece con estado **«Requiere revisión en WhatsApp»**. La persona confirma que el título del chat coincide y no vio ningún toast. El teléfono es de la familia **Xiaomi/Redmi/POCO**; faltan modelo exacto, Android, MIUI/HyperOS, versión de WhatsApp y estado de bloqueo de pantalla. Esto es un **reporte de campo de la usuaria**, no una ejecución reproducida por el entorno de desarrollo.

Este caso es el pendiente funcional principal. No quites las barreras de seguridad para forzar el envío. Revisa la sección 6 antes de modificar WhatsApp.

**Actualización 1.19 (primeras funciones de las propuestas):** cuatro implementadas con prueba.
(1) **F0**: el baile ya no se sincroniza contra el ritmo inventado del hash del título —
`MusicUiState.bpmParaClip` vale 0 mientras el BPM no se haya medido, y `setTempoObjetivo(0)` devuelve
el clip a 1,0× (antes rechazaba el 0, así que quitar una calibración dejaba la velocidad vieja).
(2) **F8**: `aplicarClip` acepta una mezcla 0..1 y se cruza la pose al entrar (0,4 s) y al salir
(0,25 s); medido: 136° de salto en un fotograma → <12°. (3) **F2**: `PreferenciasClips` con favoritos
(pesan doble) y vetos (no salen nunca) en `SharedPreferences`, solo el nombre del archivo.
(4) **F3**: `SeleccionDeClips.pedidoDeBaile` reconoce «baila <nombre>» desde chat y voz, con
`buscar` tolerante a erratas y sin acentos. Falta la galería completa (F1) con duración y ritmo:
requiere medir cada clip una vez y guardarlo. Verificado: 171 pruebas / 0 fallos, lint 0/141,
banco JS 78/78, 172/172 clips.

**Actualización 1.18.2 (análisis ejecutando la página real):** 73 comprobaciones de interacción
(**73/73**) y los 172 clips del pack (**172/172**, 0 NaN, 0 atravesando el suelo). Seis defectos
corregidos, todos con prueba: (1) el baile con música podía elegir un clip de 0,33 s o de 163 s —
ahora se exige entre 1,5 s y 35 s con hasta 4 reintentos; (2) un reposo apagado mientras cargaba
aparecía igual, porque la comprobación se hacía solo al pedirlo — ahora se repite al terminar de
cargar; (3) `playVrma` devolvía `true` aunque el clip se hubiera descartado y avisaba a Kotlin de un
arranque que no ocurrió; (4) `clock.getDelta()` sin tope hacía saltar el mundo al volver del segundo
plano — tope de 0,1 s; (5) la caché de `.vrma` no tenía límite — ahora 24 con descarte del más
viejo; (6) un catálogo con JSON roto borraba el bueno. Añadido `window.pausarVidaPropia(boolean)`
(congela los gestos espontáneos; sin esto las medidas se contaminan, porque «estirar» levanta los
brazos 98°). Informe y propuestas: `analisis/INFORME_ANALISIS_1.18.2.md`.

**Actualización 1.18 (música muerta):** dos causas.

1. El control usaba el controlador del **sondeo**, que solo existe si el servicio de notificaciones está vinculado. En HyperOS se pierde → `null` → «no hay ninguna app sonando». Ahora `NowPlayingWatcher.sincronizarSesiones(context)` consulta `MediaSessionManager` **a demanda**; solo hace falta el permiso, no el servicio vivo. `pedirReconexion()` llama a `requestRebind` al volver a la pantalla.
2. `MusicReactionController` **apagaba el baile procedural** cuando había clips importados. Si el clip no arrancaba, no había baile. Premisa falsa: `updateDance()` ya sale si `vrma.activo`. Ahora el procedural se enciende siempre y el clip lo sustituye mientras dura.

Reglas:
- **Nunca** condicionar el baile procedural a que existan clips.
- Las órdenes se resuelven consultando sesiones en el momento, no leyendo una caché del servicio.
- `getActiveSessions` devuelve instancias nuevas: comparar por `sessionToken`.

**Actualización 1.17 (control de música):** Marionett controla Spotify, Pulsar o cualquier app con sesión de medios, por chat o voz.

Reglas que no deben romperse:
- **La política es conservadora a propósito** (`MusicCommandPolicy`): preguntas, frases de más de 6 palabras y órdenes ambiguas sin contexto **no** se interceptan. Un falso positivo le roba el mensaje al modelo.
- Se comparan frases ya normalizadas en **ambos** lados (`FRASES` se deriva de `FRASES_CRUDAS`).
- `MediaController` **no tiene `release()`**: solo se suelta la referencia.
- `getActiveSessions` devuelve instancias nuevas cada 1,5 s: comparar por `sessionToken`, nunca por objeto.
- Sin acceso a notificaciones no hay sesión → se responde «no hay ninguna app de música sonando».

**Actualización 1.16 (deformación al terminar un clip):** `restaurarReposo()` copiaba la pose de **mundo** (`base.quat`/`base.pos`) en las propiedades **locales** del hueso. Con la escena rotada 180° por `rotateVRM0` (el avatar es VRM 0.x) cada hueso se quedaba girado 180° y el pie a 2,31 m.

Reglas que no deben romperse:
- **Mundo ≠ local.** Para devolver un hueso a su sitio usar `quatLocal`/`posLocal`/`escLocal`. Si hay que partir de una pose de mundo, reconstruir con `mundoInverso * deseado` (como hace `aplicarClip`).
- `capturarReposo()` guarda las tres versiones (mundo, local e inversa del padre). No borrar ninguna.
- **Probar cualquier cambio del rig con la escena rotada 180°**, que es el caso real (VRM 0.x). Mi banco anterior no lo hacía y por eso no veía el fallo.
- `getAvatarState().poseDesvio` debe volver a ~0° al terminar un clip. Si no, hay deformación.

**Actualización 1.15 (el avatar desapareció, corregido):** fallo introducido en 1.14: `let anchoVisto` / `let altoVisto` se declaraban al final del script, pero `asegurarTamano()` se usa desde `animate()`, que corre antes → `ReferenceError` en el primer fotograma → `renderer.render` nunca se llamaba → pantalla sin avatar.

Reglas que no deben romperse:
- **Toda variable que lea el bucle debe declararse ARRIBA**, antes de `animate();`. Un `let` al final del script es una trampa de TDZ.
- **Ejecutar `analisis/jspruebas/ejecutar_pagina.mjs` antes de entregar** un cambio del motor: es el único banco que ejecuta la página completa. Valida renders > 0 y errores de bucle = 0.
- El bucle tiene `try/catch`: informa una vez por `AndroidBridge.onAvatarError` y sigue dibujando. No quitarlo.
- `window.onerror` / `unhandledrejection` publican a Kotlin; la app avisa en pantalla.

**Actualización 1.14 (avatar deformado y volteado):** reglas nuevas:

- **Nunca sumar rotaciones a huesos sin una base limpia.** `restaurarBaseOffsets()` corre al principio de cada fotograma y devuelve `HUESOS_CON_OFFSET` a su `quatLocal` de reposo. Si se quita, la deformación vuelve en segundos (medido: 135° en 10 s).
- `capturarReposo()` guarda `quatLocal` y `posLocal`; son la base. No borrarlos.
- **El orden del bucle importa:** idle/clip (absoluto) → después sumas (baile, gestos, mirada). Al revés, el idle borra el baile.
- La cámara no baja de `z=4.2` (dentro de la malla se ve deformado) ni pasa de 6.4; el giro se limita a ±135° y ambos vuelven solos a los 7 s.
- `getAvatarState()` informa `camaraZ`, `giroAvatar`, `idleActivo`, `aspect`: úsenlos antes de suponer.

**Actualización 1.13 (auditoría completa):** ver `docs/AUDITORIA_CODIGO.md`. Reglas nuevas que no deben romperse:

- **`actualizarCatalogoAnimaciones()` se llama en `onCreate`**, no solo al importar. Si se quita, el motor se queda sin catálogo y desaparecen reposos automáticos y baile con clips.
- **`motorListo` ≠ `avatarListo`.** `onEngineReady` llega antes que el VRM. No volver a marcar `avatarListo` en `onEngineReady`.
- Todo clip pedido mientras el VRM carga debe pasar por `clipPendiente`; si no, se pierde.
- El baile de la música se pide con **`motivo = "baile"`**; con otro motivo el respaldo procedural no salta.
- **El módulo `:localengine` existe** y no aparece si solo se buscan `app/src`. `LocalToolDispatcher` vive ahí.

**Actualización 1.12 (el diagnóstico se rompía a sí mismo):** el botón «Comprobar animaciones» fallaba con `First argument to DataView constructor must be an ArrayBuffer`.

**La causa:** `cargarVrmaDesdeUrl()` devuelve el `.vrma` **ya interpretado y cacheado** (`{json, bin}`), no un `ArrayBuffer`. El diagnóstico le pasaba ese objeto a `parseGlb()`. **Solo rompía el diagnóstico**; la reproducción real usaba la interfaz correcta.

Regla: al escribir código de diagnóstico, **leer la interfaz del cargador**, no suponerla. `interpretarDato()` acepta `ArrayBuffer`, vistas de bytes o el objeto ya interpretado. Es el mismo error de método que el fallo de `vrm.userData`: probar contra una imitación en vez de contra la pieza real.

**Actualización 1.11 (fallo crítico de animaciones, corregido):** ninguna animación `.vrma` se reproducía en el teléfono.

**La causa:** `vrm.userData` **no existe** en el objeto `VRM` de three-vrm 2.0.3 (solo hay `gltf.userData`). `capturarReposo()` hacía `vrm.userData.marionettReposo = reposo` y lanzaba `TypeError`, que quedaba oculto dentro de un `try/catch`. Resultado: el avatar se veía bien pero todo clip fallaba con «el avatar todavía no está listo».

Reglas que no deben romperse:
- **Nunca** escribir en `vrm.userData`. El reposo vive en `repososPorAvatar` (WeakMap); `obtenerReposo(vrm)` es la única puerta de entrada.
- Al probar el motor en Node, **construir el objeto VRM sin `userData`**: ese era el defecto del banco de pruebas anterior.
- Si un clip falla con música, `MusicReactionController.descartarAnimaciones()` devuelve el baile procedural. No se puede quedar sin baile.
- `window.diagnosticarVrma` publica el informe por `AndroidBridge.onDiagnostico` (el WebView no devuelve promesas).

**Actualización 1.9 (todas las animaciones en uso):** 151 de 172 clips se usan sin que nadie los pida.

- **`medirCierre(clip, vrm)`** en `vrma-loader.js`: compara posiciones de todos los huesos en t=0 y t=duración. ≤3 cm = bucle; si no, se hace una vez. **No hay tabla de nombres**: se mide al cargar.
- **Reposos automáticos** en el motor: cada 22–50 s si está ocioso (`puedeHacerReposo` excluye música, fiesta, habla, escucha y gestos). `maxVueltas` 1–3 para bucles; `bucle = false` para los 9 que no cierran.
- **`AnimationTriggers`** (dominio puro): saludo/despedida solo si el mensaje **es** eso (rechaza preguntas; acepta vocativos) y explicación si la respuesta tiene estructura. 10 pruebas.
- **Interrupción**: `interrumpirReposo()` se llama al enviar un mensaje.
- Interruptor «Reposos: sí/no» en `SharedPreferences("MarionettAnimaciones")`.

Reglas que no deben romperse:
- El catálogo que se manda al motor es `[{ruta, categoria}]`, no una lista de rutas.
- `medirCierre` deja el rig en reposo al terminar; si se olvida, el avatar se queda en la pose final del clip medido.

**Actualización 1.8 (baile sincronizado y suelo):** dos piezas nuevas en `assets/js/vrma-loader.js`.

- **`estimarTempo(clip)`**: autocorrelación del rebote de cadera (60 Hz) para sacar el BPM propio del clip, su fase y una confianza. Respaldo: energía angular de los huesos si la cadera no se mueve. Medido: 62 de 63 bailes con pulso; control contra el JSON de Let's Groove (125 reales) → 118–124.
- **`calcularSuelo(clip, vrm)`**: cuánto subir al avatar en cada fotograma para que el pie más bajo no baje del reposo; suavizado asimétrico (sube 60 ms, baja 350 ms) y solo hacia arriba.
- **Velocidad**: `escala = bpmCanción / bpmClip`, limitada a 0,6×–1,6×, interpolada y con `tiempo %= duración` al repetir. Arranque en un golpe usando la fase.
- **Ritmo a mano**: `MusicReactionPolicy.decide(..., bpmOverride)` + `claveTema()`; se guarda en `MarionettMusica` como `bpm_<título|artista>`.
- **Elección**: `VrmaLibrary.elegirBaile(nombres, aleatorio)` da 1 % a cada `Rare…` y reparte el 99 % entre el resto. `aleatorio` se pasa desde fuera para poder probarlo.

Reglas que no deben romperse:
- `escala` se aplica **al tiempo acumulado**, no a la duración del clip; y al hacer el módulo hay que resetear, no reiniciar el mixer.
- El suelo se suma a `hips.position.y` **después** de `aplicarClip`, nunca dentro del clip.
- `estimarTempo` y `calcularSuelo` se ejecutan **una sola vez por carga** (se cachean en el clip); `calcularSuelo` además deja el rig en reposo al terminar.

**Actualización 1.7 (animaciones `.vrma` reales):** el avatar reproduce clips importados desde el teléfono con un cargador propio, `assets/js/vrma-loader.js`. **Corrige la 1.6**, que daba por imposible cargar `.vrma` sin subir three-vrm a 2.1.x: no hace falta el plugin de pixiv.

Reglas que no deben romperse:
- La conversión es `local = inversa(mundo_del_padre_en_reposo) · (D · rotación_en_reposo)`. **Al padre REAL del hueso**, no al padre humanoide: el rig tiene un nodo intermedio y usar el padre humanoide daba 100 mm de error.
- `capturarReposo(vrm)` se llama **antes** de `attachIdleAnimation`. Si se captura después, el «reposo» es una pose del idle y todo sale torcido.
- Con un clip activo: se apaga el idle, `applyGesturePose` y `updateDance` salen temprano, y `setDance` detiene el clip. Al parar, `detenerVrma()` reengancha el idle.
- Validación de archivos en `VrmaLibrary.esVrmaValido`: cabecera GLB + versión 2 + extensión `VRMC_vrm_animation` buscada en crudo (sin `org.json`, que no existe en las pruebas JVM).
- Nombres saneados: `../../evil.vrma` → `evil.vrma`.
- **La app se entrega sin animaciones**: el paquete que compartió la persona usuaria mezcla el pack de pago de FUDASTORE, coreografías convertidas de videos y restos de Nerumi. Ver `analisis/ANIMACIONES_ENCONTRADAS.md`.

**Pendiente conocido:** no hay detección de suelo. En 53 de 172 clips (sentarse, tumbarse, agacharse) el pie se aleja >5 cm del reposo y puede hundirse en la escena. Los bailes de pie no lo sufren.

**Actualización 1.6 (avatar expresivo y música):** el avatar tiene 14 emociones, 11 gestos procedurales con gestos espontáneos, 5 estilos de baile, modo fiesta y reacción automática a lo que suena en el teléfono. **Verificado en 1.6:** `testDebugUnitTest` con **98 pruebas, 0 fallos** y `lintDebug` con **0 errores / 135 avisos**. Sigue **sin probarse en hardware**.

Reglas de esta función que no deben romperse:
- **El BPM es estimado**, derivado por hash FNV del título + artista (rango 72–148). No se analiza el audio: hacerlo exigiría `RECORD_AUDIO` y `Visualizer` (deprecada). No vendas esto como «detección del pulso real».
- **`NowPlayingWatcher` no guarda nada**: lee paquete, título, artista y `isPlaying` de la sesión de medios y lo deja en un `StateFlow`. El permiso es el de *acceso a notificaciones* (`Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS`), se explica antes de pedirlo y sin él no pasa nada.
- **Los gestos y el baile se aplican después de `currentVrm.update()`** porque el clip de idle fija `autoUpdateHumanBones = false`. Si se mueve ese bloque, el cuerpo se congela.
- La altura base de la cadera vive en `hips.userData.baseY`; sin eso el desplazamiento se acumula.
- Preferencias en `MarionettMusica`: `dance_with_music` y `party_with_music`, ambas apagadas por defecto.

**Animaciones `.vrma` (investigado, no añadido):** ver `docs/ANIMACIONES_LIBRES.md`. Resumen: el motor empaquetado (three-vrm **2.0.3**) no trae `VRMAnimationLoaderPlugin`, y el plugin oficial **no existe para 2.0.3** (arranca en 2.1.0). El paquete gratuito de pixiv/VRoid (7 `.vrma`) prohíbe redistribuir los archivos de forma extraíble, así que **no se empaqueta**. Las vías limpias son convertir material **CC0** (Quaternius, KayKit) o **CC BY 4.0** (AIST++) con un cargador propio, en una etapa posterior.

**Actualización 1.5 (imágenes en el chat):** el compositor acepta imágenes. El camino es `PickedImageLoader` (reducción a 1.280 px) → OCR → perceptor (si hay RAM) → `ScreenDigestBuilder` con `DigestSource.IMAGE` → motor de chat elegido. **La imagen nunca sale del dispositivo** y no se guarda: el turno queda como `[foto] pregunta` y no escribe memoria de largo plazo. Reglas que no deben romperse: validar MIME en `ImageAttachmentPlan` (rechaza SVG), no reactivar la visión de Gemma sin pedirla, y liberar los bytes y la miniatura al enviar, al quitar o en `onDestroy`.

**Actualización 1.4 (descarga del perceptor):** el tamaño y el SHA-256 del catálogo estaban mal (`1_156_342_768` / `ccba1e8b…`); los correctos son **`1_156_349_952`** y **`87114d13…5903cf8c4`**, verificados descargando el archivo completo y calculando su hash. Además se corrigieron dos fallos del mismo camino: la verificación pendiente se quedaba colgada al reabrir el diálogo y el job de seguimiento se cancelaba a sí mismo. **Antes de tocar esas constantes, confirmar `x-linked-size` y `x-linked-etag` del `resolve` de la revisión fijada y recalcular el hash del archivo descargado.**

**Actualización 1.3 (perceptor conectado):** el análisis de pantalla ya usa el camino rápido: huella de pantalla → OCR de ML Kit → descripción del perceptor FastVLM (solo lo no textual) → Gemma **texto**. Ese camino no reconstruye el motor de Gemma y se mide en ~1–1,5 s en frío y <300 ms si la pantalla no cambió. `analyzeScreen()` con visión de Gemma queda solo como respaldo cuando el OCR no puede decodificar la captura. **Actualización 1.2:** se añadió el modelo de percepción **FastVLM 0.5B** (1,16 GB) con descarga verificada; en esa versión todavía no estaba conectado.

**Actualización 1.1:** el envío programado ya no falla a la primera. Ahora usa un bucle de reconciliación de 15 s, comprueba el bloqueo de pantalla, reintenta el clic en el contenedor del botón y **guarda un código de etapa** (`WhatsAppSendDiagnostics`) que la app muestra en «Ver o cancelar». Ese código distingue «nadie atendió el mensaje» de «se intentó y falló una comprobación», que es justo lo que faltaba para diagnosticar. Sigue pendiente confirmarlo en el dispositivo de la persona usuaria.

### Último trabajo fuente

- «Marionett, actívate»: palabra clave/transcripción on-device, servicio de micrófono foreground, notificación persistente, overlay Chibi, diálogo temporal con Groq tras la palabra clave, TTS español local si existe, comandos de dormir, cierre/tacto y reposición del micrófono habitual.
- La boca del Chibi se dibuja proceduralmente en `ShimejiLipSyncView.kt`; usa rangos de texto `UtteranceProgressListener.onRangeStart` y un pulso aproximado si el motor TTS no informa rangos. El cuerpo mantiene un balanceo leve. No es lip-sync fonema por fonema y no analiza audio entrante.
- Se añadió un parser independiente `ShimejiWakePhraseParser.kt` y tests JUnit para frases de activación/extracción/sueño. Esos tests nuevos no se confirmaron en una compilación completa.

## 1.1 Ruta de aprendizaje motor (pregunta del usuario: ¿redes neuronales?)

**Estado actual: NO hay redes neuronales controlando el cuerpo.** El
cuerpo es código determinista (física, caminata procedural con huesos,
instinto); el único modelo de ML en producción es el LLM del chat
(LITERT local o Groq), que NO toca el motor. El «entrenamiento» del
cuerpo es progreso medido en stores (segundos reales de práctica), no
actualización de pesos.

**Cómo se mejoraría «increíblemente» (plan realista, por orden):**
1. **Imitación (behavior cloning)**: grabar/demostrar mocap o clips de
   referencia, mapear observaciones (fase del paso, velocidad, inclinación)
   → objetivos de articulaciones; una MLP pequeña (2×64) entrena en
   minutos–horas con MSE. Épocas típicas: **50–300 épocas** sobre
   ~10⁴–10⁵ muestras hasta converger.
2. **Refuerzo (PPO/SAC) en un simulador propio** (física ya escrita:
   pelota, gravedad, colisiones): recompensa = avanzar sin caerse +
   gasto energético mínimo. Pasos necesarios: **10⁶–10⁷** (horas en GPU);
   épocas de actualización ~**1000–5000**. Da andares que la imitación
   no cubre (recuperarse de empujones = ya tenemos el ensayo).
3. **Ensamblado en el APK**: la política final es una red de pocos KB
   (pesos float32 cuantizados) que corre en el hilo del motor de forma
   **determinista** (mismas entradas → mismos pasos), sin azar y sin
   enviar datos afuera. Entrenamiento NUNCA en el teléfono: se entrena
   fuera y se publica con la app (como los pesos de un modelo).

**Tendones/huesos del VRM**: three-vrm ya expone todos los huesos
humanoides (los usa `updateCuerpoPropio`) y los **spring bones**
(pelo/skirt con física de resorte = «tendones» secundarios) corren
automáticos en `currentVrm.update()`; se pueden modular por expresión.

## 2. Reglas de producto, privacidad y costo

Estas decisiones fueron aceptadas explícitamente y deben conservarse en cualquier cambio:

### Costos y credenciales

- **Regla general: no gastar dinero.** No desplegar servicios, no probar llamadas reales de chat/búsqueda/web, no asumir que una cuota gratuita garantiza costo cero y no pedir ni incluir claves/tokens en el chat, documentación o ZIP.
- **Única excepción explícita de posible consumo:** la sesión Shimeji, una vez activada localmente por la palabra clave, puede enviar a Groq la transcripción y el contexto temporal necesario. Nunca se envía audio crudo; en esa modalidad no hay fallback a Gemma. No hacer una llamada real de prueba sin autorización explícita para esa prueba concreta.
- `app/build.gradle.kts` puede leer `GROQ_API_KEY` desde `local.properties` para desarrollo. `local.properties` no se empaqueta. Una clave inyectada en `BuildConfig` no debe considerarse secreta dentro de un APK público; no agregues credenciales para “hacer que funcione”.
- La búsqueda web integrada del chat puede usar cuota del proveedor. Respeta el mismo límite $0 en pruebas.

### Enrutamiento de modelos (es una decisión importante)

| Flujo | Motor/ruta permitida |
|---|---|
| Chat habitual **Automático** | Groq online y Gemma local/offline o fallback conforme al enrutador existente. |
| Chat habitual **Groq** | Groq; requiere conexión/configuración y no debe cambiar silenciosamente a Gemma. |
| Chat habitual **Gemma local** | Gemma local; nunca envía la conversación a Groq. |
| Captura/compartición de pantalla | **Siempre Gemma local**, en línea o sin conexión; no Groq ni Gemini/cloud. Solo analiza al preguntar, no hace inferencia visual continua. |
| Estudio/documentos | **Siempre Gemma local**, en línea o sin conexión. Fuente y resultado solo se guardan en biblioteca al confirmarlo expresamente. |
| WhatsApp `@Marionett` | Gemma local; sin Groq, nube, memoria del chat de Marionett ni acceso a la base privada de WhatsApp. |
| Shimeji por voz | STT y detección on-device. Después de «Marionett, actívate», Groq recibe texto y contexto temporal; sin audio crudo y sin fallback local. |

No cambies estos flujos por la preferencia global del chat.

### Otras restricciones explícitas

- Si Android no ofrece reconocimiento on-device compatible (incluido español), Shimeji no debe activarse ni cambiar a STT remoto. El TTS Shimeji selecciona una voz española instalada que no requiere red; si no existe, muestra la respuesta sobre el Chibi sin audio.
- La sesión de voz no se persiste en Room. El repo de esa sesión no usa memoria/RAG, herramientas ni búsqueda web.
- Historial habitual limitado a 5.000 mensajes. Conversaciones y recuerdos están excluidos de backup/transferencia según las reglas Android existentes; conserva estas exclusiones al añadir datos.
- Los prompts online/offline se separan; el system prompt protegido no debe desplazarse al recortar el historial. No pedir ni mostrar razonamiento interno/cadena de pensamiento.
- Los documentos se procesan localmente. Los formatos incompatibles se abren en otra app; no fingir análisis.
- WhatsApp estándar únicamente (`com.whatsapp`). La persona debe enviar desde el botón **Enviar de WhatsApp** el comando saliente `@Marionett`; entonces la respuesta local puede enviarse automáticamente al mismo chat si las comprobaciones pasan. La programación de un mensaje único es la excepción de mejor esfuerzo que intenta pulsar Enviar por Accesibilidad.
- Exámenes/simulacros son cuestionarios completos con solucionario separado (no interactivos), generados por bloques para respetar límites del modelo local. La biblioteca es privada y solo guarda resultados bajo confirmación expresa.
- Integrales: resultado numérico aproximado si no se reconoce una primitiva. No presentar el parser como CAS completo.
- Avatar de chat: conservar reacciones/tacto, mirada, giro/zoom/reset, TTS y el paso de eventos al compositor/chat. El avatar debe quedar por delante del chat y sin marca superior.

## 3. Capacidades incluidas en el código

### Chat, personalidad y herramientas

- Selector persistente Automático/Groq/Gemma local.
- Núcleo de personalidad compartido con prompts online/offline. La variante local es compacta y tiene pocos ejemplos.
- Function calling online con herramientas locales: búsqueda en recuerdos/notas o mensajes previos cuando la petición lo autoriza, consulta de hora/zona local, guardar nota solo con orden explícita y abrir apps de una allowlist. La búsqueda web se ofrece solo por petición clara y es remota; no probar con llamadas reales bajo la política $0.
- Room almacena conversaciones/mensajes del chat habitual; hay una búsqueda de mensajes previos y límite de retención de 5.000.

### Gemma y multimodalidad local

- Instalador de Gemma 4 E2B cuantizado, alrededor de 2,59 GB, con URL/revisión fijada, verificación de tamaño y SHA-256 y consentimiento de descarga. Se recomienda Android reciente y 8 GB o más de RAM.
- LiteRT-LM Android `0.17.1` encapsulado por `:localengine`. `LocalModelRepository` comparte un único motor para evitar instancias concurrentes; serializa inferencias y lo cierra tras dos minutos sin uso o al cerrar repositorios.
- Captura por MediaProjection: fotograma reciente de hasta 1.280 px en su lado mayor, en memoria volátil; Gemma recibe imagen más pregunta, sin historial/RAG/herramientas. Se borra el buffer al completar, detener o fallar.
- Estudio genera apuntes, mapa conceptual, clase, examen/simulacro, tablas y gráficos de datos. Biblioteca en `noBackupFilesDir`, guardado/borrado explícitos.
- Documentos: PDF (primeras cinco páginas renderizadas), imágenes, TXT/Markdown, DOCX, CSV, XLSX; límites de tamaño/texto/páginas. Las citas dependen de la extracción y son orientativas.
- Ingeniería: función real y gráfica; Simpson compuesto con 2.000 subintervalos; algunas primitivas simbólicas de polinomios y formas elementales. Unidades, dominio, discontinuidades e integrales impropias requieren revisión; no es CAS general.

### Voz y avatar

- Micrófono habitual automático tras permiso, apagado manual persistente y pausa durante TTS/background según los flujos existentes.
- Shimeji: el permiso de overlay y de Accesibilidad son permisos distintos. Para Shimeji se usa overlay; para WhatsApp no se requiere overlay.
- Shimeji: `SpeechRecognizer.createOnDeviceSpeechRecognizer`, foreground service tipo micrófono, indicador/notification persistente, parsers de wake/sleep. Reconocimiento por segmentos, no detector DSP de bajo consumo; puede usar batería. No inicia automáticamente desde `BOOT_COMPLETED`; puede requerir habilitación tras reiniciar.
- Tras despertar, conversación temporal con Groq por texto. TTS offline español cuando disponible. La boca Chibi acompaña los rangos de texto del TTS con fallback rítmico, no fonemas exactos; el cuerpo tiene un balanceo sutil.
- Avatar VRM: controlador y vista web con reacciones, mirada, expresiones y gestos. Los recursos Three.js/VRM están bajo `app/src/main/assets`.

### WhatsApp, mensajes programados y tareas

- `WhatsAppAccessibilityService` limitado a eventos de `com.whatsapp`. La persona debe habilitarlo en Ajustes → Accesibilidad y dar consentimiento dentro de Marionett. No se consulta la base privada.
- Para `@Marionett`, el comando debe aparecer como mensaje enviado por la persona, empezando con el prefijo. El servicio usa Gemma local y valida chat/comando antes de actuar.
- Programación única: número internacional, título esperado exacto, texto y hora local. WorkManager inicia el intento. Si está permitido, abre WhatsApp con `wa.me`; Accesibilidad debe confirmar encabezado, compositor y botón Enviar. Si no confirma, deja borrador y estado de revisión. Android/OEM puede retrasar o bloquear el intento; no se garantiza entrega.
- Permiso de notificaciones se exige en Android 13+ para el aviso de respaldo. La disponibilidad de Accesibilidad, pantalla interactiva y el estado del sistema afectan el intento.
- Recordatorios y rutinas locales usan WorkManager/notificaciones; no son alarmas exactas y Android puede retrasarlos. La app no debe afirmar que una notificación fue recibida.

## 4. Arquitectura y flujo de llamadas

```text
ChatActivity (UI, permisos, lifecycle, avatar)
  └── ChatViewModel (estado del chat, modos y casos de uso)
        ├── GroqRepository (HTTP remoto Groq; solo rutas permitidas)
        ├── LocalModelRepository (serializa acceso al motor local)
        │     └── :localengine / LiteRtLmBridge (LiteRT-LM Gemma)
        ├── OfflineModelInstaller (DownloadManager, verificación tamaño/SHA-256)
        ├── LocalDocumentReader + LocalDocumentTextFormatter (SAF/extracción local)
        └── PersonaKernel / AgentIntentPolicy / LocalAgentToolCatalog

StudyActivity ── LocalModelRepository + StudyPrompts + StudyLibrary + EngineeringMath
ScreenShareSessionService ── fotograma volátil ── ChatViewModel.analyzeScreen ── Gemma
WhatsAppAccessibilityService ── interfaz visible WhatsApp ── Gemma local
ShimejiAssistantService ── STT on-device ── GroqRepository.responderSesionVoz + TTS local
Workers ── tareas/rutinas y mensaje WhatsApp programado
AppDatabase/Room ── mensajes habituales, metadatos y memoria (sujeto a reglas de privacidad)
```

`ChatActivity` contiene bastante lógica de permisos y coordinación de servicios; no es una vista puramente declarativa. Es grande (múltiples miles de líneas): modifica de forma incremental y revisa el ciclo de vida (`onResume`, `onPause`, `onStop`) para no reactivar micrófonos o servicios incompatibles.

La sesión local Gemma se comparte globalmente mediante `SharedLocalModelEngine` y un `Mutex`; no crees un segundo motor independiente por función sin rediseñar memoria/serialización.

## 5. Mapa de archivos clave

### Entrada, UI y chat

- `app/src/main/java/com/example/marionettassistant/ui/chat/ChatActivity.kt` — Activity principal; binding, permisos, quick actions, rutas a Estudio/WhatsApp/Shimeji, TTS y coordinación con servicios. Revisa call sites antes de tocar.
- `.../ui/chat/ChatViewModel.kt` — estado del chat, selección/rutas de modelo, documentos, preguntas de pantalla y coordinación de inferencia.
- `.../ui/chat/Chatadapter.kt` — lista de mensajes.
- `.../domain/model/ChatMessage.kt`, `ConversationState.kt` — modelos de UI/dominio.
- `app/src/main/res/layout/activity_main.xml` — pantalla principal.

### Personalidad/agente y repositorios

- `.../core/personality/PersonaKernel.kt`, `TsunderePersonality.kt` — prompts y personalidad.
- `.../domain/agent/AgentIntentPolicy.kt`, `LocalAgentToolCatalog.kt`, `MetacognitiveController.kt` — autorización/intención y tools.
- `.../data/remote/GroqRepository.kt` — llamadas HTTP a Groq; contiene ruta normal y `responderSesionVoz(...)` separada.
- `.../data/local/LocalModelRepository.kt` — serializa chat/documentos/pantalla/WhatsApp con LiteRT-LM.
- `.../data/local/OfflineModelInstaller.kt` — descarga/verificación de Gemma.
- `.../data/local/VisionPerceptorCatalog.kt` — catálogo del perceptor visual rápido (FastVLM 0.5B): URL fijada a commit, tamaño, SHA-256, licencia y validadores puros.
- `.../data/local/VisionPerceptorInstaller.kt` — descarga/verificación del perceptor con el **mismo procedimiento que Gemma** (consentimiento, DownloadManager, tamaño exacto, SHA-256, borrado, cancelación y sondeo de progreso).
- `localengine/src/main/java/com/example/marionettassistant/localengine/LiteRtLmBridge.java` — puente Java LiteRT-LM; `LocalToolDispatcher.java` ejecuta tools locales.

### Estudio/documentos/datos

- `.../ui/study/StudyActivity.kt`, `FunctionGraphActivity.kt`, `FunctionPlotView.kt`.
- `.../study/StudyPrompts.kt`, `EngineeringMath.kt`, `StudyLibrary.kt`.
- `.../data/local/LocalDocumentReader.kt`, `LocalDocumentTextFormatter.kt`.
- `.../AppDatabase.kt`, `MemoriaDao.kt`, `data/local/dao/*`, `data/local/entities/*`.
- `app/src/main/res/xml/backup_rules.xml`, `data_extraction_rules.xml` — conservar exclusiones sensibles.

### Servicios y workers

- `.../service/MarionettService.kt` — servicio general existente.
- `.../service/VoiceRecognitionService.kt` — reconocimiento de voz del chat/pantalla.
- `.../service/ScreenShareSessionService.kt` — captura local MediaProjection.
- `.../service/ShimejiAssistantService.kt`, `ShimejiWakePhraseParser.kt`, `ShimejiLipSyncView.kt` — palabra clave, overlay, Groq texto temporal y labios.
- `.../service/WhatsAppAccessibilityService.kt`, `WhatsAppAutomationPrefs.kt`, `WhatsAppScheduledMessageInput.kt`, `WhatsAppScheduledMessagePrefs.kt`, `WhatsAppScheduledMessageScheduler.kt`, `WhatsAppScheduledMessageNotification.kt` — automatización de accesibilidad y programación. Leer el flujo completo antes de editar.
- `.../worker/WhatsAppScheduledMessageWorker.kt`, `LocalActionReminderWorker.kt`, `ProactiveMessageWorker.kt` — WorkManager.

### 5-bis. Perceptor visual: pipeline rápido (implementado en 1.3)

Orden real de ejecución en `ChatViewModel.analizarPantallaLocal()`, de la etapa más barata a
la más cara. Se elige con `ScreenAnalysisPlan.decide(sameFrameAndQuestion, perceptorInstalled,
availableRamMb, ocrAvailable, lowMemory)`:

| Ruta | Cuándo | Qué se ejecuta |
|---|---|---|
| `CACHED` | misma huella de pantalla y misma pregunta | se reutiliza la última respuesta (~10 ms) |
| `OCR_AND_VISION` | perceptor instalado y ≥ `MIN_RAM_FOR_VISION_MB` (2.400 MB) sin presión | OCR → perceptor → digest → Gemma texto |
| `OCR_ONLY` | perceptor no instalado, poca RAM o presión de memoria | OCR → digest (sin bloque visual) → Gemma texto |
| `VISION_FALLBACK` | el OCR no pudo decodificar la captura | `analyzeScreen()` con visión de Gemma (ruta lenta, 10–30 s) |

Reglas que no deben romperse al tocar esto:

1. **El perceptor vive en su propio motor** (`localengine/VisionPerceptorBridge.java`), nunca
   en el de Gemma: si se comparte, cargarlo vuelve a destruir y recargar los 2,59 GB.
2. `VisionPerceptorRepository` se autoexcluye (`describe()` devuelve `null`) cuando el modelo
   no está instalado o falla; el análisis **siempre** puede terminar con OCR solo.
3. Se libera tras 120 s sin uso para no retener ~1,7 GB. No adelantar ese cierre: recargarlo
   cuesta más que dejarlo tibio durante una sesión de pantalla.
4. `ScreenDigestBuilder.systemInstruction()` marca la pantalla como **datos no confiables**.
   No quitar esa defensa: el texto de la pantalla puede contener instrucciones maliciosas.
5. `ScreenOcrReader` usa la variante **bundle** de ML Kit (`com.google.mlkit:text-recognition`),
   no la de Play Services: así funciona sin red y sin GMS, a cambio de ~13 MB en el APK.
6. `installer.modelFile` ya es la ruta verificada; no reconstruirla.

## 6. Problema abierto prioritario: WhatsApp programado abre borrador, no envía

### Comportamiento reportado

- La tarea se dispara sola; WhatsApp abre el chat y el texto aparece como borrador.
- La interfaz de mensajes programados enseña **`Requiere revisión en WhatsApp`**.
- La usuaria dice que el título configurado coincide exactamente y que no apareció toast.
- Teléfono de familia Xiaomi/Redmi/POCO; modelo, Android/MIUI/HyperOS y WhatsApp pendientes.

### Flujo actual esperado

1. `WhatsAppScheduledMessageScheduler.schedule(...)` persiste el registro privado y encola un `OneTimeWorkRequest`.
2. `WhatsAppScheduledMessageWorker.doWork()` marca la programación vencida y evalúa las condiciones previas: consentimiento local, Accesibilidad habilitada en Ajustes, WhatsApp estándar instalado, `PowerManager.isInteractive` **y `KeyguardManager.isKeyguardLocked`** (añadido en 1.1: `isInteractive` no detecta el bloqueo de pantalla). El primer motivo que falla se guarda como etapa (`ACCESSIBILITY_OFF`, `WHATSAPP_MISSING`, `SCREEN_OFF`, `KEYGUARD_LOCKED`).
3. Si la ruta automática está habilitada, muestra aviso, registra `WORKER_STARTED` y abre un `ACTION_VIEW` `wa.me/<phone>?text=<text>` registrando `WA_OPEN_REQUESTED`; una excepción se registra como `WA_OPEN_FAILED`.
4. `WhatsAppAccessibilityService.onAccessibilityEvent()` procesa eventos de WhatsApp. `tryProcessScheduledMessage()` inspecciona la ventana y busca compositor/texto registrado.
5. **Bucle de reconciliación (1.1):** en lugar de un único `sleep` de 400 ms, el servicio reintenta durante 15 s (`SCHEDULED_UI_TIMEOUT_MS`, paso de 500 ms) leyendo la ventana de WhatsApp desde `AccessibilityWindowInfo` (no solo `rootInActiveWindow`). Solo pulsa Enviar cuando coinciden **título del chat**, **texto exacto del compositor** y **botón reconocido**; si el nodo no acepta el clic, prueba hasta tres ancestros `clickable`. Cualquier otro desenlace deja el mensaje para revisión con su etapa (`TITLE_MISMATCH`, `TEXT_MISMATCH`, `SEND_NOT_FOUND`, `CLICK_FAILED`).
6. Si el servicio no reacciona en absoluto, el despacho caduca y se registra `SERVICE_TIMEOUT` (antes quedaba un genérico `NEEDS_ATTENTION` sin motivo).
7. Si Android/OEM no permite abrir automáticamente, la notificación abre el borrador para que la persona lo revise y pulse Enviar manualmente.

**Diagnóstico legible:** `WhatsAppSendDiagnostics` define los códigos y los clasifica (`reachedService`, `stalledBeforeService`, `isResolved`). La app los traduce en «Ver o cancelar» con `whatsapp_stage_*`. Nunca se guarda texto, teléfono, título ni captura: solo el código.

### Hipótesis que el siguiente agente debe verificar, no dar por ciertas

- El servicio puede no estar ligado/recibir la ventana activa aunque Ajustes marque Accesibilidad como habilitada.
- Puede haber carrera entre la apertura `wa.me`, la carga del chat y el callback `AccessibilityEvent`; el root/compositor puede no estar disponible cuando el worker de servicio lo reconsulta.
- IDs/nodos, etiquetas o acciones de clic del compositor/botón pueden haber cambiado en la versión instalada de WhatsApp.
- HyperOS/MIUI puede pausar o restringir Accesibilidad/WorkManager/actividad en segundo plano. Batería sin restricciones puede ayudar, pero **no se ha demostrado** que sea la causa.
- El worker usa `PowerManager.isInteractive`, que indica pantalla interactiva pero no garantiza que el dispositivo esté desbloqueado; no se debe asumir que el estado de bloqueo está comprobado.
- La comprobación del servicio de Accesibilidad consulta `Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES`; eso confirma la preferencia del sistema, pero no necesariamente que el servicio esté conectado y recibiendo eventos en ese instante.
- El worker guarda un estado genérico `NEEDS_ATTENTION`; en algunas ramas (p. ej. ventana activa nula tras el retardo de asentamiento) no se muestra un toast específico. El estado actual no discrimina claramente la causa.
- Un estado `STATUS_SENT` solo acredita que `performAction(ACTION_CLICK)` devolvió true; no es recibo de entrega por WhatsApp.

### Próximos pasos recomendados

1. Pedir modelo exacto, Android/MIUI/HyperOS, versión de WhatsApp, pantalla bloqueada/desbloqueada y confirmar si el toggle del servicio sigue activo justo antes/después de la hora.
2. Probar exclusivamente con un chat propio/de prueba, pantalla encendida y desbloqueada; confirmar estado de la notificación y de **Ver o cancelar**. Cancelar cualquier prueba antes de repetir para evitar duplicados.
3. Añadir diagnóstico no sensible, estable y visible en el detalle de la programación: etapas `worker_started`, `wa_opened`, `accessibility_event_seen`, `root_found`, `composer_found`, `title_match`, `text_match`, `send_button_found`, `click_result`. **No guardar el texto, teléfono, título, contexto ni datos privados en logs.** Puede guardarse un código de razón local y genérico en el registro privado.
4. Validar selectores con la interfaz real/versiones objetivo; añadir tests unitarios a las funciones de normalización/decisión. Si se necesita instrumentación, pedir al usuario captura recortada sin contenido personal o salida diagnóstica sanitizada.
5. Mantener la condición estricta de título/recipient/texto y un fallback visible. No quitar confirmaciones ni automatizar clic genérico por coordenadas sin pruebas y autorización.

### Permisos que intervienen

- Consentimiento local **Conectar WhatsApp** dentro de Marionett.
- Servicio **Marionett · automatización local de WhatsApp** habilitado en Ajustes → Accesibilidad.
- Notificaciones permitidas en Android 13+ para recibir el aviso de respaldo.
- La programación no requiere el permiso de overlay; ese es para Shimeji.
- Inicio automático/sin restricciones de batería en Xiaomi son pruebas posibles de fiabilidad en segundo plano, no una garantía ni el diagnóstico confirmado.

## 7. Build, tests y validación

### Toolchain

- `applicationId/namespace`: `com.example.marionettassistant`.
- `minSdk 26`, `compileSdk 36`, `targetSdk 36`.
- Gradle Wrapper `8.13`; Android Gradle Plugin `8.13.2`; Kotlin `2.4.21`; KSP `2.3.12`; JDK daemon `21` (`gradle/gradle-daemon-jvm.properties`).
- `:localengine` usa `com.google.ai.edge.litertlm:litertlm-android:0.17.1`.
- Model Gemma: alrededor de 2,59 GB, requiere almacenamiento libre adicional y RAM suficiente; las guías de pantalla/modelo precisan umbrales.

### Comandos de aceptación

Desde la raíz del proyecto, después de instalar Android SDK Platform 36 y configurar el JDK:

```bash
./gradlew :app:compileDebugKotlin --no-daemon
./gradlew :app:testDebugUnitTest :app:lintDebug :app:assembleDebug --no-daemon
./gradlew :app:connectedDebugAndroidTest --no-daemon
```

El último comando necesita dispositivo/emulador. No hagas llamadas reales de Groq para ejecutar pruebas; usa mocks/dobles locales y tests deterministas.

### Tests existentes

- **Verificado el 08/11/2026 (v1.18): 158 pruebas, 0 fallos, 0 errores.** Antes: v1.17 con 153. Antes: v1.8 con 115. Antes: v1.7 con 107. Antes (v1.6): 98 pruebas. 14 clases (se añadieron `MusicReactionPolicyTest` y las de imágenes en el chat). Antes, 31/10/2026 (v1.1): 53 pruebas. 12 clases: políticas de intención, matemáticas, tiempos de acciones, formateo documental, personalidad, sanitización TTS, prompts de Estudio, parsers/inputs WhatsApp, palabra clave Shimeji y diagnóstico de envío.
- `WhatsAppSendDiagnosticsTest` es nuevo: comprueba que un fallo de validación cuenta como «el servicio sí reaccionó» y que un timeout cuenta como «nadie atendió».
- `app/src/androidTest/.../ExampleInstrumentedTest.kt` sigue siendo la plantilla instrumental: **no hay pruebas instrumentadas reales**.
- `lintDebug` pasa con 0 errores y 100+ avisos. Los avisos no bloquean la build; los más relevantes son `UnusedResources`, `GradleDependency` (versiones nuevas sin adoptar), `DrawAllocation` en `FunctionPlotView` y `UseKtx`.
- Nunca se ha ejecutado en hardware desde este entorno: las pruebas manuales las hace la persona usuaria.

## 8. Documentación relacionada

- `docs/INSTRUCCIONES_PRUEBA.md` — privacidad, setup, comandos y plan manual general.
- `docs/PANTALLA_LOCAL_GEMMA.md` — MediaProjection, memoria, modelo, rutas y validación.
- `docs/ESTUDIO_LOCAL_INGENIERIA.md` — Estudio, formatos, matemáticas y límites.
- `docs/WHATSAPP_Y_DOCUMENTOS_LOCALES.md` — Accesibilidad, mensajes programados, documentos y tareas.
- `docs/legacy-drafts/` — borradores archivados; no son fuente de verdad si contradicen el código y las guías vigentes.

## 9. Protocolo recomendado para continuar

1. Lee este documento, `AGENTS.md` y la guía de la función objetivo.
2. Inspecciona el código vigente y su ciclo de vida antes de cambiarlo; no confíes en resúmenes antiguos si el código actual difiere.
3. Expón primero cualquier conflicto con privacidad, costo o enrutamiento; no lo resuelvas silenciosamente.
4. Añade/ajusta pruebas para la lógica pura; prueba los callbacks Android mediante dobles o instrumentación donde sea posible.
5. Corre las verificaciones disponibles, registra qué no se pudo ejecutar y no inventes resultados.
6. Actualiza el registro del problema WhatsApp si se obtiene diagnóstico, y conserva datos personales fuera del log.
7. Regenera el ZIP solo si el cambio lo requiere; excluye credenciales/cachés y valida integridad.

## Continuar M8.6 (hecho en v1.61.0)
- Reloj con **segundos** (tick1 s) y fecha con semana/día; degradados
  `home_sombra_arriba/abajo`; píldoras con **color semántico** (batería
 3 estados + Shizuku verde, RAM libre/total); pensamiento con **«hace X ·
  tipo»**; música con **sourceLabel** sin duplicar; partidas **hoy +
  semana**; pie con **versión + encendido**; cajón con **secciones A-Z
  (Normalizer, sin acentos)**, **contador** y «Ver todos →».
- `versionCode89` / `versionName1.61.0`.

## Continuar M8.7 (hecho en v1.62.0)
- Tarjeta ELLA AHORA: `MemoriaAfectiva(ctx).resumen().animo` +
  `Animo.describir/bandaDeReposo`; `CuerpoStore.nivel/etapaCorporal/
  practicaSeg` + `Cuerpo.nombreEtapaCorporal/UMRALES_ETAPA_CORPORAL` +
  `EntrenadorStore.xpTotal`; barra con weights (relleno/resto) en
  `pintarEstadoDeElla()`.
- Emojis en strings home_*; `item_app_casa.appPaquete`; línea dorada en
  el layout. `versionCode90` / `versionName1.62.0`.

## Continuar M8.8 (hecho en v1.63.0)
- **Cero emojis en el código**: strings/Kotlin/HTML/tests/docs limpios;
  la detección de risa vive en escapes `\u` (ASCII) en
  `AnalisisAfectivo` y `AnimoTest`.
- Iconos-imagen en píldoras: `icono_bateria/icono_chip/icono_shizuku`
  con `drawableStart` + `compoundDrawableTintList` sincronizado.
- HUD sin pictogramas (tests `META DE VIDA ` sincronizados).
  `versionCode91` / `versionName1.63.0`.

## Continuar M9.1 (hecho en v1.64.0)
- **Alarmas exactas**: `AlarmaExacta` (programar/cancelar/avisar),
  `AlarmaExactaReceiver` → `reencolarYa()` (obra expedida REPLACE),
  `AlarmaExactaBootReceiver` (re-armado), `AlarmaExactaReprogramacion`
  (reglas puras + test JVM). Cableado en `LocalActionScheduler.enqueue`
  (y cancelaciones) y `WhatsAppScheduledMessageScheduler.schedule/cancelWork`;
  avisos en ChatActivity (3 call sites). Permisos `SCHEDULE_EXACT_ALARM` +
  `RECEIVE_BOOT_COMPLETED`; receivers en el manifest.
- Sin permiso = comportamiento anterior exacto. WhatsApp sin cambios de
  validación. `versionCode92` / `versionName1.64.0`.

## Continuar v1.64.1 (fix de compilación)
- El launcher **no usa la clase BatteryManager**: batería vía sticky
  `ACTION_BATTERY_CHANGED` (`leerBateria()`), patrón de
  `AndroidAgentStateMonitor`. Ojo: su entorno resuelve
  `android.os.BatteryManager` pero **no** `android.app.BatteryManager`.
- `tiempoEncendido` usa `$horas` (no `$h`); el umbral se llama
  `Cuerpo.UMBRALES_ETAPA_CORPORAL`; `btnPlay` es `MaterialButton`.
  `versionCode93` / `versionName1.64.1`.

## Continuar v1.64.2 (fix de crash en el cuarto)
- **Regla de vector drawables en este proyecto**: Android NO admite los
  flags de arco pegados (`0 0 12,2`); usar espacios (`0 0 1 2,2`) o
  mejor **solo líneas** (M/h/v/l/z). `icono_bateria` reescrito así.
- El crash validó en runtime que `home_sombra_*`, `pill_estado` y
  `home_barra_*` (shapes) inflan bien. `versionCode94` / `versionName1.64.2`.

## Continuar v1.64.3 (alarma no abría el reloj)
- `ComandoUi.SetAlarma` intenta `ACTION_SET_ALARM` y, si la ROM no lo
  recepta, cae a `AlarmClock.ACTION_SHOW_ALARMS` (v1.64.4 — **no**
  `CATEGORY_APP_CLOCK`, que no existe en el SDK y rompió v1.64.3);
  solo si falla todo, toast. Log: `SET_ALARM sin receptor`.
- **Regla**: antes de entregar, verificar toda constante nueva contra
  el fuente AOSP en api.github.com (el sandbox no compila Kotlin).
- Si en el POCO sigue sin abrir: `adb shell cmd package query-activities
  -a android.intent.action.SET_ALARM --brief` para ver el receptor y
  apuntar el intent con `setPackage(...)`.
- La frase rápida exige `HH:MM` («a las7:30»); sin `:mm` responde
  «Di la hora exacta. No adivino.» — por diseño.

## Continuar v1.64.5 (alarma en el POCO)
- Cadena `SetAlarma`: SET_ALARM → SHOW_ALARMS → lanzador por paquete
  (deskclock/google/xiaomi). Log `AlarmaUI:` por paso.
- Diagnóstico en el teléfono:
  `adb shell cmd package query-activities -a android.intent.action.SET_ALARM --brief`
  (y lo mismo con SHOW_ALARMS) + `adb shell pm list packages | findstr clock`.
- Si el lanzador tampoco abre: el reloj de HyperOS no expone nada →
  proponer a la usuaria alarma en la app (capa exacta M9.1) o abrir el
  formulario de tarea.

## Continuar v1.64.6 (alarma en la app)
- Frase rápida → `LocalActionTask("Alarma de Marionett — HH:mm")` vía
  `LocalActionScheduler.scheduleTask` (nada de intents al reloj;
  `ComandoUi.SetAlarma` retirado). HyperOS: SET_ALARM/SHOW_ALARMS =
  SecurityException (diagnóstico propio con log `AlarmaUI:`).
- Sonido: canal nuevo `marionett_alarmas` (HIGH + TYPE_ALARM a
  volumen USAGE_ALARM + vibración + CATEGORY_ALARM) — detectado por
  prefijo del título en `LocalActionNotification.showTask`.
- **Pendiente**: cancelación por voz («cancela la alarma») — hoy solo
  desde el panel Tareas; y probar si Doze/HyperOS deja sonar el
  IMPORTANCE_HIGH a la hora exacta con pantalla apagada.

## Continuar v1.64.12 (voz) + pendientes de la usuaria

- **v1.64.12 — VOZ**: «a veces usa la voz del sistema» = carrera de los
 600 ms en `hablar()` (generate no interrumpible > bandera ocupada →
  false → `hablarConSistema`). Fix: frase encolada en `hilo` (single
  thread, orden FIFO, espera4 s, `cancelarPendiente` para «cállate»),
  cuerpo extraído a `arrancarSintesis`. **Pendiente de ella**: probar
  varias frases seguidas (intercambios rápidos) y confirmar que casi
  nunca suena el sistema.
- **ANIMACIONES (su reporte «ya no usa las animaciones»)**: los clips
  viven en `filesDir/anim` (importados; el APK NO incluye terceros) →
  sospecha #1: pack perdido al desinstalar o no importado en esta
  instalación → pedir **Herramientas → Comprobar animaciones** (salida
  de `diagnosticar`: motor/avatar/clip) y **reimportar** el pack.
  Sospecha #2: `motorListo/avatarListo` en false (silencioso en
  `AvatarController.animar`). Esperar su informe antes de tocar código.
- **ZIP de animaciones de Google Drive**: drive.google.com NO está en
  los hosts accesibles del sandbox → pedir que lo **ADJUNTE en el
  chat** (como las capturas). Análisis pedido: cada animación →
  situación + baile→música.
- **«Funciones gigantescas»**: pidió pulir + añadir funciones
  grandiosas — esperar su lista.

## Continuar v1.64.11 (+11 min medidos → disparo directo)

- **v1.64.11 — EVIDENCIA**: screenshots de la usuaria: dialog «Se pulsó
  Enviar» (SENT/CLICK_OK ✓, el fix del título de1.64.10 FUNCIONÓ) y
  WhatsApp con los mensajes a **19:51** pese a estar programado a
  **19:40** → «Tiempo. Inexacto.» La verificación dependía de EVENTOS
  de interfaz; con pantalla apagada no llegan y el envío esperaba su
  toque (~11 min, apenas dentro del stale de15 min). Fix:
  `procesarProgramadoPendiente()` (llamada directa desde
  `AlarmaExactaReceiver` y desde el worker,60 reintentos ×0.5 s),
  trigger con `ventanaWhatsApp()` en vez de `rootInActiveWindow`, y
  `companion instancia` (set en onServiceConnected / clear en
  onDestroy). Ojo: el ancla del trigger aparece2 veces — usar la firma
  `tryProcessScheduledMessage(): Boolean` como ancla.

## Continuar v1.64.10 (título detectado mal por el árbol)

- **v1.64.10 — EVIDENCIA DE LA USUARIA**: con1.64.9 «se abrió a la
  hora programada» (**`setAlarmClock` CONFIRMADO en el POCO**) y el
  aviso fue TITLE_MISMATCH con «el título sí estaba bien» →
  `findChatTitle` (IDs `conversation_*` + fallback TextView topmost)
  lee otro nodo en SU versión de WhatsApp. Fix: `tituloProgramadoCoincide`
  (igualdad exacta del título esperado en la franja del encabezado,
  cualquier className, `top in 0..TITLE_TOP_MAX_PX*2`), usado SOLO en
  el bucle de `iniciarEnvioProgramado` (línea del TITLE check). El
  trigger ya era tolerante (`?: matches.first()`). Si aún falla: pedir
  el «Diagnóstico:» exacto del diálogo (etapa) y si la voz responde
  (para saber si el árbol afecta también a `findChatTitle` clásico).

## Continuar v1.64.9 (fix de build de1.64.8)

- **v1.64.9 — LA SUYA GANÓ OTRA VEZ**: v1.64.8 no compiló —
  `Intent.FLAG_TURN_SCREEN_ON` no existe en el SDK (es de
  `WindowManager.LayoutParams`, solo para la ventana propia). **Regla
  reforzada**: CADA constante nueva se verifica contra AOSP antes de
  entregarse (esta vez con `git/trees?recursive=1` + blobs: `AlarmManager`
  está ahora en `apex/jobscheduler/framework/java/android/app/`;
  `setAlarmClock(AlarmClockInfo, PendingIntent)` ✓;
  `USE_EXACT_ALARM` en `core/api/current.txt` ✓; `Intent.java` NO
  declara `FLAG_TURN_SCREEN_ON` ✓). v1.64.8 queda como tag roto; la
  buena es v1.64.9.

## Continuar v1.64.8 (retraso de la programación — diagnosticado)

- **v1.64.8 — DIAGNÓSTICO MEDIDO DE LA USUARIA**: «Abrió WhatsApp, puso
  el borrador, tenía el mismo título, pero se abrió 5 a 10 minutos
  DESPUÉS de la hora» → el problema era el RETARDO. Cadena encontrada:
  obra de WorkManager con `initialDelay` (imprecisa) + alarma
  `setExactAndAllowWhileIdle` (el POCO/HyperOS la aplaza en Doze o el
  permiso `SCHEDULE_EXACT_ALARM` se revoca tras actualizar →
  `puedeProgramar` false → solo WM) + expedido con
  `RUN_AS_NON_EXPEDITED_WORK_REQUEST` (si se agota la cuota → cola
  normal). Además el worker se NIEGA a abrir con pantalla apagada
  (`SCREEN_OFF`/`KEYGUARD_LOCKED` = «para revisión»). Fix v1.64.8:
  `setAlarmClock` (máximo privilegio + ventana BAS para el receptor),
  apertura directa desde `AlarmaExactaReceiver` (reclama + abre ya),
  `FLAG_TURN_SCREEN_ON`, `USE_EXACT_ALARM`, timeout15→30s. Cadena de
  envío intacta: compositor → `findComposerMatches` (DUE/SENDING,
  texto exacto) → `sameChat` → botón; **no se debilitó la validación**.

## Continuar v1.64.7 (WhatsApp programado)
- Agenda: `contactosLauncher` (ACTION_PICK teléfonos) + READ_CONTACTS;
  número limpio y nombre por `PhoneLookup.CONTENT_FILTER_URI`; refs
  `waPhoneInput/waTitleInput` con clear en dismiss del diálogo.
- **Pendiente de la usuaria**: diagnosticar «ya no hace nada» — falta
  el texto de «Ver o cancelar» del ÚLTIMO intento + si la pantalla
  estaba encendida. El intento anterior llegó a `title_mismatch`
  (WhatsApp sí se abrió). sospecha: bloqueo de inicio en segundo
  plano o deep link `wa.me` sin navegar.

## M10 (v1.64.13) — G1 «baile al ritmo»: reparto

La maquinura de música (NowPlayingWatcher, DetectorDePulso, bpmParaClip,
ajustarRitmo→window.setTempoObjetivo, F0 no estirar sin medir, F9 pareja
aprobada) **ya existía** de M8.x. M10 aporta:

- **Selección por BPM**: `ChatActivity.elegirBasePorRitmo(candidatos, medidas,
  bpmMusica)` → base con |BPM clip − BPM música| mínimo (empate → nombre);
  determinista. Cableada en `observarMusicaParaBailar` (preferida =
  pareja ?: porRitmo) y en `ensayarBaileConCancion`.
- **`BpmConocido`** (ui/avatar): tabla de los18 BPM del pack (análisis
  cuadro a cuadro); **`MetadatosClips.bpmDe`** = medido → tabla.
- Resto intacto: coreografía, estirado por el motor, procedural de respaldo.

## Pulido (v1.64.14) — interfaz + eficiencia

- `mostrarFormularioProgramarWhatsApp`: sin `setMessage`; nota corta +
  `whatsapp_schedule_more_details`/`hide_details` (TextView con GONE), secciones
  `whatsapp_schedule_section_*`, botones contorneados con `marionett_border` y
  texto `marionett_gold`; `density`/`dp` subidos al inicio de la función.
  **La validación no se toca.**
- `MetadatosClips`: caché `@Volatile cache` en `todas()` (nueva `leer()`);
  invalidación en `guardar` y `limpiar`.

## Pulido2 (v1.64.15) — mensajes programados

- `mostrarMensajesProgramados`: vista propia (ScrollView-less LinearLayout de
  filas) en vez de `setItems`; helper `estadoYColor(status): Pair<String,Int>`
  compartido con `mostrarDetalleMensajeProgramado` (cuyo título pasó a
  `expectedChatTitle`). Lógica de orden/take(20) intacta.
- `getAll` NO se cachea a propósito (muchos escritores; ver CHANGELOG).

## Pulido3 (v1.64.16) — hoja de Herramientas

- `mostrarMenuHerramientas` reescrita: `raiz` (título + buscador + ScrollView de
  `lista`), `fun pintar(filtro)` reconstruye categorías/filas; el TextWatcher se
  ata DESPUÉS de declarar `pintar` (alcance de funciones locales). Mismas
  `Herramienta`/acciones. Nuevos strings: `tools_search_hint`, `tools_no_results`.

## Pulido4 (v1.64.17) — encabezado

- Subtítulo: sin `maxLines=2` en código (manda el layout=1); texto Ready acortado.
- `actualizarEstadoDispositivoUI`: copia corta (`Groq`/`LiteRT-LM local`,
  `en línea`/`sin línea`, `RAM …`) + guard `text != línea` antes de reescribir;
  `visibility = VISIBLE` FUERA del guard (caso null → mismo estado).

## Pulido5 (v1.64.18) — todas las pantallas

- `ReproductorActivity.observarEstado`: guards con `ultimoReproduciendo/
  ultimaRepeticion/ultimoAleatorio/ultimoIndicePintado`; `pintar` solo al
  cambiar índice. `HomeLauncherActivity.pintarReloj`: guards de hora/segundos/
  fecha/footer. `mostrarAccionesDocumentos`: filas propias con `var dialogo`
  (dismiss antes de la acción). Reproductor XML: tiempos +4dp, vacío centrado.
  Estudio: sin cambios (ya pulido).

## Frente Shimeji+memoria (v1.64.19)

- Shimeji: `reaccionarOverlay(tipo)` con `overlayReaction: Animator?`
  (AnimatorSet para escucha/saludo, ObjectAnimator p/ pensando);
  `cancelarReaccionOverlay()` en finishSpeaking y removeOverlay; hooks en
  activateShimeji / sendTranscriptToGroq / onReadyForSpeech.
- Memoria: hooks con `DiarioStore.agregar` (reusar, NO crear store nuevo) en
  enviarMensaje(+imagen), respuesta del ViewModel, filas de herramientas,
  pedidoDeBaile, baile con música, schedule WA, envío WA (accessibility),
  AlarmaExactaReceiver, Shimeji. Visor: `mostrarDiarioDeVida` (strings
  `memory_diary_view/empty`).

## FIX v1.64.20 — la1.64.19 no compilaba (8 errores)

- `AnimatorSet` NO tiene repeatMode/repeatCount → ValueAnimator+listener.
- `ColorStateList` = **android.content.res** (NO android.content).
- String = `tools_import_animations` (inglés), no `_animaciones`.
- **Regla añadida**: sin compilador, la batería JS/balance NO cubre errores
  semánticos de API → revisar paquete y método de cada API nueva contra el
  SDK (extiende la regla de constantes AOSP).

## Llamadas (v1.64.21)

- ChatActivity: `llamadaPendiente`/`agendaPendienteDeLlamada`/`nombreLlamadaVoz`
  +3 launchers (permiso llamada, permiso agenda, picker); `ejecutarLlamada` →
  `marcarDirecto` (ACTION_CALL con permiso, ACTION_DIAL sin él);
  `intentarLlamadaPorTexto` enganchado en el pipeline de envío (antes de
  `enviarMensaje`); `alternarContestarLlamadas` (pref
  `MarionettLlamadas/contestar_activo`, pide accesibilidad).
- Servicio: xml SIN `packageNames`; `onAccessibilityEvent` enruta no-WA a
  `manejarLlamadaEntrante`; `intentarContestar(forzar)` = busca «Contestar»
  (8 s de enfriamiento) + DiarioStore. Verificado en AOSP: ACTION_CALL,
  findAccessibilityNodeInfosByText, ACTION_CLICK.

## Contactos (v1.64.22)

- ChatActivity: `contactosInicioLauncher` (READ_CONTACTS en onCreate);
  `nombreDeNumero(numero)` = PhoneLookup → título real; TextWatcher con
  antirrebote500 ms en `phoneInput` (auto-título respeta el que escriba el
  usuario vía `tituloAuto`); respaldo de título en el botón confirmar del
  formulario (`var expectedTitle` + `nombreDeNumero(phone)`); `dialogarLlamada`
  enriquece cuando `nombre == numero` o ≥6 dígitos.
- LocalAgentToolCatalog: `buscar_contacto` en `nombres` + schema (nombre1-60).
- ChatViewModel: caso `"buscar_contacto"` → `buscarContactoParaAgente`
  (LIKE por DISPLAY_NAME, máx10, dedup) bajo `runBlocking(Dispatchers.IO)`
  del dispatcher LiteRT (único path con tools; Groq pasa `emptyList()`).
- `normalizeChatTitle` exige no-vacío → el auto-título evita el error
  `invalid_title` cuando el número está en la agenda.

## Clima/Noticias/Ubicación (v1.64.23)

- **`data/remote/ClimaNoticias.kt`** (objeto, todo en Dispatchers.IO):
  `clima(context, ciudad?)` = geocodificación Open-Meteo o LocationManager
  (lastKnown GPS/NETWORK/PASSIVE → getCurrentLocation API30 con latch5 s) +
  forecast actual/diario (weather_code → español); `noticias(tema?)` = RSS
  BBC/El País/DW con XmlPullParser (máx.8 por feed, filtro por palabras ≥3
  letras, fallback a todo); `ubicacion(context)` = lugar Geocoder + coords2
  decimales. HTTP propio con HttpURLConnection (8 s timeout).
- **Hermes doble**: `get_weather`/`get_news`/`get_location` en
  LocalAgentToolCatalog (nombres+schemas) Y en GroqRepository
  (`crearHerramientasAgente` + `herramientasPermitidas`); el executor de
  Groq YA era `ejecutarHerramientaAgente` de ChatViewModel →3 casos nuevos
  ahí sirven a ambos. `buscar_contacto` se agregó también al allowlist de
  Groq (faltaba desde1.64.22).
- Manifest: ACCESS_FINE/COARSE_LOCATION; ChatActivity:
  `ubicacionInicioLauncher` en onCreate + string `location_permission_needed`.
- Errores = IllegalStateException con mensaje en español → `errorAgente`.

## Autonomía (v1.64.24)

- `AgentIntentPolicy.esSaludoDelDia(texto)` — prefijos cortos (≤45): buenos
  días/buenas tardes/noches/hola (+ coma o espacio). Compartido por ambos.
- `ClimaNoticias`: `PREFS_CIUDAD="marionett_clima"/key ciudad`,
  `ciudadRecordada`/`recordarCiudad`; `clima()` con fallback a la ciudad
  recordada si no hay ubicación y `recordarCiudad` al resolver (letras en el
  lugar → no guarda coordenadas); `saludoAutomatico(context)` = clima+noticias
  o null (todo con try aparte).
- Groq (`llamarAPI`, suspend ✓): bloque `if (ejecutarHerramienta != null &&
  esSaludoDelDia(mensajeUsuario))` → `ClimaNoticias.saludoAutomatico(context)`
  en el system; AGENTE LOCAL ampliado con las4 herramientas + autonomía.
- Local: `construirSystemPromptLocal(evidenciaLocal, saludoDatos)` (1 caller);
  bloque DATOS EN VIVO + reconciliación con «no tienes web» (las3 sí usan
  internet); caller calcula `saludoDatos` antes.
- Ambos bloque DATOS EN VIVO AUTOMÁTICOS dicen «NO vuelvas a llamar
  get_weather/get_news» para evitar doble fetch.

## Voz tsundere en datos en vivo (v1.64.25)

- TsunderePersonality (ÚNICA vía para tocar la personalidad): regla en
  `onlineInstructions` + `offlineInstructions` («el dato va dentro de tu voz
  tsundere… nunca boletín») y ejemplo `exemplaryExchanges` «buenos días» →
  muestra con datos + tono. El kernel se inyecta en AMBOS prompts.
- Bloques DATOS EN VIVO AUTOMÁTICOS (Groq + local): «Redáctalos con tu
  personalidad tsundere de siempre (hasta tres oraciones en este saludo)» —
  el «hasta tres» sobrelimita el «máximo dos oraciones» del kernel solo en
  saludos con datos (regla más específica gana).

## Consciencia de entorno (v1.64.26)

- `ClimaNoticias.saludoAutomatico` ahora **siempre** devuelve bloque:
  HORA (reloj+día+franja Vitalidad-compatible6-11/12-18/else + regla de
  corrección) + CLIMA/NOTICIAS si hubo, o nota «sin datos → intenta
  get_weather una vez». Tipo String (los callers siguen con try/catch → String?).
- Bloques de saludo (Groq+local): frase anti-relleno añadida.
- TsunderePersonality: ejemplo «buenos días» reemplazado por demo de corrección horaria
  horaria; regla de saludo-por-hora en online+offlineInstructions.
- Lección: un few-shot estático de saludo SOBREESCRIBE la hora — siempre
  demostrar la CORRECCIÓN, no un saludo fijo.

## Saludo determinista (v1.64.27)

- `ChatViewModel.interpretarSaludoConDatos(original)` — inserto ANTES del
  `return when` final de procesarComandosRapidos (DESPUÉS de manos, para no
  comerse acciones). Pureza: quita el saludo y el resto debe ser vacío o
  «marionett/daniela/jhojan»; si no → null (modelo decide).
- Variantes por (DAY_OF_YEAR+hora)%3; corrección si `dijo != franja`;
  clima con comentario por grados (≤10/≥28) o petición de ciudad; titular
  = primera línea «•» de noticias().
- `esSaludoDelDia` ampliado a `contains(" $it")` (para el bloque del modelo).
- Lección: para UX crítica (saludos), respaldo DETERMINISTA > más prompts.

## Orden paso1 — catálogo unificado (v1.64.28)

- `GroqRepository.crearHerramientasAgente` = envuelve
  `LocalAgentToolCatalog.schemas()` en formato `{type:function, function:…}`
  + bloque `search_web` condicional (único exclusivo de la nube).
- `herramientasPermitidas = LocalAgentToolCatalog.nombres + "search_web"`.
- Al agregar herramienta: SOLO `LocalAgentToolCatalog` (nombres + schemas) —
  Groq la recibe solo. Regla17 del diario: verificar gradle/imports antes de
  proponer dependencias.

## Orden paso2 — LlamadasFlow (v1.64.29)

- `ui/chat/LlamadasFlow.kt`: clase con `private val activity: ChatActivity`;
  launchers vía `activity.registerForActivityResult` (crear SIEMPRE como
  propiedad del Activity). Públicos: `pedirLlamarAContacto`,
  `intentarLlamadaPorTexto`, `alternarContestarLlamadas`.
- ChatActivity: `private val llamadasFlujo = LlamadasFlow(this)` +3 shims
  (nombres idénticos → menú :761/:762 y pipeline :5623 no cambian).
- `data/contactos/ContactosLocal`: `nombreDeNumero(context, n)` y
  `leerContactoDeAgenda(context, uri)` compartidos (formulario de
  programación los usa vía `ContactosLocal.…`).
- `abrirAjustesAccesibilidad()` ahora es pública.
- Próximo paso del orden: extraer el flujo de PROGRAMACIÓN de WhatsApp.

## Orden paso3 — ProgramacionWhatsAppUi (v1.64.30)

- `ui/chat/ProgramacionWhatsAppUi.kt`: clase con `activity`; launchers vía
  `activity.registerForActivityResult` (propiedad del Activity). ChatActivity
  conserva `programacionUi` + shim `mostrarMenuProgramacionWhatsApp` (:645).
- **Trampas aprendidas**: (a) el trazo del slice se tragó los shims de
  LlamadasFlow (estaban ENTRE contactosPermisoLauncher y contactosLauncher)
  → devueltos a ChatActivity; (b) `this` del Activity → `activity` en todo
  (ContactosLocal, is24HourFormat, Toast multilinea); (c) `formatScheduledDate`
  es compartida con Tareas → se queda pública en ChatActivity.
- Públicas en ChatActivity: mostrarControlWhatsApp,
  isWhatsAppAccessibilityEnabled, solicitarPermisoNotificaciones,
  formatScheduledDate.
- Próximo paso del orden: prompts duplicados Groq/local.

## Orden paso4 — ContextoPrompt (v1.64.31)

- `core/personality/ContextoPrompt.kt`: `bloqueVital()`,
  `bloqueDiario(context, limite)` (¡cada ruta elige su límite: online=8,
  local=6 — no unificar!), `bloqueSaludo(saludoDatos?)`.
- GroqRepository → `ContextoPrompt.…` en `llamarAPI`; ChatViewModel → en
  `construirSystemPromptLocal`. Bloques específicos de ruta sin tocar.
- Próximo paso: sherpa **VAD/KWS** (G7) — revisar build.gradle primero
  (regla17: sherpa ya está desde v1.31).

## G7 barge-in — VadSherpa + BargeInMonitor (v1.64.32)

- `domain/voz/VadSherpa.kt`: VAD Silero (API canónica `Vad.kt` del AAR
  1.12.40 leída de api.github.com, tag v1.12.40). Modelo oficial
  `asr-models/silero_vad.onnx` = **643 854 bytes** exactos (medidos vía
  API de GitHub); descarga a `filesDir/vad-silero/` con verificación de
  tamaño. Umbral 0.65.
- `service/BargeInMonitor.kt`: mic 16 kHz (`VOICE_COMMUNICATION`→`MIC`,
  AEC si existe), patrón de `DetectorDePulso`, dispara a los 300 ms de
  voz sostenida. Corre SOLO mientras `speaking=true` (el reconocedor
  está quieto: nunca dos micrófonos).
- Servicio: `speaking` = propiedad con setter (abre/cierra monitor) +
  `alDetectarVozEnReproduccion()` (corta Daniela+TTS, cierra labios,
  reanuda escucha).
- Pendiente G7: KWS «Marionett» con sherpa (absorbe openWakeWord),
  afinar umbral/AEC en el dispositivo real.

## G7 rebanada2 — KwSherpa + KwMonitor (v1.64.33)

- **REGLA DE ORO para KWS sherpa**: `InitKeywords` usa
  `SHERPA_ONNX_EXIT(-1)` → tokens OOV = **proceso muerto**. SIEMPRE
  validar cada token contra `tokens.txt` antes de construir
  `KeywordSpotter`, y nunca dejar `keywordsFile` apuntando a un archivo
  inexistente (Validate() → ptr=0 → crash al usar).
- `KwSherpa`: tar17 626 723 bytes (tag `kws-models`) → desempaquetado
  confinado → vocab de tokens.txt (tab-separated: `símbolo\tid`) →
  candidato válido → keywords file nuestro (`M A R I O N E T T @Marionett`).
- `KwMonitor`: mic propio; en WAKE_WORD el servicio marca `kwsIntentado`
  y el reconocedor NO arranca; `alFallar` devuelve el mando al
  reconocedor (fallback). `activateShimeji` idempotente.
- Si no dispara en el dispositivo: obtener la segmentación exacta con
  text2token + el bpe.model ya descargado y ampliar `CANDIDATOS`.

## Cerrar voz — despedida hablada + fix KWS al reposo (v1.64.34)

- `handleTranscript` CONVERSATION: `AnimationTriggers.esDespedida` →
  cancela `responseJob`, `cierrePendiente=true`, `speakResponse("Hasta
  pronto. Aquí estaré.")`. Al terminar el TTS (Daniela alTerminar o
  `finishSpeaking`) → `returnToWakeWordMode()`.
- `cierrePendiente` se limpia en: barge-in (interrumpió → no cierra),
  `scheduleRecognitionRestart` (TTS caído → no cierra por arte magia) y
  el propio `returnToWakeWordMode`.
- **FIX v1.64.33**: `returnToWakeWordMode` ahora hace
  `if (kwsIntentado && !kwMonitor.iniciar()) kwsIntentado = false`
  ANTES de `scheduleRecognitionRestart` — sin esto, «duerme» dejaba la
  palabra clave muerta (guard bloqueaba el reconocedor y el KWS estaba
  detenido).
- `KwSherpa.crearSpotter` = `@Synchronized` (evita doble descarga si
  se reinicia rápido).

## Fix de compilación v1.64.34 (v1.64.35) — checklist de extracción

- Los99 errores venían de v1.64.29/30 (nunca compiladas hasta la prueba
  de Jhojan): imports faltantes en el archivo nuevo, launchers de
  arranque tragados por el trazo, shim llamando a método privado e import
  de un paquete inexistente (androidx.appcompat.app.MaterialAlertDialogBuilder
  NO existe — el builder es com.google.android.material.dialog).
- **Checklist obligatorio tras CADA extracción sin compilador**:
  1. barrido de identificadores capitalizados → import faltante;
  2. grep de `shim.metodo()` → visibilidad pública;
  3. grep de propiedades usadas desde el archivo origen → moverlas o
     duplicarlas (launchers de permisos de arranque);
  4. imports = SUPERCONJUNTO del archivo origen.


## Saludo — ubicación REAL · SIN noticias · clima natural (v1.64.37)
**Feedback del usuario (2026-12-06)**: el saludo (1) no usaba la ubicación del dispositivo,
(2) daba noticias —«solo si te lo pides»— y (3) el clima sonaba a boletín.
- **Ubicación** (`ClimaNoticias.ubicacionDeTelefono`): el `getLastKnown` venía PRIMERO y la rama
  `getCurrentLocation` (R+) solo corría `si (mejor == null)` → un lastKnown viejo **tapaba el fix
  fresco**. Ahora **`posicionFresca()` primero** (NETWORK→GPS, `CountDownLatch`5 s c/u;
  API<30: `requestSingleUpdate`), lastKnown = fallback. `Geocoder` sin cambios.
- **Noticias fuera del saludo** (3 fuentes): `saludoAutomatico` sin `\nNOTICIAS` (hora+clima no más);
  `interpretarSaludoConDatos` **elimina** `noticiasTexto`/`titular`/`seccionNoticias`; los tres prompts
  que mandaban «trae un titular» ahora dicen **«NUNCA des noticias en el saludo — los titulares solo
  si te los piden»** (`ContextoPrompt.bloqueSaludo`, DATOS EN VIVO de `construirSystemPromptLocal`,
  AGENTE LOCAL de `GroqRepository`). **`get_news` bajo petición intacto.**
- **Clima natural**: nueva **`ClimaNoticias.climaNatural()`** parsea `clima()` y arma frase hablada
  («En Puno, está nublado con12° (sensación de11°); llega a15° y baja a6°.») — la usa el saludo
  determinista; los prompts piden «frase natural, sin enumerar cifras en fila». El comentario
  tsundere por temperatura (frío/calor/medio) **se conserva**. `clima()` (formato boletín) queda
  intacto para tools/prompts del modelo.
- Batería `EXIT=0` → ZIP `MarionettAssistant-v1.64.37.zip` + release v129 + push.


## Habitación 3D rediseñada (v1.64.38)
**Fuente**: `Habitacion-3D.zip` del repo del usuario (`jhojanmilan2048-spec/Marionett-`, main) —
«la habitación de Marionett mejorada en diseño». Solo **`AvatarWebView.html`** cambia en assets
(278.273 →355.984 B); los7 `js/` son byte a byte idénticos. `ABRIR-HABITACION.bat`/`LEEME.txt`
= previsualización de escritorio, **no** se copian a assets.
- **Antes de sustituir**:0 funciones perdidas · puente `window.Android` ✓ ·6 ganchos Kotlin
  (`hablarVisemas`, `reaccionarAviso`, `setAnimo`, `setCatalogoAnimaciones`, `setRepososAutomaticos`,
  `setTempoObjetivo`) ✓ · rutas `./Marionett.vrm`, `./anim_01_idle_breath.glb`, `js/*` ✓.
- **Rediseño**: `limCam()` con `CAM_LIM`/`CAM_LIM_SALA` (límites por vista), walk-in/out de sala,
  cámaras por pieza, nuevos materiales/texturas, sombra de contacto, armario0.5×2.0×0.9,
  techo6.6×4.6.
- **Batería (4 aserciones al diseño nuevo, mismo significado)**: yaw clamp vía `limCam().yaw`;
  radio vía `limCam().radioMin` ×3; techo `PlaneGeometry(6.6, 4.6)`; armario `caja(0.5, 2.0, 0.9)`.
  EXIT=0 + «Documento y ganchos: todo correcto».


## M13 = G3 — Memoria autobiográfica, slice1 (v1.64.39)
**Promesa G3**: «¿cómo te fue con lo de la cita?» / «sé que odias el chocolate» — hechos
extraídos de las conversaciones, almacén y uso LOCAL (nada sale del teléfono).
- **`data/local/HechosStore.kt`** (nuevo): prefs `hechos_vida` vía `JsonListStore`;
  `agregar` dedup normalizado (sin acentos) con recencia+contador; `relevantes(consulta)`
  por tokens (stopwords, respaldo3 recientes); `bloque()`; `ingerir()` (JSON con cercas
  markdown toleradas); `PROMPT_EXTRACTOR` (array `[{"t","k"}]`, máx5, solo hechos de ÉL).
- **Extracción**: `ChatViewModel.extraerHechosDeTurno` — hook en
  **`aplicarResultadoAgente`** (embudo único de rutas local/Groq/agente), guardas
  (mensaje ≥15 chars, modelo local instalado), `generate(…, maxOutputTokens=160,
  preferGpu=false)` fire-and-forget con try/catch.
- **Prompt**: `ContextoPrompt.bloqueHechos(context, consulta)` — «HECHOS REALES DE TU
  VIDA (memoria autobiográfica)… úsalos SOLO si encajan naturalmente…» + top6.
  Inyectado en **ambas rutas**: `construirSystemPromptLocal(evidencia, saludo,
  mensajeUsuario)` (nuevo parámetro con default) y `GroqRepository.llamarAPI`.
- **Batería**: +4 aserciones G3 → EXIT=0. **Slice2 pendiente**: embeddings LiteRT
  (búsqueda semántica) + disparadores de recuerdo proactivos.


## G3 slice2 — Recuerdo proactivo (v1.64.40)
- **Embeddings LiteRT**: `LiteRtLmBridge` NO expone embeddings (solo generate/imagen) y el
  AAR `litertlm-android:0.17.1` no es inspeccionable (Google Maven bloqueado) → **regla17**:
  no proponer API sin verificar. Búsqueda por tokens queda (slice1).
- **`HechosStore`**: campo `retomado` + `frescoParaRetomar(context, horas=48)` (el hecho
  más reciente aún no retomado) + `marcarRetomado(context, texto)`.
- **Saludo proactivo en las3 vías** (todas marcan `retomado` = una sola vez):
  determinista («Y otra cosa — {hecho}.», sin prefijos él/tú) · local
  (`bloqueSaludo(datos, hecho)` → sección RECUERDO FRESCO con «retómalo UNA vez, sin
  interrogatorio») · Groq (idéntico). `bloqueSaludo(saludoDatos, hechoRetomar=null)`.
- **Anti-repetición** en `bloqueHechos` («No repitas en turnos seguidos…»).
- Batería +3 tests slice2 → EXIT=0.


## M14 = G4 — Entrenamiento en vivo (v1.64.41)
**Promesa**: «cuando te diga X, haz Y» / «nunca hagas Z» **se queda** — reglas locales con
prioridad sobre sus programas; correcciones visibles (confianza100 al alta).
- **`data/local/ReglasStore.kt`** (prefs `reglas_entrenamiento`, máx40): `agregar` dedup
  (tipo+contenido normalizado, confianza100), `quitar` (subcadena bidireccional),
  `bloque`, `paraHablar`.
- **Parseo puro** (`AgentIntentPolicy`, sin Android por contrato): `ReglaPedido` +
  `parsearRegla` anclado a frase entera (BAJA exige «regla/orden/instrucción»; CUANDO
  exige coma; verbos cortos en NUNCA/SIEMPRE;4..180 chars → duda = null) +
  `esConsultaReglas`.
- **Ejecución determinista** `ChatViewModel.aplicarReglaDeEntrenamiento` — colocada
  **antes del gimnasio** (M2/M3 `interpretarEntrenamiento`) para no pisar «haz N reps».
- **Prompt**: `ContextoPrompt.bloqueReglas` **PRIMERO** tras el kernel en ambas rutas —
  prioridad máxima, única excepción = seguridad. `EntrenadorStore` intacto (XP del libro
  solo lo escribe el motor; la confianza de reglas es propia).
- Batería +4 tests G4 → EXIT=0. **M14 pendiente: G5 (ojos).**


## M14 = G5 — Ojos locales «mira mi pantalla» (v1.64.42) — M14 COMPLETO
**Ya existía**: `analizarPantallaLocal` + `ScreenAnalysisPlan` (CACHED/OCR+visión/OCR/
fallback) + `LocalScreenFrameStore` (último fotograma) + `LiveShareSessionState` +
consentimiento del botón. **G5 formaliza el flujo completo por voz:**
- **`AgentIntentPolicy`** (puro): `esSolicitudMirarPantalla` («pantalla» obligatoria,
  frase anclada) + `preguntaDePantalla` (pregunta tras el marcador, acentos del original;
  null → genérica).
- **`ChatViewModel.mirarPantallaLocal`** en `procesarComandosRapidos`: activa → snapshot →
  análisis (ack en chat); inactiva → `onSicitarPantalla(pregunta)`; ocupada/sin frame →
  avisos cortos.
- **Activity**: `onSicitarPantalla` → `pendingScreenQuestion` + `toggleCompartirPantalla()`
  (valida → consentimiento → sistema); el collect de `LiveShareSessionState` auto-lanza
  la pregunta al haber ACTIVE + fotograma (`preguntarSobrePantallaLocal` posee el frame);
  `cancelarPreparacionPantallaLocal` limpia el pendiente.
- **Señalar**: prompt con «ubícalo como si señalás con el dedo (zona, esquina, ícono
  vecino)» + gesto `animarSenalarPantalla` (CATEGORIA_EXPLICACION, edge-detect en
  `lastAnswer`, no-op sin clip).
- Batería +3 tests G5 → EXIT=0. **Orden: M13 ✓ · M14 ✓ → M15 = G6/G8/G9/G10.**


## M15 = G6 — Manos gigantes slice1 (v1.64.43)
**Promesa**: «apaga el WiFi, pon alarma…» → cadena con plan visible y confirmación.
Slice1 = **cadenas solo-manos** (mixtas pendientes).
- **`manosGigantes` PRIMERO en `procesarComandosRapidos`**: (0) deshacer →
  `manosInversas` LIFO; (1) plan pendiente → sí=ejecuta / no=cancela / otra cosa=cae el
  plan; (2) `segmentarCadena` (comas, «y», «luego», «después»; ≤8) + ≥2 reconocidos por
  `ManosPolicy.interpretar` → «Cadena de manos —1. … ¿Ejecuto? (sí / no)».
- **Ejecución**: `ManosShizuku.atender` por paso (lista blanca + verificación de efecto);
  resultados `1/2. …`.
- **Deshacer**: `comandoInversoDe` (16 pares); ofrecido solo con ≥1 inversa;
  brillo/toque/pantallazo/matar-app sin inversa.
- Imports nuevos en ChatViewModel: `ManosPolicy` (domain.manos) + `ManosShizuku`.
- Batería +4 tests G6 → EXIT=0. **M15 sigue: G8 (gimnasio con programa).**


## M15 = G8 — Gimnasio con programa (v1.64.44)
**Promesa**: plan semanal con metas · Daniela cuenta repeticiones en voz · XP y racha ·
panel semanal. (Misiones sueltas ya existían.)
- **`ProgramaGimnasio`** (nuevo): metas día+ejercicio+series+reps, dedup/validación,
  `metaHechaHoy` cruza con `EntrenadorStore.entradasDe(hoy)`, `resumen()` con hecho/pendiente.
- **`OrdenDeEntrenamiento` ampliado** (defaults en `Orden`, no rompe nada):
  `PROGRAMAR` (3 formatos: «N por M», «N series de M ejercicio», «ejNxM»), `SEMANA`
  («¿qué toca hoy?»/«mi programa»), `CONTAR` (1..60 + `numeroALetra`), `CANCELAR_CONTAR`.
- **`Entrenador.racha()`**: días consecutivos con registro (ancla hoy/ayer) +
  `EntrenadorStore.racha`.
- **VM**: ramas nuevas en `interpretarEntrenamiento` + `iniciarConteo` (VozDaniela por
  número, pausa2.5 s, timeout10 s, cancelable; sin Daniela → aviso).
- Batería: `ordenSrc` local chocaban (renombrado `ordenEntSrc`) +4 tests G8 → EXIT=0.
  **Sigue G9 (regalos) → G10 (cofre).**


## FIX BUILD v1.64.45 — ContextoPrompt `append` sin receptor (4 errores)
- **Síntoma** (Android Studio del usuario): `T.append(vararg value: CharSequence?) is
  inapplicable because of a receiver type mismatch` en `ContextoPrompt.kt:83-86`.
- **Causa**: el parche G3-slice2 insertó el `if (!hechoRetomar…)` ANTES del cierre de
  `buildString` mal anclado → bloque fuera del builder y tras `return` (inalcanzable).
  Llaves0/0 → invisible para la batería de strings.
- **Fix**: `bloqueSaludo` con DATOS dentro de `if (!saludoDatos.isNullOrEmpty())` y
  RECUERDO dentro del `buildString`.
- **Defensa**: `dentroDeBuildString()` en la batería (cuenta de llaves por bloque) +
  barrido `append(` sin buildString en todos los .kt → **0**.
- Checklist ampliado: **al reubicar bloques con `append`, verificar el RECEPTOR
  (buildString abierto), no solo el balance de llaves.**


## FIX UX v1.64.46 — #btn-sala bajo el header
- Reporte: «arriba a la izquierda aparece un IR A LA SALA».
- `#btn-sala` (Habitacion-3D) en `top:12px` chocaba con `headerCard` (~106dp +
  safeInsets.top, vidrio translúcido). Fix: `top:calc(env(safe-area-inset-top,0px) + 116px)`.
- Test de regresión en batería + barrido de overlays: `#hud-gim` = bottom-center ✓.

## FIX UX2 v1.64.47 — #btn-sala: la posición/visibilidad la decide ChatActivity
- «Sigue bug» (v1.64.46): `env()`=0 sin `viewport-fit=cover` → `top:116px`
  seguía dentro del chrome (status bar + header + chips + pista); en modo
  avatar el WebView (Z 8dp) se dibujaba sobre el header (6dp).
- `ChatActivity.pocicionarBotonSala()` mide `avatarGestureHint.bottom` (guard
  `height<=0` → return) → `avatarView.ajustarBotonSala(bottom, modoAvatarGrande)`.
- `AvatarView` guarda `btnSala: Pair<Float,Boolean>?` y empuja
  `window.__aplicarBtnSala(topFisico, visible)` (CSS px = top/devicePixelRatio +8);
  re-push en `onPageFinished`.
- HTML: CSS de vuelta a `top:12px` (preview standalone); en la app arranca
  `display:none` (puerta `window.AndroidBridge`). Disparadores: `aplicarModoVista()`
  + `avatarGestureHint.addOnLayoutChangeListener` (insets/teclado/progreso).
- **Solo visible en modo avatar-grande** (en chat lo tapan header/recycler → fantasmas).
- Batería: tests UX reescritos → **EXIT=0**.

## FIX UX3 v1.64.48 — #btn-sala: oculto en la app (decisión del usuario)
- «Aparece más abajo, pero en la izquierda; quiero que ya no aparezca» → el
  empuje de v1.64.47 funcionaba; se RETIRA y el botón queda siempre oculto en la app.
- CSS `#btn-sala{display:none;...}` + inline que solo lo enseña si
  `location.hostname !== 'appassets.androidplatform.net'` (preview standalone, top:12px).
- Borrados: `ChatActivity.pocicionarBotonSala` + listener de la pista,
  `AvatarView.ajustarBotonSala`/`empujarBotonSala` + re-push en `onPageFinished`.
- `__toggleSala`/`updateSalaBtn` siguen intactos en el HTML (preview y futuro
  medio de entrada a la sala en la app — pendiente de decidir con Jhojan).
- Batería: tests UX reescritos → EXIT=0.

## M15 = G9 — Regalos y rituales (v1.64.49)
**Promesa G9**: fechas que importan (cumpleaños, aniversarios) → carta leída en voz alta,
clip especial y **lo guarda**: el año que viene lo recuerda. M — la maquinaria existía;
el valor estaba en el diseño.
- **`data/local/RitualesStore.kt`** (nuevo, prefs `rituales_prefs` vía `JsonListStore`,
  máx30): `FechaImportante(dia, mes, tipo, nombre, anioDesde, ultimoAnioCelebrado)` con
  clave única; `agregar/quitar/listar`; **`comprobarCelebracion(context, hoy)`** — si hoy
  coincide y `ultimoAnioCelebrado < año` → MARCA y devuelve (una vez por año, patrón
  `marcarRetomado`: se marca ANTES de responder); `bloque()` (prompt) + `paraHablar()`.
- **Parseo puro** (`AgentIntentPolicy`): `FechaPedido` + `parsearFechaImportante`
  (BAJA «olvida el cumpleaños…» con fecha opcional; ALTA anclada «[guarda] el cumpleaños
  [de X] [es] el D de MES [de AAAA]» o `D/MES`; meses ES; año1900..2100) +
  `esConsultaFechas`. El nombre se extrae del texto ORIGINAL (acentos intactos).
- **Ejecución** `ChatViewModel.aplicarFechaImportante` — tras `aplicarReglaDeEntrenamiento`
  (G4) en el pipeline: consulta → `paraHablar`; alta → `agregar` (sin duplicados, tope30);
  baja → `quitar` (sin fecha explícita: resuelve por tipo+nombre, pide el día si hay ≥2).
- **Ritual en el saludo** (`interpretarSaludoConDatos`): `comprobarCelebracion` →
  `onCelebrar(tipo)` (clip) + `DiarioStore.agregar("celebracion", …)` + **carta tsundere**
  en la respuesta (la lee el TTS de siempre). `seccionRitual` va tras `seccionHecho`.
- **Prompt**: `ContextoPrompt.bloqueFechas` («FECHAS QUE IMPORTAN» + cuál es HOY) tras
  `bloqueReglas` en **ambas rutas** (`construirSystemPromptLocal` y `GroqRepository.llamarAPI`).
- **Clip** (`ChatActivity.onCelebrar`): `VrmaLibrary.listar` busca `cheers`/`jumpforjoy`
  (pack importado del usuario — NO viene en assets) → `avatarController.animar(ruta,
  bucle=false)`; si no está → fallback procedural `bailar("fiesta",120)`.
- **Batería**: +10 tests G9 → **144 ok, EXIT=0**. **M15 sigue: G10 (cofre cifrado).**

## M15 = G10 — Cofre del diario (v1.64.50) — M15 COMPLETA
**Promesa G10**: «el diario y la memoria cifrados con tu clave; apertura con huella.»
Dos capas con trabajos distintos:
- **Capa1 — cifrado a nivel disco (siempre)**: `data/local/CofreStore.kt` (nuevo).
  Clave **AES-256 en AndroidKeyStore** (`KeyGenParameterSpec`, GCM, no exportable);
  envelope `COFRE1:<b64 iv>:<b64 ct>`; `descifrar` con **passthrough** si no hay
  marca (migración perezosa); `preparar(context)` cifra en sitio, UNA vez, los prefs
  protegidos: `diario_vida`, `hechos_vida`, `rituales_prefs`.
- **Choke-point**: `JsonListStore.leer/agregar` → si `estaProtegido(prefsName)`:
  `preparar` + `descifrar`/`cifrar`. Las escrituras DIRECTAS de `HechosStore` (2:
  `agregar`, `marcarRetomado`) y `RitualesStore` (3: `agregar`, `quitar`,
  `comprobarCelebracion`) también pasan por `CofreStore.cifrar` — barrido de la
  batería: **0 `putString(CLAVE, arr.toString())` sin cifrar** en los3 stores.
- **Capa2 — apertura con huella (sesión)**: `CofreStore.abierto` (@Volatile, en
  memoria; al morir el proceso → cerrado). `abrirSesion`/`cerrarSesion`.
  - **Gates de LECTURA** (cerrado): `DiarioStore.entradas` → `emptyList()`;
    `DiarioStore.bloque`, `HechosStore.bloque`, `RitualesStore.bloque` →
    `CofreStore.MENSAJE_CERRADO` (ella sabe que está cerrado y pide «abre el
    cofre», sin filtrar contenido); consulta de fechas por voz → aviso.
  - **Ungated a propósito**: TODAS las escrituras (el dato va cifrado igual),
    la celebración G9 (`comprobarCelebracion`) y el recuerdo proactivo G3-slice2
    (`frescoParaRetomar`) — deterministas, en el dispositivo, dirigidos a él.
  - `pensamientoAutonomo` recibe el MENSAJE_CERRADO como contexto (coherente:
    su pensamiento refleja que el cofre está cerrado).
- **Por voz** (`procesarComandosRapidos`, PRIMERA rama del `when`, sin modelo):
  «abre el cofre»/«cierra el cofre» → `esComandoCofre` + `interpretarCofre`.
  Apertura: `onPedirCofre` → `ChatActivity.abrirCofreConHuella()` →
  `androidx.biometric.BiometricPrompt` con
  `setAllowedAuthenticators(BIOMETRIC_STRONG or DEVICE_CREDENTIAL)` (huella, o
  PIN/patrón del dispositivo como «clave» de respaldo — sin negative button, que
  la guía de androidx prohíbe mezclar con credential). Éxito → `abrirSesion` +
  Toast + `hudMundo`.
- **UI**: `mostrarDiarioDeVida` con cofre cerrado → diálogo «di abre el cofre»;
  `HomeLauncher.pintarPensamiento` se esconde solo (entradas vacías).
- **Dep nueva + permiso**: `androidx.biometric:biometric:1.1.0` (API verificada
  contra el repo androidx: `BiometricPrompt.authenticate(PromptInfo)`,
  `AuthenticationCallback`, `PromptInfo.Builder.setAllowedAuthenticators`,
  `BiometricManager.Authenticators`) + `USE_BIOMETRIC` en el manifest.
- **Batería**: +9 tests G10 → **153 ok, EXIT=0**.
- **M15 COMPLETA**: G6 slice1 ✓ · G8 ✓ · G9 ✓ · G10 ✓ (slice2 de G6 opcional).

## M16 — «Ella se siente más viva» (abierto v1.64.51)
**Decisión de producto (Jhojan)**: M16 = G11 (vida física) + G12 (proactividad
con contenido) + G13 (rituales programados). G6 slice2 descartado. Orden de
entrega: **G12 ✓ → G13 → G11**.

## M16 = G12 — Contenido proactivo (v1.64.51)
**Promesa**: cuando Marionett te busca ELLA SOLA, el mensaje lleva algo REAL de
tu vida en vez de un «hola» de relleno.
- **`domain/vida/ContenidoProactivo.kt`** (nuevo, política PURA estilo
  `IniciativaVital`): `decidir(Hechos, MemoriaContenido, ahora) → Aviso?`
  con `tipo ∈ {HECHO, FECHA, AUSENCIA}` y `clave` (antispam + mención única).
  - **Prioridad**: hecho fresco (texto G3) > fecha hoy/próxima ≤7 días (G9) >
    ausencia ≥3 días (`DIAS_AUSENCIA_MIN`).
  - **Silencio**: `hora <7 || hora ≥23 → null` (contrato de la casa).
  - **Antispam**: cooldown por TIPO (hecho6h, fecha12h, ausencia48h) + por
    CLAVE (mismo hecho/fecha: `COOLDOWN_CLAVE_MS` =3 días).
  - **`proximaFecha(fechas, hoy)`** con `java.time.LocalDate`: ocurrencia de
    este año o la del que viene; `dias in0..7`. Días=0 → «di hola y
    celebramos» (el ritual G9 del saludo sigue mandando; este aviso NO marca).
  - Mensajes tsundere escritos a mano, deterministas (sin azar ni modelo).
- **`ProactiveMessageWorker`**:
  - `atenderIniciativaVital(): Boolean` — devuelve si avisó; si avisó, el
    contenido NO se envía (mismo `NOTIFICATION_ID` lo pisaría).
  - `decidirContenido(transcurrido)`: arma Hechos (hora Calendar,
    `diasSinHablar = transcurrido/86400000`, `HechosStore.frescoParaRetomar`,
    `RitualesStore.listar` → `Fecha` puros), llama `decidir`, y si es HECHO →
    `HechosStore.marcarRetomado(context, aviso.clave)` (**mención única**
    compartida con el saludo G3-slice2: gana quien lo cuente primero).
  - Memoria antispam en `contenido_proactivo_prefs` (5 claves) vía
    `ContenidoProactivo.registrar`.
  - Fallback intacto: sin contenido → `PatienceLevel.getMensajeAleatorio`.
- **Ungated a propósito**: lee `RitualesStore.listar` y `HechosStore` (son
  motores internos; el cofre G10 solo gatea lo que sale al prompt/UI).
- **Batería**: +6 tests G12 → **159 ok, EXIT=0**. **Sigue G13 (rituales
  programados) → G11 (vida física).**

## M16 — «Alma tsundere» (v1.64.52) — consciencia + emociones + fatiga + humor
**Pedido**: con la personalidad tsundere INVESTIGADA, mejorar todas las funciones:
consciencia, autonomía, sentimientos/emociones, fatiga y humor (tras revisar el
diario y auditar la Marionett actual).
- **Manual tsundere en el kernel** (`TsunderePersonality.coreTraits`, +5;
  regla16 intacta): sentido de vida en actos, cariño en acciones contradictorias,
  «primero en ser sincero pierde», calibración por cercanía, tartamudeo/baka.
- **`domain/afecto/EstadoTsundere.kt`** (nuevo, PURO): `calcular(animo,
  paciencia, hora) → Estado{animoLabel, humor, fatiga, tono}`. La paciencia manda
  sobre el ánimo; fatiga circadiana (0-5 h → AGOTADA) + espera eterna (≤10 →
  AGOTADA); tono = instrucción corta de voz para el modelo.
- **`ContextoPrompt.bloqueEstado(animo, paciencia, hora)`**: bloque «ESTADO
  ACTUAL (NO lo menciones como dato)» cableado en las DOS rutas — Groq
  (`llamarAPI`: `estadoAnimo/estadoPaciencia/estadoHora`) y local
  (`construirSystemPromptLocal`: `memoriaAfectiva.leer()` + `_nivelPaciencia` +
  `Calendar`).
- **Pensamiento**: contexto con «mi estado: ánimo/humor/fatiga» + instrucción
  «disfrazado de queja, suspiro o detalle — nunca en frío».
- **Auditoría**: ánimo (M3) y paciencia (M7) existían pero NO llegaban al
  prompt; la fatiga solo existía en el HTML. Esto lo cierra.
- **Verificación**: 169 ok EXIT=0 (+10); kotlinc puros ✓ (jdk4py PyPI +
  kotlin-compiler npm); **gradle NO corre en este contenedor** (hosts de
  Gradle/Maven/Google bloqueados) — falta el build del usuario.

## M16 = G13 — Rituales programados por voz (v1.64.53)
**Promesa**: «cada viernes brindis» → ella sola lo recuerda y lo cumple, en SU voz.
- **Reuso total**: la máquina de rutinas ya existía (`LocalActionRoutine`,
  `scheduleRoutine`, WorkManager + `AlarmaExacta` exacta, boot receiver y
  re-arma automático de `nextAtMillis` en `LocalActionReminderWorker`). G13 solo
  añade la **puerta de voz** sobre ella.
- **`AgentIntentPolicy.parsearRitualSemanal(solicitud) → RitualSemanal?`** (puro):
  prefijo «cada/todos los/todas las» + día ES con variantes → `daysMask` bit =
  `DAY_OF_WEEK − 1` (viernes→32, lunes→2, domingo→1); hora opcional
  `a las H[:MM]` + meridiem (mañana/tarde/noche, tarde/noche +12 en1..11);
  sin hora → `RITUAL_HORA_DEFECTO` =19:00; título2..160 limpio. +
  `esConsultaRituales` («¿qué rituales tienes?») + `diaRitual(mask)` (bit único).
- **VM `aplicarRitualSemanal`** cableado tras `aplicarFechaImportante` en el
  pipeline determinista (sin modelo): capacidad (`hasRoutineCapacity`, máx20),
  anti-duplicado (mismo `daysMask` + título), `nextRoutineOccurrence` y
  `LocalActionScheduler.scheduleRoutine`. Confirmación tsundere + consulta que
  enumera «cada $día a las HH:MM «título»».
- **Al disparar** (worker): notificación en SU voz (««título» — ya es hora. No
  es que lo haya esperado ni nada») + `DiarioStore.agregar(context, "ritual",
  …)` — el ritual cumplido queda en su diario de vida.
- **Verificación**:177 ok EXIT=0 (+8); kotlinc de la policy pura ✓; gradle
  imposible en este contenedor (hosts bloqueados) — build del usuario.

## M16 = G11 — VIDA FÍSICA: 21 ociosas procedurales (v1.64.54)
**Promesa**: que viva su cuerpo cuando no pasa nada. Las 21 animaciones ociosas
del análisis del pack, **enteramente procedurales** en `AvatarWebView.html`
(sin pack, sin `.vrma`, sin assets nuevos).
- **Reuso**: el pulso M7.8 (`vidaPulso`/`vidaElegir`, gate «libre de verdad»,
  determinista) ya elegía gestos espontáneos por banda de ánimo — G11 amplía
  SU repertorio; no hay motor nuevo.
- **`const OCIOSAS` (21 entradas)** + `Object.assign(GESTURES, OCIOSAS)`: un
  solo registro de gestos. Cada ociosa tiene receta en `gesturePoseFor`
  (envelope0→1→0 + seno, como los existentes): mirarAlrededor, bostezo, idea,
  esperar, llamar, timida, rechazar, poseModelo, brindis, gritar, tierna,
  cumplido, retar, actitud, inclinarse, cortesia, pulgarArriba, saltar,
  abatirse, sorpresa, senalar.
- **`ociosaParaHora()`**: determinista (`VIDA.ciclos`, sin `Math.random`);
  madrugada22–6 → sueño;6–9 → matutina; resto → rotación de las21.
- **`vidaElegir`**: la banda neutra ahora llama `playGesture(ociosaParaHora(),
  true)` (los gestos de ánimo alto/bajo — reir/llorar/suspirar — intactos).
- **API `window.playOciosa(nombre)`** para pedidos futuros del chat/conciencia.
- **Verificación**:185 ok EXIT=0 (+8; cuenta EXACTA21 + case por ociosa);
  `node --check` del módulo ✓. Sin .kt nuevos — G11 es HTML puro.

## M11 = G2 — EL DÍA CON ELLA (v1.64.55) + cierre M16 (G11-bis)
**Auditoría**: G7/M12 estaba entregado (v1.64.32-34); **G2 no tenía commit**
— el ✓ del diario era «orden acordado». Este es su entregable.
- **G11-bis**: `EMO_CUERPO` (13 emociones del chat → ociosa, NEUTRAL fuera),
  enganche en `window.setEmotion` (gate: libre de gesto/baile/clip/mundo) y
  rama al tope de `vidaElegir` con prioridad de la emoción explícita (25 s).
  `CONC_GESTO` con el vocabulario nuevo (13 entradas, todas con `case`).
- **G2 coreografía**: `CONC_FRASES.manana/tarde/noche` (frases suyas),
  `CONC_EMOCION` (HAPPY/NEUTRAL/SLEEPY) y `CONC_GESTO` (**estirar**/actitud/
  **bostezo**); `franjaAEvento(f)` (amanecer|manana→manana, tarde|atardecer→
  tarde, noche→noche, madrugada→null); transición detectada en
  `concienciaPulso` (`CONC.franja` arranca null = base sin evento) +
  prioridad en `concienciaPensar` (edad<150) + `urgente` a25 s + fallback
  por ciclos `%3`/`%4`; estirón añadido a la rotación matutina6-9 h.
- **Verificación**:201 ok EXIT=0 (+9 G2); HTML puro — sin .kt, gradle no
  aplica. Roadmap M11–M16 actualizado a ENTREGADO en el DIARIO.

## M18 = G14+G15 — COMPARTIR ARCHIVOS + DISPOSITIVOS (v1.64.56)
**Investigación** (2 búsquedas): Web Share API (W3C/MDN: `canShare` previo,
gesto del usuario, límites Chromium ~10 archivos/50 MiB, **Android WebView
NO expone `navigator.share`**) · MQTT3.1.1 OASIS (remaining length varint;
CONNECT0x10/SUBSCRIBE0x82/PUBLISH0x30/PINGREQ0xC0) · Home Assistant
WebSocket API (`auth_required` → `auth` → `get_states`/`subscribe_events`/
`call_service`).
- **G14**: objeto `Compartir` — catálogo persistente `marionett.archivos.v1`
  (ids `arc-NNNN` secuenciales, JSON sin blobs), cadena canShare → share →
  descarga, texto → share → portapapeles, captura `render+toDataURL` en el
  mismo tick, `archivoDeDataUrl` para la hoja nativa. UI: dock de compartir + panel
  con drop-zone y3 regalos.
- **G15**: `mqttCodec` (bytes puros testeados: `remainingLength(128)=[0x80,
  0x01]` = ejemplo del spec), `haProto` (mensajes JSON + `aModelo` con
  brillo 0-255→%), `Disp` (demo rotulada / MQTT / HA; `comandar` toggle/
  nivel/avisar; `resumen()` JSON-safe para Kotlin; backoff fijo
  `BACKOFF_M18=[1000,2000,5000]`). UI: dock de dispositivos + panel con selector.
- **Verificación**:223 ok EXIT=0 (+22 G14/G15); smoke de runtime en node
  (roundtrip publish, catálogo persistido sin `_file`, resumen JSON-safe);
  `node --check` del módulo ✓. HTML puro — sin .kt; voz en bancos HTML
  (regla16 intacta: `TsunderePersonality` no se tocó).
- **M18-bis (pendiente, no hecho)**: órdenes por voz — «enciende la luz»,
  «comparte los planos» — vía `AgentIntentPolicy` + ganchos `window.__disp*`
  / `window.__compartir*` (requiere edición Kotlin + build del usuario).

## M18-bis = VOZ de G14+G15 (v1.64.57)
**Hecho**: órdenes habladas para lo entregado en v1.64.56.
- **Policy** (`AgentIntentPolicy`): `DispositivoPedido` + `parsearDispositivo`
  (verbos ES: enciende/apaga/sube-pon-nivel%/avisa+destino tablet…;
  objetos: luz, enchufe, tablet, salón… — conservador), `resolverDispositivo`
  (puro: acentos ignorados + tokens sin stopwords), `esConsultaDispositivos`
  y `parsearCompartir` → planos|captura|archivos|mensaje.
- **Espejo** (`domain/dispositivos/DispositivosEspejo.kt`, NUEVO): recibe el
  JSON de `Disp.resumen()` por `AndroidBridge.onDispositivos` y ofrece estado
  SÍNCRONO a la VM. JSON roto conserva el último bueno; sin azar.
- **VM**: `interpretarDispositivos` / `interpretarCompartir` en el pipeline
  (JUSTO TRAS G13), callbacks `onDispositivoVoz` / `onCompartirVoz`,
  rechazos honestos («No conozco… míralo en el panel de dispositivos», «El panel todavía
  no está listo»). La consulta enumera el espejo con su modo rotulado.
- **Puente**: `AvatarView.dispositivoComandar/compartirPorVoz` →
  `window.__dispComandar` / `window.__compartirPorVoz` (fuego y olvido,
  guard `if(window.…)`); `AvatarController` delega SIN gate avatarListo
  (documentado: el documento puede ir antes que el VRM). Activity cablea
  los3 puntos (espejo +2 callbacks).
- **HTML**: `Disp.comandar` acepta `encender`/`apagar` (además de
  toggle/nivel/avisar); `__compartirPorVoz(objeto)` dispara los botones del
  panel; `pintarDisp` empuja el espejo en cada cambio.
- **Verificación**:239 ok EXIT=0 (+16 M18-bis); `node --check` ✓; llaves y
  paréntesis SIN delta vs HEAD en los6 .kt editados (kotlinc imposible en
  este contenedor — el build real sigue siendo el de Android Studio).
  Regla16 intacta: no se tocó `TsunderePersonality` ni el SYSTEM_PROMPT.

## v1.64.58 — FIX DE BUILD (detectado por Jhojan en Android Studio)
- **Error real**:4 × `Unresolved reference 'TIPO_ANIVERSARIO'/
  'TIPO_CUMPLEANOS'` en `AgentIntentPolicy.parsearFechaImportante`
  (líneas329/330/350/351 — ALTA/BAJA de G9). Las constantes existían
  SOLO en `RitualesStore` (`const val`); la policy las usaba sin calificar.
  **Preexistente**: el agente nunca compiló (sin JVM — regla9), y el build
  de Jhojan fue el primero en verlo. NOTA: esos4 errores ÚNICOS en todo el
  módulo implican que **M18-bis compiló limpio**.
- **Fix**: `const val` en `AgentIntentPolicy` = fuente única; `RitualesStore`
  importa y ALIASA (`const val TIPO_X = AgentIntentPolicy.TIPO_X` — los
  const se inlinean en tiempo de compilación). Cero duplicación; los
  `RitualesStore.TIPO_*` de ChatViewModel siguen válidos. data→domain tiene
  precedente (CuerpoStore, HabilidadStore, IdentidadStore…).
- **Lección para el DIARIO**: solo su build valida Kotlin → ante entrega
  Kotlin, listar SIEMPRE lo tocado para que compile en su máquina primero.
- Verificación:247 ok EXIT=0 (+4 tests-regresión) · llaves/paréntesis0/0.

## v1.64.59 — UX (dock arriba + clima de vez en cuando) · VOZ en investigación
- **Dock**: petición — la barra de chat tapaba el dock inferior → ahora
  arriba (`top:10px`, botones34 px) y los paneles cuelgan de `top:52px`.
- **Clima del saludo**: petición — NO siempre. Regla determinista en
  `interpretarSaludoConDatos` (ChatViewModel): `ventanaClima` (6-7,
  12-13,19-20) O `tiempoNotable` (≤10°/≥28°/lluvia|tormenta|granizo|
  nieve|chubasco|relámpago|trueno); «dime tu ciudad» solo en ventana.
  La sección puede quedar VACÍA (antes siempre traía algo).
  El path del modelo (`saludoDatos`/`saludoAutomatico`) queda intacto —
  ahí el modelo ya decide de vez en cuando.
- **VOZ DE DANIELA — estado: código INTACTO**. Evidencia: `git diff
  1573228..HEAD` (v1.64.55→59) NO incluye `VozDaniela*.kt`,
  `ShimejiAssistantService.kt`, ni las secciones de habla de ChatActivity
  (`VozDaniela.hablar` ~L5346, `precalentar` ~L416); mis adiciones al
  pipeline devuelven `null` para saludos (están ANTES de
  `interpretarSaludoConDatos` y no capturan «hola»). Hipótesis abiertas:
  (a) el motor sherpa no inicializa en su build, (b) la preferencia de
  voz quedó en «voz del sistema», (c) el fallo es de audio/micrófono del
  entorno. **PENDIENTE de sus respuestas** (¿qué se escucha exactamente,
  desde cuándo, qué dice «prueba tu voz»?).
- Verificación:251 ok EXIT=0 · `node --check` ✓.

## v1.64.60 — VOZ DE DANIELA: causa acotada + aviso en la app
- **Reporte** (ask_user): «habla con la voz del sistema, no la de
  Daniela» · «desde el último build».
- **Evidencia de que NO es regresión nuestra**: `git diff1573228..HEAD`
  no incluye `VozDaniela*.kt`, `VozDanielaComandos.kt`,
  `ShimejiAssistantService.kt`; en ChatActivity solo se añadieron los
  bloques M18-bis (espejo/callbacks) — `hablar()`/`precalentar()`/el
  else de `VozDaniela.hablar` intactos. La preferencia `activa` es
  `true` POR DEFECTO (`getBoolean(KEY_ACTIVA, true)`); `ponerActiva(false)`
  SOLO lo hace la orden «usa la voz del sistema» (VM:2637).
- **Conclusión**: el sistema suena porque `VozDaniela.disponible()=false`
  → `hablar()` devuelve false → `hablarConSistema()`. Es decir: **modelo
  no instalado en el teléfono** (el `filesDir` se perdió al
  desinstalar/reinstalar al pasar de build — el escenario más probable)
  o la voz quedó apagada en su momento. El motor-con-reintento es el
  otro false (transitorio, `programarReintentoMotor`), sin aviso a
  propósito.
- **Qué se añadió**: `avisarVozNoDisponible()` en ChatActivity — UN aviso
  por sesión (Toast) con el mando exacto según el caso («instala tu voz»
  / «usa tu voz nueva»), disparado SOLO cuando `hablar()` devolvió false
  por no-disponible. No molesta si ella habla.
- **Para él (orden)**: «¿qué voz usas?» (dice instalada/apagada +
  `ultimoError`) → «instala tu voz» si falta (~MB, verificada) o «usa tu
  voz nueva» si estaba apagada → «prueba tu voz».
- Verificación:255 ok EXIT=0 (+4) · `node --check` ✓.

## v1.64.61 — dock: de top:10px (bajo la status bar) a top:48px
- Reporte: «los botones están muy arriba y no se puede acceder a ellos»
  — con edge-to-edge, `top:10px` cae BAJO la barra de estado del
  sistema (reloj/batería) y los toques se los lleva el sistema.
- Fix: dock `top:48px` · paneles `top:90px` (antes52). Mismo tamaño
 34 px. Test del dock actualizado al valor nuevo.
- Lección de UI Android: en edge-to-edge, NUNCA poner targets táctiles
  por debajo de ~44 px desde el borde superior (status bar + holgura).

## v1.64.62 — M19 MEMORIA VIVA: panel de memoria + evocación + leer documentos
- **Investigación** (`docs/INVESTIGACION_COMPANIONES_2026.md`) → Jhojan
  eligió «memoria viva» y pidió **los tres de una**.
- **Mapa mental (panel de memoria)**: tercer botón del dock; `HechosStore`
  gana `paraPanel/operaPanel/editar/borrar/fijar` (campos `fijado`,
  `ultEv`; escritura con el MISMO cifrado G10). Puente:
  `AndroidBridge.memoriaPedir/memoriaOperacion` → callbacks en
  `ChatActivity` → `AvatarView.pintarMemoria(json)` (`MemoriaVivaPintar`
  en el HTML; render con `textContent` — sin innerHTML con datos).
- **Evocación**: `paraSaludo()` = fresco (≤48 h) o recuerdo viejo
  (≥7 días, descanso14, fijados primero, orden total SIN azar);
  `ContextoPrompt.bloqueSaludo(..., evocado)` con framing RECUERDO VIEJO;
  en el saludo determinista, «Y me acordé — hace semanas me dijiste: …».
  **Regla**: toda llamada de saludo pasa por `paraSaludo` (3 vías).
- **Leer documentos**: botón de compartir → `AndroidBridge.leerDocumento` →
  `documentoLauncher` (OpenDocument SAF) → `ChatViewModel.leerDocumento`
  = `LocalDocumentReader` + `PROMPT_RESUMEN_DOC` local + `ingerir` a
  HechosStore; honesto con PDF/imagen («por ahora leo texto»).
- **Lecciones**: (1) `edit_file` exige el texto EXACTO del disco —
  grep antes (falló `const val` cuando era `private const val`);
  (2) actualizar aserciones G3 cuando se refactoriza (`frescoParaRetomar`
  → `paraSaludo`); (3) `confirm()/alert()` no se confían en WebView —
  confirmación INLINE en el propio `li`.

## v1.64.63 — M20 PROACTIVIDAD CALIBRada: presupuesto + hilo caído + noche
- **Nuevos**: `data/local/AvisosStore.kt` (activo/tope/contador diario
  con `toEpochDay`) y `domain/vida/AvisosPolicy.kt` (órdenes por voz
  puras: SILENCIAR/REACTIVAR/TOPE/ESTADO, vocabulario anticolisión).
- **`ContenidoProactivo`**: `Tipo.PLAN` (4ª fuente), `planPendiente` en
  Hechos, `planMs`+pendiente en MemoriaContenido, `decidir(...,
  respetarSilencio)`, `preparar/guardarPendiente/pendienteVigente/
  limpiarPendiente`, `MAX_AVISOS_DIA=2`, `COOLDOWN_PLAN_MS=24h`,
  `PENDIENTE_VIGENCIA_MS=10h`.
- **Worker**: gate `AvisosStore.puedeAvisar` alrededor del bloque social
  (vital EXENTO); `enSilencio` → `preparar` y return (nada de relleno
  nocturno); mañana → pendiente primero; PLAN → `marcarEvocado`;
  `guardarContenido` centraliza la escritura de prefs.
- **`HechosStore.planParaRetomar`**: tipo `plan`,2..14 días, descanso3
  días, fijados→menos evocado→más reciente (sin azar).
- **VM**: `interpretarOrdenDeAvisos` — cadena tras la voz de Daniela y
  ANTES de G4 («nunca me avises» = silenciar, no una regla).
- **Lecciones**: (1) el gate de presupuesto va FUERA de `decidir` (si
  el worker salta, no hay efectos colaterales); (2) `when` exhaustivo
  al añadir `Tipo.PLAN` — compila solo si está la rama (su build
  valida); (3) test622/623 G12 actualizado a4 fuentes — actualizar
  labels cuando cambia el contrato, no solo el código.

---

## v1.64.64 (v156) — M21: CUERPO CON EMOCIÓN (13/12/2026)

- **Por qué**: investigación §C — la intensidad emocional debe ser
  CONTINUA y co-determinada (CHI'25/26), la cara a tope permanente
  pierde gama, y la mirada pesa más que las palabras (LOVOT).
- **Política nueva**: `EmocionIntensidad.calcular(emocion, animo,
  fatiga)` — BASE por emoción + anti-espejo + fatiga →0..95, pura y
  determinista. La VM la llama desde `intensidadDeEmocion` (ánimo de
  `MemoriaAfectiva`, fatiga de `EstadoTsundere`) y ChatActivity la
  pasa en sus DOS rutas de emoción (respuesta y pensamiento).
- **HTML**: `targetTecho` (cara), `escalaDur` en `playGesture`,
  `esc` en `EMOTION_PROFILE`, y la rama LOVOT de `idleGaze` que fija
  la mirada al centro durante la ventana.
- **Lecciones**: (1) test G11-bis del `playGesture(...)` hay que
  actualizarlo cuando cambia la firma — el contrato vive en el test;
  (2) `new Function` NO parsea imports de módulo — para sintaxis del
  HTML usa el test1 (`node --check` sobre el `<script type="module">`,
  ya existente) y confirma que los markers M21 viven AHÍ; (3) el bump
  de versión con ancho largo falla si el bloque difiere — usa el
  ancho mínimo (`versionCode`/`versionName`).

---

## v1.64.65 (v157) — M22: WIDGET GLANCEABLE + LOCK SCREEN (13/12/2026)

- **Por qué**: investigación §D.9 — superficie glanceable (NN/g): su
  estado y el aviso proactivo en el escritorio/lock screen, sin abrir
  la app; la misma info, sin push nuevo (el widget no notifica).
- **Piezas**: `WidgetEstado` (puro: sale de `EstadoTsundere`, cero
  personalidad nueva), `MarionettWidgetProvider` (Room en IO +
  RemoteViews), `AvisosStore` con aviso del día, worker con
  `VISIBILITY_PUBLIC` + refresh del widget, collect de `_nivelPaciencia`
  en el VM que refresca al cambiar.
- **Lecciones**: (1) el checker de recursos v1.59.1 solo miraba
  `res/drawable/` — un drawable en `drawable-nodpi` contaba como roto;
  ampliado a TODAS las carpetas `drawable*` (contrato actualizado);
  (2) tests que buscan palabras «prohibidas» en un archivo deben
  mirar IMPORTS (`/import[^\n]*X/`), no el texto — el KDoc cita
  TsunderePersonality y el layout comenta «sin WebView»; (3) strip de
  comentarios XML antes de barrer palabras en un layout.
- **(4) `gh release create` SIEMPRE con `--target <sha>`**: sin él
  etiqueta `main` (stale) — todos los tags viejos apuntan al mismo
  commit ajeno. Verificado: tag v1.64.65 = `acb6e1b0…` ✓.

---

## v1.64.66 (v158) — M23: MODO ENSAYO (13/12/2026)

- **Por qué**: investigación §E.11 — puente al mundo real: practicar
  ANTES reduce la ansiedad de la conversación real (bridge, no
  destino). Esfuerzo S-M respetado: todo puro excepto el modelo que
  ya existía (el rol es solo un bloque más en el prompt).
- **Piezas**: `EnsayoGuion` (política pura + catálogo + debrief),
  `EnsayoStore` (prefs compartidas), `ContextoPrompt.bloqueEnsayo`
  (inyección online+local), `interpretarEnsayo` en la cadena de
  comandos (antes que música).
- **Lecciones**: (1) el estado del modo vive en PREFS precisamente
  para que GroqRepository y ChatViewModel lo lean por la misma puerta
  (patrón ContextoPrompt desde v1.64.31); (2) ancla de edición: el
  primer intento metió la cadena en el builder de prompt (`original`
  no existe allí) — grep de la zona ANTES de pegar y verificar después
  las3 zonas; (3) «ya» suelto NO cierra el ensayo (es turno del rol):
  los cierres son frases enteras.

---

## v1.64.67 (v159) — HOTFIX: wiring M19 inexistente en AvatarController (13/12/2026)

- **Por qué**: el build del usuario falló con6 `Unresolved reference`
  en ChatActivity (M19 declaró callbacks en AvatarView; ChatActivity
  los pone en AvatarController, que no los reenviaba). Desde v1.64.62
  sin compilar.
- **Fix**:3 `var` +3 reenvíos `avatarView.onX → onX` +
  `fun pintarMemoria` delegando en la vista (mismo patrón que
  onHabilidadEvento et al.).
- **Lecciones**: (1) la batería NO compila Kotlin — para reglas de
  «que exista lo que se referencia» haz tests de CRUCE estático
  (refs en A vs declaraciones en B): ya está, con18 refs; (2) al
  tocar el cableado Activity↔Controller, revisar el receptor: la vista
  recibe del HTML, el controller reenvía a la activity; (3) un hotfix
  también lleva bump+batería+docs+ZIP+release con --target.

---

## v1.64.68 (v160) — M24: DOCK → HERRAMIENTAS RÁPIDAS (13/12/2026)

- **Por qué**: el dock del HTML vivía en `top:48px` — ZONA CUBIERTA
  por el `headerCard` nativo (la cabecera dibuja SOBRE el WebView):
  visible parcialmente, pero los toques no llegaban. Usuario pidió
  moverlos a «Herramientas rápidas» (la hoja inferior nativa).
- **Piezas**: dock CSS → `display:none`; `window.__m18AbrirPanel`
  (whitelist doble); `AvatarView.abrirPanelDock` vía
  `ejecutarComandoVisual`;3 `Herramienta(...)` en `tools_cat_avatar`;
  ✕ por panel + `mostrar()` con toggle real (antes no se podían cerrar
  — el `alternar` viejo siempre abría el primero oculto).
- **Lecciones**: (1) **un elemento fijo del WebView puede quedar bajo
  un view nativo superpuesto** — `position:fixed` no protege de la
  jerarquía de vistas de Android; (2) al ocultar un control que era
  el ÚNICO cierre, añade otro (aquí ✕ + toggle); (3) el test de cruce
  ahora cubre todos los miembros del controller (57 refs) con
  lookbehind para `::x.isInitialized`.

---

## v1.64.69 (v161) — REGLA CERO EMOJIS (13/12/2026)

- **Regla**: NINGÚN emoji en el proyecto, incluido el código (strings,
  comentarios, HTML, docs). Las flechas tipográficas (→ ↔ ↗) no son
  emoji y se conservan.
- **Cómo se hizo**: script de barrido con `\p{Extended_Pictographic}` +
  rango de banderas + FE0F, menos U+2190-21FF; reglas de frase primero
  («panel» + símbolo → «panel de dispositivos») y luego por carácter; widget
  rediseñado a estado en PALABRA.
- **Lecciones**: (1) el test de la batería YA barre353 archivos con la
  regla — no volver a introducir emojis sin que salte; (2) al renombrar
  ids de layout (`widget_emoji` → `widget_titulo`) actualizar el test
  en el mismo commit; (3) edits multilínea con backticks → usar
  edit_file, no `node -e` con comillas de bash.

---

## v1.64.70 (v162) — M25: WIDGET RICO (13/12/2026)

- **Por qué**: el usuario pidió «el widget es muy simple» — la regla
  cero emojis prohibía el pictograma; la respuesta es COLOR + PALABRA
  (titular de estado, acento hex, fatiga · hora).
- **Piezas**: `WidgetEstado.Vista(titulo, frase, aviso, acento)`
  (pura), provider pinta `setTextColor` + `setInt("setBackgroundColor")`
  en la
  barra, layout con `widget_barra`.
- **Lecciones**: (1) cuando un emoji se cae por regla, sustituir la
  función que hacía (marca visual) por color o tipografía — no solo
  borrarlo; (2) el color por estado es determinista y testeable
  (mismo estado → mismo hex); (3) RemoteViews admite
  `setInt(viewId, "setBackgroundColor", color)` por reflexión —
  RemoteViews NO expone `setBackgroundColor` y `setViewBackgroundColor`
  es API31 (minSdk26): el build de Jhojan falló en M25 hasta usar setInt.

---

## v1.64.71 (v163) — M26 (13/12/2026)

- **Herramientas rápidas**: primera categoría de
  `mostrarMenuHerramientas()` (string `tools_fast_access_title`); los3
  `tools_panel_*` viven SOLO ahí (test: ocurrencias ==1).
- **Shimeji**: `overlayAnimator` era translationY4dp → M26: bob10dp
  (1100ms) + rotation±1.6° (2300ms), ambos INFINITE/REVERSE. El
  `sway` no se guarda en overlayAnimator (solo se cancela el bob al
  ocultar — aceptable: ocultar cancela también por detenerse el root).
- **Debug chibi quieto**: verificar primero `node --check` del módulo
  (líneas173-8583 del HTML), luego `console` de WebView (F7): «Clip
  Idle cargado» / «VRM encontrado». Si el APK es anterior a v1.64.68,
  los tools no existen — pedir `versionName` del build instalado.

---

## v1.64.72 (v164) — M27: EXPRESIONES DEL CHIBI (13/12/2026)

- **Causa raíz**: no faltaba maquinaria (EMOTION_MAP, EMOTION_PROFILE,
  EMO_CUERPO, VIDA_VALENCIA, gestos) — faltaban DISPAROS: la detección
  casi nunca salía de NEUTRAL.
- **Piezas**: `detectarEmocionRespuesta` (reglas ordenadas +
  `gritos = count('!'|'¡')` + regex `\bya\b`), `detectarEmocionUsuario`
  (`Emotion?`, enganchado en `enviarMensaje` antes del turno).
- **Lección**: al ampliar reglas de emoción, mantener el orden
  específico→general y el fallback NEUTRAL; la respuesta del turno
  SOBRESCRIBE la reacción del usuario (correcto: su cara final cuenta
  lo que ella dijo).

---

## v1.64.73 (v165) — HOTFIX RemoteViews (13/12/2026)

- **Error**: `views.setBackgroundColor(...)` no existe en RemoteViews;
  `setViewBackgroundColor` requiere API31 (minSdk26).
- **Fix**: `views.setInt(viewId, "setBackgroundColor", color)` —
  reflexión soportada por RemoteViews desde API1.
- **Regla**: al pintar widgets, solo APIs de RemoteViews confirmadas:
  setTextViewText, setTextColor, setViewVisibility, setInt,
  setImageViewColorFilter. El test M25 exige el setInt.

---

## v1.64.74 (v166) — M28 (13/12/2026)

- **Regla widget**: NUNCA `<View>`/`<Space>` en layouts RemoteViews —
  solo la lista blanca (LinearLayout, TextView, ImageView…). Causa
  raíz de «El Widget no se carga».
- **Toques del avatar**: `panelAbierto` en AvatarView + JS
  `AndroidBridge.panelEstado(bool)` llamado desde `avisarPanelEstado()`
  (mostrar/cerrar). Sin panel → `onTouchEvent=false` (capa visual).
- **File chooser**: `WebChromeClient.onShowFileChooser` en AvatarView
  → `onFileChooserPedir` → ChatActivity `archivoAvatarLauncher`
  (OpenMultipleDocuments) → `devolverFileChooser(uris)`.
- **Escáner**: `domain/dispositivos/DispositivosEscaneo` (objeto, ventana
  `VENTANA_MS=6000`, enCurso para no apilar) → `avatarView.avisarEscaneo`
  → `window.__dispEscaneo(json)`. JSON: `{nombre, motor, host, puerto,
  detalle, compatible}` — compatible SOLO para motor ha/mqtt.
- **Demo**: fuera del arranque del panel; `__dispComandar` (voz) sí
  mantiene fallback demo si `!Disp.conectado`.
- **Lección**: al cambiar CSS de posición de paneles, actualizar el
  test M24 que fija `top:` (aquí → centrado `top:50%`).

---

## v1.64.75 (v167) — M29: PULIDO (13/12/2026)

- CSS paneles: `.m18-panel:not([hidden])` + keyframes `m18in` —
  OJO: cualquier animación de `transform` en los paneles DEBE
  conservar `translateY(-50%)` (si no, salen del centrado).
- Cierre por toque exterior: listener capture en `document`, verifica
  `abierto.contains(ev.target)` (los ✕ y botones internos no lo
  disparan).
- `disp-rescan` → mismo pipeline que `__m18AbrirPanel('dispositivos')`.
- `WidgetEstado`: corte de aviso con `substringBeforeLast(' ')` +
  `ifEmpty` (strings sin espacios) + "…".

---

## v1.64.76 (v168) — M30: CARGA DEL AVATAR (13/12/2026)

- **Overlay** `#carga-avatar` en HTML puro (sin JS para aparecer);
  helper `cargaAvatarListo()` en el módulo llamado en éxito +2
  errores; progreso en `#carga-avatar-pct`.
- **Asset**: `assets/chibi_carga.png` (copia de
  `res/drawable-nodpi/marionett_chibi.png` — PIL no disponible en el
  sandbox, va a tamaño completo1.1 MB).
- **CALIDAD.indice:1** (arranque1.5) — el adaptador existente lo
  sube/baja; NO tocar la histéresis.
- **No hacer**: cambiar `cacheMode` de LOAD_NO_CACHE (riesgo de
  servir HTML/JS viejos tras actualizar el APK); reordenar el módulo
  para fetch temprano del VRM (cirugía sobre el camino crítico sin
  poder probar en dispositivo).

---

## v1.64.77 (v169) — M31 (13/12/2026)

- Petición explícita del usuario: sin pantalla de carga — no volver
  a añadirla (el test M31 lo prohíbe: `carga-avatar`, helper y asset
  deben dar0 rastros).
- M30 se reduce a SOLO `CALIDAD.indice:1` (arranque1.5 + adaptador).
- El usuario percibe la carga larga (three.js + VRM17MB) — si vuelve
  a quejarse, la vía honesta es OPTIMIZAR el asset (VRM más ligero)
  o precarga en segundo plano, no una pantalla de espera.

---

## v1.64.78 (v170) — M32: AR (13/12/2026)

- **Piezas**: `ui/ar/ArMarionettActivity` (AppCompatActivity),
  `layout/activity_ar.xml` (`<fragment>` ArFragment + burbuja +
  botones), `layout/ar_tarjeta.xml`, deps
  `io.github.sceneform:core|uix:1.2.1`, manifest: CAMERA +
  `camera.ar required=false` + meta `com.google.ar.core.minSdkVersion=24`.
- **Perceptor**: la AR reutiliza el pipeline del chat SIN duplicarlo —
  `ImageAttachmentPlan.decide` con `ActivityManager.MemoryInfo` y
  `perceptorPrompt(null)`. Si describe devuelve null → burbuja
  «No pude verlo ahora».
- **Ojo**: `PixelCopy.request(window, …)` incluye la UI propia en la
  captura — el prompt del perceptor ya prohíbe transcribir texto, así
  que no se auto describe.
- **Dispositivo**: el Galaxy A12 (SM-A127M) puede NO estar en la lista
  de ARCore — ArFragment mostrará su mensaje; si el usuario lo ve,
  ofrecer la vía ligera (cámara + FastVLM sin planos).

## v1.64.79 (v171) — M33: Autonomía restaurada (13/12/2026)

- **Causa real de «menos autónoma»**: `isListening` (reconocedor
  permanente) casi siempre en true congestionaba `vidaPulso` y
  `concienciaPulso`; `setMundo(false)` no limpiaba `cuerpo.caida`.
  Fix en `AvatarWebView.html` (2 gates + 1 limpieza). La maquinaria
  M7.8/M7.9 sigue intacta desde v1.50 — no había código perdido.
- **Seguridad**: al hablar ella, `ChatActivity` llama
  `pausarVoiceService()` en el TTS — quitar `isListening` de los
  gates no provoca que se escuche a sí misma.
- **rsvg-convert**: NO en la app; script del PC
  `docs/planos/svg_a_png.sh` para los 4 planos.
- **Tests**: 4 nuevos (batería **363**). `git log -S isListening` es
  la forma de auditar este gate en el futuro.

## v1.64.80 (v172) — FIX: Sceneform coordenadas reales (13/12/2026)

- **Su build falló** con «Could not find io.github.sceneform:uix:1.2.1»
  → esas coordenadas NO existen (error de M32). Correctas, verificadas
  contra `gradle.properties` del fork (sceneview/sceneform-android):
  **`com.gorisse.thomas.sceneform:sceneform:1.24.0`** (GROUP/VERSION
  publicados a Maven Central; un artefacto con core+ux).
- **Java 17 obligatorio** (Filament 1.72 bytecode17): source/target
  y jvmTarget a 17. Manifest + `com.google.ar.core = optional`.
- **Imports de ArMarionettActivity sin cambios**: el fork conserva
  `com.google.ar.sceneform.ux.*` (verificado en su árbol:
  `setOnTapArPlaneListener` en BaseArFragment:149).
- **Lección**: verificar coordenadas ANTES de M-next — en M32 solo
  comprobé `core` por HTTP y ni siquiera eso quedó confirmado; el
  usuario lo descubrió al compilar. Regla: coordenadas nuevas de
  terceros se comprueban con el `gradle.properties`/README del repo
  fuente, no de memoria.
- **Tests**: batería **364**.

## v1.64.81 (v173) — FIX:3 errores de Kotlin en la AR (13/12/2026)

- Su build ya RESUELVE dependencias (coords nuevas ✓) y falló solo en
  `ArMarionettActivity`: (1) `Plane.Type.POSE_UPWARD_FACING_SURFACE`
  ya no existe en ARCore 1.57 → filtro por normal
  `centerPose.getYAxis()[1] < 0.9f`; (2) `decide(availableRamMb:Long)`
  recibía Int → sin `.toInt()`; (3) `::perceptor.isInitialized` con
  `by lazy` no compila → `perceptor` nullable + `perceptor?.close()`.
- **Lección**: no usar constantes de APIs de terceros que no pudiste
  verificar — preferir primitivas geométricas estables (normales,
  poses). `git log -S POSE_UPWARD` para auditar.

## v1.64.82 (v174) — FIX: InflateException de ArFragment (13/12/2026)

- Crash al abrir la AR: `activity_ar.xml` nombraba
  `io.github.sceneform.ux.ArFragment` (paquete viejo de M32) — en
  runtime esa clase no existe. Corregido a
  `com.google.ar.sceneform.ux.ArFragment`; test prohíbe
  `io.github.sceneform` en XML; grep runtime =0 restos.
- Tras el fix la pantalla AR queda en pie; la burbuja del perceptor
  es el aviso honesto si FastVLM no está listo (diseño, no crash).

## v1.64.83 (v175) — M37: CHIBI3D EN LA AR (21/12/2026)

- Pedido: avanzar la **realidad aumentada** con el modelo chibi en
  vez del Avatar VRM (era AR, no VR; la «carga» de M31 era pantalla
  de carga por estética — no mezclar historiales).
- **`ui/ar/ChibiAr.kt` (nuevo, puro)**: `PARTES` (5 esferas en
  metros: vestido/cabeza/pelo/ojos), paleta muestreada del PNG real
  (`COLOR_PIEL/PELO/VESTIDO/OJOS`), `reaccionPara` (impar=salto,
  par=inclinación), `frasePara` (ciclo de3), `ALTURA`/`Y_ETIQUETA`.
- **`ArMarionettActivity.colocarChibi`**:4 materiales con
  `MaterialFactory.makeOpaqueWithColor(this, Color(c))` →
  `CompletableFuture.allOf` → `join` → esferas con
  `ShapeFactory.makeSphere(radio, centro, material)` agrupadas en un
  nodo hijo `grupo` bajo el `TransformableNode`; etiqueta
  `ViewRenderable` (`ar_tarjeta`) en `Y_ETIQUETA`. `iniciarBob`
  (bob ±12 mm,1100 ms REVERSE infinito) y `reaccionarChibi` (tap →
  salto620 ms / inclinación720 ms) — `animChibi` único: cancelar
  antes de arrancar el nuevo; `onAnimationEnd` solo actúa si
  `animChibi === a`. `onDestroy`: cancela anim + detach del anchor.
- **API del fork verificada**: `sceneview/sceneform-android` = fuente
  de `com.gorisse.thomas.sceneform` (GROUP/VERSION de su
  `gradle.properties`). Ojo futuro: **`MaterialFactory.makeOpaque` NO
  existe aquí** — es `makeOpaqueWithColor(Context, Color)`.
- **Batería:374** (+10 checks M37). Kotlin sin compilar en el
  sandbox: compilar en Android Studio (v1.64.83) y probar en el
  teléfono según `INSTRUCCIONES_PRUEBA.md` (nueva sección M37).

## v1.64.90 (v182) — M44: MODO JUGADOR (24/12/2026)

- **Estado M44** (`AvatarWebView.html`): `{primeraPersona:true, iniciado, joyX/joyY, jugX/jugZ, jugYaw/jugPitch, jugRumbo, moviendo, clipPrev, caminando, mixerCasa}`; UI `#m44-joystick`+`#m44-joystick-knob` (CSS `.activo`) y `#m44-vista` (conmutador1ª/3ª); joystick con `pointerdown/move/up`+`setPointerCapture` (stopPropagation para no luchar con la órbita); handler del conmutador alterna `M44.primeraPersona`, visibilidad de ella y HUD.
- **`moverJugadorMundo(delta, enGim)`**: corre en `actualizarCamaraMundo` DESPUÉS del heal NaN; si `enGim` no hace nada (el gimnasio manda) y en1ª persona `return` antes de la órbita (la cámara la pone él: `position.set(jugX, piso+1.55, jugZ)` + `lookAt` con jugYaw/jugPitch). Input = joystick (adelante = −joyY relativo al rumbo:1ª = jugYaw,3ª = −MUNDO_CAM.yaw; strafe = (−dirZ, dirX)); velocidad2,2 m/s; **colisión**: `salirDeCajas(tmp, 0.32)` y DESPUÉS clamp a `zc.lim ±0,35` (la pared gana); TP: `raiz.rotation.y = initialAvatarYaw + atan2(mx,mz)` + clip caminata (`resolverClipM44(/caminar|walk/i)`, restaura `clipPrev` al soltar); sin input: sincroniza jugador desde `raiz` si `caminata.estado==='camina'` (irAZona) y congela `caminata.espera≥4` (sin paseos autónomos); al final `raiz.position.set(jugX, zc.piso, jugZ)` y `raiz.visible = !primeraPersona` (maneja VRM que carga tarde).
- **Mirada FP**: rama al inicio de `camMover` (requiere `juego.fase==='reposo'`): `jugYaw −= dx·0,005`, `jugPitch` clamp [−1,1,0,9].
- **Órbita3ª**: el tgt pasa a `jugX/(zc.piso+1.0)/jugZ` cuando `M44.iniciado`.
- **Zona**: `entrarZonaCasa` inicializa `jugX/jugZ = spawn`, `jugYaw = atan2(tgt−spawn)`, `iniciado=true`.
- **`setMundo`**: on → `M44` reset + `.activo` en UI + `AndroidBridge.setOrientacion('horizontal')`; off → clases fuera + `setOrientacion('vertical')` + `currentVrm.scene.visible = true` + reset.
- **Animaciones de muebles**: `Casa.glb` **sustituida por la animada de Drive** (21.731.280 B,10 clips, «Todo en movimiento» = maestra en LoopRepeat sobre mixer de `casa`); `prepararAnimM44(glb, casa)` dispara en `cargarCasaM43` tras `__casaCargada`; extras `./modelos/animaciones/Cocina.glb` + `Cafetera.glb` vía `incorporarClipsExtrasM44` (nodos filtrados con `THREE.PropertyBinding.sanitizeNodeName`; solo clips con ≥1 pista enlazable).
- **Kotlin**: `AvatarView.AndroidBridge.setOrientacion(modo)` → `(context as? Activity)?.requestedOrientation` con `SCREEN_ORIENTATION_SENSOR_LANDSCAPE/PORTRAIT` (imports `Activity`/`ActivityInfo`).
- **Batería**: test M43c de animaciones ahora exige ≥10 + «Todo en movimiento»; bloque **M44** (+17 asserts) → **495 ok**.
- **Ronda2 (fix)**: el giro a horizontal **recreaba** `ChatActivity`/`HomeLauncherActivity` (sin `configChanges`) → mundo perdido («solo se puso horizontal y ya»). Manifest: `android:configChanges="orientation|screenSize|screenLayout|smallestScreenSize|keyboardHidden|density"` en ambas (ambas alojan `AvatarView`); resize cubierto por `asegurarTamano`+listener `resize` del HTML. Guardián **M44-r2** → **497 ok**.
- **Ronda3 (fix)**: toques de la página bloqueados — `AvatarView.onTouchEvent` (M28) devolvía `false` salvo `panelAbierto` → **joystick/cámara sin recibir pointerdown**. Fix: `@Volatile var mundoPagina` (lo pone `fun setMundo`) + condición `panelAbierto || mundoPagina`; puente `@JavascriptInterface fun onMundoEstado(estado)` → `var onMundoEstado: ((Boolean)->Unit)?`; `ChatActivity`: `ocultarChromeMundo()/mostrarChromeMundo()` (guarda/restaura visibilidad de `quickActionsScroll`, `avatarGestureHint`, `recyclerChat`, `headerCard`, `welcomePanel`, `loadingIndicator`, `liveShareStatusText`) + `if (!mundoAbierto) gestosAvatar?.observar(event)` en `dispatchTouchEvent` (el pinch nativo `zoomAvatarBy` rotaba la vista). HTML: `AndroidBridge.onMundoEstado('on'/'off')` en `setMundo`; CSS joystick/vista `bottom:84px`; `entrarZonaCasa` empuja el spawn (`salirDeCajas(tmpZ,0.35)` + clamp `lim±0.35`) y elige rumbo libre con `rumboBloqueadoM44` (sonda3 m cada0,25 m,8 rumbos). Layout: `inputContainer` `paddingVertical3dp`+`marginBottom6dp`, `userInput` `minHeight34dp`. Guardián **M44-r3** (+9, test M28 actualizado) → **506 ok**. `.kt`: `AvatarView.kt`, `ChatActivity.kt`.
- **Ronda4 (v1.64.91, reglas del usuario)**: **(1) «El joystick NUNCA mueve a Marionett, solo la observo»** → `moverJugadorMundo` ya NO hace `raiz.position.set` ni gira/clip a ella; ella se coloca en `entrarZonaCasa` en `z.spawn` (visible1ª y3ª) y su altura es `M44.ellaPiso` (`aplicarPosturaCuerpo` y el bob de `caminata` la respetan: no flota al cambiar de planta); en3ª NO hay cuerpo (solo cámara). **(2) «Escaleras sin colisión → subirlas caminando»** → el modelo NO trae malla de escaleras (528 nodos,0 con «stair/escalera»): `PUERTA_M44 {x2.9-4.6, z7.25-7.95}` (puerta del fondo) + `chequearPuertaM44` (disparo por borde + enfriamiento2,5 s) eleva `jugY`0→2,9 en0,9 s y `cambiarZonaM44(id)` cambia `modoVista`+`MUNDO_PISO` SIN tocar posición; FP usa `ojos = jugY+1.55` y la órbita `tgtY = jugY+1.0`. **(3) «No se puede acceder a todo»** → HUD `#m44-zonas` (SALA·COCINA·JARDÍN·MI CUARTO·CUARTO·BAÑO, `pointer-events:none` en contenedor / `auto` en botones, `pintarZonaHUD` resalta la activa) + `lim.sala.maxX`10→13,5 + `esControlM44(ev)` en `camAbajo/camMover` (los toques del joystick giraban la vista). **(4) «No se pueden usar los muebles»** → `tocarObjetoMundo` sube ancestros contra `accionCasaM44`: nevera/puertas/corredera/ventilador con los clips del `Casa.glb` vía `reproClipCasaM44` (pausa `accionMaestra`, contador `casaActivos`, reanuda al `finished`), y sentarse = `caminataHacia(punto)` + `iniciarPoseCuerpo('sentarse',2.2)` (si está a>6 m avisa). **(5) «Camina ultra deformada»** → `applyGesturePose`/`updateGesture`/dance/party/interacción (paso4) hacían `+=` SOBRE el clip → ahora `if (!(mundoOn && mundoClipNombre))` los cede (M43 solo cedía el paso3); el joystick ya NO lanza `__mundoClip` (sin cuerpo no hay clip). `idleMixer` NO era el culpable (M7 ya lo apaga en el mundo). Guardián **M44-r4** (+10; r1/M43c actualizados) → **515 ok**. `.kt`: NINGUNO; `build.gradle.kts` 183/1.64.91.
- **M45-r1 (v1.64.92, 27/12)**: capturas del chat → dos defectos. (1) **Nombre del usuario revertido** («Milan» aceptado → «Jhojan» al turno siguiente): el kernel congelaba el nombre en el prompt. Fix: `TsunderePersonality.nombreUsuario` (var, private set) + `fijarNombreUsuario(nombre)` — valida (2-24 car., no «Marionett») y reconstruye `kernel` + `promptOnline`/`promptOffline`; `SYSTEM_PROMPT`/`OFFLINE_SYSTEM_PROMPT` de val a getter en vivo (los5 lectores no cambian); `Consciencia.bloquePrompt/bloquePromptCorto(nombreUsuario)` (el corto añade la línea del nombre); `Espejo.reconocimiento`, «¡JHOJAN!» furioso, saludo mañanero y cumpleaños interpolados. `ChatViewModel`: `init` restaura el nombre de prefs (`marionett_chat_mode` → `nombre_usuario`); `interpretarCorreccionNombre` (regex «me llamo|me llama(n)|me dicen|mi nombre es|llámame|puedes llamarme X»; descarta «no me llamo X» y palabras-no-nombre; capitaliza) corre en `procesarComandosRapidos` ANTES de música/archivos; guarda prefs y responde determinista (no depende del SLM). (2) **«Buscando «ado»…» sin final**: `MusicControl.abrirReproduccion` dispara `INTENT_ACTION_MEDIA_PLAY_FROM_SEARCH` y devuelve OK al LANZAR (sin callback del reproductor) → el mensaje ahora aclara «si en unos segundos no suena nada, el reproductor no encontró nada». Nota: las «ambiciones» que recitó Marionett son la respuesta determinista de `Consciencia.responder` (RE_AMBICION → AMBICIONES, diseño A15) — no es fuga del modelo. Guardián M45-r1 (+8) → **523 ok**. `.kt`: `TsunderePersonality.kt`, `Consciencia.kt`, `Espejo.kt`, `ChatViewModel.kt`.
- **M45-r2 (v1.64.93, perfil musical)**: el usuario confirmó que «reproduce Ado/Michael Jackson» SÍ funciona; el hueco era el PERFIL: no sabe lo que escuchas ni lo que odias, y «reproduce música aleatoria» sale con consulta literal `aleatoria` (`extraerConsulta` no la filtra) → el reproductor elige (metió reguetón detestado). Nuevo **`data/local/PerfilMusical.kt`** (objeto, estilo DiarioStore/JsonListStore): `historial` (máx200, {fecha,titulo,artista}, dedup misma pista <10 min), `gustos`/`fijarGusto` (máx40), `esOdiado` (contains bidireccional, consulta ≥4), `elegirAleatorio` (pista al azar del historial sin odiados), `artistasFrecuentes`, `resumen` (top3 + última + te gusta + nunca). **`NowPlayingWatcher`**: `apuntarEnPerfil(np, context)` en `refresh()` (sondeo1,5 s) y `sincronizarSesiones` (a demanda), con clave volátil título|artista y ventana de10 min; solo metadatos de MediaSession (doc del servicio actualizada; sin audio ni texto de notificaciones). **`ChatViewModel`**: `interpretarPerfilMusical` en `procesarComandosRapidos` ANTES de música — Normalizer NFD (tildes), enseñanza «odio/detesto/no soporto/no me gusta X» y «me gusta/encanta/fascina/amo X» (≤4 palabras, guardas «verte/cuando/que…»), consultas «mis gustos musicales / mi historial de música / qué he escuchado / qué música me gusta|odio / qué sabes de mi música» → `resumen`; en `interpretarOrdenDeMusica`: `CONSULTAS_ALEATORIAS` {aleatoria, aleatorio, random, cualquier cosa} → `elegirAleatorio` + `abrirReproduccion("artista titulo")` + «De TU historial…», y `esOdiado` → «X no. Tú me enseñaste que eso NO te gusta…». Límite: historial SIN retroactivo (crece desde que suena con acceso a notificaciones activo). Guardián M45-r2 (+9) → **531 ok**. `.kt`: `PerfilMusical.kt` (NUEVO), `NowPlayingWatcher.kt`, `ChatViewModel.kt`.
- **M45-r3 (v1.64.94, bug del nombre como gusto)**: el usuario reportó que su nombre quedó anotado como gusto musical. Causa: los regex de enseñanza (r2) no tenían límite de palabra — el verbo «amo» del alternante matcheaba el substring «amo» dentro de «llamo», y la frase negada «no me llamo X» (que `interpretarCorreccionNombre` descarta y devuelve null) caía al perfil y anotaba el nombre. Fix: (1) lookarounds `(?<![a-záéíóúñü])` al inicio del verbo en `RE_GUSTO_MUSICAL` y `RE_ODIO_MUSICAL` (el `\b` de java.util.regex es ASCII y falla con «á»); (2) `interpretarPerfilMusical` retorna null si `RE_NOMBRE_USUARIO.containsMatchIn(texto)` — el flujo del nombre SIEMPRE gana; (3) guardas: el capture igual a `TsunderePersonality.nombreUsuario` o `ASSISTANT_NAME` nunca se anota; (4) `limpio.substringBefore(" y ").substringBefore(" ni ")` — una sola cosa por enseñanza. Guardián M45-r3 (+3) → **534 ok**. `.kt`: `ChatViewModel.kt`; `build.gradle.kts` 186/1.64.94.
- **M45-r4 (v1.64.95, baile roto)**: «ya no baila cuando suena la música» (chat). Dato del usuario: baila al abrir el panel «Música y reacciones» → `refresh()`/`sincronizarSesiones` a demanda OK; automática muerta. Diff e6e1f9a..HEAD: la cadena del baile completa está intacta (ni `AvatarView`, ni `AvatarController`, ni `MusicReactionController` tocaron; el único cambio HTML cercano era el gate M44-r4 que solo aplica en mundo con clip). Causa real en `MusicReactionController.start()`: el latido de 2,5 s sincronizaba solo `if (estado.dancing || estado.usaAnimacion || estado.party)` → si la música empieza con ella quieta nunca sincroniza (deadlock); y en `NowPlayingWatcher.onListenerDisconnected` nunca se pedía rebindeo → con HyperOS matando el servicio, el sondeo moría sin auto-reparación. Fix: latido INCONDICIONAL (StateFlow dedupa valores iguales; coste = la consulta que ya hacía el panel) + `pedirReconexion(this)` en `onListenerDisconnected`. Guardián M45-r4 (+2) → **536 ok**. `.kt`: `MusicReactionController.kt`, `NowPlayingWatcher.kt`; `build.gradle.kts` 187/1.64.95.
- **M45-r5 (v1.64.96, baile importado se corta y repite)**:3 causas probadas. (1) **HTML**: `avanzarPieza` solo saltaba piezas con `ok===false`; un REJECT de `reproducirVrma` (carga/decode roto) subía por el await al catch de `lanzarSiguientePieza` → `c.activa=false; detenerVrma()` → el procedural de siempre toma el relevo. Además el límite de saltos era `c.transiciones < c.piezas.length*3` ACUMULATIVO (los remates de 0,33 s suman transiciones rápido: minutos de baile lo agotan y entonces UN fallo = muerte). Fix: `intentarPieza(pieza,bpm)` (try/catch → false), usada por `avanzarPieza` y por `bailarCoreografia` (la primera pieza rota también se salta con bucle de saltos), y límite por `c.fallosSeguidos` (≤ piezas.length) que se REINICIA con cada pieza buena. (2) **`CoreografiaDeBaile.programar`**: el programa era UNA base (×2 vueltas) + hasta 2 remates, en `bucle=true` eterno → «3-4 bailes iguales» literal. Fix: ROTACIÓN — `inicio` = aprobada del ensayo → por ritmo → azar; `rotacion = List(min(bases.size,12)) { bases[(inicio+i)%bases.size] }` con remates intercalados cíclicos; el bucle recorre toda la biblioteca y cada cambio de canción reprograma. (3) **`ChatActivity.onAnimacionError(motivo=='baile')`** descartaba TODAS las animaciones de la sesión al primer error → `erroresBaileSeguidos` (≥3 seguidos para descartar; reset al arrancar coreografía). Nota: el dictamen fotograma a fotograma del pack está como BPM en `BpmConocido` (18 bailes) y ya ordena la apertura por cercanía de ritmo (`elegirBasePorRitmo`); la variedad nueva viene de la rotación. Guardián M45-r5 (+4) → **540 ok**. `.kt`: `CoreografiaDeBaile.kt`, `ChatActivity.kt`; `build.gradle.kts` 188/1.64.96.
- **M45-r6 (v1.64.97, compartir archivos REAL)**: el panel del dock «Compartir archivos» (M18/G14) era simulación: (a) los archivos vivían solo en memoria JS — `Compartir.guardar()` persistía metadatos sin bytes y al recargar `reenviar` decía «Ese archivo vive en el catálogo, no en memoria»; (b) la salida usaba `navigator.share` (no existe en el WebView de Android) y `<a download>` (sin DownloadListener) — botones muertos; (c) nada llevaba el archivo a Marionett. Fix: **puente** (`AvatarView.AndroidBridge`): `compartidoGuardar(nombre,tipo,base64)`, `compartidoListar()`, `compartidoCompartir(ruta)`, `compartidoAbrir(ruta)`, `compartirTextoDesdeHtml(texto)`, `compartirCaptura(nombre,base64)` + push `publicarCompartidos(json)`/`compartidosPintarEstado(texto)`; **ChatActivity**: store real `files/compartidos/` con `indice.json` ({id,nombre,tam,tipo,fecha,ruta}; techo50/8MB; sanitiza nombre), `guardarCompartido` (Base64 NO_WRAP → bytes), `publicarCompartidos` (poda entradas muertas), `compartirCompartido`/`usarCompartido` vía FileProvider (`${applicationId}.compartidos`, `res/xml/compartido_paths.xml`: files-path compartidos + cache-path capturas) con `procesarDocumentoLocal` para «usar» (la vía real: LocalDocumentReader → pregunta → análisis), `compartirTextoDeHtml` y `compartirCapturaDeHtml` (ACTION_SEND + createChooser); **HTML**: `__compartidosPintar` (reemplaza el catálogo con el del disco + conserva los de sesión con bytes), `base64De` (FileReader→base64), `recibirArchivos` persiste cada ≤8 MB, `reenviar` sale por hoja nativa, botón **«usar»** por entrada, captura/enlace/mensaje vía puente, llamada `compartidoListar()` al abrir. Guardián M45-r6 (+7) → **547 ok**. `.kt`: `AvatarView.kt`, `ChatActivity.kt`; `AndroidManifest.xml`; `res/xml/compartido_paths.xml` (NUEVO); `build.gradle.kts` 189/1.64.97.
- **M45-r7 (v1.64.98, compartir ENTRE DISPOSITIVOS)**: el usuario precisó que el objetivo era device-to-device (Marionett ya accede a todos los archivos con MANAGE_EXTERNAL_STORAGE). Faltaba el lado receptor: manifest ChatActivity += intent-filters `ACTION_SEND` y `ACTION_SEND_MULTIPLE` con `mimeType="*/*"` + `launchMode="singleTask"` (exported=true ya estaba) → «Marionett» aparece en la hoja del sistema (Quick Share, WhatsApp, Galería, Archivos). `ChatActivity.procesarIntentCompartido(intent)` en `onCreate` (frío) y `onNewIntent` (caliente): SEND → `EXTRA_STREAM` Uri o `EXTRA_TEXT`; SEND_MULTIPLE → ArrayList<Uri>; `recibirCompartidoDeOtroDispositivo` copia por `contentResolver.openInputStream` a `files/compartidos` y da de alta en `indice.json` (helper nuevo `agregarAlIndice`, reutiliza carpetaCompartidos/nombreSeguro/publicarCompartidos de r6) con nombre visible vía `OpenableColumns.DISPLAY_NAME`; texto → `texto-<ts>.txt`; toasts de resultado. Círculo completo A↔B: A comparte por ↗/Quick Share → B elige Marionett en su hoja → catálogo de B → «usar» o reenvío. Guardián M45-r7 (+3) → **550 ok**. `.kt`: `ChatActivity.kt`; `AndroidManifest.xml`; `build.gradle.kts` 190/1.64.98.
- **M45-r8 (v1.64.99, enviar aplicaciones)**: nuevo `domain/aplicaciones/ExtractoraDeApks.kt` — `listar(context)` via `getInstalledPackages(GET_META_DATA)` (deprecated-suppressed; válido en API 30+ SOLO con `QUERY_ALL_PACKAGES`, añadido al manifest con tools:ignore al estilo del MANAGE_EXTERNAL_STORAGE existente) → `AppInstalada(nombre,paquete,version,tamBase,esSistema)` ordenada user-first; `extraer(context,paquete)`: sin splits → copia `sourceDir` a `cache/compartidos/<Nombre>-v<versión>.apk` (mime `application/vnd.android.package-archive`); con `splitSourceDirs` → ZipOutputStream con entradas `base.apk`+`split_N.apk` → `.apks` (mime zip). La extracción va a CACHE (ya cubierta por cache-path `compartidos/` del FileProvider de r6) para no inflar el catálogo. Puente: `AvatarView.onAppsListar/onAppCompartir` + `@JavascriptInterface appsListar()/appCompartir(paquete)` + push `publicarApps(json)`. `ChatActivity`: `listarAppsCompartibles()` (JSONArray → publicarApps) y `compartirAplicacion(paquete)` (extraer → uriCompartido → ACTION_SEND chooser; `publicarEstadoComp` con MB). HTML: h4 «Aplicaciones · enviar a otro dispositivo» + `#comp-apps` + `#comp-apps-lista` (max-height 190px), `window.__appsPintar` (li con nombre·sistema, versión·MB, botón «enviar» → `AndroidBridge.appCompartir(paquete)`). Flujo: A panel Compartir → Aplicaciones → enviar → hoja nativa → Quick Share → B Marionett → catálogo r7. Instalar en B = sistema de B (pendiente ofrecido: REQUEST_INSTALL_PACKAGES). Guardián M45-r8 (+5) → **555 ok**. `.kt`: `ExtractoraDeApks.kt` (NUEVO), `AvatarView.kt`, `ChatActivity.kt`; `build.gradle.kts` 191/1.64.99.
- **M45-r9 (v1.64.100, auditoría profunda N1+N2+N5+N3)**: los4 hallazgos aprobados por el usuario. **N1 (privacidad de respaldo)**: el barrido de la auditoría probó que26 SharedPreferences estaban en el código pero solo6 en las exclusiones — el diario de vida (`diario_vida`), el perfil musical (`perfil_musical`), el nombre del usuario (`marionett_chat_mode`), identidad, reglas y rituales viajaban al respaldo de Google y a la transferencia de dispositivo. Fix RADICAL por dominio: `backup_rules.xml` y `data_extraction_rules.xml` excluyen `sharedpref/database/file/external` COMPLETOS (cloud-backup y device-transfer) — no hay lista que quede cortina: cualquier store nuevo nace local. **N2 (techo del receptor)**: `ChatActivity.recibirCompartidoDeOtroDispositivo` (r7) hacía `openInputStream(uri).readBytes()` — archivo entero en RAM; ahora copia por bloques de64 KB con `TOPE_RECIBIDO` =300 MB, rechaza con su voz vía `publicarEstadoComp`, borra el temporal en error/cancel; SEND y SEND_MULTIPLE (toda la entrada externa) pasan por aquí; los Base64 de `guardarCompartido`/`compartirCapturaDeHtml` quedan como están (origen: el propio WebView). **N5 (guardianes JVM)**: lógica pura extraída — `PerfilMusical.Logica` (cruza bidireccional, `odiadosDe`, `esOdiadoEn`, `elegirAleatorioDe(historial,odiados,indice)` determinista; el mínimo de4 va en el campo grande, un odio de3 letras «pop» sigue filtrando) y `ExtractoraDeApks.nombreDeArchivo/empaquetar` (internal); `TsunderePersonality` ya era puro (sin Context). **2 tests rotos REPARADOS**: `ConscienciaTest` usaba la firma PRE-r1 de `bloquePromptCorto()` (sin nombre) y `CoreografiaDeBaileTest` el contrato PRE-r5 de `programar` — ambos habrían roto `gradlew test` desde v1.64.92/96; reescritos al contrato vigente (+ rotación completa y preferida del ensayo). **+3 tests**: `TsunderePersonalityTest`, `PerfilMusicalLogicaTest`, `EmpaquetadoApksTest`. **N3 (firma estable)**: task `asegurarKeystore` en gradle — crea `app/marionett.keystore` (RSA2048, validez30 años, datos fijos) con el keytool del JDK en la PRIMERA compilación si falta; release Y debug firman con ella (instalar una update por ZIP de otra máquina ya no exige desinstalar); override por `MARIONETT_STORE_FILE/STORE_PASSWORD/KEY_ALIAS/KEY_PASSWORD` en local.properties; keystore en `.gitignore`. Guardián M45-r9 (+4) → **559 ok**. `.kt`: `ChatActivity.kt`, `PerfilMusical.kt`, `ExtractoraDeApks.kt`; `backup_rules.xml`+`data_extraction_rules.xml`; `.gitignore`; `build.gradle.kts` 192/1.64.100; +3 tests JVM.
- **M45-r10 (v1.64.101, escáner de dispositivos FUNCIONAL)**: «El Scanner de dispositivos inteligentes no funciona». El lado de conexión ya era real (códec MQTT 3.1.1 en JS + WebSocket, `conectarMqtt`/`conectarHa`, «Usar» precarga `ws://host:puerto`) — el escáner M28 era el eslabón muerto, con4 fallas de raíz: (1) **NsdManager desde el hilo principal** — el puente (`AvatarView.dispositivosEscanear` → post al main) llegaba a `escanear` que llamaba `discoverServices/resolveService/stopServiceDiscovery` en el principal: Android 12+ lo rechaza con excepción y los catch vacíos la tragaban → mDNS muerto en silencio en teléfonos recientes (LA causa); fix: `HandlerThread("marionett-nsd")` con `Handler(looper)` propio para TODO el ciclo, incluido el `postDelayed` de cierre (antes paraba descubrimientos en el principal). (2) **Resoluciones en paralelo** — antes de Android 13 NsdManager solo permite una (`FAILURE_MAX_RESOLVE`); fix: cola `ConcurrentLinkedQueue` + `AtomicBoolean` (CAS), drena en onServiceResolved/onResolveFailed; el motor se resuelve por `info.serviceType` con match tolerant (con/sin punto final). (3) **SSDP sin provecho** — host NULL/puerto0 (nunca extraía LOCATION), nombres basura (`urn:...:device:MediaRenderer:1` → «1»), un equipo N filas (clave por ST), sin MulticastLock → respuestas multicast perdidas; fix: `Logica.parseRespuesta` (regex `ST/SERVER/LOCATION:[ \t]*([^\r\n]+)` — el `\s*` del original tragaba la línea SIGUIENTE cuando LOCATION venía vacía; `URI` para host/puerto; puerto ausente→80), `Logica.nombreDe` (device:/service: → segmento legible; cola sin letras → SERVER), `Logica.claveSsdp` (un equipo=una fila por host:puerto), descarga de descripción → `<friendlyName>` (cap6 equipos, timeout1,2 s, regex `<friendlyName>\s*([^<]+?)\s*<`), `WifiManager.createMulticastLock("marionett-escaneo")` adquirida en la ventana y liberada en el cierre (permiso CHANGE_WIFI_MULTICAST_STATE por fin en uso). (4) **Honestidad** — resultado `{lista, avisos}`: avisos de fallos reales (`onStartDiscoveryFailed`, excepciones de discover, teléfono sin NsdManager) y chequeo `redLocal` (NetworkCapabilities TRANSPORT_WIFI/ETHERNET; en datos móviles avisa y no escanea; caps null → no bloquea). HTML: `__dispEscaneo` acepta `{lista, avisos}` con compat de array suelto, filas de aviso, IP visible en detectados, flujo «Usar» MQTT/HA intacto. Tipos mDNS 4→8 (+`_hue._tcp.`, `_airplay._tcp.`, `_raop._tcp.`, `_spotify-connect._tcp.`; bajo el límite de10 descubrimientos por app). Test JVM `DispositivosEscaneoLogicaTest` (7 tests: LOCATION real/sin puerto/rota, nombres, dedupe por equipo, eco ssdp:all, casing). Guardián M45-r10 (+3) → **562 ok**. `.kt`: `DispositivosEscaneo.kt`; HTML `__dispEscaneo`; `build.gradle.kts` 193/1.64.101; +1 test JVM.
- **M45-r10-r2 (v1.64.102, hotfix del sync)**: captura del usuario en Android Studio sobre el ZIP v1.64.101 — «Val cannot be reassigned :105/:106» + «Script compilation errors» en `app/build.gradle.kts` → **Gradle sync failed**. Causa: los `val` locales `storePassword`/`keyAlias`/`keyPassword` (declarados en el bloque android por r9) colisionan con las propiedades homónimas de `SigningConfig` dentro de `signingConfigs { create("release") { … } }` — en Kotlin el scope LOCAL gana al receptor implícito, así que `storePassword = storePassword` intenta reasignar el `val` LOCAL → error de compilación del script (y `storeFile = archivoKeystore` NO fallaba porque no hay local homónimo). Fix: locals renombrados `passStore`/`aliasClave`/`passClave` (actualizados: declaración, args del keytool en `asegurarKeystore`, asignaciones del signingConfig). Guardián nuevo (+1): la batería rechaza cualquier autoasignación de firma (`storePassword = passStore` presente y NINGÚN patrón `X = X` de firma) — la primera versión del aserto falló porque la regex encontraba el patrón dentro del COMENTARIO del fix (reformulado). «Gradle 8.13 is deprecated» del Kotlin plugin = advertencia, no bloquea. → **563 ok**. `build.gradle.kts` 194/1.64.102.
- **M45-r10-r3 (v1.64.103, hotfix de compilación)**: captura del usuario — `compileDebugKotlin` falla en `ChatActivity.kt`: «Cannot infer type for type parameter 'R' :2808» (cascada del `let`) y «Unresolved reference 'orBlank' on receiver of type 'String?' :2812» en `compartirCompartido`. CAUSA RAÍZ: **`orBlank` no existe en kotlin.text** (existen `orEmpty` para String?/CharSequence? y `ifBlank` sobre C:CharSequence) — API inventada en r6 (v1.64.97) que jamás compiló: el sandbox no tiene JDK, la batería es textual (no tipa) y el último build confirmado del usuario era PRE-r6 (r4-r8 estaban «pendientes de confirmar en dispositivo»). Fix: `?.optString("tipo").orEmpty()` — el `ifBlank { "application/octet-stream" }` posterior da el mime por defecto (semántica idéntica a la intención original). PRE-AUDITORÍA de los archivos que el build nunca vio (ExtractoraDeApks r8, PerfilMusical/Logica r9, DispositivosEscaneo r10, tests): imports atomic ✓, firma `programar(candidatos, aleatorio, preferida)` ✓ — y UN error latente de r10: `if (lock?.isHeld == true) lock.release()` en `DispositivosEscaneo` (el `?.` NO hace smart-cast → habría reventado en la siguiente compilación con «safe call required») → `if (lock != null && lock.isHeld) lock.release()` (val local + check → smart cast ✓). Guardianes (+2): la batería rechaza `.orBlank(` en Kotlin y exige el release con smart-cast válido; primera versión de los asertos con TDZ (referenciaban `esc10` antes de su `const` — «Cannot access before initialization») → const propia. **565 ok**. Tocados: `ChatActivity.kt` (1 línea), `DispositivosEscaneo.kt` (1 línea); `build.gradle.kts` 195/1.64.103.
- **M45-r11 (v1.64.104, modelo que sobrevive + sondeo directo)**: el usuario instaló y reporta: desinstalación forzada (esperado, firma r9), modelo local borrado, escáner vacío. **(1) Firma — corrección honesta a r9**: «misma firma en cualquier máquina» solo vale con el MISMO ARCHIVO `app/marionett.keystore`; keytool con datos fijos NO regenera la misma clave RSA (la generación es aleatoria) — compilar en otra máquina sin copiar el archivo = otra firma = desinstalar de nuevo. Copiar el keystore entre máquinas; en la misma máquina las updates entran sin desinstalar. **(2) Modelo**: `OfflineModelInstaller` guardaba `gemma-4-E2B-it.litertlm` (2,59 GB, SHA `181938105e0e…63c`, URL inmutable HF) en `getExternalFilesDir(DIRECTORY_DOWNLOADS)` = `Android/data/…/files/Download` → borrado al desinstalar (sin cache recuperable). Fix: carpeta PÚBLICA `Environment.getExternalStoragePublicDirectory(DIRECTORY_DOWNLOADS)/Marionett/` (escritura: DownloadManager con `setDestinationInExternalPublicDir`; lectura: MANAGE_EXTERNAL_STORAGE ya declarado; en APIs viejas sin lectura → `isInstalled` degrada con runCatching a re-descarga) + `migrarDelDirectorioPrivado()` dentro de `isInstalled()`: si un update SIN desinstalar conservó el modelo en Android/data (válido por tamaño+marker SHA), lo MUEVE (rename mismo volumen, instantáneo) a la pública. Disparador de re-descarga para el usuario: Herramientas → «IA local» (`abrirControlModeloLocal`, ChatActivity:724/854) → consentimiento Wi-Fi/datos. **(3) Escáner brazo3**: los brazos mDNS/SSDP exigen que los equipos ANUNCIEN; redes con multicast filtrado → lista vacía aunque el código corra. Nuevo: sondeo TCP directo — `ipWifiLocal` (WifiManager.dhcpInfo.ipAddress) → `Logica.ipsDeSubred(int)` (little-endian, 254 ips de la /24, sin .0/.255) × `Logica.puertosSondeados()` ((8123,ha),(1883,mqtt),(1884,mqtt),(8009,"",Chromecast/TV),(80,"",web),(8080,"",web)) sobre `Executors.newFixedThreadPool(96)`, `Socket.connect` timeout 300 ms, cierre `shutdownNow()` en la ventana; un equipo = UNA fila compatible (clave `tcp|ip|principal` en orden de puertos: HA primero; filas web `tcp|ip|web` solo si no hay compatible para esa IP, chequeo con `hayFila` sincronizado contra `encontrados`); el resultado entra en la MISMA lista del panel y el botón «Usar» del HTML ya funciona con host+puerto sondeados (conector MQTT/HA real). Test JVM +2 (ipsDeSubred LE/extremos; puertosSondeados). Guardianes (+2) → **567 ok**. Tocados: `OfflineModelInstaller.kt`, `DispositivosEscaneo.kt`; `build.gradle.kts` 196/1.64.104.
- **M45-r12 (v1.64.105, el keystore sale de la carpeta del proyecto)**: segunda desinstalación del usuario → causa raíz REAL: el keystore de r9 vivía en `app/marionett.keystore` DENTRO de la carpeta del proyecto, y el flujo del usuario es **un ZIP por versión en una carpeta NUEVA** (`D:\app\MarionettAssistant-v1.64.NNN\`) → cada carpeta nacía sin keystore → `asegurarKeystore` generaba OTRA clave RSA → firma distinta → Android exigía desinstalar en CADA versión. El diseño r9 asumía una carpeta de proyecto permanente (flujo de desarrollador con checkout git), no el flujo ZIP-nuevo-por-versión del usuario. Fix: keystore por defecto en `File(System.getProperty("user.home"), ".marionett/marionett.keystore")` — carpeta del usuario que sobrevive todas las versiones; `asegurarKeystore.doLast`: si `File(projectDir, "marionett.keystore")` existe → `copyTo(archivoKeystore, overwrite = true)` (migra la firma ya instalada, sin regenerar); si no → keytool genera ahí. `parentFile.mkdirs()` antes de escribir. El override `MARIONETT_STORE_FILE` sigue teniendo prioridad. Para el usuario: copiar UNA vez el keystore de la carpeta v1.64.104 a `%USERPROFILE%\.marionett\marionett.keystore` antes de compilar la siguiente → updates sin desinstalar para siempre; si la carpeta se perdió → la desinstalación de v1.64.105 es la última. Guardián (+1: exige user.home/.marionett/migración y la AUSENCIA de `val keystorePredeterminado`) → **568 ok**. `build.gradle.kts` 197/1.64.105.
- **M45-r13 (v1.64.106, MODO ESTUDIO UNA 2027)**: el usuario postula a Medicina Humana UNA Puno, examen 16/01/2027 (1.ª etapa), sin estudiar; el modo estudio existente (StudyActivity + StudyPrompts + StudyLibrary, basado en PDFs con Gemma local) requiere el modelo que se perdió y está orientado a ingeniería. Nuevo subsistema determinista SIN modelo: **`domain/estudio/UnaAdmision.kt`** — FECHA_EXAMEN LocalDate 2027-01-16 (America/Lima), constantes del examen (60/120min/3000, correcta 10, blanco 2, incorrecta 0), matriz de 9 asignaturas Biomédicas referencia 2026 (bio 6, qui 5, rm 6, rv 6, fis 5, mat 10 [4 cursos], his 4, geo 3, civ 3 = 48 + 12 aptitudinales), 43 Temas, `planDelDia(dias, dominio, bloque=5)` (orden por `prioridad = preguntas × (100−dominio)`, rotación por día; dias≤3 → repaso débil; dias≤0 → vacío), `nuevoDominio` (+20 techo 100 / −40 piso 0), `siguienteTema` (plan primero, luego débil global, respeta evitadas), `puntajeSimulacro` (regla real), `fraseCuenta` + CHECKLIST_INSCRIPCION (preinscripción 28/12–12/01, presencial 4–12/01, servicio médico S/80) + CHECKLIST_EXAMEN (lápiz 2B, sin celular/calculadora). **`domain/estudio/BancoPreguntas.kt`**: 48 Pregunta(id, tema, enunciado, 5 opciones, correcta 0..4, explicación) — bio 8, qui 6, rm 6, rv 6, fis 5, mat 8, his 4, geo 3, civ 2; `delTema/porId/letraDe`. **`data/local/EstudioUnaStore.kt`**: prefs `estudio_una_prefs` (dominio por tema, totales, dominioAsignatura) — privadas por el exclusión-dominio de r9. **ChatViewModel**: campos de sesión (pregunta activa, evitadas, aciertos) + regexes RE_ESTUDIO_INICIO/PLAN/QUIZ/PROGRESO/FIN + `interpretarEstudio` (orden: respuesta del quiz activo → frenar → progreso → plan → quiz → estado; letras «a»–«e», «la b», «respuesta es la b»; máx 8 rondas/sesión con resumen) insertado en `procesarComandosRapidos` tras perfil musical; respuestas deterministas con su voz. **ChatActivity**: chip `tools_estudio_una` («Estudio UNA 2027») en la categoría IA → `viewModel.enviarMensaje("modo estudio UNA")`. Test JVM `EstudioUnaLogicaTest` (10 tests: cuenta de días, dominio, plan ordenado/repaso/vacío, evitadas, scoring, banco completo 48×5 opciones con tema existente, matriz 48+12, checklists). Guardianes (+4) → **572 ok**. NOTA HONESTA: exacto Anexo 03 por confirmar con la convocatoria oficial; el plan lo dice. `.kt` nuevos ×3; tocados: `ChatViewModel.kt`, `ChatActivity.kt`, `strings.xml`; `build.gradle.kts` 198/1.64.106.
- **M45-r13-r2 (v1.64.107, hotfix de duplicado)**: captura del usuario — «Conflicting declarations: val ESTUDIO_RONDAS :2765/:2772» + 2 «Overload resolution ambiguity» (:2806/:2847). Causa: la secuencia de fixes de r13 sobre el mismo bloque dejó DOS `private val ESTUDIO_RONDAS = 8` (una tras las regexes, otra donde estaba el `const val` convertido a `val` en vez de eliminado). Fix: declaración única (tras las regexes; los usos 2806/2847 la ven bien) + guardián que exige exactamente 1 `private val ESTUDIO_RONDAS`, 0 `const val ESTUDIO_RONDAS` y 1 `private var estudioPreguntaActiva` (los duplicados no rompen el balance de llaves — el guardián textual debe contarlos explícitamente). → **573 ok**. `ChatViewModel.kt` 1 línea; `build.gradle.kts` 199/1.64.107.
- **M45-r14 (v1.64.108, «Mejóralo todo»)**: ronda de 6 mejoras. **BancoPreguntas.kt** 48→72 (24 nuevas por peso; test que exige la distribución exacta: bio 11, qui 9, rm 9, rv 9, fis 8, mat 12, his 6, geo 5, civ 3 + ids únicos). **ChatViewModel.kt**: `RE_ESTUDIO_REPASA` («repasa lo difícil»: top-10 débil con % de dominio, pregunta del peor), `RE_ESTUDIO_ASIGNATURA` + `extraerAsignaturaEstudio` (biolog→bio, quimic→qui, fisic→fis, matematic/aritmetic/algebr/geometr/trigonometr→mat, histori→his, geograf→geo, civic→civ, «razonamiento matematic»→rm, «razonamiento verbal»→rv, todo→null) + `estudioFiltroAsignatura` (resetea sesión; `siguientePreguntaEstudio` filtra `ordenDebil` por asignatura); `RE_BAILA` + `interpretarBailar` → `ComandoUi.Bailar("groove")` (nuevo subtipo del sealed) que la Activity ejecuta con `avatarController.bailar(estilo)` — insertado en `procesarComandosRapidos` DESPUÉS de la música; `RE_OLVIDAR_GUSTO` + `interpretarOlvidarGusto` → `PerfilMusical.quitar()` — insertado ANTES de `interpretarPerfilMusical` («olvida que odio X» contiene «odio»). **PerfilMusical.kt**: `quitar(context, pedido)` (borra la primera coincidencia por `Logica.coincideParaQuitar` — NFD, bidireccional, mínimo 3) + test. **CI nuevo** workflow `analisis/ci/bateria.yml` (ubuntu-latest, temurin 17): job «batería» (node) + job «tests» (`./gradlew :app:testDebugUnitTest` — compila Kotlin real; los errores de compilación se cazan en el push, no en la captura del usuario). NO ACTIVADO TODAVÍA: la conexión del agente a GitHub no tiene permiso `workflows` (el push de `.github/workflows/` fue rechazado) → activarlo UNA vez copiando ese archivo a `.github/workflows/bateria.yml` del repositorio desde la web de GitHub.
- **M45-r15 (v1.64.109, «jornada real»)**: el usuario estudiará mínimo 5–6 h/día para la UNA (su propio cálculo) → el modo estudio gira alrededor de esa meta. **UnaAdmision.kt**: `BLOQUE_MIN=50`, `DESCANSO_MIN=10`, `BLOQUES_DIA=6`, `META_MINUTOS=300`; `Bloque(numero, tema, minutos, descanso)`; `planDeHoras(dias, dominio)` (plan del día en 6 bloques; si el plan trae menos temas, los bloques restantes van con el MÁS DÉBIL); `textoMinutos` («5 h 30 min»); `fechaHoyISO(millis)`/`diaDelAnio(millis)` (Lima); `racha(minutosPorDia, hoy, meta)`/`rachaHoy` (hoy incompleto NO castiga: cuenta desde ayer). **BancoPreguntas.kt**: 90 preguntas (dist. bio 14, qui 12, rm 11, rv 11, fis 10, mat 15, his 7, geo 6, civ 4); `deAsignatura` + `simulacro(diaDelAnio)` — 48 con la matriz real, rotación por día del año, sin azar. **EstudioUnaStore.kt**: `marcarInicioBloque/inicioBloque/cerrarBloque` (minutos reales o nada), `sumarMinutos/minutosDe/minutosPorDia` (prefs `min_<ISO>`), `anotarSimulacro/simulacros()` (JSON + `SimulacroHecho`). **ChatViewModel.kt**: regexes `RE_ESTUDIO_METODO` (cómo estudiar: 4 pasos activos), `RE_ESTUDIO_SIMULACROS_HIST` («mis simulacros», ANTES del start), `RE_ESTUDIO_SIMULACRO` (con lookahead `(?!\\s*corto)`: «simulacro corto» sigue siendo quiz de 8), `RE_ESTUDIO_BLOQUE_FIN/INI` («terminé»/«empecé a estudiar», solo sin pregunta activa), `RE_ESTUDIO_HORAS` («estudié 3 horas y 30 minutos», «estudié 45 min»); sesión de simulacro (simulacroIds/Indice/Correctas/Blancos/Errores/enSimulacro + `limpiarSimulacro()`); `respuestaSimulacroEstudio` (letra o «blanco» — el blanco NO toca dominio; fin → puntaje base /480 + guardado); PROGRESO añade jornada del día + racha + último simulacro; `planDeHoyEstudio` imprime bloques con descansos y minutos ya estudiados. Tests 10→15 (jornada 6×50, simulacro = matriz exacta + determinista + rota al día siguiente, racha, formatos). Guardianes (+6) → **583 ok**. gradle 201/1.64.109.
- **M45-r16 (v1.64.110, «consciencia de acciones y autonomía»)**: Marionett sabe QUIÉ es (A15) pero no sabía QUÉ HACE. **`data/local/RegistroDeAcciones.kt`**: `Accion(tipo, detalle, ms)` + anillo de 50 en prefs `registro_acciones` + `Logica` pura (`deTexto`, `truncar`, `deHoy` por zona Lima). Alimentado en 20 puntos de ejecución del ChatViewModel con `?.also { registrarAccion(tipo, it) }?.let { return it }` (manos/identidad/perfil musical/estudio/olvidar gusto/baile/voz/avisos/ensayo/música/archivos/ojos/regla/fecha/ritual/dispositivos/compartir/gimnasio/habilidades/cuerpo/objetos/ManosShizuku/OrdenDeObjetos) + los 4 ComandoUi de ChatActivity (baile, segundo plano, calendario, abrir app) — el detalle registrado es la propia confirmación que recibe el usuario. **`domain/vida/Autonomia.kt`**: `EstadoMision` + `sugerencia()` (UNA prioridad: examen hoy → inscripción 4–12/01 → víspera → repaso final ≤3 → tarde sin estudiar ≥16 h → racha en riesgo ≥20 h → nunca practicó → simulacro nunca/≥3 días → meta pendiente → racha ≥2 felicita) + `reflexion()` (última acción real + misión + propuesta). **ChatViewModel**: `RE_ACCIONES`/`RE_MISION`/`RE_PROPON` (frases enteras sobre texto NFD sin signos) + `interpretarConcienciaAcciones` insertado tras corrección de nombre; fin del quiz y del simulacro anexan la jornada (minutos vs meta). **Consciencia.kt**: línea nueva en CUERPO («sé lo que HAGO…»). Tests +10 `AutonomiaLogicaTest`; 6 guardianes de orden adaptados del patrón `?.let` exacto al nombre de llamada; guardianes (+5) → **588 ok**. gradle 202/1.64.110.
- **M45-r17 (v1.64.111, «autonomía proactiva y con memoria»)**: la autonomía HABLA PRIMERO. **ProactiveMessageWorker**: nuevo candidato `decidirAvisoMision()` — construye `Autonomia.EstadoMision` desde EstudioUnaStore+RegistroDeAcciones (minutos hoy, racha, días sin simulacro, respondidas, hora Calendar, ventana via `Autonomia.ventanaInscripcion(iso)`), y si `Autonomia.esUrgente(estado)` devuelve `sugerencia()` como NOTIFICACIÓN con prioridad sobre el contenido social (`avisoMision != null` primera rama del `when`), dentro del presupuesto (AvisosStore.puedeAvisar/registrarAviso) y del silencio nocturno; antispam propio `CLAVE_MISION_MS` (≥ `Autonomia.INTERVALO_MISION_MS` = 6 h). **Autonomia.kt**: `esUrgente` (lista CERRADA: dias≤1, ventana, dias 2..3, minutosHoy==0 && hora≥16, minutosHoy<meta && hora≥20 — «todo al día» NO notifica jamás), `ventanaInscripcion(iso)` (deduplicada del VM), `Semana`+`resumenSemana(minutosPorDia, hoy, meta)` (7 días: total/cumplidos/conEstudio/mejor día) + `textoSemana` + `nombreDia` (español); `EstadoMision.ultimaPropuesta` (default null) y `reflexion` la menciona. **RegistroDeAcciones.Logica.porTipo** + chat `RE_PROPUESAS` («¿qué has propuesto?» → bitácora con hora) y `RE_SEMANA` («¿cómo va mi semana?» → textoSemana + racha). **Consciencia**: línea «mi autonomía tiene memoria…». Tests +6; guardianes (+5) → **593 ok**. gradle 203/1.64.111.
- **M45-r18 (v1.64.112, «modo en segundo plano»)**: el ESTUDIO en segundo plano, sin foreground service (targetSdk 36: evitar foregroundServiceType). **`domain/vida/SegundoPlano.kt`** puro: CANAL_ID `marionett_estudio_bg`, NOTIFICACION_ID 1002 (worker=1001), ACCION_TERMINAR `com.example.marionettassistant.SEGUNDO_PLANO_TERMINAR`, `titulo/texto(min, meta, dias)/textoCierre(min, hoy, meta, racha)`. **`service/EstudioSegundoPlano.kt`**: `EstudioSegundoPlanoNotif.mostrar/cancelar/confirmar` — notificación ongoing IMPORTANCE_LOW con `setWhen(inicio).setUsesChronometer(true)`, botón «Terminar bloque» (PendingIntent.getBroadcast) + `EstudioSegundoPlanoReceiver` (manifest exported=false) → `EstudioUnaStore.cerrarBloque` (minutos REALES aunque el proceso esté frío) + registro + confirmación auto-cancelable. **ChatViewModel**: `RE_SEGUNDO_PLANO` («modo (en) segundo plano», «estudi(a|ar|ando) en segundo plano», «segundo plano de estudio/cronometro») — bloque 4-ter tras BLOQUE_INI (ya en marcha → repone + minutos transcurridos; nueva → marca inicio + notifica + registra); «empecé a estudiar» siempre acompaña con la notificación; «terminé» la cancela. Manifest: `<receiver .service.EstudioSegundoPlanoReceiver exported=false/>`. Tests +3 `SegundoPlanoLogicaTest`; guardianes (+4) → **597 ok**. gradle 204/1.64.112.
- **M45-r19 (v1.64.113, «la barra evoluciona»)**: **SegundoPlano.kt**: `texto(minTranscurridos, minHoy, minMeta, dias, bloquesDia)` (bloque N + «faltan X»/«META CUMPLIDA (esto es extra)»), `bloqueActual(minHoy, bloquesDia)` = minHoy/50 coerce +1, `textoDescanso()`/`tituloDescanso()`. **EstudioSegundoPlano.kt**: `mostrar` calcula minHoy por sí mismo (EstudioUnaStore — una sola fuente); `mostrarDescanso(context)` publica el descanso en el MISMO id (fase actual); el receiver cierra→confirma→`mostrarDescanso`. **ChatViewModel**: `procesarComandosRapidos` re-publica la barra al inicio de cada mensaje (si `inicioBloque()>0`, try/catch); «terminé» anota → `mostrarDescanso` + «la barra te lo cronometra 10 min». **ProactiveMessageWorker**: `avisarBloqueOlvidado()` (inicio>0, ≥4 h, presupuesto OK, 1/día via `CLAVE_OLVIDO_DIA`) → notificación PATIENT con hora de inicio y «No anoto nada sin tu orden» + registro («avisé del cronómetro olvidado»). **Consciencia**: línea del descanso y del aviso honesto. Tests +3; guardianes (+5) → **602 ok**. gradle 205/1.64.113. Guardianes (+4) → **577 ok**. Tocado: `BancoPreguntas.kt`, `ChatViewModel.kt`, `ChatActivity.kt`, `PerfilMusical.kt`, tests ×2, CI nuevo; `build.gradle.kts` 200/1.64.108.

## v1.64.89 (v181) — M43: CASA + 277 ANIMACIONES (24/12/2026)

- **Retarget**: `analisis/retarget/retarget_aiko.py` (stdlib; dry-run / `--apply` / `--solo-animset`); `q_t = r_t ⊗ inv(r_s) ⊗ q_s` con descanso de destino; Hips `t_s·k`, k=1.2927; LINEAR; 53 nodos = 23 núcleo + 30 dedos `J_Bip_{L,R}_*1..3`; `weights` descartados; outputs int16 dequantizados (5122/32767). Salidas: `Marionett_ar.glb` **33.287.848 B / 277** y `Marionett_animset.glb` **14.859.920 B / 276 / 53**. **NO re-ejecutar `--apply`** sin `git checkout` del AR (asume AR sin clips).
- **AR**: `ArMarionettActivity.kt` l194 → `animate("anim_01_idle_breath")` + `ValueAnimator.INFINITE`; `animate(true)` = `ofAllAnimations` (apilaría los 277 → evitar).
- **Mundo (clips)**: estado `clipsMundo`/`mundoMixer`/`mundoClip*`; loader `animsetLoader` filtra `.morphTargetInfluences` + `deepDispose`; `window.__mundoClip(nombre, loop)` / `__mundoClipCancelar` / `__mundoClipStats` / `__mundoClipLista`; en el loop: `else updateCuerpoPropio(delta)` (el cuerpo propio cede mientras dura un clip).
- **Casa (guardián M43c)**: `modelos/Casa.glb` **22.032.248 B** (escena `Casa`, 596 nodos, 334 mallas, 69 imágenes, 0 anims; PB y=0 / PA y=2.9). `cargarCasaM43(g)` anidada en `construirMundo` con early `return g` (el cuerpo procedural queda inerte); `ZONAS_CASA` (sala/cocina/jardín/dormitorio/cuartoJ/bano: `spawn`, `tgt`, `cam`, `lc`, `lim`, `cajas`, `paseo`, `piso`); `entrarZonaCasa`/`irAZona`/`__irAZona`/`__zonasCasa`; `MUNDO_PISO` (0 PB / 2.9 PA) aplicado en `aplicarPosturaCuerpo`, el reset del tramo, el breath y el reset de salida; `limitarMundo`/`salirDeCajas`/`actualizarCamaraMundo`/paseo ramifican por zona; M13 (`salaWalkIn/Out`, `__vistaSala`) → `irAZona`; entrada del mundo → `entrarZonaCasa('sala', true)`; `GIM_X=2, GIM_Z=-14` (jardín) + `construirGimCasa` (tapete `obj_gimnasio`, espalderas, rack, pesas, `mundoPelota`) + `window.entrenar` cambia a zona jardín; pelota con paredes ±4 m del tapete.
- **Piezas**: `assets/modelos/` = 37 GLB de `Modelos_3D_AIKO` + Casa = 38 (muestreo Khronos 0 errores; las máquinas vienen del ZIP de animaciones con sus clips).
- **Batería**: bloque **M43c** (+28 asserts) → **470 ok**; guardianes M39/M42 actualizados a 277.

## v1.64.88 (v180) — M42:291>256, LA RAÍZ (22/12/2026)
**«Sigue el problema»** tras M41 → el abort es NATIVO. Cadena:
gltfio `AssetLoader.cpp:910` `builder.skinning(joints_count)` →
`RenderableManager.cpp:496` `FILAMENT_CHECK_PRECONDITION(count <=
CONFIG_MAX_BONE_COUNT)` → `EngineEnums.h:149` **=256** → panic →
abort en main al colocar. Nuestro VRM: **291 joints ×3 skins**
(Face/Body/Hair con esqueleto completo). Solo **4/93/44** referenciados
por vértices → **poda** (joints+IBM+JOINTS_0 remapeado, accessores
nuevos por skin) → `[4,93,44]` ≤256, anims126 intactas, Khronos0
errores, **cero cambio visual** (los podados no pesaban en vértices).
- Si aún fallara: pedir la región de20 líneas SOBRE `Fatal signal 6`
  (ahí está el `panic` con el mensaje `"bone count > …"`).
- Batería **426 ok ×2** (25 M42; guardián: máximo JOINTS **por
  primitivo**, no acumulado).

## v1.64.87 (v179) — M41: NUNCA MORIR AL COLOCAR (22/12/2026)
**Su dato**: «se cierra al poner a Marionett en la RA» + `Fatal
signal 6` ×2 hilo principal. Mecanismo leído en el fork (v1.24.0) +
gltfio (Filament 1.72.1): `RenderableInstance` construye el asset EN
SU CONSTRUCTOR (`createAsset` + `loadResources` + animator) al
asignar `modelo.renderable` en main → null → `IllegalStateException
("Failed to load gltf")`/NPE **sin catch** → FATAL → abort.
- **Fix**: `try/catch (Throwable)` en la materialización y respaldo
  (4 catches): log `ArMarionett` con causa desenvuelta +
  **burbuja clase+mensaje** + tarjeta. La app no se cierra jamás.
- **Archivo NO condenado**: Khronos validator **0 errores**;
  `validateAnimation` gltfio acepta126 canales (pesos:151×57=8607,
  semántica compartida por primitivos — un intento de «expandir×8»
  fue CORREGIDO por el validador y revertido).
- **Siguiente paso**: si la burbuja muestra el motivo concreto →
  parche de una línea ahí mismo. Pedir FOTO de la burbuja (no logcat).
- Batería **401 ok ×2**.

## v1.64.86 (v178) — M40: CAUSA RAÍZ CERRADA (22/12/2026)
**Trajo el Logcat** — «No RCB file at uri: file:///android_asset/
Marionett_ar.glb» + «ViewRenderable: Must be called from the UI thread».
- **Fix1 (el avatar)**: `.setIsFilamentGltf(true)` después de
  `.setSource(...)` — en sceneform 1.24.0 (`Renderable.build()` del
  tag v1.24.0) sin ese flag TODO URI cae al `LoadRenderableFromSfbTask`
  (SFB) y el GLB jamás se parsea. Con el flag →
  `LoadRenderableFromFilamentGltfTask` (gltfio; lee el stream que ya
  resolvía, chequea cabecera GLB; `sourceUri` solo para texturas
  externas — las nuestras van embebidas). Es el patrón del **sample
  oficial del fork** (`MainFragment.kt`).
- **Fix2 (el respaldo)**: los futures completan en hilo de fondo →
  `runOnUiThread` en los5 puntos de UI (thenAccept del modelo, de la
  etiqueta, exceptionally, `colocarEtiquetaRespaldo`×2).
- Ruido ajeno en su log: `motion_tracking_context … depth` (ARCore) y
  `avc: denied dmabuf` (SELinux MIUI) — no son de la app.
- **Si vuelve a fallar**: el `Log.e("ArMarionett", "ModelRenderable",
  e)` ya está en el lugar correcto — pedir SOLO esa línea.
- Batería **396 ok ×2**.

## v1.64.85 (v177) — M39: QUE SE MUEVA DE VERDAD (22/12/2026)
**Su reporte**: «parece que ocurre un error, no aparece el avatar, y
debería usar las animaciones; de acuerdo a ello deberá poder moverse y
tener la altura verdadera del avatar». **No trajo texto** (build rojo o
Logcat) — no se adivinó la causa: se instrumentó.
- **Altura verdadera**: `ChibiAr.ESCALA_AR = 1.0f` (metros reales del
  VRM ≈1.6 m) y `Y_ETIQUETA = 1.75f` (sobre la cabeza).
- **Animaciones**: `anim_01_idle_breath` fusionado DENTRO de
  `Marionett_ar.glb` (reconstruido desde `Marionett.vrm` + pose M38 +
  clip; **samplers embebidos en la animación** — spec glTF: la raíz
  `samplers` es de texturas y quedó intacta con 31). Reproducción:
  `modelo.renderableInstance.animate(true).start()` con guard
  `hasAnimations()` (duración del clip, bucle lineal).
- **Paseo autónomo** («deberá poder moverse»): `ChibiAr.RUTA` de 6
  paradas, `duracionPaseo` a 0.5 m/s, paso cada 3 s con giro
  (`Quaternion.axisAngle(Vector3.up())`), sin deslizarse (posX/posZ
  animados), salto sin(π·f)·0.05; paseo/bob/reacción se relevan con
  **un solo** `animChibi`; posición compartida = cero teletransportes.
- **Diagnóstico honesto**: timeout 10 s + `Log.e("ArMarionett",
  "ModelRenderable", e)` + burbuja `ar_bubble_modelo_fallo` + tarjeta
  de respaldo (`colocarEtiquetaRespaldo`) — nunca pantalla vacía.
  **La entrega pide el texto exacto** (Logcat con tag ArMarionett o el
  build rojo) para atacar la causa raíz real.
- `Marionett.vrm` intacto (la fusión partió de él); GLB fusionado =
  **18,059,644 B** (bin ampliado, todo por bufferView); batería
  **392 ok ×2** (12 nuevas M39).
- **Si el usuario trae el error**: ver el log nuevo — el stack de
  `ModelRenderable` dirá si fue parseo, URI o memoria; parche mínimo
  ahí, sin rehacer la fusión (ya verificada por spec).

## v1.64.84 (v176) — M38: LA VRM EN LA AR (21/12/2026)

- M37 (esferas) rechazada por el dueño («es horrible») → M38 coloca
  **EL VRM** en la AR.
- **`assets/Marionett_ar.glb`**: copia del `.vrm` con pose editada
  (T-pose → brazos a45°: rotación ±42° en `J_Bip_L/R_UpperArm`,
  verificada con FK). El `.vrm` del cuarto queda intacto.
- **Carga**: `ModelRenderable.builder().setSource(this,
  Uri.parse("file:///android_asset/Marionett_ar.glb"))` — gltfio por
  `sourceUri` (el fork NO valida extensión; detecta magic `glTF`).
  Escala0.28 (~45 cm). Sin ShapeFactory ni materiales manuales.
- **M37 conservado**: respiración (bob), toque → reacción con un solo
  animador, etiqueta `ar_tarjeta` sobre la cabeza, «Describir».
- Batería **380** (la sección M38 parsea el GLB: brazos posados
  w<0.966,21 texturas, bufferViews dentro del archivo). Kotlin sin
  compilar en el sandbox: validar en Android Studio (v1.64.84).
