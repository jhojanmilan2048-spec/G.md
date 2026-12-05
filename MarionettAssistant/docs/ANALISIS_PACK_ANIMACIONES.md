# Análisis del pack de animaciones — cada clip reproducido

> **Método (no fue por el nombre):** cada `.vrma` se abrió, se **reprodujo
> cuadro a cuadro** (cinemática directa sobre sus60-52 huesos) y se midió su
> movimiento real: duración, energía, balanceo vertical (BPM), desplazamiento
> y altura de las manos. Con eso + las hojas de poses renderizadas se describe
> lo que el cuerpo **hace de verdad**.
>
> Fuente: `pack-final.zip` (subida de la usuaria al repo `Marionett-`).
> Fecha: 5 de diciembre de 2026. Total: **55 clips** = 18 bailes + 31
> idle/gestos + 3 sentadas + 3 tutorial.

---

## A. BAILES (18) — con su ritmo medido y la música que encaja

| # | Clip | Dur. | Qué hace (reproducido) | Ritmo medido | Música perfecta |
|---|------|------|--------------------------|--------------|-----------------|
| 1 | `Dance10-rickroll` | 12.8 s | Se queda en el sitio; brazos bajos haciendo guiños y balanceo de cadera (el point-and-sway de «Never Gonna Give You Up») | ~66 BPM suave | **Pop ochentero ~110-115** (la propia Rickroll; el clip se toma su tiempo) |
| 2 | `Dance13-boogie` | 5.5 s | Enérgico: brazo arriba, pierna en alto, zancadas y círculos de brazo | muy activa | **Disco-boogie ~115-120** (Stayin' Alive, leotardos y brillo) |
| 3 | `Dance2-poke` | 13.2 s | Piernas abiertas, brazos al lado empujando/señalando al ritmo | ~104 BPM | **Funk/hip-hop ~100-105** (pointing electro-funk) |
| 4 | `Dance20-swim` | 7.6 s | Brazos barriendo por encima y cruzando el cuerpo (nado de pecho estilizado) | ~80 (medio tiempo) | **Soul/funk ~95-105** (cumbia-soul de playa) |
| 5 | `Dance26-jiggle` | 9.5 s | Compacto: codos a la cintilla, temblor de hombros y pasitos cortos | ~107 BPM | **Pop/funk ~105-110** (shimmy de comedia) |
| 6 | `Dance36-tetowiggle` | 6.0 s | Brazos flexionados arriba y ondulación corta de torso, casi sin moverse del sitio | ~111 BPM | **Kawaii-pop ~110** (wiggle tierno) |
| 7 | `Dance38-caramelldansen` | 2.0 s (bucle) | Manos junto a la cabeza agitándose (orejas de conejo) — ¡la pose Caramelldansen! | ~122 BPM | **Happy-hardcore ~160-165** (Caramelldansen original; el bucle encaja a mitad) |
| 8 | `Dance39-macarena` | 8.2 s | Secuencia de brazos: fuera → doblado → cabeza → cadera (la Macarena paso a paso) | ~117 BPM | **Latín pop ~103-115** (La Macarena de Los del Río) |
| 9 | `Dance43-boom-boom-bass` | 8.2 s | El más potente: brazos por encima, inclinones profundos y zancadas anchas | golpes lentos + agitación | **Bass-house/EDM ~124-128** (el «boom boom» grande) |
| 10 | `Dance44-luxe-fit` | 8.4 s | Pose de modelito: brazos flexionados arriba, caderas marcadas, controlado | poses con tempo | **Electro-pop de pasarela ~115-120** (fashion/fitness) |
| 11 | `Dance46-lets-groove` | 1.0 s (bucle) | Bucle rápido: inclinón + brazo en estocada | ~125 BPM | **Funk-disco ~115-120** (Earth & Fire — Let's Groove) |
| 12 | `Dance47-lets-groove-2` | 1.0 s (bucle) | Bucle: brazos doblados arriba con rebote | ~125 BPM | igual que la anterior, variante más «arriba» |
| 13 | `Dance48-honeypie-up` | 8.4 s | Brazos en V arriba + rebote alegre (miel para arriba) | ~115 BPM | **Bubblegum/kawaii ~110-115** (Honey Pie) |
| 14 | `Dance49-girls-secret-room` | 4.2 s | Codos a la cintura, manos abajo, balanceo corto y secreto | ~115 BPM | **K-pop ~115-120** (secret-room cute) |
| 15 | `Dance5-popular` | 4.8 s | Sutil: balanceo con brazos sueltos, actitud «la popular» | ~124 BPM | **Pop bailable ~120-125** (Mean-girls pop) |
| 16 | `Dance50-boombastic` | 15.0 s | Lento y ancho: brazos extendidos y balanceo largo — el más relajado | ~44 (medio tiempo) | **Reggae-fusion ~85-95** (Shaggy — Boombastic, tal cual) |
| 17 | `RareDance12-dai-dai` | 12.4 s | Brazos en V arriba con rebote y pasos laterales | ~111 BPM | **Pop latino ~115-125** (Aserejé/The Ketchup Song) |
| 18 | `RareDance3-california` | 10.2 s | El más movido de todos (energía ×2): brazos abiertos, giros y zancadas | ~111 BPM | **West-coast/G-funk ~100-110** (California love) |

**Regla rápida para mezclar música:** el BPM medido es el *latido del
cuerpo* del clip; busca canciones ±10 % de ese número y encajarán sin
retoques. Los bucles de1 s (`lets-groove`) están hechos para repetirse
con el loop de la canción.

---

## B. IDLES Y GESTOS (31) — para qué situación sirve

| Clip | Qué hace (reproducido) | Situación ideal en Marionett |
|------|------------------------|------------------------------|
| `KA_Idle01_breathing` | Casi quieto; pecho sube/baja (energía mínima 0.04) | **Reposo base** — cuando no pasa nada |
| `KA_Idle02_LookLeftAndRight` | Gira la cabeza mirando a los lados | **Curiosidad** — espera, escanea, «¿alguien?» |
| `KA_Idle05_Stretch` | Brazos arriba y estirón completo | **Buenos días** — al despertar / tras rato quieto |
| `KA_Idle08_ComeUpWithAnIdea` | Mano al mentón, luego brazo arriba (¡idea!) | **Insight** — responde algo ingenioso o propone |
| `KA_Idle09_Waiting` | Mira el reloj imaginario, peso de un lado a otro | **Impaciencia** — cuando ella espera algo de ti |
| `KA_Idle16_WaveHands` | Brazos arriba agitando (saludo largo) | **Saludo llamando** — «¡por aquí!» |
| `KA_Idle18_Shy` | Se esconde, brazos al cuerpo, mirada baja | **Vergüenza** — cumplidos intensos |
| `KA_Idle19_ShyRefusal` | Mano cruzada negando suave | **«No, no» amable** — rechazo sin enfado |
| `KA_Idle20_TriplePose` | Tres poses de modelito seguidas | **Cierre de baile/rito** — «foto final» |
| `KA_Idle25_Cheers` | Brazo arriba brindando, animado | **Brindis** — logros, aniversarios |
| `KA_Idle26_Shout` | Manos al lado de la boca, cuerpo hacia adelante | **Grito** — alerta o llamar la atención |
| `KA_Idle39_CuteArmUp` | Brazo levantado con pose tierna | **Cute** — respuesta adorable |
| `KA_Idle41_CuteShyPose` | Manos en la mejilla, cuerpo girado | **Cumplido recibido** |
| `KA_Idle42_Taunt` | Señala y balancea con burla juguetona | **Reto** — «¿vas o no vas?» |
| `KA_Idle43_HandOnHip` | Mano en cintura, actitud | **Actitud/confianza** — espera con carácter |
| `KA_Idle44_GreetingBow` | Inclinación formal con brazo | **Presentación** — «encantada» |
| `KA_Idle52_Curtsy` | Cortesía de rodillas (reverencia) | **Gracias formal** — cierre de pedido |
| `KA_Idle65_ThumbsUp` | Pulgar arriba, asentir | **Aprobación** — «entendido / bien» |
| `KA_Idle66_JumpForJoy` | Salto con brazos en V (el más explosivo: energía 1.94) | **¡Éxito!** — sube XP, resuelve, celebra |
| `KA_Idle67_FeelDown` | Se encoge, brazos colgados, hombros caídos | **Tristeza** — consuelo, malas noticias |
| `KA_Idle68_Surprise` | Brazos suben de golpe, cabeza atrás | **Sorpresa** — dato inesperado |
| `KA_Idle75_Pointing` | Brazo extendido señalando al lado | **Señalar** — referencia, «mira eso» |
| `KA_Idle85_Sneeze1` | Manos a la cara, quiebre del cuerpo | **Estornudo** — chispa cómica |
| `KA_Idle95_Cold1` | Se abraza y tiembla | **Frío** — aviso climático / que abrigue |
| `KA_Idle99_Sleepy` | Brazos lentos a la cabeza, cabeceo (22.6 s) | **Sueño** — madrugada, «ya es tarde» |
| `idle11-blowkiss` | Mano a los labios y beso al aire | **Beso** — despedida cariñosa / cumplido |
| `idle14-idle2` | Reposo neutro, apenas se mueve (energía 0.01) | **Variante de reposo** |
| `idle15-idle3` | Reposo neutro con micro-gesto de brazo | **Variante de reposo** |
| `idle21-idle6` | Reposo casi absoluto (energía 0.005) | **Stand-by total** — pantalla en paz |
| `idle3-yawn` | Bostezo con brazo | **Cansancio** — noche/hora del sueño |
| `idle5-idle-happy` | Balanceo contento, brazos sueltos | **Bienestar** — «todo bien» |

---

## C. SENTADAS (3) y TUTORIAL (3)

| Clip | Qué hace (reproducido) | Situación ideal |
|------|------------------------|-----------------|
| `KA_Sit_CrossLegged` | Se sienta en el piso cruzando piernas, manos en las rodillas | **Charla larga en su cuarto** — modo relajado |
| `KA_Sit_FeelListless` | Sentada, piernas estiradas, cuerpo caído hacia adelante | **Aburrimiento** — espera larga |
| `KA_Sit_WithBothLegsUp` | Sentada con las dos piernas recogidas, apoyada atrás | **Descanso juguetón** — en su mundo |
| `tutorial-apunta-derecha` | Brazo flexionado señalando arriba-derecha (mantiene pose) | **Tutorial** — marcar botón/UI derecha |
| `tutorial-apunta-izquierda` | Brazo extendido señalando a la izquierda (mantiene pose) | **Tutorial** — marcar elemento izquierdo |
| `tutorial-explicacion` | Brazo en gesto de explicar, movimientos cortos (22.9 s) | **Explicación** — respuestas largas, pasos |

---

## D. Notas de uso

1. **Cómo se importan en la app:** Herramientas → «Importar animaciones» →
   elegir los `.vrma` → viven en `filesDir/anim`. Después: «Comprobar
   animaciones» para verificar motor/avatar/clip.
2. **Bucles cortos** (`lets-groove`, `caramelldansen`): están hechos para
   reproducirse en loop mientras dure la escena.
3. **Licencia:** los `KA_*` son KayKit (**CC0**, verificado en
   `docs/ANIMACIONES_LIBRES.md`). Los `Dance*` y `RareDance*` vienen de tu
   pack — si lo distribuyes dentro de la app, guarda el comprobante de
   licencia de esa fuente (regla de la casa: nada sin permiso claro).
4. **Siguiente paso sugerido (las «funciones gigantescas»):** cablear
   situación → clip automáticamente: logro → `JumpForJoy`, cumpleaños →
   `Cheers`, frío → `Cold1`, noche → `Sleepy`/`yawn`, tutorial →
   `apunta-*`, saludo → `GreetingBow`/`WaveHands`. La selección ya existe
   (`SeleccionDeClips` + categorías en `VrmaLibrary`), falta el gatillo
   por contexto.

*Hojas de poses renderizadas (8 PNG) y `metrics.json` en
`analisis_animaciones/` del workspace.*
