# A14 — Las manos de Marionett (Shizuku)

**Versión:** 1.36.7 (A14.7) · **Estado:** implementado y con pruebas unitarias; pendiente de probar en el POCO X7 Pro.

## Qué es

Shizuku presta a Marionett los privilegios del shell de ADB (sin root). Con eso, Marionett
gana «manos» sobre el teléfono: pantallazos, matar apps, interruptores del sistema y toques
en pantalla. Consumo de batería ~cero: Shizuku es un enchufe dormido que solo actúa cuando
Marionett le pide algo.

## Instalación (una sola vez, en el POCO X7 Pro)

1. Instala **Shizuku** desde Play Store (gratis, de Rikka).
2. Activa **Opciones de desarrollador** (Ajustes → Sobre el teléfono → tocar 7 veces «Versión de HyperOS»).
3. En Opciones de desarrollador: activa **Depuración inalámbrica**.
4. Abre Shizuku → **Iniciar** (vía depuración inalámbrica). Listo.
5. **Candado Xiaomi (solo para los toques):** para que `input tap/keyevent` funcione,
   activa también **«Depuración USB (ajustes de seguridad)»** — pide SIM y cuenta Mi. Una vez.
6. Pídele a Marionett «toma un pantallazo»: saldrá el cartel de permiso de Shizuku → **Permitir siempre**.

**Tras cada reinicio del teléfono**, Shizuku hay que volver a iniciarlo (paso 4). Marionett
lo detecta apagado y te lo recuerda.

## Órdenes (frases anchas; la política es conservadora)

| Orden | Hace |
|---|---|
| «toma un pantallazo / captura la pantalla» | `screencap` → galería, Imágenes/Marionett |
| «mata/cierra whatsapp» (o un paquete `a.b.c`) | `am force-stop` |
| «enciende/apaga el wifi / bluetooth» | `svc wifi` / `cmd bluetooth_manager` |
| «pon/quita el no molestar» | `cmd notification set_dnd` |
| «pon el brillo al 40%» | `settings put system screen_brightness` (apaga el automático) |
| «vuelve atrás» / «ve al inicio» / «apaga la pantalla» | `input keyevent` 4 / 3 / 26 |
| «toca en 540, 1200» | `input tap` (semilla del piloto visual A16) |
| «¿está shizuku?» / «tienes manos?» | estado honesto con guía |

## A14.1 — Verificación de efecto (1.36.1)

El `OK:` del shell **solo acredita que el proceso terminó**, no que el teléfono
cambió. Tras cada orden se lanza una lectura de solo-lectura (misma lista blanca)
y la respuesta distingue tres casos honestos:

| Veredicto | Significado | Respuesta al chat |
|---|---|---|
| `CONFIRMADO` | La lectura prueba que el cambio llegó | Confirmación normal |
| `SIN_CAMBIO` | La orden salió pero el sistema sigue igual | «el comando salió, pero…» **con el dato leído** (p. ej. `wifi_on=1`) |
| `SIN_DATO` | No se pudo comprobar (lectura falló o no existe) | Confirmación + «no pude comprobarlo» |

- Lecturas: `wifi_on`, `bluetooth_on`, `zen_mode`, `screen_brightness` (±10/255),
  `test -s` de la captura, `pidof` de la app (0 = seguía viva → sin cambio).
- Hasta 3 reintentos con 500 ms: wifi/bluetooth tardan en reflejarse.
- **Sin lectura posible** (atrás, inicio, apagar pantalla, toque): se mantiene la
  confirmación de siempre — no se adivina, no se inventa un veredicto.
- El pantallazo pide además a la galería que indexe el archivo
  (`MEDIA_SCANNER_SCAN_FILE … || :`) y la confirmación indica la ruta por si tarda.

## A14.2 — El enlace se recupera solo (1.36.2)

El primer enganche al proceso «manos» puede fallar la primera vez: justo después
de instalar la app o reiniciar Shizuku, Shizuku está (re)montando ese proceso.
Antes de avisar, `ejecutarComando` reintenta **una vez** (releyendo la conexión
tardía; segundo intento con tope de 5 s).

- **La ejecución jamás se repite.** Si el servicio murió en medio de un
  comando, no se vuelve a ejecutar: un toque duplicado no es aceptable.
- El aviso distingue la causa: «sin conexión (2 intentos)» o «el proceso murió
  al ejecutar (…)». Si insiste: reiniciar Shizuku (Detener → Iniciar) y
  repetir la orden.

## A14.8 — Recuperador total: el software reactiva sus manos solo (1.36.8)

El usuario eligió el camino C («con ingeniería»). `service/RecuperadorShizukuService`
es un servicio de **Accesibilidad** que, cuando las manos se piden con Shizuku caído,
rehace la recuperación completa sin tocar nada:

1. **Wifi**: abre el panel `Settings.Panel.ACTION_WIFI` y pulsa el interruptor; si no,
   abre notificaciones (HyperOS fusiona QS y avisos) y pulsa el tile corto «Wi-Fi».
2. **Depuración inalámbrica**: si `Settings.Global.adb_wifi_enabled` sigue en 0, abre
   Opciones de desarrollador, busca la fila «Depuración inalámbrica» (con scroll si
   hace falta) y activa el switch.
3. **Shizuku**: lanza la app oficial, hace scroll si hace falta y pulsa
   **«Start»/«Iniciar»** — que en Android 11+ abre el diálogo de descubrimiento
   mDNS; si aparece el botón con el puerto lo toca, y espera a que
   `StarterActivity` arranque solo (`pingBinder()`). Antes de lanzar cierra
   Ajustes y pone el chat al frente: sin el chat visible, Android bloquea en
   silencio el arranque desde segundo plano (BAL) y la ventana nunca aparece. Entonces: Toast de éxito + vuelta al chat; si algo se
   queda, avisa cuál de los tres pasos falló.

- **Activación única**: Ajustes → Accesibilidad → «Marionett · Recuperador de Shizuku»
  (permiso que solo puede activar el usuario; Android pedirá confirmación).
- **Disparo**: `ManosShizuku.ejecutarOrden` con estado APAGADO → `solicitar()`. Si el
  servicio no está activo queda **pendiente** y corre apenas lo habilites; mientras
  tanto la respuesta incluye la instrucción de activación.
- **Identificadores verificados** en RikkaApps/Shizuku 13.5.4: botón = texto
  `Start`/`Iniciar` (`home_start_wireless_adb.xml`; el id `android:id/button1` se
  ignora porque lo comparten cualquier diálogo); «Reiniciar»/«Restart» no cuentan;
  el diálogo «la depuración no está activa» solo ofrece Aceptar (por eso el paso 2
  va ANTES del 3).
- **Límites**: emparejado adb perdido → hay que rehacerlo a mano (pide código) y el
  Recuperador lo deja y avisa; respaldo de tile pensado para HyperOS; si Android
  bloquea el arranque de actividades en segundo plano se informa por Toast. El `BACK`
  de limpieza solo se emite si hay una ventana de Ajustes/Sistema encima: jamás
  cierra el chat donde se pidió la orden.
- **✅ Probado en el POCO X7 Pro**: la secuencia completa —wifi, depuración
  inalámbrica, «Iniciar», mDNS y binder— corre sola sin toques.

## A14.7 — Apagar el wifi duerme a Shizuku: avisar y guiar (1.36.7)

La depuración inalámbrica de la que vive Shizuku **depende del wifi**:
Android la apaga solo al perder la red, la sesión adb muere y con ella el
servidor (y los servicios «manos» — documentado: el user service muere con
Shizuku). Consecuencias y respuestas de la app:

- **«apaga el wifi» / «enciende el modo avión»** → la respuesta incluye
  `AVISO_WIFI_MATA_SHIZUKU` (Shizuku se dormirá; recuperación: panel
  rápido → Shizuku → Iniciar → repetir).
- **WIFI_ON o AVION_ON con Shizuku ya dormido** → `GUIA_DORMIDO_POR_WIFI`
  (la guía concreta de este escenario) en vez de la genérica.
- **Proceso muerto en mitad de «apaga el wifi»** → es el escenario
  esperado: se responde «Shizuku murió con el wifi» y los pasos, no el
  aviso genérico de enlace caído.
- Sin root ni ADB por USB no hay modo de que Shizuku sobreviva a un wifi
  apagado: el flujo de arriba ES la recuperación.

## A14.6 — Abrir cualquier app, más interruptores, «atrás» a segundo plano (1.36.6)

- **«abre X» dinámico**: `<queries>` solo listaba 5 paquetes (invisible el
  resto en Android 11+). Declara ahora MAIN/LAUNCHER y `Apps.resolver`
  (etiqueta exacta → prefijo → contenido, sin acentos) contra
  `queryIntentActivities`. Reserva calendario/alarma/«abre tu mundo» a sus
  detectores. Sirve en `procesarComandosRapidos` y en el agente.
- **Nuevas órdenes**: «enciende/apaga el modo avión», «enciende/apaga los
  datos (móviles)», «activa/desactiva la rotación (automática)», «sube/
  baja el volumen» / «más/menos volumen», «enciende la pantalla».
  Verificación con lectura: avión, datos, rotación; volumen y pantalla ON
  confirman sin lectura (igual que «atrás»).
- **Segundo plano antes de inyectar**: ATRAS y TOCAR invocan
  `ManosShizuku.antesDeInyectar` (lo instala el ChatViewModel →
  `ComandoUi.PonerSegundoPlano` → `moveTaskToBack(true)`) y esperan 500 ms:
  la inyección cae sobre la app de detrás, no sobre el chat.

## A14.5 — Diagnóstico cerrado: NPE de ROM, solución Shizuku 13.5.4 (1.36.5)

El logcat del POCO X7 Pro (`adb logcat -d | findstr ShizukuServiceStarter`)
dio el veredicto: `NullPointerException at LoadedApk.makeApplicationInner`
— idéntico a #2629 (mismo modelo), #1198 y #1171. Causa: la **Shizuku
13.6.0** (Shizuku-API **PR #80**) inicializa la Application del proceso
helper con `makeApplication` reflectivo; el helper nace vía `app_process`
sin `ActivityThread.bindApplication()`, `Application.getProcessName()`
devuelve null y el parche MediaTek/Xiaomi hace `procName.equals(mPackageName)`
sin null-check → el proceso «manos» muere **antes** de entregar el binder (no
es el puente). El fix (**PR #610**) se cerró sin merge y **no hay release
corregida** (13.6.0 sigue siendo la última). **Solución: instalar la Shizuku
13.5.4** (GitHub Releases, `shizuku-v13.5.4.r1049.0e53409-release.apk`;
confirmada en HyperOS/MediaTek por varios usuarios) y re-conceder el permiso.
El aviso de «sin conexión» la indica cuando el Registro muestra ese NPE.
`MarionettAssistant` no cambia en su lógica: `versionCode` 49 solo toca el
aviso.

## A14.4 — El reintento relanza de verdad (1.36.4)

En el fuente del servidor (`UserServiceManager`): cuando un arranque muere en
silencio, el registro queda `starting=true` hasta **30 s** y mientras exista
cada `bindUserService` **solo registra el callback sin relanzar el proceso** —
por eso el reintento de A14.2 no servía en el fallo real del POCO X7 Pro
(Shizuku 13.5, donde #1198 no aplica). Ahora `limpiarEnlace()` ejecuta
`unbindUserService(remove=true)` **antes de cada intento** (si no había
registro, el servidor responde «ya no está»: inofensivo). El aviso de «sin
conexión» manda el paso decisivo: **reiniciar Shizuku con la app ABIERTA** —
el puente necesita el binder que el servidor le entrega al arrancar — y, si
insiste, pide la línea «ShizukuServiceStarter» del Registro de Shizuku:
«provider is null» = puente roto; «NullPointerException … makeApplication» =
bug de ROM MediaTek (#1198). El aviso ya no menciona bajar a 13.5.4 (el
usuario ya está en 13.5).

## A14.3 — El puente de la app Shizuku (1.36.3)

Con el servidor vivo y el permiso concedido, el enlace a veces no llegaba
(«sin conexión (2 intentos)»). En el fuente de Shizuku, el proceso «manos»
entrega su binder **a través de la app Shizuku** (su proveedor
`sendUserService`; issue RikkaApps/Shizuku#475, confirmado por el autor): si
HyperOS mata ese proceso —o el proveedor no está disponible justo al reanudar
tras tocar el wifi—, el enlace nunca llega aunque todo lo demás funcione.

- **Despertar el puente**: antes del primer intento, `despertarAppShizuku`
  envía un broadcast con componente explícito al receptor exportado de la app
  Shizuku (`REQUEST_BINDER`, `FLAG_INCLUDE_STOPPED_PACKAGES`) para arrancar su
  proceso **sin abrir interfaz** — la bandera hace que llegue incluso si
  Shizuku está «detenido» a mano (force-stop). Si aun así no despierta (una
  ROM muy agresiva), solo sirve abrirla —lo pide el aviso de fallo—.
- **El aviso da los pasos** (`avisoFalloEnlace`): si la causa es «sin
  conexión», indica abrir la app Shizuku y, si fue tras apagar el wifi o
  reiniciar, revisar la versión —issue #2443: **13.6.0 deja los UserService
  colgados tras cambios de wifi; workaround: reinstalar 13.5.4**—; por
  último, reiniciar Shizuku (Detener → Iniciar). Si la causa es «el proceso
  murió al ejecutar», no se repite nada: solo reiniciar Shizuku.
- Contexto: issues #2629 (bindUserService nunca conecta en POCO X7 Pro) y
  #2753 (autorización rota tras reiniciar el servidor en HyperOS 2).

## Seguridad (reglas que no deben romperse)

- **El LLM jamás fabrica comandos.** `ManosPolicy.interpretar` (frases → Orden) y
  `ManosPolicy.comandoShell` (Orden → comando) son los únicos caminos; argumentos saneados
  (paquetes `^[a-z][a-z0-9_]*(\.[a-z0-9_]+){2,}$`, brillo 0..100, coordenadas 0..10000,
  ruta de pantallazo sin metacaracteres). `ManosPolicyTest.laListaBlancaRechazaInyecciones`
  lo vigila.
- **Conservadora:** preguntas y frases de más de 8 palabras no se interceptan (salvo el
  estado de Shizuku). Un falso positivo le roba el mensaje al modelo.
- El servicio `ShizukuShellService` corre con uid shell, tope de 15 s por comando, salida
  acotada a 4000 caracteres, y muere con `destroy()`.
- No hay órdenes destructivas (desinstalar, borrar datos, reboot) en la lista blanca. Si un
  día se añaden, exigirán confirmación explícita.

## Arquitectura

- `domain/manos/ManosPolicy.kt` — política pura (testeable en JVM).
- `app/src/main/aidl/.../IShizukuShell.aidl` — contrato del UserService.
- `manos/ShizukuShellService.kt` — ejecutor bajo uid shell (proceso de Shizuku).
- `manos/ManosShizuku.kt` — estado/permiso/enlace (bindUserService, timeout 8 s) + respuestas.
- Enchufe: `ChatViewModel.procesarComandosRapidos` (tras archivos, antes del resto), igual
  que la música: acciones cortas jamás llegan al modelo.
