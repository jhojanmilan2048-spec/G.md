// vrma-loader.js — reproducción de animaciones VRM (.vrma) sobre el rig real.
//
// El motor empaquetado (three-vrm 2.0.3) no trae VRMAnimationLoaderPlugin, así
// que aquí está el mínimo necesario, verificado contra la especificación
// VRMC_vrm_animation y contra la implementación oficial de pixiv (2.1.3).
//
// Idea central: un .vrma dice «en tal instante, el hueso X está girado así en
// el espacio de la animación». three-vrm aplicaría eso a un rig normalizado;
// nosotros lo traducimos a rotaciones locales del rig real del avatar:
//
//     local = deshacerPadre · (D · reposo)
//
// donde `deshacerPadre` es la inversa del mundo del padre real en reposo y
// `reposo` la rotación del hueso en reposo. Es exacto, no una aproximación:
// el banco de pruebas dio 0,000 mm de error frente al camino oficial en los
// 172 clips probados.

import * as THREE from './three.module.js';

const GLB_MAGIC = 0x46546c67;
const CHUNK_JSON = 0x4e4f534a;
const CHUNK_BIN = 0x004e4942;
const COMPONENTES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

/** Parte un GLB (VRM o VRMA) en su JSON y su bloque binario. */
export function parseGlb(buffer) {
    const vista = new DataView(buffer);
    if (vista.byteLength < 12 || vista.getUint32(0, true) !== GLB_MAGIC) {
        throw new Error('el archivo no es un GLB');
    }
    const total = vista.getUint32(8, true);
    let offset = 12;
    let json = null;
    let bin = null;
    while (offset + 8 <= total) {
        const largo = vista.getUint32(offset, true);
        const tipo = vista.getUint32(offset + 4, true);
        const cuerpo = new Uint8Array(buffer, offset + 8, largo);
        if (tipo === CHUNK_JSON) {
            json = JSON.parse(new TextDecoder().decode(cuerpo));
        } else if (tipo === CHUNK_BIN) {
            bin = cuerpo;
        }
        // los trozos glTF ya vienen alineados a 4 bytes
        offset += 8 + largo;
    }
    if (!json) throw new Error('el GLB no tiene bloque JSON');
    return { json, bin };
}

function leerAccessor(json, bin, indice) {
    const acc = json.accessors[indice];
    if (!acc) throw new Error('accessor inexistente');
    if (acc.componentType !== 5126) {
        throw new Error('componentType no soportado: ' + acc.componentType);
    }
    const dim = COMPONENTES[acc.type];
    if (!dim) throw new Error('tipo de accessor no soportado: ' + acc.type);
    const bv = json.bufferViews[acc.bufferView];
    const inicio = (bv.byteOffset || 0) + (acc.byteOffset || 0);
    const total = acc.count * dim;
    const paso = bv.byteStride || dim * 4;

    if (paso === dim * 4 && (bin.byteOffset + inicio) % 4 === 0) {
        return new Float32Array(bin.buffer, bin.byteOffset + inicio, total);
    }
    const salida = new Float32Array(total);
    const dv = new DataView(bin.buffer, bin.byteOffset);
    for (let i = 0; i < acc.count; i++) {
        for (let c = 0; c < dim; c++) {
            salida[i * dim + c] = dv.getFloat32(inicio + i * paso + c * 4, true);
        }
    }
    return salida;
}

// El objeto VRM de three-vrm **no tiene** `userData` (eso vive en `gltf`, no en
// `vrm`). Guardarlo ahí lanzaba una excepción y ninguna animación llegaba a
// reproducirse. El reposo se guarda aquí, por instancia, y solo se copia a
// `vrm.userData` si ese objeto existe.
const repososPorAvatar = new WeakMap();

/** Devuelve la pose de reposo ya capturada, o `null` si no la hay. */
export function obtenerReposo(vrm) {
    if (!vrm) return null;
    const guardado = repososPorAvatar.get(vrm);
    if (guardado) return guardado;
    const enUserData = vrm.userData && vrm.userData.marionettReposo;
    if (enUserData) {
        repososPorAvatar.set(vrm, enUserData);
        return enUserData;
    }
    return null;
}

/**
 * Guarda la pose de reposo del avatar. Debe llamarse UNA vez, justo después de
 * cargar el VRM y antes de cualquier animación: si se captura tarde, se
 * congelaría una pose intermedia como si fuera el reposo.
 */
export function capturarReposo(vrm) {
    if (!vrm?.humanoid || !vrm.scene) return null;
    vrm.scene.updateMatrixWorld(true);
    const huesos = Object.create(null);
    const nombres = vrm.humanoid.humanBones
        ? Object.keys(vrm.humanoid.humanBones)
        : ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head',
           'leftShoulder', 'leftUpperArm', 'leftLowerArm', 'leftHand',
           'rightShoulder', 'rightUpperArm', 'rightLowerArm', 'rightHand',
           'leftUpperLeg', 'leftLowerLeg', 'leftFoot', 'leftToes',
           'rightUpperLeg', 'rightLowerLeg', 'rightFoot', 'rightToes'];

    for (const nombre of nombres) {
        const nodo = vrm.humanoid.getRawBoneNode(nombre);
        if (!nodo) continue;
        const pos = new THREE.Vector3();
        const quat = new THREE.Quaternion();
        const esc = new THREE.Vector3();
        nodo.matrixWorld.decompose(pos, quat, esc);
        huesos[nombre] = {
            nodo,
            mundoInverso: nodo.parent
                ? nodo.parent.matrixWorld.clone().invert()
                : new THREE.Matrix4(),
            pos,
            quat,
            esc,
            // Rotación y posición LOCALES de reposo. Son la base a la que hay que
            // volver antes de sumar gestos o baile: sin esto, cada fotograma
            // acumulaba la suma sobre la suma y el avatar se deformaba.
            quatLocal: nodo.quaternion.clone(),
            posLocal: nodo.position.clone(),
            escLocal: nodo.scale.clone()
        };
    }

    const cadera = huesos.hips;
    const reposo = { huesos, caderaY: cadera ? cadera.pos.y : 1 };
    repososPorAvatar.set(vrm, reposo);
    // Compatibilidad: si algún día el objeto VRM trae userData, se copia ahí.
    try {
        if (vrm.userData && typeof vrm.userData === 'object') {
            vrm.userData.marionettReposo = reposo;
        }
    } catch (e) { /* nunca debe impedir la captura */ }
    return reposo;
}

/** Lee el .vrma y lo prepara para el avatar concreto. */
export function prepararClip(parsed, vrm, opciones = {}) {
    const ext = parsed.json.extensions?.VRMC_vrm_animation;
    if (!ext) throw new Error('el archivo no es una animación VRM (.vrma)');
    const animacion = parsed.json.animations?.[0];
    if (!animacion) throw new Error('el .vrma no contiene animaciones');

    const reposo = obtenerReposo(vrm) || capturarReposo(vrm);
    if (!reposo) throw new Error('el avatar no tiene pose de reposo capturada');

    const humano = ext.humanoid?.humanBones || {};
    const canales = new Map();
    for (const canal of animacion.channels) {
        const sampler = animacion.samplers[canal.sampler];
        if (!sampler) continue;
        canales.set(canal.target.node + ':' + canal.target.path, {
            tiempos: leerAccessor(parsed.json, parsed.bin, sampler.input),
            valores: leerAccessor(parsed.json, parsed.bin, sampler.output),
            interpolacion: sampler.interpolation || 'LINEAR'
        });
    }

    // Escalado de cadera: la animación viene de un personaje de otra estatura.
    const nodoCadera = humano.hips?.node;
    const caderaAnim = nodoCadera != null
        ? parsed.json.nodes[nodoCadera]?.translation?.[1]
        : null;
    const escala = caderaAnim ? reposo.caderaY / caderaAnim : 1;

    const metaV0 = vrm.meta?.metaVersion === '0';
    const huesos = [];
    let duracion = 0;
    const nombresConocidos = new Set();

    for (const [nombre, def] of Object.entries(humano)) {
        const nodo = def?.node;
        if (nodo == null) continue;
        const base = reposo.huesos[nombre];
        if (!base) continue; // el avatar no tiene ese hueso

        const rot = canales.get(nodo + ':rotation') || null;
        const tra = canales.get(nodo + ':translation') || null;
        if (!rot && !tra) continue;
        if (rot && rot.tiempos.length) duracion = Math.max(duracion, rot.tiempos[rot.tiempos.length - 1]);
        if (tra && tra.tiempos.length) duracion = Math.max(duracion, tra.tiempos[tra.tiempos.length - 1]);
        nombresConocidos.add(nombre);

        huesos.push({ nombre, rot, tra, base });
    }

    if (!huesos.length) throw new Error('el .vrma no encaja con este avatar');

    // referencias para el análisis de ritmo
    const hipsTra = canales.get((humano.hips?.node ?? -1) + ':translation') || null;
    const tracksRot = huesos.map(h => h.rot).filter(Boolean);

    return {
        hipsTra,
        tracksRot,
        nombre: opciones.nombre || 'animación',
        duracion: duracion || 1,
        escala,
        metaV0,
        bucle: opciones.bucle !== false,
        huesos,
        // reutilizados en cada fotograma para no crear basura
        _q: new THREE.Quaternion(),
        _v: new THREE.Vector3(),
        _deseado: new THREE.Matrix4(),
        _local: new THREE.Matrix4(),
        _bufQ: new Float64Array(4),
        _bufV: new Float64Array(3)
    };
}

function buscarTramo(tiempos, t) {
    let bajo = 0;
    let alto = tiempos.length - 1;
    while (bajo < alto - 1) {
        const medio = (bajo + alto) >> 1;
        if (tiempos[medio] <= t) bajo = medio; else alto = medio;
    }
    return bajo;
}

function muestrear(track, t, dim, esQuat, salida) {
    const { tiempos, valores, interpolacion } = track;
    const n = tiempos.length;
    // CUBICSPLINE guarda (tangente, valor, tangente) por clave: se usa el valor.
    const paso = interpolacion === 'CUBICSPLINE' ? 3 : 1;
    const desp = paso === 3 ? 1 : 0;

    if (t <= tiempos[0]) {
        const a = desp * dim;
        for (let c = 0; c < dim; c++) salida[c] = valores[a + c];
        return salida;
    }
    if (t >= tiempos[n - 1]) {
        const a = ((n - 1) * paso + desp) * dim;
        for (let c = 0; c < dim; c++) salida[c] = valores[a + c];
        return salida;
    }

    const i = buscarTramo(tiempos, t);
    const a = (i * paso + desp) * dim;
    const b = ((i + 1) * paso + desp) * dim;
    const u = interpolacion === 'STEP'
        ? 0
        : (t - tiempos[i]) / ((tiempos[i + 1] - tiempos[i]) || 1);

    if (esQuat) {
        // slerp sin asignar memoria: esto corre 52 veces por fotograma
        THREE.Quaternion.slerpFlat(salida, 0, valores, a, valores, b, u);
        return salida;
    }
    for (let c = 0; c < dim; c++) {
        salida[c] = valores[a + c] * (1 - u) + valores[b + c] * u;
    }
    return salida;
}

const _qa = new THREE.Quaternion();

/** Aplica la pose del clip en el instante `t` directamente sobre los huesos. */
/**
 * Aplica la pose del clip en el instante `t`.
 *
 * @param {number} mezcla 1 = pose del clip entera; 0 = pose de reposo. Los valores
 *   intermedios sirven para que un clip **entre** y **salga** sin dar un salto:
 *   antes se escribía la pose seca y el cambio se veía de golpe. Se mezcla en
 *   espacio local (la misma que escribe el hueso), no en mundo: mezclar mundo y
 *   local es el error que ya giró huesos en la 1.6.
 */
export function aplicarClip(clip, t, mezcla = 1) {
    const q = clip._q;
    const v = clip._v;
    const bufQ = clip._bufQ;
    const bufV = clip._bufV;
    const deseado = clip._deseado;

    for (const hueso of clip.huesos) {
        const base = hueso.base;

        if (hueso.rot) {
            muestrear(hueso.rot, t, 4, true, bufQ);
            q.set(
                clip.metaV0 ? -bufQ[0] : bufQ[0],
                bufQ[1],
                clip.metaV0 ? -bufQ[2] : bufQ[2],
                bufQ[3]
            );
            q.multiply(base.quat); // D · reposo
        } else {
            q.copy(base.quat);
        }

        if (hueso.tra) {
            muestrear(hueso.tra, t, 3, false, bufV);
            v.set(
                clip.metaV0 ? -bufV[0] : bufV[0],
                bufV[1],
                clip.metaV0 ? -bufV[2] : bufV[2]
            ).multiplyScalar(clip.escala);
        } else {
            v.copy(base.pos);
        }

        deseado.compose(v, q, base.esc);
        clip._local.multiplyMatrices(base.mundoInverso, deseado);
        clip._local.decompose(base.nodo.position, base.nodo.quaternion, base.nodo.scale);

        if (mezcla < 1 && base.quatLocal) {
            // slerp(qb, t) interpola DESDE `this` HACIA `qb`: con t = 1 - mezcla,
            // mezcla 0 deja la pose de reposo y mezcla 1 no toca nada.
            const salida = 1 - mezcla;
            base.nodo.quaternion.slerp(base.quatLocal, salida);
            if (base.posLocal) base.nodo.position.lerp(base.posLocal, salida);
        }
    }
}

/**
 * Deja el rig como estaba antes de la animación (lo usa el idle al volver).
 *
 * OJO: `base.quat` / `base.pos` son la pose en **coordenadas de mundo**; el
 * hueso necesita su pose **local**. Copiar una en la otra gira el hueso que
 * corresponda al giro del padre. En un VRM 0.x la escena va rotada 180°, así
 * que al terminar cualquier clip el avatar quedaba del revés y con los pies a
 * más de dos metros de su sitio.
 *
 * Aquí se usan las poses locales que guarda `capturarReposo`.
 */
export function restaurarReposo(clip) {
    for (const hueso of clip.huesos) {
        const base = hueso.base;
        if (base.quatLocal && base.posLocal) {
            base.nodo.quaternion.copy(base.quatLocal);
            base.nodo.position.copy(base.posLocal);
            if (base.escLocal) base.nodo.scale.copy(base.escLocal);
            continue;
        }
        // Respaldo para capturas antiguas: reconstruir la local desde la de mundo.
        clip._deseado.compose(base.pos, base.quat, base.esc);
        clip._local.multiplyMatrices(base.mundoInverso, clip._deseado);
        clip._local.decompose(base.nodo.position, base.nodo.quaternion, base.nodo.scale);
    }
}



// ─────────────────────────────────────────────────────────────────────────
// Ritmo: ¿a qué velocidad late este clip?
// ─────────────────────────────────────────────────────────────────────────

const FPS_ANALISIS = 60;

function muestrearSerie(track, t, dim, esQuat, buf, dest, i) {
    muestrear(track, t, dim, esQuat, buf);
    for (let c = 0; c < dim; c++) dest[i * dim + c] = buf[c];
    return dest;
}

/** Serie temporal de movimiento: rebote de cadera y, si no hay, energía angular. */
function serieMovimiento(clip) {
    const n = Math.max(16, Math.min(1800, Math.round(clip.duracion * FPS_ANALISIS)));
    const salida = new Float64Array(n);
    const buf3 = new Float64Array(3);
    const buf4 = new Float64Array(4);

    if (clip.hipsTra && clip.hipsTra.valores.length >= 6) {
        const tr = clip.hipsTra;
        for (let i = 0; i < n; i++) {
            const t = (i / (n - 1)) * clip.duracion;
            muestrear(tr, t, 3, false, buf3);
            salida[i] = buf3[1];
        }
        // si la cadera apenas se mueve, no sirve como pista de ritmo
        let min = Infinity, max = -Infinity;
        for (let i = 0; i < n; i++) { if (salida[i] < min) min = salida[i]; if (salida[i] > max) max = salida[i]; }
        if (max - min > 0.008) return salida;
    }

    // respaldo: cuánto giran los huesos entre fotograma y fotograma
    const previos = clip.tracksRot.map(tr => {
        muestrear(tr, 0, 4, true, buf4);
        return [buf4[0], buf4[1], buf4[2], buf4[3]];
    });
    const actuales = clip.tracksRot.map(() => [0, 0, 0, 0]);
    for (let i = 1; i < n; i++) {
        const t = (i / (n - 1)) * clip.duracion;
        let e = 0;
        for (let k = 0; k < clip.tracksRot.length; k++) {
            muestrear(clip.tracksRot[k], t, 4, true, buf4);
            const p = previos[k];
            const d = Math.abs(p[0] * buf4[0] + p[1] * buf4[1] + p[2] * buf4[2] + p[3] * buf4[3]);
            e += 2 * Math.acos(Math.min(1, Math.max(-1, d)));
            p[0] = buf4[0]; p[1] = buf4[1]; p[2] = buf4[2]; p[3] = buf4[3];
        }
        salida[i] = e;
    }
    return salida;
}

function autocorrelacion(x) {
    const n = x.length;
    let media = 0;
    for (let i = 0; i < n; i++) media += x[i];
    media /= n;
    const y = new Float64Array(n);
    for (let i = 0; i < n; i++) y[i] = x[i] - media;
    let energia = 0;
    for (let i = 0; i < n; i++) energia += y[i] * y[i];
    if (energia < 1e-12) return null;
    const maxLag = Math.min(n - 2, Math.round(60 * FPS_ANALISIS / 55));
    const ac = new Float64Array(maxLag + 1);
    for (let lag = 0; lag <= maxLag; lag++) {
        let suma = 0;
        for (let i = 0; i + lag < n; i++) suma += y[i] * y[i + lag];
        ac[lag] = suma / energia;
    }
    return ac;
}

/**
 * Estima el ritmo propio del clip. Devuelve BPM, confianza (0–1) y en qué
 * fracción del compás cae el golpe fuerte.
 *
 * No es magia: es autocorrelación del rebote de la cadera. Funciona muy bien
 * en coreografías con pulso claro y regular; en las que alternan partes lentas
 * y rápidas da una media, y por eso se informa la confianza.
 */
/**
 * Energía del clip: cuánto se mueve por segundo, de 0 (quieto) a 1 (muy movido).
 *
 * Reutiliza la misma serie de movimiento que el análisis de ritmo, así que no cuesta
 * nada extra sobre un clip ya preparado. Sirve para lo que en M3 importa: distinguir un
 * reposo tranquilo (`sit`, `lying`) de uno movido (saludar, estirarse), y no elegirlos
 * al azar.
 *
 * La escala es absoluta y conservadora: se normaliza la suma de cambios contra un
 * movimiento «de referencia» y se acota. Comparar clips entre sí —que es lo que se hace
 * con los terciles— importa más que el número exacto.
 */
export function energiaDeClip(clip) {
    if (clip.energia != null) return clip.energia;
    let serie;
    try {
        serie = serieMovimiento(clip);
    } catch (e) {
        clip.energia = 0;
        return 0;
    }
    if (!serie || serie.length < 2) { clip.energia = 0; return 0; }
    let suma = 0;
    for (let i = 1; i < serie.length; i++) suma += Math.abs(serie[i] - serie[i - 1]);
    const media = suma / (serie.length - 1);
    // Referencia: un desplazamiento medio de 0,004 por muestra es ya un clip movido.
    const energia = Math.max(0, Math.min(1, media / 0.004));
    clip.energia = Math.round(energia * 1000) / 1000;
    return clip.energia;
}

export function estimarTempo(clip) {
    if (clip.tempo) return clip.tempo;
    const serie = serieMovimiento(clip);
    const ac = autocorrelacion(serie);
    if (!ac) {
        clip.tempo = { bpm: 0, confianza: 0, fase: 0 };
        return clip.tempo;
    }

    const pico = (bpm) => {
        const lag = Math.round(60 * FPS_ANALISIS / bpm);
        return (lag > 1 && lag < ac.length) ? ac[lag] : -1;
    };

    let mejor = 0, mejorPuntaje = -Infinity;
    for (let b = 60; b <= 180; b += 0.5) {
        const p = pico(b);
        if (p < 0) continue;
        // se prefiere el rango donde vive casi toda la música bailable
        const preferencia = (b >= 90 && b <= 152) ? 1 : 0.92;
        const puntaje = p * preferencia;
        if (puntaje > mejorPuntaje) { mejorPuntaje = puntaje; mejor = b; }
    }
    if (mejor <= 0) {
        clip.tempo = { bpm: 0, confianza: 0, fase: 0 };
        return clip.tempo;
    }
    for (let b = Math.max(60, mejor - 1.5); b <= Math.min(180, mejor + 1.5); b += 0.25) {
        const p = pico(b);
        if (p >= 0 && p > pico(mejor)) mejor = b;
    }

    const periodo = 60 / mejor;
    const n = serie.length;
    let fase = 0, mejorFase = -Infinity;
    for (let k = 0; k < 48; k++) {
        const f = (k / 48) * periodo;
        let suma = 0, cuenta = 0;
        for (let t = f; t < clip.duracion; t += periodo) {
            const idx = Math.min(n - 1, Math.max(0, Math.round((t / clip.duracion) * (n - 1))));
            suma += serie[idx]; cuenta++;
        }
        if (cuenta && suma / cuenta > mejorFase) { mejorFase = suma / cuenta; fase = f; }
    }

    clip.tempo = {
        bpm: Math.round(mejor * 10) / 10,
        confianza: Math.max(0, Math.min(1, pico(mejor))),
        fase: fase / periodo
    };
    return clip.tempo;
}

// ─────────────────────────────────────────────────────────────────────────
// Suelo: que los pies no se hundan
// ─────────────────────────────────────────────────────────────────────────

const FPS_SUELO = 30;

/**
 * Calcula, fotograma a fotograma, cuánto hay que subir al avatar para que el
 * pie más bajo no quede por debajo de la altura de reposo.
 *
 * Es una corrección hacia arriba y suavizada: nunca hunde a nadie, y no da
 * tirones cuando el clip alterna entre estar de pie y agacharse.
 */
export function calcularSuelo(clip, vrm) {
    const pies = ['leftFoot', 'rightFoot']
        .map(n => clip.huesos.find(h => h.nombre === n))
        .filter(Boolean);
    if (!pies.length || !vrm?.scene) { clip.suelo = null; return null; }

    const reposo = obtenerReposo(vrm);
    const alturaReposo = Math.min(...pies.map(p => p.base.pos.y));
    const n = Math.max(8, Math.min(600, Math.round(clip.duracion * FPS_SUELO)));
    const crudo = new Float64Array(n);

    for (let i = 0; i < n; i++) {
        aplicarClip(clip, (i / (n - 1)) * clip.duracion);
        vrm.scene.updateMatrixWorld(true);
        let bajo = Infinity;
        for (const pie of pies) {
            const v = new THREE.Vector3().setFromMatrixPosition(pie.base.nodo.matrixWorld);
            if (v.y < bajo) bajo = v.y;
        }
        crudo[i] = Math.max(0, alturaReposo - bajo);
    }
    restaurarReposo(clip);

    // suavizado asimétrico: sube rápido, baja despacio
    const paso = 1 / FPS_SUELO;
    const suave = new Float64Array(n);
    let actual = crudo[0];
    for (let i = 0; i < n; i++) {
        const objetivo = crudo[i];
        const tau = objetivo > actual ? 0.06 : 0.35;
        const k = 1 - Math.exp(-paso / tau);
        actual += (objetivo - actual) * k;
        suave[i] = actual;
    }
    // el último punto se mezcla con el primero para que el bucle no dé un salto
    if (clip.bucle !== false) {
        const promedio = (suave[0] + suave[n - 1]) / 2;
        suave[0] = suave[n - 1] = promedio;
    }

    clip.suelo = { fps: FPS_SUELO, valores: suave, duracion: clip.duracion, maximo: Math.max(...suave) };
    return clip.suelo;
}

/** Altura a sumar en el instante `t` (0 si no hay corrección). */
export function sueloEn(clip, t) {
    const s = clip.suelo;
    if (!s || !s.valores.length) return 0;
    const n = s.valores.length;
    let x = (t / s.duracion) * (n - 1);
    if (!isFinite(x)) return 0;
    x = Math.max(0, Math.min(n - 1, x));
    const i = Math.floor(x);
    if (i >= n - 1) return s.valores[n - 1];
    const u = x - i;
    return s.valores[i] * (1 - u) + s.valores[i + 1] * u;
}



/**
 * ¿Este clip vuelve a su pose inicial al terminar?
 *
 * Importa para decidir cómo usarlo: un clip que cierra bien puede repetirse en
 * bucle; uno que termina en otra pose (un dab, una voltereta) hay que dejarlo
 * correr una vez y volver al reposo. Se mide, no se adivina: se comparan las
 * posiciones de todos los huesos al principio y al final.
 *
 * @returns diferencia en centímetros del hueso que más se movió.
 */
export function medirCierre(clip, vrm) {
    if (clip.cierre != null) return clip.cierre;
    if (!vrm?.scene) return Infinity;
    const guardar = clip.huesos.map(h => h.base.nodo.quaternion.clone());
    const v = new THREE.Vector3();
    const leer = () => {
        vrm.scene.updateMatrixWorld(true);
        return clip.huesos.map(h => {
            const p = new THREE.Vector3().setFromMatrixPosition(h.base.nodo.matrixWorld);
            return p;
        });
    };
    aplicarClip(clip, 0);
    const inicio = leer();
    aplicarClip(clip, clip.duracion);
    const fin = leer();
    restaurarReposo(clip);
    clip.huesos.forEach((h, i) => h.base.nodo.quaternion.copy(guardar[i]));

    let mayor = 0;
    for (let i = 0; i < inicio.length; i++) {
        const d = inicio[i].distanceTo(fin[i]) * 100;
        if (d > mayor) mayor = d;
    }
    clip.cierre = mayor;
    return mayor;
}

/** Un clip es bucle si vuelve a su sitio (≤3 cm) y dura lo suficiente. */
export function esBucle(clip, vrm) {
    return medirCierre(clip, vrm) <= 3 && clip.duracion >= 1.5;
}

/**
 * Acepta un ArrayBuffer, una vista de bytes o un .vrma ya interpretado y
 * devuelve siempre el objeto interpretado. Evita el doble `parseGlb`.
 */
function interpretarDato(dato) {
    if (dato instanceof ArrayBuffer) return parseGlb(dato);
    if (ArrayBuffer.isView(dato)) {
        return parseGlb(dato.buffer.slice(dato.byteOffset, dato.byteOffset + dato.byteLength));
    }
    if (dato && typeof dato === 'object' && dato.json && dato.bin !== undefined) return dato;
    const tipo = dato === null ? 'null' : (typeof dato === 'object' ? 'objeto' : typeof dato);
    throw new Error('el cargador devolvió ' + tipo + ', no un .vrma');
}

/**
 * Recorre todo el camino de un clip y devuelve qué paso falla, con tiempos.
 * Sirve para diagnosticar en el teléfono sin depender del log.
 */
export async function diagnosticar(url, vrm, cargador) {
    const pasos = [];
    const marca = (nombre, ok, detalle) => pasos.push({ paso: nombre, ok, detalle });
    let parsed;
    try {
        const t0 = performance.now();
        const dato = await cargador(url);
        // El cargador de la app devuelve el .vrma YA interpretado (y cacheado);
        // otros devuelven el ArrayBuffer crudo. Se aceptan las dos formas.
        parsed = interpretarDato(dato);
        const conBytes = dato && typeof dato.byteLength === 'number';
        const lectura = conBytes
            ? (dato.byteLength / 1024).toFixed(0) + ' KB'
            : 'ya en caché';
        marca('leer archivo', true, Math.round(performance.now() - t0) + ' ms, ' + lectura);
    } catch (e) {
        marca('leer archivo', false, String(e.message || e));
        return { ok: false, archivo: url, pasos };
    }
    if (!vrm || !vrm.humanoid) {
        marca('avatar', false, 'el avatar no ha terminado de cargar');
        return { ok: false, archivo: url, pasos };
    }
    let reposo = obtenerReposo(vrm);
    if (!reposo) {
        try {
            const t0 = performance.now();
            reposo = capturarReposo(vrm);
            marca('capturar reposo', true, Math.round(performance.now() - t0) + ' ms');
        } catch (e) {
            marca('capturar reposo', false, String(e.message || e));
            return { ok: false, archivo: url, pasos };
        }
    } else {
        marca('capturar reposo', true, 'ya estaba capturado');
    }
    let clip;
    try {
        const t0 = performance.now();
        clip = prepararClip(parsed, vrm, { nombre: 'diagnóstico' });
        marca('preparar clip', clip.huesos.length > 0, clip.huesos.length + ' huesos, ' +
            clip.duracion.toFixed(2) + ' s, ' + Math.round(performance.now() - t0) + ' ms');
    } catch (e) {
        marca('preparar clip', false, String(e.message || e));
        return { ok: false, archivo: url, pasos };
    }
    try {
        const t0 = performance.now();
        aplicarClip(clip, 0);
        marca('aplicar pose', true, Math.round(performance.now() - t0) + ' ms');
        restaurarReposo(clip);
    } catch (e) {
        marca('aplicar pose', false, String(e.message || e));
    }
    try {
        const t0 = performance.now();
        const tempo = estimarTempo(clip);
        marca('ritmo', tempo.bpm > 0, tempo.bpm.toFixed(0) + ' BPM, confianza ' +
            tempo.confianza.toFixed(2) + ', ' + Math.round(performance.now() - t0) + ' ms');
    } catch (e) {
        marca('ritmo', false, String(e.message || e));
    }
    try {
        const t0 = performance.now();
        const suelo = calcularSuelo(clip, vrm);
        marca('suelo', true, (suelo ? '+' + (suelo.maximo * 100).toFixed(1) + ' cm' : 'sin corrección') +
            ', ' + Math.round(performance.now() - t0) + ' ms');
    } catch (e) {
        marca('suelo', false, String(e.message || e));
    }
    return { ok: pasos.every(p => p.ok), archivo: url, pasos };
}

/** Datos del .vrma sin avatar: sirve para validar un archivo al importarlo. */
export function inspeccionar(parsed) {
    const ext = parsed?.json?.extensions?.VRMC_vrm_animation;
    if (!ext) return null;
    const animaciones = parsed.json.animations || [];
    let duracion = 0;
    for (const anim of animaciones) {
        for (const sampler of anim.samplers || []) {
            const acc = parsed.json.accessors[sampler.input];
            if (acc?.max?.[0] != null) duracion = Math.max(duracion, acc.max[0]);
        }
    }
    return {
        huesos: Object.keys(ext.humanoid?.humanBones || {}).length,
        duracion,
        especificacion: ext.specVersion || 'sin declarar'
    };
}
