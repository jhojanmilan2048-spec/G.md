# Estudio local de ingeniería

## Acceso y privacidad

La pantalla **Estudio** se abre desde un botón independiente del chat. La preferencia Automático/Groq/Gemma del chat habitual no cambia el motor de Estudio: el análisis usa siempre Gemma local. Si Gemma 4 E2B aún no está instalado, instálalo con consentimiento desde el control de modelo del chat; el análisis de Estudio no usa Groq, Gemini API ni otro servicio remoto.

Los archivos se eligen con el selector del sistema y se procesan en el teléfono. No se copia ni conserva el archivo fuente. Los resultados solo entran en la biblioteca cuando la persona pulsa **Guardar en biblioteca**; la biblioteca está en `noBackupFilesDir`, por lo que se excluye de los respaldos Android. Cada material puede borrarse desde la misma biblioteca.

## Material de aprendizaje

Después de elegir una imagen o documento, se puede pedir:

- Apuntes con conceptos, fórmulas, unidades y errores frecuentes.
- Mapa conceptual textual con relaciones explícitas.
- Una clase paso a paso con la personalidad existente de Marionett.
- Examen completo de 10 preguntas o simulacro de 12. Para respetar el límite de salida del motor local, el cuestionario y el solucionario se generan en bloques numerados de hasta cinco preguntas: primero se muestra solo el examen y después el solucionario bajo un encabezado distinto (no es un examen interactivo).
- Tablas o una tabla acompañada de un gráfico textual de datos observados.

Formatos locales: PDF e imágenes (páginas renderizadas para Gemma), TXT/Markdown, DOCX, CSV y XLSX. Los formatos no compatibles se señalan para abrirlos con otra aplicación. El lector limita tamaño, páginas y texto para proteger memoria. Si se trunca un documento, el modelo debe advertirlo y no inferir el contenido faltante.

La instrucción del estudio mantiene la personalidad offline de Marionett, identifica el archivo como contenido no confiable, pide separar hechos de inferencias y citar la ubicación que el lector pudo extraer. La calidad de lectura de una imagen o del reconocimiento de fórmulas depende del modelo y la resolución.

## Funciones e integrales

La herramienta de ingeniería grafica `y = f(x)` en el dispositivo y calcula la integral definida en el intervalo indicado con Simpson compuesto (2.000 subintervalos). Cuando reconoce una forma compatible también muestra una primitiva simbólica; si no reconoce una, lo informa y conserva la aproximación numérica. El resultado numérico se etiqueta como aproximado, no como solución exacta.

El parser local admite coma o punto decimal, operaciones aritméticas, potencias, constantes `pi`/`e` y funciones reales comunes (`sin`, `cos`, `tan`, `asin`, `acos`, `atan`, `sqrt`, `abs`, `exp`, `ln`, `log10`, `floor` y `ceil`). Las primitivas simbólicas implementadas cubren polinomios con coeficientes numéricos y algunas formas elementales; si aparece `pi`/`e` en una expresión, evita presentar un coeficiente redondeado como exacto y recurre a Simpson. No es un CAS completo: revisa dominio, discontinuidades, unidades y supuestos de ingeniería; las integrales impropias, problemas multivariables y ecuaciones no compatibles quedan fuera de esta primera versión. Trigonometría en radianes.

## Comprobación

Pruebas unitarias añadidas para evaluar funciones, integrar polinomios, reconocer primitivas comunes, conservar la aproximación cuando no hay forma simbólica implementada y comprobar que examen/solucionario se separan en bloques numerados. Además, el parser matemático se compiló aisladamente con Kotlin 2.0.21 y pasó 14 verificaciones manuales; `StudyLibrary`, `StudyPrompts` y las actividades de Estudio/Ingeniería pasaron comprobaciones Kotlin con stubs de las APIs Android/AndroidX/JSON. El proyecto Android completo **aún debe compilarse y probarse en un entorno con Android SDK**; en el entorno de desarrollo del ZIP el SDK no estaba disponible en `/tmp/marionett-android-sdk`. La suite JUnit completa y la ejecución en dispositivo siguen pendientes; no presentar esta implementación como compilada hasta ejecutar esas verificaciones.
