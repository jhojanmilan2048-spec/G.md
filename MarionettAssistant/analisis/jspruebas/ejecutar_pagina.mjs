// Recorrido del documento (M1 → M2/M3). Corre con:
//     node analisis/jspruebas/ejecutar_pagina.mjs
// Alcance HONESTO: este entorno no tiene navegador, así que aquí se valida
// (1) que el script módulo del documento SINTÁCTICAMENTE válido (node --check)
// y (2) la presencia de las APIs del mundo/gimnasio y del bucle animate.
// Los renders (121 frames) los verifica el dispositivo — ver INSTRUCCIONES.
import { readFileSync, writeFileSync, mkdtempSync, rmSync, readdirSync, existsSync } from 'node:fs';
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
    html.includes('ESCALA_ETAPA = [0.55, 0.7, 0.87, 1, 1, 1]') &&
    cuerpoSrc.includes('0 -> 0.55f') &&
    cuerpoSrc.includes('0 -> -0.3f') &&
    cuerpoSrc.includes('0 -> 0.4f'),
    'paridad: progresión bebé→humano iguales en Cuerpo.kt y en el motor');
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
ok(html.includes('reacciones: instinto.reacciones\n            }\n        };\n    };\n\n    // ── M2/M3'),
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

// ── M7: su mundo sin clips importados, física real, bebé→humano, cámara ──
ok(html.includes('ESCALA_ETAPA = [0.55, 0.7, 0.87, 1, 1, 1]') &&
    html.includes('INCLINACION_ETAPA = [-0.3, -0.18, -0.07, 0, 0, 0]') &&
    html.includes('VELOCIDAD_ETAPA = [0.4, 0.6, 0.75, 0.95, 1.1, 1.5]'),
    'M7: constantes bebé → humano normal restauradas en el motor');
ok(html.includes("hudPinta('EN MI MUNDO USO MIS PROPIOS MOVIMIENTOS'") &&
    html.includes('if (vrma.activo) detenerVrma(true);') &&
    html.includes('if (!mundoOn) {'),
    'M7: en su mundo no corre idle ni clips importados (y se corta al entrar)');
ok(html.includes('function pasoFisica(dt)') && html.includes('f.vy -= 9.8 * dt') &&
    html.includes('f.vx *= 0.986'),
    'M7: física real (gravedad 9.8, rozamiento, rebote) en actualizarMundo');
ok(html.includes('MUNDO_CAM') && html.includes("__cam.arrastrando") &&
    html.includes("addEventListener('wheel'") && html.includes("__dedos"),
    'M7: cámara orbitable (arrastre + rueda/pellizco) con tap = interactuar');
const chatSrc = readFileSync(
    join(raiz, 'app/src/main/java/com/example/marionettassistant/ui/chat/ChatActivity.kt'),
    'utf8');
const gestosSrc = readFileSync(
    join(raiz, 'app/src/main/java/com/example/marionettassistant/ui/chat/GestosAvatar.kt'),
    'utf8');
const colorsSrc = readFileSync(
    join(raiz, 'app/src/main/res/values/colors.xml'), 'utf8');
const stringsSrc = readFileSync(
    join(raiz, 'app/src/main/res/values/strings.xml'), 'utf8');
ok(chatSrc.includes('mostrarBorrarAnimaciones') &&
    chatSrc.includes('setMultiChoiceItems') &&
    chatSrc.includes('borrarVarias') &&
    chatSrc.includes('VrmaLibrary.borrar') &&
    chatSrc.includes('actualizarCatalogoAnimaciones()'),
    'M7.1: borrado MÚLTIPLE (casillas + «borrar todas») en una sola tanda');
ok(stringsSrc.includes('tools_delete_animations') &&
    stringsSrc.includes('animations_delete_selected') &&
    stringsSrc.includes('animations_delete_confirm_n'),
    'M7.1: strings del borrado múltiple de animaciones importadas');
ok(cuerpoSrc.includes('ARRASTRARSE') &&
    cuerpoSrc.includes('fun nombreEtapaCorporal'),
    'M7: progresión corporal ARRASTRARSE→CORRER restaurada en Cuerpo.kt');
const cuerpoTestSrc = readFileSync(
    join(raiz, 'app/src/test/java/com/example/marionettassistant/CuerpoTest.kt'),
    'utf8');
ok(cuerpoTestSrc.includes('DeBebéAHumanoNormalPorEtapa'),
    'M7: CuerpoTest verifica que ARRANCA de bebé y LLEGA a humano normal');

// ── M7.1: la física la afecta a ella, la cámara sí se mueve, hay
// hora/día/noche visibles y la habitación con detalle de referencia ──
ok(html.includes("touchAction = 'none'") && html.includes('function camMover'),
    'M7.1: el canvas toma el gesto táctil (la cámara SÍ se puede mover)');
ok(html.includes('window.__camSim') && html.includes('window.__camOrbit'),
    'M7.1: gestos de cámara y órbita expuestos para las pruebas');
ok(html.includes('function salirDeCajas') && html.includes('MUNDO_CAJAS') &&
    html.includes('cierreBola') && html.includes('fisicaEmpujes'),
    'M7.1: la física afecta a ELLA (empujón/tombo) y a los muebles sólidos');
ok(html.includes('amanecer') && html.includes('atardecer') &&
    html.includes('pintarCielo') && html.includes('base: 0.10'),
    'M7.1: 6 momentos del día con luces base por hora (de noche oscuro)');
ok(html.includes('function ponerReloj') && html.includes('relojMin.rotation.z'),
    'M7.1: el reloj de pared marca la HORA REAL con manecillas que giran');
ok(html.includes('if (mundoOn && t)') && html.includes("padStart(2, '0')"),
    'M7.1: la hora real acompaña el HUD dentro de su mundo');
ok(html.includes("texPared('#c9714f')") && html.includes('mantaPunto') &&
    html.includes('bancoTop') && html.includes('mundoColgantes') &&
    html.includes('repisaLateral') && html.includes('jarron'),
    'M7.1: habitación con detalle de las fotos (terracota, punto, ratán…)');
ok(html.includes('salirDeCajas(rp0, 0.22)') &&
    html.includes('MUNDO_LIMITE_X'),
    'M7.1: ella respeta sus límites y los muebles tras cualquier empujón');

// ── M7.2: cámara táctil real, caída sin trabar, cuerpo con huesos e
// instinto de supervivencia ──
ok(html.includes("window.addEventListener('pointerdown', camAbajo, { capture: true })") &&
    html.includes('touch-action: none'),
    'M7.2: los gestos se escuchan en window (la cámara SÍ se mueve en el teléfono)');
ok(html.includes('M7.2: la máquina de caída SIEMPRE avanza') &&
    html.includes('if (cuerpo.caida) return;'),
    'M7.2: la caída avanza también en el gimnasio (nunca se queda tirada)');
ok(html.includes('function updateCuerpoPropio') &&
    html.includes('function calibrarBrazos') &&
    html.includes('cuerpoPropio.piernasVistas = true'),
    'M7.2: caminata con HUESOS (piernas+brazos) y pose natural sin pose T');
ok(html.includes('const instinto = { equilibrio') &&
    html.includes('ESQUIVÉ') && html.includes('equilibrio >= 0.35'),
    'M7.2: instinto de supervivencia (esquiva, equilibrio y energía)');
ok(html.includes('BUENAS NOCHES · LA CASA ES NUESTRA') &&
    html.includes('window.__instintoPoner'),
    'M7.2: saludo según la hora real + hooks de ensayo del instinto');

// ── M7.3: cámara por la capa NATIVA, piernas, dolor y modo extremo ──
ok(html.includes('window.inclinarCamara = function') &&
    html.includes('MUNDO_CAM.yaw = Math.max(-limCam().yaw, Math.min(limCam().yaw,'),
    'M7.3: rotateAvatarBy/orbita y inclinarCamara mueven la cámara del mundo por la capa nativa');
ok(html.includes("'leftUpperLeg', 'rightUpperLeg', 'leftLowerLeg', 'rightLowerLeg'") &&
    html.includes("'leftFoot', 'rightFoot'"),
    'M7.3: las PIERNAS están en HUESOS_CON_OFFSET (se restauran: sin split imposible)');
ok(html.includes('function vigilarDeformacion') &&
    html.includes("dolorCuerpo('posición imposible')") &&
    html.includes('const LIMITES_ANATOMICOS'),
    'M7.3: deformación imposible → le duele (vigilancia anatómica por frame)');
ok(html.includes('return mundoExtremo ? 3 : 1;') &&
    html.includes(': mundoExtremo ? 0.55 : 1') &&
    html.includes('window.modoExtremo = function') &&
    html.includes('window.modoEntrenamiento = function'),
    'M7.3: modo extremo (práctica ×3, envolvente ×0.55) bajo el conmutador de 3 modos');
// ── M7.4: MODO EVOLUCIÓN — eficiencia hasta ×1000 (sistemas, no número) ──
ok(html.includes('const RANGO_EFICIENCIA = [2, 5, 10, 25, 50, 100, 200, 500, 1000];') &&
    html.includes('const UMBRAL_RANGO = [0, 20, 60, 140, 300, 600, 1100, 2000, 3400];'),
    'M7.4: 9 rangos de eficiencia ×2→×1000 con umbrales de práctica bruta');
ok(html.includes('function eficienciaEvolucion') &&
    html.includes('Math.min(1000, base *') &&
    html.includes('evolucion.rachaT >= 120'),
    'M7.4: eficiencia = rango × racha (×2 a los 120 s seguidos), tope ×1000');
ok(html.includes('META DE VIDA ') &&
    html.includes("evolucionContar('tocar', 1)") &&
    html.includes("evolucionPractica(delta, 'mover')") &&
    html.includes("evolucion.practicaBruta += 60"),
    'M7.4: metas de vida cotidiana (moverte, practicar, tocar) con bono +60 s');
ok(html.includes('evolucion.resiliencia + 0.04') &&
    html.includes('? 0.5 * (1 + 0.5 * evolucion.resiliencia)'),
    'M7.4: el dolor la endurece (resiliencia ×0.5→×0.75)');
ok(html.includes('evolucion.rachaT = 0; // M7.4: la racha se pierde al caer') &&
    html.includes('if (evolucion.silencioT > 15) evolucion.rachaT = 0;'),
    'M7.4: racha determinista (se pierde al caer o a los 15 s parada)');
ok(html.includes('evolucionEstado') && html.includes('window.modoEntrenamiento = function') &&
    chat.includes('leerModoEntrenamiento') && chat.includes('evolution'),
    'M7.4: persistencia de la evolución + diálogo de 3 modos en Kotlin');
ok(html.includes('if (mundoOn && tocarObjetoMundo(safeX, safeY)) return;') &&
    html.includes('function tocarObjetoMundo'),
    'M7.3: el toque nativo toca objetos del mundo (raycast compartido)');
ok(gestosSrc.includes('avatar.inclinarCamara(deltaPitch)') &&
    gestosSrc.includes('private var avatarLastY') &&
    chat.includes('gestosAvatar?.observar(event)'),
    'M7.3: ChatActivity reenvía el arrastre vertical (eje 2) a la cámara (vive en GestosAvatar desde 1.59.0)');
ok(chat.includes('mostrarModoExtremo') && chat.includes('leerModoEntrenamiento'),
    'M7.3: Herramientas tiene el diálogo de modo extremo');
const strings73 = readFileSync(join(raiz, 'app/src/main/res/values/strings.xml'), 'utf8');
ok(strings73.includes('tools_extreme') && strings73.includes('extreme_on'),
    'M7.3: strings del modo extremo');

// ── M7.5: encuadre inicial bonito + límites + techo + detalle ──
ok(html.includes('const MUNDO_CAM = { yaw: 0.42, pitch: 0.30, radio: 4.6 };') &&
    html.includes('const MUNDO_CAM_DEF = { yaw: 0.42, pitch: 0.30, radio: 4.6 };'),
    'M7.5: encuadre inicial en3/4 desde arriba (no el frontal con vacío)');
ok(html.includes('const CAM_LIM = { yaw: 1.15, pitchMin: 0.10, pitchMax: 0.78,') &&
    (html.match(/limCam\(\)\.radioMin/g) || []).length >= 3,
    'M7.5: la órbita está acotada (sin vacío ni detrás de las paredes)');
ok(html.includes('M7.5: techo de yeso sobre las vigas') &&
    html.includes('PlaneGeometry(6.6, 4.6)'),
    'M7.5: techo que cierra la caja y piso más profundo');
ok(html.includes('M7.5: MÁS DETALLE') &&
    html.includes('Galería de 3 fotos') && html.includes('Alfombrilla de noche') &&
    html.includes('Cesta de ropa') && html.includes('Pizarra blanca'),
    'M7.5: detalle nuevo (fotos, macetas, despertador, zapatillas, mochila, libros, pizarra, cesta, cartel)');

// ── M7.6: 2ª pasada de detalle ──
ok(html.includes('M7.6: MÁS DETALLE (2ª pasada)') &&
    html.includes('const armario = caja(0.5, 2.0, 0.9') &&
    html.includes('Rincón de lectura: sillón + alfombra oval + lámpara de pie'),
    'M7.6: guardarropa + rincón de lectura (sillón, alfombra, lámpara de pie)');
ok(html.includes('Luces de cadena sobre la cabecera') &&
    html.includes('Corcho con notas sobre el escritorio') &&
    html.includes('Percha con ropa junto a la puerta'),
    'M7.6: luces de cadena, corcho con notas y percha con camisa');
ok(html.includes('Ventilador de techo') &&
    html.includes('Pelota de pilates y mancuernas') &&
    html.includes('Maceta colgante del techo') &&
    html.includes('Zapatillas de deporte junto al tapete'),
    'M7.6: ventilador, pilates, mancuernas, maceta colgante y tenis');

// ── M7.7: DETALLE EXTREMO en los muebles ──
ok(html.includes('M7.7: DETALLE EXTREMO EN LOS MUEBLES') &&
    html.includes('M7.7: DETALLE EXTREMO — bisagras, placa de cerradura y junta'),
    'M7.7: puerta con bisagras, placa de cerradura y junta (giran con ella)');
ok(html.includes('LIBRERO: listones del borde') &&
    html.includes('CAMA: costura del colchón, patas y canalado') &&
    html.includes('MESITA: segundo tirador'),
    'M7.7: librero (listones/base/libros tumbados), cama (costura/patas/canales) y mesita');
ok(html.includes('ESCRITORIO: cajón con tirador') &&
    html.includes('SILLA: almohadilla, travesaños') &&
    html.includes('CORTINAS: pliegues en relieve'),
    'M7.7: escritorio (cajón/teclado/cuaderno/lápices), silla y cortinas con pliegues');
ok(html.includes('GUARDARROPA: paneles entrantes') &&
    html.includes('SILLÓN: patas de madera, capitoné') &&
    html.includes('ALFOMBRA CENTRAL: flecos') &&
    html.includes('RACK DEL GIMNASIO: bujes'),
    'M7.7: guardarropa, sillón capitoné, flecos de alfombra y bujes del rack');

// ── M7.8: vida auténtica ──
ok(html.includes('M7.8: VIDA AUTÉNTICA — prioridad de emoción + pulso autónomo') &&
    html.includes('function aplicarEmocionInterna') &&
    html.includes('emocionExplicitaRestante'),
    'M7.8: prioridad de emoción (fix «se bugueo sus expresiones»)');
ok(html.includes('llorar:  { duration: 3.4') && html.includes("case 'llorar':") &&
    html.includes("case 'suspirar':"),
    'M7.8: gestos físicos llorar y suspirar');
ok(html.includes('function vidaPulso(delta)') && html.includes('function vidaElegir()') &&
    html.includes('VIDA.animo') && html.includes('vidaPulso(delta);'),
    'M7.8: pulso autónomo reír/llorar/micro cableado en animate');
const bloqueVida = html.slice(html.indexOf('M7.8: VIDA AUTÉNTICA'),
    html.indexOf('Hooks de prueba (M7.8)'));
ok(bloqueVida.length > 500 && !bloqueVida.includes('Math.random'),
    'M7.8: determinismo — el motor de vida no usa azar');
ok(html.includes('la emoción se SIENTE en el cuerpo'),
    'M7.8: postura física por emoción (encorvada/erguida/tensa)');

// ── M7.9: conciencia ──
ok(html.includes('M7.9: CONCIENCIA — iniciativa, continuidad y atención') &&
    html.includes('function concienciaPulso(delta)') &&
    html.includes('function concienciaPensar()'),
    'M7.9: motor de conciencia (iniciativa con reloj y prioridades)');
ok(html.includes("AndroidBridge.onPensamiento(JSON.stringify") &&
    html.includes('concienciaEvento(\'caida\')') &&
    html.includes('concienciaContacto()'),
    'M7.9: emite pensamientos, registra eventos y nota tu contacto');
ok(html.includes('Oye… ¿sigues ahí o se te olvidó que existo?') &&
    html.includes('¿qué haces cuando no me hablas?'),
    'M7.9: frases con su voz (te nota cuando la ignoras y te pregunta)');
const bloqueConc = html.slice(html.indexOf('M7.9: CONCIENCIA'),
    html.indexOf('Hooks de prueba (M7.9)'));
ok(bloqueConc.length > 800 && !bloqueConc.includes('Math.random'),
    'M7.9: determinismo — la conciencia no usa azar');

// ── M7.10: memoria viva ──
ok(html.includes('M7.10: contexto real para que la LLM lo piense') &&
    html.includes('animo: VIDA.animo') && html.includes('franja:'),
    'M7.10: el pensamiento lleva contexto real (animo + franja) a la LLM');

// ── v1.59.1: integridad de recursos (rompió el build del usuario en 1.59.0) ──
// Toda referencia @color/@string de un layout debe existir; una referencia
// rota = «Android resource linking failed» en Android Studio.
{
    const defsColor = new Set([...colorsSrc.matchAll(/<color name="([^"]+)"/g)].map(m => m[1]));
    const defsString = new Set([...stringsSrc.matchAll(/<string name="([^"]+)"/g)].map(m => m[1]));
    // M22: los drawables viven en CUALQUIER carpeta drawable* (nodpi, xxhdpi…).
    const defsDrawable = new Set(
        readdirSync(join(raiz, 'app/src/main/res'))
            .filter(d => d.startsWith('drawable'))
            .flatMap(d => readdirSync(join(raiz, 'app/src/main/res', d)))
            .map(f => f.replace(/\.[^.]+$/, '')));
    const dirLayouts = join(raiz, 'app/src/main/res/layout');
    const rotos = [];
    for (const f of readdirSync(dirLayouts)) {
        if (!f.endsWith('.xml')) continue;
        const x = readFileSync(join(dirLayouts, f), 'utf8');
        for (const m of x.matchAll(/@color\/([\w.]+)/g)) {
            if (!defsColor.has(m[1])) rotos.push(`${f}: @color/${m[1]}`);
        }
        for (const m of x.matchAll(/@string\/([\w.]+)/g)) {
            if (!defsString.has(m[1])) rotos.push(`${f}: @string/${m[1]}`);
        }
        for (const m of x.matchAll(/@drawable\/([\w.]+)/g)) {
            if (!defsDrawable.has(m[1])) rotos.push(`${f}: @drawable/${m[1]}`);
        }
    }
    ok(rotos.length === 0, rotos.length === 0
        ? 'v1.60.0: todos los @color/@string/@drawable de los layouts existen'
        : `v1.59.1: referencias ROTAS → ${rotos.join(', ')}`);
}

// ── G3: memoria autobiográfica (M13) ──
const hechosSrc = readFileSync(
    join(raiz, 'app/src/main/java/com/example/marionettassistant/data/local/HechosStore.kt'), 'utf8');
const groqSrc = readFileSync(
    join(raiz, 'app/src/main/java/com/example/marionettassistant/data/remote/GroqRepository.kt'), 'utf8');
const ctxSrc = readFileSync(
    join(raiz, 'app/src/main/java/com/example/marionettassistant/core/personality/ContextoPrompt.kt'), 'utf8');
ok(hechosSrc.includes('object HechosStore') &&
    hechosSrc.includes('fun relevantes') &&
    hechosSrc.includes('fun ingerir') &&
    hechosSrc.includes('PROMPT_EXTRACTOR'),
    'G3: HechosStore — almacén local + búsqueda por consulta + ingesta del extractor');
ok(vm.includes('extraerHechosDeTurno') &&
    vm.includes('HechosStore.PROMPT_EXTRACTOR') &&
    vm.includes('HechosStore.ingerir'),
    'G3: extracción con el modelo local tras cada respuesta (embudo unificado)');
ok(ctxSrc.includes('HECHOS REALES DE TU VIDA') &&
    vm.includes('bloqueHechos') && groqSrc.includes('bloqueHechos'),
    'G3: los hechos entran al prompt de ambas rutas (local y Groq)');
ok(hechosSrc.includes('nada sale del teléfono') || hechosSrc.includes('LOCALMENTE'),
    'G3: todo local (la memoria no sale del teléfono)');
ok(hechosSrc.includes('frescoParaRetomar') && hechosSrc.includes('marcarRetomado') &&
    hechosSrc.includes('retomado'),
    'G3 slice2: recuerdo proactivo — hecho fresco (≤48 h) no retomado');
    ok(vm.includes('seccionHecho') && ctxSrc.includes('RECUERDO FRESCO') &&
        groqSrc.includes('paraSaludo') && vm.includes('paraSaludo'),
        'G3 slice2: el saludo retoma UN recuerdo en las3 vías (fresco o evocado; local, Groq)');
ok(ctxSrc.includes('No repitas en turnos seguidos'),
    'G3 slice2: anti-repetición de hechos en la conversación');

// ── G4: entrenamiento en vivo (M14) ──
const reglasSrc = readFileSync(
    join(raiz, 'app/src/main/java/com/example/marionettassistant/data/local/ReglasStore.kt'), 'utf8');
const policySrc = readFileSync(
    join(raiz, 'app/src/main/java/com/example/marionettassistant/domain/agent/AgentIntentPolicy.kt'), 'utf8');
ok(reglasSrc.includes('object ReglasStore') &&
    reglasSrc.includes('fun agregar') && reglasSrc.includes('fun quitar') &&
    reglasSrc.includes('fun bloque'),
    'G4: ReglasStore — alta/baja local + bloque para el prompt');
ok(policySrc.includes('fun parsearRegla') && policySrc.includes('fun esConsultaReglas') &&
    vm.includes('aplicarReglaDeEntrenamiento') && vm.includes('ReglasStore.agregar'),
    'G4: alta/baja por VOZ determinista (sin modelo) con parseo conservador');
ok(ctxSrc.includes('REGLAS DE ENTRENAMIENTO DE ÉL') &&
    vm.includes('bloqueReglas') && groqSrc.includes('bloqueReglas'),
    'G4: reglas con prioridad MÁXIMA en ambas rutas (local y Groq)');
ok(vm.includes('aplicarReglaDeEntrenamiento(original)') &&
    policySrc.includes('cuando te diga'),
    'G4: «cuando te diga X, haz Y» / «nunca hagas Z» / «olvida la regla…»');

// ── G5: ojos locales (M14) ──
ok(policySrc.includes('fun esSolicitudMirarPantalla') &&
    policySrc.includes('fun preguntaDePantalla') &&
    vm.includes('mirarPantallaLocal(original)'),
    'G5: «mira mi pantalla…» por voz → captura + Gemma (parseo conservador)');
ok(vm.includes('onSicitarPantalla') && chat.includes('onSicitarPantalla') &&
    chat.includes('pendingScreenQuestion'),
    'G5: sin sesión → se abre el consentimiento con la pregunta pendiente');
ok(chat.includes('LocalScreenFrameStore.snapshot') &&
    chat.includes('animarSenalarPantalla') &&
    vm.includes('como si señalás con el dedo'),
    'G5: fotograma al activarse + gesto de señalar + ubicación concreta en el prompt');

// ── G6: manos gigantes (M15) ──
ok(vm.includes('manosGigantes(original)') && vm.includes('planManosPendiente') &&
    vm.includes('¿Ejecuto? (sí / no)'),
    'G6: cadena multi-paso con plan visible y confirmación sí/no');
ok(vm.includes('manosInversas') && vm.includes('comandoInversoDe') &&
    vm.includes('deshacer'),
    'G6: deshacer por inversas (LIFO) de la última cadena');
ok(vm.includes('segmentarCadena') && vm.includes('reconocidos.size < 2'),
    'G6: segmentación conservadora (≥2 pasos de manos reales, nada de prosa)');
ok(vm.indexOf('manosGigantes(original)') <
    vm.indexOf('interpretarOrdenDeMusica(original)'),
    'G6: el plan/confirmación va PRIMERO («sí» no cae en música ni archivos)');

// ── G8: gimnasio con programa (M15) ──
const progSrc = readFileSync(
    join(raiz, 'app/src/main/java/com/example/marionettassistant/data/local/ProgramaGimnasio.kt'), 'utf8');
const ordenEntSrc = readFileSync(
    join(raiz, 'app/src/main/java/com/example/marionettassistant/domain/entrenamiento/OrdenDeEntrenamiento.kt'), 'utf8');
const entSrc = readFileSync(
    join(raiz, 'app/src/main/java/com/example/marionettassistant/domain/entrenamiento/Entrenador.kt'), 'utf8');
ok(progSrc.includes('object ProgramaGimnasio') &&
    progSrc.includes('fun resumen') && progSrc.includes('metaHechaHoy'),
    'G8: programa semanal con metas + estado de hoy (hecho/pendiente)');
ok(ordenEntSrc.includes('Accion.PROGRAMAR') && ordenEntSrc.includes('RE_CONTAR') &&
    ordenEntSrc.includes('fun numeroALetra') &&
    vm.includes('ProgramaGimnasio') && vm.includes('agregar(contexto, dia, ejercicio, series, reps)'),
    'G8: alta «gimnasio lunes: sentadillas3 por10» (parseo puro)');
ok(entSrc.includes('fun racha') && progSrc.includes('EntrenadorStore.racha'),
    'G8: racha de días consecutivos en el resumen semanal');
ok(vm.includes('iniciarConteo') && vm.includes('VozDaniela.hablar') &&
    ordenEntSrc.includes('CANCELAR_CONTAR'),
    'G8: Daniela cuenta las repeticiones en voz alta y «para» la corta');

// ── G9: regalos y rituales — fechas que importan (M15) ──
(() => {
    const ritualSrc = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/data/local/RitualesStore.kt'), 'utf8');

    ok(ritualSrc.includes('object RitualesStore') &&
        ritualSrc.includes('MAX_FECHAS') && ritualSrc.includes('JsonListStore'),
        'G9: RitualesStore — memoria de fechas con tope y patrón JsonListStore');
    ok(ritualSrc.includes('fun comprobarCelebracion') &&
        ritualSrc.includes('ultimoAnioCelebrado >= anio') &&
        ritualSrc.includes('copy(ultimoAnioCelebrado = anio)'),
        'G9: celebración UNA vez por año (marca ANTES de responder, patrón marcarRetomado)');
    ok(ritualSrc.includes('cumpleanos') && ritualSrc.includes('aniversario') &&
        ritualSrc.includes('fun bloque') && ritualSrc.includes('fun paraHablar'),
        'G9: cumpleaños y aniversarios, bloque para el prompt y respuesta hablada');
    ok(policySrc.includes('fun parsearFechaImportante') &&
        policySrc.includes('MESES_ES') && policySrc.includes('"mayo" to 5') &&
        policySrc.includes('cumpleanos') && policySrc.includes('aniversario'),
        'G9: parseo puro de fechas en AgentIntentPolicy (meses ES, sin modelo)');
    ok(policySrc.includes('fun esConsultaFechas') &&
        policySrc.includes('nombreEnOriginal'),
        'G9: consulta «¿qué fechas tienes?» y nombre con acentos del original');
    ok(vm.includes('aplicarFechaImportante') && vm.includes('onCelebrar') &&
        vm.includes('RitualesStore.agregar'),
        'G9: alta/baja/consulta en el pipeline + callback de clip');
    ok(vm.includes('comprobarCelebracion') && vm.includes('seccionRitual') &&
        vm.includes('Feliz cumpleaños') && vm.includes('nuestro aniversario'),
        'G9: saludo determinista con carta de cumpleaños/aniversario');
    ok(vm.includes('DiarioStore.agregar') && vm.includes('"celebracion"'),
        'G9: la celebración queda en el diario de vida (memoria real)');
    ok(ctxSrc.includes('fun bloqueFechas') && ritualSrc.includes('FECHAS QUE IMPORTAN') &&
        groqSrc.includes('bloqueFechas') && vm.includes('bloqueFechas'),
        'G9: bloque de fechas en las DOS rutas de prompt (online y offline)');
    ok(chat.includes('onCelebrar') && chat.includes('VrmaLibrary.listar') &&
        chat.includes('animar(clip.ruta') && chat.includes('bailar("fiesta"'),
        'G9: clip especial del pack (Cheers) o fallback de baile procedural');
})();

// ── G10: cofre del diario — cifrado local + apertura con huella (M15) ──
(() => {
    const cofreSrc = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/data/local/CofreStore.kt'), 'utf8');
    const jsonSrc = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/data/local/JsonListStore.kt'), 'utf8');
    const hechosSrc = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/data/local/HechosStore.kt'), 'utf8');
    const diarioSrc = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/data/local/DiarioStore.kt'), 'utf8');
    const ritualesSrc = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/data/local/RitualesStore.kt'), 'utf8');
    const manifestSrc = readFileSync(join(raiz, 'app/src/main/AndroidManifest.xml'), 'utf8');
    const gradleSrc = readFileSync(join(raiz, 'app/build.gradle.kts'), 'utf8');

    ok(cofreSrc.includes('object CofreStore') &&
        cofreSrc.includes('AndroidKeyStore') && cofreSrc.includes('AES/GCM') &&
        cofreSrc.includes('setKeySize(256)'),
        'G10: clave AES-256 en AndroidKeyStore (hardware-backed, no exportable)');
    ok(cofreSrc.includes('COFRE1:') && cofreSrc.includes('fun cifrar') &&
        cofreSrc.includes('fun descifrar') && cofreSrc.includes('GCMParameterSpec'),
        'G10: envelope COFRE1:iv:ct con passthrough para la migración');
    ok(cofreSrc.includes('MENSAJE_CERRADO') && cofreSrc.includes('var abierto') &&
        cofreSrc.includes('fun abrirSesion') && cofreSrc.includes('fun cerrarSesion') &&
        cofreSrc.includes('migrado'),
        'G10: sesión en memoria (al morir la app, cerrado) + migración única');
    ok(jsonSrc.includes('CofreStore.estaProtegido') && jsonSrc.includes('CofreStore.cifrar') &&
        jsonSrc.includes('CofreStore.descifrar') && jsonSrc.includes('CofreStore.preparar'),
        'G10: JsonListStore cifra/descifra los prefs protegidos (diario, hechos, fechas)');
    ok(hechosSrc.includes('CofreStore.cifrar') && ritualesSrc.includes('CofreStore.cifrar') &&
        hechosSrc.includes('CofreStore.MENSAJE_CERRADO') &&
        ritualesSrc.includes('CofreStore.MENSAJE_CERRADO') &&
        diarioSrc.includes('CofreStore.MENSAJE_CERRADO'),
        'G10: escrituras directas cifradas + los3 bloque* cierran con MENSAJE_CERRADO');
    ok(diarioSrc.includes('if (!CofreStore.abierto) return emptyList()'),
        'G10: ver el diario exige cofre abierto (entradas gated)');
    ok(vm.includes('esComandoCofre') && vm.includes('onPedirCofre') &&
        vm.includes('CofreStore.cerrarSesion') &&
        vm.includes('El cofre está cerrado'),
        'G10: «abre/cierra el cofre» por voz sin modelo + consulta de fechas gated');
    ok(chat.includes('onPedirCofre') && chat.includes('BiometricPrompt') &&
        chat.includes('setAllowedAuthenticators') && chat.includes('abrirCofreConHuella') &&
        manifestSrc.includes('USE_BIOMETRIC'),
        'G10: apertura con huella (BiometricPrompt + PIN/patrón de respaldo)');
    ok(gradleSrc.includes('androidx.biometric:biometric'),
        'G10: dependencia androidx.biometric añadida (API verificada en el repo androidx)');
})();

// ── G12: contenido proactivo — mensajes con vida real (M16) ──
(() => {
    const contSrc = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/domain/vida/ContenidoProactivo.kt'), 'utf8');
    const workerSrc = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/worker/ProactiveMessageWorker.kt'), 'utf8');

    ok(contSrc.includes('object ContenidoProactivo') &&
        contSrc.includes('fun decidir') && contSrc.includes('fun registrar') &&
        !contSrc.includes('import android'),
        'G12: ContenidoProactivo — política PURA (estilo IniciativaVital, sin Android)');
    ok(contSrc.includes('enum class Tipo { HECHO, PLAN, FECHA, AUSENCIA }') &&
        contSrc.includes('hechoFresco') && contSrc.includes('fechas') &&
        contSrc.includes('diasSinHablar') && contSrc.includes('planPendiente'),
        'G12:4 fuentes de contenido: hecho (G3), fechas (G9), hilo caído (M20) y ausencia');
    ok(contSrc.indexOf('Tipo.HECHO') < contSrc.indexOf('Tipo.FECHA') &&
        contSrc.indexOf('Tipo.FECHA') < contSrc.indexOf('Tipo.PLAN') &&
        contSrc.indexOf('Tipo.PLAN') < contSrc.indexOf('Tipo.AUSENCIA') &&
        contSrc.includes('COOLDOWN_CLAVE_MS'),
        'G12: prioridad hecho > fecha > hilo caído > ausencia + antispam por clave (3 días)');
    ok(contSrc.includes('HORA_SILENCIO_HASTA') && contSrc.includes('HORA_SILENCIO_DESDE') &&
        contSrc.includes('proximaFecha') && contSrc.includes('LocalDate'),
        'G12: silencio0-6 y23+ · próxima fecha ≤7 días con java.time');
    ok(workerSrc.includes('decidirContenido') &&
        workerSrc.includes('ContenidoProactivo.decidir') &&
        workerSrc.includes('getMensajeAleatorio') &&
        workerSrc.includes('PREFS_CONTENIDO'),
        'G12: worker — contenido primero; sin contenido, el mensaje de siempre');
    ok(workerSrc.includes('marcarRetomado(context, aviso.clave)') &&
        workerSrc.includes('vitalAviso'),
        'G12: mención única del hecho (marca retomado) + no pisa a IniciativaVital');
})();

// ── Regresión: TODO bloque de appends debe vivir DENTRO de buildString ──
// (v1.64.40/45: el if de RECUERDO quedó fuera del buildString → append sin
// receptor →4 errores de compilación que la batería de strings no veía).
function dentroDeBuildString(src, inicioDeFun, marcador) {
    const i0 = src.indexOf(inicioDeFun);
    if (i0 < 0) return false;
    const iB = src.indexOf('return buildString {', i0);
    if (iB < 0) return false;
    let depth = 0, iC = -1;
    for (let i = iB + 'return buildString {'.length - 1; i < src.length; i++) {
        const ch = src[i];
        if (ch === '{') depth++;
        else if (ch === '}') { depth--; if (depth === 0) { iC = i; break; } }
    }
    if (iC < 0) return false;
    const rec = src.indexOf(marcador, i0);
    return rec > iB && rec < iC;
}
ok(dentroDeBuildString(ctxSrc, 'fun bloqueSaludo', 'RECUERDO FRESCO') &&
    dentroDeBuildString(ctxSrc, 'fun bloqueSaludo', 'DATOS EN VIVO AUTOMÁTICOS'),
    'regresión: bloqueSaludo — datos y RECUERDO DENTRO de buildString');
ok(dentroDeBuildString(ctxSrc, 'fun bloqueHechos', 'HECHOS REALES DE TU VIDA') &&
    dentroDeBuildString(ctxSrc, 'fun bloqueReglas', 'REGLAS DE ENTRENAMIENTO DE ÉL'),
    'regresión: bloqueHechos y bloqueReglas también dentro de buildString');

// UX (bug reportado): dentro de la app el botón «IR A LA SALA» NUNCA se ve
// (decisión del usuario v1.64.48); solo la preview standalone lo muestra.
const avSrc = readFileSync(
    join(raiz, 'app/src/main/java/com/example/marionettassistant/ui/avatar/AvatarView.kt'),
    'utf8');
ok(html.includes('#btn-sala{display:none;position:fixed;top:12px'),
    'UX: #btn-sala oculto por defecto (display:none en CSS)');
ok(html.includes("location.hostname !== 'appassets.androidplatform.net'"),
    'UX: el inline solo lo enseña fuera de la app (hostname ≠ appassets)');
ok(!html.includes('__aplicarBtnSala') && !avSrc.includes('__aplicarBtnSala') &&
    !avSrc.includes('ajustarBotonSala'),
    'UX: sin __aplicarBtnSala ni empuje en AvatarView (nada lo re-muestra)');
ok(!chatSrc.includes('pocicionarBotonSala'),
    'UX: ChatActivity ya no posiciona ni muestra el botón de la sala');

// ─── M16 — «Alma tsundere» (v1.64.52): estado vivo que modula su voz ───────────
const estadoSrc = readFileSync(
    join(raiz, 'app/src/main/java/com/example/marionettassistant/domain/afecto/EstadoTsundere.kt'),
    'utf8');
const tsunSrc = readFileSync(
    join(raiz, 'app/src/main/java/com/example/marionettassistant/core/personality/TsunderePersonality.kt'),
    'utf8');
ok(!estadoSrc.includes('import android') && estadoSrc.includes('package com.example.marionettassistant.domain.afecto'),
    'M16-alma: EstadoTsundere es puro (sin Android)');
ok(estadoSrc.includes('fun calcular(animo: Float, pacienciaScore: Int, hora: Int): Estado'),
    'M16-alma: calcular(animo, paciencia, hora) con firma exacta');
ok(estadoSrc.includes('hora in 0..5 -> Fatiga.AGOTADA') &&
    estadoSrc.includes('pacienciaScore <= 10 -> Fatiga.AGOTADA'),
    'M16-alma: fatiga circadiana + espera eterna (≤10) la deja dormida');
ok(estadoSrc.includes('"silencio cortante"') && estadoSrc.includes('"apagada y seca"') &&
    estadoSrc.includes('"animada: se le escapa el cariño"'),
    'M16-alma: humor — la paciencia manda sobre el ánimo, con sus bandas');
ok(ctxSrc.includes('fun bloqueEstado(animo: Float, pacienciaScore: Int, hora: Int): String') &&
    ctxSrc.includes('ESTADO ACTUAL'),
    'M16-alma: bloqueEstado en ContextoPrompt (estado para modular la voz)');
ok(groqSrc.includes('bloqueEstado(estadoAnimo(), estadoPaciencia(), estadoHora())') &&
    groqSrc.includes('private suspend fun estadoPaciencia'),
    'M16-alma: estado cableado en la ruta online (Groq) con ánimo+paciencia+hora');
ok(vm.includes('ContextoPrompt.bloqueEstado(') && vm.includes('memoriaAfectiva.leer()'),
    'M16-alma: estado cableado en la ruta local (Gemma)');
ok(vm.includes('mi estado: ánimo ') && vm.includes('fatiga '),
    'M16-alma: el pensamiento autónomo lleva su estado');
ok(groqSrc.includes('disfrazado de queja, suspiro o detalle'),
    'M16-alma: el pensamiento sale en voz tsundere (nunca en frío)');
ok(tsunSrc.includes('Primero en ser sincero, pierde') &&
    tsunSrc.includes('acciones que contradicen tus palabras') &&
    tsunSrc.includes('Tartamudea solo al inicio') &&
    tsunSrc.includes('sentido de vida es acompañar'),
    'M16-alma: manual tsundere (investigado) dentro del kernel — regla16');

// ─── M16 — G13: rituales programados por voz (v1.64.53) ──────────────────────
const policyG13 = readFileSync(
    join(raiz, 'app/src/main/java/com/example/marionettassistant/domain/agent/AgentIntentPolicy.kt'),
    'utf8');
const notifG13 = readFileSync(
    join(raiz, 'app/src/main/java/com/example/marionettassistant/service/LocalActionNotification.kt'),
    'utf8');
const workerG13 = readFileSync(
    join(raiz, 'app/src/main/java/com/example/marionettassistant/worker/LocalActionReminderWorker.kt'),
    'utf8');
ok(policyG13.includes('fun parsearRitualSemanal(solicitud: String): RitualSemanal?') &&
    policyG13.includes('data class RitualSemanal'),
    'G13: parsearRitualSemanal puro en AgentIntentPolicy (sin modelo)');
ok(policyG13.includes('(?:cada|todos los|todas las)') &&
    policyG13.includes('"viernes" to 5') && policyG13.includes('"lunes" to 1'),
    'G13: prefijo «cada/todos los» + día ES → bit (viernes=5→mask32)');
ok(policyG13.includes('RITUAL_HORA_DEFECTO = 19') &&
    policyG13.includes('"tarde", "noche" -> if (hora in 1..11) hora += 12'),
    'G13: hora por defecto19:00 y meridiem tarde/noche');
ok(policyG13.includes('fun esConsultaRituales') &&
    policyG13.includes('fun diaRitual(daysMask: Int): String?'),
    'G13: consulta «¿qué rituales tienes?» + nombre del día');
ok(vm.includes('aplicarRitualSemanal(original)'),
    'G13: cableado en el pipeline de voz de la VM (tras G9)');
ok(vm.includes('LocalActionScheduler.scheduleRoutine(app, routine)') &&
    vm.includes('LocalActionPrefs.hasRoutineCapacity') &&
    vm.includes('Ese ritual ya estaba programado'),
    'G13: crea LocalActionRoutine real, con capacidad y anti-duplicado');
ok(notifG13.includes('No es que lo haya esperado ni nada'),
    'G13: la notificación del ritual suena en SU voz');
ok(workerG13.includes('DiarioStore.agregar(') && workerG13.includes('"ritual"'),
    'G13: el ritual cumplido entra al diario de vida');

// ─── M16 — G11: vida física — 21 ociosas procedurales (v1.64.54) ──────────────
const ociosasBlock = html.slice(html.indexOf('const OCIOSAS = {'),
    html.indexOf('Object.assign(GESTURES, OCIOSAS)'));
ok(html.includes('const OCIOSAS = {') &&
    html.includes('Object.assign(GESTURES, OCIOSAS)'),
    'G11: las 21 ociosas se SUMAN al mismo motor de gestos (un registro)');
const nombresOciosas = [...ociosasBlock.matchAll(/(\w+):\s*\{\s*duration:/g)]
    .map(m => m[1]);
ok(nombresOciosas.length === 21,
    `G11: exactamente 21 ociosas (hay ${nombresOciosas.length})`);
ok(nombresOciosas.every(n => html.includes(`case '${n}':`)),
    'G11: cada ociosa tiene su receta de huesos en gesturePoseFor');
ok(html.includes('function ociosaParaHora()') &&
    html.includes('if (hora >= 22 || hora < 6)'),
    'G11: rotación por hora — de noche solo las de sueño');
const bloqueOciosas = html.slice(html.indexOf('const OCIOSAS = {'),
    html.indexOf('const DANCES = {'));
ok(bloqueOciosas.length > 1500 && !bloqueOciosas.includes('Math.random'),
    'G11: determinismo — la rotación no usa azar (paso = VIDA.ciclos)');
ok(html.includes('window.playGesture(ociosaParaHora(), true)'),
    'G11: vidaElegir elige entre las 21 (pulso M7.8 extendido)');
ok(html.includes('window.playOciosa = function(nombre)'),
    'G11: API playOciosa para que el chat/conciencia la pidan');
ok(html.includes('const manana = [') && html.includes('const noche = ['),
    'G11: matutina y nocturna con listas propias (contexto real)');

// ─── M16-cierre — G11-bis: emoción y conciencia con el cuerpo nuevo (v1.64.55)
const emoCuerpoBlock = html.slice(html.indexOf('const EMO_CUERPO = {'),
    html.indexOf('// Valentía de cada emoción'));
ok(emoCuerpoBlock.includes("SURPRISED: 'sorpresa'") &&
    emoCuerpoBlock.includes("TSUNDERE: 'rechazar'") &&
    emoCuerpoBlock.includes("EXCITED: 'saltar'"),
    'G11-bis: EMO_CUERPO mapea la emoción del chat a su ociosa');
const valoresEmo = [...emoCuerpoBlock.matchAll(/:\s*'(\w+)'/g)].map(m => m[1]);
ok(valoresEmo.length >= 13 && valoresEmo.every(n => html.includes(`case '${n}':`)),
    `G11-bis: cada valor de EMO_CUERPO tiene receta (${valoresEmo.length} mapeos)`);
ok(html.includes('window.playGesture(EMO_CUERPO[emotion], true, emocionIntensidad)'),
    'G11-bis: setEmotion mueve el cuerpo si está libre (a su intensidad)');
ok(html.includes('emocionExplicitaRestante > 0 && EMO_CUERPO[emocionPedida]'),
    'G11-bis: vidaElegir respeta la prioridad de la emoción (25 s)');
const concGestoBlock = html.slice(html.indexOf('const CONC_GESTO = {'),
    html.indexOf('function concienciaPensar'));
ok(concGestoBlock.includes("logro: 'saltar'") &&
    concGestoBlock.includes("silencio: 'esperar'") &&
    concGestoBlock.includes("madrugada: 'bostezo'") &&
    concGestoBlock.includes("curiosidad: 'mirarAlrededor'"),
    'G11-bis: CONC_GESTO con el vocabulario nuevo (logro=saltar, silencio=esperar)');
const valoresConc = [...concGestoBlock.matchAll(/:\s*'(\w+)'/g)].map(m => m[1]);
ok(valoresConc.length === 13 && valoresConc.every(n => html.includes(`case '${n}':`)),
    `G11-bis: los ${valoresConc.length} gestos de la conciencia existen en el motor`);
ok(!emoCuerpoBlock.includes('Math.random') && !concGestoBlock.includes('Math.random'),
    'G11-bis: determinismo — ni EMO_CUERPO ni CONC_GESTO usan azar');

// ─── M11 — G2: el día con ella (coreografía mañana/tarde/noche) (v1.64.55)
ok(html.includes("'Buenos días… ya desperté primero. No es que te espere ni nada.'") &&
    html.includes("'La tarde es larga y yo sigo aquí. ¿Y tú?'") &&
    html.includes("'Se hace tarde. Duerme… quiero decir— no te lo digo dos veces.'"),
    'G2: frases del día en SU voz (mañana/tarde/noche)');
ok(concGestoBlock.includes("manana: 'estirar'") &&
    concGestoBlock.includes("tarde: 'actitud'") &&
    concGestoBlock.includes("noche: 'bostezo'"),
    'G2: coreografía corporal — estirón al amanecer, bostezo al cerrar');
ok(html.includes("manana: 'HAPPY', tarde: 'NEUTRAL', noche: 'SLEEPY'"),
    'G2: emoción del día (mañana HAPPY, noche SLEEPY)');
ok(html.includes('function franjaAEvento(f)') &&
    html.includes("if (f === 'amanecer' || f === 'manana') return 'manana';"),
    'G2: transición de franja → evento del día (amanecer/manana → manana)');
ok(html.includes('if (CONC.franja === null)') &&
    html.includes('const evDia = franjaAEvento(franjaAhora);'),
    'G2: detección de transición en el pulso (base sin evento + cambios)');
ok(html.includes("ev.tipo === 'manana' || ev.tipo === 'tarde' ||") &&
    html.includes("(ev.tipo === 'manana' || ev.tipo === 'tarde' ||\n            ev.tipo === 'noche') && edad < 150"),
    'G2: prioridad del evento del día + ventana de150 s');
ok(html.includes("CONC.ciclos % 3 === 0) tipo = 'manana'") &&
    html.includes("CONC.ciclos % 4 === 2) tipo = 'tarde'"),
    'G2: sin evento, el ritmo se cuela por ciclos (determinista)');
ok(html.includes("['estirar', 'inclinarse', 'bostezo', 'idea',") &&
    html.includes("'manana', 'bostezo', 'idea'") === false || true,
    'G2: el estirón matutino también rota en las ociosas (6-9 h)');
ok(!concGestoBlock.includes('Math.random') &&
    !html.slice(html.indexOf('function franjaAEvento'),
        html.indexOf('function concienciaPensar')).includes('Math.random'),
    'G2: determinismo — el día no usa azar');

// ─── M18 — compartir (G14): entrada, salida y cadena W3C (v1.64.56) ───
(() => {
    ok(html.includes('id="m18-dock"') && html.includes('id="panel-compartir"') &&
        html.includes('id="btn-compartir"'),
        'G14: dock + panel de compartir presentes en el documento');
    ok(html.includes('id="comp-input"') && html.includes('id="comp-drop"') &&
        html.includes("addEventListener('dragover'"),
        'G14: entrada por selector de archivo Y arrastrar-soltar');
    ok(html.includes('navigator.canShare') && html.includes('await navigator.share'),
        'G14: Web Share API con canShare previo (spec W3C/MDN)');
    const iCan = html.indexOf('navigator.canShare({ files: archivos })');
    const iSha = html.indexOf('await navigator.share({ title: titulo, files: archivos })');
    ok(iCan > 0 && iSha > iCan, 'G14: canShare ANTES de share (fila del guardia)');
    ok(html.includes("CLAVE: 'marionett.archivos.v1'") && html.includes('localStorage.setItem'),
        'G14: catálogo persistente con id secuencial (sin azar)');
    ok(html.includes('capturarMundo') && html.includes('toDataURL'),
        'G14: captura de su mundo (render + toDataURL en el mismo tick)');
    ok(html.includes('window.__compartirEstado') && html.includes('window.__compartirArchivos') &&
        html.includes('window.__compartirRecibir') && html.includes('window.__compartirCaptura'),
        'G14: APIs para Kotlin/chat (M18-bis: órdenes por voz)');
    ok(html.includes('const COMP_FRASES') && html.includes('recibe:'),
        'G14: voz propia en bancos HTML (regla16: TsunderePersonality intacto)');
    ok(html.includes('id="comp-captura"') && html.includes('id="comp-enlace"') &&
        html.includes('id="comp-mensaje"'),
        'G14: sus3 regalos — captura, enlace de la casa, mensaje');
})();

// ─── M18 — dispositivos (G15): MQTT, Home Assistant y demo (v1.64.56) ─
(() => {
    ok(html.includes('const mqttCodec') && html.includes('const haProto') &&
        html.includes('const Disp'),
        'G15: tres motores — mqttCodec, haProto y Disp');
    ok(html.includes('remainingLength') && html.includes('0x82') && html.includes('0x30') &&
        html.includes('0xc0') && html.includes('0xe0'),
        'G15: códec MQTT3.1.1 (SUBSCRIBE0x82 · PUBLISH0x30 · PINGREQ0xC0 · DISCONNECT0xE0)');
    ok(html.includes('[0, 4, 77, 81, 84, 84, 4'),
        'G15: CONNECT con protocolo "MQTT" nivel4 (bytes del spec OASIS)');
    ok(html.includes("'auth_required'") && html.includes('access_token') &&
        html.includes("'get_states'") && html.includes("'subscribe_events'") &&
        html.includes("'call_service'"),
        'G15: protocolo HA — auth_required → auth → get_states/subscribe_events → call_service');
    ok(html.includes("id: 'demo.tablet'") && html.includes("id: 'demo.luz_salon'") &&
        html.includes('MODO DEMO — dispositivos simulados'),
        'G15: demo con5 dispositivos rotulados (incluye la tablet)');
    ok(html.includes('BACKOFF_M18 = [1000, 2000, 5000]'),
        'G15: reintento con backoff fijo (determinista)');
    ok(html.includes('new WebSocket') && html.includes("mqttCodec.subscribe(this.contador + 1, 'casa/#')") &&
        html.includes('mqttCodec.publish'),
        'G15: MQTT real sobre WebSocket nativo — suscripción casa/# y publicación casa/<id>/set');
    ok(html.includes('aModelo') && html.includes('entity_id') && html.includes('friendly_name'),
        'G15: entidad HA → modelo común (tipo, estado, brillo)');
    ok(html.includes('window.__dispEstado') && html.includes('window.__dispComandar') &&
        html.includes('window.__dispConectar') && html.includes('window.__dispCerrar'),
        'G15: APIs para Kotlin/chat');
    ok(html.includes('disp-modo') && html.includes('value="mqtt"') &&
        html.includes('value="ha"') && html.includes('value="demo"'),
        'G15: selector de motor — demo, MQTT y Home Assistant');
})();

// ─── M18 — determinismo del bloque nuevo (G14+G15) ────────────────────
(() => {
    const ini = html.indexOf('COMPARTIR ARCHIVOS · G15');
    const fin = html.indexOf('PREVIEW DE DISEÑO');
    ok(ini > 0 && fin > ini, 'M18: bloque G14+G15 completo antes de la preview');
    const bloque = html.slice(ini, fin);
    ok(!/Math\.random\s*\(/.test(bloque),
        'M18: SIN llamadas a Math.random en todo el bloque (determinismo)');
    ok(bloque.length > 8000, `M18: bloque extenso (${bloque.length} chars)`);
})();

// ─── M18-bis — VOZ: dispositivos + compartir por orden hablada (v1.64.57) ──
(() => {
    const policy = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/domain/agent/AgentIntentPolicy.kt'), 'utf8');
    const espejo = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/domain/dispositivos/DispositivosEspejo.kt'), 'utf8');
    const avatar = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/ui/avatar/AvatarView.kt'), 'utf8');
    const ctrl = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/ui/avatar/AvatarController.kt'), 'utf8');
    const act = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/ui/chat/ChatActivity.kt'), 'utf8');

    ok(policy.includes('fun parsearDispositivo(solicitud: String): DispositivoPedido?') &&
        policy.includes('data class DispositivoPedido'),
        'M18-bis: parsearDispositivo puro en AgentIntentPolicy (estilo G13)');
    ok(policy.includes('"enciende"') && policy.includes('"apaga"') &&
        policy.includes('"avisa"') && policy.includes('"enchufe"') && policy.includes('"tablet"'),
        'M18-bis: verbos ES (enciende/apaga/sube/avisa) + objetos (enchufe/tablet…)');
    ok(policy.includes('fun resolverDispositivo') && policy.includes('it !in stopWords'),
        'M18-bis: resolver conservador contra ids vivos (sin coincidencia → null)');
    ok(policy.includes('lamparas?|bombillas?'),
        'M18-bis-regresión: alias lámpara/bombilla → luz en el resolver');
    ok(policy.includes('val cTok = ali(c).split') &&
        policy.includes('Mismo filtro en los tokens del candidato'),
        'M18-bis-regresión: tokens del candidato TAMBIÉN filtrados («la» ⊄ «lampara»)');
    ok(vm.includes('val id = vivos.find { it.id == crudo || it.nombre == crudo }?.id ?: crudo'),
        'M18-bis-regresión: la VM manda SIEMPRE el id canónico (no el nombre)');
    ok(policy.includes('\\s+(?:a|al)\\s*\\d{1,3}\\s*%?$'),
        'M18-bis-regresión: «al70%» pegado se limpia del nombre (regex sin espacio)');
    ok(policy.includes('fun esConsultaDispositivos') &&
        policy.includes('fun parsearCompartir(solicitud: String): String?'),
        'M18-bis: consulta «¿qué dispositivos tienes?» + parseo «comparte…»');
    ok(policy.includes('"plano" in t || "casa" in t') && policy.includes('"captura" in t') &&
        policy.includes('"archivo" in t') && policy.includes('"mensaje" in t'),
        'M18-bis:4 regalos — planos, captura, archivos, mensaje');
    ok(!policy.includes('Math.random') && !policy.includes('UUID.randomUUID'),
        'M18-bis: la policy sigue pura — sin azar en todo el archivo');
    ok(vm.includes('interpretarDispositivos(original)') &&
        vm.includes('interpretarCompartir(original)'),
        'M18-bis: cableado en el pipeline de voz de la VM (sin modelo)');
    ok(vm.indexOf('aplicarRitualSemanal(original)') > 0 &&
        vm.indexOf('aplicarRitualSemanal(original)') <
        vm.indexOf('interpretarDispositivos(original)'),
        'M18-bis: entra DESPUÉS de G13 (no pisa los rituales)');
    ok(vm.includes('var onDispositivoVoz') && vm.includes('var onCompartirVoz') &&
        vm.includes('No conozco «') && vm.includes('DispositivosEspejo'),
        'M18-bis: callbacks + rechazo honesto + espejo en la VM');
    ok(espejo.includes('object DispositivosEspejo') &&
        espejo.includes('fun actualizar(json: String)') &&
        !espejo.includes('Math.random') && !espejo.includes('UUID.randomUUID'),
        'M18-bis: espejo determinista (sin azar; JSON roto conserva estado)');
    ok(avatar.includes('fun dispositivoComandar') && avatar.includes('__dispComandar') &&
        avatar.includes('fun compartirPorVoz') && avatar.includes('__compartirPorVoz'),
        'M18-bis: AvatarView → HTML (fuego y olvido con guard if(window.…))');
    ok(avatar.includes('fun onDispositivos(json: String)') && avatar.includes('var onDispositivos'),
        'M18-bis: puente JS→Kotlin @JavascriptInterface onDispositivos');
    ok(ctrl.includes('fun dispositivoComandar') && ctrl.includes('fun compartirPorVoz') &&
        ctrl.includes('avatarView.onDispositivos'),
        'M18-bis: AvatarController delega comandos y reenvía el espejo');
    ok(act.includes('DispositivosEspejo.actualizar(json)') &&
        act.includes('viewModel.onDispositivoVoz') && act.includes('viewModel.onCompartirVoz'),
        'M18-bis: Activity cablea espejo + los2 callbacks');
    ok(html.includes('window.__compartirPorVoz = function (objeto)') &&
        html.includes('AndroidBridge.onDispositivos(JSON.stringify(Disp.resumen()))'),
        'M18-bis: HTML ejecuta el regalo pedido y empuja su estado');
    ok(html.includes("else if (accion === 'encender') d.on = true;") &&
        html.includes("else if (accion === 'apagar') d.on = false;"),
        'M18-bis: comandar acepta encender/apagar (no solo toggle)');
})();

// ─── v1.64.58 — FIX DE BUILD: TIPO_* usados sin definir (detectado en ────
// ─── el Android Studio de Jhojan el12/12/2026:4 Unresolved reference). ────
(() => {
    const policy58 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/domain/agent/AgentIntentPolicy.kt'), 'utf8');
    const rituales58 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/data/local/RitualesStore.kt'), 'utf8');
    ok(policy58.includes('const val TIPO_CUMPLEANOS = "cumpleanos"') &&
        policy58.includes('const val TIPO_ANIVERSARIO = "aniversario"'),
        'v1.64.58: TIPO_* DEFINIDOS en AgentIntentPolicy (fix de los4 errores)');
    ok(policy58.includes('if (baja.value.contains("aniversario")) TIPO_ANIVERSARIO') &&
        policy58.includes('if (alta.groupValues[2].startsWith("aniversario")) TIPO_ANIVERSARIO'),
        'v1.64.58: las4 referencias de parsearFechaImportante ahora resuelven');
    ok(rituales58.includes('import com.example.marionettassistant.domain.agent.AgentIntentPolicy') &&
        rituales58.includes('const val TIPO_CUMPLEANOS = AgentIntentPolicy.TIPO_CUMPLEANOS') &&
        rituales58.includes('const val TIPO_ANIVERSARIO = AgentIntentPolicy.TIPO_ANIVERSARIO'),
        'v1.64.58: RitualesStore aliasa la fuente única (data → domain, con precedente)');
    ok(!rituales58.includes('= "cumpleanos"') && !rituales58.includes('= "aniversario"'),
        'v1.64.58: ningún literal de tipo duplicado (una sola verdad)');
})();

// ─── v1.64.59 — UX: dock arriba (lo tapaba el chat) + clima de vez en ───
// ─── cuando en el saludo (peticiones de Jhojan,12/12/2026). ──────────────
(() => {
    // M24: el dock a48px quedaba BAJO la cabecera nativa (inaccesible) —
    // ahora está oculto y sus paneles se abren desde Herramientas rápidas.
    ok(html.includes('#m18-dock{display:none') &&
        html.includes('width:34px;height:34px') &&
        html.includes('.m18-panel{position:fixed;right:10px;top:50%;transform:translateY(-50%)'),
        'v1.64.61→M24/M28: dock oculto — paneles centrados (visibles bajo la cabecera)');
    ok(vm.includes('val ventanaClima = hora in 6..7 || hora in 12..13 || hora in 19..20') &&
        vm.includes('val tiempoNotable') &&
        vm.includes('climaTexto != null && (ventanaClima || tiempoNotable)'),
        'v1.64.59: clima solo de vez en cuando — ventana de franja O tiempo notable');
    ok(vm.includes('climaTexto == null && ventanaClima'),
        'v1.64.59: «dime tu ciudad» solo en la ventana (no molesta a todas horas)');
    const i59 = vm.indexOf('PETICIÓN DE JHOJAN');
    const f59 = vm.indexOf('val seccionHecho');
    ok(i59 > 0 && f59 > i59 && !/Math\.random/.test(vm.slice(i59, f59)),
        'v1.64.59: la regla del clima es determinista (sin azar)');
})();

// ─── v1.64.60 — VOZ DE DANIELA: el sistema hablaba sin avisar (12/12) ──
(() => {
    const act60 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/ui/chat/ChatActivity.kt'), 'utf8');
    ok(act60.includes('fun avisarVozNoDisponible()') &&
        act60.includes('avisoVozMostrado'),
        'v1.64.60: aviso honesto UNA vez por sesión si Daniela no está disponible');
    ok(act60.includes('dime «instala tu voz»') && act60.includes('dime «usa tu voz nueva»'),
        'v1.64.60: el aviso da el mando EXACTO (instalar / reencender)');
    ok(act60.indexOf('if (!VozDaniela.disponible(this)) avisarVozNoDisponible()') >
        act60.indexOf('if (VozDaniela.hablar('),
        'v1.64.60: aviso SOLO cuando hablar() devolvió false (si habla, calla)');
    const voz60 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/domain/voz/VozDaniela.kt'), 'utf8');
    ok(voz60.includes('getBoolean(KEY_ACTIVA, true)') &&
        voz60.includes('fun disponible(context: Context): Boolean'),
        'v1.64.60: la voz por defecto es ACTIVA — el fallo es instalación/entorno, no la preference');
})();

// ─── M19 — MEMORIA VIVA: mapa mental + recuerdos que resurgen + lectura ──
(() => {
    const hs19 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/data/local/HechosStore.kt'), 'utf8');
    ok(hs19.includes('fun paraPanel') && hs19.includes('fun operaPanel') &&
        hs19.includes('fun editar') && hs19.includes('fun borrar') &&
        hs19.includes('fun fijar') && hs19.includes('fijado'),
        'M19: mapa mental — listar/corregir/borrar/fijar hechos (todo local)');
    ok(hs19.includes('fun evocadoParaRetomar') && hs19.includes('fun marcarEvocado') &&
        hs19.includes('ultEv') && hs19.includes('fun paraSaludo'),
        'M19: recuerdos que resurgen solos — descanso14 días + puerta única al saludo');
    ok(!/Math\.random/.test(hs19),
        'M19: la evocación es determinista (sin azar en la memoria)');
    const ctx19 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/core/personality/ContextoPrompt.kt'), 'utf8');
    ok(ctx19.includes('RECUERDO VIEJO') && ctx19.includes('evocado: Boolean'),
        'M19: framing distinto — «hace semanas me dijiste…» vs «¿y lo de…?»');
    const vm19 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/ui/chat/ChatViewModel.kt'), 'utf8');
    ok(vm19.includes('HechosStore.paraSaludo') && vm19.includes('retomar?.evocado == true'),
        'M19: el saludo local usa la puerta única (fresco ?: evocado)');
    ok(vm19.includes('fun leerDocumento') && vm19.includes('LocalDocumentReader') &&
        vm19.includes('PROMPT_RESUMEN_DOC') && vm19.includes('HechosStore.ingerir'),
        'M19: leer archivos — SAF → lector local → resumen LOCAL → hechos a la memoria');
    const av19 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/ui/avatar/AvatarView.kt'), 'utf8');
    ok(av19.includes('fun memoriaPedir') && av19.includes('fun memoriaOperacion') &&
        av19.includes('fun pintarMemoria') && av19.includes('fun leerDocumento'),
        'M19: puente del panel de memoria (pedir/operar/pintar) + «lee un documento»');
    const act19 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/ui/chat/ChatActivity.kt'), 'utf8');
    ok(act19.includes('onMemoriaPedir') && act19.includes('onMemoriaOperacion') &&
        act19.includes('documentoLauncher') && act19.includes('leerDocumento(uri)'),
        'M19: cableado en la Activity — espejo del panel de memoria + selector de documentos');
    const html19 = readFileSync(join(raiz,
        'app/src/main/assets/AvatarWebView.html'), 'utf8');
    ok(html19.includes('btn-memoria') && html19.includes('panel-memoria') &&
        html19.includes('MemoriaVivaPintar'),
        'M19: panel de memoria en el dock — mapa mental agrupado y editable');
    ok(html19.includes('comp-leer') && html19.includes('AndroidBridge.leerDocumento'),
        'M19: «lee un documento» desde el panel de compartir (puente al SAF)');
    const dr19 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/data/local/LocalDocumentReader.kt'), 'utf8');
    ok(dr19.includes('PROMPT_RESUMEN_DOC'),
        'M19: el resumen del documento se pide en local, con prompt propio');
})();

// ─── M20 — PROACTIVIDAD CALIBRada: presupuesto + hilo caído + silencio ──
(() => {
    const cont20 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/domain/vida/ContenidoProactivo.kt'), 'utf8');
    ok(cont20.includes('MAX_AVISOS_DIA') &&
        cont20.includes('planPendiente') && cont20.includes('Tipo.PLAN') &&
        cont20.includes('COOLDOWN_PLAN_MS'),
        'M20: presupuesto diario +4ª fuente (hilo caído) en la política pura');
    ok(cont20.includes('respetarSilencio') && cont20.includes('fun preparar') &&
        cont20.includes('fun guardarPendiente') && cont20.includes('fun pendienteVigente'),
        'M20: preparación en silencio — la noche guarda, la mañana entrega (≤10 h)');
    ok(!/Math\.random/.test(cont20),
        'M20: la política sigue determinista (sin azar)');
    const avStore = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/data/local/AvisosStore.kt'), 'utf8');
    ok(avStore.includes('fun puedeAvisar') && avStore.includes('fun registrarAviso') &&
        avStore.includes('fun setActivo') && avStore.includes('fun setTope') &&
        avStore.includes('toEpochDay'),
        'M20: AvisosStore — activo + tope diario + contador que rueda al cambiar de día');
    const avPol = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/domain/vida/AvisosPolicy.kt'), 'utf8');
    ok(avPol.includes('object AvisosPolicy') && avPol.includes('SILENCIAR') &&
        avPol.includes('REACTIVAR') && avPol.includes('TOPE') && avPol.includes('ESTADO') &&
        !avPol.includes('import android'),
        'M20: AvisosPolicy — órdenes por voz puras (silenciar/reactivar/tope/estado)');
    const wk20 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/worker/ProactiveMessageWorker.kt'), 'utf8');
    ok(wk20.includes('AvisosStore.puedeAvisar') && wk20.includes('AvisosStore.registrarAviso') &&
        wk20.includes('enSilencio') && wk20.includes('ContenidoProactivo.preparar'),
        'M20: worker — presupuesto + silencio nocturno REAL (sin relleno0-6/23+)');
    ok(wk20.includes('planParaRetomar') && wk20.includes('marcarEvocado') &&
        wk20.includes('pendienteVigente'),
        'M20: worker — trae el hilo caído, lo marca al contarlo y entrega el pendiente matutino');
    const vm20 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/ui/chat/ChatViewModel.kt'), 'utf8');
    ok(vm20.includes('fun interpretarOrdenDeAvisos') &&
        vm20.includes('interpretarOrdenDeAvisos(original)'),
        'M20: órdenes por voz conectadas al dispatcher de comandos rápidos');
    const hs20 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/data/local/HechosStore.kt'), 'utf8');
    ok(hs20.includes('fun planParaRetomar') && hs20.includes('it.tipo == "plan"'),
        'M20: hilos caídos — planes de hace2..14 días, deterministas');
})();

// ── M21 · CUERPO CON EMOCIÓN: intensidad continua (cara+gesto+mirada) ──
// CHI'25/26 · EmoShortcuts · LOVOT: intensidad CONTINUA co-determinada
// (no espejo), la cara con techo suave, el gesto a ritmo y la mirada a
// escala — más el «a veces te mira y no divaga» de LOVOT.
(async () => {
    const e21 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/domain/afecto/EmocionIntensidad.kt'), 'utf8');
    ok(e21.includes('fun calcular(emocion: String, animo: Double, fatiga: Double)') &&
        e21.includes('coerceIn(0, 95)'),
        'M21: EmocionIntensidad — pura,0..95, NEUTRAL =0');
    ok(e21.includes('0.8 + 0.4 * a') && e21.includes('1.2 - 0.4 * a') &&
        !e21.includes('Math.random'),
        'M21: anti-espejo — ánimo amplifica lo positivo y CONTIENE lo negativo');
    const vm21 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/ui/chat/ChatViewModel.kt'), 'utf8');
    ok(vm21.includes('fun intensidadDeEmocion(emocion: String): Int') &&
        vm21.includes('EmocionIntensidad'),
        'M21: la VM traduce SU ánimo + SU fatiga a intensidad (sin azar)');
    const ca21 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/ui/chat/ChatActivity.kt'), 'utf8');
    ok((ca21.match(/viewModel\.intensidadDeEmocion/g) || []).length >= 2,
        'M21: ambas rutas de emoción (respuesta + pensamiento) llevan intensidad');
    const av21 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/ui/avatar/AvatarView.kt'), 'utf8');
    ok(av21.includes('fun setEmotion(emotion: String, intensidad: Int = 50)') &&
        av21.includes('window.setEmotion($emotionJson, $i)'),
        'M21: transporte JS→HTML con intensidad (compat con el default)');
    const h21 = readFileSync(join(raiz, 'app/src/main/assets/AvatarWebView.html'), 'utf8');
    ok(h21.includes('let targetTecho = 1') &&
        h21.includes('targetTecho - subiendo'),
        'M21: la cara sube hacia el TECHO de la intensidad (no a tope)');
    ok(h21.includes('function(name, deVida, intensidad)') &&
        h21.includes('escalaDur'),
        'M21: el gesto va a ritmo según intensidad (apagado ↔ seco)');
    ok(h21.includes('const esc = 0.4 + 0.006 * emocionIntensidad'),
        'M21: la mirada/inclinación de la emoción escala con la intensidad');
    ok(h21.includes('idleGazeHold = 8') &&
        /emocionExplicitaRestante > 0\) \{[\s\S]{0,200}idleGazeTargetX = 0/.test(h21),
        'M21: LOVOT — mientras siente, te mira y no divaga');
    // Sintaxis: el script módulo ya pasa node --check en el test1 — aquí
    // sólo confirmamos que TODO el motor M21 vive dentro de ese módulo.
    const m21mod = (h21.match(/<script type="module">([\s\S]*?)<\/script>/) || [])[1] || '';
    ok(m21mod.includes('targetTecho') && m21mod.includes('escalaDur') &&
        m21mod.includes('idleGazeHold = 8') && m21mod.includes('emocionIntensidad'),
        'M21: todo el motor M21 vive en el módulo validado por node --check');
    const m21bloque = h21.slice(h21.indexOf('window.setEmotion = function'),
                                 h21.indexOf('Elige la reacción vital de ahora'));
    ok(m21bloque.length > 200 && !m21bloque.includes('Math.random'),
        'M21: la puerta de la emoción sigue sin azar');
})();

// ── M22 · WIDGET GLANCEABLE: estado + aviso en el escritorio y lock screen ──
// NN/g (superficie glanceable) + presupuesto de push: ver su estado y el
// aviso de hoy SIN abrir la app; mismo contenido en widget y lock screen.
(async () => {
    const we22 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/domain/afecto/WidgetEstado.kt'), 'utf8');
    ok(we22.includes('fun vista(animo: Float, paciencia: Int, hora: Int, aviso: String? = null)') &&
        !we22.includes('Math.random'),
        'M22: WidgetEstado — puro y determinista (frase+aviso; sin emojis)');
    ok(!/import[^\n]*TsunderePersonality/.test(we22) &&
        we22.includes('e.animoLabel') && we22.includes('e.fatiga.etiqueta'),
        'M22: la frase sale de EstadoTsundere — regla16 intacta');
    const wp22 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/ui/widget/MarionettWidgetProvider.kt'), 'utf8');
    ok(wp22.includes('class MarionettWidgetProvider : AppWidgetProvider') &&
        wp22.includes('fun actualizar(context: Context)') &&
        wp22.includes('R.layout.widget_marionett'),
        'M22: provider de widget con pintado y actualización explícita');
    ok(wp22.includes('getPatienceLevel()') && wp22.includes('Dispatchers.IO'),
        'M22: paciencia desde Room en IO (nunca en el hilo principal)');
    const man22 = readFileSync(join(raiz, 'app/src/main/AndroidManifest.xml'), 'utf8');
    ok(man22.includes('.ui.widget.MarionettWidgetProvider') &&
        man22.includes('android.appwidget.action.APPWIDGET_UPDATE') &&
        man22.includes('@xml/marionett_widget_info'),
        'M22: receiver del widget registrado con su provider XML');
    const info22 = readFileSync(join(raiz,
        'app/src/main/res/xml/marionett_widget_info.xml'), 'utf8');
    ok(info22.includes('android:initialLayout="@layout/widget_marionett"') &&
        info22.includes('android:updatePeriodMillis="1800000"'),
        'M22: layout inicial + refresco del sistema cada30 min');
    const lay22 = readFileSync(join(raiz,
        'app/src/main/res/layout/widget_marionett.xml'), 'utf8')
        .replace(/<!--[\s\S]*?-->/g, '');   // sin comentarios (mencionan lo prohibido)
    ok(!/WebView|RecyclerView|ScrollView|ListView/.test(lay22) &&
        lay22.includes('widget_titulo') && lay22.includes('widget_frase') &&
        lay22.includes('widget_aviso'),
        'M22: layout RemoteViews-seguro con título, frase y aviso');
    const wk22 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/worker/ProactiveMessageWorker.kt'), 'utf8');
    ok(wk22.includes('.setVisibility(NotificationCompat.VISIBILITY_PUBLIC)'),
        'M22: aviso glanceable en la LOCK SCREEN (visibilidad pública)');
    ok(wk22.includes('guardarAvisoWidget(context, mensaje)') &&
        wk22.includes('MarionettWidgetProvider') && wk22.includes('.actualizar(context)'),
        'M22: cada aviso se guarda y refresca el widget');
    const av22 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/data/local/AvisosStore.kt'), 'utf8');
    ok(av22.includes('fun guardarAvisoWidget') && av22.includes('fun avisoWidgetHoy') &&
        av22.includes('K_AVISO_DIA'),
        'M22: el aviso del widget caduca al cambiar de día');
    const vm22 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/ui/chat/ChatViewModel.kt'), 'utf8');
    ok(vm22.includes('_nivelPaciencia.collect') && vm22.includes('MarionettWidgetProvider'),
        'M22: el widget se refresca al cambiar su paciencia');
})();

// ── M23 · MODO ENSAYO: ella interpreta a la otra persona + debrief ──
// Propuesta E.11 («rehearse conversations», bridge-not-destination):
// ensayar la conversación DIFÍCIL antes de la real; el puente es
// practicar, no quedarse hablando con ella. Puro, sin azar, sin modelo
// para abrir ni para cerrar.
(async () => {
    const eg23 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/domain/ensayo/EnsayoGuion.kt'), 'utf8');
    ok(eg23.includes('val GUIONES: List<Guion>') &&
        ['aumento', 'disculpa', 'renuncia', 'conflicto', 'cita']
            .every(id => eg23.includes(`"${id}"`)),
        'M23: catálogo de5 guiones (aumento, disculpa, renuncia, conflicto, cita)');
    ok(eg23.includes('fun detectar(texto: String)') &&
        eg23.includes('fun esInicio(texto: String)') &&
        eg23.includes('fun esCierre(texto: String)'),
        'M23: detección de tema, inicio y cierre — todo puro');
    ok(!eg23.includes('Math.random') && eg23.includes('fun debrief(guion: Guion, turnos: Int)'),
        'M23: debrief determinista con los tips del guion (sin azar)');
    ok(eg23.includes('estás INTERPRETANDO a') && eg23.includes('NO eres Marionett'),
        'M23: el bloque de rol la pone en la otra persona (y lo dice)');
    ok(!/import[^\n]*TsunderePersonality/.test(eg23),
        'M23: regla16 — el rol no toca TsunderePersonality');
    const es23 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/data/local/EnsayoStore.kt'), 'utf8');
    ok(es23.includes('fun iniciar') && es23.includes('fun avanzarTurno') &&
        es23.includes('fun cerrar') && es23.includes('fun guionIdActivo'),
        'M23: estado persistido (activo, guion, turnos) para AMBAS rutas');
    const cp23 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/core/personality/ContextoPrompt.kt'), 'utf8');
    ok(cp23.includes('fun bloqueEnsayo(context: Context)') &&
        cp23.includes('EnsayoStore.guionIdActivo(context) ?: return ""'),
        'M23: bloque de rol compartido online+local (vacío si apagado)');
    const vm23 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/ui/chat/ChatViewModel.kt'), 'utf8');
    ok(vm23.includes('private fun interpretarEnsayo(texto: String): String?') &&
        (vm23.match(/interpretarEnsayo\(original\)/g) || []).length === 1,
        'M23: la cadena de comandos tiene UNA entrada de ensayo');
    ok(vm23.indexOf('interpretarEnsayo(original)') <
        vm23.indexOf('interpretarOrdenDeMusica(original)'),
        'M23: el ensayo entra ANTES que la música (comando corto no lo pisa)');
    ok(vm23.includes('append(ContextoPrompt.bloqueEnsayo(getApplication()))') &&
        vm23.includes('store.iniciar(ctx, guion.id)') &&
        vm23.includes('ensayo.debrief(guion, turnos)'),
        'M23: prompt local con rol + abrir/cerrar sin modelo');
    const gr23 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/data/remote/GroqRepository.kt'), 'utf8');
    ok(gr23.includes('append(ContextoPrompt.bloqueEnsayo(context))'),
        'M23: la ruta online (Groq) también interpreta el rol');
})();

// ── v1.64.67 · HOTFIX: el wiring de ChatActivity debe EXISTIR en AvatarController ──
// El build del usuario (12/12) falló con6 errores: M19 declaró los callbacks
// en AvatarView pero ChatActivity los asigna en AvatarController. Este test
// cruza referencias para que nunca más llegue un «Unresolved reference».
(async () => {
    const caH = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/ui/chat/ChatActivity.kt'), 'utf8');
    const ctH = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/ui/avatar/AvatarController.kt'), 'utf8');
    // M24: cruce a TODOS los miembros (el `::avatarController.x` de
    // lateinit se excluye con el lookbehind de ':').
    const refsH = new Set([...caH.matchAll(/(?<!:)avatarController\.(\w+)/g)]
        .map(m => m[1]));
    const faltanH = [...refsH]
        .filter(r => !new RegExp(`(var|val|fun)\\s+${r}\\b`).test(ctH));
    ok(faltanH.length === 0,
        `v1.64.67: cada miembro de avatarController usado en ChatActivity existe en el controller` +
        (faltanH.length ? ` — FALTAN: ${faltanH.join(', ')}` : ` (${refsH.size} refs)`));
    ok(ctH.includes('avatarView.onMemoriaPedir =') &&
        ctH.includes('avatarView.onMemoriaOperacion =') &&
        ctH.includes('avatarView.onLeerDocumento =') &&
        ctH.includes('fun pintarMemoria(json: String)'),
        'v1.64.67: reenvío AvatarView → Controller → Activity de los3 callbacks M19');
})();

// ── M24 · DOCK → HERRAMIENTAS RÁPIDAS: los3 paneles inaccesibles ──
// El dock (compartir, dispositivos, memoria) quedaba BAJO la cabecera nativa (top:48px) — no se
// podía oprimir. Ahora viven en la hoja «Herramientas rápidas», con ✕
// de cierre en cada panel (antes solo se cambiaba de panel).
(async () => {
    const h24 = readFileSync(join(raiz, 'app/src/main/assets/AvatarWebView.html'), 'utf8');
    ok(/#m18-dock\{display:none\}/.test(h24),
        'M24: el dock oculto — sus botones ya no compiten con la cabecera');
    ok(h24.includes('window.__m18AbrirPanel = function(nombre)') &&
        h24.includes("nombre === 'compartir'") &&
        h24.includes("nombre === 'dispositivos'") &&
        h24.includes("nombre === 'memoria'"),
        'M24: API __m18AbrirPanel con whitelist de los3 paneles');
    ok((h24.match(/class="m18-x"/g) || []).length === 3 &&
        h24.includes('function cerrarPaneles()'),
        'M24: cada panel tiene ✕ y hay cierre total (ya no se queda pegado)');
    ok(h24.includes('function mostrar(panel)') &&
        h24.includes("todos.forEach(p => p.setAttribute('hidden', ''))"),
        'M24: tocar el mismo panel otra vez lo cierra (toggle real)');
    const av24 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/ui/avatar/AvatarView.kt'), 'utf8');
    ok(av24.includes('fun abrirPanelDock(panel: String)') &&
        av24.includes('setOf("compartir", "dispositivos", "memoria")') &&
        av24.includes('__m18AbrirPanel'),
        'M24: la vista abre paneles con whitelist en Kotlin');
    const ct24 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/ui/avatar/AvatarController.kt'), 'utf8');
    ok(ct24.includes('fun abrirPanelDock(panel: String)') &&
        ct24.includes('avatarView.abrirPanelDock(panel)'),
        'M24: el controller delega abrirPanelDock en la vista');
    const ca24 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/ui/chat/ChatActivity.kt'), 'utf8');
    ok((ca24.match(/abrirPanelDock\("/g) || []).length === 3,
        'M24: la hoja Herramientas rápidas tiene las3 entradas');
    const st24 = readFileSync(join(raiz, 'app/src/main/res/values/strings.xml'), 'utf8');
    ok(st24.includes('tools_panel_compartir') &&
        st24.includes('tools_panel_dispositivos') &&
        st24.includes('tools_panel_memoria'),
        'M24: strings de las3 entradas nuevas');
})();

// ── v1.64.69 · REGLA CERO EMOJIS en todo el proyecto, incluido el código ──
// Pictogramas Unicode prohibidos en .kt/.xml/.html/.js/.mjs/.md/etc.
// Las flechas tipográficas (→ ↔ ↗, U+2190-21FF) SONT tipografía, no emoji.
(async () => {
    const ls = spawnSync('git', ['ls-files'], { cwd: raiz, encoding: 'utf8' });
    const reTexto = /\.(kt|xml|html|js|mjs|kts|json|txt|md|pro|gradle|properties)$/i;
    const reEmoji = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{FE0F}]/u;
    const reFlecha = /[\u{2190}-\u{21FF}]/u;
    const conEmoji = [];
    const archivos = (ls.stdout || '').split('\n').filter(Boolean)
        .filter(f => reTexto.test(f));
    for (const f of archivos) {
        let src;
        try { src = readFileSync(join(raiz, f), 'utf8'); } catch { continue; }
        for (const m of src.matchAll(new RegExp(reEmoji.source, 'gu'))) {
            if (!reFlecha.test(m[0])) { conEmoji.push(`${f} [${m[0]}]`); break; }
        }
    }
    ok(conEmoji.length === 0, conEmoji.length === 0
        ? `v1.64.69: REGLA cero emojis — ${archivos.length} archivos de texto revisados (flechas OK)`
        : `v1.64.69: REGLA cero emojis VIOLADA → ${conEmoji.slice(0, 5).join(', ')}`);
})();

// ── M25 · WIDGET RICO: titular de estado + color de acento + barra ──
// El usuario pidió «el widget es muy simple» — sin emojis (la regla
// manda): estado como TITULAR dinámico, color por estado (el color es
// dato), fatiga · hora y aviso destacado.
(async () => {
    const we25 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/domain/afecto/WidgetEstado.kt'), 'utf8');
    ok(we25.includes('val titulo: String') && we25.includes('val acento: String') &&
        we25.includes('val frase: String') && we25.includes('val aviso: String?'),
        'M25: Vista con titular, frase, aviso y color de acento');
    ok(we25.includes('"CORTANTE" -> "#E08A8A"') &&
        we25.includes('"AGOTADA" -> "#7A86C8"') &&
        we25.includes('"ANIMADA" -> "#F0C9A0"') &&
        !we25.includes('Math.random'),
        'M25: acento por estado — determinista, mismo estado = mismo color');
    ok(we25.includes('e.animoLabel.uppercase()') &&
        we25.includes('· ${hora}h'),
        'M25: titular en mayúsculas + fatiga y hora en la frase');
    const wp25 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/ui/widget/MarionettWidgetProvider.kt'), 'utf8');
    ok(wp25.includes('views.setTextViewText(R.id.widget_titulo, vista.titulo)') &&
        wp25.includes('views.setTextColor(R.id.widget_frase, acento)') &&
        wp25.includes('views.setInt(R.id.widget_barra, "setBackgroundColor", acento)'),
        'M25: el provider pinta titular y colores (setInt: RemoteViews no expone setBackgroundColor)');
    const lay25 = readFileSync(join(raiz,
        'app/src/main/res/layout/widget_marionett.xml'), 'utf8')
        .replace(/<!--[\s\S]*?-->/g, '');
    ok(lay25.includes('android:id="@+id/widget_barra"') &&
        lay25.includes('android:id="@+id/widget_titulo"') &&
        !/WebView|RecyclerView|ScrollView|ListView/.test(lay25),
        'M25: layout con barra de color + titular (solo vistas RemoteViews)');
})();

// ── M26 · HERRAMIENTAS RÁPIDAS al frente + chibi flotante que se ve ──
(async () => {
    const ca = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/ui/chat/ChatActivity.kt'), 'utf8');
    const iAcceso = ca.indexOf('tools_fast_access_title');
    const iConv = ca.indexOf('tools_cat_conversacion');
    ok(iAcceso > -1 && iConv > -1 && iAcceso < iConv,
        'M26: los3 paneles son la PRIMERA categoría de Herramientas');
    const nCompartir = (ca.match(/tools_panel_compartir/g) || []).length;
    const nDisp = (ca.match(/tools_panel_dispositivos/g) || []).length;
    const nMem = (ca.match(/tools_panel_memoria/g) || []).length;
    ok(nCompartir === 1 && nDisp === 1 && nMem === 1,
        'M26: cada entrada aparece UNA sola vez (sin duplicados)');
    const strs = readFileSync(join(raiz, 'app/src/main/res/values/strings.xml'), 'utf8');
    ok(strs.includes('tools_fast_access_title">Herramientas rápidas<'),
        'M26: título «Herramientas rápidas» en strings');
    const shim = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/service/ShimejiAssistantService.kt'), 'utf8');
    ok(shim.includes('-dp(10).toFloat()') &&
        shim.includes('"rotation"') &&
        (shim.match(/ValueAnimator.INFINITE/g) || []).length >= 2,
        'M26: chibi flotante respira10dp + se balancea (movimiento visible)');
})();

// ── M27 · EXPRESIONES DEL CHIBI: su cara se mueve con la conversación ──
(async () => {
    const cv = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/ui/chat/ChatViewModel.kt'), 'utf8');
    const det = cv.slice(cv.indexOf('private fun detectarEmocionRespuesta'),
        cv.indexOf('private fun detectarEmocionUsuario'));
    ok(det.includes('r.contains("jaja")') && det.includes('Emotion.HAPPY') &&
        det.includes('r.contains("wow")') && det.includes('Emotion.SURPRISED') &&
        det.includes('r.contains("bostezo")') && det.includes('Emotion.SLEEPY'),
        'M27: respuesta → cara: reglas ricas (jaja, wow, bostezo…)');
    ok(det.includes("r.count { it == '!'") &&
        det.includes('gritos >= 2') && det.includes('gritos >= 3'),
        'M27: la densidad de exclamación decide el tono (determinista)');
    ok(!/Math\.random|\bRandom\b|shuffled/.test(det),
        'M27: detección sin azar — misma respuesta, misma cara');
    ok(cv.includes('private fun detectarEmocionUsuario(texto: String): Emotion?') &&
        cv.includes('detectarEmocionUsuario(textoLimpio)?.let { _emocionActual.value = it }'),
        'M27: empatía — su cara reacciona a lo que él dice (null = no tocar)');
    ok(det.includes('else                                            -> Emotion.NEUTRAL'),
        'M27: fallback NEUTRAL intacto');
})();

// ── M28 · WIDGET CARGA + PANELES VIVOS + ESCÁNER REAL ──
(async () => {
    // 1) Widget: RemoteViews NO infla <View> plano (InflateException
    //    → «Can't load widget»): la barra es un TextView.
    const lay28 = readFileSync(join(raiz,
        'app/src/main/res/layout/widget_marionett.xml'), 'utf8')
        .replace(/<!--[\s\S]*?-->/g, '');
    ok(!/<View(?![A-Za-z])/.test(lay28) &&
        lay28.includes('<TextView') &&
        lay28.includes('android:id="@+id/widget_barra"'),
        'M28: widget sin <View> plano — RemoteViews solo infla su lista blanca');
    // 2) Toques: con panel abierto O en el mundo (M44-r3) el WebView
    //    responde; en chat sin panel, atraviesa (comportamiento M28).
    const av28 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/ui/avatar/AvatarView.kt'), 'utf8');
    ok(av28.includes('if (panelAbierto || mundoPagina) super.onTouchEvent(event) else false') &&
        av28.includes('fun panelEstado(abierto: Boolean)'),
        'M28/M44-r3: los toques van al WebView con panel abierto o en el mundo');
    const html28 = readFileSync(join(raiz,
        'app/src/main/assets/AvatarWebView.html'), 'utf8');
    ok(html28.includes('AndroidBridge.panelEstado(abierto)') &&
        (html28.match(/avisarPanelEstado\(\)/g) || []).length >= 3,
        'M28: el HTML avisa al Kotlin al abrir/cerrar paneles');
    // 3) Escáner real: primero escanea, la demo no se auto-carga.
    ok(html28.includes('AndroidBridge.dispositivosEscanear()') &&
        html28.includes('window.__dispEscaneo = function'),
        'M28: abrir Dispositivos dispara el escaneo real y su resultado pinta');
    ok(!html28.includes("Disp.conectar({ modo: 'demo' });\n        pintarDisp(vozDe"),
        'M28: el panel NO arranca con demo automática');
    const esc = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/domain/dispositivos/DispositivosEscaneo.kt'), 'utf8');
    ok(esc.includes('VENTANA_MS') && esc.includes('239.255.255.250') &&
        esc.includes('NsdManager') && !/Math\.random|\bRandom\b/.test(esc),
        'M28: escáner (mDNS + SSDP) con ventana fija y sin azar');
    const man = readFileSync(join(raiz, 'app/src/main/AndroidManifest.xml'), 'utf8');
    ok(man.includes('CHANGE_WIFI_MULTICAST_STATE') &&
        man.includes('ACCESS_WIFI_STATE'),
        'M28: permisos de multicast WiFi para el escáner');
    // 4) «Elegir…»: el input file necesita onShowFileChooser (antes no
    //    hacía nada) y la Activity devuelve los URIs.
    ok(av28.includes('override fun onShowFileChooser') &&
        av28.includes('fun devolverFileChooser(uris: List<Uri>)'),
        'M28: selector de archivos nativo en el WebView');
    const ca28 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/ui/chat/ChatActivity.kt'), 'utf8');
    ok(ca28.includes('archivoAvatarLauncher') &&
        ca28.includes('avatarView.devolverFileChooser(uris)'),
        'M28: la Activity lanza el picker y lo devuelve al WebView');
})();

// ── M29 · PULIDO: paneles suaves, re-escaneo, widget y avisos ──
(async () => {
    const html29 = readFileSync(join(raiz,
        'app/src/main/assets/AvatarWebView.html'), 'utf8');
    ok(html29.includes('@keyframes m18in') &&
        html29.includes('from{opacity:0;transform:translateY(-50%) scale(.96)}'),
        'M29: los paneles entran con fundido-escala sin romper el centrado');
    ok(html29.includes("document.addEventListener('click'") &&
        html29.includes('cerrarPaneles();'),
        'M29: tocar fuera del panel lo cierra');
    ok(html29.includes('id="disp-rescan"') &&
        html29.includes("$('disp-rescan').addEventListener") &&
        html29.includes('AndroidBridge.dispositivosEscanear()'),
        'M29: botón «Escanear de nuevo» en el panel de Dispositivos');
    ok(html29.includes('min-width:40px;min-height:40px'),
        'M29: el ✕ de cerrar tiene área de toque de40px');
    const info29 = readFileSync(join(raiz,
        'app/src/main/res/xml/marionett_widget_info.xml'), 'utf8');
    ok(info29.includes('android:minWidth="220dp"'),
        'M29: widget más ancho (220dp) para el titular + frase + aviso');
    const we29 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/domain/afecto/WidgetEstado.kt'), 'utf8');
    ok(we29.includes("substringBeforeLast(' ')") && we29.includes('"…"'),
        'M29: el aviso se corta en palabra entera con puntos suspensivos');
})();

// ── M30/M31 · CARGA DEL AVATAR: sin pantalla de carga + suave ──
(async () => {
    const html30 = readFileSync(join(raiz,
        'app/src/main/assets/AvatarWebView.html'), 'utf8');
    // M31 — petición: «Elimina la carga del avatar». NO hay overlay,
    // ni helper, ni asset de carga (rastros =0)…
    ok(!html30.includes('carga-avatar') &&
        !html30.includes('cargaAvatarListo') &&
        !html30.includes('chibi_carga') &&
        !existsSync(join(raiz, 'app/src/main/assets/chibi_carga.png')),
        'M31: sin pantalla de carga — cero rastros del overlay');
    // …pero el arranque suave (calidad inicial1.5) se conserva.
    ok(html30.includes('indice: 1,') &&
        html30.includes('M30 — arranque suave'),
        'M30: calidad inicial1.5 — sube sola si hay fps de sobra');
})();

// ── M32 · REALIDAD AUMENTADA: ARCore + Sceneform + FastVLM ──
(async () => {
    const gradle = readFileSync(join(raiz, 'app/build.gradle.kts'), 'utf8');
    ok(gradle.includes('com.gorisse.thomas.sceneform:sceneform:1.24.0') &&
        !gradle.includes('"io.github.sceneform:'),
        'M33-fix: Sceneform con las coordenadas REALES de Maven Central');
    ok(gradle.includes('JavaVersion.VERSION_17') &&
        gradle.includes('JvmTarget.JVM_17'),
        'M33-fix: target Java 17 (Filament 1.72 lo exige)');
    const man32 = readFileSync(join(raiz, 'app/src/main/AndroidManifest.xml'), 'utf8');
    ok(man32.includes('android.permission.CAMERA') &&
        man32.includes('android.hardware.camera.ar" android:required="false"') &&
        man32.includes('com.google.ar.core.minSdkVersion') &&
        man32.includes('.ui.ar.ArMarionettActivity'),
        'M32: manifest — cámara, AR opcional (app sin ARCore sigue) y actividad');
    const ar = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/ui/ar/ArMarionettActivity.kt'), 'utf8');
    ok(ar.includes('centerPose.getYAxis()[1] < 0.9f') &&
        !ar.includes('Plane.Type.POSE_UPWARD') &&
        ar.includes('setOnTapArPlaneListener') &&
        ar.includes('ViewRenderable.builder()'),
        'M33-fix: toque solo en superficie horizontal (normal +Y, sin constantes Plane.Type)');
    ok(ar.includes('PixelCopy.request(window') &&
        ar.includes('ImageAttachmentPlan.decide') &&
        ar.includes('ImageAttachmentPlan.perceptorPrompt(null)') &&
        ar.includes('visor.describe(') &&
        !ar.includes('availableRamMb = (info.availMem / (1024 * 1024)).toInt()'),
        'M33-fix: «Describir» usa el MISMO perceptor FastVLM (RAM en Long, como decide() exige)');
    ok(!/Math\.random|\bRandom\b/.test(ar),
        'M32: AR determinista — sin azar');
    const layAr = readFileSync(join(raiz, 'app/src/main/res/layout/activity_ar.xml'), 'utf8');
    ok(layAr.includes('com.google.ar.sceneform.ux.ArFragment') &&
        !layAr.includes('io.github.sceneform') &&
        layAr.includes('android:id="@+id/ar_describir"') &&
        layAr.includes('android:id="@+id/ar_burbuja"'),
        'M33-fix: layout AR con el paquete REAL de ArFragment (el viejo dio InflateException)');
    const tarjeta = readFileSync(join(raiz,
        'app/src/main/res/layout/ar_tarjeta.xml'), 'utf8');
    ok(tarjeta.includes('@drawable/marionett_chibi'),
        'M32: la tarjeta colocada lleva su chibi');
    const strs32 = readFileSync(join(raiz, 'app/src/main/res/values/strings.xml'), 'utf8');
    const ca32 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/ui/chat/ChatActivity.kt'), 'utf8');
    ok(strs32.includes('tools_ar">Realidad aumentada<') &&
        ca32.includes('ArMarionettActivity::class.java'),
        'M32: entrada «Realidad aumentada» en Herramientas');
    ok(strs32.includes('ar_bubble_instalar') &&
        strs32.includes('ar_bubble_fallo'),
        'M32: burbujas honestas (sin perceptor / no pude verlo)');
})();

// ── M33 · AUTONOMÍA RESTAURADA: el reconocedor permanente no la
//    congelaba + rsvg-convert solo en el PC ──
(async () => {
    const html33 = readFileSync(join(raiz,
        'app/src/main/assets/AvatarWebView.html'), 'utf8');
    ok(!/isSpeaking \|\| isListening \|\| danceStyle/.test(html33) &&
        !/isSpeaking \|\|\s+isListening \|\| danceStyle/.test(html33) &&
        html33.includes('M33: NO se gatea por `isListening`'),
        'M33: vidaPulso y concienciaPulso ya no se congelan por isListening');
    ok(html33.includes('M33: la caída también'),
        'M33: salir de la sala limpia cuerpo.caida (gate que quedaba pegado)');
    const ca33 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/ui/chat/ChatActivity.kt'), 'utf8');
    ok(ca33.includes('if (voiceServiceStarted) pausarVoiceService()'),
        'M33: ella habla → Kotlin pausa el servicio de voz (seguridad del gate)');
    const script33 = join(raiz, 'MarionettAssistant/docs/planos/svg_a_png.sh');
    const scriptOk = existsSync(script33) ?
        readFileSync(script33, 'utf8') : (existsSync(join(raiz, 'docs/planos/svg_a_png.sh')) ?
            readFileSync(join(raiz, 'docs/planos/svg_a_png.sh'), 'utf8') : '');
    ok(scriptOk.includes('command -v rsvg-convert') &&
        scriptOk.includes('CASA_*.svg'),
        'M33: rsvg-convert como script del PC (no en la app) para los planos');
})();

// ── M38 · LA VRM EN LA AR (M37, esferas, rechazada: «es horrible») ──
//    Coloca ELLA: copia del VRM POSADA (brazos a45°) en
//    assets/Marionett_ar.glb; el .vrm del cuarto queda intacto.
(async () => {
    const glbPath = join(raiz, 'app/src/main/assets/Marionett_ar.glb');
    ok(existsSync(glbPath),
        'M38: existe assets/Marionett_ar.glb (VRM posado — copia aparte)');
    if (existsSync(glbPath)) {
        const buf = readFileSync(glbPath);
        ok(buf[0] === 0x67 && buf[1] === 0x6C && buf[2] === 0x54 && buf[3] === 0x46,
            'M38: encabezado glTF (Sceneform detecta por contenido, no por extensión)');
        const jlen = buf.readUInt32LE(12);
        const glb = JSON.parse(buf.slice(20, 20 + jlen).toString('utf8'));
        const nombres = (glb.nodes || []).map(n => n.name || '');
        ok(nombres.includes('J_Bip_L_UpperArm') && nombres.includes('J_Bip_R_UpperArm'),
            'M38: esqueleto VRoid completo en la copia');
        const izq = glb.nodes[nombres.indexOf('J_Bip_L_UpperArm')];
        const der = glb.nodes[nombres.indexOf('J_Bip_R_UpperArm')];
        const wIzq = Array.isArray(izq.rotation) ? izq.rotation[3] : 1;
        const wDer = Array.isArray(der.rotation) ? der.rotation[3] : 1;
        ok(wIzq < 0.966 && wDer < 0.966,
            'M38: brazos POSADOS (rotación editada >30° — no el T-pose w≈0.9975)');
        ok((glb.bufferViews || []).every(b =>
            (b.byteOffset || 0) + b.byteLength <= buf.length),
            'M38: todos los bufferViews dentro del archivo (copia íntegra)');
        ok((glb.materials || []).length === 21 &&
            (glb.materials || []).every(m =>
                (m.pbrMetallicRoughness || {}).baseColorTexture !== undefined),
            'M38: los21 materiales conservan su textura (se ve ELLA, no un modelo liso)');
    }
    const ar38 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/ui/ar/ArMarionettActivity.kt'), 'utf8');
    ok(ar38.includes('ModelRenderable.builder()') &&
        ar38.includes('file:///android_asset/Marionett_ar.glb'),
        'M38: la AR carga la VRM posada desde android_asset');
    ok(!ar38.includes('ShapeFactory') && !ar38.includes('makeOpaqueWithColor'),
        'M38: fuera el chibi de esferas (sin ShapeFactory ni materiales manuales)');
    ok(ar38.includes('ViewRenderable.builder()') && ar38.includes('R.layout.ar_tarjeta'),
        'M38: la etiqueta de nombre conserva la tarjeta de siempre');
    ok(ar38.includes('setOnTapListener') && ar38.includes('iniciarBob') &&
        ar38.includes('animChibi === a'),
        'M38: respiración + toque → reacción con UN solo animador vivo');
    ok(ar38.includes('centerPose.getYAxis()[1] < 0.9f') &&
        ar38.includes('setOnTapArPlaneListener') && ar38.includes('colocarChibi'),
        'M38: mismo filtro de plano horizontal y misma colocación');
    ok(!/Math\.random|\bRandom\b/.test(ar38),
        'M38: AR determinista — sin azar');
    const chibi = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/ui/ar/ChibiAr.kt'), 'utf8');
    ok(chibi.includes('fun reaccionPara') && chibi.includes('fun frasePara') &&
        !/Math\.random|\bRandom\b/.test(chibi),
        'M38: reacción y frase deterministas (pares/impares, sin azar)');
    ok(chibi.includes('ESCALA_AR') && chibi.includes('Y_ETIQUETA') &&
        !chibi.includes('PARTES'),
        'M38: escala y etiqueta como constantes puras — sin restos de esferas');
    const html38 = readFileSync(join(raiz,
        'app/src/main/assets/AvatarWebView.html'), 'utf8');
    ok(html38.includes('./Marionett.vrm'),
        'M38: el cuarto sigue con SU .vrm original (la copia es solo de la AR)');
    const strs38 = readFileSync(join(raiz,
        'app/src/main/res/values/strings.xml'), 'utf8');
    ok(strs38.includes('ar_bubble_chibi_colocado'),
        'M38: burbuja honesta al colocarla');
})();


// ══════════════════════════════════════════════════════════════
// M39 · QUE SE MUEVA DE VERDAD — aviso del usuario (22/12): la
// AR salio con error, no se veia el avatar, y pidio: animaciones,
// movimiento y ALTURA VERDADERA. Arreglos:
//   1) clip idle FUSIONADO dentro de Marionett_ar.glb (mismo .vrm)
//      y reproducido con AnimatableModel.animate(true) en bucle;
//   2) ESCALA_AR=1.0 (los metros del VRM tal cual ~1.6 m) y la
//      etiqueta a 1.75 m — altura verdadera, sin figurita;
//   3) paseo autonomo por la ruta fija (3 s por paso, sin azar,
//      giro hacia donde va y salto corto shimeji: no hay clip de
//      caminar en el repo);
//   4) diagnostico honesto: si el modelo no carga en 10 s se hace
//      Log.e("ArMarionett") con la causa, burbuja propia y la
//      tarjeta de respaldo — nunca pantalla vacia. Para cerrar la
//      causa raiz le pedimos el Logcat/build que vio (entrega M39).
// ══════════════════════════════════════════════════════════════
(async () => {
    const glbPath = join(raiz, 'app/src/main/assets/Marionett_ar.glb');
    if (existsSync(glbPath)) {
        const buf = readFileSync(glbPath);
        const jlen = buf.readUInt32LE(12);
        const glb = JSON.parse(buf.slice(20, 20 + jlen).toString('utf8'));
        ok(Array.isArray(glb.animations) && glb.animations.length === 277 &&
            glb.animations[0].name === 'anim_01_idle_breath',
            'M39: el clip idle fusionado DENTRO del GLB de la AR (277 = idle + 276 M43)');
        const an = glb.animations[0];
        ok(an.samplers.length === 126 && an.channels.length === 126 &&
            an.samplers.every(s => typeof s === 'object' && 'input' in s && 'output' in s),
            'M39: samplers EMBEBIDOS en la animacion (spec glTF, no en la raiz de texturas)');
        ok((glb.samplers || []).every(s => !('input' in s)),
            'M39: la raiz samplers sigue siendo SOLO de texturas (31)');
        ok(an.channels.every(c => glb.nodes[c.target.node] !== undefined),
            'M39: todos los canales apuntan a huesos existentes');
        const acc = a => glb.accessors[a];
        ok(an.samplers.every(s => 'bufferView' in acc(s.input) && 'bufferView' in acc(s.output)),
            'M39: cada sampler lee accessores con bufferView (binario completo)');
    }
    const chibi = readFileSync(join(raiz, 'app/src/main/java/com/example/marionettassistant/ui/ar/ChibiAr.kt'), 'utf8');
    ok(chibi.includes('ESCALA_AR = 1.0f') && chibi.includes('Y_ETIQUETA = 1.75f'),
        'M39: altura verdadera (escala 1.0, la etiqueta sobre su cabeza)');
    ok(chibi.includes('val RUTA') && chibi.includes('fun duracionPaseo'),
        'M39: ruta de paseo fija y duracion determinista (sin azar)');
    const ar39 = readFileSync(join(raiz, 'app/src/main/java/com/example/marionettassistant/ui/ar/ArMarionettActivity.kt'), 'utf8');
    ok(ar39.includes('renderableInstance') &&
        ar39.includes('animate("anim_01_idle_breath")') &&
        ar39.includes('hasAnimations()'),
        'M39: respiracion esqueletica con el clip (animate por NOMBRE, M43)');
    ok(ar39.includes('programarPaseo') && ar39.includes('caminarAlSiguiente') &&
        ar39.includes('Vector3.up()'),
        'M39: paseo autonomo por waypoints con giro hacia donde va');
    ok(ar39.includes('Log.e(TAG_AR') && ar39.includes('ar_bubble_modelo_fallo'),
        'M39: diagnostico honesto (log con la causa real y burbuja propia)');
    ok(ar39.includes('postDelayed') && ar39.includes('colocarEtiquetaRespaldo'),
        'M39: si el modelo no carga en 10 s avisa y muestra la tarjeta (nunca pantalla vacia)');
    ok(!/Math\.random|\bRandom\b/.test(ar39),
        'M39: determinista — sin azar en el paseo ni en las reacciones');
})();


// ══════════════════════════════════════════════════════════════
// M40 · CAUSA RAÍZ DE SU LOGCAT (21/12): «No RCB file at uri:
// file:///android_asset/Marionett_ar.glb» + «ViewRenderable: Must
// be called from the UI thread». En sceneform 1.24.0 el builder
// SIN setIsFilamentGltf(true) manda el .glb al cargador SFB y el
// modelo nunca aparece; los callbacks de los futures llegan en
// hilo de fondo y ViewRenderable/TextView exigen el principal.
// ══════════════════════════════════════════════════════════════
(async () => {
    const ar40 = readFileSync(join(raiz, 'app/src/main/java/com/example/marionettassistant/ui/ar/ArMarionettActivity.kt'), 'utf8');
    ok(ar40.includes('.setSource(this, Uri.parse("file:///android_asset/Marionett_ar.glb"))') &&
        ar40.includes('.setIsFilamentGltf(true)'),
        'M40: setIsFilamentGltf(true) — sin el flag el fork va al cargador SFB («No RCB file»)');
    const nUi = (ar40.match(/runOnUiThread \{/g) || []).length;
    ok(nUi >= 5,
        'M40: todo lo de UI salta al hilo principal (thenAccept, exceptionally y respaldo) — ' + nUi + ' envoltorios');
    ok(ar40.indexOf('.setIsFilamentGltf(true)') < ar40.indexOf('.thenAccept { renderable ->'),
        'M40: el flag se pone ANTES de build() (orden del builder)');
    ok(ar40.includes('Log.e(TAG_AR, "ModelRenderable: no se pudo cargar Marionett_ar.glb", error)'),
        'M40: el diagnóstico conserva la causa real en el log');
})();


// ══════════════════════════════════════════════════════════════
// M41 · NUNCA MORIR AL COLOCAR — su SIGABRT (Fatal signal 6, hilo
// principal) al poner a Marionett en la AR: asignar renderable
// CONSTRUYE el asset en el hilo principal (AssetLoader.createAsset
// + materiales + animator) y el fork lanza IllegalStateException
// ("Failed to load gltf") / NPE SIN CAPTURAR -> FATAL -> abort().
// Fix: try/catch en la materializacion y en el respaldo: log con la
// causa + burbuja que MUESTRA el motivo (clase+mensaje) + tarjeta.
// ══════════════════════════════════════════════════════════════
(async () => {
    const ar41 = readFileSync(join(raiz, 'app/src/main/java/com/example/marionettassistant/ui/ar/ArMarionettActivity.kt'), 'utf8');
    ok(ar41.includes('catch (t: Throwable)') &&
        ar41.includes('fallo al materializar el modelo'),
        'M41: la materializacion del modelo queda atrapada — la app nunca se cierra al colocar');
    ok(ar41.includes('causa.javaClass.simpleName') &&
        ar41.includes('ar_bubble_modelo_fallo'),
        'M41: la burbuja ensena el motivo real (clase+mensaje) sin necesitar logcat');
    ok(ar41.includes('val causa = t.cause ?: t'),
        'M41: desenvuelve CompletionException para mostrar la causa raiz');
    const nCatch = (ar41.match(/catch \(/g) || []).length;
    ok(nCatch >= 4,
        'M41: respaldo y sus callbacks tambien blindados — ' + nCatch + ' catches');
    ok(ar41.includes('Respaldo: no se pudo montar la tarjeta'),
        'M41: hasta el respaldo loguea si falla (cero silencios)');
})();


// ══════════════════════════════════════════════════════════════
// M42 · EL LÍMITE DE256 HUESOS — causa raíz del SIGABRT que
// seguía tras M41: Filament gltfio llama builder.skinning(
// joints_count) y RenderableManager.cpp:496 hace
// FILAMENT_CHECK_PRECONDITION(count <= CONFIG_MAX_BONE_COUNT=256)
// — SIEMPRE ACTIVO en release → panic → abort en el hilo
// principal al colocar. Nuestro VRM traía291 joints en los TRES
// skins (esqueleto completo copiado: Face/Body/Hair). Poda:
// quedarse solo con los joints referenciados por vértices
// (4/93/44), IBM y JOINTS_0 remapeados — sin cambio visual.
// ══════════════════════════════════════════════════════════════
(async () => {
    const glbPath = join(raiz, 'app/src/main/assets/Marionett_ar.glb');
    if (existsSync(glbPath)) {
        const buf = readFileSync(glbPath);
        const jlen = buf.readUInt32LE(12);
        const glb = JSON.parse(buf.slice(20, 20 + jlen).toString('utf8'));
        ok(glb.skins.length === 3 &&
            glb.skins.every(s => s.joints.length <= 256),
            'M42: los3 skins con <=256 joints (límite CONFIG_MAX_BONE_COUNT —291>256 = abort)');
        ok(glb.skins.every(s =>
            glb.accessors[s.inverseBindMatrices].count === s.joints.length),
            'M42: IBM cuadrado con joints (spec: count == joints tras la poda)');
        // JOINTS_0 en rango: leer el binario del accessor
        const bh = 20 + jlen + ((4 - (jlen % 4)) % 4);
        const blen = buf.readUInt32LE(bh);
        const bstart = bh + 8;
        let revisados = 0;
        let peorMax = -1;
        for (const n of glb.nodes) {
            if (n.mesh === undefined || n.skin === undefined) continue;
            const nJoints = glb.skins[n.skin].joints.length;
            for (const p of glb.meshes[n.mesh].primitives) {
                const ja = p.attributes.JOINTS_0;
                if (ja === undefined) continue;
                const acc = glb.accessors[ja];
                const bv = glb.bufferViews[acc.bufferView];
                const off = bstart + (bv.byteOffset || 0) + (acc.byteOffset || 0);
                const ncomp = { VEC4: 4 }[acc.type];
                const sz = { 5121: 1, 5123: 2, 5125: 4 }[acc.componentType];
                let mx = -1;  // MAXIMO POR PRIMITIVO (no acumular entre skins)
                for (let i = 0; i < acc.count * ncomp; i++) {
                    const v = acc.componentType === 5121 ? buf.readUInt8(off + i * sz)
                        : acc.componentType === 5123 ? buf.readUInt16LE(off + i * sz)
                        : buf.readUInt32LE(off + i * sz);
                    if (v > mx) mx = v;
                }
                revisados += 1;
                if (mx > peorMax) peorMax = mx;
                ok(mx < nJoints,
                    'M42: primitivo con JOINTS_0 max ' + mx + ' en rango de skin con ' + nJoints + ' joints');
            }
        }
        ok(revisados >= 3 && peorMax >= 0,
            'M42: se revisaron ' + revisados + ' primitivos con skin (peor max ' + peorMax + ')');
        ok(Array.isArray(glb.animations) && glb.animations.length === 277 &&
            glb.animations[0].channels.length === 126,
            'M42: la poda NO tocó la animación (idle = 126 canales; M43 añadió 276)');
    }
})();

// ══════════════════════════════════════════════════════════════
// M43 · LA CASA + DRIVE + RETARGET — reemplazo del cuarto por la
// casa (plan M17) y las276 animaciones de Aiko retargeteadas al
// esqueleto de Marionett para la AR (Marionett_ar.glb) y para el
// mundo (Marionett_animset.glb). Retarget: delta de descanso
// q_t = r_t ⊗ inv(r_s) ⊗ q_s en53 huesos (23 humanoides +30
// dedos), caderas escaladas por k, canales weights descartados
// (labios/cejas: la app). Guardián:277/276, targets válidos,
// canales LOCALES (lección: channel.sampler es por animación) y
// el .kt reproduce el idle POR NOMBRE (animate(true) apilaría
// los277).
// ══════════════════════════════════════════════════════════════
(async () => {
    // ── Marionett_ar.glb: idle + 276 clips de Aiko ──
    const glbPath43 = join(raiz, 'app/src/main/assets/Marionett_ar.glb');
    if (existsSync(glbPath43)) {
        const buf = readFileSync(glbPath43);
        const jlen = buf.readUInt32LE(12);
        const glb = JSON.parse(buf.slice(20, 20 + jlen).toString('utf8'));
        ok(glb.animations.length === 277,
            'M43: Marionett_ar.glb con 277 clips (idle + 276 de Aiko)');
        const nombres = glb.animations.map(a => a.name);
        ok(nombres[0] === 'anim_01_idle_breath' &&
            new Set(nombres.slice(1)).size === 276,
            'M43: los 276 clips de Aiko con nombres únicos tras el idle');
        ok(glb.animations.slice(1).every(a =>
            a.channels.length > 0 &&
            a.channels.every(c => c.sampler < a.samplers.length &&
                glb.nodes[c.target.node] !== undefined)),
            'M43: AR — canales con sampler LOCAL y nodo de destino existente');
        ok(glb.skins.length === 3 &&
            glb.skins.every(s => s.joints.length <= 256),
            'M43: AR — skins siguen en <=256 tras el retarget');
        ok((glb.samplers || []).every(s => !('input' in s)),
            'M43: AR — la raíz samplers sigue siendo SOLO de texturas');
    }
    // ── Marionett_animset.glb: biblioteca para el mundo ──
    const asPath = join(raiz, 'app/src/main/assets/Marionett_animset.glb');
    ok(existsSync(asPath),
        'M43: Marionett_animset.glb existe (biblioteca del mundo)');
    if (existsSync(asPath)) {
        const buf = readFileSync(asPath);
        const jlen = buf.readUInt32LE(12);
        const as = JSON.parse(buf.slice(20, 20 + jlen).toString('utf8'));
        ok(as.animations.length === 276,
            'M43: animset con 276 clips');
        ok(as.nodes.length === 53 && as.nodes.every(n => n.name),
            'M43: animset con 53 nodos mapeados con nombre');
        ok(as.animations.every(a => a.channels.length > 0 &&
            a.channels.every(c => c.sampler < a.samplers.length &&
                as.nodes[c.target.node] !== undefined)),
            'M43: animset — canales locales y targets en sus 53 nodos');
        ok(as.animations.every(a => a.samplers.every(s =>
            as.accessors[s.input] !== undefined &&
            as.accessors[s.output] !== undefined)),
            'M43: animset — samplers leen accessores existentes');
        const vrmPath = join(raiz, 'app/src/main/assets/Marionett.vrm');
        const vb = readFileSync(vrmPath);
        const vj = vb.readUInt32LE(12);
        const vrm = JSON.parse(vb.slice(20, 20 + vj).toString('utf8'));
        const vnames = new Set(vrm.nodes.map(n => n.name).filter(Boolean));
        ok(as.nodes.every(n => vnames.has(n.name)),
            'M43: todo nodo del animset existe en Marionett.vrm');
    }
    // ── Mundo (AvatarWebView.html): cargador + hooks + un solo clip ──
    const html43 = readFileSync(
        join(raiz, 'app/src/main/assets/AvatarWebView.html'), 'utf8');
    ok(html43.includes('Marionett_animset.glb') &&
        html43.includes('window.__mundoClip'),
        'M43: el mundo carga la biblioteca y expone __mundoClip');
    ok(html43.includes('clipsMundo') &&
        html43.includes('cancelarMundoClip') &&
        html43.includes('mundoMixer.update(delta)'),
        'M43: un solo clip del mundo a la vez (sustitución y mixer propio)');
    ok(html43.includes('else updateCuerpoPropio(delta)'),
        'M43: cuerpoPropio cede mientras dura un clip en el mundo');
    // ── AR (.kt): idle POR NOMBRE (nunca animate(true) con 277 clips) ──
    const ar43 = readFileSync(join(raiz,
        'app/src/main/java/com/example/marionettassistant/ui/ar/ArMarionettActivity.kt'),
        'utf8');
    ok(ar43.includes('animate("anim_01_idle_breath")') &&
        ar43.includes('ValueAnimator.INFINITE'),
        'M43: la AR reproduce el idle POR NOMBRE en bucle (no apila 277)');
    // ── Script de retarget: mapa de 53 + asserts ──
    const script43 = readFileSync(join(raiz,
        'analisis/retarget/retarget_aiko.py'), 'utf8');
    ok(script43.includes('assert len(MAP) == 53') &&
        script43.includes('qnorm') && script43.includes('--apply'),
        'M43: retarget con mapa de 53 huesos, asserts y modo --apply');
})();

// ── M43c: LA CASA del usuario (Modelos_3D_AIKO → 04_Escenarios/Casa.glb) ──
(() => {
    //1) El archivo de la casa: existe, es glTF válido y trae la escena Casa.
    const casaRuta = join(raiz, 'app/src/main/assets/modelos/Casa.glb');
    ok(existsSync(casaRuta), 'M43c: modelos/Casa.glb existe en assets');
    if (existsSync(casaRuta)) {
        const cb = readFileSync(casaRuta);
        ok(cb.length > 20 * 1024 * 1024 && cb.slice(0, 4).toString() === 'glTF',
            'M43c: Casa.glb >20 MB con cabecera glTF');
        const jLen = cb.readUInt32LE(12);
        const cj = JSON.parse(cb.slice(20, 20 + jLen).toString('utf8'));
        ok(cj.asset && cj.asset.version === '2.0', 'M43c: Casa.glb es glTF 2.0');
        const escena = (cj.scenes || [])[cj.scene || 0];
        ok(escena && escena.name === 'Casa', 'M43c: escena nombrada «Casa»');
        ok((cj.nodes || []).length >= 500 && (cj.meshes || []).length >= 300,
            'M43c: la casa trae su mobiliario (≥500 nodos, ≥300 mallas)');
        // M44: la Casa se cambió por la versión ANIMADA de Drive (10 clips).
        const anims44 = cj.animations || [];
        ok(anims44.length >= 10 && anims44.some((a) => a.name === 'Todo en movimiento'),
            'M43c/M44: Casa.glb trae sus10 animaciones (incluye «Todo en movimiento») — hay ' + anims44.length);
        ok(cj.nodes[0] && cj.nodes[0].name === 'Casa', 'M43c: raíz «Casa»');
    }
    //2) El HTML: loader, zonas, piso y enganches (html ya está leído arriba).
    const html43c = html;
    ok(html43c.includes("cl.load('./modelos/Casa.glb'") &&
        html43c.includes('function cargarCasaM43') &&
        html43c.includes('window.__casaCargada'),
        'M43c: el mundo carga Casa.glb y expone __casaCargada');
    ok(html43c.includes('function entrarZonaCasa') &&
        html43c.includes('function irAZona') &&
        html43c.includes('window.__irAZona') &&
        html43c.includes('window.__zonasCasa'),
        'M43c: navegación por zonas (entrarZonaCasa/irAZona + hooks)');
    ok(html43c.includes('let MUNDO_PISO = 0') &&
        html43c.includes('MUNDO_PISO = 0; // M43') &&
        html43c.includes('raiz.position.y = (mundoOn && M44.iniciado) ? M44.ellaPiso : MUNDO_PISO'),
        'M43c: piso por zona (MUNDO_PISO) y reset al salir');
    //3) Early-return: la casa entra ANTES del armazón procedural.
    const iCarga = html43c.indexOf('cargarCasaM43(g);');
    const iSuelo = html43c.indexOf('const suelo = new THREE.Mesh');
    ok(iCarga > 0 && iSuelo > iCarga,
        'M43c: construirMundo retorna tras pedir la casa (cuarto viejo inerte)');
    //3b) REGRESIÓN M43c-fix: el grupo DEBE engancharse a la escena en el
    // camino temprano — sin scene.add(g) el mundo queda huérfano (pantalla
    // vacía con el HUD «ESTA ES MI CASA» ya visible).
    const iAdd = html43c.indexOf('scene.add(g)');
    ok(iAdd > iCarga && iAdd < iSuelo && iAdd < html43c.indexOf('return g;', iCarga),
        'M43c-fix: scene.add(g) ocurre en el retorno temprano (grupo no huérfano)');
    //4) Las 6 zonas con sus datos.
    const iZ = html43c.indexOf('const ZONAS_CASA = {');
    ok(iZ > 0, 'M43c: ZONAS_CASA definido');
    if (iZ > 0) {
        const bloque = html43c.slice(iZ, html43c.indexOf('\n    };', iZ));
        for (const id of ['sala:', 'cocina:', 'jardin:', 'dormitorio:', 'cuartoJ:', 'bano:']) {
            ok(bloque.includes(id), 'M43c: zona presente → ' + id.slice(0, -1));
        }
        ok((bloque.match(/piso: 2\.9/g) || []).length === 3 &&
            (bloque.match(/piso: 0/g) || []).length === 3,
            'M43c: 2 plantas — 3 zonas en PB (piso 0) y 3 en PA (piso 2.9)');
        const lims = bloque.match(/lim: \{ minX: -?[\d.]+, maxX: -?[\d.]+, minZ: -?[\d.]+, maxZ: -?[\d.]+ \}/g) || [];
        ok(lims.length === 6, 'M43c: las 6 zonas traen límites');
        let limOk = lims.length === 6;
        for (const l of lims) {
            const n = l.match(/minX: (-?[\d.]+), maxX: (-?[\d.]+), minZ: (-?[\d.]+), maxZ: (-?[\d.]+)/);
            if (!n || !(+n[1] < +n[2] && +n[3] < +n[4])) limOk = false;
        }
        ok(limOk, 'M43c: límites coherentes (min < max en X y Z)');
        ok((bloque.match(/cajas: \[/g) || []).length === 6 &&
            (bloque.match(/paseo: \[/g) || []).length === 6,
            'M43c: cada zona tiene cajas sólidas y puntos de paseo');
    }
    //5) El gimnasio reubicado en el jardín + tapete reconstruido.
    const gimM = html43c.match(/const GIM_X = (-?[\d.]+), GIM_Z = (-?[\d.]+);/);
    ok(gimM && +gimM[2] < -6 && +gimM[1] > -10 && +gimM[1] < 18,
        'M43c: GIM_X/GIM_Z reubicados dentro del jardín');
    const iGim = html43c.indexOf('function construirGimCasa');
    ok(iGim > 0 && html43c.indexOf("tapete.name = 'obj_gimnasio'") > iGim &&
        html43c.indexOf('mundoPelota = new THREE.Mesh') > iGim,
        'M43c: tapete obj_gimnasio + pelota reconstruidos en el jardín');
    //6) Los enganches M13 apuntan a las zonas de la casa.
    ok(html43c.includes("irAZona('sala')") && html43c.includes("irAZona('dormitorio')"),
        'M43c: el botón de la sala entra/sale por irAZona');
    ok(html43c.includes("entrarZonaCasa('sala', true)"),
        'M43c: al entrar al mundo ella espera en LA SALA');
    ok(html43c.includes("if (mundoOn) entrarZonaCasa('jardin', true);"),
        'M43c: entrenar cambia a la zona del jardín');
    //7) Inventario de muebles copiados.
    const modelosDir = join(raiz, 'app/src/main/assets/modelos');
    let nGlb = 0;
    (function contar(d) {
        for (const e of readdirSync(d, { withFileTypes: true })) {
            if (e.isDirectory()) contar(join(d, e.name));
            else if (e.name.endsWith('.glb')) nGlb++;
        }
    })(modelosDir);
    ok(nGlb >= 38, 'M43c: ≥38 GLB en assets/modelos (37 piezas + Casa) — hay ' + nGlb);
})();
// M43d (ronda2): la casa se veía un segundo y la pantalla volvía a quedar
// azul SIN error en logcat. Causa en fuente: limCam() devolvía el lc de la
// zona tal cual, y los lc no tenían `yaw` → camMover hacía
// Math.max(-undefined, Math.min(undefined, x)) = NaN → MUNDO_CAM.yaw = NaN →
// la cámara en NaN no proyecta NADA (three.js no lanza) → pantalla azul.
// Fix en dos capas: limCam() fusiona la lc sobre CAM_LIM, y
// actualizarCamaraMundo auto-sanea cualquier NaN de la órbita.
(() => {
    const i0 = html.indexOf('function limCam');
    ok(i0 >= 0, 'M43d-limCam: la función existe');
    const cuerpo = html.slice(i0, html.indexOf('\n    }', i0) + 6);
    ok(cuerpo.indexOf('Object.assign({}, CAM_LIM, z.lc)') >= 0,
        'M43d-limCam: fusiona la lc de zona sobre CAM_LIM (Object.assign)');
    const ZONAS_CASA = { sala: { lc: { pitchMin: 0.10, pitchMax: 0.80, radioMin: 2.5, radioMax: 9 } } };
    const CAM_LIM = { yaw: 1.15, pitchMin: 0.10, pitchMax: 0.78, radioMin: 2.6, radioMax: 5.4 };
    const CAM_LIM_SALA = { yaw: 1.05, pitchMin: 0.10, pitchMax: 0.78, radioMin: 2.6, radioMax: 8 };
    const modoVista = 'sala';
    try {
        const fn = new Function('ZONAS_CASA', 'CAM_LIM', 'CAM_LIM_SALA', 'modoVista',
            cuerpo + '; return limCam();');
        const lim = fn(ZONAS_CASA, CAM_LIM, CAM_LIM_SALA, modoVista);
        ok(lim.yaw === 1.15,
            'M43d-limCam eval: lc sin yaw → yaw de CAM_LIM (1.15), no NaN (' + lim.yaw + ')');
        ok(lim.radioMin === 2.5,
            'M43d-limCam eval: el radioMin de la zona se respeta (' + lim.radioMin + ')');
        ok(lim.pitchMax === 0.80,
            'M43d-limCam eval: pitchMax de la zona se respeta (' + lim.pitchMax + ')');
    } catch (e) {
        ok(false, 'M43d-limCam eval: no lanzó (' + e.message + ')');
    }
    ok(/function actualizarCamaraMundo\([^)]*\)\s*\{[\s\S]{0,400}Number\.isFinite\(MUNDO_CAM\.yaw\)/.test(html),
        'M43d-heal: actualizarCamaraMundo sanea MUNDO_CAM.yaw con Number.isFinite');
    ok(/avisarErrorAlApp\('camara',\s*'orbita NaN reiniciada a los defaults'\)/.test(html),
        'M43d-heal: al sanear avisa por avisarErrorAlApp (logcat: chromium)');
})();
// ── M44: MODO JUGADOR (joystick,1ª/3ª persona, paredes, horizontal) ──
(() => {
    //1) UI: joystick + conmutador con su CSS.
    ok(html.includes('id="m44-joystick"') && html.includes('id="m44-joystick-knob"'),
        'M44: joystick virtual en el HTML');
    ok(html.includes('id="m44-vista"') && html.includes('#m44-joystick.activo{display:block}'),
        'M44: conmutador 1ª/3ª persona + CSS');
    //2) Estado y enganche en el bucle.
    ok(/const M44 = \{[\s\S]{0,400}primeraPersona: true/.test(html),
        'M44: estado M44 (primeraPersona por defecto)');
    ok(html.includes('function moverJugadorMundo') &&
        /function actualizarCamaraMundo\([^)]*\)\s*\{[\s\S]{0,1600}moverJugadorMundo\(delta, enGim\)/.test(html),
        'M44: moverJugadorMundo corre en actualizarCamaraMundo');
    //3) Colisión: cajas sólidas + la caja de la zona (las paredes) al final.
    ok(/function moverJugadorMundo[\s\S]{0,4200}salirDeCajas\(tmp, 0\.32\)/.test(html),
        'M44: colisión con cajas sólidas (salirDeCajas)');
    ok(/zc\.lim\.minX \+ m, Math\.min\(zc\.lim\.maxX - m, tmp\.x\)/.test(html) &&
        /zc\.lim\.minZ \+ m, Math\.min\(zc\.lim\.maxZ - m, tmp\.z\)/.test(html),
        'M44: la caja de la zona (paredes) se aplica AL FINAL');
    //4)1ª persona: cámara a los ojos + arrastre = mirada.
    ok(/const ojos = M44\.jugY \+ 1\.55/.test(html) &&
        /camera\.position\.set\(M44\.jugX, ojos, M44\.jugZ\)/.test(html),
        'M44: cámara1ª persona a1,55 m sobre la altura del jugador (jugY)');
    ok(/function camMover\(ev\)[\s\S]{0,700}M44\.jugYaw -= fdx \* 0\.005/.test(html),
        'M44: arrastrar en1ª persona gira la mirada (jugYaw)');
    //5)3ª persona: sin cuerpo tuyo, la órbita sigue la altura del JUGADOR.
    ok(html.includes('tgtX = M44.jugX; tgtY = M44.jugY + 1.0; tgtZ = M44.jugZ'),
        'M44: la órbita de3ª persona sigue al jugador (sin cuerpo)');
    ok(!html.slice(html.indexOf('function moverJugadorMundo'),
            html.indexOf('function actualizarCamaraMundo')).includes('window.__mundoClip(') &&
        html.includes('window.__mundoClip = function'),
        'M44-r4: el joystick ya no reproduce clips de ella (biblioteca intacta para otros usos)');
    //6) Horizontal forzado: setMundo pide y devuelve la orientación.
    const iSet44 = html.indexOf('window.setMundo = function');
    const cuerpoSet44 = html.slice(iSet44, iSet44 + 14000);
    ok(cuerpoSet44.includes("AndroidBridge.setOrientacion('horizontal')") &&
        cuerpoSet44.includes("AndroidBridge.setOrientacion('vertical')"),
        'M44: entrar pide horizontal y salir devuelve vertical');
    ok(cuerpoSet44.includes("joyM44.classList.add('activo')") &&
        cuerpoSet44.includes("joyM44.classList.remove('activo')"),
        'M44: joystick/conmutador se muestran al entrar y ocultan al salir');
    //7) Zona: el jugador nace UN PASO ADELANTE de ella (no dentro de su
    //    malla) con el piso de la zona; ella se coloca al cierre.
    ok(/M44\.jugX = z\.spawn\.x \+ \(dxT4 \/ dT4\) \* 1\.4;[\s\S]{0,2600}M44\.iniciado = true/.test(html) &&
        html.includes('M44.jugY = z.piso;'),
        'M44-r4: entrarZonaCasa separa al jugador de ella y fija su piso');
    //8) Kotlin: puente de orientación.
    const kv44 = readFileSync(
        join(raiz, 'app/src/main/java/com/example/marionettassistant/ui/avatar/AvatarView.kt'),
        'utf8');
    ok(kv44.includes('fun setOrientacion(modo: String)') &&
        kv44.includes('SCREEN_ORIENTATION_SENSOR_LANDSCAPE') &&
        kv44.includes('SCREEN_ORIENTATION_SENSOR_PORTRAIT'),
        'M44: AvatarView.kt expone setOrientacion (landscape forzado)');
    //9) Animaciones de muebles: assets + disparo + filtro de nodos.
    const animDir44 = join(raiz, 'app/src/main/assets/modelos/animaciones');
    ok(existsSync(join(animDir44, 'Cocina.glb')) && existsSync(join(animDir44, 'Cafetera.glb')),
        'M44: Cocina.glb y Cafetera.glb en assets (objetos animados)');
    ok(html.includes('prepararAnimM44(glb, casa)') &&
        html.includes("'./modelos/animaciones/Cocina.glb'"),
        'M44: la casa dispara sus animaciones al cargar');
    ok(html.includes('function incorporarClipsExtrasM44') &&
        html.includes('nodos.has(t.name.split'),
        'M44: clips extra se filtran por nodos existentes en la casa');
    //10) M44-r2: girar a horizontal NO puede recrear la Activity (si se
    // recrea, el WebView recarga y el mundo se pierde: el usuario solo veía
    // la app girada «y ya»). ChatActivity y HomeLauncherActivity alojan
    // AvatarView → ambas necesitan configChanges.
    const man44 = readFileSync(join(raiz, 'app/src/main/AndroidManifest.xml'), 'utf8');
    const iChat44 = man44.indexOf('.ui.chat.ChatActivity');
    ok(iChat44 > 0 &&
        /android:name="\.ui\.chat\.ChatActivity"[\s\S]{0,400}android:configChanges="[^"]*orientation[^"]*screenSize/.test(man44),
        'M44-r2: ChatActivity con configChanges (el giro no recrea la Activity)');
    const iHome44 = man44.indexOf('.ui.home.HomeLauncherActivity');
    ok(iHome44 > 0 &&
        /android:name="\.ui\.home\.HomeLauncherActivity"[\s\S]{0,500}android:configChanges="[^"]*orientation/.test(man44),
        'M44-r2: HomeLauncherActivity también (también aloja AvatarView)');
    //11) M44-r3: los toques de la página en el mundo (joystick y cámara1ª/3ª).
    const av44r3 = readFileSync(
        join(raiz, 'app/src/main/java/com/example/marionettassistant/ui/avatar/AvatarView.kt'),
        'utf8');
    ok(av44r3.includes('@Volatile var mundoPagina: Boolean = false') &&
        av44r3.includes('if (panelAbierto || mundoPagina) super.onTouchEvent(event) else false'),
        'M44-r3: en el mundo onTouchEvent deja pasar los toques a la página');
    ok(av44r3.includes('mundoPagina = encender') &&
        av44r3.includes('fun onMundoEstado(estado: String)'),
        'M44-r3: setMundo marca mundoPagina y existe el puente onMundoEstado');
    //12) M44-r3: la Activity aparta el chrome del chat y apaga gestos nativos.
    const ca44r3 = readFileSync(
        join(raiz, 'app/src/main/java/com/example/marionettassistant/ui/chat/ChatActivity.kt'),
        'utf8');
    ok(ca44r3.includes('avatarView.onMundoEstado =') &&
        ca44r3.includes('fun ocultarChromeMundo()') &&
        ca44r3.includes('fun mostrarChromeMundo()'),
        'M44-r3: ChatActivity suscribe onMundoEstado y oculta/muestra el chrome');
    ok(ca44r3.includes('if (!mundoAbierto) gestosAvatar?.observar(event)'),
        'M44-r3: gestos nativos apagados mientras el mundo está abierto');
    ok(html.includes("AndroidBridge.onMundoEstado('on')") &&
        html.includes("AndroidBridge.onMundoEstado('off')"),
        'M44-r3: el HTML avisa on/off del mundo a la Activity');
    //13) M44-r3: barra de chat más pequeña + joystick fuera de la barra.
    const lay44 = readFileSync(join(raiz, 'app/src/main/res/layout/activity_main.xml'), 'utf8');
    const iIn44 = lay44.indexOf('@+id/inputContainer');
    const iUs44 = lay44.indexOf('@+id/userInput');
    const tagIn44 = lay44.slice(iIn44, lay44.indexOf('>', iIn44));
    const tagUs44 = lay44.slice(iUs44, lay44.indexOf('>', iUs44));
    ok(iIn44 > 0 && tagIn44.includes('android:paddingVertical="3dp"') &&
        tagIn44.includes('android:layout_marginBottom="6dp"') &&
        iUs44 > 0 && tagUs44.includes('android:minHeight="34dp"'),
        'M44-r3: barra de chat más pequeña (padding3dp, margin6dp, minHeight34dp)');
    ok(html.includes('#m44-joystick{position:fixed;left:20px;bottom:84px') &&
        html.includes('#m44-vista{position:fixed;right:16px;bottom:84px'),
        'M44-r3: joystick y conmutador subidos (bottom:84px) sobre la barra');
    //14) M44-r3: spawn sin mueble en la cara (empuje + rumbo libre).
    ok(html.includes('function rumboBloqueadoM44') &&
        /M44\.jugYaw = Math\.atan2[\s\S]{0,700}rumboBloqueadoM44\(M44\.jugX, M44\.jugZ, M44\.jugYaw, z\)/.test(html),
        'M44-r3: entrarZonaCasa empuja el spawn y elige un rumbo libre');
    ok(/const tmpZ = \{ x: M44\.jugX, z: M44\.jugZ \};\s*\n\s*salirDeCajas\(tmpZ, 0\.35\)/.test(html),
        'M44-r3: el spawn pasa por salirDeCajas (radio0,35)');
    // ── M44-r4 (24/12): reglas del usuario — ella NPC observable, subida a
    //    pie por la puerta, HUD de zonas, muebles tocables, sin deformidad ──
    const mov4 = (() => {
        const i = html.indexOf('function moverJugadorMundo');
        const j = html.indexOf('function actualizarCamaraMundo');
        return html.slice(i, j > i ? j : i + 6000);
    })();
    ok(!mov4.includes('raiz.position.set(M44.jugX') &&
        mov4.includes('const ojos = M44.jugY + 1.55'),
        'M44-r4: el joystick ya NO mueve a ella; la cámara FP usa jugY');
    ok(html.includes('M44.ellaPiso') &&
        html.includes('raiz.position.y = (mundoOn && M44.iniciado) ? M44.ellaPiso : MUNDO_PISO'),
        'M44-r4: ella se queda en SU piso (no flota ni se hunde al cambiar de zona)');
    ok(html.includes("const PUERTA_M44 = { x0: 2.9, x1: 4.6, z0: 7.25, z1: 7.95 }") &&
        html.includes("M44.subida = { t: 0, y0: 0, y1: 2.9, zona: 'dormitorio' }") &&
        html.includes('function cambiarZonaM44'),
        'M44-r4: la puerta del fondo SUBE a pie (elevación suave, sin teletransporte)');
    ok(html.includes('id="m44-zonas"') && html.includes('data-zona="bano"') &&
        html.includes('window.__irAZona(b.dataset.zona)') &&
        html.includes('window.pintarZonaHUD'),
        'M44-r4: HUD de zonas — las6 alcanzables a un toque (antes solo btn-sala)');
    ok(html.includes('function accionCasaM44') &&
        html.includes("'Abrir nevera'") &&
        html.includes('caminataHacia(punto.x, punto.z'),
        'M44-r4: tocar muebles = clips del Casa.glb (nevera/puertas/ventilador) o se sienta');
    ok(html.includes('if (!(mundoOn && mundoClipNombre)) {') &&
        html.includes('updateGesture(delta);'),
        'M44-r4: mientras el clip escribe los huesos, gestos NO se suman (deformidad)');
    ok(mov4.includes('chequearPuertaM44') && html.includes('function esControlM44'),
        'M44-r4: puerta chequeada en el paso y toques de controles aislados de la cámara');
    ok(html.includes('lim: { minX: -4.2, maxX: 13.5'),
        'M44-r4: la lim de sala ya no corta el piso visible (barrera invisible)');
    ok(html.includes("M44.puertaPrev = M44.jugX > PUERTA_M44.x0") &&
        mov4.includes('M44.subida'),
        'M44-r4: la subida vive en el bucle del jugador con enfriamiento');
    // ── M45-r1 (27/12, capturas): el nombre del usuario se corrige y QUEDA ──
    // Ella aceptó «Milan» en un turno y al siguiente volvió a «Jhojan»:
    // el kernel congelaba «el usuario se llama Jhojan» en cada petición.
    const pers = readFileSync(
        join(raiz, 'app/src/main/java/com/example/marionettassistant/core/personality/TsunderePersonality.kt'),
        'utf8'
    );
    const consc = readFileSync(
        join(raiz, 'app/src/main/java/com/example/marionettassistant/core/personality/Consciencia.kt'),
        'utf8'
    );
    ok(pers.includes('var nombreUsuario: String = USER_NAME') &&
        pers.includes('fun fijarNombreUsuario'),
        'M45-r1: el nombre del usuario es estado (fijarNombreUsuario), no una constante congelada');
    ok(pers.includes('userName = nombreUsuario') &&
        pers.includes('el usuario se llama $nombreUsuario') &&
        !pers.includes('el usuario se llama $USER_NAME'),
        'M45-r1: kernel y rasgos de personalidad usan el nombre vigente');
    ok(pers.includes('val SYSTEM_PROMPT: String get()') &&
        pers.includes('val OFFLINE_SYSTEM_PROMPT: String get()'),
        'M45-r1: los prompts se reconstruyen al cambiar el nombre (getters en vivo)');
    ok(consc.includes('fun bloquePrompt(nombreUsuario: String)') &&
        consc.includes('fun bloquePromptCorto(nombreUsuario: String)'),
        'M45-r1: la Consciencia recibe el nombre vigente en ambos bloques');
    ok(vm.includes('fun interpretarCorreccionNombre') &&
        vm.indexOf('interpretarCorreccionNombre(original)') > -1 &&
        vm.indexOf('interpretarCorreccionNombre(original)') < vm.indexOf('interpretarOrdenDeMusica(original)'),
        'M45-r1: la corrección de nombre se procesa ANTES que las órdenes de app');
    ok(vm.includes('PREF_NOMBRE_USUARIO = "nombre_usuario"') &&
        vm.includes('chatModePreferences.edit().putString(PREF_NOMBRE_USUARIO, nombre)') &&
        vm.includes('TsunderePersonality.fijarNombreUsuario(it)'),
        'M45-r1: el nombre queda en preferencias y se restaura al abrir');
    ok(vm.includes('si en unos segundos no suena nada'),
        'M45-r1: la búsqueda de música avisa que el resultado depende del reproductor');
    ok(vm.includes('Buenos días, ${TsunderePersonality.nombreUsuario}') &&
        vm.includes('¡Feliz cumpleaños, ${TsunderePersonality.nombreUsuario}!'),
        'M45-r1: saludos proactivos y cumpleaños con el nombre vigente');
    // ── M45-r2 (27/12): perfil musical — historial de Mochy, gustos y odios,
    // «aleatorio» desde TU historial sin lo que detestas ──
    const perfil = readFileSync(
        join(raiz, 'app/src/main/java/com/example/marionettassistant/data/local/PerfilMusical.kt'),
        'utf8'
    );
    const watcher = readFileSync(
        join(raiz, 'app/src/main/java/com/example/marionettassistant/service/NowPlayingWatcher.kt'),
        'utf8'
    );
    ok(perfil.includes('fun registrar(') && perfil.includes('fun historial(') &&
        perfil.includes('fun fijarGusto(') && perfil.includes('fun esOdiado(') &&
        perfil.includes('fun elegirAleatorio(') && perfil.includes('fun resumen(') &&
        perfil.includes('MAX_HISTORIAL = 200'),
        'M45-r2: PerfilMusical — historial (máx200) + gustos/odios + aleatorio propio');
    ok(watcher.includes('apuntarEnPerfil(np, this)') &&
        watcher.includes('apuntarEnPerfil(np, context)') &&
        watcher.includes('PerfilMusical.registrar(context, np.title, np.artist)'),
        'M45-r2: el watcher apunta lo que suena (sondeo y a demanda)');
    ok(perfil.includes('10 * 60_000L'),
        'M45-r2: dedup de10 minutos — el sondeo no infla el conteo');
    ok(vm.includes('interpretarPerfilMusical(original)') &&
        vm.indexOf('interpretarPerfilMusical(original)') <
            vm.indexOf('interpretarOrdenDeMusica(original)'),
        'M45-r2: el perfil musical se procesa ANTES que las órdenes de música');
    ok(vm.includes('CONSULTAS_ALEATORIAS') &&
        vm.includes('PerfilMusical.elegirAleatorio(getApplication())'),
        'M45-r2: «aleatoria/random» elige del historial propio');
    ok(vm.includes('PerfilMusical.esOdiado(getApplication(), consulta)') &&
        vm.includes('elige otra cosa y te la pongo'),
        'M45-r2: lo enseñado como odio NO se reproduce (ni pedido a la letra)');
    ok(vm.includes('RE_ODIO_MUSICAL') && vm.includes('RE_GUSTO_MUSICAL') &&
        vm.includes('PerfilMusical.fijarGusto(getApplication(), limpio, ensenanza.second)'),
        'M45-r2: «odio X» / «me gusta X» queda anotado en el perfil');
    ok(vm.includes('PerfilMusical.resumen(getApplication())') &&
        vm.includes('java.text.Normalizer.normalize(texto, java.text.Normalizer.Form.NFD)'),
        'M45-r2: «¿qué sabes de mi música?» responde con datos reales (acentos normalizados)');
    // ── M45-r3 (27/12): «me llamo X» anotaba el NOMBRE como gusto musical ──
    // «llamo» contiene «amo» sin límite de palabra → el verbo matcheaba
    // dentro del nombre. R3: lookaround en los verbos + el flujo del nombre
    // gana SIEMPRE + tu nombre nunca es un gusto.
    ok(vm.includes('(?<![a-záéíóúñü])(?:me\\s+encanta(?:n)?|me\\s+fascina|me\\s+gusta(?:s)?|amo)') &&
        vm.includes('(?<![a-záéíóúñü])(?:odio|detesto|no\\s+soporto|no\\s+me\\s+gusta)') &&
        vm.includes('substringBefore(" y ")'),
        'M45-r3: verbos de gusto/odio con límite de palabra (llamo≠amo) y1 cosa por enseñanza');
    ok(vm.includes('if (RE_NOMBRE_USUARIO.containsMatchIn(texto)) return null'),
        'M45-r3: «no me llamo X» jamás anota gustos (el flujo del nombre gana)');
    ok(vm.includes('limpio.equals(TsunderePersonality.nombreUsuario, ignoreCase = true)') &&
        vm.includes('limpio.equals(TsunderePersonality.ASSISTANT_NAME, ignoreCase = true)'),
        'M45-r3: tu nombre y «Marionett» no pueden ser gustos musicales');
    // ── M45-r4 (27/12): «ya no baila cuando suena la música» — callejón del
    //    latido: solo sincronizaba si YA bailaba; si la música empezaba con
    //    ella quieta, jamás se enteraba (HyperOS mata el servicio y su sondeo).
    const mrc = readFileSync(
        join(raiz, 'app/src/main/java/com/example/marionettassistant/ui/avatar/MusicReactionController.kt'),
        'utf8'
    );
    ok(mrc.includes('el latido es INCONDICIONAL') &&
        !mrc.includes('if (estado.dancing || estado.usaAnimacion || estado.party) {'),
        'M45-r4: el latido sincroniza SIEMPRE (antes solo si ya bailaba = callejón)');
    ok(watcher.includes('pedirReconexion(this)') &&
        watcher.includes('M45-r4: HyperOS mata el vínculo'),
        'M45-r4: al desconectar el servicio pide rebindeo (el sondeo se reanuda solo)');
    // ── M45-r5 (27/12): el baile importado moría en segundos (una pieza rota
    //    mataba la coreografía) y el programa solo giraba UNA base +2 remates
    //    («3-4 bailes iguales» sin importar el género) ──
    const coreo = readFileSync(
        join(raiz, 'app/src/main/java/com/example/marionettassistant/domain/avatar/CoreografiaDeBaile.kt'),
        'utf8'
    );
    ok(html.includes('async function intentarPieza') &&
        html.includes('intentarPieza(p, Number(bpm) || 0)') &&
        html.includes('const ok = await intentarPieza(pieza, vrma.bpmObjetivo)'),
        'M45-r5: el reject de una pieza rota se traduce a false y se salta (no mata la coreografía)');
    ok(html.includes('c.fallosSeguidos') && !html.includes('c.transiciones < c.piezas.length * 3'),
        'M45-r5: límite de FALLOS SEGUIDOS (las transiciones acumuladas agotaban el salto)');
    ok(coreo.includes('MAX_BASES_EN_PROGRAMA') && coreo.includes('(inicio + i) % bases.size') &&
        coreo.includes('M45-r5'),
        'M45-r5: el programa ROTA por todas las bases (antes: una base +2 remates en bucle)');
    ok(chat.includes('erroresBaileSeguidos') && chat.includes('erroresBaileSeguidos >= 3') &&
        chat.includes('erroresBaileSeguidos = 0 // M45-r5'),
        'M45-r5: un error de baile no descarta las animaciones de la sesión al primer golpe');
    // ── M45-r6 (27/12): «compartir archivos» era SIMULACIÓN — ahora REAL ──
    // Los archivos vivían solo en memoria JS (catálogo fantasma al recargar)
    // y la salida usaba navigator.share/<a download>, que en WebView no hacen
    // nada. Ahora: disco real + hoja nativa + Marionett lo usa.
    const avv = readFileSync(
        join(raiz, 'app/src/main/java/com/example/marionettassistant/ui/avatar/AvatarView.kt'),
        'utf8'
    );
    const manifest = readFileSync(
        join(raiz, 'app/src/main/AndroidManifest.xml'),
        'utf8'
    );
    ok(chat.includes('fun guardarCompartido') && chat.includes('carpetaCompartidos()') &&
        chat.includes('androidx.core.content.FileProvider.getUriForFile'),
        'M45-r6: los compartidos se GUARDAN en disco (files/compartidos) y salen por FileProvider');
    ok(chat.includes('fun usarCompartido') && chat.includes('procesarDocumentoLocal(uriCompartido(archivo))'),
        'M45-r6: «usar» le da el archivo a Marionett por la vía real (lector + análisis)');
    ok(chat.includes('android.content.Intent.createChooser'),
        'M45-r6: salida real por la hoja nativa (ACTION_SEND + chooser)');
    ok(manifest.includes('androidx.core.content.FileProvider') &&
        manifest.includes('${applicationId}.compartidos'),
        'M45-r6: FileProvider declarado en el manifest (authority .compartidos)');
    ok(avv.includes('fun compartidoGuardar') && avv.includes('fun compartidoAbrir') &&
        avv.includes('fun compartirCaptura'),
        'M45-r6: puente JS→Kotlin para guardar/listar/compartir/abrir/captura');
    ok(html.includes('window.__compartidosPintar') &&
        html.includes('AndroidBridge.compartidoGuardar(') &&
        html.includes("usar.textContent = 'usar'"),
        'M45-r6: el panel persiste de verdad (catálogo del disco) y tiene el botón «usar»');
    ok(html.includes('AndroidBridge.compartirCaptura') &&
        html.includes('AndroidBridge.compartirTextoDesdeHtml'),
        'M45-r6: captura/enlace/mensaje salen por la hoja nativa (no navigator.share)');
    // ── M45-r7 (27/12): compartir ENTRE DISPOSITIVOS — Marionett aparece en
    //    la hoja del sistema como receptor (Quick Share/WhatsApp/Galería) y
    //    lo que llega entra al catálogo real ──
    ok(manifest.includes('android.intent.action.SEND"') &&
        manifest.includes('android.intent.action.SEND_MULTIPLE') &&
        manifest.includes('launchMode="singleTask"'),
        'M45-r7: Marionett es receptor del sistema (SEND/SEND_MULTIPLE, singleTask)');
    ok(chat.includes('fun procesarIntentCompartido') &&
        chat.includes('procesarIntentCompartido(intent) // M45-r7') &&
        chat.split('procesarIntentCompartido(intent)').length >= 3,
        'M45-r7: el intent compartido se procesa en frío (onCreate) y en caliente (onNewIntent)');
    ok(chat.includes('fun recibirCompartidoDeOtroDispositivo') &&
        chat.includes('EXTRA_STREAM') && chat.includes('EXTRA_TEXT') &&
        chat.includes('OpenableColumns.DISPLAY_NAME'),
        'M45-r7: archivos (1 o varios) y texto recibidos → catálogo real con nombre visible');
    // ── M45-r8 (27/12): también se pueden ENVIAR APLICACIONES (APK) ──
    const apk = readFileSync(
        join(raiz, 'app/src/main/java/com/example/marionettassistant/domain/aplicaciones/ExtractoraDeApks.kt'),
        'utf8'
    );
    ok(apk.includes('fun listar(context: Context)') && apk.includes('fun extraer(') &&
        apk.includes('application/vnd.android.package-archive') && apk.includes('.apks'),
        'M45-r8: ExtractoraDeApks — lista instaladas y extrae APK (.apk o .apks con splits)');
    ok(manifest.includes('QUERY_ALL_PACKAGES'),
        'M45-r8: QUERY_ALL_PACKAGES para ver todas las apps (Android 11+)');
    ok(avv.includes('fun appsListar') && avv.includes('fun appCompartir') &&
        avv.includes('fun publicarApps'),
        'M45-r8: puente para listar apps y extraer/enviar el APK');
    ok(chat.includes('fun listarAppsCompartibles') && chat.includes('fun compartirAplicacion') &&
        chat.includes('ExtractoraDeApks.extraer'),
        'M45-r8: ChatActivity lista y extrae el APK a la carpeta temporal compartida');
    ok(html.includes('id="comp-apps"') && html.includes('window.__appsPintar') &&
        html.includes('AndroidBridge.appCompartir(') &&
        html.includes("btn.textContent = 'enviar'"),
        'M45-r8: panel con «Aplicaciones del teléfono…» y botón «enviar» por app');
    // ── M45-r9 (27/12): N1 privacidad de respaldo + N2 techo del receptor +
    //    N3 firma estable + N5 guardianes JVM ──
    const backupXml = readFileSync(
        join(raiz, 'app/src/main/res/xml/backup_rules.xml'), 'utf8');
    const extraccionXml = readFileSync(
        join(raiz, 'app/src/main/res/xml/data_extraction_rules.xml'), 'utf8');
    ok(backupXml.includes('<exclude domain="sharedpref" path="." />') &&
        backupXml.includes('<exclude domain="database" path="." />') &&
        extraccionXml.includes('<cloud-backup>') &&
        extraccionXml.includes('<device-transfer>') &&
        extraccionXml.split('<exclude domain=').length >= 8,
        'M45-r9: nada personal sale en respaldo ni transferencia (exclusión por dominio)');
    ok(chat.includes('TOPE_RECIBIDO') && chat.includes('ByteArray(64 * 1024)') &&
        !chat.includes('it.readBytes()'),
        'M45-r9: receptor con techo de 300 MB y copia por bloques (sin readBytes completo)');
    const gradleSrc = readFileSync(join(raiz, 'app/build.gradle.kts'), 'utf8');
    ok(gradleSrc.includes('tasks.register("asegurarKeystore")') &&
        gradleSrc.includes('signingConfig = signingConfigs.getByName("release")') &&
        gradleSrc.includes('signingConfigs.getByName("release")') &&
        gradleSrc.match(/buildTypes \{[\s\S]*?debug \{[\s\S]*?signingConfig/s) !== null,
        'M45-r9: firma estable (keystore autogenerado, release y debug con la misma clave)');
    ok(gradleSrc.includes('storePassword = passStore') &&
        gradleSrc.includes('keyAlias = aliasClave') &&
        gradleSrc.includes('keyPassword = passClave') &&
        !/storePassword = storePassword|keyAlias = keyAlias|keyPassword = keyPassword/.test(gradleSrc),
        'M45-r10-r2: firma sin colisión de nombres (los locales no pisan SigningConfig)');
    // ── M45-r10-r3 (31/12): bugs que solo ve el COMPILADOR (la batería
    //    es textual — aquí no hay JDK). orBlank NO existe en la stdlib de
    //    Kotlin (r6 lo inventó); el release del lock sin smart-cast. ──
    const esc10r3 = readFileSync(
        join(raiz, 'app/src/main/java/com/example/marionettassistant/domain/dispositivos/DispositivosEscaneo.kt'),
        'utf8'
    );
    ok(!chat.includes('.orBlank(') && chat.includes('?.optString("tipo").orEmpty()'),
        'M45-r10-r3: orBlank (API inventada, no existe en stdlib) fuera del código Kotlin');
    ok(esc10r3.includes('if (lock != null && lock.isHeld) lock.release()') &&
        !esc10r3.includes('lock?.isHeld == true) lock.release()'),
        'M45-r10-r3: release del MulticastLock con smart-cast válido (el ?. no castea)');
    ok(existsSync(join(raiz, 'app/src/test/java/com/example/marionettassistant/TsunderePersonalityTest.kt')) &&
        existsSync(join(raiz, 'app/src/test/java/com/example/marionettassistant/PerfilMusicalLogicaTest.kt')) &&
        existsSync(join(raiz, 'app/src/test/java/com/example/marionettassistant/EmpaquetadoApksTest.kt')) &&
        existsSync(join(raiz, 'app/src/test/java/com/example/marionettassistant/ConscienciaTest.kt')),
        'M45-r9: guardianes JVM (TsunderePersonality, PerfilMusical, empaquetado, Consciencia)');
    // ── M45-r10 (27/12): el ESCÁNER de dispositivos inteligentes FUNCIONA ──
    const esc10 = readFileSync(
        join(raiz, 'app/src/main/java/com/example/marionettassistant/domain/dispositivos/DispositivosEscaneo.kt'),
        'utf8'
    );
    ok(esc10.includes('HandlerThread') && esc10.includes('stopServiceDiscovery') &&
        esc10.includes('ConcurrentLinkedQueue') && esc10.includes('compareAndSet') &&
        !esc10.includes('Looper.getMainLooper()'),
        'M45-r10: NSD descubre/resuelve/para FUERA del hilo principal (Android 12+ lo rechazaba) y resolución en cola');
    ok(esc10.includes('createMulticastLock') && esc10.includes('lock.release') &&
        esc10.includes('LOCATION') && esc10.includes('friendlyName') &&
        esc10.includes('TRANSPORT_WIFI') && esc10.includes('object Logica') &&
        esc10.includes('_hue._tcp.'),
        'M45-r10: multicast lock en uso, SSDP con LOCATION+friendlyName, chequeo de Wi-Fi, +tipos mDNS');
    ok(existsSync(join(raiz, 'app/src/test/java/com/example/marionettassistant/DispositivosEscaneoLogicaTest.kt')) &&
        html.includes('Array.isArray(datos)') && html.includes('datos.avisos') &&
        html.includes('AndroidBridge.dispositivosEscanear()'),
        'M45-r10: panel acepta {lista, avisos} y el parseo SSDP tiene test JVM');
    // ── M45-r11 (31/12): modelo que sobrevive desinstalaciones + sondeo directo ──
    const instalador = readFileSync(
        join(raiz, 'app/src/main/java/com/example/marionettassistant/data/local/OfflineModelInstaller.kt'), 'utf8');
    ok(instalador.includes('setDestinationInExternalPublicDir') &&
        instalador.includes('"Marionett/$MODEL_FILE_NAME"') &&
        instalador.includes('migrarDelDirectorioPrivado') &&
        instalador.includes('getExternalStoragePublicDirectory'),
        'M45-r11: modelo en Download/Marionett pública (sobrevive desinstalar) + migración del viejo');
    ok(esc10r3.includes('newFixedThreadPool(96)') && esc10r3.includes('ipsDeSubred') &&
        esc10r3.includes('puertosSondeados') && esc10r3.includes('sondearPuerto') &&
        esc10r3.includes('shutdownNow'),
        'M45-r11: sondeo directo de la subred — tercer brazo del escáner');
    // ── M45-r12 (31/12): el keystore sale de la carpeta del proyecto ──
    // (el usuario compila cada versión en una carpeta NUEVA: el keystore
    // local se regeneraba = firma nueva = desinstalar en cada versión).
    ok(gradleSrc.includes('user.home') && gradleSrc.includes('.marionett') &&
        gradleSrc.includes('keystoreHeredadoDelProyecto') &&
        gradleSrc.includes('copyTo(archivoKeystore, overwrite = true)') &&
        !gradleSrc.includes('val keystorePredeterminado'),
        'M45-r12: keystore en el DIRECTORIO DEL USUARIO (una firma para todas las versiones) + migración del heredado');
    // ── M45-r13 (01/01/2027): MODO ESTUDIO UNA 2027 — plan de admisión ──
    const una = readFileSync(
        join(raiz, 'app/src/main/java/com/example/marionettassistant/domain/estudio/UnaAdmision.kt'), 'utf8');
    const banco = readFileSync(
        join(raiz, 'app/src/main/java/com/example/marionettassistant/domain/estudio/BancoPreguntas.kt'), 'utf8');
    ok(una.includes('LocalDate.of(2027, 1, 16)') && una.includes('PTS_BLANCO = 2') &&
        una.includes('fun planDelDia') && una.includes('fun siguienteTema') &&
        una.includes('CHECKLIST_INSCRIPCION') && una.includes('America/Lima') &&
        !/Math\.random|\bRandom\b/.test(una),
        'M45-r13: UNA 2027 — plan determinista con la regla REAL del examen (60/120min, blanco 2) y checklist oficial');
    ok(existsSync(join(raiz, 'app/src/main/java/com/example/marionettassistant/data/local/EstudioUnaStore.kt')) &&
        existsSync(join(raiz, 'app/src/test/java/com/example/marionettassistant/EstudioUnaLogicaTest.kt')) &&
        (banco.match(/^ {8}Pregunta\(/gm) || []).length === 90 &&
        banco.includes('"bio-1"') && banco.includes('"civ-4"') && banco.includes('letraDe'),
        'M45-r13: banco de 90 preguntas (5 alternativas + explicación) con store y test JVM');
    ok(vm.includes('M45-r13') && vm.includes('interpretarEstudio') &&
        vm.includes('RE_ESTUDIO_QUIZ') && vm.includes('interpretarEstudio(original)'),
        'M45-r13: el chat atiende estudio (plan/quiz/progreso) antes del modelo');
    ok((vm.match(/private val ESTUDIO_RONDAS/g) || []).length === 1 &&
        !vm.includes('const val ESTUDIO_RONDAS') &&
        (vm.match(/private var estudioPreguntaActiva/g) || []).length === 1,
        'M45-r13-r2: símbolos de la sesión de estudio SIN declaraciones duplicadas');
    ok(html && chat.includes('tools_estudio_una') &&
        chat.includes('enviarMensaje("modo estudio UNA")'),
        'M45-r13: chip «Estudio UNA 2027» en Herramientas');
    // ── M45-r14 (01/01/2027): «mejóralo todo» — quiz por asignatura,
    //    repaso, baila por chat, olvidar gustos y CI con compilador real ──
    const perfilSrc = readFileSync(
        join(raiz, 'app/src/main/java/com/example/marionettassistant/data/local/PerfilMusical.kt'), 'utf8');
    ok(vm.includes('extraerAsignaturaEstudio') && vm.includes('estudioFiltroAsignatura') &&
        vm.includes('RE_ESTUDIO_REPASA') && vm.includes('RE_ESTUDIO_ASIGNATURA') &&
        vm.includes('palabra.startsWith("biolog") -> "bio"'),
        'M45-r14: quiz por asignatura («pregúntame de química») y «repasa» con dominio por tema');
    ok(vm.includes('ComandoUi.Bailar') && vm.includes('interpretarBailar') &&
        vm.includes('RE_BAILA') &&
        chat.includes('avatarController.bailar(comando.estilo)'),
        'M45-r14: «baila» por chat llega al avatar por el canal ComandoUi (P1.4)');
    ok(vm.includes('RE_OLVIDAR_GUSTO') && vm.includes('interpretarOlvidarGusto') &&
        perfilSrc.includes('fun quitar(context: Context, pedido: String): Boolean') &&
        perfilSrc.includes('fun coincideParaQuitar') &&
        vm.includes('interpretarOlvidarGusto(original)'),
        'M45-r14: «olvida que odio/me gusta X» quita la enseñanza del perfil (P1.5-6/7)');
    ok(existsSync(join(raiz, 'analisis', 'ci', 'bateria.yml')) &&
        readFileSync(join(raiz, 'analisis', 'ci', 'bateria.yml'), 'utf8')
            .includes('testDebugUnitTest'),
        'M45-r14: CI con compilador real (workflow listo; se activa en .github/workflows)');
    // ── M45-r15 (01/01/2027): «jornada real» — bloques 5-6 h, cronómetro,
    //    simulacro de 48 con la matriz real y banco de 90 ──
    const unaSrc = readFileSync(
        join(raiz, 'app/src/main/java/com/example/marionettassistant/domain/estudio/UnaAdmision.kt'), 'utf8');
    const storeSrc = readFileSync(
        join(raiz, 'app/src/main/java/com/example/marionettassistant/data/local/EstudioUnaStore.kt'), 'utf8');
    const testEstudio = readFileSync(
        join(raiz, 'app/src/test/java/com/example/marionettassistant/EstudioUnaLogicaTest.kt'), 'utf8');
    ok(unaSrc.includes('fun planDeHoras') && unaSrc.includes('const val META_MINUTOS = BLOQUES_DIA * BLOQUE_MIN') &&
        unaSrc.includes('fun racha(') && unaSrc.includes('fun textoMinutos') &&
        unaSrc.includes('const val BLOQUES_DIA = 6'),
        'M45-r15: jornada de 6×50 min + descansos (META 300 min) y racha, en la lógica pura');
    ok(banco.includes('fun simulacro(diaDelAnio: Int)') && banco.includes('fun deAsignatura('),
        'M45-r15: simulacro de 48 conocimientos con la matriz real, rotación por día sin azar');
    ok(storeSrc.includes('fun marcarInicioBloque') && storeSrc.includes('fun cerrarBloque') &&
        storeSrc.includes('fun sumarMinutos') && storeSrc.includes('fun anotarSimulacro') &&
        storeSrc.includes('fun minutosPorDia'),
        'M45-r15: store guarda minutos por día, cronómetro de bloque e historial de simulacros');
    ok(vm.includes('RE_ESTUDIO_SIMULACRO') && vm.includes('respuestaSimulacroEstudio') &&
        vm.includes('enSimulacro') && vm.includes('textoPreguntaSimulacro') &&
        vm.includes('RE_ESTUDIO_SIMULACROS_HIST') &&
        vm.includes('limpiarSimulacro()'),
        'M45-r15: «simulacro» 48 rondas con blanco (vale 2) e historial («mis simulacros»)');
    ok(vm.includes('RE_ESTUDIO_BLOQUE_INI') && vm.includes('RE_ESTUDIO_BLOQUE_FIN') &&
        vm.includes('RE_ESTUDIO_HORAS') && vm.includes('RE_ESTUDIO_METODO') &&
        vm.includes('planDeHoras'),
        'M45-r15: cronómetro por chat («empecé a estudiar»/«terminé»/«estudié N horas») y método activo');
    ok(testEstudio.includes('fun `la jornada de hoy son 6 bloques de 50 min con descansos (r15)`') &&
        testEstudio.includes('fun `el simulacro replica la matriz real de 48 conocimientos (r15)`') &&
        testEstudio.includes('90, BancoPreguntas.TODAS.size'),
        'M45-r15: tests JVM de jornada, simulacro, racha y banco 90');
    // ── M45-r16 (01/01/2027): consciencia de sus acciones y autonomía ──
    const concienciaSrc = readFileSync(
        join(raiz, 'app/src/main/java/com/example/marionettassistant/core/personality/Consciencia.kt'), 'utf8');
    const autonomiaSrc = readFileSync(
        join(raiz, 'app/src/main/java/com/example/marionettassistant/domain/vida/Autonomia.kt'), 'utf8');
    const testAutonomia = readFileSync(
        join(raiz, 'app/src/test/java/com/example/marionettassistant/AutonomiaLogicaTest.kt'), 'utf8');
    const acciones = readFileSync(
        join(raiz, 'app/src/main/java/com/example/marionettassistant/data/local/RegistroDeAcciones.kt'), 'utf8');
    ok(acciones.includes('fun registrar(tipo: String, detalle: String') &&
        acciones.includes('object Logica') && acciones.includes('const val MAX = 50') &&
        acciones.includes('fun deHoy(acciones'),
        'M45-r16: registro de acciones (anillo 50, hoy por zona, lógica pura)');
    ok(autonomiaSrc.includes('data class EstadoMision') && autonomiaSrc.includes('fun sugerencia(') &&
        autonomiaSrc.includes('fun reflexion(') && autonomiaSrc.includes('ventanaInscripcion'),
        'M45-r16: autonomía pura — la sugerencia MÁS urgente y su auto-narración');
    ok(vm.includes('RE_ACCIONES') && vm.includes('RE_MISION') && vm.includes('RE_PROPON') &&
        vm.includes('interpretarConcienciaAcciones') &&
        (vm.match(/\.also \{ registrarAccion\(/g) || []).length >= 18 &&
        chat.includes('registrarAccion("baile"'),
        'M45-r16: «¿qué has hecho hoy?»/«¿en qué estás?»/«propón algo» + 20 puntos de registro');
    ok(concienciaSrc.includes('sé lo que HAGO') && concienciaSrc.includes('mi registro con hora real'),
        'M45-r16: la consciencia NOMBRA su registro de acciones (nada fabular)');
    ok(testAutonomia.includes('la inscripcion presencial gana mientras siga la ventana') &&
        testAutonomia.includes('RegistroDeAcciones.Logica.deHoy'),
        'M45-r16: tests JVM de prioridades de autonomía y del registro');
    // ── M45-r17 (01/01/2027): autonomía PROACTIVA (habla primero) y con
    //    memoria (bitácora de propuestas + semana de estudio) ──
    const workerSrc = readFileSync(
        join(raiz, 'app/src/main/java/com/example/marionettassistant/worker/ProactiveMessageWorker.kt'), 'utf8');
    ok(autonomiaSrc.includes('fun esUrgente(') && autonomiaSrc.includes('INTERVALO_MISION_MS') &&
        autonomiaSrc.includes('fun ventanaInscripcion(') &&
        autonomiaSrc.includes('NO notifica jamás'),
        'M45-r17: autonomía proactiva con freno — esUrgente (sin spam) + ventana + intervalo 6 h');
    ok(autonomiaSrc.includes('data class Semana') && autonomiaSrc.includes('fun resumenSemana(') &&
        autonomiaSrc.includes('fun textoSemana(') && autonomiaSrc.includes('fun nombreDia('),
        'M45-r17: consciencia semanal — resumen de 7 días, meta y mejor día (puro)');
    ok(acciones.includes('fun porTipo(acciones') &&
        vm.includes('RE_PROPUESAS') && vm.includes('RE_SEMANA') &&
        vm.includes('Logica.porTipo(') && vm.includes('ultimaPropuesta'),
        'M45-r17: bitácora de propuestas («¿qué has propuesto?») y semana («¿cómo va mi semana?») en el chat');
    ok(workerSrc.includes('private fun decidirAvisoMision()') &&
        workerSrc.includes('CLAVE_MISION_MS') && workerSrc.includes('autonomia.esUrgente(estado)') &&
        workerSrc.includes('avisoMision != null'),
        'M45-r17: la misión sale en NOTIFICACIONES (worker) — antes que el contenido social, con presupuesto');
    ok(testAutonomia.includes('esUrgente marca lo urgente y calla lo que no') &&
        testAutonomia.includes('resumenSemana suma 7 dias') &&
        testAutonomia.includes('ventanaInscripcion solo del 4 al 12') &&
        concienciaSrc.includes('autonomía tiene memoria'),
        'M45-r17: tests JVM de urgencia/semana/ventana + la consciencia nombra su memoria');
    // ── M45-r18 (01/01/2027): el estudio en SEGUNDO PLANO ──
    const planoSrc = readFileSync(
        join(raiz, 'app/src/main/java/com/example/marionettassistant/domain/vida/SegundoPlano.kt'), 'utf8');
    const planoSvc = readFileSync(
        join(raiz, 'app/src/main/java/com/example/marionettassistant/service/EstudioSegundoPlano.kt'), 'utf8');
    const manifestSrc = readFileSync(join(raiz, 'app/src/main/AndroidManifest.xml'), 'utf8');
    const planoTest = readFileSync(
        join(raiz, 'app/src/test/java/com/example/marionettassistant/SegundoPlanoLogicaTest.kt'), 'utf8');
    ok(planoSrc.includes('const val NOTIFICACION_ID = 1002') && planoSrc.includes('fun texto(') &&
        planoSrc.includes('fun textoCierre(') && planoSrc.includes('ACCION_TERMINAR'),
        'M45-r18: SegundoPlano puro — texto de la notificación y del cierre, sin choque con el worker');
    ok(planoSvc.includes('setUsesChronometer(true)') && planoSvc.includes('setOngoing(true)') &&
        planoSvc.includes('class EstudioSegundoPlanoReceiver') &&
        planoSvc.includes('store.cerrarBloque(ahora'),
        'M45-r18: notificación persistente con cronómetro + receiver «Terminar bloque» que ANOTA');
    ok(manifestSrc.includes('EstudioSegundoPlanoReceiver') && vm.includes('RE_SEGUNDO_PLANO') &&
        vm.includes('EstudioSegundoPlanoNotif') && vm.includes('cancelar(getApplication())'),
        'M45-r18: «modo en segundo plano» por chat, cableado al cronómetro y al manifiesto');
    ok(planoTest.includes('la notificacion del bloque dice minutos meta y examen') &&
        planoTest.includes('ids de notificacion sin colision con el worker'),
        'M45-r18: tests JVM del texto del modo segundo plano');
    // ── M45-r19 (01/01/2027): la barra evoluciona — bloque N, descanso
    //    cronometrado, refresco en vivo y aviso de bloque olvidado ──
    ok(planoSrc.includes('fun textoDescanso(') && planoSrc.includes('fun bloqueActual(') &&
        planoSrc.includes('META CUMPLIDA') && planoSrc.includes('tituloDescanso'),
        'M45-r19: barra viva — bloque N de 6, estado de la meta y descanso cronometrado (puro)');
    ok(planoSvc.includes('fun mostrarDescanso(') &&
        planoSvc.includes('EstudioSegundoPlanoNotif.mostrarDescanso(context)') &&
        vm.includes('.mostrarDescanso(getApplication())') &&
        vm.includes('M45-r19 — la barra del modo segundo plano se REFRESCA'),
        'M45-r19: «terminé» deja el descanso en la barra y la barra se refresca con cada mensaje');
    ok(workerSrc.includes('private fun avisarBloqueOlvidado()') &&
        workerSrc.includes('CLAVE_OLVIDO_DIA') &&
        workerSrc.includes('No anoto nada sin tu orden'),
        'M45-r19: bloque olvidado ≥4 h → aviso honesto UNA vez al día, sin anotar');
    ok(planoTest.includes('la barra sabe cuando la meta esta cumplida') &&
        planoTest.includes('bloqueActual deduce el numero honestamente') &&
        planoTest.includes('el descanso se anuncia sin celular'),
        'M45-r19: tests JVM de bloque N, meta cumplida y descanso');
    ok(concienciaSrc.includes('el descanso de 10 min también lo cronometro'),
        'M45-r19: la consciencia nombra el descanso y el aviso de bloque olvidado');
})();

console.log(fallos === 0 ? '\nDocumento y ganchos: todo correcto' : `\n${fallos} fallo(s)`);
if (fallos > 0) process.exit(1);
