/**
 * Marionett Escritorio — proceso principal (Fase E1).
 *
 * Qué hace esta fase:
 *  - Ventana del avatar flotante: sin marco, fondo transparente, siempre
 *    encima (configurable), arrastrable, con posición recordada.
 *  - Reutiliza EXACTAMENTE la página del motor probada en Android
 *    (renderer/AvatarWebView.html): aquí `executeJavaScript` juega el rol
 *    que `evaluateJavascript` tenía en AvatarView.kt.
 *  - Chat con Groq usando la clave del usuario (burbuja inyectada por el
 *    preload; el motor no se modifica ni un byte).
 *  - Biblioteca de animaciones .vrma importadas por el usuario, servidas
 *    con el protocolo local `clips://` (el pack nunca se redistribuye).
 *  - Icono de bandeja con menú: mostrar/ocultar, siempre encima,
 *    importar animaciones, configuración y salir.
 *
 * Fases siguientes (E2+: la Operadora) se enchufan como módulos nuevos
 * bajo main/ sin tocar lo de aquí.
 */
'use strict';

const { app, BrowserWindow, Tray, Menu, ipcMain, dialog, nativeImage, protocol, shell, screen, safeStorage } = require('electron');
const path = require('path');
const fsNodo = require('fs');
const { spawn } = require('child_process');

const { leerConfig, guardarConfig, migrarConfig, tamanoPorRueda, tamanoProporcional } = require('./config');
const razonamiento = require('./razonamiento');
const groq = require('./groq');
const animaciones = require('./animaciones');
const catalogo = require('./catalogo');
const ordenador = require('./orden/ordenador');
const mascota = require('./mascota/mascota');
const operadora = require('./operadora/operadora');
const win32 = require('./operadora/win32');
const programadas = require('./operadora/programadas');
const memoria = require('./memoria/memoria');
const borde = require('./mascota/borde'); // C4: esconderse al borde
const cariciaDetector = require('./persona/caricia').crear(); // C3
const interrupcion = require('./voz/interrupcion'); // C8
const mira = require('./mascota/mira');           // C9
const cerebro = require('./cerebro');
const limpiadora = require('./limpieza/limpiadora');
const voz = require('./voz/voz');
const oidocpp = require('./voz/oidocpp');
const habla = require('./voz/habla');
const piloto = require('./operadora/piloto');
const misionMod = require('./operadora/mision');
const nubes = require('./nubes');
const programadoraMod = require('./programadora/programadora');
const taller = require('./programadora/taller');
const agentesMod = require('./programadora/agentes');
const visionCliente = require('./operadora/vision');
const manos = require('./operadora/manos');
const captura = require('./operadora/captura');
const meteo = require('./operadora/meteo');
const diagnostico = require('./diagnostico');
const mayordomoMod = require('./mayordomo');
const vinculoMod = require('./vinculo/vinculo');
const qrMod = require('./vinculo/qr');
const persona = require('./persona/estado');
const editora = require('./editora/editora');
const oficinista = require('./oficina/oficinista');
const fotografo = require('./navegante/fotografo');
const lector = require('./navegante/lector');
const buscadora = require('./navegante/buscadora');
const pilotoWeb = require('./navegante/piloto');
const webera = require('./oficina/webera');
const enrutadora = require('./mente/enrutadora');
const mundoOrden = require('./orden/mundoOrden');
const cronista = require('./mente/cronista');
const pulso = require('./mente/pulso');
const iniciativa = require('./mente/iniciativa');
const pulidora = require('./mente/pulidora');
const sistema = require('./orden/sistema');
const llavero = require('./guardia/llavero');

/* E12f: el llavero cifra con la máquina del usuario (DPAPI en Windows).
   Archivo: llavero.bin en la carpeta de datos — SIEMPRE cifrado. */
function ioLlavero() {
    const ruta = path.join(dirDatos, 'llavero.bin');
    return {
        puedeCifrar: () => { try { return safeStorage.isEncryptionAvailable(); } catch (_e) { return false; } },
        leer: () => { try { return fsNodo.existsSync(ruta) ? fsNodo.readFileSync(ruta, 'utf8') : null; } catch (_e) { return null; } },
        escribir: (t) => fsNodo.writeFileSync(ruta, t),
        cifrar: (p) => safeStorage.encryptString(p).toString('base64'),
        descifrar: (c) => safeStorage.decryptString(Buffer.from(c, 'base64'))
    };
}

/* --- E10d: la ventana que el piloto WEB conduce (una sola, visible).
   OJO: «ioPiloto» a secas es de la OPERADORA (misiones de escritorio). --- */
let ventanaPiloto = null;

/* E12g: Google (Gemini, cuentas) sirve página EN BLANCO si el user-agent
   delata a Electron — visto en la PC del usuario el 26/11. La ventana
   pilotada se presenta como el Chrome que de verdad lleva dentro. */
const UA_CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36';

/* E12l: «No puedes acceder» de Google — visto en la PC del usuario el
   26/11 20:04. Aunque el User-Agent diga Chrome, Google exige los
   Client Hints (Sec-CH-UA…) que Chromium manda con la marca Electron,
   y bloquea el login. Remedio probado: ante el LOGIN de Google la
   ventana se presenta como FIREFOX (a Firefox no le exigen Client
   Hints) y se borran las cabeceras delatoras. El resto de la web sigue
   viendo Chrome. */
const UA_FIREFOX = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0';
const RE_LOGIN_GOOGLE = /accounts\.google\.com|gds\.google\.com|accounts\.youtube\.com/i;

const uaPara = (url) => (RE_LOGIN_GOOGLE.test(url) ? UA_FIREFOX : UA_CHROME);

function blindarSesionPiloto(ses) {
    ses.webRequest.onBeforeSendHeaders((detalles, sigue) => {
        const h = detalles.requestHeaders;
        for (const k of Object.keys(h)) {
            if (/^sec-ch-ua/i.test(k) || /^x-client-data$/i.test(k)) delete h[k];
        }
        if (RE_LOGIN_GOOGLE.test(detalles.url)) h['User-Agent'] = UA_FIREFOX;
        sigue({ requestHeaders: h });
    });
}

function ioPilotoWeb() {
    return {
        estaAbierta: () => !!(ventanaPiloto && !ventanaPiloto.isDestroyed()),
        abrir: async (url) => {
            if (!ventanaPiloto || ventanaPiloto.isDestroyed()) {
                ventanaPiloto = new BrowserWindow({
                    width: 1100, height: 760, title: 'Marionett — navegador',
                    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true }
                });
                ventanaPiloto.on('closed', () => { ventanaPiloto = null; });
                ventanaPiloto.webContents.setUserAgent(UA_CHROME);
                blindarSesionPiloto(ventanaPiloto.webContents.session); // E12l
                // E12l: el JS de Google también lee navigator.userAgent —
                // en su puerta de login la ventana ES Firefox; afuera, Chrome.
                ventanaPiloto.webContents.on('did-start-navigation', (ev) => {
                    if (!ev.isMainFrame || !ventanaPiloto || ventanaPiloto.isDestroyed()) return;
                    ventanaPiloto.webContents.setUserAgent(RE_LOGIN_GOOGLE.test(ev.url) ? UA_FIREFOX : UA_CHROME);
                });
                // E12k: los enlaces target=_blank (los de Gmail, p. ej.)
                // navegan en MI ventana — sin ventanas huérfanas que el
                // piloto no pueda ver ni manejar.
                ventanaPiloto.webContents.setWindowOpenHandler(({ url: urlNueva }) => {
                    if (ventanaPiloto && !ventanaPiloto.isDestroyed() && /^https?:/i.test(urlNueva)) {
                        ventanaPiloto.loadURL(urlNueva, { userAgent: uaPara(urlNueva) });
                    }
                    return { action: 'deny' };
                });
            }
            await ventanaPiloto.loadURL(url, { userAgent: uaPara(url) });
            ventanaPiloto.focus();
        },
        inyectar: async (js) => {
            if (!ventanaPiloto || ventanaPiloto.isDestroyed()) return false;
            // Las apps pintan su buscador DESPUÉS de cargar: un respiro.
            await new Promise((r) => setTimeout(r, 1800));
            try { return await ventanaPiloto.webContents.executeJavaScript(js, true); }
            catch (_e) { return false; }
        },
        // v2: evaluar SIN respiro previo (leer la ventana, clickear) y el
        // cerebro para contarte lo que ve.
        evaluar: async (js) => {
            if (!ventanaPiloto || ventanaPiloto.isDestroyed()) return null;
            try { return await ventanaPiloto.webContents.executeJavaScript(js, true); }
            catch (_e) { return null; }
        },
        consultar: (sistema, prompt) => cerebro.consultar(leerConfig(dirDatos), sistema, prompt),
        dormir: (ms) => new Promise((r) => setTimeout(r, ms)),
        cerrar: () => { if (ventanaPiloto && !ventanaPiloto.isDestroyed()) ventanaPiloto.close(); },
        avisar: (texto) => decirEspontaneo(texto),
        // E12f: el llavero le presta las credenciales al piloto — y SOLO
        // al piloto (guiones deterministas); jamás a un prompt de LLM.
        credenciales: (sitio) => { try { return llavero.obtener(ioLlavero(), sitio); } catch (_e) { return null; } },
        generarCuenta: (sitio) => { try { return llavero.cuentaNueva(ioLlavero(), sitio); } catch (_e) { return null; } },
        correo: () => { try { return llavero.cargar(ioLlavero()).correo; } catch (_e) { return null; } },
        regenerarClave: (sitio) => { try { return llavero.renovar(ioLlavero(), sitio); } catch (_e) { return null; } }
    };
}
const guardaespaldas = require('./guardia/guardaespaldas');
const crypto = require('crypto');
const os = require('os');

// El motor carga los .vrma con fetch(): el esquema clips:// debe declararse
// privilegiado ANTES de que la app esté lista, o fetch lo rechaza.
protocol.registerSchemesAsPrivileged([{
    scheme: 'clips',
    privileges: { supportFetchAPI: true, stream: true, bypassCSP: true, corsEnabled: true }
}]);

/** Carpeta de datos del usuario (config + animaciones importadas). */
let dirDatos = null;
/** Ventana del avatar (única). */
let ventanaAvatar = null;
/** Ventana de configuración (se crea bajo demanda). */
let ventanaConfig = null;
/** Icono de la bandeja del sistema. */
let bandeja = null;
/** Historial de chat de la sesión (vive en memoria del proceso principal). */
const historial = [];
/** Pausa global («modo torneo»): detiene mascota, Operadora y tareas. */
let pausaGlobal = false;
/** Snapshot CONGELADO de la memoria acotada (se lee UNA vez al arrancar). */
let memoriaCongelada = '';
/** Reloj de las órdenes programadas. */
let relojTareas = null;
/** El mayordomo: enciende y cuida oído/ojos/cerebro sin consolas. */
let mayordomo = null;
/** Puerto PROPIO para el ollama serve de Marionett cuando la app de
 *  Ollama acapara el 11434 con la carpeta de modelos equivocada. */
const PUERTO_OLLAMA_PROPIO = 11500;
/** El vínculo teléfono↔PC (E5c): servidor LAN con token, o null. */
let vinculo = null;
/** La ÚNICA puerta (atenderChat) expuesta a los canales externos.
 *  Se llena dentro de registrarIpc(); antes de eso, respuesta honesta. */
let atenderDesdeFuera = async () => ({ ok: false, texto: 'Aún estoy despertando; dame unos segundos y repite.' });

/* ------------------------------------------------------------------ */
/* Operadora: manos reales + pausa global                              */
/* ------------------------------------------------------------------ */

/** io del piloto de misiones: ojos locales + manos reales + Groq. */
function ioPiloto() {
    const config = leerConfig(dirDatos);
    const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
    return {
        // Marionett se vuelve invisible el instante de la foto: sus propias
        // burbujas y chat NO deben contaminar lo que ven los ojos.
        capturar: () => captura.capturarSinMarionett(
            BrowserWindow.getAllWindows(), captura.capturarPantalla, dormir),
        analizar: (png) => visionCliente.analizar(config.visionPuerto || 8765, png),
        manos,
        abrirApp: win32.abrirApp,
        listarVentanas: win32.listarVentanas,
        pensar: (sistema, prompt) => cerebro.consultar(leerConfig(dirDatos), sistema, prompt),
        // Respaldo SOLO si el cerebro es local Y hay clave de Groq: el usuario
        // autorizó la nube para la Operadora en E4 (capturas incluidas).
        pensarRespaldo: (cerebro.motorDe(config) === 'ollama' && config.groqApiKey)
            ? (sistema, prompt) => groq.consultar(leerConfig(dirDatos), sistema, prompt)
            : null,
        dormir: (ms) => new Promise((r) => setTimeout(r, ms)),
        avisar: (texto) => decirEspontaneo(texto)
    };
}

/* ------------------------------------------------------------------ */
/* E6c — io REAL de la Editora (ffmpeg local, oído whisper propio)     */
/* ------------------------------------------------------------------ */

let ffmpegRutaCache; // undefined = sin probar; null = no hay; string = ruta

/** Busca ffmpeg: PATH primero, luego las guaridas típicas de Windows. */
async function dondeFfmpeg() {
    if (ffmpegRutaCache !== undefined) return ffmpegRutaCache;
    const candidatos = ['ffmpeg',
        path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WinGet', 'Links', 'ffmpeg.exe'),
        'C:\\ffmpeg\\bin\\ffmpeg.exe',
        path.join(process.env.ProgramFiles || 'C:\\Program Files', 'ffmpeg', 'bin', 'ffmpeg.exe')];
    for (const c of candidatos) {
        const vivo = await new Promise((resolver) => {
            try {
                const p = spawn(c, ['-version'], { windowsHide: true });
                p.on('error', () => resolver(false));
                p.on('close', (codigo) => resolver(codigo === 0));
            } catch (_e) { resolver(false); }
        });
        if (vivo) { ffmpegRutaCache = c; return c; }
    }
    ffmpegRutaCache = null;
    return null;
}

/** Corre ffmpeg con args en ARRAY (cero shell) y devuelve código + cola de stderr. */
function correrFfmpeg(args, timeoutMs) {
    return new Promise((resolver) => {
        const ruta = ffmpegRutaCache;
        if (!ruta) return resolver({ codigo: -1, stderrCola: 'ffmpeg no está' });
        let cola = '';
        const p = spawn(ruta, args, { windowsHide: true });
        const reloj = setTimeout(() => { try { p.kill(); } catch (_e) { /* ya murió */ } }, timeoutMs || 1800000);
        p.stderr.on('data', (d) => { cola = (cola + d.toString()).slice(-4000); });
        p.on('error', (e) => { clearTimeout(reloj); resolver({ codigo: -1, stderrCola: String(e.message || e) }); });
        p.on('close', (codigo) => { clearTimeout(reloj); resolver({ codigo, stderrCola: cola }); });
    });
}

/** ffprobe vive al lado de ffmpeg (o en el PATH con él). */
function rutaFfprobe() {
    if (!ffmpegRutaCache) return null;
    return ffmpegRutaCache === 'ffmpeg' ? 'ffprobe'
        : ffmpegRutaCache.replace(/ffmpeg\.exe$/i, 'ffprobe.exe');
}

/** Radiografía de un archivo multimedia: duración, códecs, dimensiones. */
function probarMedio(rutaArchivo) {
    return new Promise((resolver) => {
        const probe = rutaFfprobe();
        if (!probe) return resolver({ ok: false });
        let salida = '';
        const p = spawn(probe, ['-v', 'quiet', '-print_format', 'json',
            '-show_format', '-show_streams', rutaArchivo], { windowsHide: true });
        const reloj = setTimeout(() => { try { p.kill(); } catch (_e) { /* ya murió */ } }, 30000);
        p.stdout.on('data', (d) => { salida += d.toString(); });
        p.on('error', () => { clearTimeout(reloj); resolver({ ok: false }); });
        p.on('close', (codigo) => {
            clearTimeout(reloj);
            if (codigo !== 0) return resolver({ ok: false });
            try {
                const j = JSON.parse(salida);
                const v = (j.streams || []).find((s) => s.codec_type === 'video');
                const a = (j.streams || []).find((s) => s.codec_type === 'audio');
                resolver({
                    ok: true,
                    duracion: j.format && j.format.duration ? parseFloat(j.format.duration) : 0,
                    video: v ? { codec: v.codec_name, ancho: v.width, alto: v.height } : null,
                    audio: a ? { codec: a.codec_name } : null
                });
            } catch (_e) { resolver({ ok: false }); }
        });
    });
}

/** Una fuente del sistema para drawtext (arial vive en todo Windows). */
function fuenteSistema() {
    const candidatas = ['C:\\Windows\\Fonts\\arial.ttf', 'C:\\Windows\\Fonts\\segoeui.ttf',
        '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'];
    for (const f of candidatas) if (fsNodo.existsSync(f)) return f;
    return null;
}

/** io de la Oficinista (E13a): documentos Word/PDF en Documentos\Marionett. */
function ioOficinista() {
    const carpeta = path.join(app.getPath('documents'), 'Marionett');
    return {
        consultar: (sistema, prompt) => cerebro.consultar(leerConfig(dirDatos), sistema, prompt),
        ultimaRespuesta: () => {
            for (let i = historial.length - 1; i >= 0; i--) {
                if (historial[i].rol === 'marionett') return historial[i].texto;
            }
            return null;
        },
        carpetaSalida: () => { fsNodo.mkdirSync(carpeta, { recursive: true }); return carpeta; },
        existe: (ruta) => fsNodo.existsSync(ruta),
        escribir: (ruta, buffer) => fsNodo.writeFileSync(ruta, buffer),
        leer: (ruta) => { try { return fsNodo.readFileSync(ruta, 'utf8'); } catch (_e) { return null; } },
        avisar: (texto) => decirEspontaneo(texto),
        // Fotos de internet para las diapositivas (E10a: el FOTÓGRAFO del
        // navegador busca en Wikipedia + Commons + Openverse y veta bancos
        // con marca de agua); la Oficinista verifica con electora + vigía.
        // Sin internet → listas vacías/null, jamás se rompe nada.
        buscarFotos: async (consulta) => {
            const traerJson = async (api) => {
                const r = await fetch(api, { headers: fotografo.UA, signal: AbortSignal.timeout(12000) });
                return r.ok ? r.json() : null;
            };
            try { return await fotografo.buscar(consulta, traerJson); }
            catch (_e) { return []; }
        },
        // Los OJOS de la vigía: el cerebro del turno mira la miniatura y
        // dicta si la foto muestra el sujeto y está limpia. Un cerebro sin
        // visión devuelve {ok:false} y la Oficinista sigue sin vigía.
        mirarFoto: (sistema, prompt, imagen) =>
            cerebro.mirar(leerConfig(dirDatos), sistema, prompt, imagen),
        bajarFoto: async (url) => {
            try {
                const cabeceras = fotografo.UA;
                const r = await fetch(url, { headers: cabeceras, signal: AbortSignal.timeout(20000) });
                if (!r.ok) return null;
                const datos = Buffer.from(await r.arrayBuffer());
                // Formato por bytes mágicos, no por extensión.
                if (datos.length > 8 && datos.readUInt32BE(0) === 0x89504E47) return { datos, formato: 'png' };
                if (datos.length > 2 && datos[0] === 0xFF && datos[1] === 0xD8) return { datos, formato: 'jpeg' };
                return null;
            } catch (_e) { return null; }
        }
    };
}

/** io completo de la Editora: disco, búsqueda, ffmpeg y oído whisper. */
function ioEditora() {
    const dirTmp = path.join(dirDatos, 'tmp');
    fsNodo.mkdirSync(dirTmp, { recursive: true });
    return {
        dondeFfmpeg,
        correrFfmpeg,
        probar: (ruta) => probarMedio(ruta),
        fuente: fuenteSistema,
        // El chef SOLO propone: una vuelta de consultar, jamás ejecuta nada.
        consultar: (sistema, prompt) => cerebro.consultar(leerConfig(dirDatos), sistema, prompt),
        buscarArchivo: (nombre) => win32.buscarArchivoUsuario(nombre),
        buscarProfundo: (nombre) => win32.buscarArchivoEnTodosLosDiscos(nombre),
        existe: (ruta) => fsNodo.existsSync(ruta),
        tamano: (ruta) => { try { return fsNodo.statSync(ruta).size; } catch (_e) { return 0; } },
        escribir: (ruta, textoSalida) => fsNodo.writeFileSync(ruta, textoSalida, 'utf8'),
        dirTemporal: dirTmp,
        subtitular: async (rutaWav) => {
            // El oído se enciende SOLO (mayordomo); luego el wav viaja en
            // base64 al puerto local — ni un byte sale de la PC.
            const arranque = await mayordomo.asegurar('voz');
            if (arranque === 'falta' || arranque === 'fallo') {
                return { ok: false, error: mayordomo.explicar('voz', arranque) };
            }
            const b64 = fsNodo.readFileSync(rutaWav).toString('base64');
            const r = await oirSubtitular(leerConfig(dirDatos), b64, 'wav');
            try { fsNodo.unlinkSync(rutaWav); } catch (_e) { /* tmp: no pasa nada */ }
            return r;
        },
        avisar: (textoAviso) => decirEspontaneo(textoAviso)
    };
}

/* ------------------------------------------------------------------ */
/* E6e — el oído con DOS motores: python (clásico) u oido.exe (cpp)    */
/* ------------------------------------------------------------------ */

/** io real para hablar con whisper-server (conversión webm→wav incluida). */
function ioOidoCpp() {
    const dirTmp = path.join(dirDatos, 'tmp');
    fsNodo.mkdirSync(dirTmp, { recursive: true });
    return {
        dirTmp,
        escribir: (ruta, buf) => fsNodo.writeFileSync(ruta, buf),
        leer: (ruta) => fsNodo.readFileSync(ruta),
        borrar: (ruta) => { try { fsNodo.unlinkSync(ruta); } catch (_e) { /* tmp */ } },
        correrFfmpeg,
        hayFfmpeg: () => dondeFfmpeg()
    };
}

/** Transcribir por el motor elegido (contrato idéntico hacia afuera). */
function oirTranscribir(config, b64, formato) {
    return config.oidoMotor === 'cpp'
        ? oidocpp.transcribir(config, b64, formato, ioOidoCpp())
        : voz.transcribir(config, b64, formato);
}

function oirSubtitular(config, b64, formato) {
    return config.oidoMotor === 'cpp'
        ? oidocpp.subtitular(config, b64, formato, ioOidoCpp())
        : voz.subtitular(config, b64, formato);
}

function oirSalud(config) {
    return config.oidoMotor === 'cpp' ? oidocpp.salud(config) : voz.salud(config);
}

/** Descarga un archivo por fetch a disco (streaming, sin shell). */
async function descargarArchivo(url, destino, alAvanzar) {
    try {
        const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(1800000) });
        if (!r.ok) return null;
        const total = parseInt(r.headers.get('content-length') || '0', 10);
        const trozos = [];
        let bajado = 0, ultimoPct = -25;
        for await (const trozo of r.body) {
            trozos.push(Buffer.from(trozo));
            bajado += trozo.length;
            if (alAvanzar && total) {
                const pct = Math.floor((bajado / total) * 100);
                if (pct >= ultimoPct + 25 && pct < 100) { ultimoPct = pct; alAvanzar(pct); }
            }
        }
        fsNodo.writeFileSync(destino, Buffer.concat(trozos));
        return bajado;
    } catch (_e) {
        return null;
    }
}

/** PowerShell con -Command y args en ARRAY (cero cmd, cero concatenación de shell). */
function correrPowerShell(guion, timeoutMs) {
    return new Promise((resolver) => {
        let salida = '';
        let p;
        try {
            p = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', guion],
                { windowsHide: true });
        } catch (_e) { return resolver(null); }
        const reloj = setTimeout(() => { try { p.kill(); } catch (_e) { /* ya */ } }, timeoutMs || 180000);
        p.stdout.on('data', (d) => { salida += d.toString(); });
        p.on('error', () => { clearTimeout(reloj); resolver(null); });
        p.on('close', (cod) => { clearTimeout(reloj); resolver(cod === 0 ? salida : null); });
    });
}

/* ------------------------------------------------------------------ */
/* P1 — el HABLA: piper.exe → wav → parlantes, con boca sincronizada   */
/* ------------------------------------------------------------------ */

/** Corre piper.exe: el texto entra por STDIN (jamás por argumento). */
function correrPiper(exe, args, textoStdin, timeoutMs) {
    return new Promise((resolver) => {
        let p;
        try { p = spawn(exe, args, { windowsHide: true }); }
        catch (_e) { return resolver({ codigo: -1 }); }
        const reloj = setTimeout(() => { try { p.kill(); } catch (_e) { /* ya */ } }, timeoutMs || 30000);
        p.on('error', () => { clearTimeout(reloj); resolver({ codigo: -1 }); });
        p.on('close', (codigo) => { clearTimeout(reloj); resolver({ codigo }); });
        try { p.stdin.write(textoStdin, 'utf8'); p.stdin.end(); }
        catch (_e) { /* si stdin murió, close reporta el código */ }
    });
}

/** Suena el wav por los parlantes (SoundPlayer de .NET, sin ventana). */
/** C8: proceso de reproducción actual y generación anti-frases-coladas. */
let procReproduccion = null;
let hablaGen = 0;
let hablandoHastaMs = 0;

function reproducirWav(ruta) {
    return new Promise((resolver) => {
        let p;
        try {
            p = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command',
                "(New-Object Media.SoundPlayer '" + ruta.replace(/'/g, "''") + "').PlaySync()"],
                { windowsHide: true });
        } catch (_e) { return resolver(null); }
        procReproduccion = p;
        const reloj = setTimeout(() => { try { p.kill(); } catch (_e) { /* ya */ } }, 120000);
        p.on('error', () => { clearTimeout(reloj); procReproduccion = null; resolver(null); });
        p.on('close', () => { clearTimeout(reloj); procReproduccion = null; resolver(''); });
    });
}

/** ¿Su voz está sonando ahora? (reloj propio, barato) */
function estaHablando() { return Date.now() < hablandoHastaMs; }

/**
 * C8: corta su voz AL INSTANTE y vacía la cola de frases pendientes.
 * La frase en vuelo (sintetizando o reproduciéndose) se descarta por
 * generación; la reproducción se mata por proceso.
 */
function cortarHabla() {
    hablaGen += 1;
    colaHabla = Promise.resolve();
    hablandoHastaMs = 0;
    if (procReproduccion) {
        try { procReproduccion.kill(); } catch (_e) { /* ya murió */ }
        procReproduccion = null;
    }
    enMotor('if (window.setSpeaking) window.setSpeaking(false)');
}

/** Cola del habla: una frase a la vez, nada de voces encimadas. */
let colaHabla = Promise.resolve();

/** Si el habla está activa e instalada, di esto (segundo plano, sin bloquear). */
function hablarSiToca(texto) {
    const cfg = leerConfig(dirDatos);
    if (!cfg.hablaActiva || !cfg.hablaExe || !fsNodo.existsSync(cfg.hablaExe)) return;
    const gen = hablaGen; // C8: si la cortan mientras sintetiza, no sale
    colaHabla = colaHabla.then(async () => {
        const dirTmp = path.join(dirDatos, 'tmp');
        fsNodo.mkdirSync(dirTmp, { recursive: true });
        const r = await habla.hablar(cfg, texto, {
            dirTmp, correrPiper, existe: (p) => fsNodo.existsSync(p)
        });
        if (!r.ok) return;   // muda antes que ruidosa: el texto ya está escrito
        if (gen !== hablaGen) { try { fsNodo.unlinkSync(r.wav); } catch (_e) { /* cortada */ } return; }
        let ms = 1500;
        try { ms = habla.duracionWavMs(fsNodo.statSync(r.wav).size); } catch (_e) { /* estimado */ }
        hablandoHastaMs = Date.now() + Math.min(ms, 60000);
        enMotor('if (window.setSpeaking) window.setSpeaking(true)');
        setTimeout(() => {
            if (Date.now() >= hablandoHastaMs) {
                enMotor('if (window.setSpeaking) window.setSpeaking(false)');
            }
        }, Math.min(ms, 60000));
        await reproducirWav(r.wav);
        if (Date.now() >= hablandoHastaMs) hablandoHastaMs = 0;
        try { fsNodo.unlinkSync(r.wav); } catch (_e) { /* tmp */ }
    }).catch(() => { colaHabla = Promise.resolve(); });
}

/** Busca un .exe por nombre dentro de una carpeta (dos niveles bastan). */
function buscarExeEn(dir, nombre) {
    try {
        for (const e of fsNodo.readdirSync(dir, { withFileTypes: true })) {
            const ruta = path.join(dir, e.name);
            if (e.isFile() && e.name.toLowerCase() === nombre.toLowerCase()) return ruta;
            if (e.isDirectory()) {
                try {
                    for (const e2 of fsNodo.readdirSync(ruta, { withFileTypes: true })) {
                        if (e2.isFile() && e2.name.toLowerCase() === nombre.toLowerCase()) return path.join(ruta, e2.name);
                    }
                } catch (_e) { /* subcarpeta ilegible */ }
            }
        }
    } catch (_e) { /* carpeta ilegible */ }
    return null;
}

/* ------------------------------------------------------------------ */
/* E6d — io REAL del Guardaespaldas (Defender, hashes, Descargas)      */
/* ------------------------------------------------------------------ */

function carpetaDescargas() {
    return path.join(process.env.USERPROFILE || os.homedir(), 'Downloads');
}

/** MpCmdRun.exe: primero la Platform (la fresca), luego la clásica. */
function rutaMpCmdRun() {
    try {
        const plataforma = 'C:\\ProgramData\\Microsoft\\Windows Defender\\Platform';
        const versiones = fsNodo.readdirSync(plataforma).sort().reverse();
        for (const v of versiones) {
            const ruta = path.join(plataforma, v, 'MpCmdRun.exe');
            if (fsNodo.existsSync(ruta)) return ruta;
        }
    } catch (_e) { /* sin Platform: probamos la clásica */ }
    const clasica = path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Windows Defender', 'MpCmdRun.exe');
    return fsNodo.existsSync(clasica) ? clasica : null;
}

/** Escaneo PUNTUAL con Defender de verdad. Código 0=limpio, 2=amenaza. */
function escanearConDefender(ruta) {
    return new Promise((resolver) => {
        const mp = rutaMpCmdRun();
        if (!mp) return resolver(null);
        let salida = '';
        const p = spawn(mp, ['-Scan', '-ScanType', '3', '-File', ruta], { windowsHide: true });
        const reloj = setTimeout(() => { try { p.kill(); } catch (_e) { /* ya murió */ } }, 300000);
        p.stdout.on('data', (d) => { salida = (salida + d.toString()).slice(-2000); });
        p.on('error', () => { clearTimeout(reloj); resolver(null); });
        p.on('close', (codigo) => { clearTimeout(reloj); resolver({ codigo, salida }); });
    });
}

/** SHA-256 en streaming (los mamuts de >512 MB se saltan: null). */
function hashearArchivo(ruta) {
    return new Promise((resolver) => {
        try {
            if (fsNodo.statSync(ruta).size > 512 * 1024 * 1024) return resolver(null);
            const h = crypto.createHash('sha256');
            const s = fsNodo.createReadStream(ruta);
            s.on('data', (d) => h.update(d));
            s.on('end', () => resolver(h.digest('hex')));
            s.on('error', () => resolver(null));
        } catch (_e) { resolver(null); }
    });
}

/** Descargas de los últimos 7 días (las 25 más recientes). */
async function listarDescargasRecientes() {
    try {
        const dir = carpetaDescargas();
        const corte = Date.now() - 7 * 24 * 3600 * 1000;
        return fsNodo.readdirSync(dir)
            .map((n) => { try { const st = fsNodo.statSync(path.join(dir, n)); return st.isFile() && st.mtimeMs > corte ? { n, t: st.mtimeMs } : null; } catch (_e) { return null; } })
            .filter(Boolean).sort((a, b) => b.t - a.t).slice(0, 25)
            .map((x) => path.join(dir, x.n));
    } catch (_e) { return []; }
}

function ioGuardia() {
    return {
        correrPS: (guion, timeoutMs) => win32.correrPS(guion, timeoutMs),
        escanearDefender: escanearConDefender,
        buscarArchivo: (nombre) => win32.buscarArchivoUsuario(nombre),
        existe: (ruta) => fsNodo.existsSync(ruta),
        listarDescargas: listarDescargasRecientes,
        hashear: hashearArchivo,
        avisar: (textoAviso) => decirEspontaneo(textoAviso),
        ahora: () => Date.now()
    };
}

/** Vigilancia EN VIVO de Descargas: fs.watch + debounce por archivo. */
let vigiaDescargas = null;
const vigiaPendientes = new Map();
function sincronizarVigilancia() {
    const activa = !!leerConfig(dirDatos).guardiaActiva;
    if (!activa && vigiaDescargas) { vigiaDescargas.close(); vigiaDescargas = null; return; }
    if (activa && !vigiaDescargas) {
        const dir = carpetaDescargas();
        if (!fsNodo.existsSync(dir)) return;
        try {
            vigiaDescargas = fsNodo.watch(dir, (_evento, nombre) => {
                if (!nombre || vigiaPendientes.has(nombre)) return;
                // Debounce 3 s: que el navegador TERMINE de bajarlo primero.
                vigiaPendientes.set(nombre, setTimeout(async () => {
                    vigiaPendientes.delete(nombre);
                    const ruta = path.join(dir, nombre);
                    try {
                        if (!fsNodo.existsSync(ruta) || !fsNodo.statSync(ruta).isFile()) return;
                        const v = await guardaespaldas.revisarDescarga(dirDatos, ruta, ioGuardia());
                        if (v) decirEspontaneo(v.texto);
                    } catch (_e) { /* el vigía jamás tumba la app */ }
                }, 3000));
            });
        } catch (_e) { vigiaDescargas = null; }
    }
}

/**
 * Lanza una misión con ojos EN SEGUNDO PLANO: el chat responde al toque y
 * el avance llega por burbujas. Antes revisa que los ojos estén vivos.
 */
function lanzarMision(objetivo) {
    const config = leerConfig(dirDatos);
    // PERSONA V1 (D5): el modo TRABAJO va atado a la misión REAL —
    // arranca aquí y se apaga cuando la misión termina, no a los 3 turnos.
    persona.misionIniciada();
    (async () => {
        // VÍA DIRECTA (21/11, tras 6 planes B fallidos): «manda X a la
        // papelera» es una operación de ARCHIVOS. Primero el disco; los
        // píxeles solo si el disco no lo encuentra.
        const nombre = misionMod.archivoParaPapelera(objetivo);
        if (nombre) {
            if (/[:\\]/.test(nombre)) { // ruta completa: sin buscar
                const envio = await win32.enviarAPapelera(nombre);
                persona.misionTerminada(envio.ok); // evento afectivo VERIFICADO
                decirEspontaneo(envio.ok
                    ? 'Misión cumplida por la VÍA DIRECTA: mandé ' + nombre + ' a la papelera por el sistema de archivos (verificado contra el disco; recuperable desde la Papelera).'
                    : 'No pude enviar ' + nombre + ' a la papelera: ' + envio.detalle + '.');
                return;
            }
            let carpetasMiradas = [];
            for (const candidato of misionMod.candidatosDeNombre(nombre)) {
                const res = await win32.buscarArchivoUsuario(candidato);
                if (!res) break; // PowerShell no respondió: directo a la vía visual
                if (res.carpetas.length) carpetasMiradas = res.carpetas;
                const rutas = res.rutas;
                if (!rutas.length) continue;
                if (rutas.length > 1) {
                    persona.misionTerminada(null); // ni arrancó: no se puntúa
                    decirEspontaneo('Hay ' + rutas.length + ' archivos con ese nombre:\n' +
                        rutas.map((x) => '  ' + x).join('\n') +
                        '\nDime «misión: manda <ruta completa> a la papelera» y voy sin dudar.');
                    return;
                }
                const envio = await win32.enviarAPapelera(rutas[0]);
                if (envio.ok) {
                    persona.misionTerminada(true);
                    decirEspontaneo('Misión cumplida por la VÍA DIRECTA, sin mover un solo pixel: encontré ' +
                        rutas[0] + ' y lo mandé a la papelera por el sistema de archivos. Verificado: ya no está en su carpeta (recuperable desde la Papelera).');
                    return;
                }
                decirEspontaneo('Encontré ' + rutas[0] + ' pero no pude enviarlo (' + envio.detalle + '). Pruebo la vía visual…');
                break;
            }
            if (!/[:\\]/.test(nombre)) {
                decirEspontaneo('No encontré «' + nombre + '» por la vía directa. Miré en:\n' +
                    (carpetasMiradas.length ? carpetasMiradas.map((d) => '  ' + d).join('\n') : '  (PowerShell no me dijo)') +
                    '\n…y hasta 4 niveles bajo tu perfil. Si sabes la ruta: «misión: manda <ruta completa> a la papelera». Mientras, pruebo la vía visual…');
            }
        }

        // Los ojos se encienden SOLOS: el usuario jamás abre una consola.
        const ojos = await mayordomo.asegurar('vision');
        if (ojos === 'falta' || ojos === 'fallo') {
            persona.misionTerminada(null); // ni arrancó: no se puntúa
            decirEspontaneo(mayordomo.explicar('vision', ojos) + ' Luego repite la misión.');
            return;
        }
        if (ojos === 'arrancado') decirEspontaneo('Encendí mis ojos yo misma; arranco con la misión…');
        const r = await piloto.correrMision(
            dirDatos, objetivo, config.presupuestoMision || 20, ioPiloto(), Date.now());
        if (r.pasosReceta) operadora.registrarSecuencia(r.pasosReceta);
        persona.misionTerminada(!!(r.mision && r.mision.estado === 'cumplida'));
        decirEspontaneo(r.texto);
    })().catch((e) => {
        persona.misionTerminada(false);
        decirEspontaneo('La misión tropezó feo: ' + String(e.message || e).slice(0, 120));
    });
    const avisoPlantilla = /[\[\]]/.test(objetivo)
        ? ' (OJO: veo corchetes de plantilla en el objetivo — la próxima vez dime el nombre REAL del archivo.)'
        : '';
    return 'Misión aceptada: «' + objetivo + '». Te voy contando cada turno; «detente» la frena.' + avisoPlantilla;
}

/**
 * El cerebro de la Programadora: el MÁS potente con clave disponible.
 * Orden auto: Coarena (Claude) → SambaNova (DeepSeek) → Groq → Gemma local.
 */
function cerebrosProgramadora(config) {
    const pedidoFijo = config.programadoraMotor;
    const orden = (pedidoFijo && pedidoFijo !== 'auto')
        ? [pedidoFijo, 'groq', 'ollama'] : ['coarena', 'sambanova', 'openrouter', 'groq', 'ollama'];
    const lista = [];
    for (const id of orden) {
        if (nubes.proveedorDe(id) && nubes.clavesDe(config, id).length) {
            lista.push({
                id: id + ' (' + nubes.modeloDe(config, id) + ')',
                pensar: (s, p) => nubes.consultar(leerConfig(dirDatos), id, s, p, undefined,
                    { max_tokens: 12000, temperature: 0.2 })
            });
        } else if (id === 'groq' && config.groqApiKey) {
            lista.push({ id: 'groq (' + (config.groqModelo || '?') + ')', pensar: (s, p) => groq.consultar(leerConfig(dirDatos), s, p) });
        } else if (id === 'ollama') {
            lista.push({ id: 'gemma local', pensar: (s, p) => ollama.consultar(leerConfig(dirDatos), s, p) });
        }
    }
    if (!lista.length) lista.push({ id: 'gemma local', pensar: (s, p) => ollama.consultar(leerConfig(dirDatos), s, p) });
    return lista;
}

/** Cerebros BARATOS para los roles de apoyo (Planificadora/Arquitecta/Revisora). */
function cerebrosBaratos(config) {
    const lista = [];
    if (config.groqApiKey) {
        lista.push({ id: 'groq (' + (config.groqModelo || '?') + ')', pensar: (s, p) => groq.consultar(leerConfig(dirDatos), s, p) });
    }
    lista.push({ id: 'gemma local', pensar: (s, p) => ollama.consultar(leerConfig(dirDatos), s, p) });
    return lista;
}

/** Lanza un encargo de la Programadora en segundo plano (burbujas). */
function lanzarPrograma(pedido) {
    const config = leerConfig(dirDatos);
    const candidatos = cerebrosProgramadora(config);
    const apoyos = cerebrosBaratos(config);
    const cer = programadoraMod.pensarConRespaldo(candidatos, (t) => decirEspontaneo(t));
    const apoyo = programadoraMod.pensarConRespaldo(apoyos, () => {});
    (async () => {
        const r = await agentesMod.programarEnEquipo(pedido, {
            pensarPotente: cer.pensar,
            pensarBarato: apoyo.pensar,
            escribir: (nombre, archivos) => taller.escribir(dirDatos, nombre, archivos),
            ejecutar: (carpeta, orden) => taller.ejecutar(carpeta, orden),
            avisar: (t) => decirEspontaneo(t),
            cargarMemoria: () => taller.cargarMemoria(dirDatos),
            guardarLeccion: (l) => taller.guardarLeccion(dirDatos, l),
            escribirBitacora: (c, t) => taller.escribirBitacora(c, t)
        }, { rondas: config.programadoraRondas || 3 });
        decirEspontaneo(r.texto);
        if (r.ok && r.carpeta) shell.openPath(r.carpeta); // la jaula se abre sola
    })().catch((e) => decirEspontaneo('La Programadora tropezó feo: ' + String(e.message || e).slice(0, 140)));
    const avisoChico = /gemma|groq/.test(candidatos[0].id)
        ? ' (Ojo: sin clave de Coarena/SambaNova programo con un cerebro más chico; para apps grandes: «clave coarena TU_CLAVE».)'
        : '';
    return 'Encargo aceptado: «' + pedido.slice(0, 140) + '». EQUIPO en marcha: ' +
           'Planificadora/Arquitecta/Revisora con ' + apoyos[0].id + '; Coder y Doctora con ' + candidatos[0].id +
           ' (respaldos: ' + candidatos.slice(1).map((c) => c.id).join(', ') +
           '). Taller en jaula; te aviso agente por agente.' + avisoChico;
}

/** Las «manos» de la Operadora: win32 real + área de trabajo de Electron. */
function ioOperadora() {
    return {
        listarVentanas: win32.listarVentanas,
        abrirApp: win32.abrirApp,
        manos,
        cerrarVentana: win32.cerrarVentana,
        moverVentana: win32.moverVentana,
        maximizarVentana: win32.maximizarVentana,
        minimizarVentana: win32.minimizarVentana,
        areaTrabajo: () => {
            const a = screen.getPrimaryDisplay().workArea;
            return { x: a.x, y: a.y, ancho: a.width, alto: a.height };
        },
        lanzarMision,
        detenerMision: () => piloto.detener(),
        ejecutarRecetaVision: (receta) => {
            (async () => {
                const config = leerConfig(dirDatos);
                const ojos = await mayordomo.asegurar('vision');
                if (ojos === 'falta' || ojos === 'fallo') {
                    decirEspontaneo(mayordomo.explicar('vision', ojos) + ' Luego repite la receta.');
                    return;
                }
                const r = await piloto.correrRecetaVision(dirDatos, receta, ioPiloto(), Date.now());
                decirEspontaneo(r.texto);
            })().catch((e) => decirEspontaneo('La receta tropezó: ' + String(e.message || e).slice(0, 120)));
            return 'Repitiendo la receta «' + receta.nombre + '» con mis propios ojos (sin gastar tokens)…';
        }
    };
}

/**
 * Pregunta al venv del oído qué piezas tiene DE VERDAD (versiones de
 * faster-whisper, av y ctranslate2). Verdad del disco, no suposiciones.
 */
function versionesOido(python) {
    return new Promise((res) => {
        const codigo = 'import av, ctranslate2, faster_whisper;' +
            "print('faster-whisper', faster_whisper.__version__, '| av', av.__version__, '| ctranslate2', ctranslate2.__version__)";
        const p = spawn(python, ['-c', codigo], { windowsHide: true });
        let salida = '';
        p.stdout.on('data', (d) => { salida += d; });
        p.stderr.on('data', (d) => { salida += d; });
        p.on('exit', () => res(salida.trim().slice(0, 300) || '(sin respuesta)'));
        p.on('error', (e) => res('no pude preguntarle: ' + String(e.message || e)));
    });
}

/**
 * Enciende el vínculo teléfono↔PC con el token de la config.
 * Devuelve las URLs para el teléfono (una por IP de la LAN).
 */
async function encenderVinculo() {
    const config = leerConfig(dirDatos);
    if (!config.vinculoToken) return null;
    if (vinculo) return vinculo.urls();
    // E8a — icono para «añadir a pantalla de inicio» (si existe).
    let icono = null;
    try { icono = fsNodo.readFileSync(path.join(__dirname, '..', 'renderer', 'icono.png')); }
    catch (_e) { /* sin icono no pasa nada */ }
    vinculo = vinculoMod.crearVinculo({
        puerto: config.vinculoPuerto || vinculoMod.PUERTO_DEF,
        token: config.vinculoToken,
        atender: (texto) => atenderDesdeFuera(texto),
        avisar: (texto) => decirEspontaneo(texto),
        icono,
        io: {
            // Teléfono→PC: a Descargas\Marionett del teléfono, sin pisar
            // jamás (regla de la casa): si existe, se numera.
            guardar: (nombre, datos) => {
                const dir = path.join(carpetaDescargas(), 'Marionett del teléfono');
                fsNodo.mkdirSync(dir, { recursive: true });
                const ext = path.extname(nombre);
                const base = path.basename(nombre, ext);
                let destino = path.join(dir, nombre);
                for (let n = 2; fsNodo.existsSync(destino); n++) {
                    destino = path.join(dir, base + ' (' + n + ')' + ext);
                }
                fsNodo.writeFileSync(destino, datos);
                return destino;
            },
            leer: (ruta) => fsNodo.readFileSync(ruta)
        }
    });
    try {
        await vinculo.listo;
    } catch (e) {
        const detalle = String(e.message || e).slice(0, 100);
        vinculo = null;
        throw new Error('no pude abrir el puerto del vínculo: ' + detalle);
    }
    return vinculo.urls();
}

/** E8a — la ventanita del QR: escanear en vez de tipear 60 caracteres. */
let ventanaQr = null;
function mostrarVentanaQr(urls) {
    const html = qrMod.paginaQr(urls[0], urls);
    if (ventanaQr && !ventanaQr.isDestroyed()) { ventanaQr.close(); }
    ventanaQr = new BrowserWindow({
        width: 440, height: 640, resizable: true, minimizable: false,
        title: 'Marionett — vincular teléfono', autoHideMenuBar: true,
        webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true }
    });
    ventanaQr.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    ventanaQr.on('closed', () => { ventanaQr = null; });
}

/** Pausa global: mascota quieta, sin comentarios, sin tareas, sin Operadora. */
function pausarTodo() {
    pausaGlobal = true;
    if (mascota.estaActiva()) mascota.desactivar();
    piloto.detener(); // una misión en vuelo también se frena
    refrescarMenuBandeja();
}

function reanudarTodo() {
    pausaGlobal = false;
    sincronizarMascota();
    refrescarMenuBandeja();
}

/** ¿El mensaje pide pausar o reanudar todo? Devuelve respuesta o null. */
function procesarPausa(texto) {
    const t = String(texto || '').toLowerCase()
        .replace(/[áà]/g, 'a').replace(/[éè]/g, 'e').replace(/[íì]/g, 'i')
        .replace(/[óò]/g, 'o').replace(/[úù]/g, 'u')
        .replace(/[¿?¡!.,]/g, '').replace(/\s+/g, ' ').trim();
    if (/^(pausa todo|pausa total|quieta|modo torneo|detente del todo)$/.test(t)) {
        if (pausaGlobal) return 'Ya estoy en pausa total. «Continúa» me despierta.';
        pausarTodo();
        return 'Pausa total: me quedo quieta, sin comentarios, sin tareas programadas y sin tocar ventanas. ' +
               '«Continúa» me devuelve a la vida. (Ideal si vas a jugar con anticheat.)';
    }
    if (/^(continua|reanuda|sigue|despierta|fin de la pausa)$/.test(t)) {
        if (!pausaGlobal) return null; // «sigue» puede ser parte de otra charla
        reanudarTodo();
        return '¡De vuelta! Vida propia y tareas reactivadas.';
    }
    if (pausaGlobal && /^(abre|cierra|pon|mueve|manda|lleva|maximiza|minimiza|mision|vision|haz la receta|ejecuta la receta)/.test(t)) {
        return 'Estoy en pausa total y no toco ventanas. Dime «continúa» y lo hago.';
    }
    return null;
}

/* ------------------------------------------------------------------ */
/* E11 — el Pulso: iniciativa propia con reglas frías                  */
/* ------------------------------------------------------------------ */
const estadoPulso = pulso.crearEstado(Date.now());
let relojPulso = null;
/** C4: reloj de esconderse al borde y estado del último oculto. */
let relojBorde = null;
let ocultoPorBorde = null; // {borde, area} | null
/** C4 fix: sesión con movida real + gracia tras activar a mano. */
let ultimaMovidaAvatar = 0;
let graciaBordeHasta = 0;
let ruedaSinMarcarMs = 0;   // A6: ventana de tiempo en que la RUEDA no marca «movida»
let movInternaHastaMs = 0;   // E25: paseo/alarma de la mascota → movida DESARMADA
let arrastreUsuario = false; // E26: botón presionado sobre la ventana (arrastre)

/* E12 — la Iniciativa: proyectos propios cuando el usuario está tranquilo.
 * ejecutarOrdenInterna se publica en registrarIpc (misma cadena del chat,
 * con yaEnrutado=true: la orden del proyecto ya es canónica). */
const estadoIniciativa = iniciativa.crearEstado(Date.now());
let ejecutarOrdenInterna = async () => {};
let relojIniciativa = null;

function iniciarRelojIniciativa() {
    if (relojIniciativa) clearInterval(relojIniciativa);
    relojIniciativa = setInterval(async () => {
        try {
            diagnostico.latir('iniciativa');
            const config = leerConfig(dirDatos);
            const perfil = memoria.snapshot(dirDatos);
            const diario = cronista.resumenReciente(dirDatos, Date.now());
            const toca = iniciativa.tocaProyecto(estadoIniciativa, Date.now(), {
                activo: config.iniciativaPropia !== false,
                enPausa: pausaGlobal,
                hora: new Date().getHours(),
                ultimaCharla: estadoPulso.ultimaCharla,
                hayContexto: !!(perfil || diario),
                bitacora: iniciativa.leerBitacora(dirDatos)
            });
            if (!toca) return;
            await iniciativa.lanzarProyecto(dirDatos, { perfil, diario }, {
                consultar: (sistema, prompt) => cerebro.consultar(config, sistema, prompt),
                ejecutar: (orden) => ejecutarOrdenInterna(orden),
                avisar: (texto) => decirEspontaneo(texto)
            });
        } catch (e) { diagnostico.reg('iniciativa', 'intento de proyecto fallido', (e && e.stack) || e); }
    }, 5 * 60 * 1000);
}

/**
 * C4: vigila la ventana cada 400 ms — la arrastras al borde y te alejas →
 * se oculta; el cursor cerca de ese borde la devuelve. Una ocultación a
 * mano (botón) no tiene borde guardado y este reloj jamás la regresa.
 */
function iniciarRelojBorde() {
    if (relojBorde) clearInterval(relojBorde);
    relojBorde = setInterval(() => {
        try {
            diagnostico.latir('borde');
            if (!ventanaAvatar || ventanaAvatar.isDestroyed()) return;
            if (ventanaAvatar.isVisible()) {
                ocultoPorBorde = null;
                // Nunca movida esta sesión o recién activada a mano: no se esconde.
                if (!borde.puedeOcultar({
                    movidaMs: ultimaMovidaAvatar,
                    graciaHasta: graciaBordeHasta,
                    ahoraMs: Date.now()
                })) return;
                const rect = ventanaAvatar.getBounds();
                const area = screen.getDisplayMatching(rect).workArea;
                const cursor = screen.getCursorScreenPoint();
                const b = borde.decidirOcultar(rect, area, cursor);
                if (b) {
                    ventanaAvatar.hide();
                    ocultoPorBorde = { borde: b, area };
                }
                return;
            }
            if (!ocultoPorBorde) return; // oculta a mano: no molestar
            const cursor = screen.getCursorScreenPoint();
            if (borde.decidirMostrar(cursor, ocultoPorBorde)) {
                ventanaAvatar.show();
                ocultoPorBorde = null;
            }
        } catch (e) { diagnostico.reg('borde', 'tick del borde roto', (e && e.stack) || e); }
    }, 400);
}

function iniciarRelojPulso() {
    if (relojPulso) clearInterval(relojPulso);
    relojPulso = setInterval(async () => {
        try {
            diagnostico.latir('pulso');
            const config = leerConfig(dirDatos);
            const diario = cronista.resumenReciente(dirDatos, Date.now());
            const perfil = memoria.snapshot(dirDatos);
            const gesto = pulso.latir(estadoPulso, Date.now(), {
                enPausa: pausaGlobal,
                activo: config.pulsoActivo !== false,
                hora: new Date().getHours(),
                hayContexto: !!(diario || perfil)
            });
            if (!gesto) return;
            // C10: ánimo real del día (clima cada6h + interacciones de hoy)
            const climaHoy = await meteo.obtenerClima(dirDatos, { ahoraMs: Date.now() });
            const animoHoy = persona.animosDelDia(climaHoy, Date.now());
            // E12g: hora en 24 h (el «05:39 p. m.» confundía al cerebro
            // local: saludó con «media noche» a las 17:39) + franja fija.
            const encargo = pulso.armarEncargo(gesto.tipo, {
                horaTexto: new Date().toLocaleString('es-PE', { hour: '2-digit', minute: '2-digit', hour12: false, weekday: 'long' }),
                hora: new Date().getHours(),
                diario, perfil,
                // P11: solo el saludo (una vez por sesion) lleva el aviso de
                // memoria llena; los comentarios espontaneos no repiten el rollo.
                avisoMemoria: gesto.tipo === 'saludo' ? memoria.avisoLleno(dirDatos) : null,
                // C10: una sola línea con lo medido; el texto lo pone el LLM
                animo: animoHoy.animo + ' — carisma ' + animoHoy.carisma.toFixed(2) +
                    '; clima: ' + animoHoy.clima
            });
            const r = await cerebro.consultar(config, pulso.SISTEMA_PULSO, encargo);
            if (r && r.ok && r.texto) decirEspontaneo(r.texto.trim().slice(0, 400));
        } catch (e) { diagnostico.reg('pulso', 'latido fallido', (e && e.stack) || e); }
    }, 60 * 1000);
}

/** Reloj de órdenes programadas: cada 30 s, con contexto fresco. */
function iniciarRelojTareas() {
    if (relojTareas) clearInterval(relojTareas);
    relojTareas = setInterval(async () => {
        // E22: el latido es del RELOJ, no de las tareas: sin tareas
        // vencidas no latía y la sonda «relojes» acusaba FALLA eterna.
        diagnostico.latir('tareas');
        if (pausaGlobal) return;
        const vencidas = programadas.reclamarVencidas(dirDatos, Date.now());
        for (const tarea of vencidas) {
            try {
                const config = leerConfig(dirDatos);
                // 1) ¿Es una orden del Ordenador? Corre en automático
                //    (el consentimiento se dio al agendarla).
                const deOrden = ordenador.procesarMensaje(
                    dirDatos, { ...config, autonomia: 'automatico' }, tarea.orden, Date.now());
                if (deOrden !== null) {
                    decirEspontaneo('Tarea [' + tarea.id + '] cumplida: ' + deOrden);
                    continue;
                }
                // 2) ¿Es una orden de la Operadora?
                const deOperadora = await operadora.ejecutarProgramada(
                    dirDatos, config, tarea.orden, Date.now(), ioOperadora());
                decirEspontaneo(deOperadora !== null
                    ? 'Tarea [' + tarea.id + '] cumplida: ' + deOperadora
                    : 'La tarea [' + tarea.id + '] «' + tarea.orden + '» no la entendí; revísala con «qué tareas tienes».');
            } catch (e) { diagnostico.reg('tareas', 'tarea programada fallida', (e && e.stack) || e); }
        }
    }, 30 * 1000);
}

/* ------------------------------------------------------------------ */
/* Ventanas                                                           */
/* ------------------------------------------------------------------ */

/** Crea la ventana flotante del avatar con la geometría recordada. */
function crearVentanaAvatar() {
    ultimaMovidaAvatar = 0;   // ventana nueva: sin movida esta sesión no se esconde sola
    const config = leerConfig(dirDatos);
    // ADVERSARIAL: aunque el disco venga envenenado, la geometría que
    // llega a BrowserWindow SIEMPRE es finita (nunca string/NaN).
    const vv = (config.ventana && typeof config.ventana === 'object') ? config.ventana : {};
    const num = (v, defecto) => (typeof v === 'number' && Number.isFinite(v)) ? v : defecto;
    ventanaAvatar = new BrowserWindow({
        width: num(vv.ancho, 420),
        height: num(vv.alto, 640),
        x: num(vv.x, undefined),
        y: num(vv.y, undefined),
        transparent: true,
        frame: false,
        resizable: true,
        hasShadow: false,
        alwaysOnTop: !!config.siempreEncima,
        skipTaskbar: false,
        webPreferences: {
            preload: path.join(__dirname, '..', 'preload', 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: false
        }
    });
    ventanaAvatar.loadFile(path.join(__dirname, '..', 'renderer', 'AvatarWebView.html'));
    // E17: errores y avisos del renderer van a la consola de errores.
    ventanaAvatar.webContents.on('console-message', (...args) => {
        try {
            const ev = args[0] || {};
            const nivel = typeof ev.level === 'number' ? ev.level : args[1];
            // Electron puede entregar nivel numérico (0-3) o texto; ambos formatos.
            const esAvisoONo = typeof nivel === 'number'
                ? nivel >= 2
                : /(warn|error|assert)/i.test(String(nivel || ''));
            if (!esAvisoONo) return;
            const mensaje = typeof ev.message === 'string' ? ev.message : String(args[2] || '');
            const linea = typeof ev.line === 'number' ? ev.line : args[3];
            const fuente = typeof ev.sourceId === 'string' ? ev.sourceId : String(args[4] || '');
            diagnostico.reg('renderer', mensaje, fuente + ':' + linea);
        } catch (_e) { /* la consola jamás tumba la consola */ }
    });
    ventanaAvatar.webContents.on('render-process-gone', (_ev, d) => {
        try { diagnostico.reg('renderer', 'proceso del avatar caído', d && d.reason); }
        catch (_e) { /* igual */ }
    });

    // Recordar geometría al mover/redimensionar (con un pequeño debounce).
    let temporizador = null;
    const recordar = () => {
        clearTimeout(temporizador);
        temporizador = setTimeout(() => {
            if (!ventanaAvatar || ventanaAvatar.isDestroyed()) return;
            const [x, y] = ventanaAvatar.getPosition();
            const [ancho, alto] = ventanaAvatar.getSize();
            guardarConfig(dirDatos, { ventana: { x, y, ancho, alto } });
        }, 400);
    };
    // Marca SOLO movidas reales del USUARIO (el show() no cambia bounds;
    // el paseo propio de la mascota DESARMA — E25): sin esto la ventana
    // jamás se esconde sola, ni al arrancar ni por caminarse al borde.
    let ultimosBounds = null;
    const marcarMovida = () => {
        if (!ventanaAvatar || ventanaAvatar.isDestroyed()) return;
        const b = ventanaAvatar.getBounds();
        const clave = [b.x, b.y, b.width, b.height].join(',');
        const cambio = !!(ultimosBounds && ultimosBounds !== clave);
        // A6 (rueda) + E25 (paseo propio) + usuario: todo decide aquí,
        // en un solo lugar puro y testeable (borde.movidaTrasEvento).
        ultimaMovidaAvatar = borde.movidaTrasEvento({
            ahoraMs: Date.now(),
            ruedaHastaMs: ruedaSinMarcarMs,
            internaHastaMs: movInternaHastaMs,
            cambioBounds: cambio,
            movidaMs: ultimaMovidaAvatar
        });
        ultimosBounds = clave;
    };
    ventanaAvatar.on('move', marcarMovida);
    ventanaAvatar.on('resize', marcarMovida);
    ventanaAvatar.on('move', recordar);
    ventanaAvatar.on('resize', recordar);
    ventanaAvatar.on('closed', () => { ventanaAvatar = null; });
}

/**
 * C9: captura la pantalla (ventanas de Marionett invisibles, ojos
 * OmniParser locales) y comenta lo que ve en UNA burbuja.
 */
async function mirarEsto() {
    decirEspontaneo('Un momento, miro…');
    const arranque = await mayordomo.asegurar('vision');
    if (arranque === 'falta' || arranque === 'fallo') {
        diagnostico.reg('mira', 'ojos no disponibles: ' + arranque, null, 'W');
        decirEspontaneo(mayordomo.explicar('vision', arranque));
        return;
    }
    const cfg = leerConfig(dirDatos);
    const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
    let vista;
    try {
        const capturado = await captura.capturarSinMarionett(
            BrowserWindow.getAllWindows(), captura.capturarPantalla, dormir);
        if (!capturado || !capturado.png) throw new Error('captura vacía');
        vista = await visionCliente.analizar(cfg.visionPuerto || 8765, capturado.png);
    } catch (e) {
        diagnostico.reg('mira', 'captura o visión fallida', (e && e.stack) || e);
        decirEspontaneo('No pude mirar la pantalla: ' + String(e.message || e).slice(0, 140));
        return;
    }
    if (!vista || !vista.ok) {
        diagnostico.reg('mira', 'visión sin resultado',
            (vista && vista.error) || 'error desconocido');
        decirEspontaneo('Mis ojos no pudieron ver esta vez: ' +
            String((vista && vista.error) || 'error desconocido').slice(0, 140));
        return;
    }
    const lista = visionCliente.compactarElementos(vista.elementos, 60);
    const hora = new Date().toLocaleString('es-PE',
        { hour: '2-digit', minute: '2-digit', hour12: false, weekday: 'long' });
    const encargo = mira.armarEncargo(lista, hora);
    const r = await cerebro.consultar(cfg, pulso.SISTEMA_PULSO, encargo);
    if (r && r.ok && r.texto) decirEspontaneo(r.texto.trim().slice(0, 400));
    else decirEspontaneo('Miré la pantalla pero el cerebro no me dejó comentarla.');
}

/** Abre (o enfoca) la ventana de configuración. */
function abrirConfiguracion() {
    if (ventanaConfig && !ventanaConfig.isDestroyed()) { ventanaConfig.focus(); return; }
    ventanaConfig = new BrowserWindow({
        width: 460,
        height: 420,
        title: 'Marionett — Configuración',
        autoHideMenuBar: true,
        webPreferences: {
            preload: path.join(__dirname, '..', 'preload', 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: false
        }
    });
    ventanaConfig.loadFile(path.join(__dirname, '..', 'renderer', 'configuracion.html'));
    ventanaConfig.on('closed', () => { ventanaConfig = null; });
}

/* ------------------------------------------------------------------ */
/* Puente hacia el motor (equivalente a AvatarView.evaluateJavascript) */
/* ------------------------------------------------------------------ */

/**
 * Ejecuta una expresión en la página del avatar, siempre con guarda
 * `if (window.fn)` para que un motor a medio cargar nunca reviente.
 */
function enMotor(expresion) {
    if (!ventanaAvatar || ventanaAvatar.isDestroyed()) return;
    ventanaAvatar.webContents.executeJavaScript(expresion).catch(() => { /* motor aún no listo */ });
}

/** Burbuja espontánea: Marionett habla sin que le pregunten. */
function decirEspontaneo(texto) {
    historial.push({ rol: 'marionett', texto });
    if (vinculo) vinculo.encolarEvento(texto);
    if (ventanaAvatar && !ventanaAvatar.isDestroyed()) {
        ventanaAvatar.webContents.send('mascota:decir', texto);
    }
    hablarSiToca(texto);   // P1: si tiene voz, las burbujas también suenan
    enMotor('if (window.setSpeaking) window.setSpeaking(true)');
    setTimeout(() => enMotor('if (window.setSpeaking) window.setSpeaking(false)'),
        Math.min(6000, Math.max(1500, texto.length * 35)));
}

/** Comentario espontáneo con IA sobre la ventana activa (solo el TÍTULO viaja a Groq). */
async function comentarioEspontaneoIA(tituloVentana) {
    const config = leerConfig(dirDatos);
    if (!config.groqApiKey) return;   // sin clave no hay chispa, y no molestamos
    const encargo = tituloVentana
        ? 'El usuario tiene abierta la ventana «' + tituloVentana + '». Haz UN comentario espontáneo, ' +
          'breve (máximo 25 palabras), pícaro o curioso sobre eso. No saludes, no preguntes si necesita ayuda.'
        : 'Haz UN comentario espontáneo y breve (máximo 25 palabras) para llamar la atención del usuario ' +
          'con cariño pícaro. No saludes, no preguntes si necesita ayuda.';
    const r = await cerebro.responder(config, [{ rol: 'usuario', texto: encargo }]);
    if (!r.ok) return;
    const texto = String(r.texto || '').trim();
    // GUARDIA (campo 2026-11-21): nadie espera un comentario espontáneo —
    // si el modelo devolvió su monólogo interno («Thinking Process…») o un
    // ensayo en vez de las 25 palabras pedidas, MEJOR CALLAR que asustar.
    if (!texto || razonamiento.esRazonamientoCrudo(texto)) return;
    if (texto.split(/\s+/).length > 40) return;
    decirEspontaneo(texto);
}

/** Enciende o apaga el modo mascota según la config. */
function sincronizarMascota() {
    if (pausaGlobal) return; // en pausa total nadie despierta a la mascota
    const config = leerConfig(dirDatos);
    if (config.modoMascota && !mascota.estaActiva()) {
        mascota.activar({
            ventana: () => ventanaAvatar,
            enMotor,
            decir: decirEspontaneo,
            comentarioIA: comentarioEspontaneoIA,
            leerConfig: () => leerConfig(dirDatos),
            // E25: cada paso del paseo propio aplaza la «movida de
            // usuario» — ella jamás se esconde sola por caminarse.
            alMoverInterno: (ms) => {
                const limite = Number(ms);
                if (Number.isFinite(limite)) movInternaHastaMs = Math.max(movInternaHastaMs, limite);
            },
            // E26: botón presionado O movida de usuario hace <1 s →
            // ella no mueve la ventana (pelear con el arrastre = bug).
            enArrastre: () => arrastreUsuario ||
                (ultimaMovidaAvatar > 0 && Date.now() - ultimaMovidaAvatar < 1000)
        });
    } else if (!config.modoMascota && mascota.estaActiva()) {
        mascota.desactivar();
    }
}

/**
 * Manda al motor el catálogo de clips importados (mismo contrato que
 * AvatarView.kt) y enciende los reposos automáticos. Se llama cuando el
 * avatar termina de cargar y tras cada importación nueva.
 */
function enviarCatalogoAlMotor() {
    const lista = catalogo.construirCatalogo(animaciones.listarClips(dirDatos));
    const json = JSON.stringify(JSON.stringify(lista));
    enMotor('if (window.setCatalogoAnimaciones) window.setCatalogoAnimaciones(' + json + ')');
    enMotor('if (window.setRepososAutomaticos) window.setRepososAutomaticos(true)');
}

/* ------------------------------------------------------------------ */
/* Bandeja del sistema                                                */
/* ------------------------------------------------------------------ */

/**
 * Icono de respaldo embebido (circulito violeta 16×16): si icono.png
 * faltara o no cargara, la bandeja JAMÁS queda invisible.
 */
const ICONO_RESPALDO =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAANElEQVR4nGOo8f3PQAnGJvif' +
    'AMZrACHNGIaQoxnFEHI1ww0ZNWBYGUBxQqJKUqZKZiIZAwDxSXNzRCj1QwAAAABJRU5ErkJggg==';

/** Construye el icono de bandeja y su menú contextual. */
function crearBandeja() {
    let icono = nativeImage.createFromPath(path.join(__dirname, '..', 'renderer', 'icono.png'));
    if (icono.isEmpty()) icono = nativeImage.createFromDataURL(ICONO_RESPALDO);
    bandeja = new Tray(icono.resize({ width: 16, height: 16 }));
    bandeja.setToolTip('Marionett Escritorio');
    refrescarMenuBandeja();
    bandeja.on('click', () => alternarVisibilidad());
}

/** Rearma el menú (se llama tras cada cambio de estado). */
function refrescarMenuBandeja() {
    const config = leerConfig(dirDatos);
    bandeja.setContextMenu(Menu.buildFromTemplate([
        { label: 'Mostrar / ocultar avatar', click: () => alternarVisibilidad() },
        {
            label: 'Siempre encima',
            type: 'checkbox',
            checked: !!config.siempreEncima,
            click: (item) => {
                guardarConfig(dirDatos, { siempreEncima: item.checked });
                if (ventanaAvatar) ventanaAvatar.setAlwaysOnTop(item.checked);
            }
        },
        {
            label: 'Modo mascota (vida propia)',
            type: 'checkbox',
            checked: !!config.modoMascota,
            enabled: !pausaGlobal,
            click: (item) => {
                guardarConfig(dirDatos, { modoMascota: item.checked });
                sincronizarMascota();
            }
        },
        {
            label: pausaGlobal ? 'Reanudar todo' : 'Pausar todo (modo torneo)',
            click: () => { if (pausaGlobal) reanudarTodo(); else pausarTodo(); }
        },
        { type: 'separator' },
        { label: 'Importar animaciones (.vrma)…', click: () => importarAnimacionesConDialogo() },
        { label: 'Abrir carpeta de animaciones', click: () => shell.openPath(animaciones.carpetaAnimaciones(dirDatos)) },
        { type: 'separator' },
        { label: 'Consola de errores…', click: () => abrirTerminalErrores() },
        { label: 'Configuración…', click: () => abrirConfiguracion() },
        { type: 'separator' },
        { label: 'Salir', click: () => app.quit() }
    ]));
}

/** Muestra u oculta la ventana del avatar. */
function alternarVisibilidad() {
    if (!ventanaAvatar) {
        crearVentanaAvatar();
        graciaBordeHasta = Date.now() + borde.GRACIA_TRAS_ACTIVAR;
        return;
    }
    if (ventanaAvatar.isVisible()) {
        ventanaAvatar.hide();
    } else {
        ventanaAvatar.show();
        ventanaAvatar.focus();
        graciaBordeHasta = Date.now() + borde.GRACIA_TRAS_ACTIVAR;
    }
}

/** Diálogo de importación de clips (archivos o carpeta del pack). */
async function importarAnimacionesConDialogo() {
    const eleccion = await dialog.showOpenDialog({
        title: 'Elige tus animaciones .vrma (o la carpeta del pack)',
        properties: ['openFile', 'multiSelections'],
        filters: [{ name: 'Animaciones VRMA', extensions: ['vrma'] }]
    });
    if (eleccion.canceled || !eleccion.filePaths.length) return;
    const resultado = animaciones.importarRutas(dirDatos, eleccion.filePaths);
    const total = animaciones.listarClips(dirDatos).length;
    enviarCatalogoAlMotor();   // los clips nuevos despiertan sin reiniciar
    dialog.showMessageBox({
        message: 'Animaciones importadas: ' + resultado.importados.length +
                 (resultado.omitidos.length ? ' (omitidas: ' + resultado.omitidos.length + ')' : '') +
                 '\nBiblioteca total: ' + total + ' clips.'
    });
}

/* ------------------------------------------------------------------ */
/* IPC (lo que el preload puede pedirle al proceso principal)          */
/* ------------------------------------------------------------------ */

/* E17 — la TERMINAL DE ERRORES: ventana aparte + su propio icono. */
let ventanaTerminal = null;

function abrirTerminalErrores() {
    if (ventanaTerminal && !ventanaTerminal.isDestroyed()) {
        ventanaTerminal.show();
        ventanaTerminal.focus();
        return;
    }
    ventanaTerminal = new BrowserWindow({
        width: 860, height: 560,
        title: 'Consola de errores - Marionett',
        backgroundColor: '#0b0f0c',
        webPreferences: {
            preload: path.join(__dirname, '..', 'preload', 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: false
        }
    });
    ventanaTerminal.loadFile(path.join(__dirname, '..', 'renderer', 'diagnostico.html'));
    ventanaTerminal.on('closed', () => { ventanaTerminal = null; });
}

/* E18 — VIGILANCIA ACTIVA: sonda cada10 s de todas las piezas. */
let relojSalud = null;

function instalarVigilancia() {
    for (const n of ['pulso', 'borde', 'iniciativa', 'tareas']) diagnostico.latir(n);

    diagnostico.vigilar('ventana-avatar', () =>
        (ventanaAvatar && !ventanaAvatar.isDestroyed()) ? 'ok'
            : { estado: 'falla', detalle: 'ventana del avatar destruida' });
    diagnostico.vigilar('bandeja', () =>
        (bandeja && !(bandeja.isDestroyed && bandeja.isDestroyed())) ? 'ok'
            : { estado: 'falla', detalle: 'icono de bandeja caído' });
    diagnostico.vigilar('relojes', (t) => {
        const esperados = [['pulso', 150000], ['borde', 4000],
            ['iniciativa', 400000], ['tareas', 120000]];
        const detenidos = esperados
            .filter(([n, margen]) => t - diagnostico.latidoDe(n) > margen)
            .map(([n]) => n);
        return detenidos.length
            ? { estado: 'falla', detalle: 'sin latir: ' + detenidos.join(', ') }
            : 'ok';
    });
    diagnostico.vigilar('cerebro', () => {
        const c = leerConfig(dirDatos);
        if (c.motor === 'ollama') return 'ok';
        const hay = (c.groqApiKey && String(c.groqApiKey).trim()) ||
            (Array.isArray(c.groqApiKeys) && c.groqApiKeys.length);
        return hay ? 'ok' : { estado: 'falla', detalle: 'sin clave Groq (Configuración)' };
    });
    diagnostico.vigilar('habla', () => {
        const c = leerConfig(dirDatos);
        if (!c.hablaActiva) return 'ok';
        return (c.hablaExe && fsNodo.existsSync(c.hablaExe)) ? 'ok'
            : { estado: 'falla', detalle: 'piper.exe no encontrado' };
    });
    diagnostico.vigilar('ojos', async () => {
        const c = leerConfig(dirDatos);
        try {
            const r = await visionCliente.salud(c.visionPuerto || 8765);
            return (r && r.ok) ? 'ok' : { estado: 'falla', detalle: 'OmniParser sin responder' };
        } catch (_e) {
            return { estado: 'falla', detalle: 'OmniParser sin responder' };
        }
    });
    diagnostico.vigilar('disco', () => {
        try {
            const ruta = path.join(dirDatos, 'salud.tmp');
            fsNodo.writeFileSync(ruta, 'ok');
            fsNodo.unlinkSync(ruta);
            return 'ok';
        } catch (e) {
            return { estado: 'falla', detalle: 'no escribe en datos: ' + (e.message || e) };
        }
    });

    const empujar = (lista) => {
        try {
            if (ventanaTerminal && !ventanaTerminal.isDestroyed()) {
                ventanaTerminal.webContents.send('diagnostico:salud', {
                    salud: lista, actividad: diagnostico.actividadResumen(),
                    funcionesVigiladas: diagnostico.cuantasVigiladas()
                });
            }
        } catch (_e) { /* ventana cerrada entre medias */ }
    };
    if (relojSalud) clearInterval(relojSalud);
    let ticksSalud = 0;
    relojSalud = setInterval(async () => {
        ticksSalud += 1;
        // E21: cada60 s se re-cuentan los módulos (perezosos) y suelta un
        // latido visible: el log SIEMPRE crece, aunque todo funcione bien.
        if (ticksSalud % 6 === 0) {
            try { diagnostico.instrumentarCache(); } catch (_e) { /* best-effort */ }
            try { diagnostico.latido(); } catch (_e) { /* best-effort */ }
        }
        try { empujar(await diagnostico.chequearSalud()); }
        catch (e) { diagnostico.reg('vigilia', 'chequeo roto: ' + (e.message || e)); }
    }, 10000);
    setTimeout(async () => {
        try { empujar(await diagnostico.chequearSalud()); } catch (_e) { /* ya */ }
    }, 5000);
    // E21: vigilancia TOTAL — todas las funciones exportadas de main/ ya
    // cargadas quedan envueltas (conteo, fallo con nombre, lentitud) y el
    // primer latido deja constancia en el log desde el arranque.
    try { diagnostico.instrumentarCache(); diagnostico.latido(); } catch (_e) { /* best-effort */ }
}

let bandejaDiag = null;

/** Icono de bandeja APARTE (rojo): clic izquierdo = consola de errores. */
function crearBandejaDiagnostico() {
    let icono = nativeImage.createFromPath(
        path.join(__dirname, '..', 'renderer', 'icono-diagnostico.png'));
    if (icono.isEmpty()) {
        icono = nativeImage.createFromPath(path.join(__dirname, '..', 'renderer', 'icono.png'));
    }
    bandejaDiag = new Tray(icono.resize({ width: 16, height: 16 }));
    bandejaDiag.setToolTip('Marionett - Consola de errores');
    bandejaDiag.setContextMenu(Menu.buildFromTemplate([
        { label: 'Abrir consola de errores', click: () => abrirTerminalErrores() },
        { label: 'Limpiar registros', click: () => diagnostico.limpiar() }
    ]));
    bandejaDiag.on('click', () => abrirTerminalErrores());
}

function registrarIpc() {
    const handleBruto = ipcMain.handle.bind(ipcMain);
    ipcMain.handle = (canal, fn) => handleBruto(canal,
        diagnostico.envolver(canal, fn, { relanzar: true }));
    const onBruto = ipcMain.on.bind(ipcMain);
    ipcMain.on = (canal, fn) => onBruto(canal,
        diagnostico.envolver(canal, fn, { relanzar: false }));
    ipcMain.handle('diagnostico:leer', () => {
        const entradas = diagnostico.leer();
        return {
            entradas, resumen: diagnostico.resumen(), total: entradas.length,
            salud: diagnostico.saludLista(), actividad: diagnostico.actividadResumen()
        };
    });
    ipcMain.on('diagnostico:limpiar', () => diagnostico.limpiar());
    ipcMain.on('diagnostico:abrir', () => abrirTerminalErrores());
    // El oído necesita el micrófono: concedemos SOLO 'media' y solo a
    // nuestras ventanas locales (file://). Nada más se autoriza.
    try {
        const { session } = require('electron');
        session.defaultSession.setPermissionRequestHandler((_wc, permiso, cb) => {
            cb(permiso === 'media');
        });
    } catch (_e) { /* en pruebas sin Electron no pasa nada */ }

    // --- Chat ---------------------------------------------------------
    // La MISMA puerta para lo tecleado y lo DICHO (E5b): la voz entra aquí.
    const atenderChat = async (texto, yaEnrutado) => {
        const limpio = String(texto || '').trim();
        // Versión LLANA para órdenes internas: minúsculas, sin tildes y sin
        // signos — «¿Muéstrame el registro de voz?» debe matchear igual.
        const llano = limpio.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .replace(/[¿?¡!.,;]/g, '').trim();
        if (!limpio) return { ok: false, texto: '' };
        // E11e PULIDORA: la cortesía no debe esquivar a los oficios.
        // «oye, ¿puedes buscar X porfa?» → «busca X» (solo para la cadena;
        // el historial guarda tu frase tal cual la dijiste).
        const pulido = pulidora.pulir(limpio);

        // Claves de nubes (E6b): se interceptan ANTES del historial — ni la
        // clave ni la orden quedan anotadas, ni viajan jamás a un cerebro.
        const ordenClave = nubes.interpretarOrdenClave(limpio);
        if (ordenClave) {
            const id = ordenClave.proveedor;
            const esGroq = id === 'groq';
            const cfgK = leerConfig(dirDatos);
            const actuales = esGroq ? groq.clavesGroq(cfgK) : nubes.clavesDe(cfgK, id);
            if (actuales.includes(ordenClave.clave)) {
                return { ok: true, texto: 'Esa clave de ' + id + ' ya la tenía (' + nubes.enmascarar(ordenClave.clave) + '); sigo con ' + actuales.length + ' cuenta(s).' };
            }
            const lista = actuales.concat(ordenClave.clave);
            const singular = esGroq ? 'groqApiKey' : nubes.PROVEEDORES[id].claveCfg;
            guardarConfig(dirDatos, { [singular]: lista[0], [singular + 's']: lista });
            return {
                ok: true,
                texto: 'Clave N.º ' + lista.length + ' de ' + id + ' guardada: ' + nubes.enmascarar(ordenClave.clave) + '. ' +
                       (lista.length > 1
                           ? 'Con ' + lista.length + ' cuentas ROTO entre ellas en cada llamada: si una choca con el límite, sigo con la otra. '
                           : '') +
                       'Ni la clave ni esta orden quedan en mi historial. («borra claves de ' + id + '» las quita.)'
            };
        }

        // E12f LLAVERO: cuentas y contraseñas — TAMBIÉN antes del historial.
        // La burbuja puede enseñar una clave UNA vez; al historial que leen
        // los cerebros solo entra la versión enmascarada (privado).
        {
            const deLlavero = llavero.procesarMensaje(pulido, ioLlavero());
            if (deLlavero !== null) {
                historial.push({ rol: 'usuario', texto: '(orden de llavero: los detalles no se anotan)' });
                historial.push({ rol: 'marionett', texto: deLlavero.privado });
                enMotor('if (window.setSpeaking) window.setSpeaking(true)');
                setTimeout(() => enMotor('if (window.setSpeaking) window.setSpeaking(false)'), 2500);
                return { ok: true, texto: deLlavero.texto };
            }
        }
        historial.push({ rol: 'usuario', texto: limpio });
        enMotor('if (window.setEmotion) window.setEmotion("thinking")');

        // Cadena determinista (cada eslabón responde o pasa el mensaje):
        // pausa global → memoria → recordatorios → Operadora → Ordenador → Groq.
        const responderLocal = (textoRespuesta) => {
            historial.push({ rol: 'marionett', texto: textoRespuesta });
            enMotor('if (window.setSpeaking) window.setSpeaking(true)');
            setTimeout(() => enMotor('if (window.setSpeaking) window.setSpeaking(false)'), 2500);
            return { ok: true, texto: textoRespuesta };
        };

        // Diagnóstico instantáneo: «¿qué versión eres?» responde SIN LLM.
        // Si esta respuesta no aparece, la PC corre un build viejo.
        {
            // OJO: también hay que quitar TILDES («¿qué versión eres?»);
            // sin esto la pregunta cae al LLM y se inventa una versión.
            const t = limpio.toLowerCase()
                .replace(/[áà]/g, 'a').replace(/[éè]/g, 'e').replace(/[íì]/g, 'i')
                .replace(/[óò]/g, 'o').replace(/[úù]/g, 'u')
                .replace(/[¿?¡!.,]/g, '').replace(/\s+/g, ' ').trim();
            if (/^(que version (eres|tienes|es esta)|version|que sabes hacer)$/.test(t)) {
                return responderLocal(
                    'Marionett Escritorio v' + app.getVersion() + ' — Operadora a bordo. ' +
                    'Sé abrir apps («abre spotify»), organizar ventanas («pon chrome a la izquierda»), ' +
                    'recetas («guarda esto como…»), tareas («cada noche a las 10 ordena mis descargas»), ' +
                    'memoria («recuerda que…»), bitácora («¿qué hiciste hoy?»), pausa total («pausa todo»), ' +
                    'ordenar archivos («ordena mis descargas», «ordena el disco D», «¿dónde pusiste X?») ' +
                    'misiones con ojos («misión: abre el bloc y escribe hola»; «detente» la frena) ' +
                    'cerebro local («usa el cerebro local» piensa con Gemma vía Ollama sin que nada ' +
                    'salga de tu PC; «usa groq» vuelve a la nube) ' +
                    'la Limpiadora («analiza el disco», «limpia el disco», «analiza el disco D», ' +
                    '«desinstala X», «¿dónde está X?») ' +
                    'y — nuevo en v0.9 — VOZ 100 % local: «activa la voz» y dime «Marionett, …» ' +
                    '(Whisper corre en tu PC; ni un byte de audio sale de ella). ' +
                    'Desde v0.15 tengo CORAZÓN TSUNDERE con memoria: me ganas (o me pierdes) con hechos. ' +
                    '«¿Cómo te sientes?» me abre el capó, «borra tu rencor» me reinicia el genio ' +
                    'y «personalidad cálida» apaga el teatro si lo prefieres. ' +
                    'Y EDITO VIDEO con ffmpeg local (v0.17, cocina completa): cortar/quitar tramos, ' +
                    'unir (con fundido), audio (extraer, silenciar, normalizar, volumen, música), ' +
                    'velocidad, rotar/escalar/vertical 9:16, marca de agua, texto, fotos, gif con paleta, ' +
                    'subtítulos con mi oído whisper (.srt o QUEMADOS) y hasta pedidos libres: ' +
                    '«edita X para whatsapp» — armo un plan, te lo enseño y TÚ confirmas. ' +
                    '«¿Qué sabes editar?» te da el catálogo completo. ' +
                    'Y desde v0.18 soy tu GUARDAESPALDAS: vigilo tus descargas en vivo (disfraces, ' +
                    'extensiones dobles, hashes), comparo tu arranque contra una línea base y uso ' +
                    'Windows Defender como músculo («escanea <archivo>»). «¿Qué sabes vigilar?» te cuenta.');
            }
        }

        // ¿Orden sobre el cerebro? («usa el cerebro local», «usa groq», …)
        {
            const ordenMotor = cerebro.interpretarOrdenMotor(limpio);
            if (ordenMotor !== null) {
                // Si el mayordomo aún está encendiendo Ollama, esperar:
                // nada de contestar «no responde» por pura impaciencia.
                if ((leerConfig(dirDatos).motor || 'groq') === 'ollama' || ordenMotor === 'ollama') {
                    await mayordomo.asegurar('ollama');
                }
                const r = await cerebro.procesarOrdenMotor(ordenMotor, leerConfig(dirDatos));
                if (r.nuevoMotor) guardarConfig(dirDatos, { motor: r.nuevoMotor });
                return responderLocal(r.texto);
            }
            const modeloNuevo = cerebro.interpretarModeloOllama(limpio);
            if (modeloNuevo !== null) {
                guardarConfig(dirDatos, { ollamaModelo: modeloNuevo });
                return responderLocal('Anotado: mi cerebro local será «' + modeloNuevo +
                    '». Si aún no está descargado:  ollama pull ' + modeloNuevo);
            }
        }

        // ¿Enseñar el registro de un servicio? («muéstrame el registro de voz»)
        {
            const mReg = /^(muestrame|muestra|ensename|ensena) (el )?(registro|log) de (la )?(voz|oido|ollama|cerebro|vision|ojos)$/.exec(llano);
            if (mReg) {
                const nombre = { voz: 'voz', oido: 'voz', ollama: 'ollama', cerebro: 'ollama', vision: 'vision', ojos: 'vision' }[mReg[5]];
                const ruta = path.join(dirDatos, 'registros', nombre + '.log');
                let cola;
                try {
                    const crudo = fsNodo.readFileSync(ruta, 'utf8');
                    cola = crudo.split(/\r?\n/).filter((l) => l.trim()).slice(-25).join('\n');
                } catch (_e) {
                    return responderLocal('Aún no existe el registro de ' + nombre + ' (' + ruta + '): ' +
                        'ese servidor no ha sido encendido por mí en esta PC.');
                }
                return responderLocal('Últimas líneas de registros\\' + nombre + '.log:\n' + (cola || '(vacío)'));
            }
        }

        // ¿Rastrear el disco entero buscando los modelos de Ollama?
        if (/^(busca|rastrea|encuentra) (mis |los )?modelos( de ollama)?$/.test(llano)) {
            (async () => {
                const hallados = await cerebro.ollamaBuscarProfundo();
                if (!hallados.length) {
                    decirEspontaneo('Rastreé C: y D: enteros y NO hay ninguna bodega de modelos de Ollama ' +
                        '(el par manifests+blobs no aparece). Conclusión honesta: los modelos ya no están ' +
                        'en esta PC. Toca descargar una vez:  ollama pull gemma4:e2b  (4.6 GB).');
                    return;
                }
                const lineas = hallados.map((h) => '• ' + h.dir + ' (' + h.pesoGB + ' GB): ' + h.modelos.join(', '));
                // La bodega con más modelos gana; se RECUERDA para siempre.
                const mejor = hallados.reduce((a, b) => (b.modelos.length > a.modelos.length ? b : a));
                guardarConfig(dirDatos, { ollamaDirModelos: mejor.dir });
                // MUDANZA, no guerra: la app de Ollama acapara el 11434
                // mirando la carpeta equivocada y revive sola si la matas.
                // Marionett se muda a SU puerto (11500) con la bodega buena.
                guardarConfig(dirDatos, { ollamaPuerto: PUERTO_OLLAMA_PROPIO });
                decirEspontaneo('¡Los encontré! Bodegas de modelos de Ollama en tu disco:\n' + lineas.join('\n') +
                    '\nY me lo arreglo yo misma SIN pelear con tu app de Ollama: me mudo a mi propio puerto (' +
                    PUERTO_OLLAMA_PROPIO + ') con esa bodega y reinicio mi cerebro…');
                const renacido = await mayordomo.reiniciar('ollama');
                if (renacido === 'ya' || renacido === 'arrancado') {
                    const informe = await cerebro.procesarOrdenMotor('estado', leerConfig(dirDatos));
                    decirEspontaneo('Veredicto tras la mudanza:\n' + informe.texto +
                        '\n(Opcional, para que TU app de Ollama también los vea: Settings → Model location → ' + mejor.dir + ')');
                } else {
                    decirEspontaneo('Anoté la bodega pero mi Ollama propio no levantó (' + renacido + '). ' +
                        'El detalle está en registros\\ollama.log. Plan B manual: app de Ollama → ' +
                        'Settings → Model location → ' + mejor.dir + ' → Quit y abrir.');
                }
            })().catch((e) => decirEspontaneo('El rastreo tropezó: ' + String(e.message || e).slice(0, 120)));
            return responderLocal('Rastreando C: y D: en busca de tus modelos de Ollama… puede tomar un par de minutos; te aviso con lo que encuentre.');
        }

        // ¿Vínculo teléfono↔PC? («vincula mi teléfono», E5c)
        {
            const ordenVinculo = vinculoMod.interpretarOrdenVinculo(llano);
            if (ordenVinculo === 'vincular') {
                let config = leerConfig(dirDatos);
                if (!config.vinculoToken) {
                    config = guardarConfig(dirDatos, { vinculoToken: vinculoMod.nuevoToken() });
                }
                let urls;
                try { urls = await encenderVinculo(); }
                catch (e) { return responderLocal('El vínculo tropezó: ' + String(e.message || e)); }
                if (!urls || !urls.length) {
                    return responderLocal('No veo ninguna red local activa: conecta la PC al Wi-Fi o al cable y repíteme.');
                }
                // E8a — adiós al tipeo: QR en pantalla, cámara y listo.
                try { mostrarVentanaQr(urls); } catch (_e) { /* sin ventana queda el texto */ }
                return responderLocal('¡Vínculo encendido! Te abrí una ventana con un QR: escanéalo con la ' +
                    'cámara del teléfono (MISMA Wi-Fi) y entras directo, sin tipear nada. ' +
                    'Luego dale «Añadir a pantalla de inicio» y quedo como una app más en tu celular. ' +
                    'Si Windows pregunta por el firewall, dale «Permitir» en redes privadas (una sola vez). ' +
                    'El QR lleva tu llave secreta: no lo compartas. «desvincula el teléfono» rompe la llave.');
            }
            if (ordenVinculo === 'desvincular') {
                guardarConfig(dirDatos, { vinculoToken: '' });
                if (vinculo) { vinculo.cerrar(); vinculo = null; }
                return responderLocal('Vínculo roto: llave anulada y puerta cerrada. «vincula mi teléfono» crea una llave nueva.');
            }
            if (ordenVinculo === 'estado') {
                const config = leerConfig(dirDatos);
                if (!config.vinculoToken) return responderLocal('Teléfono sin vincular. «vincula mi teléfono» enciende el puente.');
                return responderLocal(vinculo
                    ? 'Vínculo VIVO en el puerto ' + (config.vinculoPuerto || 8790) + ', solo en tu red local:\n' +
                      vinculo.urls().map((u) => '  ' + u).join('\n') +
                      '\n«vincula mi teléfono» te vuelve a mostrar el QR.'
                    : 'Hay llave guardada pero el puente está apagado: «vincula mi teléfono» lo enciende.');
            }
        }

        // E8a ¿Mandarle un archivo al teléfono? («mándale factura.pdf al teléfono»)
        {
            const nombreEnvio = vinculoMod.interpretarEnvioTelefono(llano);
            if (nombreEnvio) {
                const config = leerConfig(dirDatos);
                if (!config.vinculoToken) {
                    return responderLocal('Primero vinculemos: di «vincula mi teléfono», escanea el QR, y de ahí sí te mando archivos.');
                }
                try { await encenderVinculo(); } catch (e) {
                    return responderLocal('El vínculo no quiso encender: ' + String(e.message || e));
                }
                const b = await win32.buscarArchivoUsuario(nombreEnvio);
                if (!b || !b.rutas || !b.rutas.length) {
                    return responderLocal('No encontré «' + nombreEnvio + '» en tus carpetas de siempre ' +
                        '(Escritorio, Descargas, Documentos, Imágenes, Videos, Música). ' +
                        '¿Lo escribes con su extensión? También vale con comodines: «mándale *.pdf al teléfono».');
                }
                const enviados = [];
                for (const ruta of b.rutas.slice(0, 5)) {
                    let bytes = 0;
                    try { bytes = fsNodo.statSync(ruta).size; } catch (_e) { continue; }
                    vinculo.ponerEnBuzon(ruta, path.basename(ruta), bytes);
                    enviados.push(path.basename(ruta) + ' (' + (bytes / 1048576).toFixed(1) + ' MB)');
                }
                if (!enviados.length) return responderLocal('Encontré «' + nombreEnvio + '» pero no pude leerlo del disco.');
                vinculo.encolarEvento('Te dejé ' + (enviados.length === 1 ? 'un archivo' : enviados.length + ' archivos') +
                    ' en el buzón: toca la tarjeta verde para bajar.');
                return responderLocal('¡Al buzón del teléfono! ' + enviados.join(', ') +
                    '. En la página del vínculo le aparece la tarjeta verde para bajarlo (máximo unos segundos). ' +
                    'El archivo NO se mueve de tu PC: solo viaja una copia por tu red local.');
            }
        }

        // ¿Órdenes de las nubes potentes? (sobre texto CRUDO: conserva
        // mayúsculas del modelo y tolera <>, comillas y dobles espacios)
        {
            const on = nubes.interpretarOrdenNube(limpio);
            if (on) {
                if (on.tipo === 'GRATIS') {
                    const g = await nubes.modelosGratis(leerConfig(dirDatos), on.proveedor);
                    if (!g.ok) return responderLocal('No pude averiguar los gratis de ' + on.proveedor + ': ' + (g.detalle || ''));
                    let texto;
                    if (on.proveedor === 'openrouter') {
                        texto = 'Modelos GRATIS más potentes de OpenRouter (de ' + g.total + ' totales; precio 0 publicado, ordenados por contexto):\n' +
                            g.gratis.map((m) => '  • ' + m.id + (m.nota ? ' — ' + m.nota : '')).join('\n');
                    } else {
                        texto = 'Probé los modelos de ' + on.proveedor + ' UNO POR UNO con tu clave (1 token cada uno) — veredicto real, no suposición:\n' +
                            (g.gratis.length ? 'GRATIS para tu cuenta:\n' + g.gratis.map((m) => '  • ' + m.id).join('\n') : 'GRATIS para tu cuenta: ninguno respondió') +
                            (g.pago.length ? '\nDE PAGO (402): ' + g.pago.join(', ') : '') +
                            (g.otros.length ? '\nSIN VEREDICTO: ' + g.otros.join(', ') : '');
                    }
                    return responderLocal(texto + '\nFija el tuyo: «modelo de ' + on.proveedor + ' <nombre>».');
                }
                if (on.tipo === 'BORRAR') {
                    const singular = on.proveedor === 'groq' ? 'groqApiKey' : nubes.PROVEEDORES[on.proveedor].claveCfg;
                    guardarConfig(dirDatos, { [singular]: '', [singular + 's']: [] });
                    return responderLocal('Todas las claves de ' + on.proveedor + ' quedaron borradas de esta PC.');
                }
                if (on.tipo === 'LISTAR') {
                    const l = await nubes.listarModelos(leerConfig(dirDatos), on.proveedor);
                    if (!l.ok || !l.modelos.length) {
                        return responderLocal('No pude leer la lista de ' + on.proveedor + (l.error ? ' (' + l.error + ')' : '') +
                            '. ¿Hay internet? ¿La clave está bien?');
                    }
                    const tope = 30;
                    return responderLocal('Modelos REALES de ' + on.proveedor + ' ahora mismo (' + l.modelos.length + '):\n' +
                        l.modelos.slice(0, tope).map((m) => '  • ' + m).join('\n') +
                        (l.modelos.length > tope ? '\n  … y ' + (l.modelos.length - tope) + ' más — pide «modelos gratis de ' + on.proveedor + '» para ver solo los que puedes usar.' : '') +
                        '\nElige con: «modelo de ' + on.proveedor + ' <nombre>».');
                }
                if (on.tipo === 'MODELO') {
                    guardarConfig(dirDatos, { [nubes.PROVEEDORES[on.proveedor].modeloCfg]: on.modelo });
                    return responderLocal('GUARDADO de verdad: en ' + on.proveedor + ' usaré «' + on.modelo +
                        '». Repíteme tu «programa: …» para estrenarlo. ' +
                        '(Si la nube lo rechaza, te lo gritará con su error real.)');
                }
                const cfgN = leerConfig(dirDatos);
                const lineas = Object.keys(nubes.PROVEEDORES).map((id) => {
                    const p = nubes.PROVEEDORES[id];
                    const claves = nubes.clavesDe(cfgN, id);
                    return '  • ' + p.nombre + ': ' + (claves.length
                        ? claves.length + ' cuenta(s) [' + claves.map((c) => nubes.enmascarar(c)).join(' · ') + ']'
                        : 'SIN clave (dímela: clave ' + id + ' TU_CLAVE)') +
                        ' · modelo ' + nubes.modeloDe(cfgN, id);
                });
                const clavesGroq = groq.clavesGroq(cfgN);
                lineas.unshift('  • Groq: ' + (clavesGroq.length
                    ? clavesGroq.length + ' cuenta(s) [' + clavesGroq.map((c) => nubes.enmascarar(c)).join(' · ') + ']'
                    : 'SIN clave') + ' · modelo ' + (cfgN.groqModelo || '?'));
                return responderLocal('Mis nubes:\n' + lineas.join('\n') +
                    '\nCon 2+ cuentas por empresa ROTO entre ellas (más velocidad, menos 429). ' +
                    '«modelos gratis de <nube>» te dice cuáles puedes usar; «usa <nube>» cambia el chat.');
            }
        }

        // ¿La Programadora? («programa: una app de lista de tareas»)
        {
            const op = programadoraMod.interpretarOrden(limpio);
            if (op) return responderLocal(lanzarPrograma(op.pedido));
        }

        // ¿Orden sobre los servicios internos? («¿cómo están tus servicios?»)
        {
            const ordenServicios = mayordomoMod.interpretarOrdenServicios(llano);
            if (ordenServicios === 'estado') {
                return responderLocal(await mayordomo.estado());
            }
            if (ordenServicios === 'encender') {
                const encendidos = mayordomo.arrancarInstalados();
                return responderLocal(encendidos.length
                    ? 'Encendiendo en segundo plano: ' + encendidos.join(', ') + '. Te aviso cuando cada uno esté listo.'
                    : 'No hay nada instalado que encender todavía (instala voz/visión una sola vez y de ahí me encargo yo).');
            }
        }

        // ¿Orden sobre la voz? («activa la voz», «apaga la voz», «¿me escuchas?»)
        {
            const ordenVoz = voz.interpretarOrdenVoz(limpio);
            if (ordenVoz === 'activar') {
                // Nada de consolas: si el oído está instalado, se enciende solo.
                const arranque = await mayordomo.asegurar('voz');
                if (arranque === 'falta' || arranque === 'fallo') {
                    return responderLocal(mayordomo.explicar('voz', arranque));
                }
                const s = await oirSalud(leerConfig(dirDatos));
                guardarConfig(dirDatos, { vozActiva: true });
                if (ventanaAvatar && !ventanaAvatar.isDestroyed()) ventanaAvatar.webContents.send('voz:control', 'activar');
                return responderLocal('¡Oído encendido (' + (s.dispositivo === 'cuda' ? 'en tu RTX' : 'en CPU') +
                    ', 100 % local)! Llámame por mi nombre: «Marionett, limpia el disco». ' +
                    'Tras el nombre a secas te doy 15 segundos de atención. «apaga la voz» me duerme.');
            }
            if (ordenVoz === 'desactivar') {
                guardarConfig(dirDatos, { vozActiva: false });
                if (ventanaAvatar && !ventanaAvatar.isDestroyed()) ventanaAvatar.webContents.send('voz:control', 'desactivar');
                return responderLocal('Oído apagado: el micrófono queda libre y en paz.');
            }
            if (ordenVoz === 'modomanual' || ordenVoz === 'modauto') {
                const modo = ordenVoz === 'modomanual' ? 'manual' : 'auto';
                guardarConfig(dirDatos, { vozModo: modo });
                return responderLocal(modo === 'manual'
                    ? 'Modo manual: el micrófono solo escucha cuando pulsas el botón del micro (te doy8 segundos por pulsación) y no necesitas decir mi nombre.'
                    : 'Modo automático: escucho cuando hay voz y atiendo tras decir «Marionett» (15 segundos de atención tras el nombre).');
            }
            if (ordenVoz === 'piezas') {
                if (leerConfig(dirDatos).oidoMotor === 'cpp') {
                    return responderLocal('Mi oído nuevo (oido.exe) no tiene piezas de Python: es UN ejecutable ' +
                        'oficial de whisper.cpp ' + oidocpp.VERSION_WHISPER + ' y UN modelo (' +
                        (leerConfig(dirDatos).oidoModelo || oidocpp.MODELO_DEF) + '). Nada que se desafine con pip.');
                }
                const python = path.join(__dirname, '..', 'voz', 'venv', 'Scripts', 'python.exe');
                if (!fsNodo.existsSync(python)) return responderLocal(mayordomo.explicar('voz', 'falta'));
                const piezas = await versionesOido(python);
                const mAv = /\bav (\d+)/.exec(piezas);
                return responderLocal('Piezas de mi oído: ' + piezas + '. ' +
                    (mAv && parseInt(mAv[1], 10) >= 19
                        ? '¡Ahí está el problema! av debe ser MENOR a 19: di «repara mi oído».'
                        : 'Se ven sanas.'));
            }
            if (ordenVoz === 'reparar') {
                if (leerConfig(dirDatos).oidoMotor === 'cpp') {
                    const r = await mayordomo.reiniciar('voz');
                    return responderLocal(r === 'ya' || r === 'arrancado'
                        ? 'Mi oído nuevo no se repara con pip (no tiene): lo reinicié y está vivo. Si algo sigue mal, di «usa el oído clásico» o «instala mi oído nuevo» para rebajarlo de cero.'
                        : 'Reinicié mi oído nuevo pero no levantó (' + r + '). Di «instala mi oído nuevo» para rebajarlo de cero, o «usa el oído clásico».');
                }
                // Ella misma corre pip con los pins buenos y reenciende el
                // oído. El usuario JAMAS abre una consola para reparar.
                const python = path.join(__dirname, '..', 'voz', 'venv', 'Scripts', 'python.exe');
                const requisitos = path.join(__dirname, '..', 'voz', 'requirements.txt');
                if (!fsNodo.existsSync(python)) return responderLocal(mayordomo.explicar('voz', 'falta'));
                (async () => {
                    try {
                        await new Promise((res, rej) => {
                            const dirReg = path.join(dirDatos, 'registros');
                            fsNodo.mkdirSync(dirReg, { recursive: true });
                            const log = fsNodo.openSync(path.join(dirReg, 'voz-reparacion.log'), 'a');
                            const p = spawn(python, ['-m', 'pip', 'install', '--no-cache-dir', '-r', requisitos],
                                { windowsHide: true, stdio: ['ignore', log, log] });
                            p.on('exit', (cod) => (cod === 0 ? res() : rej(new Error('pip salio con codigo ' + cod))));
                            p.on('error', rej);
                        });
                        // VERIFICAR antes de cantar éxito (lección del 15/11:
                        // jamás decir «reparado» sin mirar las piezas).
                        const piezas = await versionesOido(python);
                        const mAv = /\bav (\d+)/.exec(piezas);
                        if (mAv && parseInt(mAv[1], 10) >= 19) {
                            decirEspontaneo('¡OJO! pip terminó pero av sigue en versión ' + mAv[1] +
                                ' (necesito < 19). Piezas: ' + piezas +
                                '. Mira registros\\voz-reparacion.log y pégale esas líneas al desarrollador.');
                            return;
                        }
                        const r = await mayordomo.reiniciar('voz');
                        decirEspontaneo(r === 'ya' || r === 'arrancado'
                            ? 'Oído reparado, VERIFICADO y reencendido. Piezas: ' + piezas +
                              '. Dime «prueba el micrófono» y hablamos.'
                            : 'Las piezas quedaron bien (' + piezas + ') pero el oído no levantó (' + r +
                              '). Dime «muéstrame el registro de voz».');
                    } catch (e) {
                        decirEspontaneo('La reparación tropezó: ' + String(e.message || e).slice(0, 120) +
                            '. El detalle está en registros\\voz-reparacion.log.');
                    }
                })();
                return responderLocal('Reparando mi oído yo misma: reinstalo sus piezas con las versiones ' +
                    'correctas (pip en segundo plano, ~1 minuto) y lo reenciendo. Te aviso.');
            }
            if (ordenVoz === 'probar') {
                const arranque = await mayordomo.asegurar('voz');
                if (arranque === 'falta' || arranque === 'fallo') {
                    return responderLocal(mayordomo.explicar('voz', arranque));
                }
                if (ventanaAvatar && !ventanaAvatar.isDestroyed()) ventanaAvatar.webContents.send('voz:control', 'probar');
                return responderLocal('Grabando 4 segundos SIN filtros: habla AHORA. ' +
                    'Te muestro exactamente lo que mi oído entienda (y cuánto tardó).');
            }
            if (ordenVoz === 'estado') {
                const s = await oirSalud(leerConfig(dirDatos));
                const activa = !!leerConfig(dirDatos).vozActiva;
                return responderLocal(!s.vivo
                    ? 'Mi servidor de oído no responde en el puerto ' + (leerConfig(dirDatos).vozPuerto || 8777) + '.'
                    : 'Oído ' + (activa ? 'ENCENDIDO' : 'apagado') + ', servidor vivo en ' +
                      (s.dispositivo === 'cuda' ? 'tu RTX' : 'CPU') + ' (' + s.modelo + '). Todo local.');
            }
        }

        // E6e ¿Orden sobre el MOTOR del oído? («instala mi oído nuevo»,
        // «usa el oído nuevo/clásico», «¿qué oído usas?»)
        {
            const ordenOido = oidocpp.interpretarOrdenOido(limpio);
            if (ordenOido === 'instalar') {
                const io = {
                    crearCarpeta: (d) => fsNodo.mkdirSync(d, { recursive: true }),
                    existe: (ruta) => fsNodo.existsSync(ruta),
                    descargar: descargarArchivo,
                    correrPS: correrPowerShell,
                    buscarExe: buscarExeEn,
                    avisar: (t) => decirEspontaneo(t)
                };
                (async () => {
                    const r = await oidocpp.instalar(dirDatos, leerConfig(dirDatos), io);
                    if (!r.ok) { decirEspontaneo('La instalación del oído nuevo tropezó: ' + r.error); return; }
                    guardarConfig(dirDatos, { oidoExe: r.exe, oidoModelo: r.modelo, oidoMotor: 'cpp' });
                    const arranque = await mayordomo.reiniciar('voz');
                    decirEspontaneo(arranque === 'ya' || arranque === 'arrancado'
                        ? '¡Oído nuevo instalado y VIVO! whisper.cpp ' + oidocpp.VERSION_WHISPER +
                          ' oficial + modelo ' + r.modelo + '. Sin Python, sin pip, sin DLLs: un .exe y un modelo. ' +
                          'Dime «prueba el micrófono». Si lo extrañas: «usa el oído clásico».'
                        : 'Instalé el oído nuevo (exe y modelo en su sitio) pero no levantó a tiempo (' + arranque +
                          '). El detalle está en registros\\voz.log.');
                })();
                return responderLocal('Voy: bajo el whisper.cpp OFICIAL ya compilado (' + oidocpp.VERSION_WHISPER +
                    ') y su modelo (~190 MB) en segundo plano. Tú no compilas NADA, lo juro por la lección Tauri. Te aviso en cada paso.');
            }
            if (ordenOido === 'cpp') {
                const cfg = leerConfig(dirDatos);
                if (!cfg.oidoExe || !fsNodo.existsSync(cfg.oidoExe)) {
                    return responderLocal('Todavía no tengo el oído nuevo en esta PC. Di «instala mi oído nuevo» y lo bajo yo (nada que compilar).');
                }
                guardarConfig(dirDatos, { oidoMotor: 'cpp' });
                const r = await mayordomo.reiniciar('voz');
                return responderLocal(r === 'ya' || r === 'arrancado'
                    ? 'Cambiado: ahora escucho con oido.exe (whisper.cpp, sin Python). «usa el oído clásico» deshace.'
                    : 'Cambié al oído nuevo pero no levantó (' + r + '). Mira registros\\voz.log o di «usa el oído clásico».');
            }
            if (ordenOido === 'python') {
                guardarConfig(dirDatos, { oidoMotor: 'python' });
                const r = await mayordomo.reiniciar('voz');
                return responderLocal(r === 'ya' || r === 'arrancado'
                    ? 'Cambiado: vuelvo al oído clásico (faster-whisper en tu RTX).'
                    : 'Volví al oído clásico pero no levantó (' + r + '): ' + mayordomo.explicar('voz', r) );
            }
            if (ordenOido === 'estado') {
                const cfg = leerConfig(dirDatos);
                return responderLocal(cfg.oidoMotor === 'cpp'
                    ? 'Escucho con mi oído NUEVO: oido.exe (whisper.cpp ' + oidocpp.VERSION_WHISPER +
                      ' oficial, modelo ' + (cfg.oidoModelo || oidocpp.MODELO_DEF) + ', CPU, cero Python).'
                    : 'Escucho con mi oído CLÁSICO (faster-whisper en Python' +
                      (cfg.oidoExe ? '). El nuevo está instalado: «usa el oído nuevo» cambia.' : '). ¿Quieres el nuevo sin Python? Di «instala mi oído nuevo».'));
            }
        }

        // P1 ¿Orden sobre el HABLA? («instala tu voz», «habla en voz alta»…)
        {
            const ordenHabla = habla.interpretarOrdenHabla(llano);
            if (ordenHabla === 'instalar') {
                const io = {
                    crearCarpeta: (d) => fsNodo.mkdirSync(d, { recursive: true }),
                    existe: (ruta) => fsNodo.existsSync(ruta),
                    descargar: descargarArchivo,
                    correrPS: correrPowerShell,
                    buscarExe: buscarExeEn,
                    avisar: (t) => decirEspontaneo(t)
                };
                (async () => {
                    const r = await habla.instalar(dirDatos, leerConfig(dirDatos), io);
                    if (!r.ok) { decirEspontaneo('La instalación de mi voz tropezó: ' + r.error); return; }
                    guardarConfig(dirDatos, { hablaExe: r.exe, hablaModelo: r.modelo, hablaActiva: true });
                    decirEspontaneo('¡Ya tengo voz! Soy yo, Marionett. Desde ahora te hablo en voz alta. ' +
                        '«modo mudo» me silencia, «habla en voz alta» me devuelve la voz.');
                })();
                return responderLocal('¡Por fin! Bajo mi voz en segundo plano: Piper ' + habla.VERSION_PIPER +
                    ' oficial (~23 MB) + la voz de Daniela (~115 MB, español, femenina). ' +
                    'Tú no compilas nada, como siempre. Te aviso en cada paso… y lo próximo que oigas será a mí.');
            }
            if (ordenHabla === 'activar') {
                const cfg = leerConfig(dirDatos);
                if (!cfg.hablaExe || !fsNodo.existsSync(cfg.hablaExe)) {
                    return responderLocal('Todavía no tengo voz en esta PC. Di «instala tu voz» y me la bajo yo (nada que compilar).');
                }
                guardarConfig(dirDatos, { hablaActiva: true });
                hablarSiToca('¿Me oyes? Aquí estoy.');
                return responderLocal('Habla encendida: desde ahora mis respuestas y avisos también suenan. «modo mudo» me calla.');
            }
            if (ordenHabla === 'desactivar') {
                guardarConfig(dirDatos, { hablaActiva: false });
                return responderLocal('Modo mudo: sigo escribiéndote todo, pero sin sonido. «habla en voz alta» me devuelve la voz.');
            }
            if (ordenHabla === 'probar') {
                const cfg = leerConfig(dirDatos);
                if (!cfg.hablaExe || !fsNodo.existsSync(cfg.hablaExe)) {
                    return responderLocal('Aún no tengo voz instalada: di «instala tu voz».');
                }
                if (!cfg.hablaActiva) guardarConfig(dirDatos, { hablaActiva: true });
                hablarSiToca('Probando, probando. Soy Marionett y esta es mi voz. ¿Qué tal suena? No te acostumbres a los cumplidos.');
                return responderLocal('Dándole voz a la prueba… si no oyes nada, revisa el volumen y que los parlantes no estén en otro dispositivo.');
            }
            if (ordenHabla === 'estado') {
                const cfg = leerConfig(dirDatos);
                return responderLocal(cfg.hablaExe && fsNodo.existsSync(cfg.hablaExe)
                    ? 'Tengo voz: ' + (cfg.hablaModelo || habla.VOZ_DEF) + ' (Piper local, CPU, cero nube), ahora mismo ' +
                      (cfg.hablaActiva ? 'ENCENDIDA.' : 'en modo mudo. «habla en voz alta» la enciende.')
                    : 'Todavía soy muda: solo escribo. Di «instala tu voz» y eso cambia en dos descargas.');
            }
        }

        // ¿Pausa total / continuar? (y bloqueo de órdenes mientras dura)
        const dePausa = procesarPausa(pulido);
        if (dePausa !== null) return responderLocal(dePausa);

        // ¿Ayuda global? «¿qué sabes hacer?» → catálogo honesto, sin LLM.
        {
            const deAyuda = pulidora.responderAyuda(llano);
            if (deAyuda !== null) return responderLocal(deAyuda);
        }

        // ¿Control del Pulso? («no comentes sola» / «comenta cuando quieras»)
        {
            const dePulso = pulso.procesarOrden(pulido);
            if (dePulso !== null) {
                guardarConfig(dirDatos, { pulsoActivo: dePulso.activar });
                return responderLocal(dePulso.texto);
            }
        }

        // ¿Iniciativa? («¿qué estás pensando?», «tus proyectos», «no
        // inicies proyectos») — consciencia honesta: estado real, no libreto.
        {
            const deIniciativa = iniciativa.procesarMensaje(dirDatos, pulido, Date.now());
            if (deIniciativa !== null) {
                if (deIniciativa.activar !== undefined) guardarConfig(dirDatos, { iniciativaPropia: deIniciativa.activar });
                return responderLocal(deIniciativa.texto);
            }
        }

        // ¿Sistema? (E12c: volumen, música, captura, hora, batería,
        // bloquear, apagar con confirmación) — determinista, cero LLM.
        {
            const deSistema = sistema.procesarMensaje(pulido, {
                correrPS: (guion) => win32.correrPS(guion, 120000),
                rutaCaptura: () => {
                    const carpeta = path.join(app.getPath('pictures'), 'Marionett');
                    fsNodo.mkdirSync(carpeta, { recursive: true });
                    const sello = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
                    return path.join(carpeta, 'captura-' + sello + '.png');
                },
                avisar: (textoAviso) => decirEspontaneo(textoAviso),
                ahora: () => Date.now()
            });
            if (deSistema !== null) return responderLocal(deSistema);
        }

        // ¿Memoria? («recuerda que…», «¿qué recuerdas?», «olvida lo de…»)
        const deMemoria = memoria.procesarMensaje(dirDatos, pulido);
        if (deMemoria !== null) return responderLocal(deMemoria);

        // ¿Es un recordatorio? («recuérdame X en 20 minutos / a las 3 pm»)
        const deRecordatorio = mascota.procesarMensaje(pulido, Date.now());
        if (deRecordatorio !== null) {
            historial.push({ rol: 'marionett', texto: deRecordatorio });
            return { ok: true, texto: deRecordatorio };
        }

        // E12h: lo INEQUÍVOCAMENTE web es del piloto ANTES de que la
        // Operadora lo intente como app de escritorio y ladre «no
        // encontré…» (caso real del 26/11: «abre gemini dile que genere
        // un dinosaurio» e «inicia sesion en gemini» murieron en ella).
        // «abre spotify» a secas SIGUE siendo de la Operadora.
        {
            const ordenWeb = pilotoWeb.interpretar(pulido);
            const esDeWeb = !!(ordenWeb && (ordenWeb.busqueda || ordenWeb.escribir ||
                ['login', 'registro', 'correo', 'recuperar', 'ponerClave'].includes(ordenWeb.accion) ||
                ordenWeb.navegador ||
                (ordenWeb.accion === 'abrir' && pilotoWeb.CHARLABLES.has(ordenWeb.sitio))));
            if (esDeWeb) {
                const deWebTemprano = pilotoWeb.procesarMensaje(leerConfig(dirDatos), pulido, ioPilotoWeb());
                if (deWebTemprano !== null) return responderLocal(deWebTemprano);
            }
        }

        // ¿Operadora? (apps, ventanas, recetas, tareas programadas, bitácora)
        const deOperadora = await operadora.procesarMensaje(
            dirDatos, leerConfig(dirDatos), pulido, Date.now(), ioOperadora());
        if (deOperadora !== null) return responderLocal(deOperadora);

        // ¿Guardaespaldas? (E6d: «escanea X», «analiza mis descargas»,
        // «¿qué hay nuevo en el arranque?»). Va ANTES que la Limpiadora,
        // pero le CEDE todo lo que huela a disco (reparto en interpretar).
        {
            const deGuardia = guardaespaldas.procesarMensaje(dirDatos, leerConfig(dirDatos), pulido, ioGuardia());
            if (deGuardia !== null) {
                if (typeof deGuardia === 'string') return responderLocal(deGuardia);
                if (deGuardia.nuevaGuardia !== undefined) {
                    guardarConfig(dirDatos, { guardiaActiva: deGuardia.nuevaGuardia });
                    sincronizarVigilancia();
                }
                return responderLocal(deGuardia.texto);
            }
        }

        // ¿Limpiadora? («limpia el disco», «¿a dónde se fue mi espacio?», y su sí/no)
        // Va ANTES que el Ordenador: él también reacciona a «limpia…» y se la robaba.
        const deLimpieza = limpiadora.procesarMensaje(dirDatos, pulido, {
            correrPS: (guion) => win32.correrPS(guion, 600000),
            avisar: (texto) => decirEspontaneo(texto),
            ahora: () => Date.now()
        });
        if (deLimpieza !== null) return responderLocal(deLimpieza);

        // ¿Editora? (E6c: «corta X de 0:10 a 1:30», «une A y B», «extrae el
        // audio de X», «convierte X a gif», «comprime X», «subtitula X»)
        const deEditora = editora.procesarMensaje(dirDatos, leerConfig(dirDatos), pulido, ioEditora());
        if (deEditora !== null) return responderLocal(deEditora);

        // ¿Piloto de apps web? (E10d: «abre youtube y busca lofi») — va
        // ANTES que la lectora: «abre youtube.com» es ventana, no resumen.
        const dePiloto = pilotoWeb.procesarMensaje(leerConfig(dirDatos), pulido, ioPilotoWeb());
        if (dePiloto !== null) return responderLocal(dePiloto);

        // ¿Lectora del navegador? (E10b: «lee <url>», «resume <url> y dime X»)
        const deLector = lector.procesarMensaje(leerConfig(dirDatos), pulido, {
            traer: async (url) => {
                try {
                    const r = await fetch(url, {
                        headers: { 'User-Agent': fotografo.UA['User-Agent'],
                            'Accept': 'text/html,text/plain;q=0.9,*/*;q=0.1' },
                        signal: AbortSignal.timeout(15000), redirect: 'follow'
                    });
                    const tipo = String(r.headers.get('content-type') || '');
                    if (!r.ok) return { ok: false, estado: r.status, tipo };
                    if (!/text\/html|text\/plain|xhtml/i.test(tipo)) {
                        return { ok: false, estado: r.status, tipo: 'no es una página de texto: ' + tipo.slice(0, 40) };
                    }
                    const datos = Buffer.from(await r.arrayBuffer());
                    if (datos.length > 3 * 1024 * 1024) return { ok: false, estado: 0, tipo: 'página demasiado pesada' };
                    return { ok: true, estado: r.status, tipo, html: datos.toString('utf8') };
                } catch (e) { return { ok: false, estado: 0, tipo: String((e && e.message) || e).slice(0, 80) }; }
            },
            consultar: (sistema, prompt) => cerebro.consultar(leerConfig(dirDatos), sistema, prompt),
            avisar: (texto) => decirEspontaneo(texto)
        });
        if (deLector !== null) return responderLocal(deLector);

        // ¿Buscadora? (E10c: «busca <algo>» estilo Perplexity — tres
        // fuentes, lectura de las mejores páginas y síntesis con citas)
        const deBuscadora = buscadora.procesarMensaje(leerConfig(dirDatos), pulido, {
            traer: async (url) => {
                try {
                    const r = await fetch(url, {
                        headers: { 'User-Agent': fotografo.UA['User-Agent'],
                            'Accept-Language': 'es-PE,es;q=0.9' },
                        signal: AbortSignal.timeout(15000), redirect: 'follow'
                    });
                    if (!r.ok) return { ok: false, estado: r.status };
                    const datos = Buffer.from(await r.arrayBuffer());
                    if (datos.length > 3 * 1024 * 1024) return { ok: false, estado: 0 };
                    return { ok: true, estado: r.status, html: datos.toString('utf8') };
                } catch (e) { return { ok: false, estado: 0 }; }
            },
            consultar: (sistema, prompt) => cerebro.consultar(leerConfig(dirDatos), sistema, prompt),
            avisar: (texto) => decirEspontaneo(texto)
        });
        if (deBuscadora !== null) return responderLocal(deBuscadora);

        // ¿Webera? (E11d: «crea una página web sobre X / sobre ti») — va
        // ANTES que la Oficinista para que «página» jamás caiga en «pdf».
        {
            const ioOf = ioOficinista();
            const deWeb = webera.procesarMensaje(leerConfig(dirDatos), pulido, {
                consultar: ioOf.consultar,
                carpetaSalida: ioOf.carpetaSalida,
                existe: ioOf.existe,
                escribir: (ruta, html) => fsNodo.writeFileSync(ruta, html, 'utf8'),
                abrir: async (ruta) => (await shell.openPath(ruta)) === '',
                avisar: (textoAviso) => decirEspontaneo(textoAviso)
            });
            if (deWeb !== null) return responderLocal(deWeb);
        }

        // E14: «ve a tu mundo» / «vuelve conmigo» — entra o sale del cuarto 3D.
        // Port conservador de OrdenDeMundo.kt: frase entera; lo dudoso va al modelo.
        const deMundo = mundoOrden.interpretar(pulido);
        if (deMundo !== null) {
            enMotor('if (window.setMundo) window.setMundo(' + deMundo + ')');
            return responderLocal(deMundo
                ? 'Marionett entró a su cuarto'
                : 'Marionett volvió contigo');
        }
        // ¿Oficinista? (E13a: «hazme un word sobre X», «guarda tu última
        // respuesta en un pdf», «convierte notas.txt a word»)
        const deOficina = oficinista.procesarMensaje(dirDatos, leerConfig(dirDatos), pulido, ioOficinista());
        if (deOficina !== null) return responderLocal(deOficina);

        // ¿Ordenador? (archivos: ordenar, deshacer, papelera, «dónde pusiste»)
        const deOrden = ordenador.procesarMensaje(dirDatos, leerConfig(dirDatos), pulido, Date.now());
        if (deOrden !== null) return responderLocal(deOrden);

        // ¿Orden de PERSONA? («¿cómo te sientes?», «personalidad tsundere/
        // cálida», «borra tu rencor») — transparencia y control, sin LLM.
        {
            const dePersona = persona.procesarOrden(pulido, leerConfig(dirDatos));
            if (dePersona !== null) {
                if (dePersona.nuevaPersonalidad) guardarConfig(dirDatos, { personalidad: dePersona.nuevaPersonalidad });
                return responderLocal(dePersona.texto);
            }
        }

        // PERSONA V1: decaer por tiempo + clasificar el mensaje (reglas
        // es-PE) + aplicar al estado afectivo. Si seguridad manda (crisis/
        // stop/alivio), la respuesta es FIJA y el LLM ni se entera.
        {
            const vuelta = persona.turnoUsuario(limpio, Date.now());
            if (vuelta && vuelta.respuestaFija) return responderLocal(vuelta.respuestaFija);
        }

        // E11 ENRUTADORA: ningún oficio reclamó el mensaje por regex.
        // Antes de caer al chat pelado, el CEREBRO mira el catálogo de
        // herramientas y decide si alguna sirve («no me acuerdo cuándo
        // erupcionó el Ubinas» → «busca erupción del volcán Ubinas»).
        // La orden canónica reentra por la cadena UNA sola vez
        // (yaEnrutado corta cualquier posibilidad de bucle).
        if (!yaEnrutado) {
            const eleccion = await enrutadora.decidir(pulido, {
                consultar: (sistema, prompt) => cerebro.consultar(leerConfig(dirDatos), sistema, prompt)
            });
            if (eleccion && eleccion.orden) {
                const reenviada = await atenderChat(eleccion.orden, true);
                if (reenviada && reenviada.ok) return reenviada;
            }
        }

        if ((leerConfig(dirDatos).motor || 'groq') === 'ollama') {
            await mayordomo.asegurar('ollama');   // pensar en local: cerebro encendido primero
        }
        const respuesta = await cerebro.responder(leerConfig(dirDatos), historial, undefined, memoriaCongelada);
        if (respuesta.ok) historial.push({ rol: 'marionett', texto: respuesta.texto });
        // El avatar "habla" un instante proporcional al largo de la respuesta.
        const ms = Math.min(6000, Math.max(1200, respuesta.texto.length * 35));
        enMotor('if (window.setSpeaking) window.setSpeaking(true)');
        setTimeout(() => enMotor('if (window.setSpeaking) window.setSpeaking(false)'), ms);
        return respuesta;
    };
    // E11 CRONISTA + PULSO en la puerta única: cada intercambio deja
    // huella (diario + perfil automático) y reinicia el silencio que el
    // Pulso respeta. Nada de esto retrasa la respuesta al usuario.
    const atenderYObservar = async (texto) => {
        pulso.registrarCharla(estadoPulso, Date.now());
        const r = await atenderChat(texto);
        try {
            cronista.observar(dirDatos, texto, (r && r.texto) || '', {
                consultar: (sistema, prompt) => cerebro.consultar(leerConfig(dirDatos), sistema, prompt)
            }, Date.now());
        } catch (_e) { /* la memoria automática jamás tumba el chat */ }
        return r;
    };
    atenderDesdeFuera = atenderYObservar;   // la única puerta, ahora sí pública
    // E12: los proyectos propios ejecutan por la MISMA cadena (orden canónica).
    ejecutarOrdenInterna = (orden) => atenderChat(orden, true);
    ipcMain.handle('chat:enviar', async (_evento, texto) => {
        const r = await atenderYObservar(texto);
        if (r && r.ok && r.texto) hablarSiToca(r.texto);   // P1: responde con VOZ
        return r;
    });

    // --- Voz local (E5b): el micrófono llega aquí ya grabado -----------
    let estadoVoz = { modo: 'pasivo' };
    let ultimoAvisoOido = 0;
    ipcMain.handle('voz:transcribir', async (_evento, carga) => {
        const config = leerConfig(dirDatos);
        let r = await oirTranscribir(config, (carga && carga.base64) || '', (carga && carga.formato) || 'webm');
        if (!r.ok) {
            // AUTOCURACIÓN: el mayordomo revisa; solo anuncia «lo encendí»
            // si DE VERDAD estaba apagado (si está vivo pero lento, mentir
            // con «apagado» confunde — lección del 15/11).
            const arranque = await mayordomo.asegurar('voz');
            if (arranque === 'falta' || arranque === 'fallo') {
                diagnostico.reg('voz', 'oído no disponible: ' + arranque, null, 'W');
                return { ok: false, accion: 'error', texto: mayordomo.explicar('voz', arranque) };
            }
            if (arranque === 'arrancado' && Date.now() - ultimoAvisoOido > 60000) {
                ultimoAvisoOido = Date.now();
                decirEspontaneo('Mi oído estaba apagado: lo encendí yo misma y reintento tu frase…');
            }
            r = await oirTranscribir(config, (carga && carga.base64) || '', (carga && carga.formato) || 'webm');
        }
        if (!r.ok) {
            const causa = r.error || 'desconocida';
            diagnostico.reg('voz', 'transcripción falló: ' + causa);
            const reparable = /metadata_errors|ModuleNotFoundError|ImportError|DLL load failed/i.test(causa);
            const esTimeout = /timeout|abort/i.test(causa);
            return { ok: false, accion: 'error',
                texto: esTimeout
                    ? 'Mi oído está VIVO pero esa frase tardó más de 30 segundos. Desde ahora anoto ' +
                      'cada paso en mi diario: dime «muéstrame el registro de voz» y veremos EXACTAMENTE ' +
                      'dónde se atora (llegada, demora y texto de cada petición). Luego repite la prueba.'
                    : 'Mi oído falló incluso tras encenderlo. Causa: ' + causa + '. ' +
                      (reparable
                          ? 'Esta me la sé: di «repara mi oído» y yo misma reinstalo las piezas correctas.'
                          : 'Dime «muéstrame el registro de voz» y te enseño las últimas líneas.') };
        }
        if (carga && carga.prueba) {
            // Modo diagnóstico: sin máquina de estados, crudo y honesto.
            return { ok: true, accion: 'prueba', oido: r.texto, demoraMs: r.demoraMs };
        }
        const res = voz.procesarTranscripcion(r.texto, estadoVoz, Date.now(), config.vozModo);
        estadoVoz = res.estado;
        // C8: si ella estaba hablando y TÚ dijiste algo que atender,
        // su voz se corta al instante (barge-in) y te atiende a ti.
        if (interrupcion.debeCortar(res.accion, estaHablando())) cortarHabla();
        if (res.accion === 'despertar') {
            decirEspontaneo('Te escucho.');
            return { ok: true, accion: 'despertar', oido: r.texto };
        }
        if (res.accion === 'atender') {
            const rc = await atenderYObservar(res.orden);
            if (rc && rc.texto) hablarSiToca(rc.texto);   // P1: conversación de VERDAD
            return { ok: true, accion: 'atendida', oido: res.orden, respuesta: (rc && rc.texto) || '' };
        }
        return { ok: true, accion: 'ignorada', oido: r.texto };
    });

    // --- Configuración --------------------------------------------------
    ipcMain.handle('config:leer', () => leerConfig(dirDatos));
    ipcMain.handle('config:guardar', (_evento, cambios) => {
        const nueva = guardarConfig(dirDatos, cambios);
        if (ventanaAvatar) ventanaAvatar.setAlwaysOnTop(!!nueva.siempreEncima);
        // C6: si cambió el tamaño, se aplica YA (esquina superior izquierda
        // intacta; el evento «resize» re-graba la geometría completa).
        if (cambios && cambios.ventana && ventanaAvatar && !ventanaAvatar.isDestroyed()) {
            const v = nueva.ventana || {};
            if (Number.isFinite(v.ancho) && Number.isFinite(v.alto)) {
                ventanaAvatar.setSize(Math.round(v.ancho), Math.round(v.alto));
            }
        }
        refrescarMenuBandeja();
        return nueva;
    });

    // --- Animaciones -----------------------------------------------------
    ipcMain.handle('animaciones:listar', () => animaciones.listarClips(dirDatos));
    ipcMain.handle('animaciones:importar', () => importarAnimacionesConDialogo());

    // --- Interacción con el avatar (toques desde el overlay) -------------
    ipcMain.on('avatar:toque', (_evento, x, y) => {
        const fx = Number(x), fy = Number(y);
        if (Number.isFinite(fx) && Number.isFinite(fy)) {
            enMotor('if (window.reactToTap) window.reactToTap(' + fx + ',' + fy + ')');
            // C3: tres toques rápidos = caricia → afecto real (con tope
            // del motor) + gesto de alegría. Sin LLM, sin azar.
            if (cariciaDetector.toque(Date.now())) {
                persona.caricia(Date.now());
                enMotor('if (window.playGesture) window.playGesture("reir")');
            }
        }
    });
    // E23 — ALTURA CON LA RUEDA: el renderer solo avisa; aquí se calcula
    // el tamaño proporcional y setSize dispara «recordar» (persiste a los
    // 400 ms sin escribir el disco en cada muesca).
    let pendienteRueda = 0;
    ipcMain.on('avatar:rueda', (_evento, dy) => {
        try {
            if (!ventanaAvatar || ventanaAvatar.isDestroyed()) return;
            const d = Number(dy);
            if (!Number.isFinite(d) || d === 0) return;
            // A6: acumula — el trackpad manda deltas chiquitos y el
            // redondeo a decenas se los tragaba (zona muerta). Si el
            // redondeo absorbe el intento, el pendiente sigue creciendo.
            pendienteRueda += d;
            if (Math.abs(pendienteRueda) < 20) return;
            const b = ventanaAvatar.getBounds();
            const t = tamanoPorRueda(b.height, pendienteRueda);
            if (!t || (t.ancho === b.width && t.alto === b.height)) return;
            pendienteRueda = 0;
            ruedaSinMarcarMs = Date.now() + 600;
            // A6: al crecer, que no se escape tras la barra de tareas.
            const area = screen.getDisplayMatching(b).workArea;
            const factor = Math.min(1,
                ((area.y + area.alto) - b.y) / t.alto,
                ((area.x + area.ancho) - b.x) / t.ancho);
            const tf = factor < 1 ? tamanoProporcional(t.ancho * factor) : t;
            ventanaAvatar.setSize(tf.ancho, tf.alto);
        } catch (e) {
            diagnostico.reg('avatar', 'rueda de tamaño fallida', (e && e.stack) || e);
        }
    });
    ipcMain.on('ventana:ocultar', () => { if (ventanaAvatar) ventanaAvatar.hide(); });

    // --- C9: «mira esto» — doble clic sobre el avatar -------------------
    let miradaUltimaMs = 0;
    let mirando = false;
    ipcMain.on('avatar:dobleToque', async () => {
        const ahora = Date.now();
        if (!mira.puedeMirar(ahora, miradaUltimaMs, mirando)) return;
        miradaUltimaMs = ahora;
        mirando = true;
        cariciaDetector.limpiar(); // no mezclar la mirada con una caricia
        try { await mirarEsto(); }
        catch (e) {
            diagnostico.reg('mira', 'doble clic falló', (e && e.stack) || e);
            decirEspontaneo('Miré pero algo se rompió: ' + String(e.message || e).slice(0, 120));
        }
        finally { mirando = false; }
    });

    // --- Accesos directos del overlay (independientes de la bandeja) ------
    ipcMain.on('ui:abrirConfig', () => abrirConfiguracion());
    ipcMain.on('ui:importarAnimaciones', () => importarAnimacionesConDialogo());

    // --- El motor avisa que el avatar cargó: se le entrega el catálogo ----
    ipcMain.on('motor:avatarCargado', () => enviarCatalogoAlMotor());
    // HALLAZGO depuración: antes estos DOS canales no tenían nadie detrás:
    // los errores del avatar/VRMA se perdían en el vacío («el cuerpo no
    // carga y no dice nada»). Ahora van a la consola de errores.
    ipcMain.on('motor:listo', () => {
        diagnostico.reg('motor', 'motor del avatar listo', null, 'I');
    });
    ipcMain.on('motor:error', (_e, mensaje) => {
        const txt = String(mensaje || 'error sin detalle').slice(0, 300);
        diagnostico.reg('motor', 'error del avatar: ' + txt);
        decirEspontaneo('No pude cargar bien mi cuerpo: ' + txt.slice(0, 140));
    });

    // --- E13: ella PRIMERA — su pensamiento propio sale como burbuja y
    // con voz (decirEspontaneo empuja historial + mascota:decir + TTS). --
    ipcMain.on('motor:pensamiento', (_e, json) => {
        try {
            const p = JSON.parse(String(json || ''));
            if (p && typeof p.texto === 'string' && p.texto.trim()) {
                decirEspontaneo(p.texto);
            }
        } catch (_) { /* pensamiento malformado: se ignora sin romper */ }
    });

    // --- Click-through dinámico (modo mascota) ---------------------------
    // El preload reporta si el mouse está sobre zona sólida (avatar/chat) o
    // fantasma (transparencia): ahí los clics atraviesan al escritorio.
    ipcMain.on('ventana:solida', () => {
        if (ventanaAvatar && !ventanaAvatar.isDestroyed()) ventanaAvatar.setIgnoreMouseEvents(false);
    });
    ipcMain.on('ventana:fantasma', () => {
        if (ventanaAvatar && !ventanaAvatar.isDestroyed()) {
            ventanaAvatar.setIgnoreMouseEvents(true, { forward: true });
        }
    });

    // E26: el preload reporta el botón presionado (mousemove.buttons):
    // mientras arrastres, la mascota cede la ventana (ver deps.enArrastre).
    ipcMain.on('ventana:arrastre', () => { arrastreUsuario = true; });
    ipcMain.on('ventana:suelta', () => { arrastreUsuario = false; });
}

/* ------------------------------------------------------------------ */
/* Arranque                                                            */
/* ------------------------------------------------------------------ */

/* E17 — NADA falla en silencio: todo va a la consola de errores. */
process.on('uncaughtException', (e) => {
    if (e && e._vigilado) return;   // ya la registró el envoltor de canales
    try {
        diagnostico.reg('nucleo', 'excepción sin capturar: ' + ((e && e.message) || e),
            e && e.stack);
    } catch (_e) { /* la consola jamás tumba la consola */ }
});
process.on('unhandledRejection', (r) => {
    if (r && r._vigilado) return;   // idem
    try {
        diagnostico.reg('nucleo', 'promesa rechazada',
            (r && (r.stack || r.message)) || String(r));
    } catch (_e) { /* igual */ }
});
app.on('child-process-gone', (_ev, d) => {
    try {
        diagnostico.reg('procesos', 'proceso hijo caído: ' + ((d && d.reason) || '?'),
            d && (d.name || d.type));
    } catch (_e) { /* igual */ }
});

// LOGCAT: cada línea nueva se empuja a la ventana de la consola al nacer
// (tiempo real; el polling de2 s queda como respaldo).
diagnostico.alRegistrar((entrada) => {
    try {
        if (ventanaTerminal && !ventanaTerminal.isDestroyed()) {
            ventanaTerminal.webContents.send('diagnostico:tiempo-real', entrada);
        }
    } catch (_e) { /* la ventana pudo cerrarse entre medias */ }
});

// Una sola instancia: si abren otra, se enfoca la existente.
if (!app.requestSingleInstanceLock()) {
    app.quit();
} else {
    app.on('second-instance', () => {
        // Si la ventana se cerró (la app vive en la bandeja), reabrirla:
        // «activar directamente» tiene que funcionar siempre.
        if (!ventanaAvatar) crearVentanaAvatar();
        ventanaAvatar.show();
        ventanaAvatar.focus();
        graciaBordeHasta = Date.now() + borde.GRACIA_TRAS_ACTIVAR;
    });

    app.whenReady().then(() => {
        dirDatos = app.getPath('userData');
        migrarConfig(dirDatos); // one-shot: defectos viejos de pago → gratis
        persona.iniciar(dirDatos); // V1 tsundere: carga afecto.json (o nace neutra)
        sincronizarVigilancia();   // E6d: el vigía de Descargas, si está activo
        // E6d: a los 30 s, revisión SILENCIOSA del arranque — solo habla si
        // hay entradas nuevas respecto a la línea base (si existe).
        setTimeout(async () => {
            try {
                const base = guardaespaldas.leerBase(dirDatos);
                if (!base) return; // sin línea base no hay con qué comparar
                const salida = await win32.correrPS(guardaespaldas.guionArranques(), 60000);
                if (salida === null) return;
                const nuevos = guardaespaldas.compararArranque(base.entradas, guardaespaldas.interpretarArranques(salida));
                if (nuevos.length) {
                    decirEspontaneo('Guardaespaldas: ' + nuevos.length + ' entrada' + (nuevos.length === 1 ? '' : 's') +
                        ' NUEVA' + (nuevos.length === 1 ? '' : 'S') + ' en tu arranque desde la última línea base:\n' +
                        nuevos.map((e) => '  [' + e.tipo + '] ' + e.nombre).join('\n') +
                        '\n«¿Qué hay nuevo en el arranque?» te da el detalle; «acepta el arranque» lo marca normal.');
                }
            } catch (_e) { /* la revisión jamás tumba el arranque de la app */ }
        }, 30000);

        // `clips://<nombre>` sirve los .vrma importados sin exponer el disco.
        protocol.registerFileProtocol('clips', (peticion, responder) => {
            const nombre = peticion.url.slice('clips://'.length);
            const ruta = animaciones.resolverClip(dirDatos, nombre);
            responder(ruta ? { path: ruta } : { error: -6 /* FILE_NOT_FOUND */ });
        });

        // El mayordomo: enciende oído/ojos/cerebro SOLO, sin consolas.
        mayordomo = mayordomoMod.crearMayordomo({
            raiz: path.join(__dirname, '..'),
            dirDatos,
            leerConfig: () => leerConfig(dirDatos),
            avisar: (texto) => decirEspontaneo(texto)
        });
        mayordomo.arrancarInstalados();

        // E5c: si ya hay llave de vínculo, el puente se enciende solo.
        encenderVinculo().catch(() => { /* sin red: se reintenta con la orden */ });

        registrarIpc();
        crearVentanaAvatar();
        crearBandeja();
        crearBandejaDiagnostico();   // E17: icono aparte de la consola
        instalarVigilancia();        // E18: vigila todas las funciones

        // Mantenimiento silencioso: las papeleras con más de 30 días se purgan.
        try { ordenador.mantenimientoDeArranque(Date.now()); } catch (_e) { /* nunca tumba el arranque */ }

        // Vida propia según la config (encendida por defecto).
        sincronizarMascota();

        // Memoria acotada: snapshot CONGELADO para toda la sesión (lo
        // escrito a mitad de sesión se inyecta recién al próximo arranque).
        try { memoriaCongelada = memoria.snapshot(dirDatos); } catch (_e) { memoriaCongelada = ''; }

        // Órdenes programadas («cada noche a las 10 ordena mis descargas»).
        iniciarRelojTareas();

        // E11: el Pulso late cada minuto (saludo al despertar + compañía).
        iniciarRelojPulso();

        // C4: esconderse al borde (lección de Desktop Mate).
        iniciarRelojBorde();

        // E12: la Iniciativa revisa cada 5 min si toca un proyecto propio.
        iniciarRelojIniciativa();
    });

    // Al salir de verdad, el mayordomo apaga SOLO los procesos que él encendió.
    app.on('will-quit', () => { if (mayordomo) mayordomo.detenerTodo(); });

    // En escritorio la app vive en la bandeja: cerrar la ventana no la mata.
    app.on('window-all-closed', (evento) => {
        // No salir: queda la bandeja. (Salir = menú de la bandeja.)
        if (process.platform !== 'darwin') { /* mantener viva */ }
        if (evento && evento.preventDefault) evento.preventDefault();
    });
}
