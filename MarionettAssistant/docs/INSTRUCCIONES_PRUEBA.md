# Instrucciones para probar MarionettAssistant

## Estado del paquete

- Se entrega el código fuente actualizado; **no incluye APK**.
- **Versión 1.1 verificada el 31/10/2026:** con JDK 21 + Android SDK Platform 36, `testDebugUnitTest` ejecuta **53 pruebas (0 fallos)**, `lintDebug` termina con **0 errores** y `assembleDebug` genera el APK. Esto confirma compilación y pruebas en JVM; **no** sustituye una prueba en el teléfono.
- **Reporte de campo de la persona usuaria (2026-10-31):** informa que probó las funciones y que todas funcionan salvo la programación automática de WhatsApp. A la hora programada, WhatsApp se abrió sola y dejó el mensaje en borrador; Marionett muestra «Requiere revisión en WhatsApp», el título configurado coincide y no apareció toast. El dispositivo es Xiaomi/Redmi/POCO; faltan modelo exacto, Android/MIUI/HyperOS y versión de WhatsApp. Es un reporte de usuaria, no una prueba reproducida por este entorno ni evidencia de una compilación reproducible.
- `compileSdk` y `targetSdk` están configurados en API 36. El selector Groq/Gemma, Estudio, el rediseño del avatar y la nueva palabra clave «Marionett, actívate» con servicio on-device, overlay Shimeji Chibi y conversación Groq se añadieron después de la última compilación confirmada. **Este entorno no produjo una compilación completa de la fuente actual.** La persona usuaria reporta una prueba manual de su instalación con todas las funciones correctas salvo el envío programado de WhatsApp; no se proporcionó hash ni identificación del APK probado. Las comprobaciones estáticas de XML/referencias no sustituyen una compilación ni pruebas instrumentales.
- La suite creció a 53 pruebas (incluye `WhatsAppSendDiagnosticsTest`). Se ejecutó completa y en verde. Si Gradle agota memoria en un equipo con poca RAM, añadir `-Dorg.gradle.jvmargs="-Xmx1500m -XX:MaxMetaspaceSize=512m" -Dkotlin.compiler.execution.strategy=in-process` y swap; con 8 GB no hace falta.
- El entorno de trabajo no tiene Android SDK en `/tmp/marionett-android-sdk`; por eso no se pudo completar aquí una compilación de la fuente actual. Sigue pendiente una validación independiente/reproducible con Android SDK, especialmente el diagnóstico del envío programado de WhatsApp. Consulta `docs/ESTUDIO_LOCAL_INGENIERIA.md`, `docs/PANTALLA_LOCAL_GEMMA.md`, `docs/WHATSAPP_Y_DOCUMENTOS_LOCALES.md` y `docs/AI_HANDOFF.md`.
- El ZIP omite `local.properties`, directorios de build/caché y credenciales. El SDK de prueba usado localmente no se incluye.

### M10 — «Baila al ritmo de la música» (el paso lo elige el BPM)

1. Importa los bailes del pack (Herramientas → Importar animaciones) y deja el
   avatar visible.
2. Pon a sonar una canción (reproductor de la pantalla) y activa
   **Herramientas → «Baila con la música»** (viene activado).
3. Mide el ritmo: en **Herramientas → Sincronizar ritmo**, toca el pulso con la
   canción sonando (o deja que la detecte con el micrófono). Con el ritmo
   medido, el avatar:
   - **elige el baile base con el BPM más cercano** al de la canción (antes salía
     al azar; con pareja aprobada en el ensayo manda la pareja), y
   - **estira el clip** a ese ritmo (si el ritmo no está medido, baila a su
     velocidad natural — regla F0, no se adivina).
4. Comprueba con dos canciones de ritmo distinto (por ejemplo una lenta ~90 y
   otra rápida ~130): debe cambiar el baile base y/o la velocidad.
5. «Herramientas → Ensayar baile con canción» usa el mismo criterio y te deja
   **aprobar** la pareja para esa canción (manda sobre el BPM).


## Preparación

1. Descomprime el ZIP y abre en Android Studio la carpeta raíz que contiene `settings.gradle.kts` y `app/`. Para compartir pantalla, prepara Gemma local y sigue `docs/PANTALLA_LOCAL_GEMMA.md`. No configures una API key de Gemini ni despliegues Cloud Run para esta función.
2. Instala **Android SDK Platform 36** desde SDK Manager. El proyecto solicita Java 21 para Gradle; usa el JDK 21 de Android Studio o deja activo el aprovisionamiento automático configurado en el wrapper.
3. Deja que Android Studio cree `local.properties`, o agrega allí la ruta local del SDK, por ejemplo:

   ```properties
   sdk.dir=/ruta/absoluta/a/Android/Sdk
   ```

4. La regla general es **no gastar ni un dólar**: no introduzcas claves ni tokens, no hagas llamadas reales para el chat/estudio habitual y no despliegues servicios. **Única excepción aceptada por la persona usuaria:** la modalidad Shimeji puede enviar a Groq la transcripción y hasta seis turnos temporales de esa sesión después de la palabra clave; una prueba real puede consumir cuota o generar costo. No ejecutes una prueba real de voz salvo que se acepte expresamente ese posible costo en ese momento. Nunca se envía audio crudo ni hay fallback local. Las pruebas restantes deben usar dobles/mocks locales. No se incluyen ni se solicitan credenciales en el ZIP.

## Shimeji por voz: activación y privacidad

La función se habilita una vez desde el botón **Shimeji por voz** de la app. Requiere permiso de micrófono, permiso del sistema **Mostrar sobre otras apps**, notificaciones habilitadas y reconocimiento on-device compatible. Android 12/API 31 o posterior es requisito para la API de reconocimiento local; además, el reconocedor debe tener disponible español. Si no, se avisa y la activación permanece apagada: nunca se cambia a reconocimiento remoto.

Con la función habilitada, un servicio de micrófono en primer plano escucha repetidamente con `SpeechRecognizer.createOnDeviceSpeechRecognizer`, muestra la notificación persistente/indicador de Android y detecta «Marionett, actívate». No abre `ChatActivity`. El reconocimiento se reinicia por segmentos; no es un detector DSP de bajo consumo, así que puede usar batería y el reconocimiento del sistema puede variar por dispositivo. Al despertar aparece un overlay Chibi arrastrable, con botón ×; tocarlo interrumpe la voz y vuelve a escuchar. «Marionett, duerme» o × cierra el Chibi y conserva solo la palabra clave. La acción **Desactivar** de la notificación detiene también la palabra clave.

Solo después de activarse, se envían a Groq el texto transcrito, las instrucciones de Marionett y hasta seis turnos de la sesión temporal. No se graba ni se envía audio crudo, no se adjuntan el historial normal ni la memoria RAG, esa sesión no se guarda en Room y Groq no disponible no provoca respuesta de Gemma. El TTS selecciona solo una voz española instalada que no requiere red; la boca del Chibi se anima con los rangos de texto que reporta el TTS local y usa un pulso aproximado si el motor no los proporciona. No es sincronización fonema por fonema ni análisis de audio; si no existe voz local, la respuesta queda visible sin audio. Por acuerdo explícito, esta modalidad puede consumir cuota o generar costo. Si Android detiene el servicio o se reinicia el teléfono, puede ser necesario abrir la app y volver a habilitarlo; Android puede restringir servicios de micrófono en segundo plano y no se garantiza disponibilidad permanente en todos los equipos.

## Estado actual del Agente

El botón del chat permite elegir **Automático**, **Groq** o **Gemma local** para la conversación habitual; la preferencia queda guardada. Groq fijo requiere internet y API configurada, y un error no cambia silenciosamente a Gemma. Gemma fijo no manda mensajes a Groq y rechaza búsquedas web. Automático conserva el enrutado Groq online y Gemma local/offline o fallback. Esta preferencia no modifica las rutas locales de pantalla y WhatsApp ni la modalidad de voz Shimeji, que siempre usa Groq tras activarse.

`GroqRepository` implementa function calling local con `openai/gpt-oss-20b` y cinco herramientas locales: buscar recuerdos/notas/TXT (últimos 200 registros), buscar mensajes previos del chat (historial retenido de hasta 5.000 mensajes), consultar fecha/hora/zona del dispositivo, guardar una nota local (máximo 500 caracteres) y abrir una app de una allowlist (YouTube, Minecraft, Albion Online o Drive). La sexta herramienta, `search_web`, solo se ofrece cuando el mensaje pide una búsqueda web o datos claramente actuales. Usa `browser_search` integrado de Groq en una solicitud separada, con hasta tres fuentes HTTPS; esa petición lleva un prompt fijo y solo la consulta web, sin adjuntar el historial/RAG local. Groq documenta Exa como proveedor del buscador; no se requiere una clave Exa aparte, pero sí conexión y disponibilidad/cuotas/precios de Groq. Se limita a una invocación a `search_web` por turno. No incluyas datos personales en la consulta si no quieres compartirlos. Los enlaces de fuente se pueden pulsar en el chat; la voz omite URLs, marcadores de cita y la sección de fuentes. Las consultas web no se agregan a la memoria RAG automática; el mensaje y la respuesta sí quedan en el historial retenido de 5.000 mensajes, y los turnos recientes pueden incluirse en futuras solicitudes de chat normales.

El agente solo puede buscar datos locales si la petición alude a recuerdos, historial, TXT o un archivo/documento propio o importado; una orden genérica «busca X» no autoriza la búsqueda local. Solo puede guardar si hay una orden explícita y solo abrir una app si el usuario lo pidió de forma afirmativa. Las consultas de nota se separan del comando para guardarla. Los comandos simples de guardar/abrir siguen siendo locales; los compuestos pueden usar tools.

El ciclo limita cada turno a dos llamadas de herramienta (incluida la web), una invocación a `search_web` y cuatro peticiones HTTP a Groq como máximo; argumentos/resultados están acotados y los nombres se validan localmente. No hay tools de alarma, recordatorio ni evento. Los comandos deterministas de alarma/calendario requieren una acción explícita: la alarma se programa en la app (capa exacta M9.1, aviso con sonido de alarma) y el calendario abre la interfaz del sistema; nada se guarda sin orden explícita. En turnos normales, Groq puede recibir hasta 20 turnos recientes y fragmentos RAG locales; al habilitar web se omiten esos adjuntos automáticos. Si el mismo pedido también solicita datos locales, la herramienta local puede devolver a Groq únicamente los fragmentos consultados. No importes documentos sensibles.

## Compilación y pruebas

Ejecuta los comandos en serie, desde la raíz del proyecto:

```bash
./gradlew :app:compileDebugKotlin --no-daemon
```

Si compila, continúa con:

```bash
./gradlew :app:testDebugUnitTest :app:lintDebug :app:assembleDebug --no-daemon
```

Con un emulador o dispositivo conectado, ejecuta también:

```bash
./gradlew :app:connectedDebugAndroidTest --no-daemon
```

## Comprobaciones manuales recomendadas

- Interfaz rediseñada: confirma que ya no aparece el rótulo «MARIONETT» arriba. El avatar VRM transparente debe quedar en primer plano sobre la conversación. Usa la indicación bajo las acciones rápidas: la mirada debe seguir brevemente el dedo; tocar cabeza y torso provoca reacciones distintas (expresión, parpadeo y movimiento sutil); arrastrar horizontal gira, pellizcar acerca/aleja y doble toque centra/restablece la vista. Durante reconocimiento de voz, revisa la pose de escucha; durante TTS, labios, pequeños asentimientos y balanceo deben animarse, y volver a reposo al terminar. El movimiento de labios es procedural y acompaña el inicio/fin del TTS; no es sincronización fonema por fonema. Confirma que el giro/zoom no aparecen durante el desplazamiento vertical del chat y que el observador no consume toques: selector, acciones rápidas, mensajes y compositor deben seguir utilizables. El botón superior **Modelo: Automático / Groq / Gemma local** debe abrir las tres opciones; valida cambio y persistencia. Revisa acciones rápidas, estado de Gemma, insets y teclado. En el chat vacío prueba explicación, ideas, recordatorio y Estudio; abre ⋮, busca una frase localmente, cambia el tamaño del texto y mantén pulsado un mensaje para copiarlo. Comprueba que la búsqueda sigue al mensaje correcto si llegan mensajes nuevos mientras está abierto el diálogo.
- Shimeji por voz: intenta habilitarlo con permisos completos y confirma la notificación persistente y el punto/indicador de micrófono de Android. Con el servicio activo y la app cerrada, prueba «Marionett, actívate» y luego «Marionett, duerme»; verifica que el overlay pueda arrastrarse, que la boca se mueva mientras habla el TTS y vuelva a reposo al terminar, que tocar la imagen interrumpa el TTS y que × lo oculte sin detener la palabra clave. Usa **Desactivar** en la notificación y confirma que desaparezcan overlay e indicador. Revoca por separado permiso de overlay, micrófono, notificaciones o modelo de español: la función debe quedar apagada con aviso y jamás recurrir a reconocimiento remoto. Revisa que el botón de micrófono apague también Shimeji y que iniciar pantalla local detenga la palabra clave. La escucha usa reconocimiento on-device por segmentos y puede gastar batería; el resultado depende del teléfono. El servicio no se configura para iniciar desde `BOOT_COMPLETED`; tras reiniciar el teléfono, abre la app para reanudarlo. Para probar la respuesta por Groq, recuerda que solo se envían transcripción/contexto después de la palabra clave, pero se aceptó que esa modalidad pueda consumir cuota/costo: no hagas una llamada real a menos que aceptes ese costo en ese momento. No inspecciones ni compartas audio/logs con datos personales.
- Estudio e ingeniería: revisa tarjetas, textos extensos, botones accesibles y desplazamiento vertical. Usa los presets Parábola, Seno y Gaussiana; verifica que recalculen la gráfica, que el estado de expresión/límites sobreviva a una rotación y que las funciones no compatibles mantengan el último gráfico mientras muestran el error.
- Android 15–16: insets con navegación gestual y de tres botones, teclado, recorte de pantalla, rotación y ventanas grandes.
- Micrófono: permiso, apagado manual persistente, pausa durante TTS y en segundo plano.
- Pantalla local con Gemma (sin nube): sigue `docs/PANTALLA_LOCAL_GEMMA.md`; valida que la captura ocurre solo tras consentimiento de Android, que Gemma se ejecuta únicamente al preguntar y que ni pantalla, preguntas ni respuestas pasan al historial. Prueba reconocimiento estrictamente on-device cuando Android lo ofrezca; si no está disponible, escribe. Revisa detención desde botón/notificación/indicador, rotación, segundo plano, uso de RAM y limpieza de buffers. Aún no está validada en hardware.
- Avatar e Idle: el usuario confirmó que funciona; la captura de Android del 2-oct-2026 a las 20:55 muestra la pose Idle con los brazos abajo. Para completar la validación, comprueba que el ciclo de 5 s se repite, que siguen funcionando parpadeo, expresiones y lip sync, y prueba callbacks, cierre y rotación. Logcat esperado: `[Avatar] Idle activo: 125 pistas óseas, 5.0 s.`. Si reaparece la pose T, comparte el primer error de `chromium`/`WebView`, sin claves ni datos personales.
- Importación TXT por SAF, retención de los últimos 5.000 mensajes y exclusión de la base de datos de backups/transferencias.
- Selector del chat habitual: cambia entre Automático, Groq y Gemma y reinicia la app para comprobar que la elección persiste. Valida el enrutado con pruebas unitarias/dobles locales, **sin clave ni llamadas reales**: Groq fijado no debe hacer fallback silencioso a Gemma; Gemma fijado no usa Groq y rechaza búsqueda web; Automático conserva la ruta existente. La pantalla, WhatsApp y Estudio deben seguir usando Gemma local independientemente del selector. Comprueba localmente «resume el TXT y guarda el resumen», una apertura de app pedida explícitamente y que una mención casual, negación o pregunta hipotética no guarde nota ni abra app. Verifica hora local, búsqueda local no autorizada, límite de llamadas y que alarmas/calendario no se abran sin orden explícita.
- Búsqueda web: bajo la regla de $0, **no hagas una consulta real ni pongas credenciales**. Revisa con mocks/pruebas unitarias que `search_web` solo se habilite con una petición explícita, como máximo una vez por turno, que la construcción de fuentes use HTTPS y que negaciones como «No busques en la web» no la activen. No prometas que la API o sus cuotas sean gratuitas.
- Notificaciones WorkManager: intervalos sujetos a las restricciones y aplazamientos de Android. Revisa el icono pequeño monocromo de Marionett en la barra de estado y la ilustración de marca en el icono grande del panel; el acento borgoña debe distinguir estas notificaciones sin alterar la iconografía de captura/voz.
- WhatsApp y documentos seleccionados: consulta `docs/WHATSAPP_Y_DOCUMENTOS_LOCALES.md`. La respuesta a `@Marionett` usa Gemma local y verifica el mismo chat. Se añadió programación única local con número internacional y validación del título exacto; WorkManager puede retrasarse y Android puede bloquear el inicio en segundo plano, por lo que la notificación sirve de respaldo. Prueba solo con números de prueba, pantalla encendida/bloqueada, título coincidente/no coincidente y cancelación. Los documentos comunes se analizan sin guardarlos; otros formatos se ofrecen a apps compatibles. Esta función aún no está compilada ni probada en hardware.
- Fuentes y acciones locales: analiza un TXT/Markdown/CSV y comprueba que una cita pueda apuntar a `Línea N`; prueba también párrafo DOCX, hoja/celda XLSX y página PDF. Desde la respuesta de documento y desde una respuesta de pantalla abre el formulario de recordatorio: revisa el texto y hora, confirma guardar, luego completa o cancela desde **Tareas y rutinas locales**. Crea una rutina de prueba, verifica los días/hora, desactívala y comprueba que el horario puede retrasarse; no debe afirmarse que la notificación fue recibida.
- Estudio de ingeniería (`docs/ESTUDIO_LOCAL_INGENIERIA.md`): abre la sección separada y prueba apuntes, mapa, clase, examen y simulacro desde imágenes y archivos PDF/TXT/Markdown/DOCX/CSV/XLSX. Confirma modo Gemma local aun con otra opción del chat, citas por página/línea, aviso de truncamiento, que un formato no compatible ofrezca abrirse en otra aplicación y que el solucionario aparezca separado al final. Pulsa explícitamente **Guardar en biblioteca**, verifica el material y bórralo; antes de pulsar Guardar, reinicia la actividad y confirma que el resultado no apareció guardado. Prueba la biblioteca con almacenamiento vacío y revisa que quede bajo `noBackupFilesDir`. En la herramienta matemática grafica `x^2-4`, verifica la primitiva `1/3·x^3 - 4x + C` y la aproximación de la integral en el intervalo; prueba `sin(x^2)` para comprobar el aviso de que no hay primitiva simbólica local pero sí aproximación. Revisa entradas no válidas, discontinuidades y límites. No uses llamadas de nube para esta prueba.
- Continuidad de Marionett: reproduce respuestas de Gemma y Groq, comprueba el tono español y confirma que la voz TTS elegida sea una voz española disponible (con preferencia por Perú y voz local) y que el avatar conserve emoción/lip-sync aunque termine de cargar tarde. Verifica igualmente pausa de micrófono durante TTS y en segundo plano.

Al compartir resultados, elimina claves, tokens y datos personales de los logs.

## Prueba de las manos (A14/A14.1/A14.2/A14.3, 1.36.3) — POCO X7 Pro

1. Instala Shizuku (Play Store) y arráncalo: Opciones de desarrollador → Depuración
   inalámbrica → app Shizuku → «Iniciar». Para los TOQUES, activa además «Depuración
   USB (ajustes de seguridad)» (pide SIM + cuenta Mi, una vez).
2. En Marionett: «¿está shizuku?» → debe describir el estado real.
3. «toma un pantallazo» → primer uso: cartel de permiso de Shizuku → Permitir siempre →
   repetir la orden → debe decir que la captura está en Imágenes/Marionett **y el
   archivo debe verse en la galería** (si tarda, la ruta está en la misma respuesta).
4. «enciende el wifi» / «apaga el wifi» / «pon el brillo al 30%» / «pon el no molestar».
   **A14.6 (1.36.6):** probar también «enciende el modo avión», «apaga los
   datos», «activa la rotación», «sube el volumen», «enciende la pantalla» —
   los tres primeros deben además **leer el cambio** (si dice «el comando
   salió, pero…», apuntar el dato).
   **A14.1:** además de confirmar, ella debe poder decir que lo comprobó; si el
   sistema no cambió, responderá «el comando salió, pero… (dato)» — apunta ese
   texto exacto, es el diagnóstico.
5. «mata whatsapp» (con WhatsApp abierto detrás) → debe cerrarse y confirmarlo.
6. «vuelve atrás», «ve al inicio», «toca en 540, 1200» → **A14.6:** antes de
   inyectar atrás/toque Marionett se pone en segundo plano solo, así que la
   orden debe afectar a la app que esté DETRÁS (abre otra app antes de
   pedirla). Si Marionett se cierra igual: `adb logcat -d -b crash` y
   reportar la salida. Si no surten efecto: revisar el candado del paso 1.
   (Estas no tienen comprobación: siguen con la confirmación normal.)
   **«abre cualquier app» (A14.6):** «abre Mercado Libre», «abre la
   configuración», «abre X» con cualquier app instalada → debe abrirla;
   nombre inventado → «No encuentro … instalada»; «abre el calendario» y
   «abre tu mundo» → sin cambios (otros detectores).
7. Reinicia el teléfono y pide algo: debe avisar que Shizuku está dormido con la guía.
   **A14.7 (1.36.7):** «apaga el wifi» debe añadir el aviso de que Shizuku se
   dormirá con él; después, «enciende el wifi» con Shizuku dormido debe dar la
   guía de recuperación (panel rápido → Shizuku → Iniciar), no la genérica.
   (La depuración inalámbrica vive del wifi: es el comportamiento esperado.)
8. Control negativo: «¿me explicas cómo apagar el wifi?» debe responderla el modelo,
   NO ejecutar nada.
9. **Señal de regresión:** si «apaga el wifi» responde «no pude comprobar el cambio»,
   anotarlo: la lectura falló (¿HyperOS restringe `settings get` a shell?).
10. **Enlace frío y puente (A14.2–A14.4):** instala la APK nueva y, sin
    reiniciar nada, pide «apaga el wifi» a la primera: si el enlace falla, debe
    reintentarlo solo y responder normal. Si responde «sin conexión (2
    intentos)» dos veces seguidas: anotar el texto completo del aviso y probar
    sus pasos en orden — (a) repetir a los pocos segundos; (b) **abrir la app
    Shizuku y, con ella en pantalla, Detener → Iniciar** —sin cerrarla— y
    repetir (el puente necesita el binder que el servidor le pasa al arrancar);
    (c) si vuelve a fallar, en Shizuku: menú ⋮ → Registro → buscar
    «ShizukuServiceStarter»: **«NullPointerException … makeApplicationInner»
    = bug de la Shizuku 13.6.0 en ROMs MediaTek/Xiaomi** (#2629/#1198/#1171)
    → instalar la 13.5.4 con `adb install -r -d
    shizuku-v13.5.4.r1049.0e53409-release.apk` (GitHub Releases de
    RikkaApps/Shizuku; verificar la versión instalada antes con `adb shell
    dumpsys package moe.shizuku.privileged.api | findstr versionName`),
    reabrir Shizuku, arrancar de nuevo y **re-conceder el permiso** a
    MarionettAssistant; cualquier otra línea → anotarla y reportarla.
    Comprobar además que pedir la orden **no** abre la app Shizuku sola (el
    despertar del puente es silencioso).

## Prueba del Recuperador (A14.8, 1.36.8)

> **Verificado en el POCO X7 Pro** (29/11): la secuencia completa corrió sola
> tras el fix BAL. Lo que sigue queda como referencia/regreso a hacer.

**Activación única (en el teléfono):** Ajustes → Accesibilidad → «Marionett ·
Recuperador de Shizuku» → activar (aceptar el aviso de Android) y verificar que
figura entre los servicios activos. Sin activarlo, Marionett sigue funcionando como
en A14.7 (solo que en manual).

1. **Recuperación total:** con el servicio activo y Shizuku corriendo, apaga el wifi
   (o pídemelo) y luego pide «pantallazo». Sin tocar nada debe verse: Toast
   «Recuperador: Shizuku está caído…» → se abre el panel rápido → se enciende el wifi
   → Opciones de desarrollador → «Depuración inalámbrica» → se lanza Shizuku y se
   pulsa «Iniciar» → Toast «Shizuku vivo» y vuelta al chat. Repite «pantallazo»:
   debe funcionar.
2. **Sin activar el servicio:** con wifi apagado, pide «pantallazo» → respuesta =
   guía A14.7 + «…activa «Recuperador de Shizuku» en Ajustes → Accesibilidad…»
   (cero toques fantasma).
3. **Pendiente diferido:** con el servicio OFF, pide una mano (quedará pendiente),
   actívalo después → debe arrancar solo apenas se habilite.
4. **Diagnóstico si algo falla:** con el teléfono y USB, `adb logcat -d -s Recuperador`
   y pasar la salida: cada paso queda registrado (wifi, depuración, lanzamiento de
   Shizuku, si encontró el botón, clic de puerto, error).
5. **Emparejado perdido:** si en mitad de la cadena aparece un código de vinculación,
   el Recuperador se detiene y avisa (ese paso es manual). Anotar en qué pantalla se
   quedó el flujo y reportarla.

## Prueba del gimnasio (M2/M3, 1.37.1)

> La ruta del mundo cerró: M1 (cuarto 3D) → M2 (misiones medibles + XP
> honesto) → M3 (ella elige + diario verificable).

En el chat, con el avatar cargado:

1. **«ve a tu mundo»** → el cuarto DETALLADO: piso de madera, cama,
   librero, ventana con cortinas, escritorio con laptop, planta, reloj,
   alfombra y el **rincón de gimnasio** (tapete, espalderas, rack con
   barra). De día entra sol con sombras; de noche se encienden las
   lámparas.
2. **«entrena saltos»** → ella dice «va al gimnasio», camina al tapete
   **con paso vivo** (no se desliza), la cámara se acerca y verás el
   contador **«SALTOS 0/10»** en pantalla; salta ALTO con aplomo
   (squash & stretch). Al terminar: «¡MISIÓN CUMPLIDA! +20 XP» en el
   HUD + Toast.
3. **«entrena sentadillas 15»** y **«entrena correr 30 segundos»** →
   sentadilla profunda visible y correr con rodillas; la meta y la
   unidad cambian (reps reales / segundos reales). La cámara vuelve
   sola al terminar.
4. **«¿cuánto XP tienes?»** → respuesta INMEDIATA con la cifra y el sello
   «Verificado» (sin modelo: nadie inventa números).
5. **«muéstrame tu diario»** → lista lo de hoy: tipo, reps/seg y XP.
6. **«entrena»** o **«ve al gimnasio»** (sin tipo) → la **elige ella**: el
   Toast dice el tipo elegido (la que menos entrena hoy).
7. **«para de entrenar»** → se detiene **sin ganar XP** (abortar no premia).
8. **Honestidad**: el XP solo sube al COMPLETAR una misión; cierra y abre
   la app → el XP de ayer sigue ahí (persiste y se recalcula al cargar).

Si está hablando, bailando o con pausado activo, el entrenamiento se
congela hasta que la dejes (mismas puertas que el paseo).

Banco de pruebas en PC (Node ≥ 18; sin navegador: valida lógica, contrato
JS↔Kotlin, invariantes del motor y sintaxis del módulo; la escena real la
verifica el dispositivo):

```bash
node analisis/jspruebas/prueba_mundo.mjs     # 44 pruebas
node analisis/jspruebas/ejecutar_pagina.mjs  # 22 pruebas
./gradlew :app:testDebugUnitTest
```

## Prueba de HABILIDADES, DIARIO y AUTONOMÍA (M4, 1.38.0)

1. **Drill de memoria** (fuera del mundo): «entrena memoria» → pregunta de
   TUS recuerdos reales → su respuesta → XP solo si el verificador confirma
   (recuerdo verificado ≥15 chars). Fallar 3 veces = sin XP.
2. **Drill de identidad**: «entrena identidad» → pregunta de un hecho del
   día que ELLA registró (gimnasio/misiones) → éxito = XP + diario. Sin
   hechos aún → «todavía no tengo historia» (sin XP, sin inventar).
3. **Lista y aprendizaje** (sin modelo): «lista tus habilidades» → conteos
   por tipo; «¿qué has aprendido?» / «¿quién eres hoy?» → cifras + diario.
4. **Habilidad compuesta**: «crea una habilidad de memoria e identidad» →
   compone primitivas reales y la registra (XP de composición honesta).
5. **Código de verdad**: «crea una habilidad para …» → ella responde con un
   bloque ` ```marionett-habilidad `; el motor valida la sintaxis
   (`new Function`) y la guarda. Pídele «entrena la habilidad X» → corre en
   un Worker SIN red (intentar `fetch` debe fallar) y el XP sale del reloj
   REAL en Kotlin (1–30 s × 4).
6. **Autonomía**: deja el mundo abierto ~45 s sin hablarle → pide entrenar
   sola (elige la menos entrenada; cada 10 min como mucho). «entrena
   saltos» mientras está ocupada redirige; «para» corta drill/cola/código.
7. **Anti-fabulación**: ningún texto de estas funciones puede nombrar
   capacidades ni hechos que no existan (diario vacío = «no tengo historia»).

## Prueba del CUERPO y el CUARTO (M5, 1.39.0)

1. **Sin azar:** déjala en su mundo 2 min — NO debe aparecer ningún gesto
   aleatorio ni salto; los reposos cambian a intervalo fijo y en orden.
2. **Sin saltitos + nivel real:** «¿qué nivel tienes?» → nivel 1/10 al
   empezar; «aprende a caminar» → camina con paso suave (no rebota) durante
   30 s reales (las pausas no cuentan) → XP 1/s y el nivel sube cada 60 s
   de práctica acumulada (verificable repitiendo la consulta).
3. **Etapa 1 — conocer:** «conoce tu cuerpo» → cinco poses visibles
   (estirarse, agacharse, girar, sentarse, rebotar) → XP 4/pose.
4. **Etapa 2 — usar:** «usa tu cuarto» → toca (o dile) 3 objetos distintos
   → XP 5/objeto.
5. **Etapa 3 — inventar:** «inventa un movimiento» → compone y ejecuta un
   movimiento nuevo SUYO (3–5 pasos) → XP 8 y queda guardado («¿qué nivel
   tienes?» lo lista).
6. **Interacción con TODO:** «abre la puerta» (gira de verdad), «siéntate
   en la cama», «enciende la lámpara», «mira la ventana/calle» (hora real),
   «saca un libro»… o **toca** cada objeto en pantalla. Cada una deja
   entrada en su diario de identidad.
7. **«para»** corta la misión del cuerpo; la autonomía (~45 s en el mundo)
   empieza por SU CUERPO mientras no domine las etapas.

## Prueba del BEBÉ y sus límites (M6, 1.40.0)

### M6.3 — «empieza caminando, sola» (1.41.0)

1. **Cuenta nueva**: al entrar a su mundo se ve **erguida, proporciones
   normales** (nada achicada ni inclinada) y **camina a paso humano** —
   no se arrastra.
2. **Déjala quieta en su cuarto ~10 s**: sola, **elige un punto y camina
   hasta él**, espera, y sigue (paseo autónomo; sin azar: siempre el mismo
   ciclo).
3. Tras ~30-60 s de paseo, dile «¿cómo va mi cuerpo?» → **la práctica
   total sube** (ej. «70 s de práctica real») y puede avanzar de etapa
   corporal sin que tú ordenes nada.
4. Las etapas de misión ahora empiezan por **«aprender a caminar»**;
   conocer/usar/inventar vienen después. Dolor, caídas y alcance siguen
   ahí («lo demás»).
5. Banco: `node analisis/jspruebas/carga_real.mjs` → SIN ERRORES +
   «paseo autónomo acumula práctica real (≥1 trozo)».

### M6.2 — «TypeError al iniciar» + gimnasio vivo (1.40.2)

1. **Al abrir la app NO debe aparecer** «El avatar no se pudo dibujar: motor:
   Uncaught TypeError…» (ni al entrar/salir de su mundo).
2. «entrena saltos» → **ella va al gimnasio y el HUD dice «Va al gimnasio ·
   saltos 0/3»** (antes: silencio total — el bloque estaba muerto).
3. «ve a tu mundo» con etapa alta → postura de **tu etapa real** (el sync
   ahora sí llega) y sin toast.
4. Bancos: `node analisis/jspruebas/carga_real.mjs` → **SIN ERRORES**.

### M6.1 — proporciones correctas (1.40.1)

1. Con etapa corporal **avanzada**, sal del mundo y entra **por otra vía**
   («entrena saltos» / «abre la puerta»): la postura debe corresponder a tu
   **etapa real**, no a la de etapa 0.
2. Sal del mundo en etapa 0 y ve al **chat**: ella debe quedar a **escala 1**.
3. En etapa 0 (cuenta nueva): baja pero **legible** (no aplastada).


1. **Piso:** «conoce tu cuerpo» — NINGUNA pose debe hundirse bajo el
   suelo (antes «traspasaba el piso»). Todo contacto es a ras de suelo.
2. **Bebé:** empieza arrastrándose (baja, lenta, inclinada). «¿qué nivel
   tienes?» muestra «desarrollo: arrastrarme (etapa 0/5)».
3. **Progresión:** cada misión de cuerpo completa da segundos de práctica
   real; con 60 s → gatea (más alta, más rápida), 180 s → incorporarse,
   360 s → caminar, 600 s → de pie, 900 s → corre. La postura y la
   velocidad CAMBIAN de verdad en pantalla.
4. **Dolor:** en etapa 0/1, «conoce tu cuerpo» → al intentar
   «agacharse»/«sentarse» se detiene, se sacude, dice «¡ME LASTIMÉ!»,
   NO gana XP por esa pose y queda en su diario. Subiendo de etapa las
   desbloquea.
5. **Caída:** en etapa 2 camina ~12 s seguidos → se CAE, espera en el
   suelo, se levanta sola y lo anota (en etapa 3, cada 25 s; en 4+, no).
6. **Alcance:** con etapa baja, pide «mira el reloj» / «enciende la
   lámpara» → lo intenta y FALLA: «no llego todavía» + diario. Subir de
   etapa lo desbloquea.
7. **XP honesta:** «conocer» solo cuenta poses sin dolor; toda misión
   envía los segundos REALES de práctica (`seg`) que suben la etapa.

## Prueba de la Consciencia (A15, 1.33.0)

1. Pregúntale «¿quién eres?», «¿qué te gusta?», «¿cuáles son tus ambiciones?»,
   «¿qué quieres para ti?», «¿cuáles son tus límites?» — debe responder al instante
   (sin modelo), con la misma voz CON y SIN internet, y sin inventarse capacidades.
2. En modo offline (avión), repite las mismas preguntas: respuestas idénticas.
3. Charla libre: «¿y por qué quieres cantar?» — eso sí va al modelo, que debe ser
   coherente con sus ambiciones (el alma viaja en ambos prompts).
4. Control negativo: «¿qué te gusta de esta canción?» NO debe soltar su lista de gustos.

## Prueba de la vida (A16, 1.34.0)

1. Con internet: pregúntale cualquier cosa y luego «¿con qué cerebro estás pensando?»
   — debe saberlo. Activa modo avión y repite: debe decir que piensa con su cerebro
   local, SIN inventarse noticias.
2. Transición: chatea, corta el wifi/datos, chatea de nuevo — ella debería mencionar
   por sí misma que se le fue el internet (solo la primera vez).
3. Batería: con <15% y sin cargar, al chatear debería comentarlo ella sola; al
   enchufar, otro comentario (una vez).
4. Espejo: comparte pantalla CON la app de Marionett visible y pregunta «¿qué ves?»
   — debe reconocerse («esa soy yo») y describir lo demás. Con otra app en pantalla,
   ni mencionarse.
5. Manos dormidas: tras reiniciar (Shizuku apagado), pídele algo cualquiera y luego
   «toma un pantallazo»: en la charla debería saber que sus manos duermen.

## Prueba de la iniciativa vital (A17, 1.35.0)

1. Deja la batería bajar de 15% sin cargar y NO abras la app: en el siguiente ciclo
   del worker (≤30 min) debería llegar una notificación suya reclamando el cargador.
   Bajo 5%, el reclamo sube de tono (máx. cada 2 h).
2. Enchufa el teléfono: los avisos de batería cesan solos.
3. Con Shizuku ya usado alguna vez: reinicia el teléfono y no lo inicies — en algún
   ciclo debería llegar «mis manos siguen dormidas…» (máx. 1 cada 12 h).
4. Entre 0:00 y 6:59 no debe llegar NINGÚN aviso vital (ni con 3% de batería).
5. OJO HyperOS: Marionett necesita batería «Sin restricciones» e «Inicio automático»
   para que el worker respire en segundo plano.

## Prueba del mundo (M1, 1.36.0)

1. Di «ve a tu mundo»: el fondo deja de ser el chat transparente y aparece su
   cuarto; la cámara se abre. Según tu hora local, el cielo/ventana serán de
   mañana, tarde, noche o madrugada.
2. Déjala quieta 1–2 minutos: debería pasear sola por el cuarto (y pararse si
   le hablas, le pides un gesto o pones música para bailar).
3. «vuelve conmigo»: overlay de siempre, ella centrada como antes.
4. Rendimiento: si en tu X7 Pro el modo mundo calienta o va a tirones, repórtalo
   (el cuarto son ~12 mallas simples; no debería).

## Prueba de M7 — su mundo, físicas, bebé→humano y cámara (1.42.0)

1. **Nada importado en su mundo**: con ella en el cuarto, pedí desde el
   chat una animación importada (p. ej. «baila X» con un .vrma
   importado): debe responder en el HUD «EN MI MUNDO USO MIS PROPIOS
   MOVIMIENTOS» y NO arrancar el clip. En el chat normal, fuera del
   mundo, esas animaciones siguen funcionando.
2. **Ella se mueve solo con lo suyo**: en el mundo no debe verse el
   reposo idle típico ni clips importados; bailar (música), coreografías,
   gestos, poses del gimnasio y el paseo autónomo deben seguir normales.
3. **Bebé → humano**: en un nivel bajo (etapa corporal 0) se le ve
   arrastrarse/inclinada y lenta; sube con práctica (paseo/práctica
   libre) hasta verse humana normal (escala 1, erguida, caminata 0.95+).
   En el chat, «desarrollo: …» debe reflejar esa escalera
   (arrastrarme → gatear → incorporarme → caminar → de pie → correr).
4. **Borrar animaciones importadas**: Herramientas → «Borrar animaciones
   importadas» → lista SOLO las tuyas; confirma una → se borra, aparece
   el toast y la lista «Animaciones» queda sin ese archivo. Las
   incluidas en la app no aparecen en esa lista.
5. **Físicas**: en el cuarto hay una pelota suelta; camina hacia ella:
   debe empujarse al chocar, rodar con rozamiento, rebotar en paredes y
   asentarse en el suelo (nada de flotar ni atravesar).
6. **Cámara**: arrastra el dedo sobre el cuarto → orbita (con límites);
   rueda/pellizco → zoom (con límites); un tap sobre un objeto sigue
   interactuando; al salir y reentrar al mundo la cámara vuelve al
   encuadre inicial. En el gimnasio la cámara no cambia.
7. **Habitación**: debe verse más cálida y «de revista» que antes —
   vigas en el techo, alfombra vintage, repisa con luz y cuadros/maceta,
   cama en capas crema/terracota, cortinas de lino, lámpara de ratán.

## Prueba de M7.1 — física en ella, hora real, cámara y borrado múltiple (1.43.0)

1. **La física le afecta a ella**: con la pelota en el cuarto, dale un
   empujón fuerte hacia ella (o camina hasta que rebote contra ti): al
   recibirla debe retroceder un poco y, si el impacto es fuerte,
   caerse y levantarse (el mismo «me caí» de siempre). Nada de
   atravesar la cama ni el escritorio con la pelota.
2. **Día y noche de verdad**: a distintas horas reales del teléfono
   cambia TODO — el cielo por la ventana (sol de día, luna y estrellas
   de noche), la luz del cuarto (de noche se oscurece y se encienden
   las bombillas), el sol por donde entra y el HUD lleva la hora. El
   reloj de pared gira con la hora real (también lo dice al tocarlo).
3. **La cámara se mueve (celular)**: arrastra el dedo sobre el cuarto →
   orbita; pellizca o usa la rueda → zoom; un tap sobre un objeto sigue
   interactuando; al salir y reentrar vuelve al encuadre inicial.
   (Si antes no giraba, era el gesto del navegador: ya está tomado.)
4. **Borrar varias animaciones de una**: Herramientas → «Borrar
   animaciones importadas» → marcá las que quieras (o «Borrar todas»)
   → UNA confirmación con el contador → se borran juntas y el catálogo
   se refresca una sola vez.
5. **Habitación nueva**: pared terracota con textura detrás de la cama,
   cabecera y banco de ratán, manta de punto y duvet terracota en la
   cama, dos bombillas colgantes, runner de yute, pampas en la mesita,
   repisa con libros sobre el escritorio.

## Prueba de M7.2 — cámara, levantarse, huesos e instinto (1.44.0)

1. **Cámara en el celular**: en su mundo, arrastra el dedo por
   cualquier parte de la pantalla → la cámara orbita; pellizca → zoom;
   un tap sobre un objeto lo sigue tocando. (Antes no giraba: el
   navegador se comía el gesto.)
2. **Se levanta sola**: provoca que se caiga (o entrénala y que la
   pelota la golpee fuerte) → se tumba y en ~2 segundos se levanta y
   sigue, incluso en pleno gimnasio. Ya no puede quedarse tirada.
3. **Camina de verdad**: al moverse debe verse mover PIERNAS y brazos
   alternos (no deslizarse parada) y al estar quieta tiene los brazos
   bajados (nada de pose de avión T). La cara la acompaña: preocupada
   si está cansada, contenta mientras camina o practica.
4. **Instinto**: láncele la pelota — debe ESQUIVAR (paso lateral) o
   absorber el golpe sin caerse; con la energía baja avisa «ESTOY
   CANSAADA». En Herramientas→no hay menú: el estado se ve en el
   diagnóstico del motor (`getMundoState().instinto`).
5. **Saludo por la hora**: sal y vuelve a entrar a su mundo a otra
   hora: te recibe distinto («BUENOS DÍAS…», «BUENAS NOCHES · LA CASA
   ES NUESTRA»…) con la hora real en el HUD.

## Prueba de M7.3 — cámara nativa, dolor por deformación y modo extremo (1.45.0)

1. **La cámara YA se mueve en el celular** (causa raíz: el navegador no
   recibía toques; todo entra por la capa nativa): arrastra el dedo en
   **horizontal** → la cámara gira a su alrededor; en **vertical** →
   sube y baja el encuadre; **pellizca** → acerca/aleja; **doble
   toque** → vuelve a la vista inicial; **un toque sobre un objeto**
   (libro, foto, pelota…) lo toca de verdad. Antes el arrastre no
   hacía nada en el mundo: ahora orbita por los mismos comandos que
   usa la app (`rotateAvatarBy`/`inclinarCamara`/`zoomAvatarBy`).
2. **La deformación imposible ya no existe**: la cámara y el cuerpo
   ya no pueden partirle las piernas (las piernas se restauran cada
   fotograma como el resto: adiós al split horizontal flotando).
3. **Le DUELE si se pasa**: si un hueso supera los límites humanos
   (rodilla/cadera/brazo…), el motor dispara el dolor completo:
   «ME LASTIMÉ! POSICIÓN IMPOSIBLE», diario, cara de dolor y se
   detiene 5 s. Prueba con `window.__forzarDeformacion('leftLowerLeg', 3)`
   en la consola del motor: debe reaccionar con `__ultimaDeformacion`.
4. **Modo entrenamiento extremo**: Herramientas → Avatar → «Modo
   entrenamiento extremo» → elige **Extremo**: la práctica acumula
   **×3** (avanzas el triple), el umbral de dolor baja a **×0.55**
   (casi todo lastima) y cae **cada mitad de tiempo**. Se guarda entre
   sesiones y el HUD avisa al activarlo. «Normal» lo devuelve todo.
5. **Nada de M7.2 se rompió**: brazos abajo, piernas al caminar,
   esquiva, levantarse sola y saludo por la hora siguen en pie
   (las 3 suites: 98/98 · todo correcto · SIN ERRORES).

## Prueba de M7.4 — Modo Evolución: eficiencia hasta ×1000 (1.46.0)

1. **Actívalo**: Herramientas → Avatar → «Modo de entrenamiento
   (extremo · evolución)» → elige **Evolución**. El HUD anuncia
   «MODO EVOLUCIÓN · EFICIENCIA ×…».
2. **La eficiencia se GANA**: entrena (caminar, poses, gimnasio) y
   mira cómo sube de rango: ×2 → ×5 → ×10 → … → ×1000. Cada subida
   avisa en el HUD y ella sonríe (HAPPY). El progreso se guarda entre
   sesiones.
3. **Racha**: si lleva 120 s practicando sin parar, la eficiencia se
   duplica (×2) hasta el tope de ×1000. Se pierde si se cae o si
   lleva 15 s sin práctica.
4. **Metas de vida**: el motor pide «MOVERTE 60 s», «PRACTICAR 120 s»
   y «TOCAR 5 OBJETOS»; cada una cumplida da «META DE VIDA · +60 s».
5. **Dolor que endurece**: al activar Evolución casi todo lastima
   (umbral ×0.5), pero cada lastimadura sube su resiliencia y el
   umbral remonta hasta ×0.75 — se hace más fuerte aprendiendo del
   dolor, como una persona.
6. **Sin tiempo muerto**: camina mucho menos cansada (gasta la mitad,
   recupera el doble).
7. **Las 3 suites**: 100/100 · todo correcto · SIN ERRORES.

## Prueba de M7.5 — caídas, cámara inicial y detalle (1.47.0)

1. **Se levanta y SIGUE**: mándale «aprende a caminar» (misión
   caminar) y, mientras camina, tírale la pelota fuerte (o empuja) →
   se cae, se levanta y **continúa el tramo**: antes se quedaba de
   pie para siempre sin moverse (bug reportado). También aplica si
   iba a tocar un objeto: tras levantarse, termina de ir a él.
2. **La vista inicial ya no es horrible**: entra a su mundo y mira
   el encuadre de arranque —3/4 desde arriba, viendo cama, ventana y
   pared terracota; sin borde de piso ni vacío en la pantalla. Al
   girar ya no puedes pasarte detrás de las paredes (la órbita está
   acotada) ni hundirla al ras del suelo.
3. **Más detalle**: galería de 3 fotos (pared derecha), macetitas en
   la ventana, despertador en la mesita, alfombrilla+zapatillas junto
   a la cama, mochila junto a la puerta, libros en el suelo junto al
   librero, pizarra sobre el escritorio, cesta de ropa y cartel sobre
   la ventana. Y techo nuevo: desde arriba ya no se ve el cielo a
   través de las vigas.
4. **Las 3 suites**: 102/102 · todo correcto · SIN ERRORES.

## Prueba de M7.6 — detalle de la habitación, 2ª pasada (1.48.0)

1. Entra a su mundo y mira la **pared derecha**: hay un guardarropa
   (puertas, pomos, cornisa) además del espejo y las fotos.
2. **Rincón de lectura** en la esquina izquierda del frente: sillón
   con cojín, alfombra oval y **lámpara de pie encendida**.
3. Sobre la cama: **luces de cadena** con caída y bombillas de
   colores alternos; junto a la puerta, **percha con una camisa**;
   sobre el escritorio, un **corcho con 4 notas** de colores.
4. En el suelo: **tenis junto al tapete**, **pelota de pilates** y
   **mancuernas**; en el techo, **ventilador apagado** y **maceta
   colgante** junto a la ventana. Detalles finos: interruptor junto a
   la puerta, regleta bajo la ventana y borde bajo la alfombra.
5. **Las 3 suites**: 103/103 · todo correcto · SIN ERRORES.

## Prueba de M7.7 — detalle extremo en los muebles (1.49.0)

1. **Puerta**: acércate y mira los bordes —3 bisagras, placa dorada
   de cerradura y la junta de abajo; al abrirla, todo gira con la
   hoja.
2. **Librero**: cada tabla lleva su listón del borde; arriba hay3
   libros tumbados con tope metálico; abajo, la base al suelo.
3. **Cama**: se ve la costura blanca del colchón,4 patas y los6
   canales verticales del ratán en la cabecera.
4. **Escritorio**: cajón con tirador dorado, teclado y trackpad sobre
   la laptop, cuaderno azul y3 lápices saliendo de la taza. La silla
   tiene almohadilla, travesaños, botones y ranuras.
5. **Cortinas**:3 pliegues por lado con apretador terracota (se
   mueven con la cortina). **Guardarropa** con paneles; **sillón** con
   patas y capitoné; **alfombra** con16 flecos; **rack** con bujes
   metálicos; **banco** con travesaños; **lámpara colgante** con
   rosácea.
6. **Las 3 suites**: 104/104 · todo correcto · SIN ERRORES.

## Prueba de M7.8 — vida auténtica (1.50.0)

1. **Bug de expresiones**: mándale un mensaje con emoción (una
   bromada → cara alegre). Deja de hablarle un rato: la emoción del
   mensaje debe durar ~25 s sin que se le resetee la cara al caminar
   o parar (antes se perdía al instante).
2. **Ríe sola**: déjala tranquila con el ánimo alto (varios toques
   cariñosos o mensajes alegres). En unos segundos ríe **sola**:
   cuerpo tembloroso + cara HAPPY.
3. **Llora sola**: si el ánimo está bajo (caídas, mensajes tristes),
   al rato **llora sola** (manos a la cara, cabeza abajo) o suspira.
4. **La vida no se para**: mientras ríe o llora, su paseo y el
   gimnasio siguen (los gestos de vida ya no congelan su mundo).
5. **Postura**: con cara triste se ve **encorvada**; alegre,
   **erguida**; enojada, **tensa** — en el chat y en su mundo.
6. **Las 3 suites**: 105/105 · todo correcto · SIN ERRORES.

## Prueba de M7.9 — conciencia (1.51.0)

1. **Habla PRIMERA**: déjala un rato en paz (chat o su mundo). En
   ~1–2 min aparece **una burbuja suya sin que le hayas escrito** y
   la oyes en voz alta. No debe pasar cada dos minutos (hay
   enfriamiento) ni interrumpir una respuesta en curso.
2. **Te nota**: si la ignoras >5 min, su próximo pensamiento es de
   ese tipo («¿sigues ahí o se te olvidó que existo?»).
3. **Prioridades**: cae en su mundo (o cumple un logro) → su próximo
   pensamiento comenta eso; es de madrugada → comenta la hora; con
   ánimo alto/bajo → comenta cómo se siente.
4. **Continuidad**: lo que dijo queda en el historial — en la
   siguiente conversación puede referirse a ello.
5. **Las 3 suites**: 106/106 · todo correcto · SIN ERRORES.

## Prueba de M7.10 — memoria viva (1.52.0)

1. **Pensamientos con contexto**: déjala sola hasta que hable. La
   frase debe notar lo que pasa (su ánimo, la hora, lo último vivido)
   y sonar distinta cada vez — no las mismas fijas de siempre. Sin
   internet, usa la frase de respaldo (no se queda muda).
2. **Diario de vida**: cae en su mundo o cumple una misión; luego
   pregúntale «¿qué hiciste hoy?» / «¿te acuerdas de lo de ayer?» —
   debe poder referirse a lo vivido (caídas, logros, sus pensamientos)
   aunque hayas reiniciado la app.
3. **Entre sesiones**: cierra y abre la app; su diario sigue ahí (60
   entradas máximo) y alimenta sus respuestas.
4. **Las 3 suites**: 107/107 · todo correcto · SIN ERRORES.

## Prueba de M7.11 — la voz de Daniela al iniciar + reproductor (1.53.0)

### A) La voz de Daniela desde el primer segundo
1. Cierra la app por completo y ábrela (arranque en frío).
2. Manda un mensaje. **La primera frase debe sonar con la voz de
   Daniela (Piper)**, nunca con la del sistema.
3. Si el motor aún se estaba cargando, ya no se rinde: espera hasta
   2 s; si el arranque en frío falló, reintenta en segundo plano.
4. Repite: habla, pide que se calle a mitad de frase y habla otra vez
   seguida — también debe salir con **su** voz (espera de la bandera
   `sintetizando` tras `detener()`).
5. Solo debe sonar el sistema si la voz está desactivada o el motor
   está realmente roto (revisa el logcat con etiqueta `VozDaniela`).

### B) Reproductor propio de música
1. **Herramientas → Mi reproductor** (junto a «Música y reacciones»).
2. Aprueba el permiso de música (solo lectura; A13+ usa
   `READ_MEDIA_AUDIO`).
3. Con biblioteca: toca una canción y prueba **play/pausa, anterior/siguiente,
   barra de salto, Repetir (no→todo→una) y Aleatorio**.
4. Sal de la pantalla con «Volver»: **la música sigue sonando**.
   Vuelve y comprueba que el estado (canción, barra) sigue correcto.
5. Sin permiso o sin canciones: mensaje claro, sin crash.
6. **Las 3 suites**: 107/107 · todo correcto · SIN ERRORES (Kotlin puro,
   el HTML no cambió en M7.11).
## Prueba de M7.12 — conexión Mochy: cualquier música (1.54.0)

1. Instala **Mochy-Music** (GitHub: realidkroo/Mochy-Music).
2. En el chat escribe: **«reproduce \<canción que quieras\>»** → debe
   abrirse Mochy y empezar a buscar/sonar la canción (sin cuenta, en línea).
3. En **Herramientas → Música y reacciones**: la línea final dice
   **«Conectado a Mochy-Music: reproduce la canción que quieras…»**.
4. **Mi reproductor → botón «En línea»**: abre Mochy listo para play.
5. Sin Mochy: el mismo comando usa cualquier reproductor que acepte
   `MEDIA_PLAY_FROM_SEARCH` (Spotify, Pulsar…); si no hay ninguno, avisa.
6. Conservadurismo: «¿reproduce esta canción?» y «explícame cómo poner
   música…» **no** disparan — van al chat (8 tests JVM nuevos lo cubren).
7. **Las 3 suites**: 107/107 · todo correcto · SIN ERRORES.
## Prueba de M8.1 — juegos y rendimiento (1.55.0)

1. **Herramientas → Juegos y rendimiento** (junto a «Música y
   reacciones»).
2. Debe listar tus juegos instalados con icono (vacío honesto si no hay).
3. Revisa la tarjeta: RAM libre, estado de Shizuku y de No Molestar
   (botón «Dar acceso» si falta).
4. Toca un juego: ves «Boost: limpieza en N apps · modo rendimiento … ·
   DND activado» y el juego **se lanza**.
5. Juega un rato y **vuelve al panel**: la fila del juego muestra
   «X % de tirones · p95 Y ms» y Marionett comenta si va fluido,
   regular o con tirones (requiere Shizuku para medir).
6. Al salir del panel se **restaura** el No Molestar previo.
7. **Las 3 suites**: 107/107 · todo correcto · SIN ERRORES (+ 9 tests
   JVM nuevos de `RendimientoJuegos` en Android Studio).
## Prueba de M8.2 — boost real con stats (1.56.0)

1. Con **Shizuku activo**, Herramientas → Juegos y rendimiento.
2. Toca un juego: la línea de boost ahora muestra
   **«am kill: N apps de terceros (mayor RSS) · procesos A → B ·
   RAM X → Y (+Δ)»** — los números tienen que cambiar de verdad.
3. Sin Shizuku: sigue el boost de M8.1 (limpieza API + RAM antes/después).
4. Seguridad: el juego que lanzas y tu app **nunca** aparecen en el
   `am kill`; las apps de sistema tampoco (solo terceros).
5. **Las 3 suites**: 107/107 · todo correcto · SIN ERRORES (+ 8 tests
   JVM nuevos de `BoostJuegos` en Android Studio).
## Prueba de M8.3 — su cuarto como pantalla de inicio (1.57.0)

1. **Herramientas → Pantalla de inicio**: se abre su cuarto a pantalla
   completa con hora, fecha y su frase.
2. Toca **«Hacer mi pantalla de inicio»** → el sistema muestra el
   selector → elige **Marionett**. Ahora el botón de inicio del teléfono
   abre su cuarto (con los juegos en chips abajo).
3. **Reversibilidad**: dentro del home aparece **«Salir del modo
   inicio»** (abre los ajustes del home) — o repite el paso2 y elige
   tu launcher anterior. Nada queda trabado.
4. Memoria: al irte al chat, el home **destruye** su WebView; al volver
   se reconstruye (se ve de nuevo en1-2 s).
5. Los chips de juegos lanzan directo; el boost completo sigue en
   Herramientas → Juegos y rendimiento.
6. **Las 3 suites**: 107/107 · todo correcto · SIN ERRORES.
## Prueba de M8.5 — el launcher con detalle (1.60.0)

1. **Herramientas → Pantalla de inicio**: ahora ves hora grande,
   fecha larga («domingo28 de noviembre»), píldoras
   **batería · RAM · Shizuku**, su frase y — si hay —
   **su último pensamiento** y **lo que está sonando**.
2. Con partidas registradas aparece **«Esta semana: N partidas · …»**;
   tócalo → el panel.
3. Toca **Aplicaciones** → cajón con **todas** tus apps (icono +
   nombre): escribe para filtrar, toca una → se lanza; **× o Atrás**
   cierra.
4. Las tarjetas PENSAMIENTO y AHORA SUENA abren chat y reproductor al tocarlas.
5. **Las3 suites**: 107/107 · todo correcto · SIN ERRORES.



1. **Herramientas → Juegos y rendimiento** → toca un juego y juega
   unos minutos → vuelve al panel.
2. En el panel, la nueva tarjeta **«Diario de partidas»** muestra
   **«Esta semana: 1 partida · X min»** y la sesión recién hecha
   («Free Fire · 12 min · ahora mismo»).
3. **Abre el chat**: ella lo tiene anotado en su diario de vida y,
   entre sus pensamientos/prompt, aparece su pregunta
   *«Jugaste Free Fire 12 min. ¿Qué tal estuvo?»* (sin Shizuku también
   se registra, solo dice «sin datos» de rendimiento).
4. **Las 3 suites**: 107/107 · todo correcto · SIN ERRORES (+ 8 tests
   JVM nuevos de `DiarioPartidas` en Android Studio).





## Prueba de M8.4 — diario de partidas (1.58.0)

1. **Herramientas → Juegos y rendimiento** → toca un juego y juega
   unos minutos → vuelve al panel.
2. En el panel, la nueva tarjeta **«Diario de partidas»** muestra
   **«Esta semana: 1 partida · X min»** y la sesión recién hecha
   («Free Fire · 12 min · ahora mismo»).
3. **Abre el chat**: ella lo tiene anotado en su diario de vida y,
   entre sus pensamientos/prompt, aparece su pregunta
   *«Jugaste Free Fire 12 min. ¿Qué tal estuvo?»* (sin Shizuku también
   se registra, solo dice «sin datos» de rendimiento).
4. **Las 3 suites**: 107/107 · todo correcto · SIN ERRORES (+ 8 tests
   JVM nuevos de `DiarioPartidas` en Android Studio).







## Prueba de M8.6 — «mucho mucho más detalle» (v1.61.0)
### Reloj y legibilidad
1. **Los segundos avanzan cada segundo**; la fecha muestra «… · semana X
   · día Y».
2. Sobre el cuarto (cualquier pose), **reloj y tarjetas se leen** gracias
   a los degradados superior e inferior.
### Píldoras y tarjetas
3. **Batería**: verde cargando, blanca ≥50%, ámbar20-49%, roja <20%;
   RAM **libre/total**; Shizuku en **verde** si está LISTO.
4. **PENSAMIENTO**: debajo, **«hace X · tipo»** (escribe en el chat y
   mira el tipo de la entrada).
5. **AHORA SUENA**: fuente al final («Título · YouTube Music»); sin
   título, solo la app.
6. **PARTIDAS**: **«Hoy: … · Esta semana: …»** si hay partida hoy.
7. **Pie**: «Marionett1.61.0 · encendido…» (los minutos crecen).
### Cajón
8. **Apps**: «Tus aplicaciones» + **«N apps»**, **cabeceras A, B, C…**
   (una app con tilde va sin acento) y el contador baja al filtrar.
9. Chips de juegos con **«Ver todos →»** (abre el panel).
### Modo de inicio
10. **«Hacer inicio»** → selector con Marionett; **«Salir de inicio»**
    → ajustes.


## Prueba de M8.7 — diseño hermoso y ultra detallado (v1.62.0)
1. **ELLA AHORA**: aparece con «Ánimo X · banda» (escríbele algo con
   emoción y el ánimo cambia), **barra dorada** con «faltan N s para …»
   que avanza con tu práctica (y «etapa máxima» al final).
2. **Nivel · XP · etapa** en esa tarjeta: el XP es el real
   (EntrenadorStore) y el nivel siempre recalculado.
3. **Sin emojis**: píldoras, títulos y dock son texto puro con
   **chevrons ›**; los iconos de las píldoras son **imágenes vectoriales**.
4. **Línea dorada** fina bajo la fecha.
5. **Cajón**: debajo del nombre de cada app aparece su **paquete** en
   gris diminuto (detalle ultra).
6. Todo sigue **sin azar**: mismo estado = misma pantalla.


## Prueba de M8.8 — cero emojis (v1.63.0)
1. **Ninguna pantalla muestra emojis**: launcher (píldoras, títulos,
   dock, pie), chat, paneles ni el HUD de su mundo («MODO EXTREMO»,
   «META DE VIDA», «ESQUIVÉ»).
2. Las píldoras llevan **iconos-imagen** (batería, chip, terminal) que
   cambian de tinte con el color del texto (batería roja = icono rojo).
3. La detección de risa sigue funcionando: manda «jajaja» (o un emoticono de risa) y su
   ánimo sube igual (los emojis se detectan como código, no se pintan).
4. Favoritos en animaciones: **◆**; pasos de receta: **ok / —**; foto:
   marcada como **[foto]**.


## Prueba de M9.1 — alarmas exactas (v1.64.0)
### Puntualidad
1. Programa una tarea a **2 minutos** («recuérdame…»): con «Alarmas
   exactas» activas debe notificar **a la hora exacta** (no minutos
   tarde); sin permiso, funciona como siempre (WorkManager).
2. Repite con una **rutina** (hora a2-3 min) y con un **mensaje de
   WhatsApp programado**.
3. **Android13+**: la primera vez que programes aparece UN aviso
   «Para que suene a la hora exacta, activa Alarmas exactas en Ajustes»
   (no se repite). Actívalo en Ajustes > Apps > Marionett > Alarmas
   exactas y reprograma.
### Reinicio
4. Programa una tarea a10 min, **reinicia el móvil** y espera: la
   alarma debe volver a estar armada (WorkManager sobrevive; la alarma
   se re-arma sola en el arranque).
### Cancelaciones
5. Completa o cancela la tarea / deshabilita la rutina / cancela el
   mensaje **antes** de la hora: no debe quedar ninguna notificación
   posterior.
### Privacidad
6. Las alarmas solo cargan tipo/id/hora: **ningún teléfono ni texto**
   viaja en la intención (revisable en `AlarmaExacta.kt`).
7. **Alarma por voz** (v1.64.6): «programa una alarma a las HH:MM»
   (a2-3 min) → responde «Alarma puesta para las HH:mm», aparece en
   **Tareas** como «Alarma de Marionett — HH:mm» y a la hora exacta
   suena el aviso (canal `marionett_alarmas`, sonido de alarma).
   Cancelarla desde Tareas antes de la hora → no suena nada.

### Pulido de interfaces (1.64.14) — el formulario de WhatsApp

1. Abre **Programar mensaje** (chips superiores).
2. Comprueba: arriba un **aviso de2 líneas** + enlace **«Ver detalles»** (al
   tocarlo se despliega el texto completo y cambia a «Ocultar detalles»).
3. Deben verse las **cabeceras** Destino / Mensaje / Cuándo en dorado.
4. «Elegir contacto de la agenda» en **texto dorado**; **Elegir fecha** y
   **Elegir hora** con borde dorado; la fecha programada en dorado y negrita.
5. Rellena los3 campos y **Programar**: la validación debe ser la de siempre
   (errores en cada campo, mensajes exactos).


### Centro de mensajes programados (1.64.15)

1. Chip **Programar mensaje → Ver o cancelar** (o Herramientas → mensajes).
2. Cada fila debe mostrar: **título en negrita**, **fecha/hora en dorado**,
   vista previa del mensaje, **estado de color** (gris pendiente · dorado por
   enviar · verde enviado · rojo requiere atención) y el **número** a la derecha.
3. Toca una fila: el detalle abre con **el nombre del chat de título** y las
   acciones de siempre (Cancelar programación / Aceptar).


### Hoja de Herramientas (1.64.16)

1. Abre **Herramientas** (chip o botón lateral).
2. Arriba debe haber un **campo «Buscar herramienta…»**: escribe «baile» o
   «orden» y la lista debe filtrarse al momento (cabeceras con contador).
3. Cada fila: **barrita dorada** a la izquierda, nombre y **›** a la derecha;
   separadores entre categorías.
4. Sin coincidencias → «Ninguna herramienta con ese nombre».
5. Toca cualquier herramienta: se cierra la hoja y abre la de siempre.


### Encabezado de la pantalla principal (1.64.17)

1. Abre el chat: el subtítulo bajo «Marionett» debe caber en **una línea**
   (con corte «…» si no cabe) — sin empujar las píldoras Modelo/IA local.
2. La línea de diagnóstico (debajo de las píldoras) debe ser **una línea**:
   «LiteRT-LM local · en línea · RAM … · batería …». Si Android indica poca
   memoria, el aviso sigue ahí al final.
3. Chips y línea de gestos: igual que siempre.


### Todas las pantallas (1.64.18)

1. **Documentos** (chip): el menú debe verse con **barritas doradas y ›**; tocar
   una acción cierra el menú y la abre.
2. **Reproductor**: pon una canción y **arrastra la barra** — la biblioteca no
   debe parpadear (solo cambia al cambiar de canción); tiempos con aire; estado
   vacío centrado.
3. **Inicio**: el reloj de segundos sigue vivo; sin textos parpadeando.
4. **Estudio**: sin cambios (ya estaba pulido) — comprueba que sigue igual.


### Shimeji vivo + diario (1.64.19)

1. Activa Shimeji («Marionett, actívate» o el interruptor): el Chibi debe
   **brincar** al aparecer; mientras escucha, **pulsa suave**; mientras piensa,
   **se inclina**; la burbuja cambia (Escuchando… / Pensando… / Te escucho…).
2. **Herramientas → Memoria → Ver diario de vida**: deben verse tus mensajes,
   sus respuestas, bailes, herramientas abiertas, WhatsApp y alarmas, con fecha.
3. Toca «baila» o programa WhatsApp y recarga el diario: el hecho nuevo debe
   aparecer arriba del todo.


### Llamadas (1.64.21)

1. **Llamar**: Herramientas → «Llamar a un contacto» → elige → confirma.
   Primera vez: pide permiso para llamar; si lo niegas, se abre el marcador.
   Por texto: «llama a …» o «marca al …» → confirma.
2. **Contestar**: Herramientas → «Contestar llamadas (automático)» (pide
   accesibilidad si no está activa) → que te llamen → debe pulsar «Contestar»
   solo. Por texto: «contesta la llamada».
3. Revisa el **diario**: «Llamó a …», «Contestó una llamada entrante».


### Contactos (1.64.22)

1. Al abrir la app por primera vez pide **Contactos** → acepta (si no, no
   habrá nombres, solo números).
2. **Programación de WhatsApp**: escribe o pega un número → si está en tu
   agenda, el **título se rellena solo** con el nombre (si no, se resuelve
   igual al confirmar).
3. **Llamada con número suelto**: «llama al987…» → el diálogo muestra el
   nombre real del contacto si está guardado.
4. Por voz en el modelo local: **«¿cuál es el número de mamá?»** → usa la
   herramienta nueva `buscar_contacto`.


### Clima · Noticias · Ubicación (1.64.23)

1. Al abrir pide **Ubicación** → acepta (o di la ciudad cuando te la pida).
2. En el chat: **«¿qué tiempo hace en Puno?»** → responde con clima real.
3. **«¿qué tiempo hace aquí?»** (con permiso) → usa tu ubicación.
4. **«¿qué noticias hay?»** → titulares de BBC Mundo / El País / DW.
5. **«¿dónde estoy?»** → lugar + coordenadas.


### Autonomía (1.64.24)

1. **Saluda**: «buenos días» → su respuesta debe traer **clima + titulares**
   ella sola (sin pedirlo). Igual «buenas tardes/noches» o «hola».
2. **Ciudad recordada**: di «clima en Arequipa» una vez → luego solo
   «¿qué tiempo hace?» debe salir con Arequipa (aunque niegues la ubicación).
3. **Por iniciativa**: «voy a salir» / «¿qué hago hoy?» → puede traer el
   clima ella sola (herramientas en ambos motores).


### Voz tsundere en los datos (1.64.25)

1. «buenos días» → la respuesta debe traer clima + noticias **con su tono**
   (despechos/quejas graciosas), **NO** un boletín neutro.
2. «¿qué noticias hay?» → igual: dato + su estilo.
3. Regresión: saludos sin internet → sigue respondiendo con su personalidad.


### Consciencia de entorno (1.64.26)

1. **A la tarde/noche** di «buenos días» → debe **corregir**: «buenas
   tardes/noches» + clima + noticias, con su tono (nunca un «buenos días»
   plano de relleno).
2. Con internet caído → igual responde con el saludo de la hora (la hora va
   siempre en el prompt).


### Saludo determinista (1.64.27)

1. «buenos días» **a la tarde** → «Buenas tardes… (dices «buenos días»,
   pero son las15:40…)» + clima + titular — **sin pasar por el modelo**.
2. «hola, marionett» → igual, con el saludo de la hora.
3. «hola, abre YouTube» → sigue abriendo YouTube (no se lo come el saludo).


## Prueba de M18 — compartir archivos + dispositivos (v1.64.56)

### G14 · Compartir (dock de compartir, esquina inferior derecha)

1. **Entrada**: arrastra un archivo al panel (o pulsa «Elegir…») → aparece
   en la lista con su id `arc-NNNN` y su tamaño; persiste al cerrar la app.
   Pulsa ↗ para re-enviarlo a otra app.
2. **Salida (fuera de la app — preview/navegador)**: «captura Captura de su
   mundo» abre la hoja de compartir nativa (Chrome/Safari). Con un navegador
   sin `share` → descarga directa del PNG + estado explicado.
3. **Salida (dentro de la app Android)**: el WebView NO expone
   `navigator.share` → siempre el fallback: descarga a Descargas. Así es y
   así queda documentado; la hoja nativa llegará con M18-bis (Kotlin).
4. «enlace Enlace de la casa» y «mensaje Su mensaje» → share de texto; sin hoja →
   portapapeles.

### G15 · Dispositivos (dock de dispositivos)

1. **DEMO** (arranque por defecto):5 dispositivos simulados con la insignia
   «MODO DEMO — dispositivos simulados». Prueba: interruptores, rango de
   luz y aviso Avisar en la tablet. Nada físico se mueve — es mentira rotulada.
2. **MQTT real**: elige «MQTT sobre WebSocket» → URL del broker
   (Mosquitto de HA sirve WS en el puerto `1884`, p. ej.
   `ws://192.168.1.10:1884/mqtt`) + usuario/contraseña → Conectar. Ella se
   suscribe a `casa/#` y publica en `casa/<id>/set`. Los estados llegan en
   `casa/<id>/state` con JSON `{on, nivel, tipo, nombre}`.
3. **Home Assistant**: elige «Home Assistant» → URL
   `ws://…:8123/api/websocket` + **token de larga duración** (tu perfil →
   Seguridad). Verás tus `light/switch/sensor/media_player` reales y podrás
   encenderlos/apagarlos. La tablet/celular se controla desde HA (companion
   o notify), no desde el navegador.
4. Cada motor rotula su origen en la lista (`simulado` / `demo` / `mqtt` /
   `ha`). Sin conexión → mensaje honesto: «Revisa la URL — yo no puedo
   inventar un broker».

### M18-bis · por voz (v1.64.57)

1. «enciende la luz del salón» → la luz del salón se enciende (o el
   dispositivo vivo cuyo nombre case — acentos ignorados).
2. «apaga el enchufe» · «sube la luz al70%» · «baja la luz al30%».
3. «avísame en la tablet» → la tablet recibe su aviso.
4. «¿qué dispositivos tienes?» → los enumera con su modo (demo, conste).
5. «comparte los planos» / «comparte la captura» / «comparte mis archivos»
   / «comparte tu mensaje» → se abre la hoja nativa (preview) o la
   descarga (WebView de la app), con su frase.
6. Si no existe el dispositivo o el panel no está listo, lo DICE en vez de
   inventar («No conozco… míralo en el panel de dispositivos»).


## M44 · Modo jugador (v1.64.90)

1. **Entrada**: al abrir el mundo la pantalla **se fuerza a horizontal SIN reiniciar la app** (si la Activity se recreara, el mundo se perdería y solo verías la app girada — por eso `ChatActivity`/`HomeLauncherActivity` llevan `configChanges`); vuelve a vertical al salir y arrancas en **primera persona** dentro de LA SALA.
2. **Joystick** (abajo-izquierda): mueve al jugador; no atraviesas paredes (la caja de la zona manda) ni muebles sólidos. En1ª persona arrastrar la pantalla gira la mirada (arriba/abajo inclina).
3. **Conmutador1ª/3ª** (abajo-derecha, etiqueta «1ª»/«3ª»): en3ª ves a Marionett caminar delante de la cámara (la órbita la sigue; arrastrar gira alrededor de ella; pellizcar hace zoom).
4. **Muebles en movimiento**: la casa abre con «Todo en movimiento» (puertas, nevera, ventilador y puerta corredera) y la cocina/cafetera añaden sus clips — salen de `Casa.glb` animada + `modelos/animaciones/`.
5. **Zonas**: los botones/órdenes de zona siguen funcionando (misma planta → camina; cambio de planta → teletransporte); al llegar, el jugador nace en el spawn de esa zona.
6. **Chrome apartado (r3)**: en el mundo NO se ven los chips de arriba (Shimeji, Documentos, Estudio…), ni el hint, ni los mensajes: solo el mundo, el joystick, el conmutador y una barra de chat MÁS PEQUEÑA abajo. Al salir, todo vuelve.
7. **Toques (r3)**: si el joystick o la cámara no responden, es que los toques no llegan a la página — en el mundo deben llegar (`mundoPagina`); verifica que el botón «1ª» responde (si él tampoco toca, el problema es nativo).
8. **r4 — ella es tuya de observar**: mueve el joystick → la cámara se mueve, **Marionett se queda en su sitio** (gírate para verla). En3ª no sale ningún cuerpo tuyo (solo la cámara por detrás).
9. **r4 — subir a pie**: camina hasta la PUERTA DEL FONDO (la de atrás, con el escalón) → la cámara **se eleva** y estás en el piso de arriba; al volver a entrar por la misma puerta baja. No hay teletransporte.
10. **r4 — zonas**: arriba al centro hay6 píldoras (SALA·COCINA·JARDÍN·MI CUARTO·CUARTO·BAÑO) — la activa sale morada. Antes solo había «IR A LA SALA».
11. **r4 — muebles**: toca la **nevera** (abre/cierra), los **puertas de las habitaciones**, la **puerta corredera** y el **ventilador** (clips del modelo); toca **camas/sillas/sofás** → ella camina hasta ahí y se sienta. Si está muy lejos avisa.
12. **r4 — caminata sin deformar**: al moverte ya no hay gestos encima del clip; si ella se sienta/camina por comando suyo, no debe haber brazos retorcidos.
13. Si algo falla: `adb logcat -s chromium:D` muestra los avisos `[Avatar] camara/bucle/dibujo` y `[M44]`; `adb logcat -s AvatarView:I` muestra `setOrientacion` y `onMundoEstado`.
14. **M45-r1 — tu nombre**: escríbele «no me llamo Jhojan, me llama Milan» → debe confirmar anotado. Cierra y reabre la app y pregunta «cómo me llamo» → debe SEGUIR diciendo Milan (queda guardado). Un «no me llamo X» sin dar otro nombre NO cambia nada y jamás anota gustos (corregido en r3: antes «llamo» activaba el verbo «amo» del perfil musical).
15. **M45-r1 — música**: «reproduce ado» → «Buscando «ado» en la música… si en unos segundos no suena nada, el reproductor no encontró nada»: el reproductor (Mochy-Music/Spotify) se abre con la búsqueda; si no suena, no encontró nada (ahora te lo dice).
16. **M45-r2 — enseña tus gustos**: escucha algo en Mochy-Music un rato (con el acceso a notificaciones activo — se apunta solo). Luego: «me gusta Ado», «odio el reguetón» → anota y responde en su voz. Consulta «¿qué sabes de mi música?» → top de lo más escuchado, última pista, gustos y NUNCA.
17. **M45-r2 — aleatorio tuyo**: «reproduce música aleatoria» → elige del historial propio y anuncia «De TU historial: «X» de Y». El reguetón enseñado como odio NO sale ahí; y si pides «reproduce reguetón» a la letra, te lo niega. Sin historial (nada apuntado aún) lo dice y pide que le enseñes un gusto.
18. **M45-r4 — baile automático**: abre la app, deja el chat abierto y DALE PLAY desde Mochy-Music (sin abrir ningún panel) → en menos de3 segundos debe empezar a bailar sola (antes solo bailaba si abrías el panel de música). Si pausas la música, debe parar sola también.
19. **M45-r5 — coreografía importada continua y variada**: con música sonando y clips importados, ella debe quedarse con los clips de baile importados (sin caer a los movimientos de fórmula a los segundos) y la cadena debe GIRAR por toda tu biblioteca de bailes (antes repetía una base +2 remates = 3-4 iguales). Si un clip está roto, se salta solo y sigue con los demás.
20. **M45-r6 — compartir archivos REAL**: abre el panel Compartir → «Elegir…» → elige un PDF/TXT/imagen → debe decir «guardado de verdad» y la entrada queda en la lista aunque cierres y reabras la app (ya no es catálogo fantasma). Toca **usar** → se abre el lector y Marionett te pregunta qué hacer con el documento (la vía real del chat). Toca **↗** → sale la hoja nativa del sistema para mandarlo a WhatsApp/Gmail/etc. «Captura de su mundo», «Enlace» y «Su mensaje» ahora abren la hoja nativa de compartir (antes no hacían nada). Máximo 8 MB por archivo.
21. **M45-r7 — compartir ENTRE DISPOSITIVOS**: en el OTRO teléfono (o en el mismo), comparte algo desde cualquier app (Galería, Archivos, WhatsApp) → en la hoja del sistema debe aparecer **Marionett** → elige «Compartir con Marionett» → toast «Recibido: «X» quedó en Compartir archivos» y la entrada aparece en el panel (con «usar» y «↗»). Funciona con 1 archivo, varios de una vez y texto. Círculo completo: teléfono A → ↗ → Quick Share → teléfono B → Marionett → catálogo de B.
22. **M45-r8 — enviar APLICACIONES**: panel Compartir → «Aplicaciones del teléfono…» → la lista de tus apps (tuyas primero; luego del sistema) con versión y tamaño → toca **enviar** en una → «Extrayendo… puede tardar» → se abre la hoja nativa con el APK adjunto → mándalo por Quick Share al otro teléfono → allá llega al catálogo de Marionett (archivo .apk o .apks si la app era bundle). Instalarlo en el receptor se hace con el instalador de ese teléfono.

## M43 · Casa + 277 animaciones (v1.64.89)

1. **Mundo (AvatarWebView)**: entra al mundo → ella espera en **LA SALA** de la casa (mobiliario real de `Casa.glb`). El botón «IR A LA SALA» / «VOLVER AL CUARTO» navega entre LA SALA y MI CUARTO (planta alta, y=2.9). Arrastrar gira la órbita por zona; la rueda respeta `limCam` de la zona.
2. **Zonas (6)**: sala, cocina, jardín (PB) · mi cuarto, el cuarto, baño (PA). Misma planta → camina hasta el spawn; cambio de planta → teletransporte con aviso en el HUD.
3. **Gimnasio**: di «entrena saltos» (o toca el tapete) → la zona cambia al **jardín** (`GIM_X=2, GIM_Z=-14`: tapete + rack + pelota con física).
4. **Clips en el mundo**: `window.__mundoClip('anim_276_sit_idle', false)` reproduce UN clip (auto-sustituye al anterior; al terminar vuelve el cuerpo propio). `window.__mundoClipStats()` → `{biblioteca:276, activo, mixer}`; `window.__mundoClipLista()` lista los nombres.
5. **AR**: coloca el avatar → idle por nombre en bucle (277 clips en `Marionett_ar.glb`; el animset es solo del mundo).
6. **Batería**: `cd MarionettAssistant/analisis/jspruebas && node ejecutar_pagina.mjs` → «Documento y ganchos: todo correcto» (**470 ok**) — ejecutar **dos veces** seguidas.
7. Si la casa no aparece: el HUD avisa «NO CARGÓ LA CASA» → comprobar que `app/src/main/assets/modelos/Casa.glb` exista (22.032.248 B) y reiniciar el mundo.

## M42 · Realidad aumentada: LA RAÍZ —256 huesos (v1.64.88)

**«Sigue el problema»**: el crash de M41 era **nativo** (catch no
alcanza). Causa exacta: el VRM traía **291 joints** y Filament
**aborta sobre256** (`CONFIG_MAX_BONE_COUNT`) al colocar. M42 poda los
joints sin uso (4/93/44 quedan) — **sin cambio visual**.

### Pasos (build v1.64.88)
1. Herramientas → Realidad aumentada → Colocar → **debe aparecer ella
   SIN cerrarse** (~1.6 m, brazos45°, etiqueta sobre la cabeza).
2. Respira (clip idle) y cada ~3 s da un paso del circuito.
3. Tócala → reacciones; mover/escalar/girar con dos dedos.
4. «Describir» intacto.
5. Si algo raro persiste: FOTO de la burbuja + la región de20 líneas
   SOBRE `Fatal signal 6` (ahí saldría el mensaje del panic, si
   existiera).

## M41 · Realidad aumentada: ya no se cierra (v1.64.87)

**Su crash**: «se cierra al intentar poner a Marionett sola en la
ventana de RA» (`Fatal signal 6`, hilo principal). Causa: la
materialización del modelo corre en main y el fork lanza sin capturar
si algo falla. **M41 la atrapa**: la app no se cierra — y la **burbuja
enseña el motivo**.

### Pasos (build v1.64.87)
1. Herramientas → Realidad aumentada → Colocar.
2. **Debe aparecer ella** (~1.6 m, respira, pasea) — ya sin cierres.
3. Si algo falla: NO se cierra la app; la burbuja dice «No pude
   cargar mi modelo…» y en una segunda línea el motivo real, p. ej.
   `IllegalStateException: Failed to load gltf`. **Manda FOTO de esa
   burbuja** (no hace falta logcat).
4. Con el motivo concreto, el siguiente parche es de una línea.
5. Tócala → reacciones; «Describir» intacto.

## M40 · Realidad aumentada: el avatar YA CARGA (v1.64.86) — causa raíz

**Su Logcat cerró el misterio de M39**: `No RCB file at uri` = sceneform
1.24.0 mandaba el `.glb` al cargador **SFB** (faltaba
`setIsFilamentGltf(true)`), y el respaldo se caía por «Must be called
from the UI thread». Los dos fixes están; el resto de M39 (altura real,
clip, paseo) sigue igual.

### Pasos (build v1.64.86)
1. Herramientas → **Realidad aumentada** → Colocar → espera ~1-2 s.
   **Debe aparecer ella** (≈1.6 m, brazos a45°) con la etiqueta
   «Marionett» sobre la cabeza.
2. Debe **respirar sola** y cada ~3 s **dar un paso** al circuito de 6
   paradas, girando hacia donde va (sin deslizarse).
3. Tócala → salta/inclina con su frase; la puedes mover/escalar/girar.
4. «Describir» intacto.
5. Si algo falla: la burbuja dice la causa y el **Logcat `ArMarionett`
   con `ModelRenderable:`** es la línea que vale (ya no debería
   haber «No RCB»). Las líneas `motion_tracking_context … depth` y
   `avc: denied dmabuf` son ruido de ARCore/MIUI, no de la app.

## M39 · Realidad aumentada: que se mueva y mida de verdad (v1.64.85)

**Aviso del usuario**: «parece que ocurre un error, no aparece el
avatar, y debería usar las animaciones; de acuerdo a ello deberá
poder moverse y tener la altura verdadera del avatar» — SIN texto
adjunto: el diagnóstico está instrumentado y el dato se le pide.

### Pasos (build v1.64.85)
1. **La prueba del aviso (obligatoria)**: Herramientas → Realidad
   aumentada → Colocar. Si la AR falla: la burbuja dice «No pude
   cargar mi modelo…» y aparece la tarjeta — captura ese mensaje y
   pasa el **Logcat filtrado por `ArMarionett`** (o el build rojo, si
   no compila). Con eso se cierra la causa raíz.
2. **Altura verdadera**: ella debe pararse a su altura REAL (≈1.6 m,
   sin figurita); la etiqueta «Marionett» flota sobre su cabeza
   (~1.75 m). Con dos dedos puedes escalar/rotar como siempre.
3. **Animaciones**: debe respirar sola (clip idle del cuarto fusionado
   en el GLB — pecho y manos suben y bajan en bucle).
4. **Paseo**: cada ~3 s da un paso a la siguiente parada del circuito
   (6 paradas alrededor de donde la colocaste), gira hacia donde va y
   da un saltecito — sin deslizarse y sin teletransportes.
5. **Integración**: toque → rebote/salto/inclinación (con sus frases);
   bob sigue respirando entre pasos; «Describir» sigue intacto.
6. **Cierre de la causa**: con lo que traiga el usuario (Logcat o
   build rojo), parche mínimo en el punto exacto — la fusión del GLB
   ya está verificada por spec y NO se rehace.

### Pista técnica
- `ModelRenderable` se carga desde
  `file:///android_asset/Marionett_ar.glb`; en el log, la línea
  `ModelRenderable: …` con la excepción es la que vale.
- Un solo animador del grupo (`animChibi`): paseo, bob y reacciones
  se relevan por identidad.

## M38 · Realidad aumentada: ELLA en tu espacio (v1.64.84)

1. Compila e instala el build **v1.64.84** (Android Studio → Run).
2. Herramientas → **«Realidad aumentada»** (permiso de cámara la
   primera vez).
3. Apunta al **piso o a una mesa** con textura; espera el plano.
4. Toca el plano: aparece **ELLA** (el mismo avatar VRM de su cuarto,
   con sus texturas) como figurita de ~45 cm, con la tarjeta de
   nombre flotando arriba. Debe **respirar** (sube y baja suave).
5. **Tócala**: primer toque **salta** («¡Hola!»), segundo se
   **inclina** («¿Otra vez?»), alterna; la burbuja dice la frase.
6. **Arrastra / escala / gira** con dos dedos — arranca a ~45 cm y
   la escala como quieras.
7. **«Describir lo que ves»** sigue igual (perceptor FastVLM).
8. Si no aparece: ¿build v1.64.84? ¿permiso de cámara? ¿planos
   detectados? (en superficies lisas ARCore no encuentra planos).

Estado: **implementado y con batería380 ✓ — compilación y prueba en
el teléfono: TUYAS.**

## M45-r9 · Privacidad de respaldo, techo del receptor y firma estable (v1.64.100)

1. Compila e instala **v1.64.100** (Android Studio → Run). La PRIMERA
   vez pasan dos cosas nuevas, ambas de una sola vez: gradle crea
   `app/marionett.keystore` (mensaje «M45-r9: keystore creado…» en la
   ventana Build) y Android te pedirá DESINSTALAR la versión vieja
   (la firma cambió). Ojo: SOLO esta vez se pierden los datos de la
   versión anterior. GUARDA el `app/marionett.keystore` que se genera
   (cópialo a un lugar seguro): sin él, las updates futuras vuelven a
   pedir desinstalar. Si prefieres tu propia contraseña:
   `MARIONETT_STORE_FILE / MARIONETT_STORE_PASSWORD / MARIONETT_KEY_ALIAS /
   MARIONETT_KEY_PASSWORD` en `local.properties`.
2. Batería: `node analisis/jspruebas/ejecutar_pagina.mjs` → **559 ok**
   (4 guardianes nuevos de r9 al final).
3. **Privacidad del respaldo (N1)**: Ajustes → Google → Copia de
   seguridad → respalda ahora; luego revisa qué subió — del teléfono
   de Marionett NO debe salir nada: ni diario de vida, ni perfil
   musical, ni conversaciones, ni tu nombre. Con cable:
   `adb shell bmgr backupnow com.example.marionettassistant` y
   revisa que no viaje ningún `.xml` de prefs. Al configurar un
   teléfono nuevo (transferencia directa), Marionett empieza LIMPIO
   (ella se presenta desde cero, como la primera vez).
4. **Techo del receptor (N2)**: desde Galería o Archivos comparte a
   Marionett un vídeo GRANDE (más de300 MB): ella avisa
   «pasa de300 MB: no lo acepto para proteger la memoria del
   teléfono» y la app NO se cierra. Con uno pequeño: «Recibido…»
   normal en el catálogo de Compartir (r7).
5. **Firma estable (N3)**: vuelve a compilar (o compila en otra
   máquina) e instala el APK por encima: ya NO pide desinstalar —
   la misma firma en cualquier máquina.
6. **Tests unitarios**: `gradlew test` en Android Studio → verdes,
   incluidos los3 nuevos (`TsunderePersonalityTest`,
   `PerfilMusicalLogicaTest`, `EmpaquetadoApksTest`) y los2
   reparados (`ConscienciaTest`, `CoreografiaDeBaileTest`).

Estado: **implementado y con batería559 ✓ — compilación y prueba en
el teléfono: TUYAS.**

## M45-r10 · El escáner de dispositivos inteligentes FUNCIONA (v1.64.101)

1. Compila e instala **v1.64.101** (con la firma estable de r9 ya no
   pide desinstalar).
2. Batería: `node analisis/jspruebas/ejecutar_pagina.mjs` → **562 ok**
   (3 guardianes nuevos de r10).
3. **Escaneo con Wi-Fi de casa**: conecta el teléfono a tu Wi-Fi →
   Herramientas → **Dispositivos** → botón de re-escanear. En ~6
   segundos debe listar los equipos de tu red con NOMBRE y IP:
   - Chromecast/Android TV → «detectado» con su IP;
   - si tienes Home Assistant o un broker MQTT → fila
     **«Compatible · listo para conectar»** con botón **«Usar»**
     (precarga la URL → pulsa Conectar).
   - TV/consola/router UPnP → fila con nombre humano y `host` visible.
4. **Honestidad en datos móviles**: desconecta el Wi-Fi (solo datos) →
   re-escanear → aviso claro «Sin Wi-Fi no hay red local que
   escanear…» en el panel (antes: silencio).
5. **Conexión real**: si tienes Home Assistant: «Usar» → Conectar →
   el panel pasa de DEMO a tu casa de verdad (los controles ya no son
   de mentira). Sin broker, el MODO DEMO sigue como opción manual.
6. Si algo sale vacío, el panel AHORA dice el porqué (mDNS bloqueado
   por el sistema, sin NsdManager, etc.) — mándame el aviso y lo
   siguimos desde ahí.

Estado: **implementado y con batería562 ✓ — compilación y prueba en
el teléfono: TUYAS.**

### M45-r10-r2 (v1.64.102) — fix del sync

Si bajaste el ZIP v1.64.101 y Android Studio decía
«Gradle project sync failed — Val cannot be reassigned» en
`app/build.gradle.kts`: era un choque de nombres en MI código de firma
(variables locales pisando propiedades del signing). Corregido en
**v1.64.102** — baja el ZIP nuevo y el sync pasa. El aviso naranja
«Gradle 8.13 is deprecated» es SOLO advertencia: no impide compilar ni
instalar. Lo demás de la prueba (escáner, Wi-Fi, «Usar», batería 563)
no cambia.

### M45-r10-r3 (v1.64.103) — fix de compilación

El error de compilación «Unresolved reference 'orBlank'» en
`ChatActivity.kt` (y el «Cannot infer type…» que lo acompañaba) era
una API que escribí mal en la ronda del compartir real (r6): **no
existe** en Kotlin — el correcto es `orEmpty`. Corregido, más un
error latente del escáner que habría explotado después (release del
multicast lock). **Baja el ZIP v1.64.103 y compila**: la batería
queda en 565 ok. Si aparece OTRO error de compilación, mándame la
captura: cada uno que sale es de código que tu build ve por primera
vez (aquí no hay compilador) — pero los archivos nuevos ya pasaron
pre-auditoría completa.

## M45-r11 · El modelo ya no se borra + escáner que encuentra aunque nadie anuncie (v1.64.104)

### Sobre la desinstalación que hiciste (importante)
Fue de UNA sola vez: la firma cambió con la versión de la firma
estable. Desde v1.64.102 en adelante, compilar e instalar sobre la
misma máquina ACTUALIZA sin desinstalar (los datos se conservan).
Corrección honesta: si algún día compilas en OTRA máquina, copia el
archivo `app/marionett.keystore` de esta máquina a la nueva — sin él,
la firma sería otra y volvería a pedir desinstalar.

### El modelo local (2,59 GB)
Confirmado: la desinstalación lo borró (Android elimina la carpeta
privada de la app; no queda cache). Recuperarlo:
1. Herramientas → **«IA local»** → elige **Wi-Fi** (2,59 GB, con
   verificación SHA-256 automática).
2. Desde v1.64.104 el modelo vive en `Download/Marionett/` (carpeta
   PÚBLICA): **las futuras desinstalaciones ya NO lo borran** — al
   reinstalar, la app lo encuentra ahí y no re-descarga. Si haces una
   ACTUALIZACIÓN sin desinstalar, el modelo viejo se migra solo a la
   carpeta pública (sin re-descargar).

### El escáner (ahora con sondeo directo)
Si tu red filtra el multicast (routers de ISP, MIUI), mDNS/SSDP no ven
nada aunque funcionen. v1.64.104 añade el **sondeo directo**: escanea
los 254 equipos de tu red en los puertos que Marionett reconoce.
1. Wi-Fi de casa → Herramientas → Dispositivos → re-escanear.
2. Espera los ~6 s: ahora debe aparecer TU router/servidor web
   («Servicio web · Directo · puerto 80 abierto»), TVs/Chromecast
   (puerto 8009) y, si tienes Home Assistant o un broker MQTT, su fila
   **«Compatible · listo para conectar»** aunque no se anuncie.
3. «Usar» precarga `ws://ip:puerto` → Conectar.
Si AÚN así sale vacío: revisa que el teléfono esté en el MISMO Wi-Fi
(no invitados) y mándame el mensaje de aviso del panel — ahora el
panel dice exactamente qué brazo falló.

Batería: **567 ok ✓ — compilación y prueba en el teléfono: TUYAS.**

## M45-r12 · FIN de las desinstalaciones en cada versión (v1.64.105)

### Qué pasaba de verdad (honestidad completa)
Encontré la causa raíz de que «se desinstaló» OTRA vez — y no era lo
que te dije antes. El archivo de la firma (`marionett.keystore`) vivía
DENTRO de la carpeta del proyecto. Como tú instalas cada versión desde
un ZIP nuevo descomprimido en una carpeta nueva, cada carpeta nacía sin
firma → Android Studio generaba una firma DISTINTA → Android pedía
desinstalar. Por eso pasaba EN CADA VERSIÓN. Ahora el keystore vive en
una carpeta de TU usuario que ninguna versión borra:
`C:\Users\<tu-usuario>\.marionett\marionett.keystore`.

### Para que NUNCA más pida desinstalar (2 minutos, UNA vez)
1. Copia el keystore de la carpeta donde compilaste la versión actual:
   `D:\app\MarionettAssistant-v1.64.104\MarionettAssistant\app\marionett.keystore`
2. Pégalo en (crea la carpeta si no existe):
   `C:\Users\<tu-usuario>\.marionett\marionett.keystore`
3. Descarga v1.64.105, compila e instala → **entra por ENCIMA de la
   actual, sin desinstalar, conservando todo** (y gradle te lo confirmará
   en la ventana Build: «keystore MIGRADO» o «creado»).
- Si ya borraste la carpeta de la v1.64.104 y no tienes el keystore:
  la desinstalación de v1.64.105 será la ÚLTIMA de tu vida — de ahí en
  adelante todas las versiones comparten la firma de la carpeta
  `.marionett`.
- El modelo local: si lo habías re-descargado, cópialo también de
  `Android/data/…/files/Download` (o re-descárgalo UNA vez más); desde
  v1.64.104 vive en `Download/Marionett/` y ya no se pierde nunca.

Batería: **568 ok ✓ — compilación y prueba en el teléfono: TUYAS.**

## M45-r13 · MODO ESTUDIO UNA 2027 — tu examen del 16 de enero (v1.64.106)

Marionett ahora lleva TU plan de admisión. Funciona SIN modelo local y
SIN internet (todo determinista, con los datos oficiales de la UNA
Puno: 60 preguntas, 120 minutos, correcta 10 / en blanco 2 /
incorrecta 0, matriz Biomédicas: Biología 6, Química 5, RM 6, RV 6).

### Primero, FUERA del estudio (hoy mismo)
- Preinscripción virtual: admision.unap.edu.pe (hasta 12/01).
- INSCRIPCIÓN PRESENCIAL: 4–12 de enero en el campus — y Medicina
  Humana exige el pago del servicio médico (S/80) + constancia.
- Marionett te lo va a recordar cada vez que abras el modo estudio.

### Cómo estudias con ella (en el chat)
- Toca Herramientas → **«Estudio UNA 2027»** (o escribe «modo estudio»).
- Ella te da: días restantes, el PLAN DE HOY (5 temas de lo más débil y
  más pesado del examen) y la regla de los blancos.
- Cuando termines de leer, dile **«quiz»**: te hace hasta 8 preguntas
  del banco (responde a–e), corrige con explicación y anota qué dominas.
- **«cómo voy»**: dominio por asignatura y lo que debes reforzar.
- **«plan de estudio»**: el plan del día otra vez.
- El plan se ajusta SOLO: lo que fallas vuelve antes (−40 de dominio);
  lo que aciertas se espacia (+20). Los últimos 3 días son repaso de lo
  débil; la víspera: descanso + checklist del examen (lápiz 2B, sin
  celular ni calculadora).

### Qué verificar en el teléfono
1. El chip «Estudio UNA 2027» abre el modo y muestra días + plan.
2. «quiz» te pregunta del tema más débil; responde «b» y corrige con
   explicación; 8 rondas dan resumen de sesión.
3. «cómo voy» muestra el dominio por asignatura.
4. Cierra y abre la app: el dominio queda guardado (es local y privado).
5. `gradlew test` → verdes, incluido el nuevo `EstudioUnaLogicaTest`.

Nota honesta: 16 días desde cero para Medicina Humana es un esfuerzo
extremo (la carrera más competitiva de la UNA). El plan no promete
magia: concentra tus horas en Biología, Química, RM y RV (lo que más
pesa), nunca dejes una pregunta al azar (blanco 2 > error 0) y no
saltes el trámite de inscripción. Confirma siempre el Anexo 03 oficial
de tu convocatoria.

Batería: **572 ok ✓ — compilación y prueba en el teléfono: TUYAS.**

### M45-r13-r2 (v1.64.107) — fix de compilación del modo estudio

Los 4 errores de `ChatViewModel.kt` («Conflicting declarations: val
ESTUDIO_RONDAS») eran un duplicado que dejé yo al corregir el `const`
en la ronda anterior. Corregido: una sola declaración + guardián que
evita duplicados. Baja el ZIP v1.64.107 y compila — el resto del modo
estudio (plan, quiz, «cómo voy») no cambia.

## M45-r14 · «Mejóralo todo» — quiz por asignatura, repaso, baila y olvidar (v1.64.108)

Seis mejoras de alto valor. Qué probar después de compilar:

1. **Quiz por asignatura**: escribe «pregúntame de química» (o biología,
   física, matemática, historia, geografía, cívica, razonamiento verbal,
   razonamiento matemático). Marionett te dice cuántas preguntas hay de
   esa asignatura y arranca el quiz SOLO con ellas. «De todo» vuelve al
   plan completo.
2. **Repaso inteligente**: «repasa lo difícil» te muestra tus 10 temas
   más débiles con el porcentaje de dominio y te pregunta por el peor.
   (Necesita que ya hayas respondido quizzes: el dominio empieza en 0.)
3. **Baila por chat**: escribe «baila» (o «bailar», «danza», «muévete»)
   y el avatar 3D baila en el momento. Si le pides antes pausar la música
   o bajar el volumen, eso sigue ganando.
4. **Olvidar gustos**: si te equivocaste enseñándole un gusto, escribe
   «olvida que odio el reguetón» o «olvida que me gusta Ado» y lo quita
   de tu perfil musical (funciona sin tildes; «olvida que odio el
   reggaeton» también). «Qué sabes de mi música» confirma que ya no está.
5. **Banco ampliado 48→72 preguntas**: más preguntas por asignatura
   (matemática 12, biología 11, química/RM/RV 9, física 8, historia 6,
   geografía 5, cívica 3).
6. **CI con compilador real** (no lo ves en el teléfono, pero te protege):
   el workflow está en `analisis/ci/bateria.yml`. Para activarlo UNA vez:
   en la web de GitHub, botón «Add file» → «Create new file», nómbralo
   `.github/workflows/bateria.yml` y pega el contenido de ese archivo
   (mi conexión a GitHub no tiene permiso para crear workflows, por eso
   no pude dejarlo ya puesto). Desde ese momento, con cada cambio GitHub
   Actions compila el Kotlin con Gradle real y corre la batería de
   guardianes; si una versión mía rompiera la compilación (como pasó en
   v1.64.106), el fallo se ve en la pestaña Actions ANTES de que tú
   intentes compilar.

## M45-r15 · «Jornada real» — tu meta de 5–6 h por día (v1.64.109)

Contaste tú mismo: mínimo 5–6 horas de estudio al día. Marionett ahora
te arma la jornada y te lleva la cuenta. Qué probar:

1. **Plan por bloques**: «plan de estudio» → la jornada de HOY en 6
   bloques de 50 min con descansos de 10 (5 h efectivas, ≈6 h con los
   descansos), tema por bloque.
2. **Cronómetro**: al abrir un bloque, «empecé a estudiar»; al acabarlo,
   «terminé» → anota los minutos REALES. Si no cierras el bloque, no
   anota nada (no inventa tiempo). ¿Ya estudiaste sin cronómetro?
   «estudié 3 horas», «estudié 45 minutos», «estudié 2 horas y 30
   minutos».
3. **Meta y racha**: «cómo voy» → minutos de hoy contra la meta de 5 h,
   racha de días cumplidos y tu último simulacro.
4. **Simulacro completo**: «simulacro» → 48 preguntas con la matriz REAL
   del examen (biología 6, química 5, RM 6, RV 6, física 5, matemáticas
   10, historia 4, geografía 3, cívica 3). Responde con letra, o «blanco»
   si no sabes: vale 2 puntos como en el examen y no penaliza el dominio
   del tema. Al final: puntaje base de 480 con la regla real, guardado.
   «mis simulacros» para el historial. Dedícale ~96 min (2 min por
   pregunta), en silencio, como el examen.
5. **Método**: «cómo estudiar» → los 4 pasos activos de cada bloque:
   leer 15 min → recitar en voz alta 10 → quiz 20 → releer solo los
   fallos 5. El descanso es DESCANSO real: sin celular.
6. **Banco 90 preguntas**: entraron 18 nuevas (matemática 15, biología
   14, química 12, RM/RV 11, física 10, historia 7, geografía 6, cívica
   4) — por eso el simulacro siempre tiene de dónde escoger en cada
   asignatura.
7. Recordatorio: el CI con compilador real sigue PENDIENTE de activar
   (paso 6 de la r14) — la batería local no compila Kotlin; el workflow
   sí.

## M45-r16 · Marionett consciente de sus acciones y con autonomía (v1.64.110)

Marionett ya sabía quién era; ahora también sabe QUÉ HACE y decide sola
qué conviene. Qué probar:

1. **«¿Qué has hecho hoy?»** (o «¿qué acabas de hacer?») → te lista sus
   acciones ejecutadas con hora real, desde su registro local. Si aún
   no hizo nada, te lo dice SIN inventar.
2. **«¿En qué estás?»** (o «¿cómo va tu misión?») → se narra sola: su
   última acción, la misión (días para el examen, minutos de hoy contra
   la meta de 5 h, racha) y lo que haría si fuera por ella.
3. **«Propón algo»** (o «¿qué debería hacer?») → elige UNA sola acción,
   la más urgente de verdad: inscripción presencial si estás en la
   ventana del 4–12 de enero, el examen si es hoy, arrancar el bloque
   si la tarde va sin estudiar, salvar la racha de noche, un simulacro
   si lleva días sin rendir… y la propuesta queda en su registro.
4. **Todo lo que ejecuta queda anotado**: música, archivos, manos,
   estudio, baile, gustos olvidados, apps abiertas… «¿qué has hecho
   hoy?» después de una sesión de estudio lo demuestra.
5. **Iniciativa en los flujos**: al terminar un quiz o un simulacro te
   dice cómo va la jornada (minutos contra la meta) sin que preguntes.
6. Sigue sin fabular: si algo no lo ejecutó, no aparece en el registro;
   si la sugerencia no tiene datos, dice qué le falta.

## M45-r17 · Autonomía que habla primero y con memoria (v1.64.111)

La r16 la hacía responder; la r17 la hace tomar la palabra. Qué probar:

1. **Notificaciones de la misión**: sin abrir la app, Marionett puede
   avisar SOLO cuando hay algo urgente de verdad — la inscripción
   presencial (4–12 enero), la víspera del examen, una tarde sin haber
   arrancado, o tu racha en riesgo de noche. Nunca más de un empujón
   de misión cada 6 horas, respeta «silencia tus avisos», el tope
   diario y la noche. Si tu día va bien, calla.
2. **«¿Qué has propuesto?»**: su bitácora de decisiones — cada
   «propón algo» queda guardado con hora y ella te los lista. Una
   autonomía que recuerda lo que propuso.
3. **«¿En qué estás?»**: ahora también dice cuál fue su última
   propuesta, además de su acción y la misión con números.
4. **«¿Cómo va mi semana?»**: total de los últimos 7 días, en cuántos
   cumpliste la meta, tu mejor día (con nombre) y la racha. El patrón
   de la semana, no solo el día de hoy.
5. **«Propón algo»**: igual que r16, pero ahora cada propuesta pasa a
   la bitácora del punto 2.
6. El freno es deliberado: si tu día va cumplido y no hay nada
   administrativo, Marionett NO notifica — saber callarse también es
   autonomía.

## M45-r18 · Modo en segundo plano: el estudio te acompaña fuera del chat (v1.64.112)

Estudias en tus PDFs, apuntes o Anki, y Marionett sigue contando. Qué
probar:

1. **«Modo en segundo plano»** (o «estudia en segundo plano») → te va
   con una notificación persistente en la barra: cronómetro en marcha,
   minutos del bloque, meta del día y días al examen. Silenciosa: no
   suena, no vibra.
2. **Cambia de app tranquilo**: el cronómetro de la barra sigue
   avanzando (es tiempo REAL, no depende de que el chat esté abierto).
3. **Cierra el bloque desde la barra**: botón «Terminar bloque» →
   anota los minutos REALES en tu jornada y te deja la confirmación
   (hoy vs meta, racha). También puedes volver al chat y decir
   «terminé» — la notificación se retira sola.
4. **«Empecé a estudiar»** ahora SIEMPRE te acompaña con esa
   notificación; repetir «modo en segundo plano» con el bloque en
   marcha te dice cuánto llevas.
5. La honestidad de siempre: si nadie cierra el bloque, nada se anota
   — la notificación solo muestra el tiempo, no lo inventa.
6. Si Android no te dio permiso de avisos a Marionett, la barra no
   podrá mostrarla: dale permiso de notificaciones y listo.

## M45-r19 · La barra evoluciona: bloque N, descanso y bloque olvidado (v1.64.113)

La notificación del estudio ya no es estática. Qué probar:

1. **Bloque N de 6**: la barra te dice qué bloque de la jornada va en
   marcha (con 100 min ya anotados hoy → «bloque 3 de 6») y el estado
   de la meta: «faltan X» o «META CUMPLIDA (esto es extra)».
2. **Descanso cronometrado**: al cerrar el bloque —botón «Terminar
   bloque» o «terminé» en el chat— la barra pasa al descanso de 10 min
   y lo cronometra. Sin celular, recuerda. Al arrancar el bloque
   siguiente («empecé a estudiar») la barra vuelve al cronómetro del
   bloque.
3. **Refresco en vivo**: cada mensaje que le mandes (cualquier cosa)
   actualiza la barra con tus minutos reales.
4. **Bloque olvidado**: si dejas el cronómetro abierto 4 horas o más,
   Marionett te avisa UNA vez al día: «No anoto nada sin tu orden».
   Ciérralo tú («terminé» o el botón) — ella jamás inventa tiempo.
5. La consciencia lo nombra: pregúntale «¿qué sabes hacer?» y verás la
   línea del descanso y del aviso honesto.

