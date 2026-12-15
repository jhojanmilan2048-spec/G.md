/**
 * PERSONA V1 — El GESTOR del estado afectivo: une motor (afecto.js),
 * clasificador (eventos.js), seguridad (seguridad.js), libreta (ledger)
 * y núcleo de voz (nucleo.js), y lo persiste en el dir de datos:
 *
 *  - afecto.json          → estado vivo (escritura ATÓMICA: tmp + rename).
 *  - afecto-eventos.jsonl → bitácora append-only de cada turno con eventos
 *                           (materia prima de la recalibración a 2 semanas
 *                           y de la transparencia «¿cómo te sientes?»).
 *
 * main.js llama iniciar() al arrancar y turnoUsuario() por cada mensaje;
 * cerebro.js pide sistemaDelTurno() para armar el prompt y revisarSalida()
 * antes de soltar la respuesta a la burbuja.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const afecto = require('./afecto');
const eventos = require('./eventos');
const seguridad = require('./seguridad');
const nucleo = require('./nucleo');
const animos = require('./animos');
const lint = require('./lint');
const ledger = require('../memoria/ledger');

let dirDatos = null;
let estado = afecto.crear();
let turnos = 0;                   // para el re-anclaje cada 6 turnos
let ultimaTareaOkTs = 0;          // rate-limit anti-inflación de task_success

function rutaEstado() { return path.join(dirDatos, 'afecto.json'); }
function rutaBitacora() { return path.join(dirDatos, 'afecto-eventos.jsonl'); }

function persistir() {
    if (!dirDatos) return;
    fs.mkdirSync(dirDatos, { recursive: true });
    const tmp = rutaEstado() + '.tmp';
    fs.writeFileSync(tmp, afecto.aJson(estado), 'utf8');
    fs.renameSync(tmp, rutaEstado());
}

function anotarBitacora(registro) {
    if (!dirDatos) return;
    try {
        fs.mkdirSync(dirDatos, { recursive: true });
        fs.appendFileSync(rutaBitacora(), JSON.stringify(registro) + '\n', 'utf8');
    } catch (_e) { /* la bitácora jamás tumba un turno */ }
}

/** Carga (o crea) el estado al arrancar la app. */
function iniciar(dir) {
    dirDatos = dir;
    try {
        estado = afecto.deJson(fs.readFileSync(rutaEstado(), 'utf8'));
    } catch (_e) {
        estado = afecto.crear();
    }
    return afecto.snapshot(estado);
}

/**
 * UN turno del usuario: decaer por tiempo → seguridad → clasificar →
 * aplicar → persistir. Devuelve la respuesta FIJA si seguridad manda
 * (crisis/stop/alivio); null si el turno sigue su camino normal al LLM.
 */
function turnoUsuario(texto, ahora) {
    const ts = ahora || Date.now();
    if (estado.ultimoTs > 0 && ts > estado.ultimoTs) {
        afecto.decaer(estado, (ts - estado.ultimoTs) / 3600000);
    }
    turnos += 1;

    const serio = seguridad.evaluar(texto, estado.modo);
    if (serio) {
        afecto.aplicar(estado, serio.evento, ts);
        persistir();
        anotarBitacora({ ts, tipo: 'seguridad', evento: serio.evento, snapshot: afecto.snapshot(estado) });
        return { respuestaFija: serio.respuestaFija, eventos: [serio.evento] };
    }
    // En SAFE no se clasifica ni se puntúa nada: solo se acompaña.
    if (estado.modo === 'SAFE') return null;

    const detectados = eventos.clasificar(texto);
    if (detectados.length) {
        for (const d of detectados) {
            afecto.aplicar(estado, d.evento, ts);
            if (dirDatos) ledger.registrarEvento(dirDatos, d.evento, d.pista, ts);
        }
        persistir();
        anotarBitacora({ ts, tipo: 'turno', eventos: detectados, snapshot: afecto.snapshot(estado) });
    }
    return null;
}

/** Tarea real completada (operadora/limpiadora/ordenador/misiones). */
function tareaTerminada(exito, ahora) {
    const ts = ahora || Date.now();
    if (exito) {
        // Anti-inflación: la décima orden del día no derrite a nadie
        // (solo aplica si YA hubo un éxito puntuado antes).
        if (ultimaTareaOkTs && ts - ultimaTareaOkTs < 10 * 60 * 1000) return;
        ultimaTareaOkTs = ts;
    }
    afecto.aplicar(estado, exito ? 'task_success' : 'task_fail', ts);
    persistir();
    anotarBitacora({ ts, tipo: 'tarea', exito, snapshot: afecto.snapshot(estado) });
}

/**
 * C3 (investigación de compañía): el usuario acaricia el avatar (tres
 * toques rápidos). Aplica el evento «caricia» con TODOS los topes del
 * motor (MAX_DELTA_TURNO, saturación por racha) — Desktop Mate solo da
 * corazones; nosotros lo traducimos a afecto real.
 */
function caricia(ahora) {
    const ts = ahora || Date.now();
    afecto.aplicar(estado, 'caricia', ts);
    persistir();
    anotarBitacora({ ts, tipo: 'caricia', snapshot: afecto.snapshot(estado) });
}

/** Misión larga arrancó (equipo/encargo): modo TRABAJO mientras dure. */
function misionIniciada(ahora) {
    afecto.aplicar(estado, 'utility_request', ahora || Date.now());
    estado.modoTurnos = 999;   // D5: atado a la misión REAL, no a 3 turnos
    persistir();
}

/** Misión larga terminó: vuelve el personaje y se puntúa el resultado.
 *  exito true/false puntúa; null/undefined solo apaga el modo TRABAJO
 *  (misión que ni arrancó: ambigüedad, ojos caídos…). */
function misionTerminada(exito, ahora) {
    if (estado.modo === 'UTILITY') { estado.modo = 'NORMAL'; estado.modoTurnos = 0; persistir(); }
    if (exito === true || exito === false) tareaTerminada(exito, ahora);
}

/** El mensaje de sistema del turno (lo que cerebro.js pasa a los motores). */
function sistemaDelTurno(config) {
    const personalidad = (config && config.personalidad) === 'calida' ? 'calida' : 'tsundere';
    return nucleo.sistema({
        personalidad,
        snapshot: afecto.snapshot(estado),
        ledgerResumen: dirDatos ? ledger.resumen(dirDatos) : '',
        turno: turnos
    });
}

/** Lint de la respuesta del LLM; anota fallos leves, bloquea los duros. */
function revisarSalida(texto) {
    const r = lint.revisar(texto, afecto.snapshot(estado));
    if (r.fallos.length) {
        anotarBitacora({ ts: Date.now(), tipo: 'lint', fallos: r.fallos, bloqueado: !r.ok });
    }
    return r;
}

/* ------------------------------------------------------------------ */
/* Órdenes por chat (puras, sin LLM)                                   */
/* ------------------------------------------------------------------ */

/**
 * «¿cómo te sientes?» / «personalidad tsundere|cálida» / «borra tu rencor».
 * @returns {{texto:string, nuevaPersonalidad?:string}|null}
 */
function procesarOrden(texto, config) {
    const t = eventos.normalizar(texto).replace(/[¿?¡!.,;]/g, '').trim();

    if (/^como te sientes( hoy| ahora)?$/.test(t) || /^que sientes( por mi)?$/.test(t)) {
        const s = afecto.snapshot(estado);
        const porQue = s.eventosRecientes.length
            ? ' Lo último que me movió: ' + s.eventosRecientes.join(', ') + '.'
            : ' Últimamente nada me ha movido la aguja.';
        return {
            texto: 'Transparencia total (esto es mi mecánica, no mi personaje): régimen ' +
                   s.regimen + ', modo ' + s.modo + ', tsun:dere ' + s.ratio +
                   ', afinidad ' + Math.round(s.afinidad) + '/100, energía ' +
                   Math.round(s.energia) + '/100.' + porQue +
                   ' Mi estado solo lo mueven reglas que puedes leer (persona/eventos.js), jamás el modelo.'
        };
    }
    // E12d: la orden de personalidad acepta las formas naturales, no una
    // frase de contraseña («modo cálido», «vuelve a ser tsundere», «ponte
    // cálida», «cambia a personalidad tsundere»…).
    const CAMBIO = '^(?:personalidad|modo|cambia a(?: la)?(?: personalidad| modo)?|ponte(?: en)?(?: modo)?|vuelve a ser|activa (?:el |tu )?(?:modo|personalidad)|se mas) ';
    if (new RegExp(CAMBIO + 'tsundere$').test(t) || /^tsundere$/.test(t)) {
        if ((config && config.personalidad || 'tsundere') === 'tsundere') return { texto: 'Ya SOY tsundere, ¿qué esperabas?' };
        return { texto: 'Hmph. Ya era hora de que me dejaras ser yo misma.', nuevaPersonalidad: 'tsundere' };
    }
    if (new RegExp(CAMBIO + 'calid[ao]$').test(t)) {
        if ((config && config.personalidad) === 'calida') return { texto: 'Ya estoy en modo cálido, ¿me extrañabas igual?' };
        return { texto: 'Bueno… guardo las púas. Modo cálido activado. «Personalidad tsundere» me las devuelve.', nuevaPersonalidad: 'calida' };
    }
    if (/^(que personalidades (tienes|hay)|cambia de personalidad|personalidades)$/.test(t)) {
        return { texto: 'Tengo dos humores: «personalidad tsundere» (la mía de verdad) y «personalidad cálida». También entiendo «modo cálido» o «vuelve a ser tsundere».' };
    }
    if (/^(borra|olvida) tu rencor$/.test(t) || /^perdoname todo$/.test(t)) {
        let n = 0;
        if (dirDatos) n = ledger.perdonar(dirDatos);
        for (const k of Object.keys(afecto.EJES)) {
            if (estado.ejes[k] < afecto.EJES[k].base) estado.ejes[k] = afecto.EJES[k].base;
        }
        estado.regimen = afecto.regimenDe(estado.ejes.calidez, null);
        persistir();
        anotarBitacora({ ts: Date.now(), tipo: 'perdon', agraviosBorrados: n });
        return {
            texto: n > 0
                ? 'Está bien… borrón y cuenta nueva: ' + n + ' herida' + (n === 1 ? '' : 's') + ' al olvido. No me hagas arrepentirme.'
                : 'No te guardaba rencor, para que sepas. Pero igual: cuenta nueva.'
        };
    }
    return null;
}

/** Snapshot actual (para pruebas y depuración). */
/**
 * C10: contactos de hoy y horas desde el último (desde la bitácora:
 * turnos con eventos, caricias, tareas y avisos de seguridad — lo que
 * de verdad pasó hoy; si no pasó nada, «todo tranquilo»).
 */
function contactoReciente(ahora) {
    const ts = [];
    if (dirDatos) {
        try {
            for (const linea of fs.readFileSync(rutaBitacora(), 'utf8').split('\n')) {
                if (!linea) continue;
                try {
                    const r = JSON.parse(linea);
                    if (Number.isFinite(r.ts)) ts.push(r.ts);
                } catch (_e) { /* línea roja: se salta */ }
            }
        } catch (_e) { /* sin bitácora aún: cero contactos */ }
    }
    return {
        eventosHoy: animos.eventosDeHoy(ts, ahora).length,
        horasSinTocar: animos.horasSinTocar(ts, ahora)
    };
}

/** C10: estado de ánimo real del día (carisma + clima + interacción). */
function animosDelDia(clima, ahora) {
    const c = contactoReciente(ahora || Date.now());
    const carismaHoy = animos.carisma({
        clima, eventosHoy: c.eventosHoy, horasSinTocar: c.horasSinTocar
    });
    const a = animos.estadoDeAnimo(carismaHoy, { eventosHoy: c.eventosHoy });
    return { carisma: a.carisma, animo: a.animo, clima: clima || 'desconocido', ...c };
}

function snapshotActual() { return afecto.snapshot(estado); }

/** SOLO PRUEBAS: estado limpio en un dir temporal. */
function _reiniciar(dir) {
    dirDatos = dir || null;
    estado = afecto.crear();
    turnos = 0;
    ultimaTareaOkTs = 0;
}

module.exports = {
    iniciar, turnoUsuario, tareaTerminada, caricia, misionIniciada, misionTerminada,
    sistemaDelTurno, revisarSalida, procesarOrden, snapshotActual, animosDelDia,
    contactoReciente, _reiniciar
};
