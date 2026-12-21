# Marionett Escritorio — v0.57.2 (E26: fix — no se podía arrastrar: la mascota peleaba con el arrastre)

## Cerebro local con Ollama (nuevo en v0.6) — cero nube si tú quieres

Marionett ahora puede pensar DENTRO de tu PC con Gemma 4 vía
[Ollama](https://ollama.com) (gratis). El LLM es una capa reemplazable:
chat, comentarios de mascota y misiones con ojos usan el motor que elijas.

- **«usa el cerebro local»** → Gemma vía Ollama. Nada de lo que hablamos
  sale de tu computadora: ni chat, ni memoria, ni misiones. Solo cambia
  si Ollama está realmente corriendo y con el modelo descargado (si no,
  te da los pasos exactos y se queda como estaba — jamás un chat muerto).
- **«usa groq»** → vuelve a la nube cuando quieras.
- **«¿qué cerebro usas?»** → te lo dice sin rodeos.
- **«usa el modelo gemma4:12b»** → cambia el modelo local (el que tengas).

Instalación (una vez): instala Ollama de ollama.com (Windows) y corre
`ollama pull gemma4:e2b` (4.6 GB). El e2b convive bien con los ojos en
los 8 GB de la RTX 4060; `gemma4:e4b` (6.6 GB) es el equilibrio si la
visión está apagada; `gemma4:12b` (7.7-8 GB) razona mejor pero NO cabe
entero en 8 GB — Ollama lo derrama a RAM y se siente lento.


## La VOZ (nuevo en v0.9, E5b) — Whisper 100 % en tu PC

Marionett ahora tiene OÍDO, y es local de verdad: el micrófono se
transcribe con faster-whisper en tu RTX 4060 (o en CPU si la VRAM anda
llena). **Ni un byte de audio sale de tu computadora.**

Instalación (una vez, ~0.7 GB, commit fijado y SHA-256 verificado):

    cd voz
    powershell -ExecutionPolicy Bypass -File instalar_voz.ps1
    venv\Scripts\python.exe servidor_voz.py      ← déjalo abierto

Uso:

- **«activa la voz»** (o el botón Mic del avatar) → el oído se enciende
  (solo si el servidor de voz responde; si no, te doy los pasos).
- Di **«Marionett, limpia el disco»** → el nombre es la llave; la orden
  entra por LA MISMA puerta que el chat (Operadora, Limpiadora,
  Ordenador, cerebro… todo responde a la voz igual que al teclado).
- **«Marionett»** a secas → «Te escucho» y te doy 15 segundos de
  atención para la orden.
- **«apaga la voz»** (o botón Mic) → micrófono libre. «¿me escuchas?» → estado.

Detalles honestos: entiende «marioneta», «mario net» y otras grafías
con las que Whisper escribe mi nombre; filtra las alucinaciones
clásicas del silencio («Subtítulos realizados por…», «Gracias.»); y la
conversación ajena SIN mi nombre se ignora siempre.

## La Limpiadora (nuevo en v0.7) — recupera tu disco C:

Cuando C: se pone rojo, Marionett te ayuda en dos movimientos:

- **«analiza el disco»** (o «¿por qué está lleno el disco C?») → la
  radiografía: cuánta basura segura hay (papelera, temporales, descargas
  viejas de Windows Update, caché de Delivery Optimization), más lo que
  SOLO TE INFORMA con cifras — hibernación, Windows.old y tus 10
  programas más pesados — con la instrucción exacta por si decides
  actuar tú. Para MIRAR las carpetas de sistema Windows exige permiso:
  acepta la ventana UAC que aparece (si la cancelas, mide lo que puede
  y te avisa que las cifras son parciales). La medición se recuerda
  5 minutos: analizar y luego limpiar no pide permiso dos veces.
- **«analiza el disco D:»** (o «revisa todos mis archivos», «analiza los
  discos C y D») → exploración A FONDO, archivo por archivo: las carpetas
  que más pesan, los archivos gigantes (≥200 MB) y la basura reconocible
  (.tmp, .old, .bak, .dmp, instaladores olvidados en Descargas…), todo
  **con su ruta exacta** para que borres con el dedo en el mapa. Toma
  varios minutos por disco; llega una burbuja por unidad. Ella solo
  señala: no borra archivos tuyos jamás.
- **«¿dónde está <programa o archivo>?»** → primero busca el programa en
  el registro de Windows (te da su carpeta de instalación) y si no, busca
  por nombre en D:\ y C:\Users. Con Ollama además te recuerda que los
  MODELOS (los gigas de verdad) viven en C:\Users\<tú>\.ollama\models
  y se liberan con «ollama rm <modelo>».
- **«borra esa basura»** (después de una exploración) → la basura que te
  señalé NO se destruye: se muda a `Marionett\Papelera\<fecha>` DEL MISMO
  disco, reversible 30 días (luego se purga sola; «vacía la papelera» lo
  adelanta). Siempre con tu «sí» por delante.
- **«desinstala <programa>»** → lo busca entre tus programas instalados,
  te dice cuánto pesa y, con tu «sí», LANZA SU DESINSTALADOR OFICIAL:
  tú terminas el asistente que aparece. Ella jamás dirá «ya lo quité»
  sin que sea verdad — y te habla claro cuando Windows no deja (p. ej.
  Microsoft Edge está protegido fuera de la Unión Europea).
- **«limpia el disco»** (o «libera espacio») → mide, te muestra el plan
  con los GB por zona y espera tu **«sí»**. Solo entonces borra. Si
  alguna zona es de sistema, Windows te mostrará UNA ventana de permiso
  (UAC): acéptala y ella sigue sola.

Reglas de hierro de la Limpiadora:

1. **Solo basura universalmente segura.** Jamás toca tus documentos,
   fotos, programas ni nada del sistema vivo. Antes de borrar las
   descargas de Windows Update detiene el servicio y lo rearranca al
   terminar, como manda el manual.
2. **Nada sin tu «sí».** El plan siempre llega primero; «no» lo cancela
   sin borrar un byte.
3. **Cifras de verdad.** El «liberé X GB» se mide comparando el espacio
   libre real antes y después — no es un estimado. Queda apuntado en la
   bitácora («¿qué has hecho hoy?» lo recuerda).
4. **Duplicados y archivos personales no son lo suyo**: para eso está el
   Ordenador («ordena mis descargas»), que clasifica por contenido y
   manda duplicados a cuarentena, nunca a la nada.


## Misiones con ojos (nuevo en E4) — mouse y teclado de verdad

Dile **«misión: abre el bloc de notas y escribe hola»** y Marionett:

1. **Mira** tu pantalla — la captura se analiza 100 % EN TU PC con
   OmniParser (YOLO + Florence-2 sobre tu RTX 4060). **La imagen jamás
   sale de tu computadora**: a Groq solo viajan textos como
   `[3] Botón Guardar @ 912,487`.
2. **Decide** UNA acción por turno con Groq (clic, doble clic, clic
   derecho, escribir, tecla, esperar, terminado o rendirse — siempre con
   su motivo en español).
3. **Actúa** con mouse y teclado reales (SendInput vía PowerShell,
   coordenadas fraccionales inmunes al DPI, cero dependencias nuevas).

Reglas duras:

- **Juez con presupuesto**: máximo 20 turnos por misión. Jamás se queda
  en bucle quemando tu clave de Groq.
- **Permiso primero**: la primera misión pregunta (sí / no / siempre /
  nunca), como toda la Operadora.
- **«detente»** la frena en seco; «pausa todo» también.
- **Honestidad**: si se rinde o se agota, te dice exactamente por qué y
  hasta dónde llegó.

### Destilado misión → receta (aprende de verdad)

Si la misión se cumplió, **«guarda esto como <nombre>»** la destila a una
receta de visión: los clics se guardan por **descripción del elemento**
(«Botón Guardar»), no por coordenadas. Repetirla («haz la receta
<nombre>», tras aprobar la cuarentena) usa los ojos locales y **cero
tokens de Groq**. Si la pantalla cambió y un elemento ya no está, la
receta se detiene y te lo dice: degradación honesta, nunca clics a ciegas.

### Instalación de los ojos (opcional, una vez)

`vision\instalar_vision.ps1` — descarga ~4.5 GB (PyTorch CUDA + modelos
de OmniParser v2 y Florence-2, commits fijos, SHA-256 verificado) tras
mostrarte todo y pedir confirmación. Luego: `venv\Scripts\python.exe
servidor_vision.py` y a volar. Sin los ojos instalados, todo lo demás de
la app funciona igual. Desinstalar = borrar `vision\venv` y `vision\modelos`.

## La Operadora (E3b) — tus ventanas, por chat

## La Operadora (nuevo en E3b) — tus ventanas, por chat

Marionett ahora **opera la PC** con órdenes deterministas (cero LLM: regex y
Win32 vía PowerShell, igual de auditable que el Ordenador):

- **Abrir apps**: «abre spotify», «ábreme el bloc de notas», «lanza chrome».
  Conoce alias en español (bloc de notas, calculadora, explorador, navegador…).
- **Organizar ventanas**: «pon chrome a la izquierda», «maximiza spotify»,
  «minimiza el navegador», «lleva word al centro».
- **Secuencias**: «abre spotify y ponlo a la derecha» (entiende el pronombre).
- **Ver**: «¿qué ventanas hay abiertas?».
- **Confirmación con memoria**: la primera vez pregunta; responde «siempre» y
  esa clase de acción (abrir / cerrar / mover) no vuelve a preguntar; «nunca»
  la bloquea. «¿Qué permisos tienes?» muestra el estado.
- **Bitácora**: todo queda apuntado (TSV, como el diario del Ordenador).
  «¿Qué hiciste mientras no estaba?» responde desde ahí, con horas.

### Recetas (el learning loop, a nuestra escala)

Ejecuta un flujo y dile **«guarda esto como modo música»**: los pasos quedan
grabados como receta determinista. Nace EN CUARENTENA; «aprueba la receta
modo música» la activa y «haz la receta modo música» la repite al instante,
sin LLM. «¿Qué recetas tienes?» las lista.

### Tareas programadas

«**Cada noche a las 10 ordena mis descargas**» agenda la orden: corre sola
todos los días (aunque la PC estuviera apagada a esa hora: se dispara al
prenderla), con contexto fresco. «¿Qué tareas tienes?» · «cancela la tarea 1».

### Memoria acotada (MEMORIA.md + USUARIO.md)

«**Recuerda que** prefiero respuestas cortas» → va a tu perfil (1 375
caracteres máx). «Recuerda que el proyecto está en D:\app» → va a sus notas
(2 200 máx). Si no cabe, LO DICE y pide «olvida lo de…» (jamás bota nada en
silencio). El snapshot viaja al prompt de Groq UNA vez por sesión (congelado).
«¿Qué recuerdas?» lo muestra. Archivos legibles en
`%APPDATA%\marionett-escritorio\memorias\`.

### Pausa global («modo torneo»)

«**Pausa todo**» (o bandeja → «Pausar todo»): se queda quieta, sin
comentarios, sin tareas, sin tocar ventanas — ideal antes de jugar con
anticheat. «Continúa» la revive.

## El modo mascota (nuevo en E3a) — encendido por defecto, a lo salvaje

Marionett ya no es una ventana: es un ser que vive en tu pantalla.

- **Click-through real**: los clics solo son suyos donde ella está (cuerpo,
  barra, chat). En el resto, atraviesan al escritorio — ya no estorba nunca.
- **Vida propia**: pasea sola por la pantalla, persigue tu cursor cuando lo
  mueves rápido, y de vez en cuando **se trepa a la ventana activa** y se
  queda sentada en su borde.
- **Comenta lo que haces**: mira el título de tu ventana activa y suelta un
  comentario pícaro espontáneo. (Privacidad: SOLO el título viaja a Groq,
  jamás capturas de pantalla.)
- **Duerme si te vas** (>5 min sin mouse): baja la calidad de render para no
  calentar la laptop, y te saluda al volver.
- **Recordatorios encarnados**: «recuérdame sacar el pollo en 20 minutos» o
  «recuérdame la reunión a las 3:30 pm» → a la hora, se planta al CENTRO de
  tu pantalla y te lo dice. Imposible ignorarla.

El carácter se gradúa en `%APPDATA%\marionett-escritorio\config.json`:
- `"intensidadMascota"`: `"salvaje"` (defecto: vive su vida), `"juguetona"`
  (término medio), `"tranquila"` (casi quieta).
- `"modoMascota": false` o la bandeja → «Modo mascota» la apagan del todo.
- `"comentariosMascota": false` la calla (lo demás sigue).

**Advertencia gamer**: ciérrala antes de jugar títulos con anticheat
(Valorant, etc.): una ventana siempre-encima que lee geometría de ventanas
puede dar falsos positivos.

---


Versión para Windows (tu laptop: i7-12650H, 16 GB, RTX 4060) construida sobre
**el mismo motor del avatar de la app Android** — la página probada con el
banco de 154 pruebas corre aquí sin cambios, dentro de una ventana flotante
transparente.

## Qué hace esta fase

- **Avatar residente**: ventana sin marco, fondo transparente, siempre encima
  (configurable), arrastrable desde la franja superior, posición recordada.
- **Chat**: panel abajo a la derecha (oculto hasta su botón; se cierra solo);
  responde Groq con **tu** clave (ninguna clave viaja con la app).
  Marionett piensa/habla con el avatar.
- **Bandeja del sistema**: mostrar/ocultar, siempre encima, importar
  animaciones, configuración, salir.
- **Tus animaciones**: importa tus `.vrma` desde la bandeja (van a la carpeta
  de datos local; el pack nunca se redistribuye, igual que en Android).
- Clic sobre el avatar = caricia (reacciona como en el teléfono).

## El Ordenador de archivos (nuevo en E2)

### Ordenar cualquier carpeta o disco (nuevo en v0.8)

- **«ordena el disco D»** → ordena los archivos SUELTOS de la raíz de D:
  (las subcarpetas son organización tuya y jamás se tocan).
- **«ordena la carpeta D:\Clips\Viejos»** → esa carpeta exacta, primer nivel.
- Regla de territorio: lo que se ordena en D: se queda en D:
  (`D:\Marionett\Ordenado`, papelera en `D:\Marionett\Papelera`) — nunca
  se arrastran gigas hacia tu C: ahogado. «¿qué hay en la papelera?» y
  «vacía la papelera» cuentan AMBAS papeleras (la de tu perfil y la de D:).
- Y «¿dónde está <archivo>?» ahora también consulta mi diario de orden:
  si yo lo moví, te digo exactamente a dónde.

El mismo diseño que amas del teléfono (1.29), portado a tu PC. Por chat:

- **«ordena mis archivos»** / «organiza el escritorio» / «limpia mis descargas»
  → escanea el primer nivel de **Descargas y Escritorio**, te muestra el plan
  y espera tu «sí» (autonomía por niveles; ver abajo).
- **«deshaz el orden»** → cada movimiento vuelve a su casa (diario TSV).
- **«¿qué hay en la papelera?»** / **«vacía la papelera»**.

Qué hace: archiva sueltos en `C:\Users\<tú>\Marionett\Ordenado\<Categoría>\<año-mes>\`
(Documentos, Imágenes, Vídeos, Audio, Instaladores .exe/.msi, Comprimidos);
duplicados exactos por SHA-256 → papelera; temporales/descargas rotas/vacíos
fríos → papelera. **Nada se borra directo**: la papelera
(`Marionett\Papelera\<fecha>\`) purga sola a los 30 días.

Vedas de seguridad: subcarpetas jamás; accesos directos (.lnk/.url),
ocultos y archivos de sistema intactos; nada modificado hace <1 hora;
colisiones resueltas como `nombre (2).ext`.

Autonomía en `%APPDATA%\marionett-escritorio\config.json`:
`"autonomia": "confirmar"` (por defecto pide tu «sí») · `"sugerir"` (solo
muestra) · `"automatico"` (ejecuta de frente). En `"carpetasOrden"` puedes
listar otras carpetas (p. ej. `["D:/Descargas"]`).

## Botones sobre el avatar

En el **extremo inferior derecho** hay una **tira vertical de botones con
imágenes**: **Chat** (abre el panel de chat), **Mic** (oído local), **Clips**
(importa tus animaciones), **Config** (abre la configuración) y **ocultar**.
La barra superior queda solo para **arrastrar** la ventana. El **chat vive
abajo a la derecha**: aparece con su botón (y también con cada mensaje de
ella) y **se cierra solo a los 7 segundos de no usarlo**. En Windows 11 el
icono de la bandeja suele quedar detrás de la flechita `^` junto al reloj
(puedes arrastrarlo a la barra para fijarlo). Si la ocultaste y no encuentras
el icono: `npm start` de nuevo la hace reaparecer.

## Lo nuevo en v0.57.2 (E26 — fix: no se podía arrastrar)

**El bug**: al agarrar la barra superior, la ventana no te obedecía.

**Causa**: la vida propia corre cada2 s: un arrastre rápido supera los
900 px/s → `perseguir` (determinista) o `pasear` (34 % por latido) →
`moverSuave` llama `setPosition` cada16 ms y **pelea contigo por la
ventana**. La mascota no sabía que estabas arrastrando.

**Arreglo (doble capa,3 archivos)**:
- **preload**: cada `mousemove` lee `evento.buttons` — botón presionado
  → `ventana:arrastre`; soltado/fuera → `ventana:suelta` (más `mouseup`
  y `mouseleave` como red de seguridad).
- **main**: flag `arrastreUsuario` + `deps.enArrastre` = botón
  presionado O movida de usuario hace <1 s.
- **mascota**: `latido` NO ejecuta pasear/volver/perseguir/posarse con
  arrastre activo (y sin cambiar su estado), y `moverSuave` se detiene
  AL INSTANTE (ni un frame más) si el usuario agarra a mitad de paseo.
  Al soltar, ella retoma su vida en ~1 s.

**Tests**: **844/844 ×2** (2 funcionales nuevos: paseo cede al agarrar;
60 latidos con arrastre =0 pasos y sin arrastre vuelve a pasear +
guardianes textuales main/preload).

## Lo nuevo en v0.57.1 (E25 — fix: ella se escondía sola a los6–8 s)

**El bug**: a los6–8 segundos de arrancar, la ventana del avatar se
ocultaba sola; a veces «se encendía» de nuevo al acercar el cursor a ese
borde (o con un recordatorio vencido).

**Causa**: el modo mascota (encendido por defecto, intensidad «salvaje»)
pasea cada2 s con `setPosition`. Esos movimientos PROPIOS pasaban por
`marcarMovida` como si TÚ la hubieras arrastrado: con la movida «armada»
y ella caminando hasta un borde (los pasos se sujetan al área de
trabajo), el reloj del borde (400 ms) la ocultaba. Después, el cursor en
esa banda la mostraba de vuelta — el «se enciende».

**Arreglo quirúrgico (3 archivos)**:
- `borde.movidaTrasEvento`: clasificador puro — la RUEDA no toca (A6),
  el paseo propio DESARMA, un evento del usuario con bounds distintos
  arma. Mismas entradas = misma decisión.
- `mascota.moverSuave` avisa `alMoverInterno(ahora +1000 ms)` en el
  primer instante y en cada paso (cola contra los eventos tardíos).
- `marcarMovida` (main) usa el clasificador: **la movida solo significa
  «la moviste TÚ»** — ella jamás se esconde sola por caminarse.

**Tests**: **842/842 ×2** (2 nuevos: el clasificador puro con7 casos y
el aviso del paseo en funcional con el mock de electron).

## Lo nuevo en v0.57.0 (E24 — auditoría adversarial:21 hallazgos con test)

El informe adjunto de v0.56.0 se aplicó **por regla, con test nuevo**
(`pruebas/auditoria.test.mjs`,19 pruebas):

**Seguridad**
- **C1**: las comillas tipográficas Unicode (U+2018/19/1A/1B) eran
  DELIMITADOR para PowerShell → se normalizan y duplican en `guionTexto`,
  `escaparPS` y `guionBuscarTodosDiscos`. El PoC «hola’; Start-Process
  calc; #’» ya no rompe la cadena.
- **A1**: el `esc()` de la consola escapaba2 de5 caracteres; ahora los cinco.
- **A4**: `__proto__`/`constructor` ya no son «cuentas» ni «veredictos»
  (`Object.hasOwn` en llavero y allowlist).

**Estabilidad y UX**
- **A3**: guiones con NaN/infinito → `null` (antes viajaba el literal
  «NaN»); `guionTexto(null)` → cadena vacía; `correrPS` rechaza basura.
- **A5**: ventana con ancho/alto ≤ 0 ya no se persiste.
- **M1**: el borde jamás decide con cursor nulo/NaN ni rect degenerado.
- **A6**: la rueda acumula deltas (adiós a la zona muerta de31.75 px),
  normaliza `deltaMode`, NO arma el esconderse-al-borde por un resize con
  rueda, y al crecer acota al `workArea`.

**Robustez**
- **A2**: las7 zonas ReDoS colapsan rachas ≥256 espacios (40k+40k →6
  funciones en <500 ms; el informe medía ~3,5 s).
- **M3**: vínculo — `timingSafeEqual` en el token, cabeceras
  `nosniff/referrer/frame/no-store`, `413`/`400` en vez de `500`,
  `texto` debe ser string, nombres saneados (bidi, reservados, extensión
  al truncar), puertos solo enteros.
- **M2**: comillas fuera del `filtergraph`; factor negativo = error
  honesto (no ×2); «-» inicial neutralizado.
- **B4**: `Content-Length` acotado a50 MB en voz y visión (antes `-1`
  colgaba el hilo).

**Cobertura**: M4 (siete evasiones de extensión), M5 (invisibles,
cirílicos, leet y dos variantes de crisis), M6 (`<thought>`, monólogo sin
cerrar, `Reasoning Process:`), M7 (desbordes de fecha), M8 (tipos y
rangos en `guardarConfig`), M9 (sin `../` en el ZIP), B2 (coerción de la
rueda), B3 (pie con `funcionesVigiladas`), B5 (`npm test` con glob,
`LEEME`/`COMO_APLICAR` sin «Esta entrega» vieja).

**Omitido, con nota honesta** (para no prometer de más): CSP meta (no
verificable sin correr la app), migración de API keys a safeStorage
(cambio de contrato → decisión tuya) y `sandbox:true` de BrowserWindow
(hasta probarlo en tu PC).

## Lo nuevo en v0.56.0 (E23 — altura con la rueda del mouse)

**Pétición**: «que se pueda modificar la altura con la rueda del
mouse».

- **Uso**: pasa el mouse por el avatar (queda sólido) y gira la rueda:
  **sube = más alta, baja = más baja**, siempre **proporcional** (mismo
  criterio640/420 y mismo acote de ANCHO300–700 del slider (alto
  equivalente457–1067 px) — el de
  Configuración). La geometría la persiste el «recordar» existente
  (400 ms) — **cero escrituras al disco por muesca**.
- **La rueda no se pierde**: en **modo mundo** manda la E14 (zoom de
  cámara); sobre el **chat** scrollea el hilo; en el input, nada. La
  ventana **fantasma** (clics que atraviesan) ni recibe la rueda:
  atraviesa al escritorio como antes.
- **Cableado**: página → `escritorio.avatarRueda` (preload) → IPC
  `avatar:rueda` → `config.tamanoPorRueda` (puro, testeado) → `setSize`
  → el resize ya existente recuerda la geometría.
- **Tests**:4 nuevos — crece/decrece/monótono + proporción; acotado
  idéntico al slider; basura → null; **guardián de cableado de punta a
  punta**. Sintaxis de los dos bloques `<script>` del HTML verificada.
- **Suite**:66 archivos, **821/821 ×2, EXIT=0**; harness y `--ataque`
  limpios.

## Lo nuevo en v0.55.0 (E22 — fix: parpadeo al cambiar la altura)

**Bug reportado**: al modificar la altura del avatar, la ventana
empieza a parpadear. **Causa**: al hacerla más alta su rectángulo toca
el borde de la pantalla → entra el «esconderse al borde»; si el cursor
está en la banda de reaparición (90 px del borde) pero FUERA de la
ventana, un tick la OCULTABA y el siguiente la MOSTRABA → **bucle de
400 ms = parpadeo**.

- **Fix en `borde.js`**: la banda de reaparición ahora es UNA sola
  función (`cursorEnBorde`) compartida por mostrar y ocultar →
  **exclusión mutua por construcción**: si ocultaría, mostrar sería
  falso en el mismo instante. Con el cursor en la zona de mostrar, no
  se oculta (al alejarse, la lógica normal vuelve a regir).
- **Fix en el LOGCAT**: el reloj de `tareas` solo latía CON tareas
  vencidas → la sonda «relojes» acusaba `FALLA sin latir: tareas`
  eterna (lo que se ve en la captura). Ahora late en **cada tick**.
- **Tests**:3 nuevos (escenario exacto del parpadeo; **rejilla de
  exclusión mutua** 4 bordes × cursor completo; lógica normal
  intacta) + guardián del latido de tareas.
- **Suite**:66 archivos, **817/817 ×2, EXIT=0**.

## Lo nuevo en v0.54.0 (E21 — el LOGCAT ahora sirve de verdad)

Diagnóstico del «no sirve»: **`envolver` existía pero NUNCA se usaba**
(el panel de funciones siempre vacío), **no había latido** (app sana =
silencio = parecía muerto) y **nadie instrumentaba los módulos**. Arreglos:

- **Vigilancia total**: `instrumentar()` envuelve CADA función exportada
  de TODOS los módulos de `main/` con el envoltor ya existente →
  cuenta llamadas, registra la excepción con el **nombre exacto de la
  función** y avisa si tarda más de1 s. Idempotente; no toca clases,
  constructores, getters ni solo-lectura (el comportamiento no cambia).
- **`instrumentarCache()`** recorre `require.cache` al arrancar y **cada
  60 s** (pilla los módulos que se cargan perezosamente).
- **Latido visible**: cada60 s una línea `I` con «N funciones
  vigiladas, X llamadas, Y fallos, Z sondas» → **el log SIEMPRE crece**,
  aunque todo funcione bien (antes: silencio eterno = «está por gusto»).
- **Trampas del entorno cazadas**: el export con getter `get` rompía el
  lexer CJS de Node (exports tras el getter invisibles para
  `import ... named`) → todo shorthand; `describe` no importado en el
  test → `test()` del archivo.
- **Suite**:65 archivos, **813/813 ×2, EXIT=0**; harness y `--ataque`
  limpios (el latido ya aparece en el resumen).

## Lo nuevo en v0.53.0 (E20 — test universal de todo)

Barrido automático del producto COMPLETO (`herramientas/
barrido-universal.js` + `pruebas/universal.test.mjs`):

- **Alcance**: **83 módulos** de `main/` cargados (0 rotos) y **545
  funciones** llamadas con19 entradas hostiles cada una → **1612
  lanzamientos** triados a mano (contratos de inyección vs bugs reales).
- **Clase hang cazada** (colgaba la app de verdad):
  1. `xlsx.letraCol(Infinity)` → **bucle infinito → OOM** (el piso
     n/26 nunca bajaba). Acotado al rango real de Excel (0–16383).
  2. `editora.atempoCadena(Infinity)` → **bucle infinito**; con `0`
     el segundo bucle también; y `1e300` generaba una cadena de **10
     KB** inservible. Factor no finito/≤0 →1.0; rango útil1/64…64.
- **Test universal5 pruebas**:
  - **T1** todos los módulos cargan (con Electron emulado);
  - **T2** los bucles acotados NO cuelgan (hijo con timeout5 s — si
    algún bucle volviera a infinito, el test falla en vez de colgarse);
  - **T3** batería estricta en **23 blancos de entrada de usuario**
    (interpretes de chat, voz, recordatorios, seguridad, xlsx…);
  - **T4 fuzz determinista**: **500 cadenas hostiles ×12 parsers**
    (misma semilla = mismas cadenas: mulberry32);
  - **T5 cobertura**: ningún archivo de `main/` queda fuera.
- El guardián de emojis cazó literales en la propia batería →
  reescritos como escapes (la regla es para TODO, incluidos tests).
- **Suite**:65 archivos, **810/810 ×2, EXIT=0**.

## Lo nuevo en v0.52.1 (E19 — tests adversariales)

Batería de ataques de borde contra TODO (`pruebas/adversarial.test.mjs`,
14 tests) + inyección de cargas hostiles por IPC contra el arranque real
simulado. **8 bugs reales encontrados y corregidos**:

1. **Config envenenada tumbaba el arranque**: `config:guardar` aceptaba
   `ventana: {x:'hack'}` y al reabrir, BrowserWindow recibía `width`
   string → revienta. Ahora la geometría SOLO admite números finitos
   (al guardar, al leer y de nuevo en `crearVentanaAvatar`).
2. **Geometría corrupta decidía a ciegas**: rect NaN/vacío en el borde
   podía devolver una decisión al azar (o lanzar). `aRect` exige
   números finitos; corrupto → `null` (no decide, no muestra).
3. **Reloj retroceso (NTP) corrompía el log**: fusionaba líneas
   distintas e invertía marcas. Ahora el tiempo del log es monótono.
4. **Clima con espacios/mayúsculas no contaba** (`' LLUVIA '`) y
   `eventosHoy: Infinity` producía carisma `Infinity`. Trim + finito.
5. **Interrupción cortaba con cualquier cosa**: ahora SOLO cortan
   `atender`/`despertar` (normalizados); basura, objetos o booleanos
   jamás interrumpen su voz.
6. **El pulso moría con `ctx` ausente**: `armarEncargo(tipo, undefined)`
   lanzaba. Defensivo.
7. **La mirada se disparaba con tiempos NaN/Infinity**: ahora tiempo no
   finito = no se arriesga (y un `ultimaMs` corrupto se trata como
   «nunca miró»).
8. **El envoltor de canales no aguantaba thenables rotos** (`.then` que
   lanza en sincrónico).

- Inyección por IPC (`--ataque`): config envenenada, `__proto__`,
  JSON basura, `avatar:toque` NaN/Infinity, ráfaga de20 dobles clics,
  voz con5 MB de base64, rutas hostiles → **cero excepciones, cero
  prototipos pollutos, geometría limpia**.
- **Suite**:64 archivos, **805/805 ×2, EXIT=0**.

## Lo nuevo en v0.52.0 (E18 — LOGCAT profesional)

- **Diseño nuevo** (pantalla completa tipo Android): barra con
  contadores **E/W/I** en vivo, **panel de vigilancia** con el estado de
  cada pieza (punto verde/amarillo/rojo), barra de herramientas con
  **filtros de nivel (E/W/I), búsqueda de texto y filtro por área**,
  columnas HORA · L · TAG · MENSAJE, filas alternas, **Seguir**,
  Copiar y Limpiar, y pie con «funciones vigiladas / canales con
  actividad».
- **Vigilancia ACTIVA (no solo captura pasiva)**:
  - **Todos los canales IPC pasan por un envoltor** (sin tocar cada
    registro): cada llamada se **cuenta**, cada excepción va al log con
    su **pila**, y lo que tarda más de5 s suena **aviso W**.
  - **Sondas cada10 s** (primer chequeo a los5 s): ventana, bandeja,
    **relojes** (latidos: si el pulso/borde/iniciativa/tareas deja de
    latir → FALLA), **cerebro** (clave Groq u Ollama), **habla**
    (piper.exe), **ojos** (OmniParser) y **disco** (escritura en datos).
  - **Sin spam**: la falla escribe UNA línea al cambiar de estado; la
    caída continua solo sube el contador; la recuperación avisa en I.
  - La ventana de salud se **empuja en vivo** (`diagnostico:salud`).
- **Suite**:63 archivos, **791/791 ×2, EXIT=0**.

## Lo nuevo en v0.51.1 (E17.1 — LOGCAT en tiempo real)

- **LOGCAT**: la consola ahora es un log en vivo — cada fallo nuevo se
  escribe **SOLO, al instante** (canal `diagnostico:tiempo-real`), con
  **nivel** estilo logcat (**E** rojo, **W** amarillo, **I** azul),
  hora con milisegundos, tag `[área]`, contador de repeticiones,
  auto-seguimiento (botón Seguir), Copiar y Limpiar. El polling queda
  como respaldo.
- **Depuración extrema (hallazgos corregidos)**:
  1. `motor:error` y `motor:listo` **no tenían nadie detrás**: los
     errores del cuerpo/VRMA se perdían en el vacío. Ahora van al
     LOGCAT (y el error del avatar también se dice en voz alta).
  2. El gancho de la consola del renderer aceptaba solo nivel numérico
     — con nivel texto se tragaba todo. Ya acepta ambos.
  3. Fallos de **voz** (oído no disponible / transcripción) y de
     **ojos** (visión no disponible) que solo devolvían texto ahora
     también quedan registrados en el LOGCAT.
- **Simulador de arranque** (`herramientas/arranque-simulado.js` con
  `herramientas/electron-mock.js`): carga el main.js REAL con Electron
  emulado, dispara doble clic, caricia, voz, motor y deja correr los
  relojes70 s — **arranque sin excepciones y sin fallos de reloj**.
- **Suite**:63 archivos, **786/786 ×2, EXIT=0**.

## Lo nuevo en v0.51.0 (E17 — consola de errores)

- **Terminal de errores**: **icono ROJO aparte en la bandeja** (clic
  izquierdo) o menú de la bandeja → «Consola de errores…». Ventana
  oscura tipo terminal con **hora, área y detalle** de cada fallo,
  contador de repeticiones, resumen de «qué está fallando» por área,
  auto-actualización cada2 s, botones Copiar todo y Limpiar.
- **Nada más falla en silencio**: antes los relojes se tragaban las
  excepciones («un latido fallido no es noticia»). Ahora van a la
  consola: excepciones globales, promesas rechazadas, caídas de
  procesos (avatar, renderer, hijos), errores de la consola del
  renderer, y los relojes del pulso, borde, iniciativa y tareas + los
  fallos de «mira esto».
- **Dedupe**: el mismo fallo en2 s es una sola línea con contador
  (x3, x12…) — la tormenta de errores iguales no ensucia la terminal.
- **Suite**:63 archivos, **783/783 ×2, EXIT=0**.

## Lo nuevo en v0.50.4 (E16.4 — arreglo del avatar oculto)

- **Bug reportado: «al activarlo directamente el avatar queda minimizado
  y no se puede activar».** Causa: el ocultamiento al borde (C4) leía
  las medidas de Electron (`width/height`) como si fueran nuestras
  (`ancho/alto`) → cálculos NaN → se escondía sin razón y **el cursor
  ya no podía traerla de vuelta** (`decidirMostrar` siempre falso).
  Arreglo:
  - `borde.js` acepta **las dos formas** de rectángulo (normaliza en la
    entrada; los NaN desaparecen).
  - **Sin movida no se esconde sola**: si la ventana nunca se movió en
    la sesión (p. ej. arrancó junto al borde con la posición
    guardada), el borde no la oculta.
  - **Gracia de5 s tras activarla** (bandeja o segunda instancia): no
    se vuelve a esconder apenas la traigas.
  - **Segunda instancia con la ventana cerrada la reabre** (antes no
    pasaba nada y «activar» no servía).
- **Suite**:62 archivos, **776/776 ×2, EXIT=0**.

## Lo nuevo en v0.50.3 (E16.3 — compañía: «cambia de estado»)

- **Ánimo real (C10)**: su ánimo del día se **mide**, no se inventa:
  carisma = tus interacciones de hoy (bitácora real) × el alfa del clima
  — **día lluvioso: alfa 1.10** — más **+0.10 si está soleado y llevas
  24 h sin tocarla** (el descuido no se castiga: **«todo tranquilo»**,
  no un drama). **Se reinicia al amanecer con piso cero**: nada de
  arrastrar carisma de ayer.
- **Clima sin claves**: wttr.in con caché de6 h en tu carpeta de datos;
  si no hay red, conserva el último o dice «desconocido» — nunca
  inventa. El pulso (sus comentarios espontáneos) ahora lleva esa línea
  medida y su sistema prohíbe el drama cuando no hay nada.
- Pendientes: C1 sentarse en ventanas (fase2).

## Lo nuevo en v0.50.2 (E16.2 — compañía: interrupción y mirada)

- **Te corto si hablas (C8, barge-in)**: si ella está hablando y tus
  palabras llegan con algo que atender («espera…», una orden, tu nombre),
  **su voz se corta al instante** — mata el proceso de reproducción y
  vacía la cola de frases. Su propia voz jamás la corta (solo corta lo
  que no es `ignorar`). AnataSekai NO puede hacer esto en automático;
  nosotros sí.
- **«Mira esto» (C9)**: **doble clic sobre el avatar → captura la
  pantalla** (sus ventanas invisibles, ojos OmniParser locales) y
  comenta en UNA burbuja lo que ve. Enfriamiento de15 s, nunca en
  paralelo, y el doble clic limpia la racha de caricia (no se mezclan).
- Pendientes: C10 estado de ánimo del día; C1 sentarse en ventanas con
  la fase2.

## Lo nuevo en v0.50.1 (E16.1 — compañía: caricia y micrófono)

- **Caricia = afecto (C3)**: tres toques rápidos sobre el avatar cuentan
  como caricia → evento `caricia` en el motor de afecto (calidez+3,
  afinidad+2, energía+2, con saturación por racha y tope por turno) y
  gesto `reir`. Desktop Mate solo da corazones; nosotros lo traducimos a
  afecto REAL. Detector puro en `main/persona/caricia.js`.
- **Dos modos de micrófono (C7**, lección de AnataSekai**)**:
  - **automático** (por defecto): VAD siempre + llamado «Marionett» +
   15 s de atención — el comportamiento de siempre, intacto;
  - **manual**: «modo mic manual» (o `vozModo` en config) → el botón del
    micro abre **8 segundos de escucha** por pulsación y TODO lo oído se
    atiende **sin decir tu nombre**; las alucinaciones del silencio
    siguen filtradas.
- Pendientes de la investigación: C8 interrupción (barge-in), C9 «mirá
  esto», C10 estado de ánimo; C1 sentarse en ventanas va con la fase2.

## Lo nuevo en v0.50.0 (E16 — compañía: Desktop Mate a nuestra manera)

De la investigación `../INVESTIGACION_COMPANIA.md` (Desktop Mate +
AnataSekai), tanda aprobada:

- **Esconderse al borde (C4)**: arrastra el avatar al borde de la
  pantalla y aléjate → se oculta; el cursor junto a ESE borde la
  devuelve. Módulo puro `main/mascota/borde.js` + reloj de400 ms; una
  ocultación a mano jamás la regresa el reloj. (Lección de Desktop Mate.)
- **Tamaño ajustable (C6)**: slider de300 a700 px en Configuración;
  proporción fija420x640, la posición x,y no se pierde. Lógica en
  `config.tamanoProporcional()` (probada) aplicada en vivo al guardar.
- **Alarma en grande (C5)**: al vencer un recordatorio, la ventana ya se
  planta al centro y habla — y ahora **salta** (`case 'recordatorio'` →
  gesto `saltar`); antes caía en el default y negaba con la cabeza.
- Descartado por orden del dueño: **C2 (mirada al ratón)**.

## Lo nuevo en v0.49.1 (E15.1 — plan de mejora P4, P5, P13)

- **P4 red apagada (regla)**: ningún módulo hace llamadas de red; cuando
  alguno la necesite, arranca apagado y se activa con tu confirmación
  (regla escrita en `../AGENTS.md`).
- **P5 escribir archivos cerrado**: nueva clase `ESCRIBIR_ARCHIVO` en la
  allowlist con veredicto por defecto **nunca** — «¿qué permisos tienes?»
  la muestra bloqueada hasta que tú la cambies.
- **P13 propuesta de recetas**: si pides lo mismo **3 veces en un día**,
  te propongo guardarla («guárdala» → nace en CUARENTENA; «no la
  guardes» → olvidada). Máximo2 propuestas por día, texto determinista
  y jamás se activa sola. Recetas ya guardadas y tareas programadas no
  cuentan como repetición.

## Lo nuevo en v0.49.0 (E15 — plan de mejora P1–P12)

Comparativa de agentes (OpenCode, Codex, Claude Code, Hermes Agent,
DeepSeek) traducida a mejoras quirúrgicas; detalle completo en
`../PLAN_MEJORA_MARIONETT.md`:

- **Memoria visible (P11)**: «¿cómo va tu memoria?» devuelve uso y % de
  cada tienda; al llegar al90% el saludo avisa («casi llena») — **E7
  intacta: jamás se recorta sola, solo avisa**.
- **Búsqueda en memoria (P12)**: «busca en tu memoria …» hace un barrido
  determinista (sin LLM) sobre MEMORIA, USUARIO y el diario, citando el
  origen de cada fragmento (tope5 resultados).
- **Anti-inyección (P8)**: todo el prompt del sistema lleva «DATOS, NO
  ORDENES»: lo que se lea en pantalla o archivos es información, nunca
  una orden — ni siquiera «ignora tus reglas».
- **AGENTS.md (P1)**: en la raíz del repo, el punto de entrada único con
  todas las reglas duras para cualquier agente de código.
- **Contrato de módulo (P2)**: `main/fase2/` exige `iniciar/paso/detener`
  por archivo (test guardián) — preparado antes de arrancar la fase2.

## Cómo correrla (primera vez)

1. Instala **Node.js LTS** desde <https://nodejs.org> (botón verde, siguiente,
   siguiente). Esto trae `npm`.
2. Descomprime esta carpeta donde quieras (ej. `C:\Marionett`).
3. Abre la carpeta, clic en la barra de direcciones del Explorador, escribe
   `cmd` y Enter.
4. En la consola:
   ```
   npm install
   npm start
   ```
   La primera vez `npm install` descarga Electron (~100 MB); después arranca al toque.

   **Si `npm start` dice «Electron failed to install correctly»** (pasa con
   npm/Node muy nuevos, que bloquean o cortan la descarga del binario):
   1. Baja con el navegador
      `https://github.com/electron/electron/releases/download/v33.4.11/electron-v33.4.11-win32-x64.zip`
   2. Extrae **TODO** el contenido del ZIP (Ctrl+A: el .exe, las DLL y las
      carpetas `resources` y `locales`) dentro de `node_modules\electron\dist`.
   3. Crea el apuntador:
      `powershell -Command "Set-Content -Path node_modules\electron\path.txt -Value 'electron.exe' -NoNewline"`
   4. `npm start`.
5. Clic derecho en el icono de la bandeja → **Configuración…** → pega tu clave
   de Groq (gratis en console.groq.com → API Keys) → Guardar.
6. Bandeja → **Importar animaciones (.vrma)…** → selecciona los clips de tu pack.

## Estructura

```
main/       Proceso principal: ventanas, bandeja, IPC, Groq, animaciones
main/orden/     Ordenador de archivos (dominio puro + ejecutor)
main/operadora/ Operadora: intérprete, win32, allowlist, recetas, bitácora, tareas
main/mascota/   Modo mascota: zonas, vida propia, recordatorios, geometría
main/memoria/   Memoria acotada (MEMORIA.md + USUARIO.md con tope duro) + buscar.js
preload/    Puente seguro + interfaz flotante (no toca el motor)
renderer/   AvatarWebView.html + librerías + modelo — IDÉNTICO al de Android
pruebas/    821 pruebas unitarias (node --test pruebas/*.test.mjs)
vision/     los ojos: servidor OmniParser local + instalador verificado
```

## Hoja de ruta

| Fase | Contenido | Estado |
|---|---|---|
| E1 | Avatar residente + chat + biblioteca de clips | Hecha ✓ |
| E2 | Ordenador de archivos para la PC (diseño 1.29 portado) | Hecha ✓ |
| E3a | Modo mascota: click-through, vida propia, recordatorios | Hecha ✓ |
| E3b | Operadora + memoria acotada + recetas + tareas + pausa global | Hecha ✓ |
| E4 | Ojos locales (OmniParser) + manos reales + misiones + destilado a recetas | Hecha ✓ |
| E5a | Cerebro local: Gemma vía Ollama, motor conmutable por chat | Hecha ✓ |
| E5b | Voz: Whisper local + wake word | Hecha ✓ |
| E5c | Vínculo teléfono↔PC (LAN + QR, sin nube) | Hecha ✓ (E8a) |
| E6–E12 | Editora de vídeo, guardaespaldas, buscador profundo, pulso E11c, navegador con Gmail/contraseñas E12j–l (ver COMO_APLICAR.txt) | Hechas ✓ |
| E13 | **Vida propia + conciencia**: pulso autónomo, emoción sentida en el cuerpo (25 s), ella PRIMERA con burbuja y voz | Hecha ✓ (v0.47.0) |
| E14 fase1 | **Su mundo en el PC**: port del cuarto 3D (cámara con el ratón, día/noche con la hora real, HUD) + «ve a tu mundo» / «vuelve conmigo» | Hecha ✓ |
