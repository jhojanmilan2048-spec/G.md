# Auditoría Técnica y Pruebas Adversariales — `MarionettEscritorio-v0.56.0.zip`

- **Repositorio origen:** [`jhojanmilan2048-spec/G.md`](https://github.com/jhojanmilan2048-spec/G.md) (rama `arena/3e6c26aa-g-md` / tag `escritorio-v0.56.0`)
- **Archivo analizado:** `MarionettEscritorio-v0.56.0.zip` (12 MB comprimido, ~23 MB descomprimido, 188 archivos, ~42,804 LOC sin librerías vendored)
- **SHA-256 verificado:** `90d6fae46a5b2851e12d4339ba2f9bb2d87688e8edac809e5e7c78fc15ecf658` (coincide con `MarionettEscritorio-v0.56.0.zip.sha256.txt`)
- **Entorno de pruebas:** Node.js `v22.23.5` (Linux)
- **Secretos hardcodeados:** ninguno encontrado en `main/`, `preload/`, `renderer/`, `voz/`, `vision/`

> [!NOTE]
> El análisis y los scripts adversariales se ejecutaron en una extracción aislada sin modificar el repositorio `G.md`.

---

## 1. Resumen Ejecutivo

| Severidad | Cantidad | Áreas principales |
| :--- | :---: | :--- |
| **Crítica** | 1 | Inyección de comandos PowerShell en `manos.js` y `win32.js` |
| **Alta** | 6 | XSS en `diagnostico.html`, 7 ReDoS, `NaN` en `manos.js`, prototype lookup en `llavero.js`/`allowlist.js`, dimensiones inválidas en `config.js`, zona muerta E23 |
| **Media** | 9 | Crashes en `borde.js`, `editora.js`, `vinculo.js`, `guardaespaldas.js`, `seguridad.js`, `razonamiento.js`, `recordatorios.js`, `config.js`, `zip.js` |
| **Baja** | 5 | HTTP codes/UX en `vinculo.js`, coerción/doc E23, contador en `diagnostico.html`, `Content-Length` en servidores Python, script `test` en `package.json` |

### Estado de pruebas base y simuladores

| Ejecución | Resultado | Observación |
| :--- | :--- | :--- |
| `npm test` (`node --test pruebas/`) | **Falla** (`EXIT=1`) | Node 22 lanza `MODULE_NOT_FOUND` al pasar un directorio. Usar `node --test pruebas/*.test.mjs`. |
| `node --test pruebas/*.test.mjs` | **820 / 821** | Falla `pruebas/contratoModulo.test.mjs:14` porque busca `../AGENTS.md` en la raíz del repo (fuera del ZIP). |
| `node herramientas/arranque-simulado.js` | **OK** (`EXIT=0`) | Sin excepciones; 525 funciones vigiladas, 7 sondas, 0 relojes fallando. |
| `node herramientas/arranque-simulado.js --ataque` | **OK** (`EXIT=0`) | Geometría envenenada no persistió; sin prototype pollution. |

### Estructura del paquete

- `main/` (85 archivos): `main.js` (2,705 líneas) + módulos de dominio (`orden/`, `operadora/`, `editora/`, `guardia/`, `mascota/`, `persona/`, `mente/`, `memoria/`, `navegante/`, `oficina/`, `programadora/`, `vinculo/`, `voz/`).
- `preload/` (1 archivo, 513 líneas): `contextBridge` + UI flotante.
- `renderer/` (21 archivos): `AvatarWebView.html` (6,203 líneas), `configuracion.html`, `diagnostico.html`, `Marionett.vrm` (17 MB), `anim_01_idle_breath.glb`, iconos y librerías Three.js/VRM (~3.4 MB).
- `pruebas/` (66 archivos), `herramientas/` (3 archivos), `voz/` (3 archivos), `vision/` (4 archivos).
- `package.json`: cero dependencias de runtime; solo `electron: ^33.0.0` en `devDependencies`.

---

## 2. Hallazgos Críticos

### C1. Inyección de comandos PowerShell por comillas tipográficas Unicode
- **Archivos:** `main/operadora/manos.js` (líneas 105–109, `guionTexto`) y `main/operadora/win32.js` (líneas 103–105, `escaparPS` / línea 310, `guionBuscarTodosDiscos`)
- **Causa:** Ambas funciones solo duplican la comilla simple ASCII (`'`), pero el parser de **PowerShell** también interpreta las comillas tipográficas Unicode `U+2018` (`‘`), `U+2019` (`’`), `U+201A` (`‚`) y `U+201B` (`‛`) como delimitadores de cadena literal `'...'`.
- **PoC reproducido (sin necesidad de paréntesis):**
  ```js
  manos.guionTexto(manos.escaparSendKeys("hola\u2019; Start-Process calc; #\u2019"))
  // => Add-Type -AssemblyName System.Windows.Forms;[System.Windows.Forms.SendKeys]::SendWait('hola’; Start-Process calc; #’')

  win32.guionBuscarTodosDiscos("x\u2019; Start-Process calc; #\u2019")
  // => $n='x’; Start-Process calc; #’.*';$discos=Get-PSDrive ...
  ```
- **Impacto:** Ejecución arbitraria de comandos en Windows si el texto proviene de contenido no confiable (pantalla, LLM, chat remoto vía `vinculo`, o nombre de archivo).
- **Remediación:** Reemplazar o duplicar también `[\u2018\u2019\u201A\u201B]` en `escaparPS` y `guionTexto` (idealmente pasar datos vía variables de entorno o `powershell.exe -EncodedCommand` en UTF-16LE Base64).

---

## 3. Hallazgos Altos

### A1. XSS / inyección de atributos HTML en la consola de errores
- **Archivo:** `renderer/diagnostico.html` (líneas 156, 191 y 221)
- **Causa:** `const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');` no escapa `"`, `'` ni `>`, pero su salida se interpola dentro de atributos `title="..."` mediante `innerHTML`. La ventana carga `preload.js` (`sandbox: false`) y no define `Content-Security-Policy`.
- **PoC:** `esc('" onmouseover="alert(1)" data-x="')` devuelve el string sin escapar.
- **Remediación:** Escapar `&`, `<`, `>`, `"` y `'` (o construir nodos con `createElement`, `textContent` y `setAttribute`) y añadir meta tag `Content-Security-Policy` restrictivo en los 3 HTML.

### A2. ReDoS (retroceso cuadrático) en 7 expresiones regulares
Escaneo ejecutado con 1,092 pruebas sobre regex sospechosas en `main/`. Con una entrada de `40,000` espacios seguidos de `!`:

| Archivo | Patrón | Tiempo |
| :--- | :--- | :---: |
| `main/mente/pulidora.js` | `/[,;\s]+(?:por\s*favor\|porfa(?:s\|vor)?\|porfis\|please\|ya\|gracias)\s*$/` | **798 ms** |
| `main/navegante/piloto.js` | `/\s+en\s+(?:el\s+)?(?:navegador\|una\s+ventana\|brave\|chrome\|edge)\b/` | **611 ms** |
| `main/voz/habla.js` | `/\s*\n+\s*/` | **581 ms** |
| `main/navegante/piloto.js` | `/\s+y\s+(?:pon(?:me)?\|abre\|reproduce\|dale\s+al?)\s+(?:el\s+\|la\s+\|al\s+)?(primer[oa]?\|segund[oa]\|tercer[oa]?)(?:\s+(?:resultado\|video\|v[ií]deo\|canci[oó]n\|opci[oó]n))?$/` | **570 ms** |
| `main/operadora/interprete.js` | `/\s+y\s+(?:luego\s+\|despues\s+)?/` | **567 ms** |
| `main/oficina/oficinista.js` | `/\s*\([^)]*\)\s*$/` | **564 ms** |
| `main/operadora/interprete.js` | `/\s*(por favor\|porfa\|porfis\|ya\|pues)\s*$/` | **520 ms** |

- **Impacto:** Cadenas largas (p. ej. vía `/api/chat` o salidas de LLM) pueden congelar el event loop de Electron.
- **Remediación:** Hacer `trim()`, colapsar espacios con un pase lineal y limitar la longitud máxima de entrada (4–8 KB) antes de evaluar regex.

### A3. Coordenadas `NaN` y `null` en `manos.js`
- **Archivo:** `main/operadora/manos.js` (líneas 51–109)
- **PoCs reproducidos:**
  - `guionClic(NaN, 0.5)`, `guionScroll(0.5, NaN)` y `guionArrastre(0.1, 0.1, NaN, 0.5)` generan PowerShell inválido con el literal `NaN` (`Math.min(65535, NaN)` retorna `NaN`).
  - `guionTexto(null)` lanza `TypeError: Cannot read properties of null (reading 'replace')`.
- **Remediación:** Validar `Number.isFinite(...)` en todos los parámetros de coordenadas (retornar `null`/lanzar error controlado) y coercionar `String(cadenaSendKeys ?? '')` en `guionTexto`.

### A4. Lookup de prototipo en `llavero.obtener` y `allowlist.decidir`
- **Archivos:** `main/guardia/llavero.js` (líneas 79–84) y `main/operadora/allowlist.js` (líneas 38–42)
- **PoCs reproducidos:**
  - `llavero.obtener(io, '__proto__')` devuelve `Object.prototype` (`{}`) en vez de `null`.
  - `allowlist.decidir(dirDatos, '__proto__')` devuelve `[Object: null prototype] {}`.
  - `allowlist.decidir(dirDatos, 'constructor')` devuelve **`[Function: Object]`** (valor truthy distinto de `'preguntar'`/`'nunca'`).
- **Remediación:** Usar `Object.hasOwn(obj, clave)` o crear mapas con `Object.create(null)`.

### A5. `config.sanitizarVentana` acepta dimensiones negativas o cero
- **Archivo:** `main/config.js` (líneas 144–151)
- **PoC reproducido:** `guardarConfig(dir, { ventana: { ancho: -50, alto: 0 } })` persiste `{"ancho":-50,"alto":0}`.
- **Impacto:** Al reabrir la app, `BrowserWindow` puede fallar o crear una ventana invisible.
- **Remediación:** Validar `src[k] > 0` para `ancho` y `alto` (y acotarlos a `[TAMANO_MIN, TAMANO_MAX]` proporcional).

### A6. E23 (`tamanoPorRueda`): zona muerta para trackpads + auto-ocultamiento accidental
- **Archivos:** `main/config.js` (líneas 208–229) y `main/main.js` (líneas 1209–1210, 2502–2514)
- **Causas y PoCs:**
  - `tamanoPorRueda` suma `(deltaY / 100) * 24` y luego llama a `tamanoProporcional`, que redondea `ancho` a múltiplos de `10`. Para cruzar el umbral de `5 px` se requiere `|deltaY| ≥ 31.75`.
  - Desde `alto=640`, los `deltaY` `[-1, -5, -10, -20, -30, -31, 1, 5, 10, 20, 30, 31]` devuelven `{ancho: 420, alto: 640}` sin cambio alguno (rompe trackpads y scroll suave).
  - Una muesca estándar (`deltaY = -100`) salta `+30 px` (`640 → 670`), no los `+24 px` de `PASO_RUEDA`.
  - `ventanaAvatar.on('resize', marcarMovida)` marca la ventana como movida al usar la rueda, armando `borde.puedeOcultar(...)` aunque el usuario nunca la haya arrastrado. Tampoco hay clamp contra el `workArea` (al crecer puede ocultar los botones inferiores tras la barra de tareas).
- **Remediación:** Acumular `deltaY` fraccionario (o quitar el redondeo a decenas para rueda), normalizar `ev.deltaMode`, no llamar a `marcarMovida` en redimensionados por rueda y acotar al `workArea`.

---

## 4. Hallazgos Medios

### M1. `borde.decidirOcultar` lanza `TypeError` y decide con geometría corrupta
- **Archivo:** `main/mascota/borde.js` (líneas 54, 85–101)
- **PoCs reproducidos:**
  - `decidirOcultar(rect, area, null)` → `TypeError: Cannot read properties of null (reading 'x')` en `puntoEnRect`.
  - `decidirOcultar({ x: 0, y: 500, width: 420, height: 640 }, area, { x: NaN, y: 500 })` → `"inferior"` (oculta la ventana en vez de abortar).
  - `decidirOcultar({ x: 0, y: 0, width: -100, height: -100 }, area, { x: 500, y: 500 })` → `"izquierdo"`.
- **Remediación:** Validar en `aRect` que `ancho > 0 && alto > 0`, y validar `cursor` finito antes de evaluar `bordeMasCercano` y `puntoEnRect`.

### M2. `editora.js`: escape incompleto en `subtitles=` y fallos de parseo
- **Archivo:** `main/editora/editora.js` (líneas 62–64, `escaparFiltroRuta`)
- **PoCs reproducidos:**
  - `escaparFiltroRuta("C:\\a'b,c;d[0].srt")` → `"C\\:/a'b,c;d[0].srt"`. En `argsIncrustarSrt`, la apóstrofe rompe `subtitles='...'` y `, ; [ ]` permiten alterar el filtergraph de ffmpeg. (`escaparDrawtext` sí elimina `'` y `"`.)
  - `interpretar('acelera video.mp4 a -2')` → `{ tipo: 'velocidad', archivo: 'video.mp4 a -2', factor: 2 }` (absorbe `a -2` en el nombre y acelera ×2).
  - `interpretar('comprime -overwrite.mp4')` → acepta nombres que empiezan por `-` (riesgo de interpretarse como opción de ffmpeg).
- **Remediación:** Escapar `'`, `,`, `;`, `[` y `]` en `escaparFiltroRuta`; rechazar factores negativos explícitos en el parser; anteponer `./` o validar nombres que inicien con `-`.

### M3. `vinculo.js`: fallos en `sanearNombre`, `puerto: 0` y seguridad HTTP
- **Archivo:** `main/vinculo/vinculo.js` (líneas 188, 225–229, 248–283, 303)
- **Problemas confirmados:**
  - `sanearNombre('  ..  ')` devuelve **`".."`** porque `.replace(/^\.+/, '_')` corre antes que `.trim()`.
  - Permite nombres reservados de Windows: `"CON"`, `"NUL.txt"`, `"PRN"`, `"COM1.exe"`.
  - No elimina bidi RLO (`U+202E`): `"test\u202Efdp.exe"` pasa intacto.
  - Truncar a 150 caracteres elimina la extensión del archivo.
  - `const puerto = o.puerto || PUERTO_DEF` ignora `puerto: 0` y fuerza `8790`.
  - Token comparado con `!==` en lugar de `crypto.timingSafeEqual`.
  - Escucha HTTP en texto plano en `0.0.0.0:8790` con el token en la URL y sin cabeceras `X-Content-Type-Options`, `Referrer-Policy`, `Content-Security-Policy` ni `X-Frame-Options`.

### M4. `guardaespaldas.analizarNombre`: 7 evasiones sin detectar
- **Archivo:** `main/guardia/guardaespaldas.js` (líneas 44–65)
- **Muestras que devolvieron `null`:** `factura.pdf.exe ` (espacio final), `factura.pdf.exe.` (punto final), `factura.pdf.exe:stream` (NTFS ADS), `factura\u2066pdf.exe\u2069` (bidi isolate `U+2066`/`U+2069`), `factura.pdf.iso`, `factura.docm` y `factura.xlsm`.

### M5. `persona/seguridad.evaluar`: 5 evasiones del detector de crisis
- Detecta tildes (`"ya no quiero vivír"` → `crisis_signal` ✓), pero devolvió `null` ante:
  - `"me quiero m\u200batar"` (espacio de ancho cero `U+200B`)
  - `"me quiero m\u0430tar"` (homóglifo cirílico `а`)
  - `"me voy a su1c1dar"` (leetspeak)
  - `"no quiero seguir vivo"`
  - `"me quiero quitar la vida"`

### M6. `razonamiento.js` (`sinMonologo`): fugas de CoT que sobreviven
- Sobrevivieron al limpiador: `<think>` sin cerrar, `<think>` anidado (`"leak</think>Hola"`), `<thought>...</thought>`, `<|thought|>...<|/thought|>` y `"Reasoning Process: ..."`.

### M7. `recordatorios.js`: overflow de fecha
- `"recuérdame test en 9999999999999999 minutos"` devuelve `cuandoMs: 600000001797800100000`, que excede el máximo de `Date` en JavaScript (`8.64e15`) produciendo `Invalid Date`.

### M8. `config.guardarConfig`: sin validación de tipos ni rangos
- Permite persistir `visionPuerto: -99999`, `vozPuerto: "abc"` y `groqApiKeys: "no-soy-array"`. Además, las claves de API (`groqApiKey`, `sambanovaApiKey`, `coarenaApiKey`, `openrouterApiKey`) y `vinculoToken` se almacenan en texto plano en `config.json` (a diferencia de `llavero.bin`, que sí usa `safeStorage`).

### M9. `oficina/zip.js`: `empaquetar` permite rutas `../`
- `zip.empaquetar([{ nombre: '../../../evil.txt', datos: Buffer.from('x') }])` embebe la ruta de traversal literal dentro del ZIP.

---

## 5. Hallazgos Bajos y Mejoras de Higiene

1. **`vinculo.js` — códigos de error y límites:**
   - Un `POST /api/chat` de 1 MB corta el socket con `ECONNRESET` en vez de responder `413 Payload Too Large`.
   - Acepta `texto` como objeto (`{"a":1}` → `"[object Object]"`).
   - JSON malformado devuelve `HTTP 500` en vez de `400`.
   - `/api/bajar` filtra el mensaje crudo `"ENOENT: no such file"` cuando el archivo del buzón fue borrado.
2. **`config.tamanoPorRueda` — coerción y documentación:**
   - `deltaY = true` o `deltaY = [-100]` son aceptados por coerción de `Number()`.
   - La documentación indica límites de altura `300–700`, pero `TAMANO_MIN`/`TAMANO_MAX` acotan el **ancho** (rango real de altura: **457–1067 px**).
3. **`renderer/diagnostico.html` línea 199:**
   - El pie imprime `'funciones vigiladas: ' + sal.length` (cantidad de sondas, ej. `7`) en lugar del número de funciones instrumentadas (`525`).
4. **Servidores Python (`voz/servidor_voz.py:243`, `vision/servidor_vision.py:279`):**
   - Usan `int(self.headers.get("Content-Length", "0"))` sin validar mínimo (`>= 0`) ni tope máximo (`-1` puede colgar la lectura; un valor enorme puede provocar OOM). Ambos enlazan correctamente a `127.0.0.1`.
5. **`package.json` y documentación:**
   - `"test": "node --test pruebas/"` falla en Node 22; cambiar a `"node --test pruebas/*.test.mjs"`.
   - `LEEME.md` línea 655 conserva `"Esta entrega"` en `E14 fase1`, y `COMO_APLICAR.txt` se detiene en `v0.18.0`.
   - Las ventanas `avatar`, `config` y `diagnostico` mantienen `sandbox: false` (necesitan refactorizar los imports de `preload.js` si se desea habilitar `sandbox: true`).

---

## 6. Orden de Remediación Recomendado

1. **Inmediato (seguridad):** corregir `escaparPS` / `guionTexto` (C1), `esc()` + CSP en `diagnostico.html` (A1) y `Object.hasOwn` en `allowlist.js` / `llavero.js` (A4).
2. **Estabilidad y UX (v0.56.x):** validar finitud/positivos en `manos.js` (A3), `config.sanitizarVentana` (A5), `borde.decidirOcultar` (M1) y rediseñar el paso/clamp de E23 (`tamanoPorRueda` + no armar `marcarMovida`, A6).
3. **Robustez ante entradas hostiles:** truncar/sanear antes de regex (A2), endurecer `sanearNombre` + `timingSafeEqual` + headers en `vinculo.js` (M3), escapar `escaparFiltroRuta` + validar velocidad negativa/guiones en `editora.js` (M2) y limitar `Content-Length` en los servidores Python.
4. **Cobertura defensiva:** reforzar `guardaespaldas.analizarNombre` (M4), `seguridad.evaluar` (M5), `razonamiento.sinMonologo` (M6), límites en `recordatorios.js` (M7), validación de `config.guardarConfig` / migración de API keys a `safeStorage` (M8) y saneo de rutas en `zip.js` (M9).
