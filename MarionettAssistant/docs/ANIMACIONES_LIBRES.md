# Animaciones libres para Marionett — qué existe de verdad

> **Corrección (1.7):** la conclusión operativa de este documento (no empaquetar `.vrma` de
> terceros) sigue en pie, pero el «obstáculo técnico» era falso: **no hacía falta el plugin de
> pixiv ni subir el motor**. En la 1.7 hay un cargador propio, `assets/js/vrma-loader.js`, y la
> app reproduce `.vrma` importados desde el teléfono. Ver `analisis/ANIMACIONES_ENCONTRADAS.md`.

Fecha: 3 de noviembre de 2026. Estado: **investigación cerrada, nada añadido al proyecto**.

Esta nota responde a la decisión «bailes procedurales ahora + buscar animaciones libres
después». Aquí está lo que se encontró, con licencia comprobada en la fuente, y por qué
todavía **no** se ha metido ningún archivo `.vrma` en la app.

## Resumen en una línea

Sí hay animaciones usables, pero **no existe un paquete de bailes `.vrma` con licencia
permisiva listo para descargar y empaquetar**. Las dos vías limpias son convertir nosotros
mismos material CC0/CC-BY (Quaternius, KayKit, AIST++) o pedir permiso a pixiv. Las dos
exigen antes un cargador de `.vrma` que la app **no tiene**.

## Lo que se revisó, fuente por fuente

| Fuente | Contenido | Licencia real | ¿Se puede empaquetar en la app? |
|---|---|---|---|
| **VRoid Project (pixiv), BOOTH** — «VRM Animation 7 tipos» | 7 `.vrma`: cuerpo completo, saludo, V, disparar, giro, pose de modelo, sentadilla (3,29 MB) | Gratis, comercial, **con crédito obligatorio**: «Character animation credits to pixiv Inc.'s VRoid Project». Copyright sigue siendo de pixiv | **No recomendable**: prohíbe «redistribuir el movimiento o sus derivados en un estado del que se puedan extraer sin permiso». Un `.vrma` dentro de un APK es exactamente eso: se puede extraer |
| **Quaternius Universal Animation Library 1 y 2** | 120+ animaciones de rig humanoide (locomoción, combate, *emotes*); formato FBX/GLB/Blend | **CC0 1.0** (verificado en quaternius.com) | **Sí**, si se convierten a `.vrma`. La versión gratuita es el 60–70 % del paquete |
| **KayKit Character Animations (Kay Lousberg)** | 161 animaciones humanoides, incluye **Dance**, Cheer, Wave, Sit, Lay Down; glTF/FBX | **CC0 1.0** (itch.io y OpenGameArt) | **Sí**, misma condición: convertir |
| **AIST++ (mocap de baile)** | Bailes reales acompasados con música | **CC BY 4.0** (crédito obligatorio) | **Sí**, convirtiendo BVH → `.vrma`. Es la fuente que más se parece a lo que hace Nerumi |
| **CMU Graphics Lab Motion Capture** | 2 503 tomas, incluye bailes | Uso libre, copia/mezcla/redistribución permitidas, **prohibido vender los datos solos**, se pide acreditar | Sí, con crédito y sin vender el dataset |
| **`sanamiy/open-vrma`** (GitHub) | Herramientas MIT que convierten CMU, Quaternius y KayKit a `.vrma` con metadatos por movimiento | Herramientas **MIT**; el dataset que producen hereda CC0/CMU | El **dataset no está publicado**: el repositorio dice que va a Hugging Face, y `sanamiy/open-vrma` **no existe** allí todavía (comprobado por API). Habría que ejecutar su toolchain (Node) nosotros |
| **Mixamo (Adobe)** | Bailes y emotes abundantes | Gratis con cuenta, pero **prohíbe redistribuir** los archivos y no es CC0 | No |
| **Repos de ejemplo de three-vrm** | Un único `test.vrma` de 11 KB | MIT (código), sin biblioteca de movimientos | Solo sirve para probar el cargador |
| **Packs de VRChat / VRCMods, MMD** | Cientos de bailes de fama dudosa («no los creé, solo los empaqueté») | Sin licencia verificable; muchos son coreografías de terceros | No: es justo el riesgo legal que conviene evitar |

## El obstáculo técnico (esto es lo que bloquea, no la licencia)

1. **El motor empaquetado no sabe leer `.vrma`.** El `three-vrm.module.js` de la app es la
   versión **2.0.3** y no trae `VRMAnimationLoaderPlugin` (comprobado: 0 apariciones de
   `VRMAnimation` en el archivo).
2. **El plugin oficial no tiene esa versión.** `@pixiv/three-vrm-animation` empieza en
   **2.1.0** (no existe 2.0.3 en npm). Para usarlo habría que subir el motor a 2.1.3 o a 3.x,
   y eso toca el mismo archivo que hoy sostiene el avatar, la mirada, el idle y los gestos.
3. **Alternativa sin tocar el motor:** escribir un cargador `.vrma` mínimo propio. El formato
   es un glTF normal con la extensión `VRMC_vrm_animation`, que solo dice «este nodo es este
   hueso humanoide»; con eso se construyen pistas de rotación y se aplican al `vrm.humanoid`.
   Unas 250–350 líneas de JavaScript, sin dependencias nuevas. Pierde expresiones faciales y
   mirada dentro del clip, que Marionett ya maneja por su cuenta de todos modos.

## Recomendación, por orden de coste

1. **Ahora (ya hecho):** seguir con los 5 bailes procedurales y los 11 gestos. Cuestan cero
   bytes, no tienen licencia y responden al ritmo estimado. Es lo que la 1.6 entrega.
2. **Siguiente etapa (barata y limpia):** cargador `.vrma` mínimo propio + **un** baile CC0 de
   Quaternius o KayKit convertido, como prueba de concepto. Si el resultado convence, añadir
   más. Nada de esto rompe la licencia de nadie.
3. **Etapa posterior (la más «Nerumi»):** AIST++ → `.vrma` con `bvh2vrma`. Son bailes reales,
   CC BY 4.0: basta acreditar «Dance motions: AIST++ Dance Motion Dataset (CC BY 4.0)» en
   Ajustes → Acerca de y en el README.
4. **No hacer:** empaquetar el paquete de pixiv. Es gratis y bonito, pero sus términos chocan
   con distribuirlo dentro de un APK. Si algún día se quiere, hay que pedir permiso por el
   formulario de soporte de pixiv.

## Si se retoma: qué haría falta

- Cargador `vrma` en `AvatarWebView.html`, cargando los clips desde `assets/anim/`.
- Un cargador de archivos en Ajustes para que la persona **importe sus propios `.vrma`**
  (así quien haya descargado el paquete de pixiv por su cuenta lo usa bajo su propio
  consentimiento, sin que la app lo redistribuya).
- Pesar el coste en tamaño: cada baile de 15 s ronda 100–500 KB; cinco bailes ~1,5 MB.
- Probar en el Poco X7 Pro que la mezcla de un clip `.vrma` con el idle no congele huesos
  (`autoUpdateHumanBones = false` sigue siendo el detalle delicado).
