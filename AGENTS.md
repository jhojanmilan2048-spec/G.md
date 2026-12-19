# AGENTS.md — reglas del proyecto Marionett Escritorio

Punto de entrada único para CUALQUIER agente de código que trabaje en este
repositorio (OpenCode, Claude Code, Codex, agentes de Arena). Léelo completo
antes de tocar un archivo. El detalle vive en `MarionettEscritorio/LEEME.md`
y el historial en `DIARIO_AGENTE.md`.

## 1. Reglas duras (incumplir = revertir el cambio)

1. **Cero emojis y cero pictogramas** en TODO: código, docs, fixtures,
   prompts del LLM e iconos SVG. Las flechas tipográficas (→ ↔) están
   permitidas; ⚠ 🎡 etc. no. Hay test permanente que lo vigila
   (`pruebas/sinEmojis.test.mjs`) y también barre `DIARIO_AGENTE.md`.
2. **Determinismo**: nada de azar. `Math.random` está prohibido; la hora
   siempre viene de `Date.now()`/parámetro inyectado. Mismo entrada = misma
   salida.
3. **Sin claves API nuevas ni gasto**: ni Groq real ni ningún servicio de
   pago. Solo claves ya existentes y modelos locales (Ollama).
4. **Cambios quirúrgicos**: toca lo mínimo necesario; nada de reescrituras
   por capricho. Cada archivo >100 líneas se escribe con heredoc/streaming.
5. **Un test por regla nueva**: toda funcionalidad o regla nueva lleva su
   archivo `pruebas/<nombre>.test.mjs`. Si un build sale con capturas de
   error, se arregla EN EL MISMO TURNO.
6. **La memoria jamás se recorta sola (E7)**: `main/memoria/memoria.js`
   solo puede avisar de que está llena; borrar/consolidar es decisión del
   dueño («olvida lo de …»).
7. **Sin teatro**: nada de afirmar acciones no ejecutadas; distinguir
   siempre implementado vs compilado vs probado.
8. **Zips sin envoltura**: el ZIP de entrega lleva el CONTENIDO en la raíz
   (ninguna entrada empieza con `MarionettEscritorio/`), sin
   `local.properties`, sin builds, con su `.sha256.txt`.
9. **Entrega**: link raw del commit + `gh release create --target=<SHA
   completa>` + pasos de instalación (extraer SOBRE
   `D:\app\MarionettEscritorio-E1`, sin carpeta envolvente, sin npm
   install) + forma de verificar la versión (badge en Configuración).
10. **Red apagada por defecto (P4)**: ningún módulo hace llamadas de red;
    si alguna función lo necesita algún día, arranca APAGADA y se activa
    solo con confirmación explícita del dueño (con su test cuando exista).
11. **Confirmación antes de cerrar**; «Continua.» del dueño = seguir sin
    preguntar.

## 2. Cómo se corre la suite

```bash
cd MarionettEscritorio
node --test pruebas/*.test.mjs        # 791 pruebas objetivo (ver LEEME)
node --check main/main.js              # sintaxis de archivos tocados
```

- El runner imprime1 fallo por nombre de archivo: contar con
  `grep "not ok"`, no mirar el resumen a medias.
- La suite debe pasar **×2 seguidas** antes de cada entrega.
- `node --test pruebas/` (directorio) FALLA; siempre el glob.

## 3. Contrato de módulo (fase2: gimnasio, misiones, pelota, deambular,
evolución)

Todo módulo nuevo de la fase2 va en `main/fase2/<nombre>.js` y exporta
EXACTAMENTE estas tres funciones:

- `iniciar(ctx)` — prepara estado; `ctx` trae `dirDatos`, `config`,
  `ahora()` (reloj inyectado, jamás `Date.now()` directo en la lógica de
  negocio) y `avisar(texto)`.
- `paso(ms, ctx)` — un tic de simulación; puro y barato; devuelve lo que
  quiera comunicar o `null`.
- `detener()` — limpia timers/archivos; idempotente.

Además: persiste su estado en `datos/` (JSON con formato estable), no
mantiene estado oculto entre módulos, no hace llamadas de red (red
APAGADA por defecto: si algún día hace falta, arranca apagada y se activa
con confirmación explícita del dueño) y **cada módulo tiene su test**
`pruebas/<modulo>.test.mjs`. El test guardián `pruebas/contratoModulo.test.mjs`
exige estos exports en todo archivo de `main/fase2/`.

El molde de diseño es el de los módulos existentes: `main/mascota/`,
`main/mente/`, `main/operadora/` — leer `vidaPropia.js` y `pulso.js`
como referencia.

## 4. Mapa del repo

- `MarionettEscritorio/` — la app (Electron): `main/` proceso principal,
  `preload/`, `renderer/` ventanas HTML, `pruebas/` suite.
- `MarionettEscritorio/main/persona/nucleo.js` — UNA sola fuente de verdad
  del prompt del sistema (personalidad + reglas: anti-fabulación,
  anti-inyección, anti-emoji).
- `MarionettEscritorio/main/memoria/` — memoria acotada (2.200/1.375
  caracteres, topes duros) + `buscar.js` (búsqueda determinista).
- `MarionettEscritorio/main/operadora/allowlist.js` — permisos por clase
  (preguntar/siempre/nunca) ANTES de cualquier LLM.
- `DIARIO_AGENTE.md` — historial de entregas (raíz del repo).
- `INVESTIGACION_AGENTES.md` — comparativa OpenCode/Codex/Claude Code/
  Hermes/DeepSeek de la que salió este plan.
- `PLAN_MEJORA_MARIONETT.md` — el plan P1–P19 con veredictos.

## 5. Modelo y cerebro

- Groq con clave gratuita existente; Ollama local opcional
  (`qwen2.5:7b` en decisión: probar con las10 frases reales de la
  operadora antes de adoptarlo; modelos de8B fallan en tool-calling).
- Los tres cerebros (Groq, Ollama, nubes) reciben el MISMO prompt de
  `nucleo.js`. Prohibido ramificar personalidades nuevas.
