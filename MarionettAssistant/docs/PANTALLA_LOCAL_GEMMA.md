# Pantalla local con Gemma 4 E2B

## Decisión de producto

- **Pantalla:** Gemma 4 E2B se ejecuta siempre en el teléfono, haya internet o no. La captura nunca se enruta a Groq, Gemini Live ni a otro servicio de inferencia remoto.
- **Chat habitual:** el botón de motor permite elegir Automático, Groq o Gemma local; la elección se conserva entre aperturas. Groq manual requiere internet y API configurada y no cambia a Gemma automáticamente. Gemma manual no envía el chat a Groq y bloquea búsquedas web. Automático conserva el enrutado previo. Pantalla y WhatsApp siguen siendo locales sin importar esta preferencia.
- **Sin inferencia continua:** Android mantiene una captura temporal de baja resolución y actualiza el último fotograma como máximo una vez por segundo. Gemma solo se ejecuta cuando la persona formula una pregunta.
- No hace falta Cloud Run, Firebase App Check, una clave Gemini ni un endpoint de tokens. Se retiró el andamiaje Gemini Live/Cloud Run para que la ruta de pantalla no dependa accidentalmente de esos servicios.

## Flujo implementado

1. La app comprueba que Gemma está instalado y verificado, y que Android informa suficiente RAM libre (2.500 MB antes de iniciar).
2. Se muestra un consentimiento propio y después el selector oficial de MediaProjection de Android. La persona elige ventana/app o pantalla, según lo que ofrezca Android.
3. `ScreenShareSessionService` captura fotogramas localmente, los limita a un máximo de 1.280 px en su lado mayor y conserva solo el JPEG más reciente en memoria volátil.
4. Al enviar una pregunta, la app toma una copia del fotograma y llama a `LocalModelRepository.analyzeScreen`, que pasa `Content.ImageBytes` y el texto a LiteRT-LM. No adjunta historial, recuerdos ni herramientas; no guarda pregunta, respuesta o imagen en Room.
5. Al terminar el análisis, al cerrar la sesión o al producirse un error, se ponen a cero los buffers de imagen y se borra el último fotograma.
6. La notificación persistente de Android permite detener la captura. También se puede detener desde el botón de Marionett o el indicador del sistema.

## Núcleo de personalidad

`PersonaKernel` genera dos variantes de una única identidad: prompt detallado para Groq y prompt compacto con tres ejemplos en español para Gemma local. En Groq, el system se vuelve a colocar en `messages[0]` en cada petición; en LiteRT-LM se envía por separado como `systemInstruction` de `ConversationConfig`. El historial tiene límites propios (20 turnos online y hasta 12 mensajes locales), por lo que recortarlo no elimina ni desplaza la personalidad.

Esto reduce la deriva, pero no vuelve determinista a un modelo generativo: ningún prompt puede garantizar que cada respuesta conserve el tono perfectamente. La app no añade marcadores ocultos ni solicita cadena de pensamiento; las respuestas de seguridad pueden priorizar la claridad y la empatía sobre el personaje.

## Voz opcional

Durante esta modalidad, si el usuario mantiene activado su micrófono y da permiso, la app intenta usar exclusivamente `SpeechRecognizer.createOnDeviceSpeechRecognizer`. No cambia a un reconocedor remoto si Android no ofrece reconocimiento on-device; en ese caso, la captura de pantalla sigue funcionando y se puede escribir la pregunta. No se guarda ni se registra el transcript en Logcat o en Room. La escucha se pausa al pasar a segundo plano, y el botón de micrófono conserva la preferencia manual.

La disponibilidad del reconocimiento on-device depende de la versión/configuración del teléfono y del modelo local de voz de Android. La API requiere Android 12 o posterior; en versiones/dispositivos que no la expongan se debe escribir.

## Requisitos del modelo y del dispositivo

- Descarga del modelo: Gemma 4 E2B cuantizado, alrededor de 2,59 GB. La descarga requiere conexión y datos/espacio de almacenamiento; el análisis posterior de pantalla se ejecuta localmente.
- Se valida el tamaño y SHA-256 del archivo antes de habilitar la ruta.
- Se recomienda un Android reciente con 8 GB o más de RAM. La app vuelve a revisar memoria antes del análisis y evita iniciar si la memoria es insuficiente.
- LiteRT-LM fijado en el proyecto: `0.17.1`. La API Java del AAR se inspeccionó y ofrece `EngineConfig` con `visionBackend`, `Content.ImageBytes` y `Contents.of(...)`.

## Consentimiento que verá el usuario

La app informa que Android abrirá su selector, que la captura y el análisis son locales, que no se envía audio ni pantalla a la nube, que la voz es opcional y on-device, y que se puede escribir si la voz no está disponible. Recomienda no mostrar datos sensibles innecesarios.

## Pruebas pendientes en un dispositivo real

1. Compilar con Android SDK Platform 36 configurado.
2. Descargar/verificar Gemma y probar en un teléfono con suficiente RAM; revisar GPU y fallback CPU de LiteRT-LM.
3. Con internet y sin internet, iniciar una sesión, preguntar por texto y confirmar que la pregunta/respuesta no aparecen en el historial de chat ni en Room.
4. Confirmar que cada consulta usa el fotograma más reciente y que no hay inferencia antes de preguntar.
5. Probar permiso de captura cancelado, ventana/app, pantalla completa, rotación/redimensionado, detención por los tres controles, salir/volver a primer plano y errores de falta de memoria.
6. En un Android compatible, comprobar que el micrófono usa el recognizer on-device; en uno no compatible, confirmar que escribir funciona y no se inicia un proveedor remoto. Probar apagado manual persistente y pausa en segundo plano.

**Estado de validación:** la API multimodal está verificada a nivel de dependencia, pero esta migración todavía no se ha compilado con Android SDK ni probado en hardware. No afirmar que el flujo ya funciona en un teléfono hasta completar esas pruebas.
