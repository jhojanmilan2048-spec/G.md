/**
 * PULIDORA (E11e) — cortesía fuera, orden adentro.
 *
 * Queja real del usuario (26/11): «aunque estén escritas bien, no
 * entiende el comando». Cierto: los oficios exigen imperativo PELADO al
 * inicio («busca…», «abre…»); un «oye Marionett, ¿puedes buscar…
 * por favor?» los esquiva a todos y cae al LLM, que inventa.
 *
 * La Pulidora convierte DETERMINISTA la frase cortés en la orden seca
 * que los regex entienden, ANTES de recorrer la cadena:
 *
 *   «Marionett, ¿podrías buscar info del Misti porfa?»
 *        → «busca info del Misti»
 *
 * Reglas: solo pela y conjuga; JAMÁS inventa palabras que no estaban.
 * El historial guarda la frase original del usuario (esto es interno).
 */
'use strict';

/* Vocativos y muletillas de arranque (se pelan repetidamente). */
const RE_VOCATIVO = /^(?:oye|oe|ey|hey|hola|a ver|haber|mira|marionett?e?|amiga|porfa(?:vor)?|por favor|ya pues|dale)[,:\s]+/i;

/* Envolturas de cortesía: «puedes / podrías / quiero que / necesito que /
 * me haces el favor de / serías capaz de …» (+ «que» suelto). */
const RE_CORTESIA = /^(?:¿\s*)?(?:me\s+)?(?:puedes|podr[ií]as|podras|quieres|te\s+pido\s+que|te\s+encargo\s+que|quiero\s+que|quisiera\s+que|necesito\s+que|me\s+gustar[ií]a\s+que|hazme\s+el\s+favor\s+de|me\s+haces\s+el\s+favor\s+de|ser[ií]as\s+capaz\s+de|ayudame\s+a|ay[uú]dame\s+a)\s+/i;

/* Cola de cortesía: «… por favor / porfa / porfis / porfavor / please / ya». */
const RE_COLA = /[,;\s]+(?:por\s*favor|porfa(?:s|vor)?|porfis|please|ya|gracias)\s*$/i;

/* Infinitivo o subjuntivo inicial → imperativo que los oficios conocen. */
const VERBOS = [
    [/^busques?\b|^buscar\b|^buscarme\b/i, 'busca'],
    [/^investigues\b|^investigar\b/i, 'investiga'],
    [/^averig[uü]es\b|^averiguar\b/i, 'averigua'],
    [/^abras\b|^abrir(?:me)?\b/i, 'abre'],
    [/^cierres\b|^cerrar\b/i, 'cierra'],
    [/^leas\b|^leer(?:me)?\b/i, 'lee'],
    [/^crees\b|^crear(?:me)?\b/i, 'crea'],
    [/^hagas\b|^hacer(?:me)?\b/i, 'hazme'],
    [/^generes\b|^generar\b/i, 'genera'],
    [/^escribas\b|^escribir(?:me)?\b/i, 'escribe'],
    [/^pongas\b|^poner(?:me)?\b/i, 'pon'],
    [/^recuerdes\b|^recordarme\b/i, 'recuérdame']
];

/* Dentro de combos: «abre youtube y buscar/poner lofi» → «y busca/pon». */
const COMBOS = [
    [/\by\s+buscar\b/gi, 'y busca'],
    [/\by\s+poner(?:me)?\b/gi, 'y pon'],
    [/\by\s+busques\b/gi, 'y busca'],
    [/\by\s+pongas\b/gi, 'y pon'],
    [/\by\s+(?:dar(?:le)?|des)\s+al?\b/gi, 'y dale al']
];

/* «quiero/necesito un word sobre X» (sin verbo de hacer) → «hazme un…». */
const RE_QUIERO_COSA = /^(?:quiero|quisiera|necesito|me\s+falta)\s+(un|una)\s+(word|excel|pdf|presentacion|presentación|powerpoint|p[aá]gina\s+web)\b/i;

/**
 * Frase cortés → orden seca para la cadena. Devuelve el texto pulido
 * (si no hay nada que pelar, vuelve idéntico).
 */
function pulir(texto) {
    let t = String(texto || '').trim();
    if (!t) return t;
    // A2: colapsa rachas largas de espacios (lineal) y acota: sin esto
    // RE_COLA con40k espacios retrocede en cuadrático (798 ms → ~0).
    t = t.replace(/\s{256,}/g, ' ');
    if (t.length > 8192) t = t.slice(0, 8192);
    // Signos de pregunta/exclamación envolventes no cambian la intención.
    t = t.replace(/^[¡¿]+/, '').replace(/[?!¡¿]+$/, '').trim();
    // Vocativos encadenados: «oye marionett, porfa, …»
    for (let i = 0; i < 4; i++) {
        const antes = t;
        t = t.replace(RE_VOCATIVO, '').trim();
        if (t === antes) break;
    }
    // Envoltura de cortesía (una o dos: «puedes por favor buscar…»).
    for (let i = 0; i < 2; i++) {
        const antes = t;
        t = t.replace(RE_CORTESIA, '').trim();
        t = t.replace(/^(?:por\s+favor|porfa)\s+/i, '').trim();
        if (t === antes) break;
    }
    // Cola de cortesía.
    t = t.replace(RE_COLA, '').trim();
    // «quiero un word sobre X» → «hazme un word sobre X».
    const q = RE_QUIERO_COSA.exec(t);
    if (q) t = t.replace(/^(?:quiero|quisiera|necesito|me\s+falta)\s+/i, 'hazme ');
    // Verbo inicial a imperativo.
    for (const [re, imperativo] of VERBOS) {
        if (re.test(t)) { t = t.replace(re, imperativo); break; }
    }
    // Conjugaciones dentro de combos «… y buscar …».
    for (const [re, seco] of COMBOS) t = t.replace(re, seco);
    return t.replace(/\s+/g, ' ').trim();
}

/* ------------------------------------------------------------------ */
/* Ayuda global: «¿qué sabes hacer?» merece un catálogo, no un invento */
/* ------------------------------------------------------------------ */

const RE_AYUDA_GLOBAL = /^(?:ayuda|que\s+(?:puedes|sabes)\s+hacer|cuales\s+son\s+tus\s+comandos|tus\s+comandos|lista\s+de\s+comandos|como\s+te\s+uso|que\s+comandos\s+(?:tienes|hay|aceptas))$/;

const CATALOGO_AYUDA =
    'Esto es lo que sé hacer (dímelo natural, yo entiendo la cortesía):\n' +
    'Investigar: «busca la erupción del Ubinas» — 3 fuentes, respuesta con citas. «¿Cómo va la búsqueda?» te digo.\n' +
    'Leer la web: «lee https://… y dime X» — resumen fiel de la página.\n' +
    'Pilotar apps: «abre youtube y busca lofi y pon el primero», «¿qué ves?», «pon el 2», «cierra la ventana». ' +
    'Y hablo con las IA: «abre chatgpt y pídele una imagen de un paisaje» (o «según tus criterios» y yo redacto el pedido).\n' +
    'Oficina: «hazme un word/excel/pdf/presentación sobre X» (con fotos y fórmulas de verdad).\n' +
    '«crea una página web sobre X» (o sobre mí) — la abro en tu navegador.\n' +
    'Archivos: «ordena mis descargas», «¿dónde pusiste X?», «limpia el disco», «escanea mis descargas».\n' +
    'Video: «corta X de 0:10 a 1:30», «extrae el audio», «subtitula X».\n' +
    '«recuérdame X en 20 minutos», tareas programadas, y misiones de escritorio.\n' +
    'PC: «sube/baja el volumen», «pausa la música», «siguiente canción», «captura la pantalla», ' +
    '«¿qué hora es?», «¿cómo está la pc?», «bloquea la pantalla», «apaga la pc» (pido confirmación) — ' +
    'dilo como te salga: «ponle mute», «quiero apagar la compu» también funcionan.\n' +
    'Cuentas: «genera una contraseña para X», «guarda mi cuenta de X usuario U clave C», «inicia sesión en X» ' +
    '(la escribo yo; encuentro la puerta aunque diga «Acceder» o «Sign in»), «regístrate en X» (lleno el formulario; ' +
    'el botón final es tuyo), «recupera la contraseña de X» u «olvidé mi contraseña de X» (MISIÓN completa: aprieto ' +
    '«olvidé», vigilo tu Gmail, abro el enlace y dejo clave nueva cifrada), «busca el correo de X» / «revisa mi correo», ' +
    '«pon la clave (nueva) de X aquí», «mis cuentas». Todo cifrado con tu Windows; las claves JAMÁS pasan por mis cerebros.\n' +
    'Humores: «personalidad tsundere / cálida» (también «modo cálido», «vuelve a ser tsundere»).\n' +
    'Memoria: «recuerda que…», «¿qué recuerdas de mí?» — y yo sola aprendo de ti y tramo proyectos ' +
    '(«¿qué estás pensando?», «tus proyectos», «no inicies proyectos» me frena).\n' +
    'Si digo que no entiendo algo que debería saber, pásame la frase exacta: así me enseñan.';

/** «¿qué sabes hacer?» → catálogo honesto; otra cosa → null. */
function responderAyuda(textoLlano) {
    return RE_AYUDA_GLOBAL.test(String(textoLlano || '').trim()) ? CATALOGO_AYUDA : null;
}

module.exports = { pulir, responderAyuda, RE_AYUDA_GLOBAL, CATALOGO_AYUDA };
