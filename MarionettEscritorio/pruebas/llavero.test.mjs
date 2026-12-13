/**
 * Pruebas del LLAVERO (E12f): generador cripto, caja cifrada, órdenes de
 * chat con `privado` enmascarado, login/registro del piloto y guardianes
 * de main.js (el llavero atiende ANTES del historial; claves jamás al LLM).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const llavero = require('../main/guardia/llavero');
const piloto = require('../main/navegante/piloto');
const enrutadora = require('../main/mente/enrutadora');

/** io fake: «cifra» envolviendo en CIF(base64) — suficiente para probar
 *  que al disco JAMÁS llega texto plano. */
function ioFake({ cifrador = true } = {}) {
    const estado = { disco: null };
    return {
        estado,
        io: {
            puedeCifrar: () => cifrador,
            leer: () => estado.disco,
            escribir: (t) => { estado.disco = t; },
            cifrar: (p) => 'CIF(' + Buffer.from(p).toString('base64') + ')',
            descifrar: (c) => Buffer.from(c.slice(4, -1), 'base64').toString()
        }
    };
}

test('generar: fuerte, dictable y jamás igual', () => {
    const c = llavero.generar();
    assert.equal(c.length, 16);
    assert.ok(/[A-Z]/.test(c) && /[a-z]/.test(c) && /[0-9]/.test(c) && /[!#$%&*+\-=?@_]/.test(c), c);
    assert.ok(!/[01lIO]/.test(c), 'sin caracteres ambiguos: ' + c);
    assert.equal(llavero.generar(32).length, 32);
    assert.equal(llavero.generar(3).length, 8, 'mínimo 8');
    assert.notEqual(llavero.generar(), llavero.generar());
});

test('caja: guarda cifrado, el disco NUNCA ve la clave en claro', () => {
    const f = ioFake();
    const r = llavero.procesarMensaje('guarda mi cuenta de github usuario marco clave S3creta!X', f.io);
    assert.ok(r.texto.includes('github') && r.texto.includes('marco'));
    assert.ok(!r.privado.includes('S3creta!X'), 'privado enmascarado');
    assert.ok(r.privado.includes('S3•••') || r.privado.includes('•••'), r.privado);
    assert.ok(!String(f.estado.disco).includes('S3creta!X'), 'el disco solo ve cifrado');
    assert.deepEqual(llavero.obtener(f.io, 'github').usuario, 'marco');
    assert.equal(llavero.obtener(f.io, 'github').clave, 'S3creta!X', 'mayúsculas INTACTAS');
});

test('órdenes: generar para un sitio, listar enmascarado, mostrar, borrar, correo', () => {
    const f = ioFake();
    const gen = llavero.procesarMensaje('genera una contraseña para spotify', f.io);
    const clave = llavero.obtener(f.io, 'spotify').clave;
    assert.ok(gen.texto.includes(clave), 'la burbuja la enseña UNA vez');
    assert.ok(!gen.privado.includes(clave), 'el historial jamás');
    const lista = llavero.procesarMensaje('mis cuentas', f.io);
    assert.ok(lista.texto.includes('spotify') && !lista.texto.includes(clave), 'listado enmascarado');
    const muestra = llavero.procesarMensaje('¿cuál es la contraseña de spotify?', f.io);
    assert.ok(muestra.texto.includes(clave) && !muestra.privado.includes(clave));
    llavero.procesarMensaje('mi correo es yo@correo.pe', f.io);
    assert.ok(llavero.procesarMensaje('mis cuentas', f.io).texto.includes('yo@correo.pe'));
    assert.ok(llavero.procesarMensaje('borra la cuenta de spotify', f.io).texto.includes('borrada'));
    assert.equal(llavero.obtener(f.io, 'spotify'), null);
    const suelta = llavero.procesarMensaje('genera una contraseña', f.io);
    assert.ok(/[A-Z]/.test(suelta.texto) && suelta.privado.includes('suelta'));
    assert.equal(llavero.procesarMensaje('hola, ¿cómo estás?', f.io), null, 'la charla no es mía');
});

test('sin cifrador de Windows: honestidad total y CERO escrituras', () => {
    const f = ioFake({ cifrador: false });
    const r = llavero.procesarMensaje('guarda mi cuenta de github usuario m clave X9!abcd', f.io);
    assert.ok(r.texto.includes('texto plano'), 'dice la verdad');
    assert.equal(f.estado.disco, null, 'no escribió NADA');
});

test('cuentaNueva: clave guardada ANTES de tocar la web; sin correo lo pide', () => {
    const f = ioFake();
    assert.equal(llavero.cuentaNueva(f.io, 'notion').falta, 'correo');
    llavero.procesarMensaje('mi correo es yo@correo.pe', f.io);
    const cuenta = llavero.cuentaNueva(f.io, 'notion');
    assert.equal(cuenta.correo, 'yo@correo.pe');
    assert.equal(llavero.obtener(f.io, 'notion').clave, cuenta.clave, 'ya persistida');
    assert.equal(llavero.cuentaNueva(f.io, 'notion').clave, cuenta.clave, 'repetir no la pisa');
});

/* ------------------- piloto: login y registro ----------------------- */

function ioPilotoFake({ login = 'ok', cuenta = { usuario: 'marco', clave: 'S3creta!X' } } = {}) {
    const hechos = [];
    let abierta = false;
    return {
        hechos,
        io: {
            estaAbierta: () => abierta,
            abrir: async (url) => { abierta = true; hechos.push(['abrir', url]); },
            inyectar: async (js) => { hechos.push(['inyectar', js]); return login; },
            evaluar: async (js) => { hechos.push(['evaluar', js]); return true; },
            dormir: async (ms) => hechos.push(['esperar', ms]),
            cerrar: () => { abierta = false; },
            avisar: (t) => hechos.push(['avisar', t]),
            credenciales: () => cuenta,
            generarCuenta: () => ({ correo: 'yo@correo.pe', usuario: 'yo', clave: 'Nu3va!clave' }),
            correo: () => 'yo@correo.pe'
        }
    };
}

test('piloto interpretar: inicia sesión / regístrate (con adivinanza .com)', () => {
    assert.deepEqual(piloto.interpretar('inicia sesión en github'),
        { accion: 'login', sitio: 'github', url: 'https://github.com' });
    assert.deepEqual(piloto.interpretar('entra a mi cuenta de spotify'),
        { accion: 'login', sitio: 'spotify', url: 'https://open.spotify.com' });
    assert.deepEqual(piloto.interpretar('regístrate en notion'),
        { accion: 'registro', sitio: 'notion', url: 'https://notion.com' });
    assert.equal(piloto.interpretar('inicia sesión'), null, 'sin sitio no hay orden');
});

test('piloto guiones: setter nativo, botón por texto, dos pasos y NO enviar registro', () => {
    const js = piloto.guionLogin('yo@c.pe', 'Cl4ve"rara');
    assert.ok(js.includes('input[type=password]') && js.includes('getOwnPropertyDescriptor'));
    assert.ok(js.includes('siguiente|next'), 'botones por texto es/en');
    assert.ok(js.includes('"paso1"'), 'contrato de dos pasos');
    assert.ok(js.includes(JSON.stringify('Cl4ve"rara')), 'clave SIEMPRE escapada');
    assert.ok(piloto.guionClaveSola('x').includes('input[type=password]'));
    const reg = piloto.guionRegistro('yo@c.pe', 'yo', 'x');
    assert.ok(reg.includes('llenados') && !reg.includes('requestSubmit') && !reg.includes('.click()'),
        'el registro llena pero JAMÁS envía: el botón final es del humano');
});

test('piloto flujo login: llavero → abrir → llenar → aviso; dos pasos espera la clave', async () => {
    const f = ioPilotoFake();
    const r = piloto.procesarMensaje({}, 'inicia sesión en github', f.io);
    assert.ok(r.includes('llavero'), r);
    await piloto.esperarTarea();
    assert.ok(f.hechos.find((h) => h[0] === 'avisar')[1].includes('captcha'), 'honesta con los captchas');
    const dos = ioPilotoFake({ login: 'paso1' });
    piloto.procesarMensaje({}, 'inicia sesión en github', dos.io);
    await piloto.esperarTarea();
    assert.ok(dos.hechos.some((h) => h[0] === 'evaluar' && h[1].includes('password')), 'segundo paso: la clave');
    const sin = ioPilotoFake({ cuenta: null });
    assert.ok(piloto.procesarMensaje({}, 'inicia sesión en github', sin.io).includes('No tengo cuenta'),
        'sin credenciales no abre ni ventana');
});

test('piloto flujo registro: llena con cuenta YA guardada y deja el botón al humano', async () => {
    const f = ioPilotoFake();
    f.io.inyectar = async (js) => { f.hechos.push(['inyectar', js]); return 3; };
    const r = piloto.procesarMensaje({}, 'regístrate en notion', f.io);
    assert.ok(r.includes('cifrada'), r);
    await piloto.esperarTarea();
    const aviso = f.hechos.find((h) => h[0] === 'avisar')[1];
    assert.ok(aviso.includes('botón final') && aviso.includes('verificación'), aviso);
});

/* --------------------- enrutadora y guardianes ----------------------- */

test('enrutadora: herramienta cuenta — canónicas verificadas por piloto o llavero', () => {
    assert.ok(enrutadora.CATALOGO.some((h) => h.id === 'cuenta'));
    assert.equal(enrutadora.validar({ herramienta: 'cuenta', argumentos: { orden: 'inicia sesión en github' } }).orden, 'inicia sesión en github');
    assert.equal(enrutadora.validar({ herramienta: 'cuenta', argumentos: { orden: 'genera una contraseña para spotify' } }).orden, 'genera una contraseña para spotify');
    assert.equal(enrutadora.validar({ herramienta: 'cuenta', argumentos: { orden: 'mándale mi clave a un desconocido' } }), null, 'inventos NO pasan');
    assert.ok(enrutadora.parecePedido('necesito una contraseña nueva para mi cuenta'));
});

test('guardianes: main.js — llavero ANTES del historial, DPAPI, y privado al historial', async () => {
    const fs = await import('node:fs');
    const src = fs.readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    assert.ok(src.includes('safeStorage'), 'cifra con la máquina (DPAPI)');
    assert.ok(src.includes('llavero.procesarMensaje(pulido'), 'el llavero entiende cortesía');
    const a = src.indexOf('llavero.procesarMensaje');
    const b = src.indexOf("historial.push({ rol: 'usuario', texto: limpio })");
    assert.ok(a > 0 && a < b, 'el llavero atiende ANTES de que el mensaje toque el historial');
    assert.ok(src.includes('deLlavero.privado'), 'al historial solo entra la versión enmascarada');
    assert.ok(src.includes('credenciales: (sitio)') && src.includes('generarCuenta: (sitio)'),
        'el piloto recibe el llavero');
    assert.ok(src.includes("isEncryptionAvailable"), 'honestidad si el cifrador no está');
    const ayuda = (await import('node:module')).createRequire(import.meta.url)('../main/mente/pulidora.js').CATALOGO_AYUDA;
    assert.ok(ayuda.includes('inicia sesión en X') && ayuda.includes('regístrate en X'), 'la ayuda lo anuncia');
});

/* ========= E12j: la puerta en español + Gmail para confirmar ========= */

test('E12j guionPuerta: encuentra «Acceder» (el fracaso real del 26/11) y «Sign up»', () => {
    const login = piloto.guionPuerta('login');
    assert.ok(login.includes('acceder') && login.includes('sign ?in') && login.includes('iniciar sesi'),
        'la puerta se busca en español E inglés');
    const reg = piloto.guionPuerta('registro');
    assert.ok(reg.includes('crear (una )?cuenta') && reg.includes('sign ?up'));
    assert.ok(piloto.guionPuerta('olvido').includes('olvid'), 'y el «olvidé mi contraseña»');
    assert.ok(login.includes('a.txt.length - b.txt.length'), 'prefiere el botón de texto más corto');
});

test('E12j interpretar: correo / recuperar / pon la clave', () => {
    assert.deepEqual(piloto.interpretar('revisa mi correo'),
        { accion: 'correo', busqueda: null, url: 'https://mail.google.com' });
    const b = piloto.interpretar('busca el correo de notion');
    assert.ok(b.accion === 'correo' && b.url.includes('#search/notion'), JSON.stringify(b));
    assert.deepEqual(piloto.interpretar('recupera la contraseña de github'),
        { accion: 'recuperar', sitio: 'github', url: 'https://github.com' });
    assert.deepEqual(piloto.interpretar('pon la clave de github aquí'),
        { accion: 'ponerClave', sitio: 'github' });
});

test('E12j flujo login: si no hay formulario, abre la puerta («Acceder») y reintenta', async () => {
    const f = ioPilotoFake({ login: false });
    const orden = [];
    f.io.dormir = async () => {};
    f.io.inyectar = async (js) => { orden.push('login1'); return false; };
    f.io.evaluar = async (js) => {
        if (js.includes('RegExp')) { orden.push('puerta'); return true; }
        orden.push('login2'); return 'ok';
    };
    piloto.procesarMensaje({}, 'inicia sesión en github', f.io);
    await piloto.esperarTarea();
    assert.deepEqual(orden, ['login1', 'puerta', 'login2'], 'puerta → reintento');
    assert.ok(f.hechos.find((h) => h[0] === 'avisar')[1].includes('enviadas'));
});

/** evaluar fake que enruta por el CONTENIDO del guion (misión E12k). */
function evaluadorMision(f, { correoLlega = true, camposClave = 2 } = {}) {
    return async (js) => {
        if (js.includes('/*contar*/')) { f.hechos.push(['contar']); return camposClave; }
        if (js.includes('tr.zA')) { f.hechos.push(['gmail']); return correoLlega; }
        if (js.includes('a[href^=http]')) { f.hechos.push(['enlace']); return 'https://github.com/reset/abc'; }
        if (js.includes('"paso1"')) { f.hechos.push(['login']); return 'paso1'; }
        if (js.includes('input[type=password]') && js.includes('dispatchEvent')) { f.hechos.push(['ponClave']); return 2; }
        if (js.includes('guardar|cambiar')) { f.hechos.push(['guardar']); return true; }
        if (js.includes('new RegExp')) { f.hechos.push(['puerta']); return true; }
        f.hechos.push(['otro']); return false;
    };
}

test('E12k misión «olvidé mi contraseña»: los 3 pasos completos, solos y en orden', async () => {
    const renovadas = [];
    const f = ioPilotoFake();
    f.io.dormir = async () => {};
    f.io.inyectar = async () => false;   // la misión usa evaluar
    f.io.evaluar = evaluadorMision(f);
    f.io.regenerarClave = (sitio) => { renovadas.push(sitio); return { usuario: 'yo@correo.pe', clave: 'R3nov4da!x' }; };
    const r = piloto.procesarMensaje({}, 'olvidé mi contraseña de github', f.io);
    assert.ok(r.includes('MARCHA') || r.includes('Misión'), r);
    await piloto.esperarTarea();
    const avisos = f.hechos.filter((h) => h[0] === 'avisar').map((h) => h[1]);
    assert.ok(avisos.some((a) => a.includes('Paso 1 ✓')), 'paso 1 avisado');
    assert.ok(avisos.some((a) => a.includes('Paso 2 ✓')), 'paso 2 avisado');
    assert.ok(avisos.some((a) => a.includes('Paso 3 ✓') && a.includes('cifrada')), 'paso 3 con clave nueva');
    assert.deepEqual(renovadas, ['github'], 'renovó UNA vez y solo tras ver los campos');
    const etiquetas = f.hechos.filter((h) => typeof h[0] === 'string').map((h) => h[0]);
    const iCampos = etiquetas.indexOf('contar');
    assert.ok(iCampos >= 0 && etiquetas.indexOf('ponClave') > iCampos, 'contar campos ANTES de renovar y poner');
    assert.ok(etiquetas.indexOf('guardar') > etiquetas.indexOf('ponClave'), 'guardar al final');
});

test('E12k misión: si el correo no llega, insiste y luego deja riendas honestas', async () => {
    const f = ioPilotoFake();
    f.io.dormir = async () => {};
    f.io.evaluar = evaluadorMision(f, { correoLlega: false });
    f.io.regenerarClave = () => { throw new Error('jamás debería renovarse'); };
    piloto.procesarMensaje({}, 'recupera la contraseña de github', f.io);
    await piloto.esperarTarea();
    const gmail = f.hechos.filter((h) => h[0] === 'gmail').length;
    assert.equal(gmail, piloto.INTENTOS_CORREO, 'insistió los ' + piloto.INTENTOS_CORREO + ' intentos');
    const aviso = f.hechos.filter((h) => h[0] === 'avisar').map((h) => h[1]).find((a) => a.includes('Paso 2 ✗'));
    assert.ok(aviso && aviso.includes('busca el correo de github'), 'riendas para retomar');
    const sin = ioPilotoFake({ cuenta: null });
    sin.io.correo = () => null;
    assert.ok(piloto.procesarMensaje({}, 'recupera la contraseña de github', sin.io).includes('mi correo es'),
        'sin correo lo pide, no fabula');
});

test('E12k llavero.renovar: clave nueva, usuario intacto y la vieja de respaldo', () => {
    const f = ioFake();
    llavero.procesarMensaje('guarda mi cuenta de github usuario marco clave Vieja!123', f.io);
    const r = llavero.renovar(f.io, 'github');
    assert.notEqual(r.clave, 'Vieja!123');
    assert.equal(r.usuario, 'marco');
    const cuenta = llavero.obtener(f.io, 'github');
    assert.equal(cuenta.anterior, 'Vieja!123', 'la vieja queda de respaldo');
    assert.equal(cuenta.clave, r.clave);
    assert.equal(llavero.renovar(ioFake({ cifrador: false }).io, 'x'), null, 'sin cifrador no renueva');
});

test('E12k: «pon la clave NUEVA de X» renueva; sin «nueva» usa la existente', async () => {
    assert.deepEqual(piloto.interpretar('pon la clave nueva de github aquí'),
        { accion: 'ponerClave', sitio: 'github', nueva: true });
    assert.deepEqual(piloto.interpretar('olvidé mi contraseña de facebook'),
        { accion: 'recuperar', sitio: 'facebook', url: 'https://www.facebook.com' });
    const f = ioPilotoFake();
    await f.io.abrir('x');
    f.io.evaluar = async () => 2;
    let renovo = 0;
    f.io.regenerarClave = () => { renovo++; return { clave: 'Nu3va!' }; };
    piloto.procesarMensaje({}, 'pon la clave nueva de github aquí', f.io);
    await piloto.esperarTarea();
    assert.equal(renovo, 1, 'con «nueva» renueva');
    piloto.procesarMensaje({}, 'pon la clave de github aquí', f.io);
    await piloto.esperarTarea();
    assert.equal(renovo, 1, 'sin «nueva» usa la del llavero');
});

test('E12l guardián: Google «No puedes acceder» — disfraz Firefox SOLO en su login', async () => {
    // Evidencia real: pantallazo del usuario 26/11 20:04 — accounts.google.com
    // bloqueó la ventana pilotada («este navegador o app no son seguros»).
    const fs = await import('node:fs');
    const src = fs.readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    assert.ok(src.includes('UA_FIREFOX') && /Firefox\/\d+/.test(src), 'existe el disfraz Firefox');
    assert.ok(src.includes('accounts\\.google\\.com'), 'apunta al login de Google');
    assert.ok(src.includes('sec-ch-ua') && src.includes('x-client-data'), 'borra las cabeceras delatoras');
    assert.ok(src.includes('blindarSesionPiloto(ventanaPiloto.webContents.session)'), 'el blindaje está conectado');
    assert.ok(src.includes('did-start-navigation'), 'navigator.userAgent también cambia al navegar');
    assert.ok(src.includes('uaPara(url)') && src.includes('uaPara(urlNueva)'), 'loadURL no pisa el disfraz');
    assert.ok(!src.includes('{ userAgent: UA_CHROME }'), 'ningún loadURL quedó clavado en Chrome');
});

test('E12k guardián: target=_blank navega en la ventana pilotada (Gmail)', async () => {
    const fs = await import('node:fs');
    const src = fs.readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    assert.ok(src.includes('setWindowOpenHandler'), 'los _blank no crean ventanas huérfanas');
    assert.ok(src.includes("regenerarClave: (sitio)"), 'el renovador llega al piloto');
    const ayuda = (await import('node:module')).createRequire(import.meta.url)('../main/mente/pulidora.js').CATALOGO_AYUDA;
    assert.ok(ayuda.includes('olvidé mi contraseña de X') && ayuda.includes('MISIÓN'), 'la ayuda anuncia la misión');
});

test('E12j flujo ponerClave y correo: honestos y con riendas claras', async () => {
    const f = ioPilotoFake();
    await (async () => { await f.io.abrir('x'); })();   // ventana abierta
    f.io.evaluar = async () => 2;
    const r = piloto.procesarMensaje({}, 'pon la clave de github aquí', f.io);
    assert.ok(r.includes('github'));
    await piloto.esperarTarea();
    assert.ok(f.hechos.find((h) => h[0] === 'avisar')[1].includes('2 campos'));
    const g = ioPilotoFake();
    const rc = piloto.procesarMensaje({}, 'busca el correo de notion', g.io);
    assert.ok(rc.includes('Gmail') && rc.includes('pon el 1'));
    await piloto.esperarTarea();
    assert.ok(g.hechos[0][1].includes('#search/notion'));
});

test('E12j guardianes: esDeWeb ampliado, enrutadora y ayuda al día', async () => {
    const fs = await import('node:fs');
    const src = fs.readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    assert.ok(src.includes("['login', 'registro', 'correo', 'recuperar', 'ponerClave'].includes(ordenWeb.accion)"),
        'las órdenes de cuentas van al piloto, no a la Operadora');
    assert.ok(src.includes('correo: () =>'), 'el correo del llavero llega al piloto');
    assert.equal(enrutadora.validar({ herramienta: 'cuenta', argumentos: { orden: 'recupera la contraseña de github' } }).orden,
        'recupera la contraseña de github');
    assert.equal(enrutadora.validar({ herramienta: 'cuenta', argumentos: { orden: 'revisa mi correo' } }).orden, 'revisa mi correo');
    const ayuda = (await import('node:module')).createRequire(import.meta.url)('../main/mente/pulidora.js').CATALOGO_AYUDA;
    assert.ok(ayuda.includes('recupera la contraseña') && ayuda.includes('Acceder'), 'la ayuda cuenta lo nuevo');
});
