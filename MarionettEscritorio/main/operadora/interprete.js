/**
 * Intérprete de órdenes de la Operadora: texto del chat → acciones
 * deterministas sobre apps y ventanas. CERO LLM: regex y reglas, igual
 * que la política del Ordenador (la capa determinista decide primero).
 *
 * Acciones simples:  {tipo:'ABRIR', app} · {tipo:'CERRAR', objetivo}
 *                    {tipo:'MOVER', objetivo, disposicion}
 *                    {tipo:'MAXIMIZAR'|'MINIMIZAR', objetivo}
 * Secuencias:        {tipo:'SECUENCIA', pasos:[…]}  («abre X y ponlo a la derecha»)
 * Consultas/gestión: LISTAR_VENTANAS · BITACORA · PERMISOS ·
 *                    GUARDAR_RECETA · APROBAR_RECETA · EJECUTAR_RECETA ·
 *                    LISTAR_RECETAS · CONFIRMAR · CANCELAR · SIEMPRE · NUNCA
 *
 * Módulo puro: probado con node --test.
 */
'use strict';

const DISPOSICIONES = ['izquierda', 'derecha', 'arriba', 'abajo', 'centro'];

function normalizar(texto) {
    // A2: anti-ReDoS para TODA la cadena de regex de este módulo
    // (sinCortesia y el split de «y luego» retrocedían en cuadrático).
    let crudo = String(texto || '').replace(/\s{256,}/g, ' ');
    if (crudo.length > 8192) crudo = crudo.slice(0, 8192);
    return crudo.toLowerCase()
        .replace(/[áà]/g, 'a').replace(/[éè]/g, 'e').replace(/[íì]/g, 'i')
        .replace(/[óò]/g, 'o').replace(/[úù]/g, 'u')
        .replace(/[¿?¡!.,;]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function sinArticulo(s) {
    return s.replace(/^(el|la|los|las|mi|mis|un|una)\s+/, '').trim();
}

function sinCortesia(s) {
    return s.replace(/\s*(por favor|porfa|porfis|ya|pues)\s*$/, '').trim();
}

/**
 * Quita los arranques de cortesía para que «¿puedes abrir X?», «quiero que
 * abras X» o «por favor abre X» lleguen al mismo verbo que «abre X».
 */
function sinPrefijoCortesia(s) {
    let t = s;
    let previo;
    do {
        previo = t;
        t = t
            .replace(/^(oye|oe|hey|marionett)[,\s]+/, '')
            .replace(/^por\s+favor[,\s]+/, '')
            .replace(/^(puedes|podrias|podras|quiero\s+que|necesito\s+que|quisiera\s+que|me\s+gustaria\s+que|hazme\s+el\s+favor\s+de|me\s+haces\s+el\s+favor\s+de)\s+/, '')
            .replace(/^me\s+(?=(abres|abras|cierras|cierres|pones|pongas|mueves|muevas|mandas|mandes|llevas|lleves|maximizas|maximices|minimizas|minimices)\b)/, '');
    } while (t !== previo);
    return t.trim();
}

/** Interpreta UNA cláusula (sin « y »). `previo` = app del paso anterior. */
function clausula(t, previo) {
    let m;

    // «ponlo/ponla/mándalo a la derecha» (pronombre → objetivo previo)
    m = /^(?:pon|poner|pongas|mueve|mover|muevas|manda|mandar|mandes|lleva|llevar|lleves)(lo|la|los|las)\s+(?:a\s+la\s+|al\s+|a\s+)?(izquierda|derecha|arriba|abajo|centro)$/.exec(t);
    if (m && previo) return { tipo: 'MOVER', objetivo: previo, disposicion: m[2] };
    m = /^(?:maximiza|maximizar|agranda|agrandar)(lo|la)$/.exec(t);
    if (m && previo) return { tipo: 'MAXIMIZAR', objetivo: previo };
    m = /^(?:minimiza|minimizar|esconde|esconder)(lo|la)$/.exec(t);
    if (m && previo) return { tipo: 'MINIMIZAR', objetivo: previo };

    // «pon/mueve/manda/lleva X a la izquierda|derecha|arriba|abajo|al centro»
    m = /^(?:pon|pongas|pones|mueve|muevas|mueves|manda|mandes|mandas|lleva|lleves|llevas|acomoda|acomodes)\s+(.+?)\s+(?:a\s+la\s+|al\s+|a\s+|en\s+(?:el\s+)?)(izquierda|derecha|arriba|abajo|centro)$/.exec(t);
    if (m && DISPOSICIONES.includes(m[2])) {
        return { tipo: 'MOVER', objetivo: sinArticulo(m[1]), disposicion: m[2] };
    }

    // «maximiza X» / «minimiza X»
    m = /^(?:maximiza|maximices|maximizas|agranda|agrandes|pantalla completa de)\s+(.+)$/.exec(t);
    if (m) return { tipo: 'MAXIMIZAR', objetivo: sinArticulo(m[1]) };
    m = /^(?:minimiza|minimices|minimizas|esconde|escondas)\s+(.+)$/.exec(t);
    if (m) return { tipo: 'MINIMIZAR', objetivo: sinArticulo(m[1]) };

    // «cierra X»
    m = /^(?:cierra|cierres|cierras|cerrar)\s+(.+)$/.exec(t);
    if (m) {
        const objetivo = sinArticulo(m[1]);
        // «cierra sesión», «cierra la papelera» NO son nuestros.
        if (/^(sesion|todo)$/.test(objetivo)) return null;
        return { tipo: 'CERRAR', objetivo };
    }

    // «abre X» / «lanza X» / «inicia X»
    m = /^(?:abre|abras|abres|abrir|abreme|lanza|lances|lanzas|inicia|inicies|arranca|arranques|ejecuta|ejecutes)\s+(.+)$/.exec(t);
    if (m) {
        const app = sinArticulo(m[1]);
        // «abre la papelera de Marionett» pertenece al Ordenador; no lo pisamos.
        if (/papelera/.test(app)) return null;
        return { tipo: 'ABRIR', app };
    }

    return null;
}

/**
 * Interpreta un mensaje completo.
 * @param {string} texto
 * @param {boolean} hayPendiente  Si la Operadora espera un sí/no/siempre/nunca.
 * @returns {object|null}
 */
function interpretar(texto, hayPendiente) {
    // ANTES de normalizar: «escribe …» conserva mayúsculas y tildes del
    // texto a teclear (normalizar lo destrozaría).
    let crudoM = /^(?:escribe|teclea|tipea)\s+(.+)$/i.exec(String(texto || '').trim().replace(/[.!¡]+$/, ''));
    if (crudoM) return { tipo: 'TECLEAR', texto: crudoM[1].replace(/^[«"']|[»"']$/g, '') };

    // «misión: …» también se lee CRUDA: normalizar se comía los puntos y
    // «basura.txt» llegaba como «basura txt» (21/11) — el nombre del
    // archivo debe sobrevivir intacto hasta el piloto.
    const crudaMision = /^\s*(?:misi[oó]n|visi[oó]n)[:,]?\s+(.+)$/i.exec(String(texto || '').trim());
    if (crudaMision && crudaMision[1].trim().length >= 5) {
        return { tipo: 'MISION', objetivo: crudaMision[1].trim() };
    }

    const t = sinCortesia(sinPrefijoCortesia(normalizar(texto)));
    if (!t) return null;

    // Manos directas: pulsar un combo o desplazar la pantalla.
    let mm = /^(?:pulsa|presiona|aprieta|oprime)\s+(?:la\s+tecla\s+|las\s+teclas\s+)?(.+)$/.exec(t);
    if (mm) return { tipo: 'PULSAR', combo: mm[1].trim() };
    mm = /^(?:scroll|desplaza(?:te)?|rueda)\s*(?:hacia\s+|para\s+)?(arriba|abajo)$/.exec(t) ||
         /^(baja|sube)(?:\s+(?:la\s+)?(?:pantalla|pagina|un poco))?$/.exec(t);
    if (mm) {
        const palabra = mm[1];
        return { tipo: 'SCROLL', direccion: (palabra === 'sube' || palabra === 'arriba') ? 'arriba' : 'abajo' };
    }

    // Respuestas a una confirmación pendiente (solo si la hay).
    if (hayPendiente) {
        if (/^(si|sí|dale|hazlo|procede|ok|okey|ya)$/.test(t)) return { tipo: 'CONFIRMAR' };
        if (/^(no|nel|cancela|cancelar|dejalo|mejor no)$/.test(t)) return { tipo: 'CANCELAR' };
        if (/^siempre(\s+(si|hazlo))?$/.test(t)) return { tipo: 'SIEMPRE' };
        if (/^nunca(\s+mas)?$/.test(t)) return { tipo: 'NUNCA' };
    }

    // Consultas y gestión (no necesitan confirmación).
    if (/^(que|cuales|dime que) ventanas (hay|estan|tienes)( abiertas?)?$/.test(t) ||
        /^lista (las )?ventanas$/.test(t)) return { tipo: 'LISTAR_VENTANAS' };

    if (/^que hiciste( hoy| mientras no estaba| esta manana| esta tarde| esta noche)?$/.test(t) ||
        /^que has hecho( hoy| mientras no estaba)?$/.test(t)) return { tipo: 'BITACORA' };

    if (/^que permisos (tienes|te di)$/.test(t) || /^lista (los )?permisos$/.test(t)) {
        return { tipo: 'PERMISOS' };
    }

    let m = /^guarda\s+(?:esto|eso)\s+como\s+(?:receta\s+)?(.+)$/.exec(t) ||
            /^guarda\s+(?:la\s+)?receta\s+(.+)$/.exec(t);
    if (m) return { tipo: 'GUARDAR_RECETA', nombre: m[1].trim() };

    m = /^aprueba\s+(?:la\s+)?receta\s+(.+)$/.exec(t);
    if (m) return { tipo: 'APROBAR_RECETA', nombre: m[1].trim() };

    m = /^(?:haz|ejecuta|corre|repite)\s+(?:la\s+)?receta\s+(.+)$/.exec(t);
    if (m) return { tipo: 'EJECUTAR_RECETA', nombre: m[1].trim() };

    if (/^que recetas (tienes|hay)$/.test(t) || /^lista (las )?recetas$/.test(t)) {
        return { tipo: 'LISTAR_RECETAS' };
    }

    // Misión con ojos (E4): prefijo explícito para que no haya sustos.
    m = /^(?:mision|vision)[:,]?\s+(.+)$/.exec(t);
    if (m && m[1].length >= 5) return { tipo: 'MISION', objetivo: m[1].trim() };

    if (/^(detente|alto|para|stop|frena|para la mision|detén la mision|cancela la mision)$/.test(t)) {
        return { tipo: 'DETENER_MISION' };
    }

    // Secuencia: «abre spotify y ponlo a la derecha» / «… y luego …»
    const partes = t.split(/\s+y\s+(?:luego\s+|despues\s+)?/);
    const pasos = [];
    let previo = null;
    for (const parte of partes) {
        const paso = clausula(sinPrefijoCortesia(parte.trim()), previo);
        if (!paso) { if (pasos.length) return null; else break; }
        pasos.push(paso);
        previo = paso.app || paso.objetivo || previo;
    }
    if (pasos.length === 1) return pasos[0];
    if (pasos.length > 1) return { tipo: 'SECUENCIA', pasos };

    return null;
}

/** Descripción en condicional de un paso, para pedir confirmación. */
function describirPaso(paso) {
    switch (paso.tipo) {
        case 'ABRIR': return 'abriría ' + paso.app;
        case 'CERRAR': return 'cerraría ' + paso.objetivo;
        case 'MOVER': return 'pondría ' + paso.objetivo + ' a la ' + paso.disposicion;
        case 'MAXIMIZAR': return 'maximizaría ' + paso.objetivo;
        case 'MINIMIZAR': return 'minimizaría ' + paso.objetivo;
        case 'VISION_CLIC': return 'buscaría «' + paso.descripcion + '» en pantalla y haría ' +
            (paso.boton === 'doble_clic' ? 'doble clic' : paso.boton === 'clic_derecho' ? 'clic derecho' : 'clic');
        case 'VISION_ESCRIBIR': return 'escribiría «' + paso.texto + '»';
        case 'VISION_TECLA': return 'pulsaría ' + paso.combo;
        case 'VISION_ESPERAR': return 'esperaría un momento';
        default: return paso.tipo.toLowerCase();
    }
}

/** Descripción en pasado de un paso ejecutado. */
function describirHecho(paso) {
    switch (paso.tipo) {
        case 'ABRIR': return 'abrí ' + paso.app;
        case 'CERRAR': return 'cerré ' + paso.objetivo;
        case 'MOVER': return 'puse ' + paso.objetivo + ' a la ' + paso.disposicion;
        case 'MAXIMIZAR': return 'maximicé ' + paso.objetivo;
        case 'MINIMIZAR': return 'minimicé ' + paso.objetivo;
        case 'TECLEAR': return 'escribí «' + paso.texto + '»';
        case 'PULSAR': return 'pulsé ' + paso.combo;
        case 'SCROLL': return 'desplacé la pantalla hacia ' + paso.direccion;
        default: return paso.tipo.toLowerCase();
    }
}

/** Clase de permiso de un paso (para la allowlist). */
function claseDe(paso) {
    switch (paso.tipo) {
        case 'ABRIR': return 'ABRIR_APP';
        case 'CERRAR': return 'CERRAR_APP';
        case 'MOVER':
        case 'MAXIMIZAR':
        case 'MINIMIZAR': return 'MOVER_VENTANA';
        case 'TECLEAR':
        case 'PULSAR':
        case 'SCROLL': return 'TECLADO';
        default: return null;
    }
}

/** Como describirPaso pero en INFINITIVO: «No pude abrir vroid».
 *  (El viejo truco de recortar «ía» fabricó el «abririr» del 2026-11-20.) */
function describirPasoInfinitivo(paso) {
    switch (paso.tipo) {
        case 'ABRIR': return 'abrir ' + paso.app;
        case 'CERRAR': return 'cerrar ' + paso.objetivo;
        case 'MOVER': return 'poner ' + paso.objetivo + ' a la ' + paso.disposicion;
        case 'MAXIMIZAR': return 'maximizar ' + paso.objetivo;
        case 'MINIMIZAR': return 'minimizar ' + paso.objetivo;
        case 'TECLEAR': return 'escribir «' + paso.texto + '»';
        case 'PULSAR': return 'pulsar ' + paso.combo;
        case 'SCROLL': return 'desplazar la pantalla hacia ' + paso.direccion;
        case 'VISION_CLIC': return 'hacer clic en «' + paso.descripcion + '»';
        case 'VISION_ESCRIBIR': return 'escribir «' + paso.texto + '»';
        case 'VISION_TECLA': return 'pulsar ' + paso.combo;
        case 'VISION_ESPERAR': return 'esperar';
        default: return paso.tipo.toLowerCase();
    }
}

module.exports = { interpretar, describirPaso, describirPasoInfinitivo, describirHecho, claseDe, normalizar, DISPOSICIONES };
