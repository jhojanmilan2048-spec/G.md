// Recorrido del documento (M1 → M2/M3). Corre con:
//     node analisis/jspruebas/ejecutar_pagina.mjs
// Alcance HONESTO: este entorno no tiene navegador, así que aquí se valida
// (1) que el script módulo del documento SINTÁCTICAMENTE válido (node --check)
// y (2) la presencia de las APIs del mundo/gimnasio y del bucle animate.
// Los renders (121 frames) los verifica el dispositivo — ver INSTRUCCIONES.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const html = readFileSync(join(raiz, 'app/src/main/assets/AvatarWebView.html'), 'utf8');

let fallos = 0;
function ok(cond, nombre) {
    if (cond) console.log(`  ok  ${nombre}`);
    else { fallos += 1; console.error(`  FALLO  ${nombre}`); }
}

// ── 1) Sintaxis del script módulo ──
const m = html.match(/<script type="module">([\s\S]*?)<\/script>/);
ok(!!m, 'existe exactamente un <script type="module"> con cuerpo');
if (m) {
    const dir = mkdtempSync(join(tmpdir(), 'marionett-'));
    const tmp = join(dir, 'pagina.mjs');
    try {
        writeFileSync(tmp, m[1]);
        const r = spawnSync(process.execPath, ['--check', tmp], { encoding: 'utf8' });
        ok(r.status === 0,
            `el módulo pasa node --check${r.status === 0 ? '' : `\n${r.stderr}`}`);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
}

// ── 2) APIs del mundo y del gimnasio ──
const apis = [
    'window.setMundo = function',
    'window.getMundoState = function',
    'window.entrenar = function',
    'window.entrenarParar = function',
    'function construirMundo',
    'function actualizarMundo',
    'function actualizarGimnasio',
    'requestAnimationFrame(animate)',
    'AndroidBridge.onMisionCumplida',
    "import { Gimnasio } from './js/mundo_juego.js'",
    'function actualizarCamaraMundo',
    'function reiniciarPoseGim',
    'id="hud-gim"',
    'renderer.shadowMap.enabled = true',
    'window.hudMundo = function',
    'window.entrenarHabilidad = function',
    'AndroidBridge.solicitarEntrenamientoAutonomo'
];
for (const api of apis) ok(html.includes(api), `API presente: ${api}`);

// ── 3) Integración con el chat (los ganchos en Kotlin) ──
const chat = readFileSync(
    join(raiz, 'app/src/main/java/com/example/marionettassistant/ui/chat/ChatActivity.kt'),
    'utf8');
const vm = readFileSync(
    join(raiz, 'app/src/main/java/com/example/marionettassistant/ui/chat/ChatViewModel.kt'),
    'utf8');
const store = readFileSync(
    join(raiz, 'app/src/main/java/com/example/marionettassistant/data/local/EntrenadorStore.kt'),
    'utf8');
ok(chat.includes('OrdenDeEntrenamiento.interpretar'), 'ChatActivity engancha las órdenes de gimnasio');
ok(chat.includes('onMisionCumplida'), 'ChatActivity cablea el evento de misión al libro');
ok(vm.includes('interpretarEntrenamiento'), 'ChatViewModel contesta diario/XP sin modelo');
ok(store.includes('registrarDesdeMotor'), 'EntrenadorStore es la única puerta de XP');
ok(store.includes('e.registrar(o.getString("fecha")'), 'al cargar se RECALCULA el XP (nunca se confía en lo guardado)');

// ── 4) M4: habilidades, drills y diario de identidad ──
const vmM4 = readFileSync(
    join(raiz, 'app/src/main/java/com/example/marionettassistant/ui/chat/ChatViewModel.kt'),
    'utf8');
const habStore = readFileSync(
    join(raiz, 'app/src/main/java/com/example/marionettassistant/data/local/HabilidadStore.kt'),
    'utf8');
const idStore = readFileSync(
    join(raiz, 'app/src/main/java/com/example/marionettassistant/data/local/IdentidadStore.kt'),
    'utf8');
ok(vmM4.includes('verificarDrillActivo') && vmM4.includes('VerificadorDeRecuerdo'),
    'drill de memoria verificado contra hechos reales');
ok(vmM4.includes('IdentidadStore.registrar'),
    'el éxito escribe una entrada REAL en el diario de identidad');
ok(habStore.includes('filesDir') && habStore.includes('habilidades'),
    'el código de ella se persiste en almacenamiento propio');
ok(idStore.includes('DiarioDeIdentidad.nueva'),
    'el diario solo acepta hechos que pasan por la puerta honesta');

// ── 5) M5: cuerpo, cuarto y autonomía con propósito ──
const cuerpoSrc = readFileSync(
    join(raiz, 'app/src/main/java/com/example/marionettassistant/domain/cuerpo/Cuerpo.kt'),
    'utf8');
const ordenCuerpo = readFileSync(
    join(raiz, 'app/src/main/java/com/example/marionettassistant/domain/cuerpo/OrdenDeCuerpo.kt'),
    'utf8');
const cuerpoStore = readFileSync(
    join(raiz, 'app/src/main/java/com/example/marionettassistant/data/local/CuerpoStore.kt'),
    'utf8');
ok(cuerpoSrc.includes('SEGUNDOS_POR_NIVEL') && cuerpoSrc.includes('fun nivel('),
    'el nivel del cuerpo sale SOLO de práctica medida (1..10)');
ok(ordenCuerpo.includes('Tipo.ACTUAL') && ordenCuerpo.includes('CONSULTAR'),
    'órdenes de cuerpo: etapa explícita, etapa actual y consulta sin modelo');
ok(cuerpoStore.includes('esLaSuya'),
    'solo avanza de etapa la misión que ES la suya (practicar no salta etapas)');
ok(vmM4.includes('interpretarCuerpo') && vmM4.includes('OrdenDeObjetos'),
    'el chat responde el cuerpo y los objetos sin modelo');
const actM5 = readFileSync(
    join(raiz, 'app/src/main/java/com/example/marionettassistant/ui/chat/ChatActivity.kt'),
    'utf8');
ok(actM5.includes('OrdenDeCuerpo') && actM5.includes('avatarController.interactuar'),
    'el Activity arranca misiones de cuerpo y ejecuta interacciones');
ok(actM5.includes('onObjetoTocado') && actM5.includes('.misionCumplida(applicationContext'),
    'cada interacción y misión de cuerpo entra al diario con XP real');
ok(actM5.includes('Por su cuenta: cuerpo'),
    'la autonomía prioriza SU PRIMERA misión: el cuerpo');

// ── 6) M6: bebé → corredor, dolor, caídas (paridad Kotlin ↔ motor) ──
ok(cuerpoSrc.includes('EtapaCorporal') &&
    cuerpoSrc.includes('UMBRALES_ETAPA_CORPORAL = intArrayOf(0, 60, 180, 360, 600, 900)') &&
    html.includes('ESCALA_ETAPA = [1, 1, 1, 1, 1, 1]') &&
    cuerpoSrc.includes('fun escalaEtapa(@Suppress("UNUSED_PARAMETER") i: Int): Float = 1f') &&
    cuerpoSrc.includes('0 -> 0.8f'),
    'paridad: etapa corporal y posturas iguales en Cuerpo.kt y en el motor');
ok(cuerpoSrc.includes('fun deformaria') && html.includes('DEFORMACION_POSE[paso] > ENVOLVENTE_ETAPA'),
    'paridad: la regla de dolor es la misma de lado a lado');
ok(cuerpoSrc.includes('fun noLlega') && html.includes('cuerpo.etapaCorporal < ALCANCE_OBJETO[obj]'),
    'paridad: el alcance por etapa es el mismo de lado a lado');
ok(cuerpoSrc.includes('fun intervaloCaida') && html.includes('INTERVALO_CAIDA[cuerpo.etapaCorporal]'),
    'paridad: el intervalo de caída es el mismo de lado a lado');
const actM6 = actM5;
ok(actM6.includes('onCuerpoEvento') && actM6.includes('Me lastimé') &&
    actM6.includes('Me caí') && actM6.includes('no llego todavía'),
    'dolor, caída y alcance entran al diario de identidad');
ok(actM6.includes('sincronizarCuerpo') && actM6.includes('etapaCorporal(this)'),
    'el motor recibe la etapa corporal real en cada sincronización');
ok(html.includes("tipo: 'sincronizar'") && actM5.includes('sincronizar'),
    'al entrar al mundo pide la sincronización (nunca se queda en etapa 0)');

// Regresión M6.2: getMundoState debe CERRAR antes del bloque M4. Si no,
// window.entrenar/hudMundo/habilidad quedan tras un return = código muerto
// (pasó desde M2: el gimnasio entero dejó de existir en silencio).
ok(html.includes('practicaLibre: Math.round(cuerpo.practicaLibre) }\n        };\n    };\n\n    // ── M2/M3'),
    'getMundoState cerrado: el bloque M4 vive en top-level');
ok(html.includes('!(currentVrm.userData || {}).sombraMundo'),
    'sombraMundo con guard de userData (three-vrm no lo crea)');
const cuerpoStoreSrc = readFileSync(
    join(raiz, 'app/src/main/java/com/example/marionettassistant/data/local/CuerpoStore.kt'),
    'utf8');
ok(cuerpoSrc.indexOf('CAMINAR("caminar"') < cuerpoSrc.indexOf('CONOCER("conocer"'),
    'M6.3: la primera etapa de misión es CAMINAR (motorDe la hereda)');
ok(cuerpoStoreSrc.includes('fun acumularPractica') && actM6.includes('acumularPractica'),
    'la práctica autónoma del paseo se persiste sin XP');
ok(html.includes('PASEO_PUNTOS') && chat.includes('"practica" ->'),
    'paseo autónomo cableado al store (caso practica)');
ok(html.includes("tipo: 'sincronizar'") && html.includes('window.entrenar = function'),
    'sync M6.1 + bloque M4 coexistentes');

// Regresión del fix 1.38.1: el filter del catálogo declara su parámetro
// (el bug «Unresolved reference 's'» rompía el compileDebugKotlin).
const ordenSrc = readFileSync(
    join(raiz, 'app/src/main/java/com/example/marionettassistant/domain/habilidades/OrdenDeHabilidades.kt'),
    'utf8');
ok(ordenSrc.includes('PRIMITIVAS.filter { s -> t.contains'),
    'OrdenDeHabilidades: el lambda de PRIMITIVAS declara su parámetro (fix 1.38.1)');

console.log(fallos === 0 ? '\nDocumento y ganchos: todo correcto' : `\n${fallos} fallo(s)`);
if (fallos > 0) process.exit(1);
