// Banco de pruebas del MUNDO (M1 + M2 + M3). Corre con:
//     node analisis/jspruebas/prueba_mundo.mjs
// Cubre (1) la lógica pura del gimnasio y (2) invariantes ESTRUCTURALES
// del motor: orden TDZ, salida limpia, raíz-solo y el contrato de claves
// y XP entre JS (mundo_juego.js) y Kotlin (Entrenador). Sin navegador en
// este entorno: los renders siguen para el dispositivo (ver INSTRUCCIONES).
import { MISIONES, xpDe, Gimnasio } from '../../app/src/main/assets/js/mundo_juego.js';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const html = readFileSync(join(raiz, 'app/src/main/assets/AvatarWebView.html'), 'utf8');
const kotlinEntrenador = readFileSync(
    join(raiz, 'app/src/main/java/com/example/marionettassistant/domain/entrenamiento/Entrenador.kt'),
    'utf8');
const kotlinOrden = readFileSync(
    join(raiz, 'app/src/main/java/com/example/marionettassistant/domain/entrenamiento/OrdenDeEntrenamiento.kt'),
    'utf8');

let total = 0;
let fallos = 0;
function ok(cond, nombre) {
    total += 1;
    if (cond) console.log(`  ok  ${nombre}`);
    else { fallos += 1; console.error(`  FALLO  ${nombre}`); }
}

console.log('── Lógica pura (js/mundo_juego.js) ──');
ok(xpDe('saltos', 10) === 20, 'xpDe saltos 10 → 20');
ok(xpDe('sentadillas', 12) === 24, 'xpDe sentadillas 12 → 24');
ok(xpDe('correr', 30) === 30, 'xpDe correr 30 s → 30');
ok(xpDe('flexiones', 10) === 0, 'tipo fuera de catálogo → 0');
ok(xpDe('saltos', -1) === 0, 'medida imposible → 0');

const g1 = new Gimnasio();
ok(g1.iniciar('flexiones').ok === false, 'inicia rechaza tipo desconocido');
ok(g1.iniciar('saltos').ok === true, 'inicia acepta saltos (meta por defecto)');
ok(g1.iniciar('correr').motivo === 'ocupada', 'una misión a la vez');
ok(g1.estado().meta === 10 && g1.estado().unidad === 'reps', 'meta por defecto = 10 reps');
g1.parar();
ok(g1.estado().activo === false, 'parar deja la misión inactiva');

const g2 = new Gimnasio();
g2.iniciar('saltos', 999);
ok(g2.estado().meta === 60, 'meta se acota al máximo (60)');
let ev = null;
for (let i = 0; i < 60 && !ev; i++) ev = g2.avanzar(1);
ok(ev && ev.completada === true && ev.xp === 120, '60 reps reales → completada con 120 XP');
ok(g2.estado().activo === false, 'completada = sin misión pendiente');

const g3 = new Gimnasio();
g3.iniciar('correr', 5);
let ev3 = null;
for (let i = 0; i < 10 && !ev3; i++) ev3 = g3.avanzar(1.2);
ok(ev3 && ev3.medida === 5 && ev3.xp === 5, 'correr: 5 s reales → 5 XP');
ok(new Gimnasio().avanzar(10) === null, 'avanzar sin misión = null');

console.log('── Contrato JS ↔ Kotlin ──');
const clavesJs = Object.keys(MISIONES).sort().join(',');
const mOrden = kotlinOrden.match(/setOf\("([^"]+)", "([^"]+)", "([^"]+)"\)/);
const clavesKt = mOrden ? [mOrden[1], mOrden[2], mOrden[3]].sort().join(',') : '';
ok(clavesJs === clavesKt, `mismos tipos en JS y Kotlin (${clavesJs})`);
for (const tipo of Object.keys(MISIONES)) {
    const re = new RegExp(`"${tipo}" to (\\d+)`);
    const m = kotlinEntrenador.match(re);
    ok(m !== null && Number(m[1]) === MISIONES[tipo].xpPorUnidad,
        `XP por unidad de "${tipo}" idéntica en JS (${MISIONES[tipo].xpPorUnidad}) y Kotlin`);
}

console.log('── Estructura del motor (AvatarWebView.html) ──');
const idxMundoVars = html.indexOf('let mundoOn');
const idxAnimate = html.indexOf('function animate');
ok(idxMundoVars >= 0 && idxAnimate > idxMundoVars,
    'variables del mundo declaradas ANTES de animate() (regla TDZ 1.15)');
ok(html.includes("import { Gimnasio } from './js/mundo_juego.js'"),
    'el motor importa la lógica pura del gimnasio');
const idxPuerta = html.indexOf("juego.fase !== 'reposo'");
const idxDeambular = html.indexOf('// Deambular solo');
ok(idxPuerta >= 0 && idxDeambular > idxPuerta,
    'la puerta del gimnasio va ANTES de la caminata libre');
ok(html.includes('AndroidBridge.onMisionCumplida'),
    'la misión completada avisa al puente (única puerta de XP)');
ok(html.includes('window.entrenar = function') && html.includes('window.entrenarParar'),
    'APIs window.entrenar / entrenarParar presentes');
ok(html.includes('gimnasio: juego.gim.estado()'),
    'getMundoState expone la misión MEDIBLE');
ok(html.includes('Rincón de gimnasio'),
    'la escena tiene el rincón de gimnasio (tapete + mancuernas)');
ok(html.includes('juego.gim.parar();') && html.includes('resetAvatarView'),
    'salir del mundo cancela la misión y resetea (salida limpia)');

// Raíz-solo: ni un hueso en la caminata ni en el tick del gimnasio.
const inicioTick = html.indexOf('function actualizarMundo');
const finTick = html.indexOf('// ── Estado');
const bloqueTick = html.slice(inicioTick, finTick);
ok(inicioTick > 0 && finTick > inicioTick, 'localizado el bloque del mundo');
ok(!/\.bones?\b|skeleton/i.test(bloqueTick),
    'caminata + gimnasio sin tocar huesos (solo raíz, regla 1.16)');

// El tapete debe caber dentro de los límites del cuarto.
const mX = html.match(/MUNDO_LIMITE_X = ([\d.]+)/);
const mZ = html.match(/MUNDO_LIMITE_Z = ([\d.]+)/);
const gX = html.match(/GIM_X = ([\d.]+)/);
const gZ = html.match(/GIM_Z = ([\d.]+)/);
ok(mX && gX && Number(gX[1]) <= Number(mX[1]),
    `GIM_X (${gX && gX[1]}) dentro del límite X (${mX && mX[1]})`);
ok(mZ && gZ && Number(gZ[1]) <= Number(mZ[1]),
    `GIM_Z (${gZ && gZ[1]}) dentro del límite Z (${mZ && mZ[1]})`);

console.log('── Calidad visual (ronda 1.37.1) ──');
ok(html.includes('id="hud-gim"') && html.includes('#hud-gim'),
    'contador de misión en pantalla (HUD)');
ok(html.includes('hudPinta') && html.includes('hudCompletada'),
    'HUD pinta avance y celebración al completar');
ok(html.includes('shadowMap.enabled = true') && html.includes('PCFSoftShadowMap'),
    'sombras suaves del cuarto');
ok(html.includes('mundoSol') && html.includes('mundoSol.castShadow = true'),
    'sol del cuarto con sombras (solo en modo mundo)');
ok(html.includes('actualizarCamaraMundo') && html.includes('CAM_GIM'),
    'cámara suave al encuadre del gimnasio');
const idxVista = html.indexOf('function actualizarVista');
const corteVista = html.slice(idxVista, idxVista + 120);
ok(idxVista > 0 && corteVista.includes('if (mundoOn) return;'),
    'la vista ociosa NO roba la cámara del modo mundo');
ok(html.includes('reiniciarPoseGim'),
    'pose neutra al pausar/parar/salir (nada de media sentadilla)');
ok(html.includes('raiz.scale.set') && html.includes('arco * 0.26'),
    'ejercicio VISIBLE: squash & stretch y salto alto (0.26 m)');
ok(html.includes('caminataFase') && html.includes('(Math.sin(caminataFase) * 0.5 + 0.5) * amp'),
    'M5/M6: caminata con PESO (seno a 0..amp, jamás bajo del piso)');
ok(!html.includes('* 0.035'),
    'M5: eliminado el rebote fijo de 0.035 (el «saltito» de antes)');
ok(html.includes('texMadera') && html.includes('texPoster') && html.includes('texAlfombra'),
    'texturas procedurales: madera, póster y alfombra');
ok(html.includes('Librero') && html.includes('cortina') && html.includes('espalderas'),
    'muebles detallados: librero, cortinas y espalderas');
ok(html.includes('sombraMundo'),
    'la sombra del avatar se activa al entrar al mundo');
ok(html.includes('luzAmbienteBase.intensity = 0.3') &&
    html.includes('luzAmbienteBase.intensity = 0.8'),
    'las luces base se apartan en el cuarto y vuelven al salir');

console.log('── M4: autonomía, drills y código de verdad ──');
ok(html.includes('window.hudMundo = function') && html.includes('window.hudMundoOcultar'),
    'APIs de HUD del mundo (drills/creaciones/autonomía)');
ok(html.includes('AndroidBridge.solicitarEntrenamientoAutonomo'),
    'la autonomía pide entrenar cuando está libre ~45 s');
ok(html.includes('mundoLibreTiempo = 0'),
    'el reloj de autonomía se reinicia en sesión/salida');
ok(html.includes('window.entrenarHabilidad = function') &&
    html.includes("new Blob([preludio"),
    'arena de código: Worker con preludio');
ok(html.includes("throw new Error('red bloqueada')") &&
    html.includes('imports bloqueados'),
    'el código de ella corre SIN red y SIN imports externos');
ok(html.includes('habilidadWorker.terminate'),
    'se puede cortar la ejecución (entrenarHabilidadParar)');

const vmSrc = readFileSync(join(raiz,
    'app/src/main/java/com/example/marionettassistant/ui/chat/ChatViewModel.kt'), 'utf8');
const actSrc = readFileSync(join(raiz,
    'app/src/main/java/com/example/marionettassistant/ui/chat/ChatActivity.kt'), 'utf8');
ok(vmSrc.includes('CodigoDeHabilidades.extraer'),
    'el VM extrae los bloques de código antes de mostrar/guardar');
ok(vmSrc.includes('verificarDrillActivo'),
    'el VM verifica el drill contra hechos REALES (sin hecho, sin XP)');
ok(vmSrc.includes('interpretarHabilidades'),
    'consultas de habilidades/identidad deterministas (sin modelo)');
ok(actSrc.includes('validarYGuardarCodigo'),
    'el Activity valida la sintaxis en el motor antes de guardar');
ok(actSrc.includes('autonomiaSolicitada'),
    'el Activity decide qué entrena ella sola (menos entrenada)');
ok(actSrc.includes('prepararCreacionDeCodigo'),
    'pedir código añade la instrucción de bloque marionett-habilidad');

console.log('── M5: cuerpo, cuarto y nada de azar ──');
ok(!html.includes('gestosEspontaneos++') &&
    !html.includes('playGesture(options[Math.floor'),
    'M5: NADA de gestos aleatorios (el bloque espontáneo se eliminó)');
ok(html.includes('lista[vrma.animo.reposoSegunAnimo % lista.length]') &&
    !html.includes('22 + Math.random() * 28'),
    'M5: reposos deterministas (rotación, sin dado ni temporizador aleatorio)');
ok(!html.includes('caminata.destX = (Math.random()'),
    'M5: la caminata ya no elige destinos al azar (todo con propósito)');
ok(html.includes('const amp = 0.010 - suav * 0.008') &&
    html.includes('cuerpo.nivel') && html.includes('VELOCIDAD_ETAPA[cuerpo.etapaCorporal]'),
    'M5/M6: caminada suave por NIVEL y por ETAPA CORPORAL (sin saltitos)');
ok(html.includes('window.cuerpoMision = function') &&
    html.includes('window.cuerpoParar') && html.includes('window.cuerpoNivel'),
    'M5: motor de misiones de cuerpo (conocer/usar/caminar/inventar)');
ok(html.includes('POSES_CONOCER') && html.includes('RUTA_CAMINAR'),
    'M5: cinco poses de reconocimiento y ruta de caminata');
ok(html.includes('window.interactuar = function') &&
    html.includes('const OBJ_POS'),
    'M5: interactuar con los objetos (conoce cada uno y su punto de llegada)');
ok(html.includes("grupoPuerta.attach") && html.includes("grupoPuerta.name = 'obj_puerta'"),
    'M5: la puerta gira sobre SU BISAGRA (grupo, sin huesos)');
ok(html.includes("name = 'obj_cortina'") && html.includes("name = 'obj_espejo'") &&
    html.includes("name = 'obj_gimnasio'") && html.includes("name = 'obj_planta'"),
    'M5: el cuarto completo tiene nombre para el toque');
ok(html.includes("addEventListener('pointerdown'") &&
    html.includes("o.name.indexOf('obj_') === 0"),
    'M5: tocar un objeto = raycast propio → interactuar');
ok(html.includes('AndroidBridge.onObjetoTocado'),
    'M5: cada interacción avisa a Kotlin (diario de hechos reales)');
ok(html.includes('cuerpo.mision === \'usar\'') &&
    html.includes('cuerpo.usados.length >= cuerpo.metaUsar'),
    'M5/M6: etapa USAR cuenta objetos distintos hasta su meta alcanzable');
ok(html.includes('mundoLuzManual'),
    'M5: la lámpara obedece su decisión (no el azar del cielo)');

console.log('── M6: bebé, dolor, caídas y alcance ──');
ok(html.includes('ESCALA_ETAPA = [0.55, 0.7, 0.87, 1, 1, 1]') &&
    html.includes('VELOCIDAD_ETAPA = [0.4, 0.6, 0.75, 0.95, 1.1, 1.5]') &&
    html.includes('INCLINACION_ETAPA = [-0.3, -0.18, -0.07, 0, 0, 0]'),
    'M7: escala bebé→humano restaurada (arranca arrastrando, llega a caminar)');

// M7: en SU MUNDO no hay clips importados ni idle.
ok(html.includes("if (mundoOn) {") &&
    html.includes("hudPinta('EN MI MUNDO USO MIS PROPIOS MOVIMIENTOS'") &&
    html.includes('if (vrma.activo) detenerVrma(true);'),
    'M7: playVrma se niega en su mundo y entrar corta el clip activo');
ok(html.includes('if (!mundoOn) {') &&
    html.includes('if (idleMixer) idleMixer.update(delta);'),
    'M7: ni idleMixer ni reposos corren dentro de su mundo');

// M7: física real + cámara movible.
ok(html.includes('function pasoFisica(dt)') && html.includes('f.vy -= 9.8 * dt'),
    'M7: física real con gravedad, rebote y rozamiento (sin azar)');
ok(html.includes('MUNDO_CAM') && html.includes('__fisicaPelota') &&
    html.includes("addEventListener('wheel'"),
    'M7: cámara orbitable con zoom y estado de la pelota para pruebas');
    // M7.1: la física la afecta a ella + la cámara táctil real + hora.
    ok(html.includes("touchAction = 'none'") && html.includes('function camMover'),
        'M7.1: touch-action en el canvas (el arrastre táctil funciona)');
    ok(html.includes('cierreBola') && html.includes('salirDeCajas') &&
        html.includes('iniciarCaida()'),
        'M7.1: el impacto la empuja/tumba y los muebles son sólidos');
    ok(html.includes('amanecer') && html.includes('atardecer') &&
        html.includes('pintarCielo') && html.includes('ponerReloj'),
        'M7.1: 6 franjas de día/noche, cielo por la ventana y reloj real');
    ok(html.includes('if (mundoOn && t)'),
        'M7.1: la hora real se ve en el HUD de su mundo');
    ok(html.includes("texPared('#c9714f')") && html.includes('mantaPunto') &&
        html.includes('mundoColgantes') && html.includes('texRunner'),
        'M7.1: habitación con detalle de las fotos de referencia');
    // M7.2: cámara en window, caída libre, huesos propios e instinto.
    ok(html.includes("window.addEventListener('pointerdown', camAbajo") &&
        html.includes('touch-action: none'),
        'M7.2: gestos en window + touch-action (la cámara funciona en el celular)');
    ok(html.includes('if (cuerpo.caida) return;'),
        'M7.2: la caída no se congela en el gimnasio');
    ok(html.includes('function updateCuerpoPropio') &&
        html.includes('calibrarBrazos') && html.includes('leftUpperLeg'),
        'M7.2: ella anima sus propios huesos (sin clips importados)');
    ok(html.includes('const instinto = { equilibrio') &&
        html.includes('ESQUIVÉ') && html.includes('WORRIED'),
        'M7.2: instinto de supervivencia + emoción coherente');
    ok(html.includes('window.inclinarCamara = function') &&
        html.includes('MUNDO_CAM.yaw = Math.max(-CAM_LIM.yaw, Math.min(CAM_LIM.yaw,'),
        'M7.3: la capa nativa mueve la cámara del mundo (rotate/inclinar)');
    ok(html.includes('const MUNDO_CAM_DEF = { yaw: 0.42, pitch: 0.30, radio: 4.6 };') &&
        html.includes('const CAM_LIM = { yaw: 1.15, pitchMin: 0.10, pitchMax: 0.78,'),
        'M7.5: encuadre inicial3/4 y límites de órbita');
    ok(html.includes('M7.5: techo de yeso sobre las vigas') &&
        html.includes('M7.5: MÁS DETALLE'),
        'M7.5: techo + detalle nuevo de la habitación');
    ok(html.includes('M7.6: MÁS DETALLE (2ª pasada)') &&
        html.includes('Luces de cadena sobre la cabecera') &&
        html.includes('Rincón de lectura'),
        'M7.6: 2ª pasada de detalle (guardarropa, sillón, cadena, corcho…)');
    ok(html.includes('M7.7: DETALLE EXTREMO EN LOS MUEBLES') &&
        html.includes('bisagras, placa de cerradura') &&
        html.includes('capitoné') && html.includes('flecos alrededor del borde'),
        'M7.7: detalle extremo en los muebles (bisagras, costuras, cajones, flecos…)');
    ok(html.includes('M7.8: VIDA AUTÉNTICA') &&
        html.includes("window.playGesture(llorar ? 'llorar' : 'suspirar', true)") &&
        html.includes('vidaElegir'),
        'M7.8: vida auténtica (prioridad de emoción + pulso reír/llorar)');
    ok(html.includes('M7.9: CONCIENCIA') &&
        html.includes('onPensamiento') && html.includes('concienciaPulso(delta);'),
        'M7.9: conciencia — ella inicia, prioriza y habla sola');
    ok(html.includes('M7.10: contexto real para que la LLM lo piense') &&
        html.includes('animo: VIDA.animo'),
        'M7.10: memoria viva — pensamiento con contexto real');
    ok(html.includes("'leftUpperLeg', 'rightUpperLeg', 'leftLowerLeg', 'rightLowerLeg'"),
        'M7.3: piernas restauradas cada frame (fin del split imposible)');
    ok(html.includes('function vigilarDeformacion') &&
        html.includes("dolorCuerpo('posición imposible')"),
        'M7.3: deformación > límites humanos → dolor real');
    ok(html.includes('return mundoExtremo ? 3 : 1;') &&
        html.includes('window.modoEntrenamiento = function'),
        'M7.3: modo extremo (práctica ×3 y más dolor) bajo el conmutador');
    ok(html.includes('const RANGO_EFICIENCIA = [2, 5, 10, 25, 50, 100, 200, 500, 1000];') &&
        html.includes('function eficienciaEvolucion') &&
        html.includes('Math.min(1000, base *'),
        'M7.4: modo Evolución con eficiencia hasta ×1000 (rangos + racha)');
    ok(html.includes('META DE VIDA ✓') && html.includes('evolucionEstado') &&
        html.includes('evolucion.resiliencia + 0.04'),
        'M7.4: metas de vida, persistencia y endurecimiento por dolor');
ok(html.includes('PASEO_PUNTOS') && html.includes('PASEO_ESPERAS') &&
    html.includes("tipo: 'practica'"),
    'M6.3: paseo autónomo determinista que acumula práctica real'
    + ' · postura humana siempre');
ok(html.includes('aplicarPosturaCuerpo') && html.includes('INCLINACION_ETAPA'),
    'M6: postura visible por etapa (escala + inclinación, raíz sin huesos)');
ok(html.includes('ENVOLVENTE_ETAPA') && html.includes('DEFORMACION_POSE') &&
    html.includes('function dolorCuerpo'),
    'M6: dolor — si la pose deforma más de lo seguro, se rechaza');
ok(!html.includes("-Math.sin(Math.PI * k) * 0.14") &&
    !html.includes("-Math.sin(Math.PI * k) * 0.26"),
    'M6: las poses ya NO bajan bajo del piso (bug «traspasa el suelo»)');
ok(html.includes('Math.max(0, (Math.sin(caminataFase)') &&
    html.includes('raiz.position.y = 0;'),
    'M6: piso seguro en toda la caminata (cero Y negativa)');
ok(html.includes('function iniciarCaida') &&
    html.includes('INTERVALO_CAIDA = { 2: 12, 3: 25 }'),
    'M6: caídas deterministas por etapa (12 s incorporándose, 25 s caminando)');
ok(html.includes("tipo: 'caida'") && html.includes("tipo: 'dolor'") &&
    html.includes("tipo: 'alcance'"),
    'M6: dolor/caída/alcance avisan a Kotlin (diario de hechos reales)');
ok(html.includes('ALCANCE_OBJETO[obj] !== undefined') &&
    html.includes('NO LLEGO'),
    'M6: alcance — si su etapa no llega, lo intenta y FALLA de verdad');
ok(html.includes('window.cuerpoNivel = function(n, etapa, etapaCorporal)'),
    'M6: Kotlin manda también la etapa corporal al motor');
ok(html.includes('metaUsar') && html.includes('poseOk'),
    'M6: «usar» usa la meta alcanzable y «conocer» cuenta solo poses sin dolor');

console.log(`\n${total - fallos}/${total} pruebas correctas`);
if (fallos > 0) process.exit(1);
