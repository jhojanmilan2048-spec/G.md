# Instrucciones para agentes que trabajen en este repositorio

Antes de editar código, lee `docs/AI_HANDOFF.md` completo y luego la guía de la función que vayas a tocar. Este archivo es solo un índice de reglas; el handoff contiene el contexto del producto y el estado reciente.

## Límites no negociables

- Regla de desarrollo y producto: **no gastar dinero**. No hagas llamadas reales de Groq, búsquedas web remotas, despliegues, compras ni descargas de servicios con costo para probar código. La única excepción aprobada es la sesión Shimeji activada por palabra clave: después de activarse se puede enviar a Groq el texto transcrito y el contexto temporal; no se envía audio crudo y puede consumir cuota/costo. Tampoco hagas una llamada real de esa modalidad sin autorización expresa para esa prueba concreta.
- No pongas ni solicites API keys, tokens u otras credenciales en el chat, el código, los documentos o el ZIP. `local.properties` es local y debe seguir fuera del empaquetado. No confundas `BuildConfig` con almacenamiento seguro de secretos.
- La ruta de pantalla, Estudio y WhatsApp debe permanecer en Gemma local, con o sin Internet. WhatsApp no debe usar Groq, la memoria de Marionett ni servicios remotos.
- El reconocimiento de la palabra clave y la transcripción de voz deben permanecer on-device. Si no existe reconocimiento local compatible/español, avisar y no activar una ruta remota. El audio crudo nunca se envía a Groq.
- En Shimeji, Groq solo recibe texto/contexto después de la palabra clave y no hay fallback a Gemma en esa sesión. La preferencia del chat habitual no debe alterar pantalla, Estudio, WhatsApp ni Shimeji.
- Mantén el consentimiento explícito, las exclusiones de backup y los límites de almacenamiento/retención ya acordados. No registres contenido privado de chats, mensajes o capturas en Logcat.
- La automatización de WhatsApp es opt-in y restringida al paquete estándar `com.whatsapp`. No debilites la comprobación del destinatario, título, borrador y control Enviar para forzar un envío. Un borrador sin confirmación es más seguro que enviar al chat equivocado.

## Forma de trabajar

- Haz cambios pequeños y analiza los call sites, lifecycle, callbacks y rutas de permisos antes de editar. `ChatActivity` es extensa; evita reescrituras masivas y conserva la interacción del avatar/chat.
- Distingue siempre **implementado en código**, **comprobado estáticamente**, **compilado**, **probado en dispositivo** y **reportado por la persona usuaria**. No afirmes compilación o ejecución Android si no ocurrió.
- Ejecuta primero pruebas unitarias dirigidas y verificaciones estáticas. Cuando haya SDK/JDK, corre compilación, tests, lint y, si procede, pruebas instrumentales. Si el entorno no permite compilar, anota exactamente qué falta y qué sí se comprobó.
- Actualiza `docs/INSTRUCCIONES_PRUEBA.md` y/o `docs/AI_HANDOFF.md` si cambia una decisión, el estado de validación, un permiso, la privacidad o el estado del problema WhatsApp.
- Al preparar un ZIP, excluye `local.properties`, credenciales, APK/AAB, directorios de build/caché y conserva `gradlew` ejecutable. Comprueba el ZIP con `unzip -t`.

## Trabajo prioritario conocido

La versión 1.1 (31/10/2026) **compila, pasa 53 pruebas unitarias y deja Lint en 0 errores** con JDK 21 + Android SDK 36. Ese estado está verificado; la ejecución en hardware no.

La programación de WhatsApp ya no falla a la primera: usa un bucle de reconciliación de 15 s, comprueba el bloqueo de pantalla y guarda un código de etapa (`WhatsAppSendDiagnostics`) visible en «Ver o cancelar». **Falta confirmarlo en el dispositivo de la persona usuaria** (Xiaomi/Redmi/POCO; siguen faltando modelo, Android/HyperOS y versión de WhatsApp). Antes de tocar este flujo, lee `docs/AI_HANDOFF.md` §6.

Reglas al modificarlo: no relajar la validación de título/texto/botón, no quitar la confirmación, y **no guardar texto, número ni título del chat en los diagnósticos** — solo códigos.
