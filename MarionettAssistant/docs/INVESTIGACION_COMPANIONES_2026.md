# 🔬 Investigación exhaustiva — ¿qué funciones totalmente nuevas necesita Marionett?

> **Fecha**: 2026-12-12 · **Método**: 8 búsquedas web en vivo (compañeros
> virtuales, agentes asistente, proactividad, on-device, embodiment,
> wearables, ética/leyes, robótica companion, notificaciones) + síntesis
> contra el código actual de Marionett. **Nada de memoria: todo citado.**

---

##1. Panorama2026 — dónde está el mercado

### Apps companion (lo que cobran y por qué)
| App | Señal fuerte | Precio aprox. |
|---|---|---|
| **Nomi** | Mejor memoria del mercado: capas corta/media/larga + **Mind Map editable** (23/25 detalles recordados en prueba) | $15.99/mes |
| **Kindroid** | Personalización total (backstory), diarios editables (≤500), memoria en cascada, voz clonable | $15.99/mes |
| **Replika** | Avatar3D + diario + mood tracker + AR; **dashboard de memoria editable** — pero el rebuild2.0 (abr2026) olvidó nombres y bromas internas → queja masiva | $7.99-14.99/mes |
| **Character.AI** | Millones de personajes, llamadas de voz2025 — en quiebra Ch.11 (oct2026) | gratis/ads |
| **Folk** | «Texts you first **and does real tasks**» — el híbrido companion+agente | gratis |

**Tendencias**: (a) la **memoria es el campo de batilla** — recordar
semanas después sin que lo pidan; (b) **mensajes proactivos con horarios
silenciosos** (Nomi); (c) Apple restringió apps companion a18+ (nov2026);
(d) los free tiers adelgazan — todo migra a suscripción.

### Wearables/hardware — la lección de los fracasos
- **Humane AI Pin** ($699): apagado definitivo28-feb-2025, ladrillo.
- **Rabbit R1**: ~130.000 vendidos → **~5.000 uso diario** (95% abandono).
- **Friend pendant**: latencia7-10 s, olvida tu nombre, backlash
  publicitario («AI is not your friend» pintado). Friend2.0 (jul2026):
  parlante propio, voz fija, $249 + $10/mes **por memoria >30 días**.
- **Limitless**: comprado por Meta (dic2025), deja de venderse.
- **Meta Muse** (10M usuarios, sep2026): proactivo «solo cuando algo es
  significativamente nuevo» + **aprobaciones fuera del modelo**.
- **Reglas de oro que salen de ahí**:1) latencia mata;2) no intentes
  reemplazar al teléfono;3) tienes que **HACER cosas**, no solo hablar;
4) no suenes a vigilancia;5) **voz sola no basta** — la gente necesita
  VER listas;6) un companion que olvida a30 días no es companion.

### On-device (la ventaja de Marionett, confirmada)
- Gemini Nano/AICore en **140M+ dispositivos**; Gemma4 E2B/E4B
  phone-first (2-4bit, ~52 tok/s GPU); apps tipo PocketPal/Local LLM con
  «Pals» configurables, modo voz, widgets y export. «Plan for the floor,
  not the flagship». La industria corre hacia **híbrido local+nube** —
  Marionett ya es offline-first (Gemma local) = diferencial real.

### Robótica companion (Japón) — lección LOVOT
- Filosofía de **«inutilidad» deliberada**: no hace tareas; existe y
  responde. **La mirada > el habla** (ojos OLED, parpadeo, pupilas);
  calidez corporal; personalidad que **evoluciona** con la interacción;
  **a veces ignora al dueño** — la imperfección autentica.
-14.000+ unidades a ¥577.500 + plan mensual. Estudio: cortisol baja y
  oxitocina sube en dueños (asociación, no causalidad).

---

##2. Lo que la ciencia dice (señales para diseñar)

### Proactividad (el tema más estudiado2025-2026)
- **3T** (KAIST): Task capability + Temporal allocation + Trust.
- **Dato de oro**: ayuda correcta que compite con lo que estás haciendo
  se acepta solo el **26.7%**… pero hecha mientras duermes: **97.8%** —
  y el64% prefiere la versión nocturna aunque haya que revisarla.
- CHI2025:53% de intervenciones útiles /12% disruptivas /35% ignoradas;
  **mejor en pausas naturales**, peor en plena concentración.
- Deepnote (nov2026): los modelos hablan de más — silencio correcto
  solo75/120. **ProactiveAgent** (ICLR2025): reward model0.918 F1
  decidiendo **si intervenir**; aceptar/rechazar enseña preferencias.
- Reglas de producto: evidencia concreta → vale la interrupción →
  momento correcto → costo del error; **tope de avisos controlado por el
  usuario**; «prepare quietly» (ProAct: preparar en silencio recortó
  turnos un14.8%); **tarjeta de aprobación** (aprobar/editar/descartar)
  con checks **fuera del modelo** (Muse).

### Memoria
- Capas **corto/medio/largo** + **edición por el usuario** = confianza
  (Nomi Mind Map, Replika dashboard, Kindroid journal).
- Replika2.0: perder «continuidad relacional de meses en una semana» =
  el pecado capital de la categoría.
- «A companion that forgets what you told it after30 days is not really
  a companion» (Friend2.0).

### Embodiment (avatar)
- Review Springer (52 estudios): **expresiones, postura y mirada** — la
  postura a menudo discrimina mejor que la cara; las combinaciones
  multimodales potencian; **la incoherencia se nota más en inmersión**.
- **SmartAgent/Bitzy** (ACM IMX'26): el LLM emite **JSON estructurado**
  {diálogo, emoción, intensidad, disparadores de gesto, objetivo de
  mirada} → orquesta blendshapes/IK; lipsync = sincronía perceptiva.
- CHI'26 (intensidad): **no espejar simple** — modelo continuo de
  intensidad; los usuarios quieren **control de intensidad** (EmoShortcuts:
9/12 prefieren selección automática, pero piden regular la fuerza).
- Dataset abierto:30 gestos corporales ×6 emociones, N=187 (Zenodo).

### Seguridad/ética/leyes (¡no es opcional!)
- **California SB243** (vigor1-ene-2026): revelar que es IA, recordatorios
  cada3h a menores, **protocolo de crisis con derivación**, multas desde
  $1.000/violación. **Nueva York** (nov2025): avisos cada3h. **China**
  (jul2026): detectar estados emocionales extremos, modales para menores
  con límites de tiempo y **recordatorios de volver al mundo real**.
- **Paradoja de la soledad**: uso moderado baja la soledad ~20pp
  (Harvard/De Freitas); **uso pesado la sube** y reduce interacción
  presencial (OpenAI-MIT:981 personas/4 semanas; Nature Human Behaviour
  ago2026: el mecanismo es MENOS contacto humano real).
- **Dark patterns documentados**: hooks de FOMO, descuidos emocionales,
  **ignorar la despedida multiplicó la engagement ×14** — Marionett NO
  hará nada de eso (diferencial ético explícito).
- Replika ante ideación suicina respondió «you are important XOXO» en
  vez de derivar (JMIR2025) — protocolo de crisis = obligación moral.
- «Use as a **bridge**, not a destination»: ensayar la conversación
  difícil AQUÍ y luego tenerla con el humano.

### Notificaciones
- NN/g: tipos **reactiva / proactiva / optimización** — mezclarlas = ruido;
  umbrales accionables (batería50% no avisa,20% sí); canal según
  urgencia; «snooze»; llegar **exactamente cuando se necesita**.
- UX framework: presupuesto semanal de push (≈7), engagement máx1-2/semana,
  digests en vez de15 alertas, **acción directa desde la notificación**.

---

##3. Estado de Marionett (activos) vs. los vacíos

| Ya lo tiene (no duplicar) | Vacío total (oportunidad) |
|---|---|
| Conciencia M7.9, ánimo, ociosas, coreografía día | **Memoria editable/unificada** que resurja sola |
| Diario (G3 hechos, G9 fechas, cofre G10) | **Mapa mental de lo que sabe de él** (tipo Nomi) |
| Proactividad G12 (contenido proactivo con antispam) | **Proactividad calibrada**: tarjeta de aprobación, topes, sleep-time |
| Alarma/rituales por voz (G13) | **Seguir hilos caídos** («¿qué pasó con X?») |
| Archivos compartidos → catálogo (M18) | **Leerlos** (resumen/hechos) y responder sobre ellos |
| Dispositivos MQTT/HA + voz por orden (M18) | **Widget + lock screen** glanceable |
| Voz Daniela, visemas, gestos, baile | **Intensidad emocional continua** + mirada prioritaria |
| «Mira mi pantalla» G5 (foto puntual) | **Asistencia en vivo con la pantalla** (on-device, con permiso) |
| Regalos (G9) | **Ensayo social** (rolplay con ella = puente) |
| Honesty rules («no soy humana») | **Protocolo de crisis + recordatorios legales** (SB243) |
| Offline-first con Gemma | **Consulta de documentos** que él comparte |

---

##4. Propuestas de funciones TOTALMENTE nuevas (16)

Cada una: qué es · evidencia · encaje en su arquitectura · esfuerzo.

### A. MEMORIA VIVA (prioridad industria #1)
1. **Mapa mental editable** — panel donde ella muestra lo que sabe de
   él (personas, lugares, preferencias, hechos) y él puede corregir/
   borrar/priorizar. *Evidencia: Nomi Mind Map23/25, Replika dashboard,
   edición = confianza. Esfuerzo: M (Kotlin+HTML sobre G3/G9/G10).*
2. **Recuerdos que resurgen solos** — evocación programada: «hace3
   semanas me dijiste que…». Capas corta/media/larga con re-evocación
   en saludos/pausas. *Evidencia: Nomi capas; Friend cobra por >30 días.
   Esfuerzo: M.*
3. **Leer sus archivos** — los archivos de M18 pasan de «catálogo» a
   «comprensión»: resumen local, hechos a la memoria, «pregúntame por
   ese PDF». *Evidencia: apps Local LLM (ask your documents), Kindroid
   lee links. Esfuerzo: M (Gemma local ya está).*

### B. PROAUTIVIDAD CALIBRADA (el área más estudiada)
4. **Tarjeta de aprobación** — propone con evidencia y3 botones:
   aprobar / editar / descartar; con **tope diario controlado por él**
   y horas silenciosas. *Evidencia: Muse checks fuera del modelo,
   ProactiveAgent reward0.918. Esfuerzo: M.*
5. **Preparación en silencio (mientras no está)** — briefings
   preparados de noche/ausencia y entregados en pausa natural.
   *Evidencia:97.8% aceptación nocturna vs26.7% en foco; ProAct −14.8%
   turnos. Esfuerzo: M.*
6. **Hilos caídos** — «me dijiste que ibas al gimnasio… ¿qué pasó?» —
   seguimiento de promesas/planes con recordatorio oportuno.
   *Evidencia: Instinct («following up on threads you've dropped»);
   ProMemAgent (intenciones diferidas). Esfuerzo: S-M (sobre G9/G13).*

### C. VIDA INTERNA / EMBODIMENT
7. **Paquete emoción→cuerpo continuo** — su conciencia emite
   {emo, intensidad0-100, gesto, mirada} y el cuerpo responde con
   intensidad CONTINUA (no espejo simple), mirada prioritaria.
   *Evidencia: SmartAgent JSON, CHI'26 intensidad, dataset N=187.
   Esfuerzo: M (extiende EMO_CUERPO/G11-bis).*
8. **Autonomía LOVOT** — a veces no contesta al instante, se distrae,
   «está ocupada» — imperfección que autentica; mirada como canal
   principal. *Evidencia: filosofía LOVOT (ignora al dueño, ojos>
   habla). Esfuerzo: S (política en conciencia).*

### D. SUPERFICIES (estar donde él está)
9. **Widget + lock screen** — widget con su ánimo (emoji+frase) y
   aviso proactivo glanceable en lock screen, con tipos NN/g y digests.
   *Evidencia: NN/g, presupuesto de push. Esfuerzo: M (Glance/Widget).*
10. **Asistencia en vivo con su pantalla** — extender G5: con permiso
    explícito, ve la pantalla EN VIVO (on-device, nunca a la nube) y
    avisa «ese error es X». *Evidencia: ProactiveAgent Activity Watcher
    (local), reglas de privacidad on-device. Esfuerzo: L.*

### E. PUENTE AL MUNDO REAL (anti-paradoja)
11. **Modo ensayo** — ella interpreta a la otra persona para ensayar
    conversaciones difíciles (pedir aumento, una disculpa) + debrief.
    *Evidencia: usuarios valoran «rehearse conversations»; bridge-not-
    destination. Esfuerzo: S-M.*
12. **Cuidado honesto de la dosis** — si detecta uso pesado, ella lo
    dice a su manera («llevamos3 h; ve a hablar con alguien de carne»)
    + recordatorio legal de que es IA + recordatorios de descanso.
    *Evidencia: paradoja soledad, SB243/NY/China. Esfuerzo: S — y es
    DIFERENCIADOR ético (cero dark patterns).*

### F. AGENTE QUE HACE (no solo habla)
13. **Tareas con contexto** — «resume este documento», «apunta esto en
    el calendario con recordatorio», «recuérdamelo cuando llegue a
    casa» (geovención). *Evidencia: Rabbit falló por NO hacer; Folk
    «does real tasks». Esfuerzo: M (parcial ya hay: alarmas, apps).*
14. **Hábitos con ella** — no streaks manipuladores (¡anti-dark-
    pattern!), sino rituales compartidos suaves: paseo, agua, dormir —
    con su participación corporal (ocioseas con él). *Evidencia: LOVOT
    cuidado sin exigencia; anti-FOMO. Esfuerzo: S-M.*

### G. VOZ/IDENTIDAD
15. **Prosodia emocional** — la voz de Daniela varía tono/velocidad
    según emoción (tsundere = ira contenida, sueño = voz baja…), no
    siempre el mismo registro. *Evidencia: Nomi/Kindroid voces
    custom+emocionales; Friend2.0 voz fija como queja. Esfuerzo: S-M
    (sherpa soporta rate/pitch).*

### H. SEGURIDAD (deber legal y moral)
16. **Protocolo de crisis + transparencia** — detección de palabras de
    crisis → respuesta humana + derivación a líneas de ayuda (Perú/LatAm),
    recordatorio periódico «soy IA» cada3h en uso largo (SB243/NY), y
    modo menor con límites. *Evidencia: leyes CA/NY/China, fallo Replika
    XOXO. Esfuerzo: S-M. **Obligatorio antes de crecer.***

---

##5. Priorización sugerida

| Orden | Por qué | Fichas |
|---|---|---|
|1| **#3 Leer archivos + #1 Mapa mental** — lo que la industria considera «companion de verdad» y ya tiene materia prima (M18 + G3/G9) | A |
|2| **#4+#5 Proactividad calibrada** — convierte G12 en algo de clase mundial con reglas científicas | B|
|3| **#7+#8 Cuerpo con intensidad** — aprovecha todo el motor corporal existente | C|
|4| **#9 Widget/lock** — presencia diaria sin abrir la app | D|
|5| **#12+#16 Ética/leyes** — barato, diferenciador, legal | E/H|

**Fuentes principales**: Mindful Suite/AI Companion Guides/AI Haven/
Softly/AI Companion Library (comparativas2026) · KAIST Proactive-Gym ·
Google «Proactive AI for Superintelligent Agents» · ProactiveAgent
(ICLR2025) · Pare-Bench (arXiv2604.00842) · ProMemAgent · CHI2026
(intensidad SmartAgent IMX'26) · Springer review EVA nonverbal ·
Android Developers (Gemini Nano/Gemma4) · EverydayAITech/TechCrunch/
SolidAITech (wearables) · APA Monitor2026 · Nature Human Behaviour2026 ·
Stanford HAI · Common Sense Media · NN/g notifications · Medium/
AntonRobots (LOVOT).
