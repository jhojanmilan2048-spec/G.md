/**
 * El PILOTO de aplicaciones web (E10d, primera entrega): Marionett abre
 * una app web EN UNA VENTANA DE VERDAD (tú la ves) y escribe por ti en
 * su buscador: «abre youtube y busca lofi para estudiar».
 *
 * Módulo PURO: aquí viven el intérprete de órdenes, el mapa de apps
 * conocidas y el GUION de JavaScript que se inyecta en la página para
 * encontrar el cajón de búsqueda, escribir y enviar. La ventana real
 * (BrowserWindow) vive en main.js detrás de io = { abrir, inyectar,
 * cerrar, estaAbierta } — fina y reemplazable.
 *
 * Nada de LLM: encontrar el buscador de una página es trabajo
 * determinista (heurística de selectores), no de imaginación.
 */
'use strict';

const lector = require('./lector');

/* ------------------------------------------------------------------ */
/* Apps conocidas (nombre hablado → URL)                               */
/* ------------------------------------------------------------------ */

const CONOCIDAS = {
    youtube: 'https://www.youtube.com',
    google: 'https://www.google.com',
    wikipedia: 'https://es.wikipedia.org',
    gmail: 'https://mail.google.com',
    outlook: 'https://outlook.live.com',
    whatsapp: 'https://web.whatsapp.com',
    spotify: 'https://open.spotify.com',
    netflix: 'https://www.netflix.com',
    twitch: 'https://www.twitch.tv',
    amazon: 'https://www.amazon.com',
    mercadolibre: 'https://www.mercadolibre.com.pe',
    facebook: 'https://www.facebook.com',
    instagram: 'https://www.instagram.com',
    tiktok: 'https://www.tiktok.com',
    maps: 'https://www.google.com/maps',
    github: 'https://github.com',
    // E12e: apps de IA — con ellas no se «busca», se CONVERSA.
    chatgpt: 'https://chatgpt.com',
    gemini: 'https://gemini.google.com',
    copilot: 'https://copilot.microsoft.com',
    perplexity: 'https://www.perplexity.ai',
    deepseek: 'https://chat.deepseek.com',
    claude: 'https://claude.ai'
};

/** E12e: sitios donde el cajón es un CHAT: «abre chatgpt y <lo que sea>»
 *  se le escribe tal cual (generar imágenes, redactar, preguntar). */
const CHARLABLES = new Set(['chatgpt', 'gemini', 'copilot', 'perplexity', 'deepseek', 'claude']);

/** «youtube» → URL conocida; «algo.com» → https://algo.com; si no, null. */
function urlDe(sitio) {
    const s = String(sitio || '').toLowerCase().trim().replace(/^https?:\/\//, '').replace(/\/+$/, '');
    if (CONOCIDAS[s]) return CONOCIDAS[s];
    // Dominio pelado (sin ruta): youtube.com, rpp.pe, open.spotify.com
    if (/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(s)) {
        const url = 'https://' + s;
        return lector.urlSegura(url) ? url : null;
    }
    return null;
}

/* ------------------------------------------------------------------ */
/* Órdenes                                                             */
/* ------------------------------------------------------------------ */

const RE_ABRE_Y_BUSCA = /^(?:abre(?:me)?|entra\s+a|lanza)\s+(?:la\s+)?(?:app\s+|p[aá]gina\s+|web\s+)?([a-z0-9.\-]+)\s+y\s+(?:busca|pon(?:me)?|encuentra)\s+(.+)$/i;

/* --- v2: click en resultados y lectura de la ventana ---------------- */
const ORDINALES = { primero: 1, primer: 1, primera: 1, segundo: 2, segunda: 2, tercero: 3, tercer: 3, tercera: 3, cuarto: 4, quinto: 5, sexto: 6, septimo: 7, octavo: 8, noveno: 9, decimo: 10 };
const RE_SUFIJO_PON = /\s+y\s+(?:pon(?:me)?|abre|reproduce|dale\s+al?)\s+(?:el\s+|la\s+|al\s+)?(primer[oa]?|segund[oa]|tercer[oa]?)(?:\s+(?:resultado|video|v[ií]deo|canci[oó]n|opci[oó]n))?$/i;
const RE_CLICK = /^(?:pon(?:me)?|abre|reproduce|dale\s+al?|click(?:ea)?\s+(?:en\s+)?|pincha\s+(?:en\s+)?|elige|selecciona)\s*(?:el\s+|la\s+|al\s+)?(primer[oa]?|segund[oa]|tercer[oa]?|cuart[oa]|quint[oa]|sext[oa]|septim[oa]|octav[oa]|noven[oa]|decim[oa]|\d{1,2})(?:\s+(?:resultado|video|v[ií]deo|canci[oó]n|opci[oó]n|enlace|link))?$/i;
const RE_LEE_VENTANA = /^(?:qu[eé]\s+(?:ves|hay|aparece|sale|dice)(?:\s+(?:en|ah[ií]))?(?:\s+(?:la\s+)?(?:ventana|p[aá]gina|pantalla))?|lee(?:me)?\s+(?:la\s+)?(?:ventana|p[aá]gina\s+abierta|lo\s+que\s+ves)|dime\s+qu[eé]\s+ves)$/i;

function numeroDe(palabra) {
    const p = String(palabra || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (/^\d{1,2}$/.test(p)) return parseInt(p, 10);
    return ORDINALES[p] || ORDINALES[p.replace(/a$/, 'o')] || null;
}
const RE_BUSCA_EN = /^(?:busca|pon(?:me)?|encuentra)\s+(.+?)\s+en\s+([a-z0-9.\-]+)$/i;
const RE_ABRE = /^(?:abre(?:me)?|entra\s+a|lanza)\s+(?:la\s+)?(?:app\s+|p[aá]gina\s+|web\s+)?([a-z0-9.\-]+)$/i;
const RE_CIERRA = /^(?:cierra|cierra\s+ya)?\s*(?:la\s+)?(?:ventana|navegador|pesta[ñn]a)\s*(?:del?\s+navegador)?$/i;

/**
 * Texto llano → { accion:'abrir'|'cerrar', url, sitio, busqueda? } o null.
 * Solo apps conocidas o dominios pelados: una URL con ruta es de la
 * lectora, no del piloto.
 */
// E12h: el «y» es opcional — «abre gemini dile que genere un dinosaurio»
// (frase real del 26/11 que murió en la Operadora) también vale.
const RE_ABRE_Y_DILE = /^(?:abre(?:me)?|entra\s+a|lanza)\s+(?:la\s+)?(?:app\s+|p[aá]gina\s+|web\s+)?([a-z0-9.\-]+)\s+(?:y\s+)?(?:dile|d[ií]le|escribe(?:le)?|escr[ií]bele|preg[uú]ntale|pregunta|p[ií]dele)\s+(.+)$/i;
const RE_NAVEGADOR = /^(?:abre(?:me)?|lanza)\s+(?:tu\s+|el\s+|mi\s+|un\s+)?(?:nav[ae]gador|browser)$/i;
// OJO: «dile A mi hermano…» es charla humana, no una ventana — se excluye.
const RE_DILE = /^(?:dile|d[ií]le|escr[ií]bele|preg[uú]ntale|p[ií]dele|resp[oó]ndele)\s+(?!al?\s)(?:que\s+)?(.+)$/i;
const RE_ABRE_Y_RESTO = /^(?:abre(?:me)?|entra\s+a|lanza)\s+(?:la\s+)?(?:app\s+|p[aá]gina\s+|web\s+)?([a-z0-9.\-]+)\s+y\s+(.+)$/i;
// E12f: cuentas — el llavero pone las credenciales, el piloto las teclea.
const RE_LOGIN = /^(?:inicia(?:r)?\s+sesi[oó]n|log[uú]?[ée]a(?:te)?|entra\s+a\s+mi\s+cuenta)\s+(?:en\s+|de\s+)?([a-z0-9.\-]+)$/i;
const RE_REGISTRO = /^(?:reg[ií]strate|registrate|crea(?:me)?\s+(?:una\s+)?cuenta|hazme\s+(?:una\s+)?cuenta)\s+(?:en\s+|de\s+)?([a-z0-9.\-]+)$/i;

function interpretar(texto) {
    let t = String(texto || '').trim().replace(/^[¡¿]+/, '').replace(/[.!?¡¿]+$/, '');
    // A2: anti-ReDoS (RE_SUFIJO_PON / «en el navegador» con rachas largas).
    t = t.replace(/\s{256,}/g, ' ');
    if (t.length > 8192) t = t.slice(0, 8192);
    // E12e: «chat gpt» hablado → el token chatgpt que conocemos.
    t = t.replace(/\bchat[\s-]+gpt\b/gi, 'chatgpt');
    // E12g: «abre gemini EN EL NAVEGADOR y…» — la muletilla no estorba.
    t = t.replace(/\s+en\s+(?:el\s+)?(?:navegador|una\s+ventana|brave|chrome|edge)\b/gi, '').replace(/\s+/g, ' ');
    if (/^cierra\b/i.test(t) && RE_CIERRA.test(t.replace(/^cierra\s*/i, 'cierra '))) {
        if (/ventana|navegador|pesta/i.test(t)) return { accion: 'cerrar' };
    }
    // v2: «…y pon el primero» al final de un abre-y-busca.
    let click = null;
    const suf = RE_SUFIJO_PON.exec(t);
    if (suf) { click = numeroDe(suf[1]); t = t.slice(0, suf.index).trim(); }
    // v2: «¿qué ves?» / «lee la ventana» — leer lo que hay en la ventana.
    if (RE_LEE_VENTANA.test(t)) return { accion: 'leer' };
    // v2: «pon el primero» / «click en el 3» — click en un resultado.
    const c = RE_CLICK.exec(t);
    if (c) {
        const n = numeroDe(c[1]);
        if (n) return { accion: 'click', n };
    }
    // E12j: Gmail como herramienta — confirmar registros y buscar correos.
    if (/^(?:revisa|abre|mira|checa)\s+(?:mi|el)\s+correo$/i.test(t)) {
        return { accion: 'correo', busqueda: null, url: CONOCIDAS.gmail };
    }
    let m = /^busca\s+(?:el\s+|los\s+)?correos?\s+de\s+(.+)$/i.exec(t);
    if (m) {
        return { accion: 'correo', busqueda: m[1].trim(),
            url: 'https://mail.google.com/mail/u/0/#search/' + encodeURIComponent(m[1].trim()) };
    }
    // E12j/E12k: «recupera la contraseña de X» u «olvidé mi contraseña
    // de X» — misma misión AUTÓNOMA completa (pedido del 26/11).
    m = /^recupera\s+(?:la\s+)?(?:contrase[ñn]a|clave)\s+de\s+([a-z0-9.\-]+)$/i.exec(t) ||
        /^(?:me\s+)?olvid[eé]\s+(?:la\s+|mi\s+)?(?:contrase[ñn]a|clave)\s+de\s+([a-z0-9.\-]+)$/i.exec(t);
    if (m) {
        const url = urlDe(m[1]) || urlDe(m[1] + '.com');
        if (url) return { accion: 'recuperar', sitio: m[1].toLowerCase(), url };
    }
    // E12j: «pon la clave (nueva) de X aquí» — para el formulario de reset.
    m = /^(?:pon|escribe)\s+(?:la\s+)?(?:clave|contrase[ñn]a)(\s+nueva)?\s+de\s+([a-z0-9.\-]+)(?:\s+aqu[ií])?$/i.exec(t);
    if (m) return { accion: 'ponerClave', sitio: m[2].toLowerCase(), ...(m[1] ? { nueva: true } : {}) };

    // E12h: «abre tu navegador» — mi ventana pilotada, lista para órdenes.
    if (RE_NAVEGADOR.test(t)) {
        return { accion: 'abrir', sitio: 'google', url: CONOCIDAS.google, busqueda: null, navegador: true };
    }
    // E12f: «inicia sesión en github» / «regístrate en spotify». Para
    // cuentas se tolera adivinar el .com: «notion» → notion.com.
    m = RE_LOGIN.exec(t);
    if (m) {
        const url = urlDe(m[1]) || urlDe(m[1] + '.com');
        if (url) return { accion: 'login', sitio: m[1].toLowerCase(), url };
    }
    m = RE_REGISTRO.exec(t);
    if (m) {
        const url = urlDe(m[1]) || urlDe(m[1] + '.com');
        if (url) return { accion: 'registro', sitio: m[1].toLowerCase(), url };
    }
    // E12e: «abre chatgpt y dile/pídele/escríbele …» — conversar, no buscar.
    m = RE_ABRE_Y_DILE.exec(t);
    if (m) {
        const url = urlDe(m[1]);
        if (url) return { accion: 'abrir', sitio: m[1].toLowerCase(), url, busqueda: null, escribir: m[2].trim() };
    }
    m = RE_ABRE_Y_BUSCA.exec(t);
    if (m) {
        const url = urlDe(m[1]);
        if (!url) return null;
        const sitio = m[1].toLowerCase();
        // En una app de IA, «busca X» también es conversación.
        if (CHARLABLES.has(sitio)) return { accion: 'abrir', sitio, url, busqueda: null, escribir: m[2].trim() };
        return { accion: 'abrir', sitio, url, busqueda: m[2].trim(), ...(click ? { click } : {}) };
    }
    m = RE_BUSCA_EN.exec(t);
    if (m) {
        const url = urlDe(m[2]);
        // «busca X en internet/la web» es de la buscadora, no del piloto.
        return url ? { accion: 'abrir', sitio: m[2].toLowerCase(), url, busqueda: m[1].trim(), ...(click ? { click } : {}) } : null;
    }
    // E12e: «abre chatgpt y genera una imagen de…» — en un sitio CHARLABLE,
    // TODO lo que venga tras el «y» es el mensaje, dicho como sea.
    m = RE_ABRE_Y_RESTO.exec(t);
    if (m && CHARLABLES.has(m[1].toLowerCase())) {
        const url = urlDe(m[1]);
        if (url) return { accion: 'abrir', sitio: m[1].toLowerCase(), url, busqueda: null, escribir: m[2].trim() };
    }
    m = RE_ABRE.exec(t);
    if (m) {
        const url = urlDe(m[1]);
        return url ? { accion: 'abrir', sitio: m[1].toLowerCase(), url, busqueda: null } : null;
    }
    // E12e: «escríbele hola» / «pregúntale por X» — sobre la ventana YA abierta.
    m = RE_DILE.exec(t);
    if (m) return { accion: 'escribir', texto: m[1].trim() };
    return null;
}

/* ------------------------------------------------------------------ */
/* El guion que escribe en la página                                   */
/* ------------------------------------------------------------------ */

/**
 * JavaScript que se inyecta en la página abierta: encuentra el cajón de
 * búsqueda VISIBLE (input[type=search], name=q/search_query/query,
 * role=searchbox…), escribe con eventos nativos (los frameworks como
 * React ignoran un .value a secas) y envía con el formulario o Enter.
 * Devuelve true/false para que el piloto avise honesto.
 */
function guionBusqueda(texto) {
    const t = JSON.stringify(String(texto || ''));
    return '(() => {\n' +
        '  const SELECTORES = [\n' +
        '    "input[type=search]", "input[name=q]", "input[name=search_query]",\n' +
        '    "input[name=query]", "input[name=search]", "[role=searchbox]",\n' +
        '    "input[placeholder*=\\"uscar\\"]", "input[placeholder*=\\"earch\\"]",\n' +
        '    "textarea[name=q]"\n' +
        '  ];\n' +
        '  const visible = (e) => { const r = e.getBoundingClientRect(); return r.width > 40 && r.height > 10; };\n' +
        '  let cajon = null;\n' +
        '  for (const sel of SELECTORES) {\n' +
        '    cajon = [...document.querySelectorAll(sel)].find(visible);\n' +
        '    if (cajon) break;\n' +
        '  }\n' +
        '  if (!cajon) return false;\n' +
        '  cajon.focus();\n' +
        '  const dueno = cajon.tagName === "TEXTAREA" ? window.HTMLTextAreaElement : window.HTMLInputElement;\n' +
        '  const poner = Object.getOwnPropertyDescriptor(dueno.prototype, "value").set;\n' +
        '  poner.call(cajon, ' + t + ');\n' +
        '  cajon.dispatchEvent(new Event("input", { bubbles: true }));\n' +
        '  cajon.dispatchEvent(new Event("change", { bubbles: true }));\n' +
        '  setTimeout(() => {\n' +
        '    const f = cajon.closest("form");\n' +
        '    if (f && f.requestSubmit) { f.requestSubmit(); return; }\n' +
        '    for (const tipo of ["keydown", "keypress", "keyup"]) {\n' +
        '      cajon.dispatchEvent(new KeyboardEvent(tipo, { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true }));\n' +
        '    }\n' +
        '  }, 120);\n' +
        '  return true;\n' +
        '})()';
}

/**
 * E12e: escribir en el CHAT de una app de IA. Los cajones de ChatGPT/
 * Gemini no son <input>: son contenteditable (ProseMirror), donde el
 * setter nativo no existe — ahí manda document.execCommand("insertText").
 * Envío: botón de enviar visible y habilitado, o Enter como respaldo.
 */
function guionEscribir(texto) {
    const t = JSON.stringify(String(texto || ''));
    return '(() => {\n' +
        '  const visible = (e) => { const r = e.getBoundingClientRect(); return r.width > 40 && r.height > 14; };\n' +
        '  const SELECTORES = ["#prompt-textarea", "textarea[placeholder]", "textarea",\n' +
        '    "[contenteditable=true][role=textbox]", "[contenteditable=true]", "input[type=text]"];\n' +
        '  let cajon = null;\n' +
        '  for (const sel of SELECTORES) { cajon = [...document.querySelectorAll(sel)].find(visible); if (cajon) break; }\n' +
        '  if (!cajon) return false;\n' +
        '  cajon.focus();\n' +
        '  if (cajon.isContentEditable) {\n' +
        '    document.execCommand("selectAll", false, null);\n' +
        '    document.execCommand("insertText", false, ' + t + ');\n' +
        '  } else {\n' +
        '    const dueno = cajon.tagName === "TEXTAREA" ? window.HTMLTextAreaElement : window.HTMLInputElement;\n' +
        '    Object.getOwnPropertyDescriptor(dueno.prototype, "value").set.call(cajon, ' + t + ');\n' +
        '    cajon.dispatchEvent(new Event("input", { bubbles: true }));\n' +
        '    cajon.dispatchEvent(new Event("change", { bubbles: true }));\n' +
        '  }\n' +
        '  setTimeout(() => {\n' +
        '    const BOTONES = ["button[data-testid*=send]", "button[aria-label*=nviar]",\n' +
        '      "button[aria-label*=end]", "button[aria-label*=ubmit]", "form button[type=submit]"];\n' +
        '    for (const sel of BOTONES) {\n' +
        '      const b = [...document.querySelectorAll(sel)].find((e) => visible(e) && !e.disabled);\n' +
        '      if (b) { b.click(); return; }\n' +
        '    }\n' +
        '    for (const tipo of ["keydown", "keypress", "keyup"]) {\n' +
        '      cajon.dispatchEvent(new KeyboardEvent(tipo, { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true }));\n' +
        '    }\n' +
        '  }, 400);\n' +
        '  return true;\n' +
        '})()';
}

/**
 * E12j: encontrar LA PUERTA. El 26/11 el registro fracasó porque el
 * guion esperaba «Sign up» y la página decía «Acceder» (¡español!).
 * Este guion busca el botón/enlace de entrada en ESPAÑOL E INGLÉS,
 * lo clickea y devuelve true/false. Prefiere el texto MÁS CORTO que
 * matchee (el «Acceder» pelado le gana a párrafos que lo mencionan).
 */
const PUERTAS = {
    login: 'iniciar sesi[oó]n|acceder|acceso|entrar|ingresar|identif[ií]cate|mi cuenta|sign ?in|log ?in',
    registro: 'crear (una )?cuenta|crea tu cuenta|reg[ií]strate|registrarse|registrarme|registro|[uú]nete|sign ?up|create account|register|get started|empezar gratis',
    olvido: 'olvid(aste|é|e|o)? ?(tu|mi|la)? ?(contrase[ñn]a|clave)?|forgot|recuperar|restablecer|reset',
    guardar: 'guardar|cambiar|restablecer|actualizar|confirmar|continuar|continue|save|change|reset|submit'
};

function guionPuerta(tipo) {
    const re = PUERTAS[tipo] || PUERTAS.login;
    return '(() => {\n' +
        '  const re = new RegExp(' + JSON.stringify(re) + ', "i");\n' +
        '  const visible = (e) => { const r = e.getBoundingClientRect(); return r.width > 20 && r.height > 8; };\n' +
        '  const cand = [...document.querySelectorAll("a, button, [role=button], input[type=submit]")]\n' +
        '    .map((e) => ({ e, txt: ((e.textContent || e.value || e.getAttribute("aria-label") || "")).replace(/\\s+/g, " ").trim() }))\n' +
        '    .filter((c) => c.txt && c.txt.length <= 60 && visible(c.e) && re.test(c.txt))\n' +
        '    .sort((a, b) => a.txt.length - b.txt.length);\n' +
        '  if (!cand.length) return false;\n' +
        '  cand[0].e.scrollIntoView({ block: "center" });\n' +
        '  cand[0].e.click();\n' +
        '  return true;\n' +
        '})()';
}

/** E12j: llenar SOLO los campos de clave visibles (reset / clave nueva). */
function guionPonClave(clave) {
    const c = JSON.stringify(String(clave || ''));
    return '(() => {\n' +
        '  const visible = (e) => { const r = e.getBoundingClientRect(); return r.width > 40 && r.height > 10; };\n' +
        '  let n = 0;\n' +
        '  for (const el of document.querySelectorAll("input[type=password]")) {\n' +
        '    if (!visible(el)) continue;\n' +
        '    el.focus();\n' +
        '    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set.call(el, ' + c + ');\n' +
        '    el.dispatchEvent(new Event("input", { bubbles: true }));\n' +
        '    el.dispatchEvent(new Event("change", { bubbles: true }));\n' +
        '    n++;\n' +
        '  }\n' +
        '  return n;\n' +
        '})()';
}

/* E12k — misión «olvidé mi contraseña»: los guiones de Gmail. */

/** Abre el correo más reciente que mencione al sitio (filas tr.zA de Gmail). */
function guionAbrirCorreo(sitio) {
    const s = JSON.stringify(String(sitio || '').toLowerCase());
    return '(() => {\n' +
        '  const filas = [...document.querySelectorAll("tr.zA")];\n' +
        '  if (!filas.length) return false;\n' +
        '  const mia = filas.find((f) => (f.textContent || "").toLowerCase().includes(' + s + ')) || filas[0];\n' +
        '  mia.click();\n' +
        '  return true;\n' +
        '})()';
}

/** Dentro del correo abierto: clickea el enlace de restablecimiento. */
function guionEnlaceReset() {
    return '(() => {\n' +
        '  const re = /restablec|recuper|reset|password|contrase|cambiar|verify|confirm/i;\n' +
        '  const visible = (e) => { const r = e.getBoundingClientRect(); return r.width > 10 && r.height > 8; };\n' +
        '  const a = [...document.querySelectorAll("a[href^=http]")].find((e) => visible(e) && (re.test(e.textContent || "") || re.test(e.href)));\n' +
        '  if (!a) return false;\n' +
        '  a.click();\n' +
        '  return a.href;\n' +
        '})()';
}

/** ¿Cuántos campos de clave hay a la vista? (antes de renovar nada). */
function guionContarClaves() {
    return '(() => { /*contar*/\n' +
        '  const visible = (e) => { const r = e.getBoundingClientRect(); return r.width > 40 && r.height > 10; };\n' +
        '  return [...document.querySelectorAll("input[type=password]")].filter(visible).length;\n' +
        '})()';
}

/**
 * E12f: iniciar sesión. Llena usuario y clave con setters nativos y
 * envía. Si la página es de DOS pasos (primero el correo, botón
 * «Siguiente», luego la clave), llena lo visible y devuelve "paso1":
 * el piloto espera y vuelve a entrar solo por la clave.
 * Devuelve: "ok" | "paso1" | false. Credenciales SIEMPRE en JSON.stringify.
 */
function guionLogin(usuario, clave) {
    const u = JSON.stringify(String(usuario || ''));
    const c = JSON.stringify(String(clave || ''));
    return '(() => {\n' +
        '  const visible = (e) => { const r = e.getBoundingClientRect(); return r.width > 40 && r.height > 10; };\n' +
        '  const pon = (el, v) => {\n' +
        '    el.focus();\n' +
        '    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set.call(el, v);\n' +
        '    el.dispatchEvent(new Event("input", { bubbles: true }));\n' +
        '    el.dispatchEvent(new Event("change", { bubbles: true }));\n' +
        '  };\n' +
        '  const pass = [...document.querySelectorAll("input[type=password]")].find(visible);\n' +
        '  const SEL_USUARIO = ["input[type=email]", "input[autocomplete=username]", "input[name*=user]",\n' +
        '    "input[name*=mail]", "input[name*=login]", "input[id*=user]", "input[id*=mail]", "input[type=text]"];\n' +
        '  let user = null;\n' +
        '  for (const sel of SEL_USUARIO) { user = [...document.querySelectorAll(sel)].find(visible); if (user) break; }\n' +
        '  const enviar = (el) => {\n' +
        '    const f = el.closest("form");\n' +
        '    const boton = [...document.querySelectorAll("button, input[type=submit]")].find((b) =>\n' +
        '      visible(b) && !b.disabled && (b.type === "submit" || /siguiente|next|continuar|continue|entrar|ingresar|sign in|log ?in|acceder|enviar|send|restablecer|recuperar|reset/i.test(b.textContent || b.value || "")));\n' +
        '    if (boton) { boton.click(); return; }\n' +
        '    if (f && f.requestSubmit) { f.requestSubmit(); return; }\n' +
        '    for (const tipo of ["keydown", "keypress", "keyup"]) {\n' +
        '      el.dispatchEvent(new KeyboardEvent(tipo, { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true }));\n' +
        '    }\n' +
        '  };\n' +
        '  if (pass) {\n' +
        '    if (user && user !== pass) pon(user, ' + u + ');\n' +
        '    pon(pass, ' + c + ');\n' +
        '    setTimeout(() => enviar(pass), 300);\n' +
        '    return "ok";\n' +
        '  }\n' +
        '  if (user) { pon(user, ' + u + '); setTimeout(() => enviar(user), 300); return "paso1"; }\n' +
        '  return false;\n' +
        '})()';
}

/** E12f paso 2: solo la clave (la página de dos pasos ya pidió el correo). */
function guionClaveSola(clave) {
    const c = JSON.stringify(String(clave || ''));
    return '(() => {\n' +
        '  const visible = (e) => { const r = e.getBoundingClientRect(); return r.width > 40 && r.height > 10; };\n' +
        '  const pass = [...document.querySelectorAll("input[type=password]")].find(visible);\n' +
        '  if (!pass) return false;\n' +
        '  pass.focus();\n' +
        '  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set.call(pass, ' + c + ');\n' +
        '  pass.dispatchEvent(new Event("input", { bubbles: true }));\n' +
        '  pass.dispatchEvent(new Event("change", { bubbles: true }));\n' +
        '  setTimeout(() => {\n' +
        '    const boton = [...document.querySelectorAll("button, input[type=submit]")].find((b) =>\n' +
        '      visible(b) && !b.disabled && (b.type === "submit" || /siguiente|next|entrar|ingresar|sign in|log ?in|acceder/i.test(b.textContent || b.value || "")));\n' +
        '    if (boton) { boton.click(); return; }\n' +
        '    for (const tipo of ["keydown", "keypress", "keyup"]) {\n' +
        '      pass.dispatchEvent(new KeyboardEvent(tipo, { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true }));\n' +
        '    }\n' +
        '  }, 300);\n' +
        '  return true;\n' +
        '})()';
}

/**
 * E12f: registro. Llena correo, usuario y TODAS las claves visibles
 * (clave + confirmación) pero NO envía: los términos, el captcha y el
 * botón final son del usuario — autonomía sí, suplantación no.
 */
function guionRegistro(correo, usuario, clave) {
    const co = JSON.stringify(String(correo || ''));
    const us = JSON.stringify(String(usuario || ''));
    const c = JSON.stringify(String(clave || ''));
    return '(() => {\n' +
        '  const visible = (e) => { const r = e.getBoundingClientRect(); return r.width > 40 && r.height > 10; };\n' +
        '  const pon = (el, v) => {\n' +
        '    el.focus();\n' +
        '    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set.call(el, v);\n' +
        '    el.dispatchEvent(new Event("input", { bubbles: true }));\n' +
        '    el.dispatchEvent(new Event("change", { bubbles: true }));\n' +
        '  };\n' +
        '  let llenados = 0;\n' +
        '  for (const el of document.querySelectorAll("input[type=email], input[name*=mail], input[id*=mail]")) {\n' +
        '    if (visible(el)) { pon(el, ' + co + '); llenados++; }\n' +
        '  }\n' +
        '  for (const el of document.querySelectorAll("input[autocomplete=username], input[name*=user]:not([type=password]), input[id*=user]:not([type=password])")) {\n' +
        '    if (visible(el) && !el.value) { pon(el, ' + us + '); llenados++; }\n' +
        '  }\n' +
        '  for (const el of document.querySelectorAll("input[type=password]")) {\n' +
        '    if (visible(el)) { pon(el, ' + c + '); llenados++; }\n' +
        '  }\n' +
        '  return llenados;\n' +
        '})()';
}

/* ------------------------------------------------------------------ */
/* v2 — ver y clickear: los guiones comparten los MISMOS candidatos    */
/* ------------------------------------------------------------------ */

/** JS (texto) que calcula los enlaces candidatos de la página, SIEMPRE
 *  igual: así el enlace [2] que ella te lee es el [2] que clickea. */
const JS_CANDIDATOS =
    '  const visibles = (e) => { const r = e.getBoundingClientRect(); return r.width > 30 && r.height > 8; };\n' +
    '  const vistos = new Set();\n' +
    '  const candidatos = [];\n' +
    '  for (const a of document.querySelectorAll("a[href]")) {\n' +
    '    const txt = (a.textContent || "").replace(/\\s+/g, " ").trim();\n' +
    '    const href = a.href || "";\n' +
    '    if (txt.length < 8 || !/^https?:/.test(href) || !visibles(a)) continue;\n' +
    '    if (vistos.has(href)) continue;\n' +
    '    vistos.add(href);\n' +
    '    candidatos.push({ el: a, txt: txt.slice(0, 120), href });\n' +
    '    if (candidatos.length >= 15) break;\n' +
    '  }\n';

/** Extrae lo que la ventana VE: título, url, texto visible y enlaces. */
function guionExtraer() {
    return '(() => {\n' +
        JS_CANDIDATOS +
        '  const cuerpo = (document.body && document.body.innerText || "").replace(/\\s+/g, " ").trim().slice(0, 6000);\n' +
        '  return { titulo: document.title || "", url: location.href,\n' +
        '           texto: cuerpo,\n' +
        '           enlaces: candidatos.map((c, i) => ({ n: i + 1, texto: c.txt, href: c.href })) };\n' +
        '})()';
}

/** Click REAL en el candidato n (1-based). true/false honesto. */
function guionClick(n) {
    const i = Math.max(1, parseInt(n, 10) || 1) - 1;
    return '(() => {\n' +
        JS_CANDIDATOS +
        '  const elegido = candidatos[' + i + '];\n' +
        '  if (!elegido) return false;\n' +
        '  elegido.el.scrollIntoView({ block: "center" });\n' +
        '  elegido.el.click();\n' +
        '  return true;\n' +
        '})()';
}

const SISTEMA_VENTANA =
    'Eres Marionett mirando SU PROPIA ventana del navegador. Te paso el título, la URL, el texto ' +
    'visible y los enlaces numerados. Cuenta en 2–5 frases qué hay (si son resultados, nómbralos ' +
    'con su número [n] para que el usuario pueda decir «pon el 2»). SOLO lo que está en el ' +
    'material; si está vacío o pide iniciar sesión, dilo tal cual. Español natural, sin listas largas.';

/* ------------------------------------------------------------------ */
/* La puerta                                                           */
/* ------------------------------------------------------------------ */

let tareaEnCurso = null;   // visible para las pruebas

/* E12k: paciencia con el correo de recuperación (~1 min en total). */
const INTENTOS_CORREO = 5;
const ESPERA_CORREO_MS = 12000;

/**
 * Mensaje → respuesta inmediata (string) o null si no es del piloto.
 * io = { abrir(url) → Promise, inyectar(js) → Promise<resultado>,
 *        cerrar(), estaAbierta() } — la ventana real vive en main.js.
 */
function procesarMensaje(config, texto, io) {
    const orden = interpretar(texto);
    if (orden === null) return null;

    if (orden.accion === 'cerrar') {
        if (!io.estaAbierta()) return 'No tengo ninguna ventana abierta.';
        io.cerrar();
        return 'Listo, cerré la ventana.';
    }

    const dormir = io.dormir || ((ms) => new Promise((r) => setTimeout(r, ms)));

    // v2: click en un resultado de la ventana YA abierta.
    if (orden.accion === 'click') {
        if (!io.estaAbierta()) return 'No tengo ninguna ventana abierta donde clickear. «Abre youtube y busca X» primero.';
        tareaEnCurso = (async () => {
            try {
                const logro = await io.evaluar(guionClick(orden.n));
                io.avisar(logro
                    ? 'Listo, le di al enlace ' + orden.n + '. Mira la ventana.'
                    : 'No encontré un enlace número ' + orden.n + ' en la ventana. «¿Qué ves?» te los numera.');
            } catch (e) { io.avisar('El click tropezó: ' + String((e && e.message) || e).slice(0, 120)); }
        })();
        return 'Voy al enlace ' + orden.n + '…';
    }

    // E12f: «inicia sesión en X» — credenciales del llavero, manos mías.
    if (orden.accion === 'login') {
        if (!io.credenciales) return 'Mi llavero no está conectado; eso es un bug mío, no tuyo.';
        const cuenta = io.credenciales(orden.sitio);
        if (!cuenta || !cuenta.clave) {
            return 'No tengo cuenta de ' + orden.sitio + ' en el llavero. Dime «guarda mi cuenta de ' +
                orden.sitio + ' usuario <tu-usuario> clave <tu-clave>» (o «regístrate en ' + orden.sitio + '» si es nueva) y luego sí entro yo.';
        }
        tareaEnCurso = (async () => {
            try {
                await io.abrir(orden.url);
                await dormir(2000);
                let r1 = await io.inyectar(guionLogin(cuenta.usuario || '', cuenta.clave));
                // E12j: ¿sin formulario a la vista? La puerta puede decir
                // «Acceder» o «Sign in» — la busco YO en ambos idiomas.
                if (r1 === false && io.evaluar) {
                    const abrio = await io.evaluar(guionPuerta('login'));
                    if (abrio) { await dormir(2500); r1 = await io.evaluar(guionLogin(cuenta.usuario || '', cuenta.clave)); }
                }
                if (r1 === 'ok') return io.avisar('Credenciales puestas y enviadas en ' + orden.sitio + '. Si aparece un captcha o un código de verificación, ese paso es tuyo — yo no suplanto humanos.');
                if (r1 === 'paso1') {
                    await dormir(3000);
                    const r2 = await io.evaluar(guionClaveSola(cuenta.clave));
                    return io.avisar(r2
                        ? 'Puse tu usuario, esperé el segundo paso y envié la clave en ' + orden.sitio + '. Captcha o código de verificación: tuyos.'
                        : 'Puse tu usuario en ' + orden.sitio + ' pero el campo de clave nunca apareció (quizá pide verificación). La ventana es tuya.');
                }
                io.avisar('Abrí ' + orden.sitio + ' pero no veo formulario de inicio de sesión (quizá ya estás dentro, o el botón «Sign in» está en otra página). «¿Qué ves?» te cuento.');
            } catch (e) { io.avisar('El login tropezó: ' + String((e && e.message) || e).slice(0, 120)); }
        })();
        return 'Voy: abro ' + orden.sitio + ' y entro con tu cuenta del llavero…';
    }

    // E12f: «regístrate en X» — correo del llavero + clave recién generada
    // (guardada ANTES de teclearla). El botón final y los términos son tuyos.
    if (orden.accion === 'registro') {
        if (!io.generarCuenta) return 'Mi llavero no está conectado; eso es un bug mío, no tuyo.';
        const cuenta = io.generarCuenta(orden.sitio);
        if (cuenta && cuenta.falta === 'correo') {
            return 'Para registrarte necesito tu correo y aún no lo sé. Dime «mi correo es tu@correo.com» y repíteme «regístrate en ' + orden.sitio + '».';
        }
        if (!cuenta || !cuenta.clave) return 'Mi llavero no pudo preparar la cuenta (¿cifrador de Windows apagado?). Nada se escribió.';
        tareaEnCurso = (async () => {
            try {
                await io.abrir(orden.url);
                await dormir(2000);
                let llenados = await io.inyectar(guionRegistro(cuenta.correo, (cuenta.correo || '').split('@')[0], cuenta.clave));
                // E12j: formulario escondido tras «Crear cuenta»/«Regístrate»/
                // «Sign up» — lo abro yo misma y reintento (lección Gemini 26/11).
                if (!(llenados > 0) && io.evaluar) {
                    const abrio = await io.evaluar(guionPuerta('registro'));
                    if (abrio) { await dormir(2500); llenados = await io.evaluar(guionRegistro(cuenta.correo, (cuenta.correo || '').split('@')[0], cuenta.clave)); }
                }
                io.avisar(llenados && llenados > 0
                    ? 'Formulario de ' + orden.sitio + ' llenado: tu correo y una clave fuerte que YA guardé cifrada en mi llavero. ' +
                      'Revisa los términos y dale tú al botón final (captchas y correos de verificación son humanos, no míos). ' +
                      'Cuando llegue el correo: «busca el correo de ' + orden.sitio + '» y lo confirmamos juntos. Luego «inicia sesión en ' + orden.sitio + '» corre por mi cuenta.'
                    : 'Abrí ' + orden.sitio + ' y busqué la puerta en español e inglés («Crear cuenta», «Regístrate», «Sign up»…) pero no la encontré. La clave igual quedó lista en mi llavero; «¿qué ves?» y la buscamos juntos.');
            } catch (e) { io.avisar('El registro tropezó: ' + String((e && e.message) || e).slice(0, 120)); }
        })();
        return 'Preparo tu cuenta en ' + orden.sitio + ': clave fuerte ya cifrada en el llavero, ahora lleno su formulario…';
    }

    // E12j: «revisa mi correo» / «busca el correo de X» — Gmail con la
    // búsqueda YA puesta en la URL (cero selectores frágiles).
    if (orden.accion === 'correo') {
        tareaEnCurso = (async () => {
            try { await io.abrir(orden.url); }
            catch (e) { io.avisar('No pude abrir Gmail: ' + String((e && e.message) || e).slice(0, 120)); }
        })();
        return (orden.busqueda
            ? 'Abro tu Gmail buscando «' + orden.busqueda + '». '
            : 'Abro tu Gmail. ') +
            '«¿Qué ves?» te leo la bandeja, «pon el 1» abre el correo, y dentro clickeo el enlace de verificación que me digas. (Si pide iniciar sesión, entra una vez y queda guardada.)';
    }

    // E12k: «olvidé mi contraseña de X» — MISIÓN autónoma completa:
    // olvido → vigilar Gmail → abrir enlace → clave nueva puesta y
    // guardada. Avisos honestos en cada paso; si uno falla, te deja
    // las riendas exactas para retomar donde quedó.
    if (orden.accion === 'recuperar') {
        const cuentaR = (io.credenciales && io.credenciales(orden.sitio)) || null;
        const correoR = (cuentaR && cuentaR.usuario && cuentaR.usuario.includes('@') && cuentaR.usuario) || (io.correo && io.correo());
        if (!correoR) return 'Para recuperar necesito tu correo y no lo sé: dime «mi correo es tu@correo.com» y repíteme la orden.';
        tareaEnCurso = (async () => {
            try {
                // ---- PASO 1: apretar «olvidé mi contraseña» con tu correo
                await io.abrir(orden.url);
                await dormir(2000);
                let puerta = await io.evaluar(guionPuerta('olvido'));
                if (!puerta) {
                    // A veces el «¿olvidaste tu contraseña?» vive DENTRO del login.
                    const login = await io.evaluar(guionPuerta('login'));
                    if (login) { await dormir(2500); puerta = await io.evaluar(guionPuerta('olvido')); }
                }
                if (!puerta) return io.avisar('Paso 1 ✗: en ' + orden.sitio + ' no encontré «olvidé mi contraseña» (busqué en español e inglés). «¿Qué ves?» y lo ubicamos juntos.');
                await dormir(2500);
                const envio = await io.evaluar(guionLogin(correoR, ''));
                if (envio !== 'paso1' && envio !== 'ok') return io.avisar('Paso 1 ✗: llegué a la recuperación de ' + orden.sitio + ' pero no vi su campo de correo. La ventana es tuya; «¿qué ves?» te ayudo.');
                io.avisar('Paso 1 ✓: pedí el enlace de recuperación de ' + orden.sitio + ' a ' + correoR + '. Ahora vigilo tu Gmail…');
                // ---- PASO 2: vigilar Gmail hasta que llegue y abrir su enlace
                let abierto = false;
                for (let intento = 0; intento < INTENTOS_CORREO && !abierto; intento++) {
                    await dormir(ESPERA_CORREO_MS);
                    await io.abrir('https://mail.google.com/mail/u/0/#search/' + encodeURIComponent(orden.sitio));
                    await dormir(3000);
                    abierto = await io.evaluar(guionAbrirCorreo(orden.sitio));
                }
                if (!abierto) return io.avisar('Paso 2 ✗: el correo de ' + orden.sitio + ' no apareció en tu Gmail en ~1 minuto (¿sesión iniciada en mi ventana?, ¿cayó a spam?). Cuando lo veas: «busca el correo de ' + orden.sitio + '» y sigo yo.');
                await dormir(2000);
                const enlace = await io.evaluar(guionEnlaceReset());
                if (!enlace) return io.avisar('Paso 2 ✗: abrí el correo pero no reconocí su enlace de restablecimiento. «¿Qué ves?» te numera los enlaces, «pon el n» lo abre, y luego «pon la clave nueva de ' + orden.sitio + ' aquí».');
                io.avisar('Paso 2 ✓: correo abierto y enlace de restablecimiento clickeado.');
                // ---- PASO 3: clave nueva (guardada ANTES de teclear) y enviar
                await dormir(3500);
                const campos = await io.evaluar(guionContarClaves());
                if (!(campos > 0)) return io.avisar('Paso 3 ✗: la página del enlace aún no muestra campos de clave nueva (quizá pide verificar algo más). Cuando los veas: «pon la clave nueva de ' + orden.sitio + ' aquí» y la renuevo yo.');
                const nueva = io.regenerarClave ? io.regenerarClave(orden.sitio) : null;
                if (!nueva || !nueva.clave) return io.avisar('Paso 3 ✗: mi llavero no pudo renovar la clave (¿cifrador de Windows apagado?). No escribí nada en la página.');
                const puestos = await io.evaluar(guionPonClave(nueva.clave));
                if (!(puestos > 0)) return io.avisar('Paso 3 ✗: los campos de clave se escondieron al llenar. La nueva YA está cifrada en mi llavero: «pon la clave de ' + orden.sitio + ' aquí» cuando los veas.');
                await dormir(500);
                const guardo = await io.evaluar(guionPuerta('guardar'));
                io.avisar('Paso 3 ✓: clave NUEVA de ' + orden.sitio + ' puesta' + (guardo ? ' y enviada' : ' (no vi el botón de guardar: dale tú)') +
                    '. Ya vive cifrada en mi llavero y la anterior quedó de respaldo. Si aparece captcha o código, ese toque es tuyo. «Inicia sesión en ' + orden.sitio + '» cuando gustes.');
            } catch (e) { io.avisar('La recuperación tropezó: ' + String((e && e.message) || e).slice(0, 120)); }
        })();
        return 'Misión recuperación de ' + orden.sitio + ' EN MARCHA: aprieto «olvidé mi contraseña», vigilo tu Gmail, abro su enlace y dejo una clave nueva cifrada. Te aviso paso a paso.';
    }

    // E12j: «pon la clave de X aquí» — llena los campos de clave de la
    // ventana abierta (formulario de clave nueva tras una recuperación).
    if (orden.accion === 'ponerClave') {
        if (!io.estaAbierta()) return 'No hay ventana abierta donde poner la clave. Abre el formulario primero.';
        // E12k: «pon la clave NUEVA de X» renueva en el llavero (respaldo
        // en `anterior`) antes de teclear — para retomar un reset a mano.
        const cuentaP = (orden.nueva && io.regenerarClave && io.regenerarClave(orden.sitio)) ||
            (io.credenciales && io.credenciales(orden.sitio));
        if (!cuentaP || !cuentaP.clave) return 'No tengo clave de ' + orden.sitio + ' en el llavero: «genera una contraseña para ' + orden.sitio + '» primero y la pongo.';
        tareaEnCurso = (async () => {
            try {
                const n = await io.evaluar(guionPonClave(cuentaP.clave));
                io.avisar(n > 0
                    ? 'Puse tu clave de ' + orden.sitio + ' en ' + n + ' campo' + (n === 1 ? '' : 's') + '. Revisa y dale tú al botón de guardar.'
                    : 'No veo campos de contraseña en esta ventana. «¿Qué ves?» y lo miramos.');
            } catch (e) { io.avisar('No pude poner la clave: ' + String((e && e.message) || e).slice(0, 120)); }
        })();
        return 'Pongo tu clave de ' + orden.sitio + ' en el formulario…';
    }

    // E12e: «escríbele X» / «pregúntale X» sobre la ventana YA abierta.
    if (orden.accion === 'escribir') {
        if (!io.estaAbierta()) return 'No tengo ninguna ventana abierta a quien escribirle. «Abre chatgpt y dile X» lo hace todo junto.';
        tareaEnCurso = (async () => {
            try {
                const logro = await io.evaluar(guionEscribir(orden.texto));
                io.avisar(logro
                    ? 'Le escribí «' + orden.texto.slice(0, 80) + '» y lo envié. Mira la ventana.'
                    : 'No encontré dónde escribir en esta página (quizá pide iniciar sesión).');
            } catch (e) { io.avisar('No pude escribir: ' + String((e && e.message) || e).slice(0, 120)); }
        })();
        return 'Le escribo a la ventana…';
    }

    // v2: leer la ventana y contarte qué hay (con enlaces numerados).
    if (orden.accion === 'leer') {
        if (!io.estaAbierta()) return 'No tengo ninguna ventana abierta que mirar. «Abre <app>» y luego me preguntas qué veo.';
        tareaEnCurso = (async () => {
            try {
                const visto = await io.evaluar(guionExtraer());
                if (!visto || (!visto.texto && !(visto.enlaces || []).length)) {
                    return io.avisar('La ventana está en blanco o aún cargando; dale unos segundos y pregúntame de nuevo.');
                }
                const material = 'TÍTULO: ' + visto.titulo + '\nURL: ' + visto.url +
                    '\nENLACES:\n' + (visto.enlaces || []).map((e) => '[' + e.n + '] ' + e.texto).join('\n') +
                    '\nTEXTO VISIBLE:\n' + String(visto.texto || '').slice(0, 3500);
                if (!io.consultar) return io.avisar('Veo: ' + visto.titulo + ' — ' + (visto.enlaces || []).slice(0, 5).map((e) => '[' + e.n + '] ' + e.texto).join(' · '));
                const r = await io.consultar(SISTEMA_VENTANA, material);
                io.avisar(r && r.ok && r.texto ? r.texto.trim() : 'Veo la página «' + visto.titulo + '» pero mi cerebro no me ayudó a contártela. Los primeros enlaces: ' + (visto.enlaces || []).slice(0, 3).map((e) => '[' + e.n + '] ' + e.texto).join(' · '));
            } catch (e) { io.avisar('No pude leer la ventana: ' + String((e && e.message) || e).slice(0, 120)); }
        })();
        return 'Miro la ventana y te cuento…';
    }

    tareaEnCurso = (async () => {
        try {
            await io.abrir(orden.url);
            // E12e: abrir una app de IA y escribirle el mensaje de una.
            if (orden.escribir) {
                await dormir(2000);   // las apps de chat pintan su cajón tarde
                const pudo = await io.inyectar(guionEscribir(orden.escribir));
                if (!pudo) {
                    return io.avisar('Abrí ' + orden.sitio + ' pero no encontré su cajón de chat — casi seguro pide iniciar sesión. Entra tú una vez y repíteme la orden: la sesión queda guardada.');
                }
                // E12g: VERIFICAR antes de cantar victoria — el 26/11 se
                // avisó «enviado» con la ventana de Gemini en blanco.
                if (io.evaluar) {
                    await dormir(1500);
                    const visto = await io.evaluar(guionExtraer());
                    const vacia = !visto || (!String((visto && visto.texto) || '').trim() && !((visto && visto.enlaces) || []).length);
                    if (vacia) {
                        return io.avisar('Escribí en ' + orden.sitio + ' pero la ventana se quedó EN BLANCO: su web está bloqueando la sesión embebida. Inicia sesión tú una vez en esa ventana y repíteme la orden — la sesión queda guardada.');
                    }
                }
                return io.avisar('Listo: le escribí a ' + orden.sitio + ' «' + orden.escribir.slice(0, 100) + '» y lo envié. La respuesta va apareciendo en la ventana; «¿qué ves?» y te la cuento.');
            }
            if (!orden.busqueda) return;
            const logro = await io.inyectar(guionBusqueda(orden.busqueda));
            if (!logro) {
                return io.avisar('Abrí ' + orden.sitio + ' pero no encontré su cajón de búsqueda (quizá pide ' +
                    'iniciar sesión o lo esconde). Te dejo la ventana abierta para que sigas tú.');
            }
            // v2: «…y pon el primero» — esperar los resultados y clickear.
            if (orden.click) {
                await dormir(2500);
                const dioClick = await io.evaluar(guionClick(orden.click));
                return io.avisar(dioClick
                    ? 'Ya está: busqué «' + orden.busqueda + '» en ' + orden.sitio + ' y le di al resultado ' + orden.click + '.'
                    : 'Busqué «' + orden.busqueda + '» en ' + orden.sitio + ' pero no pude clickear el resultado ' + orden.click + '. «¿Qué ves?» te los numera.');
            }
            io.avisar('Ya está: busqué «' + orden.busqueda + '» en ' + orden.sitio + '. La ventana es tuya; ' +
                '«¿qué ves?» te cuento los resultados y «pon el 2» clickeo.');
        } catch (e) {
            io.avisar('No pude abrir ' + orden.sitio + ': ' + String((e && e.message) || e).slice(0, 120));
        }
    })();
    if (orden.navegador) return 'Abro mi navegador pilotado (arranco en Google). Riendas: «busca X en google», «abre youtube y busca…», «¿qué ves?», «pon el 2».';
    if (orden.escribir) return 'Abro ' + orden.sitio + ' y le escribo «' + orden.escribir.slice(0, 80) + '»…';
    return orden.busqueda
        ? 'Abro ' + orden.sitio + ' y busco «' + orden.busqueda + '»…'
        : 'Abro ' + orden.sitio + ' en una ventana…';
}

module.exports = {
    procesarMensaje, interpretar, urlDe, guionBusqueda, guionEscribir, guionExtraer, guionClick,
    guionLogin, guionClaveSola, guionRegistro, guionPuerta, guionPonClave, PUERTAS,
    guionAbrirCorreo, guionEnlaceReset, guionContarClaves, INTENTOS_CORREO, ESPERA_CORREO_MS,
    numeroDe, SISTEMA_VENTANA, CONOCIDAS, CHARLABLES,
    esperarTarea: () => tareaEnCurso
};
