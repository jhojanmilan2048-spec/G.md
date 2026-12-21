/**
 * E5c — El VÍNCULO teléfono↔PC: LAN pura, CERO nube.
 *
 * Marionett-escritorio abre un servidor HTTP chiquito en la red local,
 * protegido por un token secreto. El teléfono (misma Wi-Fi) entra con
 * el navegador a  http://<ip-de-la-pc>:8790/v/<token>  y recibe una
 * mini-interfaz de chat: cada orden viaja por el MISMO atenderChat de
 * siempre (la única puerta), y las burbujas espontáneas de Marionett
 * también llegan al teléfono (sondeo cada 3 s).
 *
 * Seguridad de casa, honesta:
 *  - Token aleatorio de 128 bits en la URL: sin token no hay NADA
 *    (ni la página, 403 a secas).
 *  - Solo LAN: jamás se expone a internet (el usuario no abre puertos).
 *  - «desvincula el teléfono» rota el token y apaga el servidor.
 *
 * Módulo puro Node (http/crypto/os): probado con node --test y fetch real.
 */
'use strict';

const http = require('http');
const crypto = require('crypto');
const os = require('os');

const PUERTO_DEF = 8790;
/** Tope de burbujas en cola para el teléfono (las viejas se caen). */
const MAX_EVENTOS = 50;
/** E8a — tope de subida (archivos del teléfono): 500 MB, honesto. */
const MAX_ARCHIVO = 500 * 1048576;
/** E8a — tope del buzón PC→teléfono (los viejos se caen). */
const MAX_BUZON = 20;

/** Token nuevo: 128 bits, hex, sin ambigüedades. */
function nuevoToken() {
    return crypto.randomBytes(16).toString('hex');
}

/** IPs LAN (IPv4, no internas): donde el teléfono puede encontrarnos. */
function ipsLan() {
    const salida = [];
    const redes = os.networkInterfaces();
    for (const nombre of Object.keys(redes)) {
        for (const red of redes[nombre] || []) {
            if (red.family === 'IPv4' && !red.internal) salida.push(red.address);
        }
    }
    return salida;
}

/** La página del teléfono: chat móvil mínimo, es-PE, todo inline. */
function paginaHtml(token) {
    return `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<meta name="theme-color" content="#1f1630">
<link rel="icon" href="/v/${token}/icono.png">
<link rel="apple-touch-icon" href="/v/${token}/icono.png">
<title>Marionett</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; margin: 0; }
  body { font-family: system-ui, sans-serif; background: #14101c; color: #eee;
         display: flex; flex-direction: column; height: 100dvh; }
  header { padding: 10px 14px; background: #1f1630; font-weight: 700;
           display: flex; align-items: center; gap: 8px; }
  header .punto { width: 10px; height: 10px; border-radius: 50%; background: #e7507a; }
  #hilo { flex: 1; overflow-y: auto; padding: 12px; display: flex;
          flex-direction: column; gap: 8px; }
  .burbuja { max-width: 86%; padding: 9px 12px; border-radius: 14px;
             white-space: pre-wrap; word-break: break-word; font-size: 15px; }
  .mia { align-self: flex-end; background: #5a2a7a; border-bottom-right-radius: 4px; }
  .suya { align-self: flex-start; background: #262033; border-bottom-left-radius: 4px; }
  form { display: flex; gap: 8px; padding: 10px; background: #1f1630; }
  input[type=text] { flex: 1; padding: 11px 13px; border-radius: 12px; border: none;
          background: #14101c; color: #eee; font-size: 16px; min-width: 0; }
  button { padding: 11px 16px; border-radius: 12px; border: none;
           background: #e7507a; color: #fff; font-weight: 700; font-size: 15px; }
  #clip { background: #262033; font-size: 18px; padding: 11px 13px; }
  .descarga { align-self: flex-start; background: #1d2b22; border: 1px solid #2f5c40;
              border-radius: 14px; padding: 10px 12px; font-size: 15px; }
  .descarga a { color: #7fe0a7; font-weight: 700; text-decoration: none; }
</style></head>
<body>
<header><span class="punto"></span>Marionett — tu PC, en tu mano (LAN, sin nube)</header>
<div id="hilo"></div>
<form id="f"><input id="arch" type="file" hidden multiple>
<button type="button" id="clip" title="Mandar un archivo a la PC">Adjuntar</button>
<input id="t" type="text" placeholder="Ordénale algo a tu PC…" autocomplete="off">
<button>Enviar</button></form>
<script>
const TOKEN = ${JSON.stringify(token)};
const hilo = document.getElementById('hilo');
function burbuja(texto, mia) {
  const d = document.createElement('div');
  d.className = 'burbuja ' + (mia ? 'mia' : 'suya');
  d.textContent = texto;
  hilo.appendChild(d);
  hilo.scrollTop = hilo.scrollHeight;
}
burbuja('Vínculo activo: todo lo que escribas aquí lo atiende tu Marionett de escritorio. Nada sale de tu red.', false);
burbuja('Manda archivos del teléfono a la PC. Y si en la PC dices «mándale tal archivo al teléfono», te aparece aquí para bajarlo.', false);
burbuja('Tip: desde aquí también puedes darme claves de API — escribe «clave openrouter TU_CLAVE» (o groq / sambanova / coarena). Se guardan solo en la PC y no quedan en el historial.', false);
function tarjetaDescarga(a) {
  const d = document.createElement('div');
  d.className = 'descarga';
  const enlace = document.createElement('a');
  enlace.href = '/api/bajar?token=' + TOKEN + '&id=' + encodeURIComponent(a.id);
  enlace.download = a.nombre;
  enlace.textContent = a.nombre;
  d.appendChild(enlace);
  d.appendChild(document.createTextNode(' (' + (a.bytes / 1048576).toFixed(1) + ' MB, desde tu PC)'));
  hilo.appendChild(d);
  hilo.scrollTop = hilo.scrollHeight;
}
const clip = document.getElementById('clip');
const arch = document.getElementById('arch');
clip.addEventListener('click', () => arch.click());
arch.addEventListener('change', async () => {
  for (const f of arch.files) {
    burbuja('Mandando «' + f.name + '» a la PC… (' + (f.size / 1048576).toFixed(1) + ' MB)', true);
    try {
      const r = await fetch('/api/subir?token=' + TOKEN + '&nombre=' + encodeURIComponent(f.name),
        { method: 'POST', body: f });
      const j = await r.json();
      burbuja(r.ok && j.ok ? 'La PC lo guardó en: ' + j.ruta
        : 'La PC no pudo guardarlo: ' + (j.error || r.status), false);
    } catch (_e) {
      burbuja('Se cortó la subida de «' + f.name + '»: ¿misma Wi-Fi? ¿Marionett abierta?', false);
    }
  }
  arch.value = '';
});
document.getElementById('f').addEventListener('submit', async (e) => {
  e.preventDefault();
  const caja = document.getElementById('t');
  const texto = caja.value.trim();
  if (!texto) return;
  caja.value = '';
  burbuja(texto, true);
  try {
    const r = await fetch('/api/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: TOKEN, texto })
    });
    const j = await r.json();
    if (!r.ok || j.error) {
      burbuja('La PC devolvió un error (' + r.status + '): ' + (j.error || 'sin detalle'), false);
    } else {
      burbuja(j.texto || '(la PC no dijo nada: posible bug, avísale al desarrollador)', false);
    }
  } catch (_e) {
    burbuja('Se cortó el vínculo con la PC: ¿misma Wi-Fi? ¿Marionett abierta?', false);
  }
});
const yaVistos = new Set();
setInterval(async () => {
  try {
    const r = await fetch('/api/eventos?token=' + TOKEN);
    const j = await r.json();
    for (const texto of (j.eventos || [])) burbuja(texto, false);
    const rb = await fetch('/api/buzon?token=' + TOKEN);
    const jb = await rb.json();
    for (const a of (jb.archivos || [])) {
      if (yaVistos.has(a.id)) continue;
      yaVistos.add(a.id);
      tarjetaDescarga(a);
    }
  } catch (_e) { /* siguiente sondeo */ }
}, 3000);
</script>
</body></html>`;
}

/**
 * Crea y enciende el vínculo. Opciones:
 *  - puerto (def 8790), token (obligatorio),
 *  - atender: async (texto) => ({ texto }) — la única puerta (atenderChat),
 *  - avisar: (texto) => void — burbuja en el escritorio al conectarse alguien,
 *  - io (E8a, para archivos): { guardar(nombre, buffer) → ruta final,
 *    leer(ruta) → Buffer } — inyectado para que el módulo siga puro,
 *  - icono: Buffer PNG opcional (favicon / «añadir a pantalla de inicio»).
 * Devuelve { puerto, urls, encolarEvento, ponerEnBuzon, cerrar, servidor }.
 */
function crearVinculo(opciones) {
    const o = opciones || {};
    const token = o.token;
    if (!token) throw new Error('el vínculo necesita un token');
    // M3: «puerto: 0» (efímero) era ignorado por el ||; solo enteros
    // válidos 0–65535 se aceptan, el resto cae al defecto.
    const puerto = (typeof o.puerto === 'number' && Number.isInteger(o.puerto) &&
        o.puerto >= 0 && o.puerto <= 65535) ? o.puerto : PUERTO_DEF;
    const atender = o.atender || (async () => ({ texto: 'sin cerebro conectado' }));
    const avisar = o.avisar || (() => {});
    const io = o.io || null;
    const eventos = [];
    /** Buzón PC→teléfono: [{id, nombre, ruta, bytes}] (solo metadatos). */
    const buzon = [];
    let saludado = false;

    function leerCuerpo(req) {
        return new Promise((res, rej) => {
            let crudo = '';
            req.on('data', (d) => {
                crudo += d;
                // M3: pausa (no destruye) para que el 413 SÍ llegue al cliente.
                if (crudo.length > 65536) { req.pause(); rej(new Error('cuerpo gigante')); return; }
            });
            req.on('end', () => res(crudo));
            req.on('error', rej);
        });
    }

    /** Cuerpo BINARIO (archivos del teléfono): tope 500 MB, honesto. */
    function leerCuerpoBinario(req) {
        return new Promise((res, rej) => {
            const trozos = [];
            let total = 0;
            req.on('data', (d) => {
                total += d.length;
                if (total > MAX_ARCHIVO) { rej(new Error('archivo de mas de 500 MB')); req.destroy(); return; }
                trozos.push(d);
            });
            req.on('end', () => res(Buffer.concat(trozos)));
            req.on('error', rej);
        });
    }

    /** Nombre de archivo a prueba de travesuras: ni rutas ni controles. */
    function sanearNombre(nombre) {
        // M3: trim PRIMERO (antes «  ..  » sobrevivía como «..»), sin
        // controles bidi/invisibles, sin nombres reservados de Windows,
        // sin puntos/espacios finales y truncando SIN perder la extensión.
        let limpio = String(nombre || '')
            .replace(/[\u202A-\u202E\u2066-\u2069\u200B-\u200D\uFEFF]/g, '')
            .trim()
            .replace(/[/\\]/g, '_')
            .replace(/[<>:"|?*\u0000-\u001f]/g, '_')
            .replace(/^\.+/, '_')
            .replace(/[. ]+$/, '');
        if (!limpio) limpio = 'archivo-del-telefono';
        if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(limpio)) limpio = '_' + limpio;
        if (limpio.length > 150) {
            const punto = limpio.lastIndexOf('.');
            const ext = (punto > 0 && limpio.length - punto <= 12) ? limpio.slice(punto) : '';
            limpio = limpio.slice(0, 150 - ext.length) + ext;
        }
        return limpio;
    }

    /** M3: comparación de token a tiempo CONSTANTE (nunca !== crudo). */
    function tokenOk(recibido, esperado) {
        const a = Buffer.from(String(recibido == null ? '' : recibido));
        const b = Buffer.from(String(esperado == null ? '' : esperado));
        if (a.length === 0 || a.length !== b.length) return false;
        return crypto.timingSafeEqual(a, b);
    }

    function responder(res, codigo, cuerpo, tipo) {
        const datos = typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo);
        res.writeHead(codigo, {
            'Content-Type': (tipo || 'application/json') + '; charset=utf-8',
            // M3: cabeceras básicas de endurecimiento (todas las rutas).
            'X-Content-Type-Options': 'nosniff',
            'Referrer-Policy': 'no-referrer',
            'X-Frame-Options': 'DENY',
            'Cache-Control': 'no-store'
        });
        res.end(datos);
    }

    const servidor = http.createServer(async (req, res) => {
        try {
            const url = new URL(req.url, 'http://x');
            // La página del teléfono: GET /v/<token>
            if (req.method === 'GET' && url.pathname === '/v/' + token) {
                if (!saludado) { saludado = true; avisar('¡Tu teléfono acaba de conectarse al vínculo! Lo que me pidas allá, lo hago acá.'); }
                return responder(res, 200, paginaHtml(token), 'text/html');
            }
            // Órdenes: POST /api/chat {token, texto}
            if (req.method === 'POST' && url.pathname === '/api/chat') {
                let j;
                try {
                    j = JSON.parse(await leerCuerpo(req) || '{}');
                } catch (e) {
                    // M3: cuerpo gigante → 413; JSON roto → 400 (antes500).
                    const gigante = /cuerpo gigante/i.test(String((e && e.message) || ''));
                    return responder(res, gigante ? 413 : 400,
                        { error: gigante ? 'cuerpo demasiado grande' : 'json invalido' });
                }
                if (!j || typeof j !== 'object' || !tokenOk(j.token, token)) {
                    return responder(res, 403, { error: 'token invalido' });
                }
                if (typeof j.texto !== 'string' || !j.texto.trim()) {
                    return responder(res, 400, { error: 'texto invalido' });
                }
                const texto = j.texto.slice(0, 2000);
                const r = await atender(texto);
                return responder(res, 200, { texto: (r && r.texto) || '' });
            }
            // Burbujas espontáneas: GET /api/eventos?token=
            if (req.method === 'GET' && url.pathname === '/api/eventos') {
                if ( !tokenOk(url.searchParams.get('token'), token)) return responder(res, 403, { error: 'token invalido' });
                return responder(res, 200, { eventos: eventos.splice(0, eventos.length) });
            }
            // E8a — icono (favicon / pantalla de inicio): solo con token en la ruta.
            if (req.method === 'GET' && url.pathname === '/v/' + token + '/icono.png') {
                if (!o.icono) return responder(res, 404, { error: 'sin icono' });
                res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'max-age=86400' });
                return res.end(o.icono);
            }
            // E8a — teléfono→PC: POST /api/subir?token=&nombre= (cuerpo = bytes).
            if (req.method === 'POST' && url.pathname === '/api/subir') {
                if ( !tokenOk(url.searchParams.get('token'), token)) return responder(res, 403, { error: 'token invalido' });
                if (!io || !io.guardar) return responder(res, 500, { error: 'la PC no tiene donde guardar (io sin conectar)' });
                const nombre = sanearNombre(url.searchParams.get('nombre'));
                const datos = await leerCuerpoBinario(req);
                if (!datos.length) return responder(res, 400, { error: 'archivo vacio' });
                const ruta = io.guardar(nombre, datos);
                avisar('¡Tu teléfono me mandó «' + nombre + '» (' + (datos.length / 1048576).toFixed(1) +
                    ' MB)! Lo guardé en ' + ruta + '.');
                return responder(res, 200, { ok: true, ruta });
            }
            // E8a — buzón PC→teléfono: la lista (metadatos, nunca rutas).
            if (req.method === 'GET' && url.pathname === '/api/buzon') {
                if ( !tokenOk(url.searchParams.get('token'), token)) return responder(res, 403, { error: 'token invalido' });
                return responder(res, 200, { archivos: buzon.map((a) => ({ id: a.id, nombre: a.nombre, bytes: a.bytes })) });
            }
            // E8a — bajar un archivo del buzón.
            if (req.method === 'GET' && url.pathname === '/api/bajar') {
                if ( !tokenOk(url.searchParams.get('token'), token)) return responder(res, 403, { error: 'token invalido' });
                const a = buzon.find((x) => x.id === url.searchParams.get('id'));
                if (!a) return responder(res, 404, { error: 'ese archivo ya no esta en el buzon' });
                if (!io || !io.leer) return responder(res, 500, { error: 'la PC no sabe leer archivos (io sin conectar)' });
                let datos;
                try { datos = io.leer(a.ruta); }
                catch (_e) { return responder(res, 404, { error: 'ese archivo ya no esta disponible' }); }
                if (!datos || !datos.length) {
                    return responder(res, 404, { error: 'ese archivo ya no esta disponible' });
                }
                res.writeHead(200, {
                    'Content-Type': 'application/octet-stream',
                    'Content-Disposition': 'attachment; filename*=UTF-8\'\'' + encodeURIComponent(a.nombre),
                    'Content-Length': datos.length
                });
                return res.end(datos);
            }
            return responder(res, 403, { error: 'nada que ver aqui' });
        } catch (e) {
            return responder(res, 500, { error: String(e.message || e).slice(0, 120) });
        }
    });

    const listo = new Promise((res, rej) => {
        servidor.once('error', rej);
        servidor.listen(puerto, '0.0.0.0', () => res());
    });

    return {
        puerto,
        listo,
        urls: () => ipsLan().map((ip) => 'http://' + ip + ':' + puerto + '/v/' + token),
        encolarEvento: (texto) => {
            eventos.push(String(texto));
            if (eventos.length > MAX_EVENTOS) eventos.splice(0, eventos.length - MAX_EVENTOS);
        },
        /** E8a — deja un archivo listo para que el teléfono lo baje. */
        ponerEnBuzon: (ruta, nombre, bytes) => {
            const id = crypto.randomBytes(6).toString('hex');
            buzon.push({ id, ruta, nombre: sanearNombre(nombre), bytes: bytes || 0 });
            if (buzon.length > MAX_BUZON) buzon.splice(0, buzon.length - MAX_BUZON);
            return id;
        },
        cerrar: () => new Promise((res) => servidor.close(() => res())),
        servidor
    };
}

/** ¿El texto es una orden del vínculo? (texto LLANO: sin tildes ni signos) */
function interpretarOrdenVinculo(llano) {
    // Campo 2026-11-21: el usuario dijo «vinculo telefono», «vincular mi
    // telefono» y «Vincular telefono» y NINGUNA coincidió → caían al
    // cerebro chico. Ahora valen infinitivo, sustantivo y conjugaciones,
    // con o sin artículo.
    if (/^(?:vincula(?:r|me)?|vinculo|conecta(?:r)?|enlaza(?:r)?)\s+(?:mi\s+|el\s+|tu\s+|al\s+)?(?:telefono|celular|movil)$/.test(llano)) return 'vincular';
    if (/^(?:desvincula(?:r)?|desvinculo|desconecta(?:r)?)\s+(?:mi\s+|el\s+|tu\s+|al\s+)?(?:telefono|celular|movil)$/.test(llano)) return 'desvincular';
    if (/^(?:estado del|como esta el) (?:vinculo|enlace)$/.test(llano)) return 'estado';
    return null;
}

/**
 * E8a — «mándale factura.pdf al teléfono» → nombre del archivo a enviar.
 * Acepta mandar/enviar/pasar, artículos opcionales y destino
 * teléfono/celular/móvil. Devuelve el nombre o null.
 */
function interpretarEnvioTelefono(llano) {
    const m = /^(?:manda(?:le|me)?|envia(?:le|me)?|pasa(?:le|me)?)\s+(?:(?:el|la|este|esta)\s+)?(?:archivo\s+|foto\s+|video\s+|documento\s+)?(.{1,120}?)\s+a(?:l|\s+mi|\s+el|\s+tu)?\s*(?:telefono|celular|movil)$/
        .exec(llano);
    if (!m) return null;
    const nombre = m[1].trim();
    return nombre || null;
}

module.exports = {
    crearVinculo, nuevoToken, ipsLan, interpretarOrdenVinculo,
    interpretarEnvioTelefono, PUERTO_DEF, MAX_ARCHIVO, MAX_BUZON
};
