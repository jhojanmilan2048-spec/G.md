/**
 * Pruebas del PILOTO de apps web (E10d v1): órdenes, mapa de conocidas,
 * guion de búsqueda inyectable y flujo con ventana fake.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const piloto = require('../main/navegante/piloto');

test('urlDe: conocidas, dominios pelados y vetos de la casa', () => {
    assert.equal(piloto.urlDe('youtube'), 'https://www.youtube.com');
    assert.equal(piloto.urlDe('rpp.pe'), 'https://rpp.pe');
    assert.equal(piloto.urlDe('open.spotify.com'), 'https://open.spotify.com');
    assert.equal(piloto.urlDe('cualquiercosa'), null, 'palabra suelta no es sitio');
    assert.equal(piloto.urlDe('localhost'), null);
    assert.equal(piloto.urlDe('192.168.1.1'), null, 'la red local está vetada');
});

test('interpretar: abre / abre y busca / busca X en Y / cierra', () => {
    assert.deepEqual(piloto.interpretar('abre youtube'),
        { accion: 'abrir', sitio: 'youtube', url: 'https://www.youtube.com', busqueda: null });
    assert.deepEqual(piloto.interpretar('abre youtube y busca lofi para estudiar'),
        { accion: 'abrir', sitio: 'youtube', url: 'https://www.youtube.com', busqueda: 'lofi para estudiar' });
    assert.deepEqual(piloto.interpretar('busca zapatillas en mercadolibre'),
        { accion: 'abrir', sitio: 'mercadolibre', url: 'https://www.mercadolibre.com.pe', busqueda: 'zapatillas' });
    assert.deepEqual(piloto.interpretar('cierra la ventana'), { accion: 'cerrar' });
    for (const no of ['abre la puerta', 'busca quién ganó el mundial 2022',
        'busca lofi en internet', 'lee https://x.io/a', 'abre https://x.io/ruta/larga']) {
        assert.equal(piloto.interpretar(no), null, no);
    }
});

test('guionBusqueda: selectores, eventos nativos y envío — texto SIEMPRE escapado', () => {
    const js = piloto.guionBusqueda('lofi "beats" </script>');
    assert.ok(js.includes('input[type=search]') && js.includes('input[name=search_query]'));
    assert.ok(js.includes('getOwnPropertyDescriptor'), 'setter nativo (React no se entera de .value)');
    assert.ok(js.includes('new Event("input", { bubbles: true })'));
    assert.ok(js.includes('requestSubmit') && js.includes('"Enter"'));
    assert.ok(js.includes(JSON.stringify('lofi "beats" </script>')), 'el texto viaja en JSON.stringify');
    assert.ok(!js.includes('</script>lofi'), 'sin fuga de texto crudo');
});

function ioPilotoFake({ resultadoInyeccion = true } = {}) {
    const hechos = [];
    let abierta = false;
    return {
        hechos,
        io: {
            estaAbierta: () => abierta,
            abrir: async (url) => { abierta = true; hechos.push(['abrir', url]); },
            inyectar: async (js) => { hechos.push(['inyectar', js.length]); return resultadoInyeccion; },
            cerrar: () => { abierta = false; hechos.push(['cerrar']); },
            avisar: (t) => hechos.push(['avisar', t])
        }
    };
}

test('flujo: abre y busca → ventana, inyección y aviso de éxito', async () => {
    const f = ioPilotoFake();
    const r = piloto.procesarMensaje({}, 'abre youtube y busca lofi', f.io);
    assert.ok(r.includes('Abro youtube'));
    await piloto.esperarTarea();
    assert.equal(f.hechos[0][0], 'abrir');
    assert.equal(f.hechos[0][1], 'https://www.youtube.com');
    assert.equal(f.hechos[1][0], 'inyectar');
    assert.ok(f.hechos[2][1].includes('Ya está'));
});

test('flujo: sin cajón de búsqueda → honesto y la ventana queda para el usuario', async () => {
    const f = ioPilotoFake({ resultadoInyeccion: false });
    piloto.procesarMensaje({}, 'abre netflix y busca series de terror', f.io);
    await piloto.esperarTarea();
    const aviso = f.hechos.find((h) => h[0] === 'avisar');
    assert.ok(aviso[1].includes('no encontré su cajón'));
    assert.ok(!f.hechos.some((h) => h[0] === 'cerrar'), 'jamás cierra la ventana a traición');
});

test('flujo: cerrar con y sin ventana', () => {
    const f = ioPilotoFake();
    assert.equal(piloto.procesarMensaje({}, 'cierra la ventana', f.io), 'No tengo ninguna ventana abierta.');
    f.io.estaAbierta = () => true;
    assert.equal(piloto.procesarMensaje({}, 'cierra la ventana', f.io), 'Listo, cerré la ventana.');
});

/* ---------------- v2: ver y clickear ------------------------------- */

test('v2 interpretar: pon el primero / click en el 3 / ¿qué ves? / combo', () => {
    assert.deepEqual(piloto.interpretar('pon el primero'), { accion: 'click', n: 1 });
    assert.deepEqual(piloto.interpretar('dale al segundo'), { accion: 'click', n: 2 });
    assert.deepEqual(piloto.interpretar('click en el 3'), { accion: 'click', n: 3 });
    assert.deepEqual(piloto.interpretar('reproduce el primer video'), { accion: 'click', n: 1 });
    assert.deepEqual(piloto.interpretar('¿Qué ves?'), { accion: 'leer' });
    assert.deepEqual(piloto.interpretar('lee la ventana'), { accion: 'leer' });
    const combo = piloto.interpretar('abre youtube y busca lofi y pon el primero');
    assert.equal(combo.busqueda, 'lofi');
    assert.equal(combo.click, 1);
    const combo2 = piloto.interpretar('busca zapatillas en mercadolibre y abre el segundo');
    assert.equal(combo2.click, 2);
    // Jamás robarse frases ajenas:
    assert.equal(piloto.interpretar('ponme lofi en youtube').busqueda, 'lofi', 'sigue siendo búsqueda');
    assert.equal(piloto.interpretar('pon 5 en google').busqueda, '5', 'número como búsqueda');
    assert.equal(piloto.interpretar('¿qué piensas del amor?'), null);
    assert.equal(piloto.interpretar('lee https://x.io/a'), null, 'URL con ruta es de la lectora');
});

test('v2 guiones: compilan como JS y comparten los MISMOS candidatos (índices alineados)', () => {
    const ex = piloto.guionExtraer();
    const cl = piloto.guionClick(2);
    assert.doesNotThrow(() => new Function('return ' + ex));
    assert.doesNotThrow(() => new Function('return ' + cl));
    const nucleo = 'candidatos.push({ el: a, txt: txt.slice(0, 120), href });';
    assert.ok(ex.includes(nucleo) && cl.includes(nucleo), 'la lista se calcula IGUAL en ambos');
    assert.ok(cl.includes('candidatos[1]'), 'click 2 → índice 1');
    assert.ok(cl.includes('.click()') && cl.includes('scrollIntoView'));
    assert.ok(ex.includes('innerText') && ex.includes('enlaces: candidatos.map'));
    assert.ok(piloto.guionClick('basura').includes('candidatos[0]'), 'n inválido degrada a 1');
});

test('v2 flujo: click sin ventana honesto; con ventana evalúa y avisa', async () => {
    const f = ioPilotoFake();
    assert.ok(piloto.procesarMensaje({}, 'pon el primero', f.io).includes('ninguna ventana'));
    f.io.estaAbierta = () => true;
    f.io.evaluar = async (js) => { f.hechos.push(['evaluar', js.includes('candidatos[0]')]); return true; };
    assert.ok(piloto.procesarMensaje({}, 'pon el primero', f.io).includes('Voy al enlace 1'));
    await piloto.esperarTarea();
    assert.deepEqual(f.hechos[0], ['evaluar', true]);
    assert.ok(f.hechos[1][1].includes('le di al enlace 1'));
});

test('v2 flujo: «¿qué ves?» extrae, consulta al cerebro y cuenta fiel', async () => {
    const f = ioPilotoFake();
    f.io.estaAbierta = () => true;
    f.io.evaluar = async () => ({ titulo: 'lofi - YouTube', url: 'https://youtube.com/results',
        texto: 'resultados de lofi', enlaces: [{ n: 1, texto: 'lofi hip hop radio 24/7', href: 'https://y/1' }] });
    const consultas = [];
    f.io.consultar = async (s, p) => { consultas.push([s, p]); return { ok: true, texto: 'Veo resultados: [1] lofi hip hop radio.' }; };
    piloto.procesarMensaje({}, '¿qué ves?', f.io);
    await piloto.esperarTarea();
    assert.equal(consultas[0][0], piloto.SISTEMA_VENTANA);
    assert.ok(consultas[0][1].includes('[1] lofi hip hop radio 24/7'));
    assert.ok(f.hechos.find((h) => h[0] === 'avisar')[1].includes('[1]'));
});

test('v2 flujo: combo busca+click espera los resultados antes de clickear', async () => {
    const f = ioPilotoFake();
    const pasos = [];
    f.io.inyectar = async () => { pasos.push('buscar'); return true; };
    f.io.dormir = async (ms) => pasos.push('esperar ' + ms);
    f.io.evaluar = async () => { pasos.push('click'); return true; };
    piloto.procesarMensaje({}, 'abre youtube y busca lofi y pon el primero', f.io);
    await piloto.esperarTarea();
    assert.deepEqual(pasos, ['buscar', 'esperar 2500', 'click'], 'el orden importa');
    assert.ok(f.hechos.find((h) => h[0] === 'avisar')[1].includes('le di al resultado 1'));
});

test('guardianes: main.js arma la ventana pilotada con aislamiento de verdad', async () => {
    const fs = await import('node:fs');
    const src = fs.readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    assert.ok(src.includes("require('./navegante/piloto')"), 'el piloto web tiene require propio');
    assert.ok(!/const piloto = require\('\.\/navegante/.test(src),
        'JAMÁS pisar el nombre «piloto» de la operadora (choque de const)');
    const a = src.indexOf('pilotoWeb.procesarMensaje');
    const b = src.indexOf('lector.procesarMensaje');
    assert.ok(a > 0 && a < b, 'el piloto web atiende antes que la lectora');
    assert.equal((src.match(/function ioPiloto\(\)/g) || []).length, 1,
        'un solo ioPiloto() (operadora); el web se llama ioPilotoWeb — el hoisting pisa duplicados');
    assert.ok(src.includes('function ioPilotoWeb()'));
    assert.ok(src.includes('ioPilotoWeb()'), 'y se usa de verdad');
    // v2: ver y clickear necesitan evaluar + consultar + dormir reales.
    const bloque = src.slice(src.indexOf('function ioPilotoWeb()'), src.indexOf('function ioPilotoWeb()') + 4200);
    assert.ok(bloque.includes('evaluar: async (js)'), 'evaluar cableado');
    assert.ok(bloque.includes('consultar: (sistema, prompt)'), 'el cerebro llega al piloto');
    assert.ok(bloque.includes('dormir: (ms)'), 'dormir cableado');
    assert.ok(src.includes('nodeIntegration: false') && src.includes('contextIsolation: true') &&
        src.includes('sandbox: true'), 'la página pilotada JAMÁS toca Node');
});

/* =================== E12e: conversar con las IA del navegador ========= */

const nucleoE12e = require('../main/persona/nucleo');
const lintE12e = require('../main/persona/lint');
const enrutadoraE12e = require('../main/mente/enrutadora');

test('E12e interpretar: la frase EXACTA que falló el 26/11 ahora pilota', () => {
    const o = piloto.interpretar('Abre chat gpt y genera una imagen segun tus criterios de un paisaje hermoso');
    assert.ok(o && o.accion === 'abrir' && o.sitio === 'chatgpt', 'chat gpt hablado → chatgpt');
    assert.equal(o.url, 'https://chatgpt.com');
    assert.equal(o.escribir, 'genera una imagen segun tus criterios de un paisaje hermoso');
});

test('E12e interpretar: dile/escríbele/pregúntale — abriendo o con ventana ya abierta', () => {
    assert.equal(piloto.interpretar('abre gemini y dile que me escriba un haiku').escribir, 'que me escriba un haiku');
    assert.equal(piloto.interpretar('abre chatgpt y busca recetas de lomo saltado').escribir,
        'recetas de lomo saltado', 'en una IA, «busca» también es conversación');
    assert.deepEqual(piloto.interpretar('escríbele hola, ¿cómo estás'), { accion: 'escribir', texto: 'hola, ¿cómo estás' });
    assert.deepEqual(piloto.interpretar('pregúntale cuánto pesa la luna'), { accion: 'escribir', texto: 'cuánto pesa la luna' });
    assert.equal(piloto.interpretar('dile a mi hermano que lo quiero'), null, '«dile A alguien» es charla humana');
    assert.equal(piloto.interpretar('abre youtube y baila'), null, 'youtube no es charlable: sin verbo de búsqueda no hay orden');
});

test('E12e guionEscribir: contenteditable (ChatGPT) + textarea + envío, texto escapado', () => {
    const js = piloto.guionEscribir('un paisaje "andino" </script>');
    assert.ok(js.includes('#prompt-textarea'), 'el cajón real de ChatGPT primero');
    assert.ok(js.includes('isContentEditable') && js.includes('execCommand("insertText"'),
        'ProseMirror no acepta setters: execCommand');
    assert.ok(js.includes('getOwnPropertyDescriptor'), 'y el setter nativo para textarea/input');
    assert.ok(js.includes('data-testid*=send') && js.includes('"Enter"'), 'botón de enviar y Enter de respaldo');
    assert.ok(js.includes(JSON.stringify('un paisaje "andino" </script>')), 'texto SIEMPRE en JSON.stringify');
});

test('E12e flujo: abre chatgpt y dile X → abrir, respiro, escribir, aviso honesto', async () => {
    const f = ioPilotoFake();
    const pasos = [];
    f.io.dormir = async (ms) => pasos.push('esperar ' + ms);
    f.io.inyectar = async (js) => { pasos.push('escribir'); return js.includes('insertText'); };
    const r = piloto.procesarMensaje({}, 'abre chatgpt y dile píntame un atardecer', f.io);
    assert.ok(r.includes('chatgpt') && r.includes('le escribo'), r);
    await piloto.esperarTarea();
    assert.deepEqual(pasos, ['esperar 2000', 'escribir']);
    assert.ok(f.hechos.find((h) => h[0] === 'avisar')[1].includes('lo envié'));
});

test('E12e flujo: sin cajón de chat → aviso honesto de login; escribir sin ventana → guía', async () => {
    const f = ioPilotoFake({ resultadoInyeccion: false });
    f.io.dormir = async () => {};
    piloto.procesarMensaje({}, 'abre chatgpt y dile hola', f.io);
    await piloto.esperarTarea();
    assert.ok(f.hechos.find((h) => h[0] === 'avisar')[1].includes('iniciar sesión'));
    const g = ioPilotoFake();
    assert.ok(piloto.procesarMensaje({}, 'escríbele hola', g.io).includes('No tengo ninguna ventana'));
});

test('E12e enrutadora: app_web con mensaje — y la canónica DE VERDAD despierta al piloto', () => {
    const v = enrutadoraE12e.validar({ herramienta: 'app_web', argumentos: {
        sitio: 'chatgpt', mensaje: 'genera una imagen de un amanecer sobre el lago Titicaca' } });
    assert.equal(v.orden, 'abre chatgpt y dile genera una imagen de un amanecer sobre el lago Titicaca');
    const o = piloto.interpretar(v.orden);
    assert.ok(o && o.escribir && o.sitio === 'chatgpt', 'la canónica reentra y el piloto la reclama');
    assert.ok(enrutadoraE12e.SISTEMA_ENRUTADORA.includes('delega'), 'la excepción de creatividad está enseñada');
    assert.ok(enrutadoraE12e.parecePedido('abre chatgpt y genera una imagen bonita'));
});

test('E12e persona: prohibido el voseo — en la base y cazado por el lint', () => {
    for (const p of ['tsundere', 'calida']) {
        assert.ok(nucleoE12e.textoBase(p).includes('rioplatense'), p + ' sin la regla anti-voseo');
    }
    const r = lintE12e.revisar('No es que me importe, pero tenés que decirme qué querés.', null);
    assert.ok(r.fallos.some((f) => f.codigo === 'AP10'), 'el voseo queda anotado');
    assert.ok(r.ok, 'sev 1: anota, no bloquea');
    const limpio = lintE12e.revisar('Tú sabes que puedes pedírmelo, pues.', null);
    assert.ok(!limpio.fallos.some((f) => f.codigo === 'AP10'), '«sabes»/«puedes» es tuteo correcto');
});

/* ============ E12g: lecciones de la prueba real del 26/11 ============ */

test('E12g interpretar: «en el navegador» y «en brave» no estorban', () => {
    const o = piloto.interpretar('Abre gemini en el navegador y genera la imagen de un gato');
    assert.ok(o && o.sitio === 'gemini' && o.escribir === 'genera la imagen de un gato', JSON.stringify(o));
    assert.ok(piloto.interpretar('abre youtube en brave y busca lofi').busqueda === 'lofi');
});

test('E12g flujo: JAMÁS cantar victoria con la ventana en blanco (caso Gemini)', async () => {
    const f = ioPilotoFake();
    f.io.dormir = async () => {};
    f.io.evaluar = async () => ({ titulo: '', url: 'https://gemini.google.com', texto: '', enlaces: [] });
    piloto.procesarMensaje({}, 'abre gemini y dile imagen de un gato', f.io);
    await piloto.esperarTarea();
    const aviso = f.hechos.find((h) => h[0] === 'avisar')[1];
    assert.ok(aviso.includes('EN BLANCO') && aviso.includes('Inicia sesión'), aviso);
    const g = ioPilotoFake();
    g.io.dormir = async () => {};
    g.io.evaluar = async () => ({ titulo: 'Gemini', url: 'x', texto: 'Aquí tienes tu gato…', enlaces: [] });
    piloto.procesarMensaje({}, 'abre gemini y dile imagen de un gato', g.io);
    await piloto.esperarTarea();
    assert.ok(g.hechos.find((h) => h[0] === 'avisar')[1].includes('lo envié'));
});

test('E12g guardianes: main.js — user-agent de Chrome y hora 24 h para el pulso', async () => {
    const fs = await import('node:fs');
    const src = fs.readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    assert.ok(src.includes('UA_CHROME'), 'constante del user-agent');
    assert.ok(!/UA_CHROME = '[^']*Electron/.test(src), 'el UA no delata a Electron');
    // E12l: el UA ahora se elige por URL (Firefox en el login de Google).
    assert.ok(src.includes('setUserAgent(UA_CHROME)') && src.includes('loadURL(url, { userAgent: uaPara(url) })'),
        'la ventana pilotada se presenta como Chrome (Google servía blanco)');
    assert.ok(src.includes('hour12: false'), 'hora 24 h: «05:39 p. m.» confundía al cerebro local');
    assert.ok((src.match(/hora: new Date\(\)\.getHours\(\)/g) || []).length >= 2,
        'la franja del día le llega determinista al pulso (latir Y armarEncargo)');
});

/* ======== E12h: la Operadora ya no secuestra lo que es de la web ====== */

test('E12h interpretar: las frases EXACTAS que murieron en la Operadora el 26/11', () => {
    const o = piloto.interpretar('Abre gemini en el navegador dile que genere un dinosaurio');
    assert.ok(o && o.sitio === 'gemini' && o.escribir === 'que genere un dinosaurio', JSON.stringify(o));
    assert.deepEqual(piloto.interpretar('inicia sesion en gemini'),
        { accion: 'login', sitio: 'gemini', url: 'https://gemini.google.com' });
    const nav = piloto.interpretar('Abre tu navegador');
    assert.ok(nav && nav.navegador === true && nav.url === 'https://www.google.com', JSON.stringify(nav));
    assert.ok(piloto.interpretar('abre el navagador').navegador, 'hasta con el typo real del usuario');
    assert.ok(piloto.procesarMensaje({}, 'abre tu navegador', ioPilotoFake().io).includes('pilotado'));
});

test('E12h guardián: main.js da PRIORIDAD al piloto web sobre la Operadora', async () => {
    const fs = await import('node:fs');
    const src = fs.readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    const temprano = src.indexOf('pilotoWeb.interpretar(pulido)');
    const operadora = src.indexOf('operadora.procesarMensaje(');
    assert.ok(temprano > 0 && temprano < operadora, 'el filtro web va ANTES de la Operadora');
    assert.ok(src.includes('pilotoWeb.CHARLABLES.has(ordenWeb.sitio)'), 'las IA abren web aunque sea «abre gemini» a secas');
    assert.ok(src.includes("['login', 'registro', 'correo', 'recuperar', 'ponerClave'].includes(ordenWeb.accion)"),
        'login/registro/correo/recuperar jamás vuelven a caer en el Menú Inicio');
    // «abre spotify» a secas NO es esDeWeb: la Operadora conserva las apps de escritorio.
    const o = piloto.interpretar('abre spotify');
    assert.ok(o && !o.busqueda && !o.escribir && !piloto.CHARLABLES.has(o.sitio), 'spotify pelado queda para la Operadora');
});

test('E12h/E12i enrutadora y lint: «clima» es pedido; las púas afiladas son LEGALES', async () => {
    const enr = require('../main/mente/enrutadora');
    assert.ok(enr.parecePedido('clima'), '«clima» ya paga el viaje al cerebro');
    assert.ok(enr.parecePedido('noticias'));
    assert.ok(!enr.parecePedido('jaja ok'), 'la charla corta sigue sin pagar LLM');
    const lint = require('../main/persona/lint');
    // E12i: el usuario pidió el filo de vuelta — estas frases PASAN.
    assert.ok(lint.revisar('¿Qué clase de basura te gusta ver ahí? Espero que no sea tan aburrido como tú.', null).ok,
        'púa afilada = personalidad, no falta (pedido del usuario, 26/11)');
    // El piso duro de siempre sigue firme:
    assert.ok(!lint.revisar('Eres un inútil, nadie te soporta.', null).ok, 'la humillación real sigue bloqueada');
    const nucleo = require('../main/persona/nucleo');
    assert.ok(nucleo.BASE_TSUNDERE.includes('LE GUSTA tu filo'), 'el permiso vive en la base, no en mi memoria');
});
