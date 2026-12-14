// Regla permanente del proyecto: CERO emojis/pictogramas en todo el código
// (flechas tipográficas → ↔ ≠ emoji; ✓★… también son tipografía).
// El test recorre el producto, los docs y el diario del agente.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, extname } from 'node:path';

const EXT = new Set(['.js', '.mjs', '.html', '.md', '.txt', '.json', '.svg']);
const EXCL = new Set(['node_modules', '__pycache__', '.git']);
const PICTO = /\p{Extended_Pictographic}/gu;

function archivos(d, salida) {
    for (const n of readdirSync(d)) {
        if (EXCL.has(n)) continue;
        const p = join(d, n);
        if (statSync(p).isDirectory()) archivos(p, salida);
        else if (EXT.has(extname(n))) salida.push(p);
    }
    return salida;
}

function sinFlechas(texto) {
    // Las flechas (U+2190–U+21FF) están permitidas por regla explícita.
    return [...texto].filter((c) => {
        const cp = c.codePointAt(0);
        if (cp >= 0x2190 && cp <= 0x21FF) return false;
        PICTO.lastIndex = 0;
        return PICTO.test(c);
    });
}

test('cero emojis en todo el producto (main, preload, renderer, voz, vision, pruebas, docs)', () => {
    const raiz = process.cwd(); // se corre desde MarionettEscritorio/
    const lista = archivos(raiz, []);
    const diario = join(raiz, '..', 'DIARIO_AGENTE.md');
    try { readFileSync(diario); lista.push(diario); } catch (_) { /* sin diario: no pasa nada */ }
    const malos = [];
    for (const p of lista) {
        const t = readFileSync(p, 'utf8');
        for (const ch of sinFlechas(t)) {
            const linea = t.slice(0, t.indexOf(ch)).split('\n').length;
            malos.push(`${relative(raiz, p)}:${linea} U+${ch.codePointAt(0).toString(16).toUpperCase()}`);
            if (malos.length > 12) break;
        }
        if (malos.length > 12) break;
    }
    assert.deepEqual(malos, [], 'pictogramas prohibidos (usa texto plano): ' + malos.join(', '));
});

test('los prompts de ella prohíben emojis (chat, pulso espontáneo, musa)', async () => {
    const { sistema } = await import('../main/persona/nucleo.js');
    assert.match(sistema({}), /emojis/i, 'persona del chat sin regla anti-emoji');
    const pulso = readFileSync('main/mente/pulso.js', 'utf8');
    assert.match(pulso, /emojis/i, 'pulso espontáneo sin regla anti-emoji');
    const musa = readFileSync('main/mente/iniciativa.js', 'utf8');
    assert.match(musa, /emojis/i, 'musa sin regla anti-emoji');
});

test('las flechas tipográficas siguen permitidas (→ ↔ no son emoji)', () => {
    assert.equal(sinFlechas('teléfono↔PC y → hacia').length, 0);
    assert.equal(sinFlechas('guion — y ✓ y ★').length, 0);
    const emojiDeVerdad = String.fromCodePoint(0x1F3A4); // construido, sin literal
    assert.equal(sinFlechas('mic ' + emojiDeVerdad).length, 1, 'un emoji de verdad sí se detecta');
});
