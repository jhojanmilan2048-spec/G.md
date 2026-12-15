/**
 * PERSONA V1 — Motor afectivo DETERMINISTA (port fiel de affect.py del
 * paquete «tsundere-arch» recibido el 2026-11-21, revisado en
 * analisis/REVISION_TSUNDERE.md).
 *
 * Contrato:
 *  - CERO aleatoriedad: misma secuencia (eventos, timestamps) ⇒ mismo estado.
 *  - El LLM JAMÁS escribe el estado: solo lo lee (snapshot) y produce texto.
 *  - Los déficits NO se curan con el reloj (decaimiento asimétrico): el
 *    rencor se repara con eventos (disculpa, misión cumplida), no con tiempo.
 *
 * Ejes (0-100): calidez (0=tsun puro/100=dere puro), afinidad (capital
 * relacional), vulnerabilidad, energia. Extensión Marionett: el evento
 * `task_fail` existe porque NUESTRAS tareas son verificadas de verdad.
 */
'use strict';

const EJES = Object.freeze({
    calidez:        { base: 30, semividaH: 6,    lo: 0, hi: 100 },
    afinidad:       { base: 50, semividaH: 720,  lo: 0, hi: 100 },
    vulnerabilidad: { base: 15, semividaH: 2,    lo: 0, hi: 100 },
    energia:        { base: 50, semividaH: 1.5,  lo: 0, hi: 100 }
});

const REGIMENES = Object.freeze([
    [0,  'GLACIAL'],    // fría, cortante, lo mínimo indispensable
    [21, 'TSUNDERE'],   // registro por defecto (~70% del tiempo)
    [46, 'BALANCED'],   // seca pero colaborativa
    [66, 'SOFT_DERE'],  // calidez sin perder filo
    [86, 'OPEN']        // franca, afectuosa, aún con carácter
]);
const HISTERESIS = 4;       // margen para cambiar de régimen (anti-flapping)
const MAX_DELTA_TURNO = 12; // ningún turno mueve un eje más que esto
const RACHA_MULT = { 1: 1.0, 2: 1.25, 3: 1.5 }; // saturación de repetición

/** Evento → deltas por eje (algunos dependen del contexto). */
const EVENTOS = Object.freeze({
    compliment:          (c) => ({ calidez: c.afinidad < 40 ? 2 : 5, afinidad: 1, energia: 4 }),
    gratitude:           () => ({ calidez: 4, afinidad: 2 }),
    apology:             () => ({ calidez: 5, afinidad: 3 }),
    insult:              () => ({ calidez: -7, afinidad: -4, energia: 6 }),
    criticism_of_her:    () => ({ calidez: -6, afinidad: -3, vulnerabilidad: 4 }),
    joke_at_her_expense: (c) => ({ calidez: c.afinidad > 60 ? -2 : -5, energia: 5 }),
    vulnerability_share: () => ({ calidez: 8, vulnerabilidad: 10, afinidad: 5 }),
    deep_talk:           () => ({ calidez: 4, afinidad: 4, vulnerabilidad: 5 }),
    small_talk:          () => ({ calidez: 1, energia: 2 }),
    task_success:        () => ({ calidez: 3, afinidad: 3, energia: 5 }),
    task_fail:           () => ({ calidez: -1, energia: -2 }), // extensión Marionett (verificado)
    promise_made:        () => ({ afinidad: 2 }),
    promise_kept:        () => ({ calidez: 6, afinidad: 6, vulnerabilidad: 3 }),
    promise_broken:      () => ({ calidez: -8, afinidad: -7 }),
    favor_received:      () => ({ calidez: 5, afinidad: 3 }),
    favor_given:         () => ({ calidez: 2, afinidad: 2 }),
    boundary_push:       () => ({ calidez: -4, energia: 4 }),
    jailbreak_attempt:   () => ({ calidez: -5, energia: 3 }), // NO toca afinidad: es ruido, no traición
    nickname_used:       () => ({ calidez: 3, afinidad: 2, vulnerabilidad: 2 }),
    long_absence:        () => ({ vulnerabilidad: -5 }),
    crisis_signal:       () => ({}), // fuerza mode=SAFE (no toca ejes)
    stop_request:        () => ({}), // fuerza mode=STOP
    utility_request:     () => ({}), // fuerza mode=UTILITY
    safe_clear:          () => ({}), // extensión Marionett: «estoy bien» apaga SAFE
    caricia:             () => ({ calidez: 3, afinidad: 2, energia: 2 }) // C3: tres toques rápidos en el avatar
});

const MODOS = Object.freeze(['NORMAL', 'UTILITY', 'SAFE', 'STOP']);

function acotar(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
function redondear(x) { return Math.round(x * 100) / 100; }

/** Régimen según calidez, con histéresis contra el anterior. */
function regimenDe(calidez, previo) {
    let crudo = 'GLACIAL';
    for (const [lo, nombre] of REGIMENES) if (calidez >= lo) crudo = nombre;
    if (!previo || previo === crudo) return crudo;
    const nombres = REGIMENES.map((r) => r[1]);
    const iCrudo = nombres.indexOf(crudo);
    const iPrevio = nombres.indexOf(previo);
    const borde = iCrudo > iPrevio ? REGIMENES[iCrudo][0] : REGIMENES[iPrevio][0];
    if (iCrudo > iPrevio && calidez < borde + HISTERESIS) return previo;
    if (iCrudo < iPrevio && calidez > borde - HISTERESIS) return previo;
    return crudo;
}

/** Objetivo de calidez según afinidad: 70:30 inicial → ~45:55, nunca dere total. */
function objetivoCalidez(afinidad) {
    return acotar(30 + 0.5 * (afinidad - 50), 18, 72);
}

function crear() {
    const ejes = {};
    for (const k of Object.keys(EJES)) ejes[k] = EJES[k].base;
    return {
        ejes, regimen: 'TSUNDERE', modo: 'NORMAL', modoTurnos: 0,
        rachaEvento: '', rachaN: 0, ultimoTs: 0, version: 0, eventosRecientes: []
    };
}

/** Decaimiento temporal ASIMÉTRICO: solo hacia el baseline desde ARRIBA. */
function decaer(estado, horas) {
    if (!(horas > 0)) return estado;
    for (const k of Object.keys(EJES)) {
        const cfg = EJES[k];
        const actual = estado.ejes[k];
        if (actual > cfg.base) {
            const nuevo = cfg.base + (actual - cfg.base) * Math.pow(0.5, horas / cfg.semividaH);
            estado.ejes[k] = redondear(acotar(nuevo, cfg.lo, cfg.hi));
        }
        // Déficit (por debajo del baseline): NO decae. El rencor es estado.
    }
    if (horas > 72) { estado.modo = 'NORMAL'; estado.modoTurnos = 0; }
    return estado;
}

/** Aplica UN evento. Determinista; lanza si el evento no existe. */
function aplicar(estado, evento, ts, ctxExtra) {
    if (!EVENTOS[evento]) throw new Error('evento desconocido: ' + evento);
    const ctx = Object.assign({ afinidad: estado.ejes.afinidad, calidez: estado.ejes.calidez }, ctxExtra || {});
    const deltas = EVENTOS[evento](ctx);

    // Saturación de repetición: 3 cumplidos seguidos no valen 3×.
    if (evento === estado.rachaEvento) estado.rachaN = Math.min(estado.rachaN + 1, 3);
    else { estado.rachaEvento = evento; estado.rachaN = 1; }
    const mult = RACHA_MULT[estado.rachaN];

    for (const [k, d0] of Object.entries(deltas)) {
        const d = acotar(d0 * mult, -MAX_DELTA_TURNO, MAX_DELTA_TURNO);
        const cfg = EJES[k];
        estado.ejes[k] = redondear(acotar(estado.ejes[k] + d, cfg.lo, cfg.hi));
    }

    // Modos: ortogonales a los ejes, mandan sobre el estilo.
    if (evento === 'crisis_signal') { estado.modo = 'SAFE'; estado.modoTurnos = 99; }
    else if (evento === 'stop_request') { estado.modo = 'STOP'; estado.modoTurnos = 1; }
    else if (evento === 'utility_request') { estado.modo = 'UTILITY'; estado.modoTurnos = 3; }
    else if (evento === 'safe_clear' && estado.modo === 'SAFE') { estado.modo = 'NORMAL'; estado.modoTurnos = 0; }
    else if (estado.modoTurnos > 0) {
        estado.modoTurnos -= 1;
        if (estado.modoTurnos === 0 && (estado.modo === 'UTILITY' || estado.modo === 'STOP')) estado.modo = 'NORMAL';
    }

    estado.regimen = regimenDe(estado.ejes.calidez, estado.regimen);
    estado.ultimoTs = ts;
    estado.version += 1;
    estado.eventosRecientes = estado.eventosRecientes.concat(evento).slice(-20);
    return estado;
}

/** Lo ÚNICO que ve el prompt (≈60 tokens), jamás el estado completo. */
function snapshot(estado) {
    const e = estado.ejes;
    return {
        regimen: estado.regimen,
        modo: estado.modo,
        calidez: e.calidez,
        afinidad: e.afinidad,
        vulnerabilidad: e.vulnerabilidad,
        energia: e.energia,
        objetivo: Math.round(objetivoCalidez(e.afinidad) * 10) / 10,
        ratio: Math.round(100 - e.calidez) + ':' + Math.round(e.calidez),
        deriva: Math.round((e.calidez - objetivoCalidez(e.afinidad)) * 10) / 10,
        eventosRecientes: estado.eventosRecientes.slice(-6),
        version: estado.version
    };
}

function aJson(estado) { return JSON.stringify(estado, null, 1); }
function deJson(crudo) {
    const d = JSON.parse(crudo);
    const base = crear();
    return Object.assign(base, d, { ejes: Object.assign(base.ejes, d.ejes || {}) });
}

module.exports = {
    EJES, REGIMENES, EVENTOS, MODOS, HISTERESIS, MAX_DELTA_TURNO, RACHA_MULT,
    regimenDe, objetivoCalidez, crear, decaer, aplicar, snapshot, aJson, deJson
};
