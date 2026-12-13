/**
 * ENRUTADORA (E11a) — el fin del «chatbot con disfraz».
 *
 * Hasta hoy las habilidades de Marionett solo despertaban con frases
 * EXACTAS («busca X», «lee <url>»). Si el usuario decía «oye, no me
 * acuerdo cuándo erupcionó el Ubinas, ¿puedes ver?», el mensaje caía al
 * chat pelado y el cerebro respondía DE MEMORIA, con las herramientas
 * durmiendo al lado. La Enrutadora corrige eso: cuando NINGÚN oficio
 * reclama el mensaje, el cerebro ve el catálogo de herramientas y
 * decide cuál sirve; su elección se convierte en una ORDEN CANÓNICA
 * («busca erupción del volcán Ubinas») que reentra por la cadena normal
 * UNA sola vez. Así el que decide es el cerebro, pero el que ACTÚA
 * sigue siendo el código determinista de siempre.
 *
 * Reglas de la casa:
 *  - El LLM solo elige y extrae argumentos; TODO se valida aquí.
 *  - Herramienta desconocida, argumento vacío o JSON roto → null
 *    (el mensaje sigue al chat normal; jamás una acción inventada).
 *  - Las plantillas canónicas están cubiertas por tests CRUZADOS que
 *    verifican que cada una de verdad despierta al módulo destino.
 *  - Prefiltro barato: la charla pura («hola», «jaja ok») no paga el
 *    viaje extra al LLM.
 */
'use strict';

const ordenSistema = require('../orden/sistema');
const llavero = require('../guardia/llavero');
const pilotoWeb = require('../navegante/piloto');

/* ------------------------------------------------------------------ */
/* Catálogo                                                            */
/* ------------------------------------------------------------------ */

const CATALOGO = [
    {
        id: 'buscar',
        cuando: 'el usuario quiere información de internet o actual: datos, noticias, precios, fechas, clima, «¿quién/cuándo/cuánto…?» sobre el mundo real',
        args: { consulta: 'qué buscar, en pocas palabras, sin signos de pregunta' },
        plantilla: (a) => 'busca ' + a.consulta
    },
    {
        id: 'leer_pagina',
        cuando: 'el usuario dio una URL concreta y quiere que la lea, resuma o le conteste algo sobre ella',
        args: { url: 'la URL tal cual la dio el usuario' },
        opcionales: { pregunta: 'qué quiere saber de la página, si lo dijo' },
        plantilla: (a) => a.pregunta ? ('lee ' + a.url + ' y dime ' + a.pregunta) : ('lee ' + a.url)
    },
    {
        id: 'app_web',
        cuando: 'el usuario quiere abrir una aplicación web (youtube, spotify, mercadolibre…), buscar algo DENTRO de una, o pedirle algo a una IA del navegador (chatgpt, gemini, copilot): generar una imagen, redactar un texto, preguntarle algo',
        args: { sitio: 'nombre de la app o dominio, una sola palabra o dominio' },
        opcionales: {
            busqueda: 'qué buscar dentro de la app, si lo dijo',
            mensaje: 'qué escribirle DENTRO de una app de IA. ÚNICA EXCEPCIÓN a la regla literal: si el usuario te delega el contenido («según tus criterios», «tú decide»), redáctalo TÚ, concreto y vívido, en una sola frase'
        },
        plantilla: (a) => a.mensaje ? ('abre ' + a.sitio + ' y dile ' + a.mensaje)
            : a.busqueda ? ('abre ' + a.sitio + ' y busca ' + a.busqueda) : ('abre ' + a.sitio)
    },
    {
        id: 'documento',
        cuando: 'el usuario quiere un archivo de oficina: word, excel, pdf o una presentación sobre algún tema',
        args: {
            formato: 'uno de: word, excel, pdf, presentacion',
            tema: 'el tema del documento'
        },
        plantilla: (a) => (a.formato === 'presentacion' ? 'hazme una presentacion sobre ' : ('hazme un ' + a.formato + ' sobre ')) + a.tema
    },
    {
        id: 'pagina_web',
        cuando: 'el usuario quiere una página web o un sitio sobre algún tema (también sobre la propia Marionett)',
        args: { tema: 'el tema de la página; si es sobre Marionett, pon exactamente: ti' },
        plantilla: (a) => 'crea una página web sobre ' + a.tema
    },
    {
        id: 'recordatorio',
        cuando: 'el usuario quiere que le avisen de algo después: «no me dejes olvidar», «avísame en/a las…»',
        args: {
            que: 'qué hay que recordarle',
            cuando: 'cuándo, tal cual lo dijo: «en 20 minutos», «a las 3 pm»'
        },
        plantilla: (a) => 'recuérdame ' + a.que + ' ' + a.cuando
    },
    {
        id: 'cuenta',
        cuando: 'el usuario quiere que Marionett maneje cuentas o contraseñas: entrar/iniciar sesión en un sitio, crearse una cuenta, generar o recordar una contraseña',
        args: {
            orden: 'UNA de estas, literal (con el sitio que dijo): inicia sesión en <sitio> | regístrate en <sitio> | genera una contraseña para <sitio> | recupera la contraseña de <sitio> | busca el correo de <sitio> | revisa mi correo | mis cuentas'
        },
        plantilla: (a) => a.orden
    },
    {
        id: 'pc',
        cuando: 'el usuario quiere controlar ESTA computadora, dicho de cualquier forma: volumen o sonido, la música que suena (pausar, cambiar de canción), captura de pantalla, la hora o fecha de HOY, el estado del equipo (batería, RAM, disco), bloquear la pantalla, apagar/reiniciar/suspender, o cancelar un apagado',
        args: {
            orden: 'UNA de estas, literal: sube el volumen | baja el volumen | silénciate | pausa la música | siguiente canción | canción anterior | captura la pantalla | qué hora es | qué fecha es hoy | cómo está la pc | bloquea la pantalla | apaga la pc | reinicia la pc | suspende la pc | cancela el apagado'
        },
        plantilla: (a) => a.orden
    },
    {
        id: 'charlar',
        cuando: 'nada de lo anterior: conversación, opiniones, afecto, preguntas sobre la propia Marionett',
        args: {},
        plantilla: null
    }
];

const SISTEMA_ENRUTADORA =
    'Eres el instinto de Marionett, una asistente de escritorio. Te llega UN mensaje del usuario ' +
    'y decides qué herramienta sirve. Respondes SOLO un JSON, sin explicación, sin markdown: ' +
    '{"herramienta":"<id>","argumentos":{...}}.\n\nHERRAMIENTAS:\n' +
    CATALOGO.map((h) => {
        const args = Object.assign({}, h.args, h.opcionales || {});
        const lista = Object.entries(args).map(([k, v]) => k + ' = ' + v).join('; ');
        return '- ' + h.id + ': ' + h.cuando + (lista ? '. Argumentos: ' + lista : '');
    }).join('\n') +
    '\n\nREGLAS: extrae los argumentos LITERALMENTE del mensaje (no inventes URLs ni temas). ' +
    'Si dudas entre una herramienta y charlar, elige charlar. Los argumentos opcionales ' +
    'solo van si el usuario los dijo — salvo la excepción marcada en «mensaje»: cuando el ' +
    'usuario delega la creatividad, redactar ese texto es TU trabajo, no motivo de charla.';

/* ------------------------------------------------------------------ */
/* Prefiltro: la charla pura no paga LLM                               */
/* ------------------------------------------------------------------ */

const PISTAS_ACCION = new RegExp(
    '\\b(busca|buscar|averigua|investiga|consulta|revisa|mira|entérate|enterate|' +
    'cuando|cuándo|cuanto|cuánto|cuanta|cuánta|quien|quién|donde|dónde|cual|cuál|por que|por qué|que paso|qué pasó|' +
    'precio|clima|tiempo|noticia|noticias|último|ultima|última|hoy|ayer|actual|' +
    'abre|abrir|pon|ponme|lee|leer|resume|resumen|articulo|artículo|pagina|página|web|internet|url|http|www\\.|' +
    'hazme|crea|genera|prepara|documento|informe|word|excel|pdf|presentacion|presentación|diapositivas|' +
    'recuerdame|recuérdame|avisame|avísame|no me dejes olvidar|' +
    'youtube|spotify|netflix|wikipedia|google|mercadolibre|twitch|gmail|' +
    'chatgpt|chat gpt|gemini|copilot|perplexity|deepseek|claude|imagen|dibuja|genera|escribele|escríbele|dile|preguntale|pregúntale|pidele|pídele|' +
    'volumen|sonido|audio|mute|silencia|silencio|pausa|cancion|canción|musica|música|' +
    'captura|pantallazo|screenshot|bateria|batería|disco|ram|pantalla|' +
    'apaga|apagar|reinicia|suspende|bloquea|hora|fecha|' +
    'contrase[ñn]a|clave|cuenta|sesi[oó]n|registrate|reg[ií]strate|login|loguea|llavero)\\b', 'i');

/** ¿Vale la pena preguntarle al cerebro? Charla corta y sin pistas, no. */
function parecePedido(texto) {
    const t = String(texto || '').trim();
    // E12h: palabras sueltas que SON un pedido obvio («clima» del 26/11
    // cayó al chat por medir menos de 8 letras).
    if (/^(clima|tiempo|noticias)$/i.test(t)) return true;
    if (t.length < 8) return false;
    return PISTAS_ACCION.test(t) || (t.includes('?') && t.length >= 15);
}

/* ------------------------------------------------------------------ */
/* Validación paranoica de la elección del LLM                         */
/* ------------------------------------------------------------------ */

/** Primer objeto JSON balanceado dentro de un texto con ruido. */
function extraerJson(texto) {
    const s = String(texto || '');
    const ini = s.indexOf('{');
    if (ini < 0) return null;
    let nivel = 0, enCadena = false, escapada = false;
    for (let i = ini; i < s.length; i++) {
        const c = s[i];
        if (enCadena) {
            if (escapada) escapada = false;
            else if (c === '\\') escapada = true;
            else if (c === '"') enCadena = false;
            continue;
        }
        if (c === '"') enCadena = true;
        else if (c === '{') nivel++;
        else if (c === '}') {
            nivel--;
            if (nivel === 0) {
                try { return JSON.parse(s.slice(ini, i + 1)); } catch (_e) { return null; }
            }
        }
    }
    return null;
}

const FORMATOS_DOC = new Set(['word', 'excel', 'pdf', 'presentacion']);

/** Elección del LLM → orden canónica verificada, o null (= charla). */
function validar(eleccion) {
    if (!eleccion || typeof eleccion !== 'object') return null;
    const def = CATALOGO.find((h) => h.id === eleccion.herramienta);
    if (!def || !def.plantilla) return null;                     // charlar o desconocida
    const crudos = (eleccion.argumentos && typeof eleccion.argumentos === 'object') ? eleccion.argumentos : {};
    const a = {};
    for (const [clave, valor] of Object.entries(crudos)) {
        if (typeof valor !== 'string') continue;
        const limpio = valor.replace(/\s+/g, ' ').trim();
        if (limpio && limpio.length <= 300) a[clave] = limpio;
    }
    for (const requerido of Object.keys(def.args)) {
        if (!a[requerido]) return null;                          // argumento inventado o vacío → charla
    }
    if (def.id === 'leer_pagina' && !/^(https?:\/\/|www\.)\S+$/i.test(a.url)) return null;
    if (def.id === 'app_web' && !/^[a-z0-9][a-z0-9.-]{1,60}$/i.test(a.sitio)) return null;
    if (def.id === 'documento') {
        a.formato = a.formato.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        if (a.formato === 'powerpoint' || a.formato === 'pptx' || a.formato === 'diapositivas') a.formato = 'presentacion';
        if (!FORMATOS_DOC.has(a.formato)) return null;
    }
    // E12d: la orden de PC que el LLM proponga la VERIFICA el módulo
    // determinista — si sistema.interpretar no la entiende, no existe
    // (jamás un «formatea el disco» inventado se cuela por aquí).
    if (def.id === 'pc' && !ordenSistema.interpretar(a.orden)) return null;
    // E12f: ídem con cuentas — la canónica debe entenderla el piloto
    // (login/registro) o el llavero (claves); si no, no existe.
    if (def.id === 'cuenta') {
        const o = pilotoWeb.interpretar(a.orden);
        const esDelPiloto = !!(o && ['login', 'registro', 'correo', 'recuperar', 'ponerClave'].includes(o.accion));
        if (!esDelPiloto && !llavero.entiende(a.orden)) return null;
    }
    return { herramienta: def.id, orden: def.plantilla(a) };
}

/* ------------------------------------------------------------------ */
/* La decisión completa                                                */
/* ------------------------------------------------------------------ */

/**
 * ¿Alguna herramienta sirve para este mensaje? → {herramienta, orden}
 * para reentrar por la cadena, o null (que siga al chat normal).
 * io = { consultar(sistema, prompt) → {ok, texto} }.
 */
async function decidir(texto, io) {
    if (!parecePedido(texto)) return null;
    if (!io || typeof io.consultar !== 'function') return null;
    let r;
    try { r = await io.consultar(SISTEMA_ENRUTADORA, 'MENSAJE DEL USUARIO:\n' + String(texto).slice(0, 500)); }
    catch (_e) { return null; }
    if (!r || !r.ok) return null;
    return validar(extraerJson(r.texto));
}

module.exports = { CATALOGO, SISTEMA_ENRUTADORA, parecePedido, extraerJson, validar, decidir };
