/**
 * SISTEMA (E12c) — los comandos de PC que toda asistente debe saber.
 *
 * Queja del 26/11: «comandos limitados». Cierto: Marionett sabía crear
 * documentos y pilotar la web pero no subir el volumen. Esto lo cura
 * con PURO determinismo (PowerShell y teclas multimedia, cero LLM):
 *
 *  - «sube/baja el volumen», «silénciate» (teclas multimedia reales)
 *  - «pausa la música», «siguiente/anterior canción»
 *  - «captura la pantalla» → Imágenes\Marionett\captura-….png
 *  - «¿qué hora es?» / «¿qué día es hoy?» (reloj local, jamás el LLM)
 *  - «¿cómo está la pc?» → batería, RAM y discos de verdad
 *  - «bloquea la pantalla»
 *  - «apaga/reinicia/suspende la pc» — CON confirmación sí/no (60 s)
 *    y «cancela el apagado» hasta el último segundo.
 *
 * io = { correrPS(guion), rutaCaptura(), avisar, ahora } — main.js.
 */
'use strict';

/* ------------------------------------------------------------------ */
/* Guiones PowerShell (constantes puras: los tests los leen)           */
/* ------------------------------------------------------------------ */

/* Teclas multimedia por WScript.Shell: 173 mute, 174 baja, 175 sube,
 * 176 siguiente, 177 anterior, 179 play/pausa. */
function psTecla(codigo, veces) {
    return '$w = New-Object -ComObject WScript.Shell; 1..' + (veces || 1) +
        ' | ForEach-Object { $w.SendKeys([char]' + codigo + ') }; "ok"';
}

function psCaptura(ruta) {
    return [
        'Add-Type -AssemblyName System.Windows.Forms, System.Drawing',
        '$b = [System.Windows.Forms.SystemInformation]::VirtualScreen',
        '$bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height',
        '$g = [System.Drawing.Graphics]::FromImage($bmp)',
        '$g.CopyFromScreen($b.X, $b.Y, 0, 0, $bmp.Size)',
        "$bmp.Save('" + String(ruta).replace(/'/g, "''") + "')",
        '"ok"'
    ].join('\n');
}

const PS_INFORME = [
    '$os = Get-CimInstance Win32_OperatingSystem',
    '"ram`t$([math]::Round(($os.TotalVisibleMemorySize-$os.FreePhysicalMemory)/1MB,1))`t$([math]::Round($os.TotalVisibleMemorySize/1MB,1))"',
    '$bat = Get-CimInstance Win32_Battery -ErrorAction SilentlyContinue',
    'if ($bat) { "bat`t$($bat.EstimatedChargeRemaining)" }',
    'Get-PSDrive -PSProvider FileSystem | Where-Object { $_.Free -ne $null } | ForEach-Object {',
    '  "disco`t$($_.Name)`t$([math]::Round($_.Free/1GB,1))`t$([math]::Round(($_.Used+$_.Free)/1GB,1))"',
    '}'
].join('\n');

const PS_BLOQUEAR = 'rundll32.exe user32.dll,LockWorkStation; "ok"';
const PS_SUSPENDER = 'rundll32.exe powrprof.dll,SetSuspendState 0,1,0; "ok"';
const PS_APAGAR = 'shutdown /s /t 15; "ok"';
const PS_REINICIAR = 'shutdown /r /t 15; "ok"';
const PS_CANCELAR = 'shutdown /a; "ok"';

/* ------------------------------------------------------------------ */
/* Órdenes                                                             */
/* ------------------------------------------------------------------ */

const PASOS_VOLUMEN = 10;   // ±20 % (cada tecla son 2 puntos)

/* E12d — la queja real del 26/11 era «pocas FRASES»: la primera versión
 * exigía la oración exacta («sube el volumen») y cualquier variante
 * natural («ponle mute», «quiero apagar la compu») caía al chat. Ahora
 * interpretar() busca la INTENCIÓN por palabras clave con guardas
 * anti-falso-positivo, y la enrutadora (LLM) traduce lo que ni así se
 * entienda a una orden canónica que ESTE módulo vuelve a verificar. */

const RE_PC = /\b(pc|compu|computadora|ordenador|equipo|laptop|lap|maquina|sistema|windows)\b/;

function aplanar(texto) {
    return String(texto || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[¿?¡!.,;]/g, '').replace(/\s+/g, ' ').trim();
}

/** Pela rellenos de arranque/cierre que la pulidora pudo dejar pasar. */
function pelar(t) {
    return t
        .replace(/^(?:oye |oe |ya |ahora |mejor |anda |porfa |por favor |puedes |podrias |quiero que |quisiera que |quiero |necesito que |me (?:dices|das|cuentas|puedes decir) |dime |dame |sabes |hazme el favor de |marionett )+/, '')
        .replace(/(?: porfa| por favor| porfis| pues| nomas| ya mismo| ahora mismo| de una vez| ahorita| por fa)+$/, '')
        .trim();
}

/** Texto → {accion, …} o null. PURO. */
function interpretar(texto) {
    const t = pelar(aplanar(texto));

    // Guardia: las PREGUNTAS sobre el mundo no son órdenes de PC
    // («¿para qué sirve la música?», «¿por qué bajaste el volumen?»,
    // «¿a qué hora es el partido?» → que las atienda el cerebro/buscadora).
    if (/\b(para que|por ?que|que (es|son|significa|opinas|piensas|paso|pasa)|a que hora|que (dia|hora|fecha) (es el|es la|era|sera|fue))\b/.test(t)) return null;

    // -- cancelar primero: «no apagues» le gana a «apaga» -------------
    if (/\b(cancela|anula|aborta|deten|detener|para)\b.*\b(apagado|apagada|reinicio|shutdown)\b/.test(t) ||
        /^no (?:la |lo |te )?apagues(?: nada)?$/.test(t)) return { accion: 'cancelar' };

    // -- hora y fecha (anchadas: «hora de dormir» NO es esto) ---------
    if (/^(?:me (?:dices|das) )?(?:la )?hora(?: actual| exacta)?$/.test(t) ||
        /^que hora(?:s)? (?:es|son|tenemos|van siendo)(?: ya| ahorita| ahora)?$/.test(t) ||
        /^(?:dime |tienes |sabes )(?:la |que )?hora(?: es)?$/.test(t)) return { accion: 'hora' };
    if (/^que (?:dia|fecha) (?:es|tenemos)(?: hoy)?$/.test(t) ||
        /^(?:a|en) (?:que |cuantos? )(?:dia |fecha )?estamos(?: hoy)?$/.test(t) ||
        /^(?:dime |la )fecha(?: de hoy)?$/.test(t) || /^que dia estamos$/.test(t)) return { accion: 'fecha' };

    // -- informe de salud ---------------------------------------------
    if ((/\bcomo (?:esta|anda|va)\b/.test(t) && RE_PC.test(t)) ||
        /\bcuanta (?:bateria|pila|ram|memoria)\b/.test(t) ||
        /\bcuanto (?:disco|espacio|almacenamiento)\b/.test(t) ||
        /^(?:bateria|cuanta bateria)$/.test(t) ||
        (/\b(?:estado|diagnostico|reporte|chequea|revisa)\b/.test(t) && RE_PC.test(t) && !/\b(apaga|reinicia|suspende)\b/.test(t))) return { accion: 'informe' };

    // -- volumen primero: «pon el sonido más fuerte» es volumen, no mute
    if (/\b(?:volumen|sonido|audio)\b/.test(t)) {
        const tope = /\b(?:maximo|minimo|al tope|full|a cero)\b/.test(t);
        if (/\b(?:sube|subele|subir|subes|alza|aumenta|incrementa|mas|arriba|alto|fuerte|maximo)\b/.test(t)) return tope ? { accion: 'volumen', subir: true, tope: true } : { accion: 'volumen', subir: true };
        if (/\b(?:baja|bajale|bajar|bajas|disminuye|reduce|menos|abajo|bajo|despacio|minimo|a cero)\b/.test(t)) return tope ? { accion: 'volumen', subir: false, tope: true } : { accion: 'volumen', subir: false };
    }
    if (/\b(?:mute|mutea|silencio|silenciate|silencia|enmudece)\b/.test(t) ||
        /\b(?:quita|corta|apaga|cierra|mata)\b.*\b(?:sonido|audio)\b/.test(t) ||
        /\b(?:activa|devuelve|devuelveme|recupera|pon)\b.*\b(?:sonido|audio)\b/.test(t) ||
        /\bsin sonido\b/.test(t)) return { accion: 'mute' };

    // -- música que suena ----------------------------------------------
    const MUSICA = /\b(?:musica|cancion|canciones|video|reproduccion|tema|track|rola|playlist)\b/;
    if ((/\b(?:anterior|regresa|retrocede|devuelve)\b/.test(t) && MUSICA.test(t)) ||
        /^(?:cancion |tema |la )?anterior$/.test(t)) return { accion: 'media', tecla: 177 };
    if ((/\b(?:siguiente|proxima|otra|pasa|cambia|salta)\b/.test(t) && MUSICA.test(t)) ||
        /^(?:siguiente|next)(?: cancion| tema| track| video)?$/.test(t)) return { accion: 'media', tecla: 176 };
    if ((/\b(?:pausa|pausea|pausar|deten|detiene|detener|para|parar|reanuda|reanudar|continua|sigue|resume|pon|toca|apaga|quita)\b/.test(t) && MUSICA.test(t)) ||
        /^(?:dale |pon |ponle )?play$/.test(t) || /^pausa$/.test(t)) return { accion: 'media', tecla: 179 };

    // -- captura ---------------------------------------------------------
    if (/\b(?:pantallazo|screenshot|captura de pantalla)\b/.test(t) ||
        /\bcaptur\w*\b.*\bpantalla\b/.test(t) ||
        /\b(?:foto|fotografia)\b.*\bpantalla\b/.test(t)) return { accion: 'captura' };

    // -- bloquear ---------------------------------------------------------
    if (/\bbloquea\w*\b/.test(t) && (/\b(?:pantalla|sesion)\b/.test(t) || RE_PC.test(t))) return { accion: 'bloquear' };

    // -- apagar / reiniciar / suspender (SIEMPRE con palabra de PC:
    //    «apaga la voz» o «apaga la luz» jamás son esto) ----------------
    if (RE_PC.test(t)) {
        if (/\b(?:suspende|suspender|suspendela|duerme|dormir|duermela|hiberna|hibernar|a dormir)\b/.test(t)) return { accion: 'suspender' };
        if (/\b(?:reinicia|reiniciar|reinicial[ao]|resetea|resetear|restart)\b/.test(t)) return { accion: 'reiniciar' };
        if (/\b(?:apaga|apagar|apagues|apagame|apagala|apagalo)\b/.test(t)) return { accion: 'apagar' };
    }
    return null;
}

/* ------------------------------------------------------------------ */
/* Confirmación de apagado/reinicio (dos pasos, 60 s)                  */
/* ------------------------------------------------------------------ */

let pendiente = null;   // { accion, desde }

function hayPendiente(ahoraMs) {
    return !!(pendiente && ahoraMs - pendiente.desde < 60 * 1000);
}

/* ------------------------------------------------------------------ */
/* Flujo                                                               */
/* ------------------------------------------------------------------ */

let tareaEnCurso = Promise.resolve();

const NOMBRES = { apagar: 'apagar la PC', reiniciar: 'reiniciar la PC', suspender: 'suspenderla' };

function procesarMensaje(texto, io) {
    const t = aplanar(texto);

    // ¿Hay una confirmación pendiente? El sí/no es mío.
    if (hayPendiente(io.ahora())) {
        if (/^(si|sip|dale|confirmo|hazlo|adelante)$/.test(t)) {
            const cual = pendiente.accion; pendiente = null;
            const guion = cual === 'apagar' ? PS_APAGAR : cual === 'reiniciar' ? PS_REINICIAR : PS_SUSPENDER;
            tareaEnCurso = Promise.resolve(io.correrPS(guion)).catch(() => {});
            return cual === 'suspender'
                ? 'Buenas noches: suspendo la PC ya mismo.'
                : 'Hecho: la PC se ' + (cual === 'apagar' ? 'apaga' : 'reinicia') + ' en 15 segundos. «Cancela el apagado» la salva.';
        }
        if (/^(no|nop|cancela|mejor no|espera)$/.test(t)) {
            pendiente = null;
            return 'Cancelado, aquí no pasó nada.';
        }
    }

    const orden = interpretar(texto);
    if (orden === null) return null;

    switch (orden.accion) {
        case 'volumen':
            tareaEnCurso = Promise.resolve(io.correrPS(psTecla(orden.subir ? 175 : 174, orden.tope ? 50 : PASOS_VOLUMEN))).catch(() => {});
            if (orden.tope) return orden.subir ? 'Volumen a tope 🔊 — bajo tu responsabilidad.' : 'Volumen al mínimo 🔈';
            return orden.subir ? 'Volumen arriba 🔊' : 'Volumen abajo 🔉';
        case 'mute':
            tareaEnCurso = Promise.resolve(io.correrPS(psTecla(173, 1))).catch(() => {});
            return 'Listo, alterné el silencio 🔇 (la misma orden lo revierte).';
        case 'media':
            tareaEnCurso = Promise.resolve(io.correrPS(psTecla(orden.tecla, 1))).catch(() => {});
            return orden.tecla === 179 ? 'Le di al play/pausa ⏯' : orden.tecla === 176 ? 'Siguiente ⏭' : 'Anterior ⏮';
        case 'captura': {
            const ruta = io.rutaCaptura();
            tareaEnCurso = (async () => {
                try {
                    const r = await io.correrPS(psCaptura(ruta));
                    io.avisar(String(r || '').includes('ok')
                        ? 'Capturada 📸 → ' + ruta
                        : 'La captura tropezó; prueba de nuevo en un momento.');
                } catch (e) { io.avisar('No pude capturar: ' + String((e && e.message) || e).slice(0, 100)); }
            })();
            return 'Capturo la pantalla…';
        }
        case 'hora': {
            const h = new Date(io.ahora()).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' });
            return 'Son las ' + h + (h.endsWith('.') ? '' : '.');
        }
        case 'fecha': {
            const d = new Date(io.ahora());
            return 'Hoy es ' + d.toLocaleDateString('es-PE', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) + '.';
        }
        case 'informe':
            tareaEnCurso = (async () => {
                try {
                    const crudo = String(await io.correrPS(PS_INFORME) || '');
                    const partes = [];
                    for (const linea of crudo.split('\n')) {
                        const c = linea.replace(/\r$/, '').split('\t');
                        if (c[0] === 'ram') partes.push('RAM: ' + c[1] + ' de ' + c[2] + ' GB en uso');
                        if (c[0] === 'bat') partes.push('Batería: ' + c[1] + '%');
                        if (c[0] === 'disco') partes.push('Disco ' + c[1] + ': ' + c[2] + ' GB libres de ' + c[3]);
                    }
                    io.avisar(partes.length ? 'Tu PC ahora mismo:\n  • ' + partes.join('\n  • ')
                        : 'Windows no me soltó las cifras; reintenta en un momento.');
                } catch (e) { io.avisar('El chequeo tropezó: ' + String((e && e.message) || e).slice(0, 100)); }
            })();
            return 'Reviso cómo anda la PC…';
        case 'bloquear':
            tareaEnCurso = Promise.resolve(io.correrPS(PS_BLOQUEAR)).catch(() => {});
            return 'Bloqueo la pantalla. ¡Nos vemos al volver! 🔒';
        case 'apagar': case 'reiniciar': case 'suspender':
            pendiente = { accion: orden.accion, desde: io.ahora() };
            return '¿Seguro que quieres ' + NOMBRES[orden.accion] + '? Un «sí» y lo hago; «no» y aquí no pasó nada. (60 s)';
        case 'cancelar':
            pendiente = null;
            tareaEnCurso = Promise.resolve(io.correrPS(PS_CANCELAR)).catch(() => {});
            return 'Apagado cancelado. Falsa alarma.';
        default:
            return null;
    }
}

module.exports = {
    interpretar, procesarMensaje, psTecla, psCaptura,
    PS_INFORME, PS_BLOQUEAR, PS_SUSPENDER, PS_APAGAR, PS_REINICIAR, PS_CANCELAR,
    PASOS_VOLUMEN, hayPendiente,
    esperarTarea: () => tareaEnCurso,
    _reiniciar: () => { pendiente = null; }   // solo pruebas
};
