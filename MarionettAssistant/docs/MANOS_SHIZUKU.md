# A14 — Las manos de Marionett (Shizuku)

**Versión:** 1.36.2 (A14.2) · **Estado:** implementado y con pruebas unitarias; pendiente de probar en el POCO X7 Pro.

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
- Hasta 3 reintentos con 400 ms: wifi/bluetooth tardan en reflejarse.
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
