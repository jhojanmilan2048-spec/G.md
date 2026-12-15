# Investigación extensa: agentes de código y asistentes autónomos

**Alcance**: OpenCode, Codex (OpenAI), Claude Code (Anthropic), Hermes Agent
(Nous Research) y «DeepSeek Hermes» (el stack Hermes + DeepSeek, más el
ecosistema de agentes de DeepSeek).
**Criterio**: solo fuentes consultadas en esta investigación; cada dato con su
citación. Donde las fuentes discrepan (fechas, precios), se anota la fecha de
la fuente. Sin opiniones propias disfrazadas de datos: lo evaluado al final
está marcado como tal.

---

## 0. Resumen ejecutivo

| Herramienta | Tipo | Código abierto | Precio base | Modelos | Corre donde |
|---|---|---|---|---|---|
| **OpenCode** | Agente de código (terminal, escritorio, IDE, web, móvil) | Sí (MIT) | Gratis; pagas solo las claves del modelo o suscripción Go desde $10/mes | Cualquiera: Claude, GPT, Gemini, locales (Ollama, LM Studio, llama.cpp), 75–200+ proveedores | macOS, Linux, Windows (WSL2) |
| **Codex** | Agente de código de OpenAI (CLI, IDE, web, iOS, nube) | No (CLI/SDK/IDE; la extensión de IDE declarada no abierta) | Free $0 (limitado), Go $8, Plus $20, Pro $100–500, Business $20–25/usuario | Familia GPT-6 (Astra, Sol, Luna, Terra); vía API-key, modelos de la API | macOS, Linux, Windows, nube OpenAI |
| **Claude Code** | Agente de código de Anthropic (terminal, IDE, escritorio, web, móvil, Slack) | No | Incluido en planes de pago: Pro $20, Max $100, Ultra $200, Team $20–125/usuario; o API por token | Familia Claude (Opus 5.5 por defecto, Sonnet 5.5, Haiku 5.5, Fable 5.x) | macOS, Linux, Windows |
| **Hermes Agent** | Agente autónomo PERSONAL (no solo código): memoria, skills, mensajería, tareas programadas | Sí (MIT) | Gratis; Nous Portal opcional: Plus $20, Super $100, Ultra $200 | Cualquiera compatible (Nous Portal, OpenRouter, OpenAI, Anthropic, DeepSeek, Qwen, locales vía llama.cpp/Ollama) | Linux, macOS, Windows, WSL2, Docker, Android (Termux), VPS |
| **DeepSeek Hermes** | No es un producto único: es **Hermes Agent funcionando con modelos DeepSeek** (+ el ecosistema de agentes propios de DeepSeek) | Depende de la pieza (Hermes MIT; DeepSeek Harness MIT; CLIs comunitarios) | Modelo DeepSeek por token (Flash barato, Pro más caro; hasta1M de contexto) | deepseek-flash (V4.1-Flash-1017) y deepseek-v4-pro (V4-Pro-0813) | El mismo que Hermes + APIs DeepSeek |

Tres conclusiones rápidas de la comparativa (evaluación propia sobre los datos
citados abajo):

1. **OpenCode y Hermes Agent son los dos MIT de la lista**; OpenCode es el
   especialista en código, Hermes el especialista en «agente que vive contigo»
   (memoria, calendario, Telegram). **Codex y Claude Code son productos de
   empresa cerrados** con plan de suscripción o factura por token.
2. **Todos pueden correr sobre DeepSeek** (y sobre modelos locales): los
   cuatro grandes lo listan como proveedor o lo admiten por endpoint
   compatible. «DeepSeek Hermes» es precisamente esa combinación popular:
   agente gratis + cerebro barato [1](https://deepseekv4pro.com/guides/deepseek-hermes-agent-setup)[2](https://springbrand.ai/deepseek-harness/hermes).
3. Para un proyecto como **Marionett** (asistente propio con memoria acotada
   y reglas estrictas), el patrón de Hermes (memoria con tope duro + skills
   en markdown + gateway multiplataforma) es el más parecido a lo que ya
   estamos construyendo — con una advertencia importante sobre modelos
   pequeños, en la sección8.

---

## 1. OpenCode

###1.1 Qué es y de dónde viene

OpenCode es un **agente de código de código abierto (licencia MIT)** que
funciona en la terminal, como aplicación de escritorio, extensión de IDE y
(desde la v2) como app web/móvil con SDK [5](https://www.opencode.asia/)[6](https://opencode.ai/product)[8](https://innfactory.ai/en/ai-harness/opencode/).

Hay que distinguir dos proyectos con el mismo nombre:

- **`opencode-ai/opencode`** (Go, TUI con Bubble Tea): repo original,
  **archivado el18 de septiembre de2025** y sin mantenimiento; el equipo lo
  continuó bajo el nombre **Crush** [1](https://github.com/opencode-ai/opencode).
- **`anomalyco/opencode`** (el actual, TypeScript): nacido del equipo de
  **SST (Serverless Stack)**, que pasó a llamarse **Anomaly**. Primeras
  versiones en **mayo de2025**; la línea **v2 se lanzó en noviembre de
  2026**, con entrega muy rápida (2.4.4 el3 de diciembre de2026;2.5.0 el9 de
  diciembre) [2](https://github.com/anomalyco/opencode)[7](https://openagents.org/agents/opencode)[8](https://innfactory.ai/en/ai-harness/opencode/).

###1.2 Qué hace (arquitectura y funciones)

- **Bucle del agente**: evalúa las peticiones de herramientas del modelo,
  las ejecuta y escribe el resultado de vuelta en el contexto — en
  interactivo (TUI), de una sola vez (`opencode run`) o como servidor
  persistente (`opencode serve`, con API OpenAPI3.1 y SDKs oficiales de
  JavaScript, Go y Python) [8](https://innfactory.ai/en/ai-harness/opencode/).
- **Herramientas integradas**: acceso a archivos, búsqueda (glob/grep),
  bash, fetch web; extensibles con **servidores MCP** locales o remotos
  declarados en `opencode.json` [8](https://innfactory.ai/en/ai-harness/opencode/)[9](https://aitrotools.com/tool/opencode/).
- **Dos agentes principales** que se cambian con Tab: **build** (acceso
  total) y **plan** (solo lectura por defecto; pide permiso antes de editar
  o ejecutar). Además subagentes integrados: **general** (tareas de varios
  pasos), **explore** (búsqueda de solo lectura del código) y **scout**
  (investigación de docs/dependencias externas); subagentes propios en
  `.opencode/agents/` invocables con `@` [2](https://github.com/anomalyco/opencode/)[8](https://innfactory.ai/en/ai-harness/opencode/).
- **Contexto del proyecto**: `/init` genera un **`AGENTS.md`** en la raíz
  (con respaldo en `CLAUDE.md` para migraciones desde Claude Code) [7](https://openagents.org/agents/opencode)[8](https://innfactory.ai/en/ai-harness/opencode/).
- **Permisos finos**: cada acción (`bash`, `edit`, `webfetch`…) se configura
  como `allow`, `ask` o `deny`, con reglas por patrón (gana la última
  regla que coincide) [8](https://innfactory.ai/en/ai-harness/opencode/).
- **Deshacer**: snapshots de archivos basados en git, `/undo` y `/redo`
  paso a paso [7](https://openagents.org/agents/opencode)[9](https://aitrotools.com/tool/opencode/).
- **Ediciones conscientes del lenguaje**: integra **LSP** y expone los
  diagnósticos (errores reales del compilador/linter) al modelo para
  verificar los cambios [7](https://openagents.org/agents/opencode)[9](https://aitrotools.com/tool/opencode/).
- **Ediciones como diff en una línea de tiempo**, sesiones reanudables
  (`-c`, `-s`), estadísticas de uso compartibles (`opencode stats`) [4](https://opencode.ai/terminal).

###1.3 Modelos y precios

- **Proveedor-agnóstico**: Anthropic, OpenAI, Google, Amazon Bedrock,
  GitHub Copilot (experimental), modelos abiertos (GLM, Kimi, Qwen,
  DeepSeek, MiniMax) y **locales: Ollama, LM Studio, llama.cpp** vía
  endpoints compatibles OpenAI (`provider.<id>.options.baseURL`) [8](https://innfactory.ai/en/ai-harness/opencode/)[7](https://openagents.org/agents/opencode).
- **OpenCode Console** (antes **Zen**): catálogo propio con **modelos
  gratis con límite diario** (algunos pueden usarse para entrenar —
  cuidado con código privado) y modelos de pago a precio por token sin
  margen [7](https://openagents.org/agents/opencode)[9](https://aitrotools.com/tool/opencode/).
- **Suscripción Go**: $10/mes (Go Plus $40/mes), centrada en modelos
  abiertos de código (GLM, Kimi, Qwen, DeepSeek) con límites por ventana de
 5 horas y semanales [7](https://openagents.org/agents/opencode).
- **Gratis** el software en sí; solo pagas el modelo. Los modelos `*-free`
  funcionan sin ninguna cuenta [7](https://openagents.org/agents/opencode)[9](https://aitrotools.com/tool/opencode/).
- **Restricción conocida**: las suscripciones **Claude Pro/Max de
  consumidor NO se pueden usar** (Anthropic lo prohíbe); hace falta clave de
  API de Anthropic [7](https://openagents.org/agents/opencode)[9](https://aitrotools.com/tool/opencode/).
- En Windows se recomienda **WSL2**; hay binario experimental nativo y app
  de escritorio para las tres plataformas [2](https://github.com/anomalyco/opencode/)[7](https://openagents.org/agents/opencode).

###1.4 Fortalezas y debilidades (según las fuentes)

- Fortalezas: multi-proveedor real, MIT, permisos finos, subagentes,
  MCP, LSP, cliente-servidor (control remoto), modelos locales sin costo
  por token [7](https://openagents.org/agents/opencode)[8](https://innfactory.ai/en/ai-harness/opencode/)[9](https://aitrotools.com/tool/opencode/).
- Debilidades documentadas: los **modelos locales pequeños hacen más
  llamadas de herramientas inválidas** y pierden conexiones entre archivos;
  el sistema de permisos es un flujo de trabajo, **no un sandbox de
  seguridad**; las versiones cambian muy seguido y no hay hoja de ruta
  pública; `/share` crea enlaces públicos hasta que se revocan [9](https://aitrotools.com/tool/opencode/).

---

## 2. Codex (OpenAI)

###2.1 Qué es hoy

Codex es el agente de código de OpenAI: **CLI en terminal, extensión de IDE,
aplicación web, app de escritorio, iOS, y Codex Cloud** (tareas en la nube).
El CLI se instala por npm/Homebrew/script/binarios; la **extensión de IDE
no es código abierto** [3](https://codetoolpilot.com/openai-codex-review/). Funciona en Windows de forma nativa (app de
escritorio, CLI e IDE), además de macOS, Linux y WSL2 [3](https://codetoolpilot.com/openai-codex-review/).

###2.2 El giro de DevDay2026 (29 de septiembre de2026)

Según el recopilatorio del DevDay2026 [7](https://codex.danielvaughan.com/2026/10/08/openai-devday-2026-recap-codex-cloud-agents-view-gpt61-sol-code-review-security-cloud/):

1. **Codex Cloud**: cada tarea corre en un **workspace aislado en VMs de
   OpenAI** (2 vCPU/8 GiB/8 GiB en Plus;4 vCPU/16 GiB/32 GiB en Pro y
   superiores) [1](https://www.agent37.com/blog/codex-cloud)[7](https://codex.danielvaughan.com/2026/10/08/openai-devday-2026-recap-codex-cloud-agents-view-gpt61-sol-code-review-security-cloud/)[6](https://lizard.build/blog/codex-cloud). Se publica un **entorno reutilizable** una vez y cada tarea
   arranca de ahí; el estado de la VM queda recuperable hasta7 días. Se
   entrega un **diff** con el que abrir un pull request. Sin cargo extra
   por VM: consume la misma cuota del plan.
2. **Vista `/agents`** en la CLI (desde v0.159.0): panel para manejar
   **varias sesiones en paralelo** desde una ventana — crear, adjuntar,
   interrumpir sesiones sin cambiar de terminal [7](https://codex.danielvaughan.com/2026/10/08/openai-devday-2026-recap-codex-cloud-agents-view-gpt61-sol-code-review-security-cloud/).
3. **GPT-6.1 Sol como modelo recomendado por defecto** en planes de pago
   ($2/$10 por millón de tokens entrada/salida a contexto corto) [7](https://codex.danielvaughan.com/2026/10/08/openai-devday-2026-recap-codex-cloud-agents-view-gpt61-sol-code-review-security-cloud/)[1](https://www.agent37.com/blog/codex-cloud).
4. **Code Review**: se conecta a GitHub (y GitLab en beta desde el19 de
   agosto de2026) y **revisa pull requests automáticamente** con anotaciones
   en línea [7](https://codex.danielvaughan.com/2026/10/08/openai-devday-2026-recap-codex-cloud-agents-view-gpt61-sol-code-review-security-cloud/)[3](https://codetoolpilot.com/openai-codex-review/).
5. **Codex Security Cloud**: **escaneo programado de vulnerabilidades** de
   todo el repositorio en segundo plano (diario/semanal/continuo), disponible
   en Pro/Business/Enterprise/Edu [7](https://codex.danielvaughan.com/2026/10/08/openai-devday-2026-recap-codex-cloud-agents-view-gpt61-sol-code-review-security-cloud/).

###2.3 Modelos

Familia **GPT-6** [1](https://www.agent37.com/blog/codex-cloud)[3](https://codetoolpilot.com/openai-codex-review/)[5](https://opencomputer.dev/blog/codex-pricing/):

- **GPT-6.1 Sol** — recomendado para código complejo y trabajo agéntico
  ($2/$10 por millón de tokens; $4/$15 pasados272K de contexto).
- **GPT-6 Astra** — el más capaz ($10/$50).
- **GPT-6 Luna** — el eficiente, el de los planes Free/Go ($0.10/$0.50).
- Quedan seleccionables los GPT-5.6 (Sol/Terra/Luna) durante el rodaje;
  GPT-5.5 salió el14 de octubre de2026 [1](https://www.agent37.com/blog/codex-cloud).

###2.4 Precios y límites (verificados en las fuentes de noviembre–diciembre
de2026)

| Plan | Precio | Codex |
|---|---|---|
| Free | $0 | Solo escritorio con GPT-6 Luna (sujeto a despliegue); sin CLI, web ni nube [1](https://www.agent37.com/blog/codex-cloud)[3](https://codetoolpilot.com/openai-codex-review/)[6](https://lizard.build/blog/codex-cloud) |
| Go | $8/mes | Igual que Free; sin tareas en la nube [1](https://www.agent37.com/blog/codex-cloud)[3](https://codetoolpilot.com/openai-codex-review/) |
| Plus | $20/mes | Web, CLI, IDE, iOS, **Codex Cloud**, code review, Slack [1](https://www.agent37.com/blog/codex-cloud)[3](https://codetoolpilot.com/openai-codex-review/) |
| Pro | $100 / $200 / $500 al mes | Todo Plus; **sin límite de ventana de5 horas**; Ultrafast en Pro $500 [1](https://www.agent37.com/blog/codex-cloud)[3](https://codetoolpilot.com/openai-codex-review/) |
| Business | $20/usuario/anual, $25 mensual (mínimo2) | VMs más grandes, SSO, MFA [1](https://www.agent37.com/blog/codex-cloud)[3](https://codetoolpilot.com/openai-codex-review/) |
| Enterprise/Edu | A consultar | Límites flexibles; GPT-6.1 Sol apagado hasta que un admin lo active [1](https://www.agent37.com/blog/codex-cloud)[3](https://codetoolpilot.com/openai-codex-review/) |
| API-key | Precio por token | CLI/SDK/IDE sin features de nube [1](https://www.agent37.com/blog/codex-cloud)[3](https://codetoolpilot.com/openai-codex-review/) |

- **Cuota por ventana de5 horas** en Plus (estimaciones, no límites fijos):
  GPT-6.1 Sol **15–160 mensajes**, GPT-6 Astra **5–45**, GPT-6 Luna
  **350–3.000**; puede aplicar límite semanal [1](https://www.agent37.com/blog/codex-cloud)[5](https://opencomputer.dev/blog/codex-pricing/)[6](https://lizard.build/blog/codex-cloud).
- **Modos de velocidad**: Fast quema la cuota **2,5×**, Ultrafast **8×** [3](https://codetoolpilot.com/openai-codex-review/)[5](https://opencomputer.dev/blog/codex-pricing/).
- **Créditos**: se compran además de la cuota, duran12 meses, no se
  acumulan; **no sirven como créditos de API** [1](https://www.agent37.com/blog/codex-cloud)[5](https://opencomputer.dev/blog/codex-pricing/).

###2.5 Sandbox, permisos e integraciones

- **Tres modos de sandbox**: `read-only` (planificación), `workspace-write`
  (por defecto en carpetas con control de versiones) y
  `danger-full-access`; políticas de aprobación (`on-request`, `never`,
  granular); **la red está apagada por defecto** [3](https://codetoolpilot.com/openai-codex-review/).
- `/permissions` y `/init` (AGENTS.md); `codex resume`; `codex exec` para
  scripts/CI; `/agents` para paralelismo [3](https://codetoolpilot.com/openai-codex-review/)[7](https://codex.danielvaughan.com/2026/10/08/openai-devday-2026-recap-codex-cloud-agents-view-gpt61-sol-code-review-security-cloud/).
- Integraciones: GitHub (Action + app), Slack, **Linear** (se le pueden
  asignar issues «como a un compañero»), GitLab (beta), tareas programadas
  desde eventos de Gmail/Slack/GitHub (desde el25 de agosto de2026) [3](https://codetoolpilot.com/openai-codex-review/)[7](https://codex.danielvaughan.com/2026/10/08/openai-devday-2026-recap-codex-cloud-agents-view-gpt61-sol-code-review-security-cloud/).
- **MCP** local y remoto, plugins y skills; la skills del repositorio
  están disponibles en la nube, las personales locales NO se sincronizan [6](https://lizard.build/blog/codex-cloud).
- **Límites de nube**: sin «computer use» ni GitHub Enterprise Server
  auto-hospedado [6](https://lizard.build/blog/codex-cloud).

---

## 3. Claude Code (Anthropic)

###3.1 Qué es

Claude Code es el agente de código de Anthropic: **CLI en terminal,
extensiones de VS Code y JetBrains, app de escritorio, web (claude.ai/code),
apps móviles y Slack**. Describes la tarea en lenguaje natural; lee el
codebase, planifica, edita archivos, corre tests y comandos, puede commitear
y abrir pull requests [2](https://claude.com/product/claude-code)[5](https://www.reviewramble.com/tools/claude-code).

###3.2 Extensibilidad (su fuerte documentado)

- **`CLAUDE.md`**: instrucciones del proyecto [2](https://claude.com/product/claude-code)[5](https://www.reviewramble.com/tools/claude-code).
- **Skills**: paquetes de flujos de trabajo repetibles [5](https://www.reviewramble.com/tools/claude-code).
- **Hooks**: comandos shell que se ejecutan alrededor de sus acciones [5](https://www.reviewramble.com/tools/claude-code).
- **MCP**: lo conecta a GitHub, bases de datos, navegadores, búsqueda web,
  prácticamente cualquier servicio [1](https://www.codeagentswarm.com/en/guides/claude-code-plans-and-pricing)[5](https://www.reviewramble.com/tools/claude-code).
- **Subagentes, sesiones en segundo plano y «routines» programadas en la
  nube** [5](https://www.reviewramble.com/tools/claude-code).
- **Agent SDK**: el mismo motor para construir tus propios agentes; con
  `claude -p` (headless) y GitHub Actions. Desde el15 de junio de2026, el
  SDK/headless/GitHub Actions consumen un **crédito mensual de Agent SDK
  separado**, facturado a tarifas de API [8](https://klymentiev.com/blog/claude-code-pricing)[5](https://www.reviewramble.com/tools/claude-code).
- **Agent teams** (apagado por defecto): sesiones de equipo que usan
  ~7× los tokens de una sesión normal en modo plan [5](https://www.reviewramble.com/tools/claude-code).

###3.3 Precios (fuentes de noviembre–diciembre de2026)

**Claude Code no tiene precio propio**: está incluido en todo plan de pago
de Claude; **no está en el plan Free** [4](https://opencomputer.dev/blog/claude-code-pricing/)[9](https://www.morphllm.com/claude-code-pricing)[10](https://replicas.dev/resources/claude-pricing).

| Plan | Precio | Claude Code |
|---|---|---|
| Free | $0 | No incluido [4](https://opencomputer.dev/blog/claude-code-pricing/)[10](https://replicas.dev/resources/claude-pricing) |
| Pro | $20/mes ($17/mes anual) | Incluido; base de usage con ventana de5 horas + límite semanal [4](https://opencomputer.dev/blog/claude-code-pricing/)[9](https://www.morphllm.com/claude-code-pricing) |
| Max5x | $100/mes |5× Pro por ventana y semana; $100 de créditos API de plataforma (NO sirven para Claude Code) [9](https://www.morphllm.com/claude-code-pricing)[4](https://opencomputer.dev/blog/claude-code-pricing/) |
| Ultra (antes Max20x) | $200/mes |10× Pro por semana, **sin límite de5 horas** en cuentas verificadas (cambio del30 de octubre de2026) [9](https://www.morphllm.com/claude-code-pricing)[4](https://opencomputer.dev/blog/claude-code-pricing/) |
| Team Standard | $25/usuario/mes ($20 anual) | Más usage que Pro; **sin Claude Code** (solo en Premium, según una fuente) [9](https://www.morphllm.com/claude-code-pricing)[4](https://opencomputer.dev/blog/claude-code-pricing/) |
| Team Premium | $125/usuario/mes ($100 anual) |5× Standard; incluye Claude Code [4](https://opencomputer.dev/blog/claude-code-pricing/)[9](https://www.morphllm.com/claude-code-pricing) |
| Enterprise | $20/usuario/anual (mínimo20) + uso a tarifas de API | Con gobernanza [9](https://www.morphllm.com/claude-code-pricing) |
| API (Console) | Por token | Sin límites de plan; solo rate limits de la organización [4](https://opencomputer.dev/blog/claude-code-pricing/)[9](https://www.morphllm.com/claude-code-pricing) |

- **Uso compartido**: el usage de Claude Code **comparte el mismo charco**
  que el chat de Claude en la misma cuenta (mismas ventanas de5 horas y
  semanales) [4](https://opencomputer.dev/blog/claude-code-pricing/)[9](https://www.morphllm.com/claude-code-pricing).
- **Trampa operativa**: si la variable `ANTHROPIC_API_KEY` está en el
  entorno, Claude Code **factura a la API** en vez de la suscripción [4](https://opencomputer.dev/blog/claude-code-pricing/)[6](https://atomicagent.io/blog/claude-code-pricing/).
- **Créditos de uso**: se pueden activar para seguir tras el límite
  (facturación a tarifas de API con tope mensual); bundles de prepago con
  descuento ($50→$45, $250→$200, $1.000→$700) [9](https://www.morphllm.com/claude-code-pricing).

###3.4 Modelos y tarifas de API (noviembre de2026)

- **Opus 5.5** — por defecto desde el22 de septiembre de2026: **$4/$20**
  por millón de tokens (entrada/salida), -20% vs Opus5; contexto de1M [5](https://www.reviewramble.com/tools/claude-code)[9](https://www.morphllm.com/claude-code-pricing).
- **Sonnet 5.5**: $2/$10. **Haiku 5.5**: $0.10/$0.50 hasta100K
  ($0.50/$2.50 por encima) [4](https://opencomputer.dev/blog/claude-code-pricing/)[9](https://www.morphllm.com/claude-code-pricing).
- **Fable 5.2**: $8/$40 — el más capaz; hasta el50% del límite semanal en
  Max/Ultra/Team Premium [9](https://www.morphllm.com/claude-code-pricing)[4](https://opencomputer.dev/blog/claude-code-pricing/).
- Modos: Fast (Opus5.5/Fable5.2 a2× el precio por token, research
  preview) [2](https://claude.com/product/claude-code)[9](https://www.morphllm.com/claude-code-pricing); Batch API -50% [9](https://www.morphllm.com/claude-code-pricing).
- **Promedio oficial de Anthropic para usuarios de API**: ~$13 por
  desarrollador por día activo; $150–250 por desarrollador/mes [9](https://www.morphllm.com/claude-code-pricing).

###3.5 La ruta local no oficial

Poniendo `ANTHROPIC_BASE_URL` a Ollama, llama.cpp, LM Studio o vLLM y un
token ficticio, **Claude Code puede apuntar a un modelo local** — Anthropic
no lo soporta («you are on your own when something breaks») [9](https://www.morphllm.com/claude-code-pricing). DeepSeek
publica además su propio endpoint compatible:
`ANTHROPIC_BASE_URL=https://api.deepseek.com/anthropic`, donde los nombres
`claude-opus*` se mapean a `deepseek-v4-pro` y `claude-haiku/sonnet*` a
`deepseek-flash` [sección6].

---

## 4. Hermes Agent (Nous Research)

###4.1 Qué es

**Agente autónomo personal de código abierto (MIT)**, creado por **Nous
Research** (el laboratorio de la familia de modelos Hermes). Primer release
público **v0.2.0 el12 de marzo de2026** (algunas fuentes sitúan el anuncio
de cara al público en febrero de2026); escrito en **Python** [3](https://hermesatlas.com/guide/)[6](https://www.dhawalshah.net/article/what-is-hermes-agent/)[9](https://parallel.ai/articles/what-is-hermes-agent).
No es solo de código: es un agente que **vive en tu servidor o laptop,
recuerda lo que aprende y se vuelve más capaz mientras corre** [2](https://hermes-agent.org/about/).

Es el agente open-source de más rápido crecimiento del año según sus
fuentes: **~252.000 estrellas de GitHub el10 de octubre de2026** [9](https://parallel.ai/articles/what-is-hermes-agent),
**~261.800 el9 de noviembre** [7](https://hokai.io/hub/agents/hermes-agent) y **271.819 el14 de diciembre** [3](https://hermesatlas.com/guide/).
Actualmente en la rama **v0.23.x** (v0.23.6,1 de diciembre de2026) con
entregas casi cada4 días según una fuente [5](https://blakecrosley.com/guides/hermes)[6](https://www.dhawalshah.net/article/what-is-hermes-agent/), y una guía comunitaria
menciona **v1.0.3 el12 de diciembre de2026** con ~2 semanas entre
versiones [3](https://hermesatlas.com/guide/) — las fuentes discrepan en el esquema de numeración; conviene
verificar el tag real en GitHub antes de citar «la» versión.

###4.2 Funciones principales

1. **Bucle de aprendizaje cerrado (su sello)**: cada cierto número de
   herramientas se pregunta *¿qué pasó, qué funcionó, qué falló, debe esto
   convertirse en skill?*; cuando sí, escribe un **`SKILL.md`** en
   `~/.hermes/skills/` y lo usa después; **las skills mejoran con el uso**
   [3](https://hermesatlas.com/guide/)[4](https://www.dhawalshah.net/article/what-is-hermes-agent/). Las skills son markdown legible/editable/borrable; compatibles
   con el estándar abierto **agentskills.io**; cada skill instalada se
   convierte en comando `/` [9](https://parallel.ai/articles/what-is-hermes-agent)[4](https://www.dhawalshah.net/article/what-is-hermes-agent/).
2. **Memoria acotada y deliberada** (dos archivos en cada prompt):
   - `MEMORY.md` — notas de trabajo, **tope ~2.200 caracteres**;
   - `USER.md` — datos sobre ti, **tope ~1.375 caracteres**;
   - los topes **obligan a consolidar** cuando se llena, no a acumular [9](https://parallel.ai/articles/what-is-hermes-agent)[3](https://hermesatlas.com/guide/)[5](https://blakecrosley.com/guides/hermes).
   - **Búsqueda de sesiones**: índice **FTS5** (texto completo) de todas
     las conversaciones pasadas, CLI y mensajería [9](https://parallel.ai/articles/what-is-hermes-agent)[8](https://medium.com/@fastino/hermes-agent-the-complete-guide-to-the-self-improving-ai-agent-2026-ea2fdd437ddd).
   - **Honcho dialectic user modeling**: modelo creciente de quién eres a
     través de sesiones [4](https://www.dhawalshah.net/article/what-is-hermes-agent/).
3. **Gateway de mensajería**: un solo proceso conecta **20–25+ plataformas**:
   Telegram, Discord, Slack, WhatsApp, Signal, Matrix, Mattermost, email,
   SMS, Teams, Google Chat, Home Assistant, Feishu, DingTalk, WeCom…
   (algunas salieron del core a plugins en v0.23.x) [9](https://parallel.ai/articles/what-is-hermes-agent)[4](https://www.dhawalshah.net/article/what-is-hermes-agent/)[5](https://blakecrosley.com/guides/hermes). Aprobación de
   usuarios por allowlist o códigos de emparejamiento de1 hora [9](https://parallel.ai/articles/what-is-hermes-agent).
4. **Programador de tareas (cron) en lenguaje natural**: `every 2h`,
   `in 30m` o cron estándar, con entrega del resultado a cualquier
   plataforma conectada: informes matutinos, backups nocturnos, auditorías
   semanales sin supervisión [4](https://www.dhawalshah.net/article/what-is-hermes-agent/)[9](https://parallel.ai/articles/what-is-hermes-agent).
5. **Subagentes aislados** con conversación, terminal y scripts Python RPC
   propios (pipelines de costo de contexto cero) [4](https://www.dhawalshah.net/article/what-is-hermes-agent/)[1](https://hermesagent.com/).
6. **Seis backends de terminal**: local, Docker, SSH, Modal, Daytona,
   Vercel Sandbox (+ plugins Singularity/Sprites); Daytona y Modal son
   **serverless: hibernan en reposo y despiertan bajo demanda** (costo casi
   cero entre sesiones) [4](https://www.dhawalshah.net/article/what-is-hermes-agent/)[8](https://medium.com/@fastino/hermes-agent-the-complete-guide-to-the-self-improving-ai-agent-2026-ea2fdd437ddd)[9](https://parallel.ai/articles/what-is-hermes-agent).
7. **MCP + catálogo de plugins**: cliente MCP con precios visibles y
   límites de gasto para MCPs de pago; catálogo de **+1.050 plugins**
   (creció de ~600 en noviembre de2026) [7](https://hokai.io/hub/agents/hermes-agent)[8](https://medium.com/@fastino/hermes-agent-the-complete-guide-to-the-self-improving-ai-agent-2026-ea2fdd437ddd).
8. **Modelo flexible**: Nous Portal (300+ modelos), OpenRouter, OpenAI,
   Anthropic, GitHub Copilot, z.ai, Kimi, MiniMax, **DeepSeek**, Qwen,
   Hugging Face, Google, xAI… y endpoints propios; `/model` para cambiar en
   caliente [4](https://www.dhawalshah.net/article/what-is-hermes-agent/)[8](https://medium.com/@fastino/hermes-agent-the-complete-guide-to-the-self-improving-ai-agent-2026-ea2fdd437ddd)[5](https://blakecrosley.com/guides/hermes). Requisito mínimo del modelo: **64.000 tokens de
   contexto** (el prompt del sistema y los esquemas de herramientas ocupan
   mucho) [9](https://parallel.ai/articles/what-is-hermes-agent).
9. **Modelos locales sin cuenta**: desde v0.22.0 **instala y mantiene
   llama.cpp** para tu hardware (CPU, CUDA, Metal, Vulkan, ROCm) y recomienda
   el modelo del catálogo que entra en tu GPU/RAM [7](https://hokai.io/hub/agents/hermes-agent)[4](https://www.dhawalshah.net/article/what-is-hermes-agent/).
10. **Interfaces**: TUI completa, app de escritorio (macOS/Windows),
    integración **ACP** para VS Code/Zed/JetBrains (`hermes acp`),
    workspace web servido por tu propio gateway (opcional), SDK/HTTP
    compatible con OpenAI para integración programática [4](https://www.dhawalshah.net/article/what-is-hermes-agent/)[8](https://medium.com/@fastino/hermes-agent-the-complete-guide-to-the-self-improving-ai-agent-2026-ea2fdd437ddd).
11. **Actualización automática**: avisa de cambios, respalda config y
    aplica la nueva versión [3](https://hermesatlas.com/guide/).

###4.3 Seguridad (lo que documentan)

- **Tres modos de aprobación**: `smart` (un modelo secundario auto-aprueba
  lo de bajo riesgo), `manual`, `off`; **lista bloqueada fija** para
  acciones irreversibles aunque actives YOLO [8](https://medium.com/@fastino/hermes-agent-the-complete-guide-to-the-self-improving-ai-agent-2026-ea2fdd437ddd)[9](https://parallel.ai/articles/what-is-hermes-agent).
- **Anti prompt-injection**: escanea escrituras de memoria, archivos de
  contexto, skills y prompts de cron por patrones de inyección — «ningún
  escáner lo detecta todo»; recomiendan no usar `--yolo` en máquinas
  sensibles [9](https://parallel.ai/articles/what-is-hermes-agent).
- Credenciales en `~/.hermes/.env`, ajustes en `config.yaml`; `SOUL.md`
  (voz por defecto) editable a mano [5](https://blakecrosley.com/guides/hermes)[9](https://parallel.ai/articles/what-is-hermes-agent).
- **Aviso de forks**: los forks necesitan su propio OAuth client de Google
  Cloud; no reutilizar el Client ID de Nous [4](https://www.dhawalshah.net/article/what-is-hermes-agent/).

###4.4 Precios

- **El software: gratis (MIT)**. Pagas el modelo que conectes (o $0 con
  modelo local) [7](https://hokai.io/hub/agents/hermes-agent)[9](https://parallel.ai/articles/what-is-hermes-agent).
- **Nous Portal** (opcional, tarifas del9–10 de noviembre de2026): Free $0
  (solo modelos gratis), **Plus $20/mes** (créditos $22, arrastre $10),
  **Super $100/mes** ($110, arrastre $50), **Ultra $200/mes** ($220,
  arrastre $100). Los niveles de pago incluyen **200–300+ modelos, Tool
  Gateway** (búsqueda web, imágenes FAL, TTS, navegador en la nube) y **una
  máquina cloud**: Plus4 GiB/25 GB, Super4 GiB/100 GB, Ultra8 GiB/100 GB
  [9](https://parallel.ai/articles/what-is-hermes-agent)[1](https://hermesagent.com/)[4](https://www.dhawalshah.net/article/what-is-hermes-agent/).
- **Hermes Cloud**: agente siempre encendido con dashboard, se factura a
  crédito Nous desde **$2 mínimo** de saldo, en14 ubicaciones [7](https://hokai.io/hub/agents/hermes-agent)[9](https://parallel.ai/articles/what-is-hermes-agent).
- Con Claude o GPT detrás, las fuentes estiman **$100+/mes** según volumen;
  con Ollama/local, $0 [3](https://hermesatlas.com/guide/)[9](https://parallel.ai/articles/what-is-hermes-agent).

###4.5 Límites conocidos

- **Modelos pequeños (clase8B o menores) «casi siempre son el default
  equivocado»** para flujos agénticos: hacen loops inválidos con
  herramientas; la recomendación comunitaria es modelo frontera para
  trabajo real y local solo para experimentar [3](https://hermesatlas.com/guide/).
- Lanzamientos rápidos y a veces con cambios durmientes (0.23.0 renombró
  comandos y quitó tools de navegador integradas) — leer notas de versión
  antes de actualizar [7](https://hokai.io/hub/agents/hermes-agent)[8](https://medium.com/@fastino/hermes-agent-the-complete-guide-to-the-self-improving-ai-agent-2026-ea2fdd437ddd).
- Requiere soltura con la terminal: instalación en ~90 minutos para un
  nuevo según una guía, y ahí es donde se arregla lo que falla [6](https://www.dhawalshah.net/article/what-is-hermes-agent/).

---

## 5. DeepSeek Hermes (el stack) y el ecosistema DeepSeek

###5.1 Aclaración de nombres

**«DeepSeek Hermes» no es un producto oficial único.** Las fuentes lo usan
para dos cosas:

1. **Hermes Agent con DeepSeek como proveedor del modelo** — el stack
   popular «agente gratis + cerebro barato» [1](https://deepseekv4pro.com/guides/deepseek-hermes-agent-setup)[2](https://springbrand.ai/deepseek-harness/hermes)[4](https://bestaiagentcommunity.com/blog/hermes-deepseek/)[9](https://parallel.ai/articles/what-is-hermes-agent).
2. Menos frecuente, los **agentes de código propios de DeepSeek** (ver5.4).

No existe (en las fuentes consultadas) un modelo llamado «DeepSeek Hermes»
ni un producto conjunto DeepSeek+Nous. Existe sí la familia de modelos
**Hermes de Nous** (Hermes4, agosto de2025 [6](https://www.dhawalshah.net/article/what-is-hermes-agent/)) que puede correr dentro de
Hermes Agent, pero eso es otra pieza.

###5.2 Cómo se monta Hermes + DeepSeek

- Instalar Hermes (curl/PowerShell/app de escritorio/Docker/Termux) [1](https://deepseekv4pro.com/guides/deepseek-hermes-agent-setup).
- `hermes setup` → **Quick Setup** → proveedor **DeepSeek** → API key de
  **platform.deepseek.com** (el login del chat NO es clave de API) →
  **Base URL `https://api.deepseek.com`** → modelo **`deepseek-v4-pro`**
  (ejemplo de la guía oficial de integración de DeepSeek) o
  **`deepseek-flash`** [1](https://deepseekv4pro.com/guides/deepseek-hermes-agent-setup)[2](https://springbrand.ai/deepseek-harness/hermes)[5](https://deepseekv4pro.com/guides/hermes-desktop-deepseek-setup).
- Verificación en tres pasos que documentan las guías: `hermes --version`,
  `hermes chat --oneshot -q "Reply with exactly: connection-ok"` y una
  prueba de tool (`list files`) + prueba de `web_search` [1](https://deepseekv4pro.com/guides/deepseek-hermes-agent-setup).
- Perfiles separados por tarea (`hermes profile create coder`) para no
  mezclar configuraciones [2](https://springbrand.ai/deepseek-harness/hermes).
- Alternativas de modelo gratis: **DeepSeek V4.1 Flash gratis vía nube de
  Ollama** o endpoints compatibles gratuitos (p. ej. Token Harbor), con
  límites diarios por solicitud — verificar en el panel del proveedor [4](https://bestaiagentcommunity.com/blog/hermes-deepseek/)[10](https://x.com/JulianGoldieSEO/article/2100294727350505479).
- Cuidado documentado con **aliases de modelo**: `deepseek-flash` puede
  resolverse a versiones distintas según la fecha (p. ej. V4.1-Flash-1017);
  un alias sin cambiar no garantiza el mismo modelo [3](https://deepseekv4pro.com/news/deepseek-hermes-setup-reasoning-troubleshooting).

###5.3 Modelos DeepSeek hoy (según su página de precios citada)

- **`deepseek-flash`** = DeepSeek-V4.1-Flash-1017 — MoE de ~552B totales,
  **~8B activos en entrada / ~16B en salida**, **1M de contexto**, pensamiento
  nativo; se posiciona como «frontier class» rápido y barato [4](https://bestaiagentcommunity.com/blog/hermes-deepseek/)[10](https://x.com/JulianGoldieSEO/article/2100294727350505479)[8](https://agentfield.ai/guides/best-coding-agent-for-deepseek).
- **`deepseek-v4-pro`** = DeepSeek-V4-Pro-0813 — también1M de contexto [8](https://agentfield.ai/guides/best-coding-agent-for-deepseek).
- El ID legado `deepseek-v4-flash` sigue aceptado pero lo sirve V4.1 Flash
  con precio Flash [8](https://agentfield.ai/guides/best-coding-agent-for-deepseek).
- Referencia de precios OpenRouter (octubre2026): DeepSeek V3.2 Exp
  $0.27/$0.41 por millón vs Hermes4-405B $1/$3 [7](https://openrouter.ai/compare/deepseek/deepseek-v3.2-exp/nousresearch/hermes-4-405b). (V3.2 es generación
  anterior; sirve para orden de magnitud.)
- Rendimiento agéntico citado: en el benchmark **DeepSWE** (tareas reales
  de GitHub), **Codex CLI resolvió51/113 (45,1%) a ~$0.828 por tarea**
  corriendo sobre DeepSeek V4 Flash [8](https://agentfield.ai/guides/best-coding-agent-for-deepseek).

###5.4 Agentes de código del ecosistema DeepSeek

- **DeepSeek Harness** — agente de código **oficial** de DeepSeek, código
  abierto **MIT** en `github.com/deepseek-ai/deepseek-harness`, lema
  «Everything is a Plugin» [8](https://agentfield.ai/guides/best-coding-agent-for-deepseek).
- **Deep Code CLI** (`@vegamo/deepcode-cli`) — agente comunitario en
  Node.js listado en la guía de integraciones de DeepSeek (no oficial);
  `~/.deepcode/settings.json`, modo thinking, esfuerzo de razonamiento,
  skills en `~/.agents/skills/` y `./.agents/skills/`, extensión de VS Code
  que comparte configuración; funciona con cualquier endpoint compatible
  OpenAI [1](https://www.verdent.ai/guides/deep-code-cli-review)[9](https://deepseekv4pro.com/guides/deepseek-deep-code-cli).
- **DeepSeekCode / `dsc`** (Rust, `amemiya02/deepseekcode`) — TUI/Web/Desktop,
14 herramientas integradas, subagentes, hooks, memoria BM25 persistente,
  grafo de código con tree-sitter, snapshots `/undo`, sandbox real del SO
  (sandbox-exec/Landlock), enrutamiento Flash→Pro por señales [2](https://github.com/amemiya02/DeepSeekCode).
- **DeepSeek-TUI** (Rust, comunitario) — más estrellas y features (subagentes
  RLM paralelos, sandbox, LSP, modo YOLO) que Deep Code CLI según la
  comparativa [9](https://www.verdent.ai/guides/deep-code-cli-review).
- **@sluisr/deepseek-cli** — CLI en npm (deprecado, reemplazado por Corex
  en Rust): parcheo atómico `apply_patch`, búsqueda web server-side,
  memoria `~/.deepseek/DEEPSEEK.md`, MCP, `/balance` de la cuenta [10](https://www.npmjs.com/package/@sluisr/deepseek-cli).

###5.5 DeepSeek como motor de LOS demas agentes

DeepSeek mantiene una **página de integraciones de agentes** que lista
-oficialmente- [8](https://agentfield.ai/guides/best-coding-agent-for-deepseek):

- **Claude Code** vía `ANTHROPIC_BASE_URL=https://api.deepseek.com/anthropic`
  (mapeo de nombres claude-* a deepseek-v4-pro/flash).
- **Codex CLI** vía `[model_providers.<name>]` en `config.toml`.
- **OpenCode** vía `/connect` + `/models`.
- **mini-swe-agent** vía LiteLLM (`deepseek/deepseek-chat`).

Es decir: **las cuatro herramientas de esta investigación pueden correr
sobre DeepSeek**, tres de ellas por rutas documentadas.

---

## 6. Tabla comparativa transversal

| Dimensión | OpenCode | Codex | Claude Code | Hermes Agent |
|---|---|---|---|---|
| Foco | Código | Código | Código | General: código + vida personal + automatización |
| Licencia | MIT | Cerrado (CLI/SDK; IDE no abierto) | Cerrado | MIT |
| Interfaces | TUI, escritorio, IDE, web, móvil, SDK | CLI, IDE, web, iOS, nube | CLI, IDE, escritorio, web, móvil, Slack | TUI, escritorio, ACP (editores), gateway20+ apps, HTTP API |
| Modelo fijo | No (75–200+ proveedores) | Sí: familia GPT-6 (la nube solo usa modelos OpenAI) | Sí: familia Claude | No (30+ proveedores + locales) |
| Modelos locales | Sí, documentado (Ollama/LM Studio/llama.cpp) | Vía config de proveedor compatible | Vía `ANTHROPIC_BASE_URL` (no soportado) | Sí, oficial (llama.cpp one-click) |
| Trabajo en la nube | Servidor propio (`opencode serve`) | **Codex Cloud** (VMs OpenAI) | Cloud sessions/routines/Agent SDK | **Hermes Cloud** (VM Nous) o tu VPS |
| Memoria entre sesiones | Sesiones reanudables + `AGENTS.md` | Sesiones con nombre + `AGENTS.md` | `CLAUDE.md` + memoria del producto Claude | **MEMORY.md/USER.md con tope duro + FTS5 + skills auto-generadas** |
| Tareas programadas | No documentado | Sí (eventos Gmail/Slack/GitHub, desde ago-2026) | Sí (routines en nube) | **Sí, cron en lenguaje natural con entrega a apps** |
| Precio del software | $0 | $0 (software), plan para uso | $0 (CLI), plan/clave para uso | $0 |
| Precio realista del uso | Claves propias o Go $10/mes | Plus $20 → Pro $500/mes | Pro $20 → Ultra $200/mes | Modelo: $0 (local) a $100+/mes; Portal $0–200 |

---

## 7. Lo que esto significa para Marionett (evaluación propia)

Marcado como evaluación, no como dato de las fuentes.

1. **Patrón de memoria confirmado**: Hermes usa exactamente nuestra regla —
   dos archivos con **topes duros** (2.200 y1.375 caracteres) que obligan a
   consolidar, más búsqueda de sesiones aparte. Nuestro `MEMORIA.md`/
   `USUARIO.md` con tope duro va por el camino que el agente open-source
   más exitoso del año valida como diseño [9](https://parallel.ai/articles/what-is-hermes-agent).
2. **Advertencia directa para la decisión `qwen2.5:7b`**: la documentación
   de Hermes es explícita — **los modelos de8B o menores «casi siempre son
   el default equivocado» para flujos con herramientas**; sirven para chat,
   no para agentes [3](https://hermesatlas.com/guide/); OpenCode documenta igual que los locales pequeños
   fallan más llamadas de herramientas [9](https://aitrotools.com/tool/opencode/). Si qwen2.5:7b sigue en pie,
   debería probarse como **asistente de frases cortas** (donde ya funciona)
   y no como cerebro agéntico con tool-calling — o considerar un modelo
   mayor (qwen2.5:14b/32b o los GLM/Qwen que lista el Go de OpenCode).
3. **Ideas de producto baratas de adoptar** (solo si las pide):
   - **Skills en markdown** tipo `SKILL.md` (= nuestras recetas de
     operadora, ya las tenemos en otra forma);
   - **cron en lenguaje natural** con entrega por el gateway (nuestros
     recordatorios van por ahí);
   - **modos de aprobación smart/manual/off** para órdenes destructivas
     (nuestra guardia ya hace algo similar);
   - **`AGENTS.md`/`CLAUDE.md`**: si algún día usamos OpenCode o Claude
     Code para desarrollar Marionett, un AGENTS.md resumiría nuestras
     reglas del traspaso (cero emojis, sin azar, staging explícito…).
4. **Para desarrollar Marionett**, la combinación económica documentada es:
   **OpenCode (MIT) + modelo barato (DeepSeek Flash o Groq gratis)** — sin
   suscripción, con permisos finos; Claude Code y Codex son superiores en
   comodidad pero con cuota mensual o facturación por token.
5. **Ninguno de estos agentes «lee el repositorio del cliente»**: no hemos
   visto en las fuentes nada que justifique cambiar nuestras reglas de
   entrega (ZIP sin envoltura, SHA-256, pruebas por regla nueva).

---

## 8. Fuentes (clave de citas: id de búsqueda + URL)

Las citas del texto usan el formato `[id](url)`, donde el id es el del
resultado de su búsqueda y la URL identifica la fuente sin ambigüedad.

**Búsqueda «OpenCode»**: [1](https://github.com/opencode-ai/opencode) repo
archivado · [2](https://github.com/anomalyco/opencode/) repo actual ·
[3](https://opencode.ai/en/docs) docs intro · [4](https://opencode.ai/terminal)
terminal · [5](https://www.opencode.asia/) guía comunidad ·
[6](https://opencode.ai/product) producto ·
[7](https://openagents.org/agents/opencode) instalación/precios ·
[8](https://innfactory.ai/en/ai-harness/opencode/) arquitectura ·
[9](https://aitrotools.com/tool/opencode/) revisión y advertencias ·
[10](https://www.urvanov.com/materials/glossary/opencode/) glosario.

**Búsqueda «Codex»**: [1](https://www.agent37.com/blog/codex-cloud) Codex
Cloud · [2](https://vdf.ai/blog/codex-pricing/) precios ·
[3](https://codetoolpilot.com/openai-codex-review/) revisión completa ·
[4](https://www.sinatra.dev/blog/openai-codex-cloud-pricing-explained)
explicación de cuota · [5](https://opencomputer.dev/blog/codex-pricing/)
precios dic · [6](https://lizard.build/blog/codex-cloud) cloud dic ·
[7](https://codex.danielvaughan.com/2026/10/08/openai-devday-2026-recap-codex-cloud-agents-view-gpt61-sol-code-review-security-cloud/)
recap DevDay · [8](https://o-mega.ai/articles/codex-pricing-2026-plans-usage-limits-and-resets)
planes · [9](https://usagebox.com/articles/openai-codex-pricing-usage-limits-2026)
cuota · [10](https://better-design.com/blog/codex-usage-pricing) créditos.

**Búsqueda «Claude Code»**: [1](https://www.codeagentswarm.com/en/guides/claude-code-plans-and-pricing)
planes · [2](https://claude.com/product/claude-code) página oficial ·
[3](https://www.superblocks.com/blog/claude-code-pricing) costes ocultos ·
[4](https://opencomputer.dev/blog/claude-code-pricing/) precios dic ·
[5](https://www.reviewramble.com/tools/claude-code) revisión ·
[6](https://atomicagent.io/blog/claude-code-pricing/) coste por tarea ·
[7](https://felloai.com/claude-code-pricing/) free tier ·
[8](https://klymentiev.com/blog/claude-code-pricing) límites/Agent SDK ·
[9](https://www.morphllm.com/claude-code-pricing) modelos y precios API ·
[10](https://replicas.dev/resources/claude-pricing) todos los planes.

**Búsqueda «Hermes Agent»**: [1](https://hermesagent.com/) sitio oficial ·
[2](https://hermes-agent.org/about/) about ·
[3](https://hermesatlas.com/guide/) guía v1.0.3 ·
[4](https://github.com/NousResearch/hermes-agent) repo oficial ·
[5](https://blakecrosley.com/guides/hermes) referencia de practicante ·
[6](https://www.dhawalshah.net/article/what-is-hermes-agent/) qué es/coste ·
[7](https://hokai.io/hub/agents/hermes-agent) precios/planes ·
[8](https://medium.com/@fastino/hermes-agent-the-complete-guide-to-the-self-improving-ai-agent-2026-ea2fdd437ddd)
guía completa · [9](https://parallel.ai/articles/what-is-hermes-agent)
seguridad/instalación ·
[10](https://innfactory.ai/en/ai-harness/hermes-agent/) arquitectura.

**Búsqueda «DeepSeek Hermes»**: [1](https://deepseekv4pro.com/guides/deepseek-hermes-agent-setup)
setup · [2](https://springbrand.ai/deepseek-harness/hermes) setup/base URL ·
[3](https://deepseekv4pro.com/news/deepseek-hermes-setup-reasoning-troubleshooting)
troubleshooting/aliases ·
[4](https://bestaiagentcommunity.com/blog/hermes-deepseek/) stack gratis ·
[5](https://deepseekv4pro.com/guides/hermes-desktop-deepseek-setup) desktop ·
[6](https://x.com/JulianGoldieSEO/article/2100294727350505479) V4.1 Flash
+ Hermes · [7](https://openrouter.ai/compare/deepseek/deepseek-v3.2-exp/nousresearch/hermes-4-405b)
comparativa de modelos ·
[8](https://x.com/JulianGoldieSEO/status/2112228702558073173) caso de uso ·
[9](https://ai-hay.vn/huong-dan-su-dung-deepseek-hermes-agent-pN1UmIakuGm)
guía en vietnamita ·
[10](https://hermes-zh.com/docs/reference/model-quick-reference) referencia
de modelos (chino).

**Búsqueda «DeepSeek agente código»**: [1](https://www.verdent.ai/guides/deep-code-cli-review)
Deep Code CLI · [2](https://github.com/amemiya02/DeepSeekCode) dsc ·
[3](https://agentfield.ai/guides/best-coding-agent-for-deepseek) mejor
agente para DeepSeek ·
[4](https://deepseekv4pro.com/guides/deepseek-deep-code-cli) setup Deep Code ·
[5](https://www.npmjs.com/package/@sluisr/deepseek-cli) CLI npm.

---

*Nota de honestidad: esta investigación se hizo con búsquedas web en este
sesión. Las cifras de precios y versiones están fechadas según cada fuente
(noviembre–diciembre de2026) y pueden cambiar; antes de pagar o instalar,
verificar en la página oficial del producto.*
