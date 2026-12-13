/**
 * Geometría de ventanas de Windows vía PowerShell (sin módulos nativos).
 *
 * Devuelve la ventana activa en primer plano (título + rectángulo) para
 * que la mascota pueda treparse a ella y comentar lo que haces. En otros
 * sistemas (o si PowerShell falla) devuelve null y la vida sigue.
 */
'use strict';

const { execFile } = require('child_process');

const GUION_PS = [
    "Add-Type -TypeDefinition 'using System;using System.Runtime.InteropServices;using System.Text;",
    'public class U{',
    '[DllImport("user32.dll")]public static extern IntPtr GetForegroundWindow();',
    '[DllImport("user32.dll")]public static extern int GetWindowText(IntPtr h,StringBuilder s,int n);',
    '[DllImport("user32.dll")]public static extern bool GetWindowRect(IntPtr h,out RECT r);',
    'public struct RECT{public int L;public int T;public int R;public int B;}',
    "}';",
    '$h=[U]::GetForegroundWindow();',
    '$sb=New-Object System.Text.StringBuilder 512;',
    '[void][U]::GetWindowText($h,$sb,512);',
    '$r=New-Object U+RECT;',
    '[void][U]::GetWindowRect($h,[ref]$r);',
    '"$($sb.ToString())`t$($r.L)`t$($r.T)`t$($r.R)`t$($r.B)"'
].join('');

/**
 * @returns {Promise<null|{titulo:string,x:number,y:number,ancho:number,alto:number}>}
 */
function ventanaActiva() {
    return new Promise((resolver) => {
        if (process.platform !== 'win32') return resolver(null);
        execFile('powershell.exe',
            ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', GUION_PS],
            { timeout: 4000, windowsHide: true },
            (error, salida) => {
                if (error) return resolver(null);
                resolver(interpretarSalida(String(salida)));
            });
    });
}

/** Separa "titulo\tL\tT\tR\tB" en el objeto; null si no cuadra. (Puro, testeable.) */
function interpretarSalida(salida) {
    const linea = salida.trim().split('\n').pop() || '';
    const partes = linea.split('\t');
    if (partes.length !== 5) return null;
    const [titulo, L, T, R, B] = partes;
    const x = parseInt(L, 10), y = parseInt(T, 10);
    const ancho = parseInt(R, 10) - x, alto = parseInt(B, 10) - y;
    if (![x, y, ancho, alto].every(Number.isFinite)) return null;
    if (ancho <= 0 || alto <= 0) return null;
    return { titulo: titulo.trim(), x, y, ancho, alto };
}

module.exports = { ventanaActiva, interpretarSalida };
