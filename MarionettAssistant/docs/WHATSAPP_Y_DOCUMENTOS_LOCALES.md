# WhatsApp y documentos locales

## WhatsApp: automatización opt-in

- La vía es un `AccessibilityService` de Android, no una conexión a los servidores ni a la base privada de WhatsApp.
- Android solo lo activa después de que el usuario lo habilite en Ajustes → Accesibilidad y confirme el aviso dentro de Marionett. La automatización tiene además un interruptor local de pausa. La preferencia no se incluye en backups ni transferencias Android: en otro teléfono se requiere consentimiento nuevo.
- Está restringida al paquete de WhatsApp estándar (`com.whatsapp`). Solo arma una respuesta si el usuario escribe un mensaje que empieza con `@Marionett` en el chat abierto y toca el botón Enviar de WhatsApp. No se activa al pulsar Enviar del teclado. El comando debe aparecer como un mensaje nuevo y queda visible en la conversación.
- Marionett toma texto expuesto por la interfaz visible y lo pasa a Gemma local, sin historial de Room, memoria, herramientas, Groq ni otro servicio de nube. No accede al historial completo ni a archivos multimedia privados.
- La respuesta se envía automáticamente al mismo chat, pero solo si el comando sigue visible, el encabezado del chat coincide, el campo está vacío y Android expone controles reconocibles. Si alguna comprobación falla, no envía; puede dejar una respuesta como borrador. Los cambios de interfaz de WhatsApp pueden interrumpir la función.
- La respuesta no es determinista. El usuario debe revisar la conversación después del envío. Si Gemma no está instalada o hay poca RAM, no se envía nada.

## Mensajes de WhatsApp programados

- Se puede programar un envío único con número internacional, texto, fecha/hora local y el título exacto que aparece en el encabezado del chat. Comprueba por separado que el número corresponda a ese título: nombres duplicados pueden ser ambiguos. No requiere permiso de Contactos.
- El envío se intenta con WorkManager y Accesibilidad local; Android puede retrasar WorkManager o bloquear el inicio de WhatsApp en segundo plano. El intento automático solo se hace si el servicio sigue habilitado, el teléfono está interactivo **y desbloqueado** (`KeyguardManager`, añadido en 1.1). La notificación de respaldo abre el chat con el texto preparado; si no se puede automatizar, el usuario debe revisarlo y pulsar Enviar.
- **Desde 1.1 el servicio reintenta durante 15 segundos** en lugar de fallar a la primera: WhatsApp puede tardar en cargar el chat, el compositor o el botón. Solo se pulsa Enviar cuando coinciden título, texto y botón; el resto de desenlaces espera y, al agotarse el plazo, deja el mensaje para revisión.
- **Diagnóstico por etapas:** cada programación guarda un código corto (`worker_started`, `wa_open_requested`, `service_claimed`, `root_found`, `title_ok`, `text_ok`, `send_found`, `click_ok`) o el motivo del no envío (`screen_off`, `keyguard_locked`, `accessibility_off`, `whatsapp_missing`, `service_timeout`, `title_mismatch`, `text_mismatch`, `send_not_found`, `click_failed`, `wa_open_failed`, `cancelled`). Se muestra traducido en **Ver o cancelar**. Nunca se guarda texto, número ni título del chat: solo el código.
- Antes de pulsar Enviar, Marionett exige que el título del chat y el texto del compositor coincidan con la programación. Si no coinciden o no se reconoce el botón, no envía y deja un aviso para revisión. WhatsApp Business no está incluido.
- Los mensajes y destinatarios se guardan solo en preferencias privadas/WorkManager y se excluyen de backups y transferencias. No pasan por Groq, Gemma ni otro servicio de nube. Se pueden consultar y cancelar desde Marionett.

## Archivos

El selector SAF de Android deja que el usuario elija el archivo; Marionett no explora el almacenamiento por su cuenta.

- TXT, Markdown y CSV: extracción de texto limitada a 4.500 caracteres.
- DOCX: extracción local de texto de `word/document.xml`.
- XLSX: valores de hasta cinco hojas y cadenas compartidas, con límites de tamaño del ZIP.
- PDF: renderizado local de las primeras cinco páginas a imágenes y análisis visual con Gemma.
- PNG, JPEG, WebP, BMP y otros formatos decodificables por Android: compresión en memoria y análisis local con Gemma.
- Otros formatos: Marionett ofrece abrirlos con una app compatible instalada; no promete interpretarlos.

El análisis documental nuevo no persiste el contenido en la base de chat o memoria. El flujo anterior **Importar TXT a memoria** sigue separado y conserva su aviso: sus recuerdos pueden incluirse en solicitudes del chat normal a Groq.

### Referencias y citas locales

- TXT, Markdown y CSV se envían a Gemma con marcadores `Línea N`; DOCX usa `Párrafo N`; XLSX incorpora hoja y referencias de celda; las imágenes de un PDF se etiquetan por número de página.
- La instrucción local pide citar el archivo y la ubicación disponible, y prohíbe inventar referencias. Un archivo truncado o ilegible debe indicarse. Los nombres y contenidos se consideran datos no confiables.
- Las referencias son orientativas y dependen de la extracción: no sustituyen revisar el original, especialmente en hojas con fórmulas, PDF escaneados o formatos dañados.

## Tareas y rutinas locales

- Desde el resultado de un análisis local de documento o pantalla, la persona puede abrir un formulario para proponer un recordatorio; también se crean tareas y rutinas desde **Tareas y rutinas locales**. Guardar requiere pulsar el botón de confirmación.
- El registro (título, fecha/hora, etiqueta/cita de origen editable y estado) se guarda en preferencias privadas de este dispositivo y se excluye de copias de seguridad y transferencias Android. Se puede copiar una cita como `Línea 12`; no se guarda el documento ni la captura como fuente.
- Los avisos usan WorkManager y notificaciones locales; no son alarmas exactas. Android, el ahorro de batería, permisos o el fabricante pueden retrasarlos o impedirlos. La app muestra que solicitó la notificación, no que una persona la recibió.
- Las rutinas recurrentes se calculan en hora local y se reprograman tras cada ejecución; un cambio de zona horaria, reinicio/actualización, restricciones del sistema o desactivar notificaciones puede afectar el horario. Se pueden desactivar desde el registro.
- Crear, cancelar o completar una tarea no ejecuta acciones externas ni envía mensajes.

## Pruebas en un dispositivo

1. Instala y verifica Gemma local. Activa la automatización desde Marionett y concede el servicio en Ajustes de Accesibilidad.
2. En un chat de WhatsApp, escribe `@Marionett resume los últimos mensajes` y toca el icono Enviar de la app. Comprueba que el comando aparezca como un mensaje nuevo, que llegue una sola respuesta generada localmente y que un mensaje normal sin el prefijo no produzca respuesta.
3. Mientras Gemma procesa, cambia de chat o escribe otro borrador. Marionett no debe insertar ni enviar la respuesta en el otro chat ni sobrescribir el borrador.
4. Pausa la automatización desde Marionett; comprueba que no procese el siguiente comando. Verifica también que deshabilitar el servicio en Ajustes impida toda automatización.
5. Programa un mensaje de prueba a un número de prueba al menos cinco minutos en el futuro. Escribe el título del chat exactamente como aparece en WhatsApp; verifica el intento con pantalla desbloqueada, la notificación de respaldo si Android bloquea el inicio, la cancelación antes de la hora y que un título incorrecto impida el envío. Repite con la pantalla bloqueada: ahora debe quedar como `keyguard_locked` en lugar de intentarlo y fallar.
6. **Si no se envía, abre «Ver o cancelar» y lee la última etapa.** Interpretación rápida:
   - `service_timeout` → ningún servicio de Accesibilidad reaccionó: revisar Ajustes → Accesibilidad, inicio automático y ahorro de batería del fabricante (MIUI/HyperOS suele matarlo).
   - `title_mismatch` / `text_mismatch` → el chat o el borrador no eran los configurados; no se envió nada, que es lo correcto.
   - `send_not_found` / `click_failed` → la versión de WhatsApp instalada expone el botón de otra forma; hace falta revisar los selectores con esa versión.
   - `wa_open_failed` / `keyguard_locked` / `screen_off` → Android no permitió la apertura; el respaldo es la notificación.
   `click_ok` solo acredita que se pulsó Enviar, **no** que WhatsApp haya entregado el mensaje.
7. Selecciona un TXT, DOCX, XLSX, PDF de más de cinco páginas y una imagen. Confirma que el análisis se hace con Gemma, que el PDF informa el límite y que ningún archivo o resultado aparece en Room. Selecciona un formato no compatible y comprueba el selector de apps.

Estas rutas requieren validación real con la versión de WhatsApp, el idioma del teléfono y el dispositivo objetivo; la implementación no se ha compilado ni probado en hardware en este entorno porque falta Android SDK.
