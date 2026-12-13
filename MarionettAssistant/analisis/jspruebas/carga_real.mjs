// Carga REAL de la página en Node (sin navegador): ejecuta el módulo de
// AvatarWebView.html con un renderer stub, carga el VRM de verdad, bombea
// fotogramas y reproduce la secuencia de arranque de Kotlin. Cualquier
// error de ventana ('motor'/'promesa') se reporta — así cazamos el
// «Uncaught TypeError: Can…» que ve el usuario al iniciar.
// Corre con: node analisis/jspruebas/carga_real.mjs
import { readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const assets = join(raiz, 'app/src/main/assets');
const html = readFileSync(join(assets, 'AvatarWebView.html'), 'utf8');
const m = html.match(/<script type="module">([\s\S]*?)<\/script>/);
if (!m) { console.error('FALLO: sin <script type="module">'); process.exit(1); }

// ── Errores capturados ──────────────────────────────────────────────
const errores = [];
const origError = console.error;
console.error = (...a) => { origError('[console.error]', ...a); };
function registrar(origen, msg, stack) {
    errores.push({ origen, msg: String(msg), stack: String(stack || '') });
    origError(`\n!! [${origen}] ${msg}`);
    if (stack) origError(String(stack).split('\n').slice(0, 6).join('\n'));
}
process.on('uncaughtException', e => registrar('uncaughtException', e.message, e.stack));
process.on('unhandledRejection', e => registrar('unhandledRejection', e && e.message || e, e && e.stack));

// ── Globals de navegador ────────────────────────────────────────────
const rafq = [];
const listeners = {};
globalThis.window = globalThis;
globalThis.self = globalThis;
globalThis.innerWidth = 1080;
globalThis.innerHeight = 1920;
globalThis.devicePixelRatio = 2;
globalThis.requestAnimationFrame = fn => { rafq.push(fn); return rafq.length; };
globalThis.cancelAnimationFrame = () => {};
if (!globalThis.addEventListener) {
    globalThis.addEventListener = (t, fn) => { (listeners[t] ||= []).push(fn); };
    globalThis.removeEventListener = () => {};
}
// Ventana 'error' → igual que el motor avisaría a Kotlin.
(globalThis.addEventListener('error', ev => {
    registrar('motor', ev && ev.message || 'error desconocido', ev && ev.error && ev.error.stack);
}));
(globalThis.addEventListener('unhandledrejection', ev => {
    const r = ev && ev.reason;
    registrar('promesa', r && r.message || String(r), r && r.stack);
}));

function crearEl(id) {
    const handlers = {};
    const el = {
        id, style: {}, clientWidth: 1080, clientHeight: 1920, width: 1080, height: 1920,
        children: [], innerHTML: '', textContent: '',
        appendChild(c) { this.children.push(c); return c; },
        removeChild() {}, setAttribute() {}, getAttribute() { return null; },
        addEventListener(t, fn) { (handlers[t] ||= []).push(fn); },
        removeEventListener() {},
        classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
        getContext(t) {
            if (t === '2d') {
                const grad = { addColorStop() {} };
                const base = {
                    fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1,
                    font: '', textAlign: '', textBaseline: '',
                    createLinearGradient: () => grad, createRadialGradient: () => grad,
                    createPattern: () => null,
                    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
                    putImageData() {},
                    measureText: () => ({ width: 0 }),
                };
                return new Proxy(base, {
                    get(o, k) { if (k in o) return o[k]; return (o[k] = function () {}); },
                    set(o, k, v) { o[k] = v; return true; },
                });
            }
            return null;
        },
        focus() {}, blur() {},
    };
    Object.defineProperty(el, 'src', {
        set(v) { el._src = v; queueMicrotask(() => (handlers.load || []).forEach(f => f({}))); },
        get() { return el._src; },
    });
    return el;
}
const docHandlers = {};
globalThis.document = {
    getElementById: id => crearEl(id),
    createElement: t => crearEl(t),
    createElementNS: (ns, t) => crearEl(t),
    addEventListener(t, fn) { (docHandlers[t] ||= []).push(fn); },
    removeEventListener() {},
    body: crearEl('body'),
    head: crearEl('head'),
    documentElement: crearEl('html'),
    visibilityState: 'visible',
    hidden: false,
    querySelector: () => null,
    querySelectorAll: () => [],
};
Object.defineProperty(globalThis, 'navigator', {
    value: { userAgent: 'node-carga-real', hardwareConcurrency: 4, language: 'es' },
    configurable: true,
});
globalThis.location = { href: 'https://app.local/', search: '', hash: '' };
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.ProgressEvent = class ProgressEvent {
    constructor(type, init = {}) { this.type = type; Object.assign(this, init); }
};
globalThis.HTMLCanvasElement = function () {};
globalThis.Image = function () { return crearEl('img'); };
globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });

// Request/Response relativos → archivo real en assets.
const BASE = 'https://assets.local/';
const RealRequest = globalThis.Request;
globalThis.Request = class extends RealRequest {
    constructor(input, init) {
        const s = typeof input === 'string'
            ? (input.startsWith('.') || input.startsWith('/') ? BASE + input.replace(/^\.\//, '') : input)
            : input;
        super(s, init);
    }
};
const RealResponse = globalThis.Response;
globalThis.fetch = async (input) => {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    const rel = url.replace(BASE, '').replace(/^\//, '');
    const ruta = join(assets, rel);
    if (existsSync(ruta)) {
        const buf = readFileSync(ruta);
        return new RealResponse(new Uint8Array(buf), { status: 200 });
    }
    return new RealResponse(new Uint8Array(0), { status: 404 });
};

// AndroidBridge registrador.
const eventos = [];
const nombres = ['onAvatarError', 'onAvatarLoaded', 'onClipsMedidos', 'onCuerpoEvento',
    'onDiagnostico', 'onEngineReady', 'onFoto', 'onHabilidadEvento', 'onLoadProgress',
    'onMisionCumplida', 'onObjetoTocado', 'onRutinaPaso', 'onRutinaTerminada',
    'onVrmaError', 'onVrmaStarted', 'solicitarEntrenamientoAutonomo',
    'onPensamiento'];
const bridge = {};
for (const n of nombres) bridge[n] = (...a) => { eventos.push({ n, a }); };
globalThis.AndroidBridge = bridge;

// ── Renderer stub (sin WebGL) ┐──────────────────────────────────────
const stubRenderer = `
function __crearRendererStub() {
    const canvas = document.createElement('canvas');
    const base = {
        domElement: canvas,
        shadowMap: { enabled: false, type: 0 },
        info: { render: { calls: 0, triangles: 0 }, memory: { geometries: 0, textures: 0 } },
        capabilities: { isWebGL2: true, maxTextureSize: 4096, maxAnisotropy: 1,
            precision: 'highp', vertexTextures: true },
        outputColorSpace: 'srgb',
        setClearColor() {}, setSize() {}, setPixelRatio() {}, render() {}, compile() {},
        dispose() {}, setAnimationLoop() {}, getContext() { return null; },
        forceContextLoss() {},
    };
    return new Proxy(base, {
        get(t, p) { if (p in t) return t[p]; return (t[p] = function () {}); },
        set(t, p, v) { t[p] = v; return true; },
    });
}
`;
let cuerpo = m[1];
const anclaRenderer = 'const renderer  = new THREE.WebGLRenderer({ antialias:true, alpha:true });';
if (!cuerpo.includes(anclaRenderer)) { console.error('FALLO: ancla renderer'); process.exit(1); }
cuerpo = stubRenderer + cuerpo.replace(anclaRenderer, 'const renderer  = __crearRendererStub();');

// Reloj falso: permite simular ~90 s de paseo autónomo en milisegundos
// reales. Si el runtime no deja parchear performance.now, la fase de paseo
// se salta (el resto de la batería sigue valiendo).
let relojFalso = null;
try {
    const realNow = performance.now.bind(performance);
    let t = 0;
    relojFalso = { avanzar(ms) { t += ms; }, real: realNow };
    Object.defineProperty(performance, 'now', { value: () => t, configurable: true });
} catch (_) { relojFalso = null; }

const tmp = join(assets, '__carga_tmp.mjs');
writeFileSync(tmp, cuerpo);

async function pump(n, ms) {
    for (let i = 0; i < n; i++) {
        if (relojFalso) relojFalso.avanzar(100); // 100 ms simulados por frame
        const fns = rafq.splice(0, rafq.length);
        for (const f of fns) {
            try { f(performance.now()); }
            catch (e) { registrar('rAF', e.message, e.stack); }
        }
        await new Promise(r => setTimeout(r, ms));
    }
}

let fallo = 0;
function ok(cond, nombre) {
    if (cond) console.log(`  ok  ${nombre}`);
    else { fallo += 1; console.error(`  FALLO  ${nombre}`); }
}

try {
    await import(pathToFileURL(tmp).href);
    console.log('ok módulo ejecutado (carga superior)');
    console.log('  typeof window.entrenarHabilidadParar =', typeof window.entrenarHabilidadParar);
    console.log('  typeof window.entrenar =', typeof window.entrenar);
    console.log('  typeof window.entrenarHabilidad =', typeof window.entrenarHabilidad);
    console.log('  typeof window.cuerpoMision =', typeof window.cuerpoMision);
    ok(errores.length === 0, `sin errores durante la carga superior (${errores.length})`);

    // Esperar el VRM (fetch + parse) bombeando timers.
    let cargado = false;
    for (let i = 0; i < 300 && !cargado; i++) {
        await pump(2, 15);
        cargado = eventos.some(e => e.n === 'onAvatarLoaded');
        const errVrm = eventos.find(e => e.n === 'onAvatarError');
        if (errVrm) { registrar('VRM', errVrm.a[0]); break; }
    }
    ok(cargado, 'VRM cargado (onAvatarLoaded)');
    ok(!eventos.some(e => e.n === 'onAvatarError'), 'sin onAvatarError');

    // ── Secuencia de arranque de Kotlin (lo que pasa tras «Avatar listo») ──
    const pasos = [
        ['setEmotion', () => window.setEmotion && window.setEmotion('happy')],
        ['setAnimo', () => window.setAnimo && window.setAnimo(0.6, true)],
        ['setSpeaking(false)', () => window.setSpeaking && window.setSpeaking(false)],
        ['cuerpoNivel', () => window.cuerpoNivel && window.cuerpoNivel(5, 1, 3)],
        ['getMundoState', () => window.getMundoState && window.getMundoState()],
        ['cuerpoParar', () => window.cuerpoParar && window.cuerpoParar()],
        ['cuerpoMision (entra al mundo)', () => window.cuerpoMision && window.cuerpoMision('caminar', null)],
        ['setMundo(true)', () => window.setMundo && window.setMundo(true)],
        ['getMundoState (mundo)', () => window.getMundoState && window.getMundoState()],
        // M7: en su mundo NO acepta animaciones importadas.
        ['playVrma rechazado en su mundo', async () => {
            const r = await window.playVrma('fake://importada.vrma', 'importada');
            if (r !== false)
                throw new Error('playVrma debió rechazar en su mundo (vino ' + r + ')');
        }],
        ['interactuar', () => window.interactuar && window.interactuar('reloj', 'mirar')],
        ['setMundo(false)', () => window.setMundo && window.setMundo(false)],
        ['cuerpoNivel etapa 0', () => window.cuerpoNivel && window.cuerpoNivel(1, 0, 0)],
        ['cuerpoMision otra vez', () => window.cuerpoMision && window.cuerpoMision('sentarse', null)],
        ['cuerpoParar final', () => window.cuerpoParar && window.cuerpoParar()],
        // M4 revivido: estas funciones estaban muertas tras el return de
        // getMundoState (regresión M2) — si vuelven a morir, este paso falla.
        ['typeof entrenar', () => {
            if (typeof window.entrenar !== 'function')
                throw new TypeError('window.entrenar no está definida (bloque M4 muerto)');
        }],
        ['entrenar saltos', () => window.entrenar('saltos', 3)],
        ['hudMundo', () => window.hudMundo('PRUEBA', true)],
        ['entrenarParar', () => window.entrenarParar()],
        ['entrenarHabilidadParar', () => window.entrenarHabilidadParar()],
        ['salida limpia', () => window.setMundo(false)],
    ];
    for (const [nombre, fn] of pasos) {
        const antes = errores.length;
        try { await fn(); } catch (e) { registrar('paso:' + nombre, e.message, e.stack); }
        await pump(6, 10);
        const nuevos = errores.length - antes;
        ok(nuevos === 0, `paso «${nombre}» sin errores${nuevos ? ` (+${nuevos})` : ''}`);
    }

    // Eventos de cuerpo emitidos (dolor/caída/sincronizar…).
    const cuerpoEv = eventos.filter(e => e.n === 'onCuerpoEvento');
    console.log(`  · eventos onCuerpoEvento: ${cuerpoEv.length} → ` +
        cuerpoEv.map(e => e.a[0]).join(' | ').slice(0, 300));

    // ── Fase M6.3: PASEO AUTÓNOMO (tiempo simulado) ──────────────────
    if (relojFalso) {
        const antes = eventos.filter(e => e.n === 'onCuerpoEvento').length;
        window.setMundo(true);
        // M7.4: el paseo corre en MODO EVOLUCIÓN — debe ganar rango y metas.
        if (window.modoEntrenamiento) window.modoEntrenamiento('evolucion');
        // M7.5: la órbita arranca en su encuadre nuevo3/4 (antes del
        // primer arrastre de las pruebas).
        if (window.__camOrbit) {
            const def = window.__camOrbit();
            ok(Math.abs(def.yaw - 0.42) < 0.01 && Math.abs(def.pitch - 0.30) < 0.01 &&
               Math.abs(def.radio - 4.6) < 0.01,
               `encuadre inicial3/4 (yaw=${def.yaw.toFixed(2)} pitch=${def.pitch.toFixed(2)} radio=${def.radio.toFixed(2)})`);
        }
        await pump(900, 1); // ~90 s simulados: espera → camina → espera → …
        const practicas = eventos.filter(e =>
            e.n === 'onCuerpoEvento' && String(e.a[0]).includes('"practica"'));
        ok(practicas.length >= 1,
            `paseo autónomo acumula práctica real (${practicas.length} trozo/s)`);
        const sinc = eventos.filter(e =>
            e.n === 'onCuerpoEvento' && String(e.a[0]).includes('"sincronizar"')).length;
        ok(sinc > antes - 1, 'setMundo(true) pide sincronización');
        if (window.getMundoState) {
            const ev = window.getMundoState().evolucion;
            ok(!!ev && ev.practicaBruta >= 60,
               `evolución acumula práctica bruta (${ev ? ev.practicaBruta : '?'} s)`);
            ok(!!ev && ev.rango >= 2 && ev.eficiencia >= 10,
               `el rango sube con la práctica (rango ${ev ? ev.rango : '?'} → ×${ev ? ev.eficiencia : '?'})`);
            ok(!!ev && ev.metasCumplidas >= 1,
               `meta de vida cumplida en el paseo (${ev ? ev.metasCumplidas : '?'} de 3)`);
        }

        // M7: física real — cae, se asienta en el suelo y rebota en la pared.
        if (typeof window.__fisicaPoner === 'function') {
            window.__fisicaPoner(0, 2.5, 0, 0, 0, 0);
            await pump(6, 10);
            let p = window.__fisicaPelota();
            ok(!!p && p.y < 2.5, `la pelota cae con gravedad (y=${p && p.y.toFixed(3)})`);
            await pump(24, 10);
            p = window.__fisicaPelota();
            ok(!!p && Math.abs(p.y - 0.13) < 0.06 && Math.abs(p.vy) < 0.9,
               `la pelota se asienta en el suelo (y=${p && p.y.toFixed(3)} vy=${p && p.vy.toFixed(3)})`);
            window.__fisicaPoner(3.6, 0.13, 0, 0, 0, 0);
            await pump(6, 10);
            p = window.__fisicaPelota();
            ok(!!p && p.x <= 3.3,
               `la pelota rebota contra la pared (x=${p && p.x.toFixed(3)})`);

            // M7.1: los muebles son sólidos (no atraviesa la cama).
            window.__fisicaPoner(1.8, 0.13, -1.4, 2.5, 0, 0);
            await pump(3, 10);
            let pe = window.__fisicaEstado();
            const enCama = pe.pelota.x > 0.93 && pe.pelota.x < 2.77 &&
                pe.pelota.z > -1.97 && pe.pelota.z < -0.93;
            ok(!enCama, `la pelota NO atraviesa la cama (x=${pe.pelota.x.toFixed(2)}, z=${pe.pelota.z.toFixed(2)})`);

            // M7.2: el instinto REACCIONA (esquiva o empuje) al impacto.
            const antes = window.__fisicaEstado();
            if (antes.raiz && antes.pelota) {
                window.__fisicaPoner(antes.raiz.x, 0.13, antes.raiz.z + 0.5, 0, 0, -5);
                await pump(8, 10);
                const ins0 = window.__instinto();
                const antes2 = ins0.reacciones; // leer antes no era fiable: el
                // golpe ya pudo reaccionar en frames previos del mismo ensayo.
                ok(antes2 >= 1,
                   `su instinto reacciona al impacto (reacciones=${antes2}, esquivas=${ins0.esquivas})`);
            }
        }

        // M7.2: la caída NUNCA se congela ni en el gimnasio (bug reportado:
        // «se tropezó y no se volvió a levantar»).
        if (window.__instintoPoner) {
            window.__instintoPoner(0, 5); // sin equilibrio y sin energía: cae
            window.entrenar('saltos', 3);
            await pump(4, 10);
            const antesCa = window.getMundoState();
            if (antesCa.pos) {
                window.__fisicaPoner(antesCa.pos.x, 0.13, antesCa.pos.z + 0.5, 0, 0, -5);
                await pump(6, 10);
                const cayo = window.getMundoState();
                ok(cayo.cuerpo.cayendo === true,
                   `un golpe fuerte la tumba (equilibrio agotado)`);
                await pump(45, 10); // > 2.2 s de recuperación
                const levanto = window.getMundoState();
                ok(levanto.cuerpo.cayendo === false,
                   `se levanta sola incluso en pleno gimnasio (cayendo=${levanto.cuerpo.cayendo})`);
                ok(levanto.gimFase !== 'reposo',
                   `la misión del gimnasio sigue viva (${levanto.gimFase})`);
            }
        }

        // M7.1: la cámara SÍ se mueve — gestos reales sobre el canvas.
        if (window.__camSim && window.__camOrbit) {
            const a0 = window.__camOrbit();
            window.__camSim.abajo({ pointerId: 9, clientX: 100, clientY: 100 });
            window.__camSim.mover({ pointerId: 9, clientX: 170, clientY: 130 });
            window.__camSim.arriba({ pointerId: 9, clientX: 170, clientY: 130 });
            const a1 = window.__camOrbit();
            ok(Math.abs(a1.yaw - a0.yaw) > 0.01 && Math.abs(a1.pitch - a0.pitch) > 0.001,
               `el arrastre orbita la cámara (yaw ${a0.yaw.toFixed(3)}→${a1.yaw.toFixed(3)})`);
            window.__camSim.rueda({ deltaY: 250, preventDefault() {} });
            const a2 = window.__camOrbit();
            ok(Math.abs(a2.radio - a1.radio) > 0.01,
               `la rueda hace zoom (radio ${a1.radio.toFixed(2)}→${a2.radio.toFixed(2)})`);
        }

        // M7.3: la capa NATIVA es la que manda en el celular — mismos
        // comandos que llama ChatActivity (rotateBy/zoom/inclinar).
        if (window.rotateAvatarBy && window.__camOrbit) {
            const n0 = window.__camOrbit();
            window.rotateAvatarBy(0.3);
            const n1 = window.__camOrbit();
            ok(Math.abs(n1.yaw - n0.yaw) > 0.01,
               `rotateAvatarBy orbita en el mundo (yaw ${n0.yaw.toFixed(3)}→${n1.yaw.toFixed(3)})`);
            window.inclinarCamara(0.1);
            ok(Math.abs(window.__camOrbit().pitch - n1.pitch) > 0.001,
               'inclinarCamara cambia el pitch (eje vertical nativo)');
            const rBase = window.__camOrbit().radio;
            window.zoomAvatarBy(1.05);
            ok(window.__camOrbit().radio < rBase,
               `zoomAvatarBy acerca (radio ${rBase.toFixed(2)}→${window.__camOrbit().radio.toFixed(2)})`);
        }

        // M7.3: modo extremo — conmutable y visible en el estado.
        if (window.modoExtremo) {
            ok(window.modoExtremo(true) === true && window.getMundoState().extremo === true,
               'modo extremo activado y reflejado en getMundoState');
            ok(window.modoExtremo(false) === false && window.getMundoState().extremo === false,
               'se vuelve al modo normal');
        }

        // M7.3: una deformación imposible le DUELE (no la tolera).
        if (window.__forzarDeformacion) {
            const def = window.__forzarDeformacion('leftLowerLeg', 3.0);
            ok(!!def && def.grados > 90,
               `deformación imposible detectada y reaccionada (${def ? def.grados + '° en ' + def.hueso : 'nada'})`);
        }

        // M7.4: en Evolución el dolor la endurece (resiliencia) y el
        // conmutador de 3 modos funciona de punta a punta.
        if (window.modoEntrenamiento && window.__forzarDeformacion) {
            ok(window.modoEntrenamiento('evolucion') === 'evolucion' &&
               window.getMundoState().modo === 'evolucion' &&
               window.getMundoState().extremo === false,
               'modo Evolución activo y distinto de extremo');
            window.__forzarDeformacion('leftLowerLeg', 3.0);
            const ev2 = window.getMundoState().evolucion;
            ok(ev2.dolores >= 1 && ev2.resiliencia > 0,
               `el dolor la endurece (dolores=${ev2.dolores}, resiliencia=${ev2.resiliencia})`);
            ok(window.modoEntrenamiento('normal') === 'normal' &&
               window.getMundoState().modo === 'normal',
               'se vuelve al modo normal');
        }

        // M7.2: usa los HUESOS — brazos abajo (nada de pose T) y piernas
        // al caminar (no se arrastra).
        if (window.__poseEstado) {
            const po = window.__poseEstado();
            ok(po.brazosAbajo === true,
               `brazos ABAJO en su mundo (pose natural, calib ${po.calibL}/${po.calibR})`);
            const po2 = window.__poseEstado();
            ok(po2.piernasVistas === true,
               'caminata con PIERNAS (no se arrastra el cuerpo)');
        }

        // M7.1: hay una franja de día/noche activa con la hora real.
        const est = window.getMundoState();
        ok(['madrugada', 'amanecer', 'manana', 'tarde', 'atardecer', 'noche']
            .includes(est.franja),
           `franja de día/noche activa: ${est.franja}`);

        // ── M7.5: la caída NO mata la misión «caminar» ────────────────
        // Bug reportado: «se cae y se levanta pero ya no se mueve».
        // Raíz: iniciarCaida tiraba `alLlegar` y ponía 'quieta'; la misión
        // caminar avanza por callbacks de llegada → nadie reanudaba el
        // tramo y el paseo está bloqueado mientras hay misión. Para siempre.
        if (window.cuerpoMision && window.__instintoPoner) {
            window.cuerpoMision('caminar', null);
            await pump(30, 1); // 3 s: el primer tramo debe estar en marcha
            const m0 = window.getMundoState();
            ok(m0.cuerpo.mision === 'caminar' &&
               ['gira', 'camina'].includes(m0.estado),
               `misión caminar en marcha antes de la caída (estado=${m0.estado})`);
            window.__instintoPoner(0, 5); // sin equilibrio: el golpe tumba
            window.__fisicaPoner(m0.pos.x, 0.13, m0.pos.z + 0.5, 0, 0, -5);
            await pump(10, 1);
            const c0 = window.getMundoState();
            ok(c0.cuerpo.cayendo === true,
               `la tumba de verdad (cayendo=${c0.cuerpo.cayendo})`);
            await pump(30, 1); // > 2.2 s: se levanta
            const m1 = window.getMundoState();
            ok(m1.cuerpo.cayendo === false, 'se levanta sola tras la caída');
            // REANUDACIÓN: el tramo pendiente continúa (antes: se quedaba
            // quieta para siempre con la misión colgada).
            await pump(100, 1); // 10 s
            const m2 = window.getMundoState();
            ok(m2.cuerpo.mision === 'caminar' &&
               ['gira', 'camina'].includes(m2.estado),
               `reanuda el tramo tras levantarse (estado=${m2.estado})`);
            ok(m2.cuerpo.caminando > m1.cuerpo.caminando,
               `el progreso de caminar sigue (${m1.cuerpo.caminando}→${m2.cuerpo.caminando} s)`);
            if (window.cuerpoParar) window.cuerpoParar();
        }

        await window.setMundo(false);
        await pump(10, 1);
    } else {
        console.log('  · (sin reloj falso: fase de paseo omitida)');
    }

    // ── M7.8: prioridad de emoción + vida autónoma (comportamiento real) ──
    try {
        window.setEmotion('ANGRY');
        let ev = window.__vidaEstado();
        ok(ev.actual === 'ANGRY' && ev.explicita > 0,
            'M7.8: la emoción del chat se aplica como explícita');
        window.__vidaInterna('NEUTRAL');
        ev = window.__vidaEstado();
        ok(ev.actual === 'ANGRY',
            `M7.8: la emoción interna NO pisa la explícita (actual=${ev.actual})`);
        ev = window.__vidaAvanzar(30);
        ok(ev.actual === 'NEUTRAL' && ev.explicita === 0,
            `M7.8: al vencer la ventana vuelve a su estado interno (actual=${ev.actual})`);
        window.__vidaPoner('animo', 0.9);
        window.__vidaPoner('gesto', null);
        ev = window.__vidaPulso();
        ok(ev.gesto === 'reir' && ev.actual === 'HAPPY',
            `M7.8: con ánimo alto RÍE sola (gesto=${ev.gesto}, cara=${ev.actual})`);
        window.__vidaPoner('animo', 0.1);
        window.__vidaPoner('ciclos', 2); //3+1 →3%3===0 → llorar
        window.__vidaPoner('gesto', null);
        ev = window.__vidaPulso();
        ok(ev.gesto === 'llorar' && ev.actual === 'WORRIED',
            `M7.8: con ánimo bajo LLORA sola (gesto=${ev.gesto}, cara=${ev.actual})`);
        window.__vidaPoner('gesto', null);
        window.__vidaPoner('animo', 0.5);
        window.__vidaInterna('NEUTRAL');
    } catch (e) {
        registrar('vida', e.message, e.stack);
        fallo += 1;
    }

    // ── M7.9: conciencia — ella INICIA, prioriza y no spamea ─────────
    try {
        const cuantos = () => eventos.filter(e => e.n === 'onPensamiento').length;
        window.__concPoner('ultima', -999);
        window.__concPoner('silencio', 0);
        window.__concPoner('evento', null);
        const c0 = cuantos();
        let ce = window.__concPulso();
        const c1 = cuantos();
        ok(c1 === c0 + 1 && ce.dijo > 0 && ce.tipo !== '',
            `M7.9: ella INICIA un pensamiento sola (tipo=${ce.tipo}, dijo=${ce.dijo})`);
        const pensamiento = eventos.filter(e => e.n === 'onPensamiento').pop();
        let jsonPensamiento = null;
        try { jsonPensamiento = JSON.parse(pensamiento.a[0]); } catch (_) {}
        ok(!!jsonPensamiento && typeof jsonPensamiento.texto === 'string' &&
            jsonPensamiento.texto.length > 5 && !!jsonPensamiento.emocion,
            `M7.9: el pensamiento lleva texto y emoción (${jsonPensamiento ? jsonPensamiento.emocion : '?'})`);
        ok(!!jsonPensamiento && typeof jsonPensamiento.animo === 'number' &&
            typeof jsonPensamiento.franja === 'string' && jsonPensamiento.franja.length > 0,
            `M7.10: el pensamiento lleva contexto real (animo=${jsonPensamiento ? jsonPensamiento.animo.toFixed(2) : '?'}, franja=${jsonPensamiento ? jsonPensamiento.franja : '?'})`);
        ce = window.__concPulso(); // de inmediato: enfriamiento
        const c2 = cuantos();
        ok(c2 === c1,
            `M7.9: enfriamiento — no spamea (emitió ${c2 - c1} en el2.º pulso)`);
        // Evento prioritario: la caída manda sobre el ánimo.
        window.__concPoner('ultima', -999);
        window.__concPoner('silencio', 0);
        window.__concPoner('evento', 'caida');
        window.__concPulso();
        const trasCaida = eventos.filter(e => e.n === 'onPensamiento').pop();
        let tipoCaida = '';
        try { tipoCaida = JSON.parse(trasCaida.a[0]).tipo; } catch (_) {}
        ok(tipoCaida === 'caida',
            `M7.9: la caída dispara su pensamiento prioritario (tipo=${tipoCaida})`);
        // Silencio largo → comentario de que la estás ignorando.
        window.__concPoner('ultima', -999);
        window.__concPoner('silencio', 400);
        window.__concPoner('evento', null);
        window.__concPulso();
        const trasSilencio = eventos.filter(e => e.n === 'onPensamiento').pop();
        let tipoSilencio = '';
        try { tipoSilencio = JSON.parse(trasSilencio.a[0]).tipo; } catch (_) {}
        ok(tipoSilencio === 'silencio',
            `M7.9: si la ignoras, lo nota y comenta (tipo=${tipoSilencio})`);
        window.__concPoner('silencio', 0);
        window.__concPoner('evento', null);
    } catch (e) {
        registrar('conciencia', e.message, e.stack);
        fallo += 1;
    }

    ok(errores.length === 0, `TOTAL: sin errores de ventana (${errores.length})`);
} catch (e) {
    registrar('import', e.message, e.stack);
    fallo += 1;
} finally {
    try { rmSync(tmp, { force: true }); } catch (_) {}
}

console.log(fallo === 0 && errores.length === 0
    ? '\nCarga real: SIN ERRORES'
    : `\nCarga real: ${errores.length} error(es), ${fallo} fallo(s) FALLO`);
process.exit(fallo === 0 && errores.length === 0 ? 0 : 1);
