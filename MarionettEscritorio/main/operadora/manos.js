/**
 * Las MANOS de la Operadora con ojos: mouse y teclado reales vía
 * PowerShell + user32 (SendInput / SendKeys). CERO npm install, CERO
 * módulos nativos — la misma filosofía de E3a/E3b.
 *
 * El mouse trabaja con FRACCIONES de pantalla (0..1): MOUSEEVENTF_ABSOLUTE
 * mapea 0-65535 al monitor principal, así que la cuenta es inmune al DPI
 * (la captura y el clic hablan el mismo idioma).
 *
 * Todo lo decidible es puro y testeable: escaparSendKeys, sendKeysDe,
 * guionClic, guionTexto.
 */
'use strict';

const { execFile } = require('child_process');

/* ------------------------------------------------------------------ */
/* Parte pura                                                          */
/* ------------------------------------------------------------------ */

/** Escapa texto literal para SendKeys: {}+^%~()[] tienen significado. */
function escaparSendKeys(texto) {
    return String(texto || '').replace(/[+^%~(){}[\]]/g, (c) => '{' + c + '}');
}

/** Combos hablados → cadena SendKeys. null si no se conoce. */
const TECLAS = Object.freeze({
    enter: '{ENTER}', escape: '{ESC}', esc: '{ESC}', tab: '{TAB}',
    espacio: ' ', borrar: '{BACKSPACE}', suprimir: '{DELETE}',
    arriba: '{UP}', abajo: '{DOWN}', izquierda: '{LEFT}', derecha: '{RIGHT}',
    inicio: '{HOME}', fin: '{END}', f5: '{F5}', f11: '{F11}'
});

function sendKeysDe(combo) {
    const c = String(combo || '').toLowerCase().trim();
    if (TECLAS[c]) return TECLAS[c];
    // «ctrl+s», «alt+f4», «ctrl+shift+t», «ctrl+c»…
    const m = /^((?:ctrl|alt|shift)(?:\+(?:ctrl|alt|shift))*)\+(\w+)$/.exec(c);
    if (!m) return null;
    const mods = m[1].split('+').map((x) => x === 'ctrl' ? '^' : x === 'alt' ? '%' : '+').join('');
    const tecla = TECLAS[m[2]] || (m[2].length === 1 ? m[2] : /^f\d{1,2}$/.test(m[2]) ? '{' + m[2].toUpperCase() + '}' : null);
    return tecla === null ? null : mods + (tecla.startsWith('{') || tecla === ' ' ? tecla : escaparSendKeys(tecla));
}

const TIPO_INPUT = "Add-Type -TypeDefinition 'using System;using System.Runtime.InteropServices;" +
    'public class M{' +
    '[DllImport("user32.dll")]public static extern void mouse_event(uint f,uint x,uint y,uint d,int e);' +
    "}';";

/** Guion PS de un clic en fracciones de pantalla (puro, testeable). */
function guionClic(fx, fy, boton, doble) {
    // A3: NaN/infinitos generaban el literal «NaN» en el guion PS.
    if (!Number.isFinite(fx) || !Number.isFinite(fy)) return null;
    const x = Math.max(0, Math.min(65535, Math.round(fx * 65535)));
    const y = Math.max(0, Math.min(65535, Math.round(fy * 65535)));
    const [abajo, arriba] = boton === 'derecho' ? [0x0008, 0x0010] : [0x0002, 0x0004];
    const un = '[M]::mouse_event(' + (0x0001 | 0x8000) + ',' + x + ',' + y + ',0,0);' +
               'Start-Sleep -Milliseconds 60;' +
               '[M]::mouse_event(' + abajo + ',0,0,0,0);[M]::mouse_event(' + arriba + ',0,0,0,0);';
    return TIPO_INPUT + un + (doble ? 'Start-Sleep -Milliseconds 120;' +
           '[M]::mouse_event(' + abajo + ',0,0,0,0);[M]::mouse_event(' + arriba + ',0,0,0,0);' : '');
}

/** Guion PS de scroll (rueda) en una posición de pantalla (puro).
 *  mouse_event declara el delta como uint: -120 viaja como 4294967176
 *  (complemento a dos) — un número negativo literal NO compila en PS. */
function guionScroll(fx, fy, direccion, pasos) {
    if (!Number.isFinite(fx) || !Number.isFinite(fy)) return null;
    const x = Math.max(0, Math.min(65535, Math.round(fx * 65535)));
    const y = Math.max(0, Math.min(65535, Math.round(fy * 65535)));
    const n = Math.max(1, Math.min(20, pasos || 4));
    const delta = direccion === 'arriba' ? 120 : 4294967176; // -120 >>> 0
    let g = TIPO_INPUT + '[M]::mouse_event(' + (0x0001 | 0x8000) + ',' + x + ',' + y + ',0,0);' +
            'Start-Sleep -Milliseconds 60;';
    for (let i = 0; i < n; i++) {
        g += '[M]::mouse_event(' + 0x0800 + ',0,0,' + delta + ',0);Start-Sleep -Milliseconds 40;';
    }
    return g;
}

/** Guion PS de un arrastre izquierdo origen→destino con GESTO HUMANO:
 *  agarre, MENEO corto (Windows solo inicia el drag tras unos píxeles de
 *  movimiento — el gesto seco del 20/11 soltaba sin arrastrar), viaje
 *  suave de 16 paradas y pausa larga antes de soltar (el destino debe
 *  alcanzar a resaltarse como receptor). Puro, testeable. */
function guionArrastre(fx1, fy1, fx2, fy2) {
    if (![fx1, fy1, fx2, fy2].every(Number.isFinite)) return null;
    const a = [fx1, fy1, fx2, fy2].map((f) => Math.max(0, Math.min(65535, Math.round(f * 65535))));
    const MOVER = 0x0001 | 0x8000;
    const tope = (v) => Math.max(0, Math.min(65535, v));
    let g = TIPO_INPUT + '[M]::mouse_event(' + MOVER + ',' + a[0] + ',' + a[1] + ',0,0);' +
            'Start-Sleep -Milliseconds 150;[M]::mouse_event(' + 0x0002 + ',0,0,0,0);' +
            'Start-Sleep -Milliseconds 250;';
    for (let i = 1; i <= 3; i++) { // meneo: ~10 px por pasito (350 unidades)
        g += '[M]::mouse_event(' + MOVER + ',' + tope(a[0] + i * 350) + ',' + tope(a[1] + i * 350) +
             ',0,0);Start-Sleep -Milliseconds 45;';
    }
    const PARADAS = 16;
    for (let i = 1; i <= PARADAS; i++) {
        const x = Math.round(a[0] + (a[2] - a[0]) * i / PARADAS);
        const y = Math.round(a[1] + (a[3] - a[1]) * i / PARADAS);
        g += '[M]::mouse_event(' + MOVER + ',' + x + ',' + y + ',0,0);Start-Sleep -Milliseconds 35;';
    }
    g += 'Start-Sleep -Milliseconds 400;[M]::mouse_event(' + 0x0004 + ',0,0,0,0);';
    return g;
}

/** Guion PS para escribir texto o mandar un combo (puro, testeable).
 *  C1: PowerShell interpreta COMO DELIMITADOR también las comillas
 *  tipográficas Unicode (U+2018/19/1A/1B): «hola’; Start-Process calc»
 *  rompía la cadena y ejecutaba. Se normalizan a ASCII y se duplican. */
function guionTexto(cadenaSendKeys) {
    const crudo = cadenaSendKeys == null ? '' : String(cadenaSendKeys);
    const normalizado = crudo.replace(/[\u2018\u2019\u201A\u201B]/g, "'");
    return "Add-Type -AssemblyName System.Windows.Forms;" +
           "[System.Windows.Forms.SendKeys]::SendWait('" +
           normalizado.replace(/'/g, "''") + "')";
}

/* ------------------------------------------------------------------ */
/* Parte con efectos                                                   */
/* ------------------------------------------------------------------ */

function correrPS(guion) {
    return new Promise((resolver) => {
        if (typeof guion !== 'string' || !guion) {
            return resolver({ ok: false, detalle: 'guion invalido (entrada basura)' });
        }
        if (process.platform !== 'win32') return resolver({ ok: false, detalle: 'solo Windows' });
        execFile('powershell.exe',
            ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', guion],
            { timeout: 10000, windowsHide: true },
            (error) => resolver(error ? { ok: false, detalle: String(error.message || '').slice(0, 120) } : { ok: true }));
    });
}

/** Clic en fracciones (0..1) del monitor principal. */
function clic(fx, fy, boton, doble) {
    return correrPS(guionClic(fx, fy, boton || 'izquierdo', !!doble));
}

/** Escribe texto literal donde esté el foco. */
function escribir(texto) {
    return correrPS(guionTexto(escaparSendKeys(texto)));
}

/** Pulsa un combo («enter», «ctrl+s», «alt+f4»…). */
function tecla(combo) {
    const sk = sendKeysDe(combo);
    if (sk === null) return Promise.resolve({ ok: false, detalle: 'combo desconocido: ' + combo });
    return correrPS(guionTexto(sk));
}

/** Rueda del mouse en fracciones (0..1): 'arriba' | 'abajo'. */
function scroll(fx, fy, direccion, pasos) {
    return correrPS(guionScroll(fx, fy, direccion, pasos));
}

/** Arrastre izquierdo origen→destino en fracciones (drag & drop real). */
function arrastrar(fx1, fy1, fx2, fy2) {
    return correrPS(guionArrastre(fx1, fy1, fx2, fy2));
}

module.exports = { escaparSendKeys, sendKeysDe, guionClic, guionTexto, guionScroll, guionArrastre,
    clic, escribir, tecla, scroll, arrastrar };
