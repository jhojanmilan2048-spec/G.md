/**
 * LLAVERO (E12f) — cuentas y contraseñas propias, sin tocar el LLM.
 *
 * Pedido del usuario: «que pueda registrarse, iniciar sesión, generar y
 * gestionar contraseñas por su cuenta». Reglas sagradas de este módulo:
 *
 *  1. Las claves JAMÁS viajan a un cerebro (ni historial, ni prompts,
 *     ni bitácora): main.js atiende el llavero ANTES de anotar nada,
 *     igual que las claves de API (E6b). Cada respuesta trae `privado`,
 *     la versión enmascarada que sí puede quedar en el historial.
 *  2. El archivo llavero.bin SIEMPRE va cifrado con la máquina del
 *     usuario (safeStorage → DPAPI en Windows). Sin cifrador disponible
 *     NO se guarda nada: se dice honesto, no se degrada a texto plano.
 *  3. Generación determinista con crypto de verdad (randomInt), sin
 *     caracteres ambiguos (0/O, 1/l/I) para poder dictarlas por voz.
 *
 * io = { puedeCifrar(), leer(), escribir(textoCifrado),
 *        cifrar(plano)→base64, descifrar(base64)→plano } — main.js.
 */
'use strict';

const crypto = require('crypto');

/* ------------------------------------------------------------------ */
/* Generador                                                           */
/* ------------------------------------------------------------------ */

const MAYUS = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const MINUS = 'abcdefghjkmnpqrstuvwxyz';
const DIGITOS = '23456789';
const SIMBOLOS = '!#$%&*+-=?@_';
const TODOS = MAYUS + MINUS + DIGITOS + SIMBOLOS;

/** Contraseña fuerte y dictable: garantiza las 4 familias, sin ambiguos. */
function generar(largo) {
    const n = Math.min(64, Math.max(8, parseInt(largo, 10) || 16));
    const letras = [
        MAYUS[crypto.randomInt(MAYUS.length)],
        MINUS[crypto.randomInt(MINUS.length)],
        DIGITOS[crypto.randomInt(DIGITOS.length)],
        SIMBOLOS[crypto.randomInt(SIMBOLOS.length)]
    ];
    while (letras.length < n) letras.push(TODOS[crypto.randomInt(TODOS.length)]);
    // Fisher–Yates con el MISMO crypto (nada de Math.random).
    for (let i = letras.length - 1; i > 0; i--) {
        const j = crypto.randomInt(i + 1);
        [letras[i], letras[j]] = [letras[j], letras[i]];
    }
    return letras.join('');
}

/** «MiClave123!» → «Mi•••!» — lo único que puede ver un historial. */
function enmascarar(clave) {
    const c = String(clave || '');
    if (c.length <= 4) return '••••';
    return c.slice(0, 2) + '•••' + c.slice(-1);
}

/* ------------------------------------------------------------------ */
/* La caja (cifrada en disco)                                          */
/* ------------------------------------------------------------------ */

const SIN_CIFRADOR = 'Tu Windows no me presta su cifrador (DPAPI), así que NO voy a guardar ' +
    'contraseñas en texto plano: eso sería traicionarte. Revisa que la sesión no sea temporal.';

function cargar(io) {
    const crudo = io.leer();
    if (!crudo) return { correo: null, cuentas: {} };
    const caja = JSON.parse(io.descifrar(crudo));
    if (!caja.cuentas || typeof caja.cuentas !== 'object') caja.cuentas = {};
    return caja;
}

function guardarTodo(io, caja) {
    io.escribir(io.cifrar(JSON.stringify(caja)));
}

/** Credenciales de un sitio o null. Para el piloto (login). */
function obtener(io, sitio) {
    if (!io.puedeCifrar()) return null;
    const caja = cargar(io);
    const s = String(sitio || '').toLowerCase().trim();
    // A4: __proto__/constructor son HERENCIA, no cuentas guardadas.
    if (!Object.hasOwn(caja.cuentas, s)) return null;
    return caja.cuentas[s] || null;
}

/**
 * Cuenta NUEVA para registrarse en un sitio: correo del usuario + clave
 * recién generada, guardada ANTES de teclearla en la web (si el registro
 * falla, la clave no se pierde). Si falta el correo, lo dice.
 */
function cuentaNueva(io, sitio) {
    if (!io.puedeCifrar()) return { falta: 'cifrador' };
    const caja = cargar(io);
    if (!caja.correo) return { falta: 'correo' };
    const s = String(sitio || '').toLowerCase().trim();
    const previa = caja.cuentas[s];
    const clave = (previa && previa.clave) || generar(16);
    caja.cuentas[s] = { usuario: (previa && previa.usuario) || caja.correo, clave, creada: Date.now() };
    guardarTodo(io, caja);
    return { correo: caja.correo, usuario: caja.cuentas[s].usuario, clave };
}

/**
 * E12k: RENOVAR la clave de un sitio (misión «olvidé mi contraseña»).
 * La nueva se guarda ANTES de teclearla en la web; la vieja queda en
 * `anterior` como respaldo — si el restablecimiento fracasa a medio
 * camino, nada se pierde.
 */
function renovar(io, sitio) {
    if (!io.puedeCifrar()) return null;
    const caja = cargar(io);
    const s = String(sitio || '').toLowerCase().trim();
    const previa = caja.cuentas[s] || { usuario: caja.correo || null };
    caja.cuentas[s] = {
        usuario: previa.usuario || caja.correo || null,
        clave: generar(16),
        anterior: previa.clave || null,
        creada: Date.now()
    };
    guardarTodo(io, caja);
    return { usuario: caja.cuentas[s].usuario, clave: caja.cuentas[s].clave };
}

/* ------------------------------------------------------------------ */
/* Órdenes por chat                                                    */
/* ------------------------------------------------------------------ */

function llanear(texto) {
    return String(texto || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[¿?¡!]/g, '').replace(/\s+/g, ' ').trim();
}

const RE_SITIO = '([a-z0-9][a-z0-9.-]{1,60})';

/** ¿Esta frase es del llavero? (para que la enrutadora valide canónicas). */
function entiende(texto) {
    const t = llanear(texto).replace(/[.,;]+$/, '');
    return /^(genera(?:me)?|crea(?:me)?|inventa(?:me)?) una (contrasena|clave|password)( (fuerte|segura|nueva))?( (para|de) [a-z0-9.-]+)?$/.test(t) ||
        /^(mis cuentas|mis contrasenas|que cuentas (tienes|hay|guardaste|tengo)( guardadas?)?)$/.test(t) ||
        /^(cual es|muestrame|dime) la (contrasena|clave) de [a-z0-9.-]+$/.test(t) ||
        /^borra (la cuenta|mi cuenta|la clave|la contrasena) de [a-z0-9.-]+$/.test(t) ||
        /^mi correo es \S+@\S+$/.test(t) ||
        /^guarda (mi )?(cuenta|contrasena|clave) de [a-z0-9.-]+ usuario \S+ (y )?(clave|contrasena|password) \S+$/.test(t);
}

/**
 * Texto → { texto, privado } o null. `texto` va a la burbuja (puede
 * llevar la clave en claro UNA vez); `privado` es lo ÚNICO que puede
 * anotarse en el historial que ven los cerebros.
 */
function procesarMensaje(texto, io) {
    const original = String(texto || '').trim();
    const t = llanear(original).replace(/[.,;]+$/, '');

    let m = /^(?:genera(?:me)?|crea(?:me)?|inventa(?:me)?) una (?:contrasena|clave|password)(?: (?:fuerte|segura|nueva))?(?: (?:para|de) ([a-z0-9.-]+))?$/.exec(t);
    if (m) {
        if (!io.puedeCifrar()) return { texto: SIN_CIFRADOR, privado: SIN_CIFRADOR };
        const clave = generar(16);
        const sitio = m[1] || null;
        if (sitio) {
            const caja = cargar(io);
            const previa = caja.cuentas[sitio];
            caja.cuentas[sitio] = { usuario: (previa && previa.usuario) || caja.correo || null, clave, creada: Date.now() };
            guardarTodo(io, caja);
            return {
                texto: 'Tu clave nueva para ' + sitio + ':\n\n' + clave + '\n\nYa quedó cifrada en mi llavero — «inicia sesión en ' +
                    sitio + '» y la escribo yo. Esta es la única vez que la muestro entera.',
                privado: 'Generé y guardé una clave para ' + sitio + ' (' + enmascarar(clave) + ').'
            };
        }
        return {
            texto: 'Aquí tienes, recién horneada:\n\n' + clave + '\n\nSi me dices «genera una contraseña para <sitio>» también la guardo en mi llavero cifrado.',
            privado: 'Generé una contraseña suelta (' + enmascarar(clave) + '), sin guardarla.'
        };
    }

    // El usuario/clave se pescan del texto ORIGINAL: las claves tienen
    // mayúsculas y tildes que llanear() destruiría.
    // OJO: aquí NO se limpia puntuación — una clave puede llevar «!» o
    // «?» y mutilarla sería corromperla (bug cazado por la suite el
    // 26/11). Solo espacios colapsados y UN punto final de cortesía.
    m = /^guarda (?:mi )?(?:cuenta|contrase\u00f1a|contrasena|clave) de ([A-Za-z0-9.-]+) usuario (\S+) (?:y )?(?:clave|contrase\u00f1a|contrasena|password) (\S+?)\.?$/i.exec(original.replace(/\s+/g, ' ').trim());
    if (m) {
        if (!io.puedeCifrar()) return { texto: SIN_CIFRADOR, privado: SIN_CIFRADOR };
        const sitio = m[1].toLowerCase();
        const caja = cargar(io);
        caja.cuentas[sitio] = { usuario: m[2], clave: m[3], creada: Date.now() };
        guardarTodo(io, caja);
        return {
            texto: 'Guardada y cifrada: ' + sitio + ' → usuario ' + m[2] + ', clave ' + enmascarar(m[3]) +
                '. «Inicia sesión en ' + sitio + '» y me encargo yo.',
            privado: 'Guardé la cuenta de ' + sitio + ' (usuario ' + m[2] + ', clave ' + enmascarar(m[3]) + ').'
        };
    }

    m = /^mi correo es (\S+@\S+)$/.exec(llanear(original).replace(/[.,;]+$/, ''));
    if (m) {
        if (!io.puedeCifrar()) return { texto: SIN_CIFRADOR, privado: SIN_CIFRADOR };
        const caja = cargar(io);
        caja.correo = m[1];
        guardarTodo(io, caja);
        const r = 'Anotado: tu correo es ' + m[1] + '. Lo usaré para registrarte cuando me digas «regístrate en <sitio>».';
        return { texto: r, privado: r };
    }

    if (/^(mis cuentas|mis contrasenas|que cuentas (tienes|hay|guardaste|tengo)( guardadas?)?)$/.test(t)) {
        if (!io.puedeCifrar()) return { texto: SIN_CIFRADOR, privado: SIN_CIFRADOR };
        const caja = cargar(io);
        const sitios = Object.keys(caja.cuentas).sort();
        const r = sitios.length
            ? 'Mi llavero (cifrado con tu Windows):\n' + sitios.map((s) =>
                '  ' + s + ' — usuario ' + (caja.cuentas[s].usuario || '(sin usuario)') + ', clave ' + enmascarar(caja.cuentas[s].clave)).join('\n') +
                (caja.correo ? '\nCorreo para registros: ' + caja.correo : '') +
                '\n«Muéstrame la contraseña de X» la enseña entera; «inicia sesión en X» la uso yo.'
            : 'Mi llavero está vacío. «Genera una contraseña para <sitio>», «guarda mi cuenta de <sitio> usuario X clave Y» o «regístrate en <sitio>» lo estrenan.';
        return { texto: r, privado: r };
    }

    m = /^(?:cual es|muestrame|dime) la (?:contrasena|clave) de ([a-z0-9.-]+)$/.exec(t);
    if (m) {
        if (!io.puedeCifrar()) return { texto: SIN_CIFRADOR, privado: SIN_CIFRADOR };
        const cuenta = cargar(io).cuentas[m[1]];
        if (!cuenta) return { texto: 'No tengo ninguna cuenta de ' + m[1] + ' en el llavero. «Mis cuentas» te dice lo que sí guardo.', privado: 'No tenía cuenta de ' + m[1] + '.' };
        return {
            texto: m[1] + ' → usuario ' + (cuenta.usuario || '(sin usuario)') + ', clave:\n\n' + cuenta.clave + '\n\n(Ojo con los mirones.)',
            privado: 'Le mostré al usuario su clave de ' + m[1] + ' (' + enmascarar(cuenta.clave) + ').'
        };
    }

    m = /^borra (?:la cuenta|mi cuenta|la clave|la contrasena) de ([a-z0-9.-]+)$/.exec(t);
    if (m) {
        if (!io.puedeCifrar()) return { texto: SIN_CIFRADOR, privado: SIN_CIFRADOR };
        const caja = cargar(io);
        if (!caja.cuentas[m[1]]) return { texto: 'No había cuenta de ' + m[1] + ' que borrar.', privado: 'No había cuenta de ' + m[1] + '.' };
        delete caja.cuentas[m[1]];
        guardarTodo(io, caja);
        const r = 'Cuenta de ' + m[1] + ' borrada del llavero. Sin rencores.';
        return { texto: r, privado: r };
    }

    return null;
}

module.exports = { generar, enmascarar, obtener, cuentaNueva, renovar, procesarMensaje, entiende, cargar, SIN_CIFRADOR };
