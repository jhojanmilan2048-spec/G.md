/**
 * Memoria acotada de Marionett (idea adoptada de Hermes Agent, ver
 * analisis/HERMES_IDEAS.md §2.1): DOS archivos de texto con tope duro.
 *
 *  - MEMORIA.md  (2 200 caracteres): notas sobre el entorno y el trabajo.
 *  - USUARIO.md  (1 375 caracteres): quién es el usuario y qué prefiere.
 *
 * Reglas sagradas:
 *  1. Snapshot congelado: se lee UNA vez al arrancar y eso viaja al prompt;
 *     lo escrito a mitad de sesión se persiste pero se inyecta recién en la
 *     próxima sesión (preserva el caché de prefijo del modelo).
 *  2. Tope duro con ERROR: si no cabe, la escritura falla y se pide
 *     consolidar. Jamás se descarta una entrada en silencio.
 *  3. Entradas separadas por «§», legibles con cualquier editor.
 *
 * Módulo puro Node: probado con node --test sobre un directorio temporal.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const TOPES = Object.freeze({ MEMORIA: 2200, USUARIO: 1375 });
const SEPARADOR = '\n§\n';

function rutaDe(dirDatos, tienda) {
    return path.join(dirDatos, 'memorias', tienda + '.md');
}

/** Entradas vivas de una tienda ('MEMORIA' | 'USUARIO'). */
function leer(dirDatos, tienda) {
    try {
        const crudo = fs.readFileSync(rutaDe(dirDatos, tienda), 'utf8');
        return crudo.split(SEPARADOR).map((e) => e.trim()).filter(Boolean);
    } catch (_e) { return []; }
}

function escribir(dirDatos, tienda, entradas) {
    const ruta = rutaDe(dirDatos, tienda);
    fs.mkdirSync(path.dirname(ruta), { recursive: true });
    fs.writeFileSync(ruta, entradas.join(SEPARADOR) + (entradas.length ? '\n' : ''), 'utf8');
}

function usoDe(entradas) {
    return entradas.join(SEPARADOR).length;
}

/**
 * Agrega una entrada. Si excede el tope devuelve {ok:false} con el motivo
 * (la memoria NUNCA se recorta sola: consolidar es decisión de alguien).
 */
function agregar(dirDatos, tienda, texto) {
    const limpio = String(texto || '').replace(/\s+/g, ' ').trim();
    if (!limpio) return { ok: false, motivo: 'vacía' };
    const entradas = leer(dirDatos, tienda);
    const nuevas = entradas.concat([limpio]);
    if (usoDe(nuevas) > TOPES[tienda]) {
        return {
            ok: false,
            motivo: 'tope',
            uso: usoDe(entradas),
            tope: TOPES[tienda]
        };
    }
    escribir(dirDatos, tienda, nuevas);
    return { ok: true, uso: usoDe(nuevas), tope: TOPES[tienda] };
}

/** Quita las entradas que contengan la aguja (sin tildes). Devuelve cuántas. */
function olvidar(dirDatos, tienda, aguja) {
    const a = normalizar(aguja);
    if (!a) return 0;
    const entradas = leer(dirDatos, tienda);
    const vivas = entradas.filter((e) => !normalizar(e).includes(a));
    if (vivas.length === entradas.length) return 0;
    escribir(dirDatos, tienda, vivas);
    return entradas.length - vivas.length;
}

function normalizar(s) {
    return String(s || '').toLowerCase()
        .replace(/[áà]/g, 'a').replace(/[éè]/g, 'e').replace(/[íì]/g, 'i')
        .replace(/[óò]/g, 'o').replace(/[úù]/g, 'u');
}

/** Bloque de texto para el prompt (formato con encabezado y % de uso). */
function snapshot(dirDatos) {
    const bloques = [];
    for (const [tienda, titulo] of [['MEMORIA', 'MEMORIA (mis notas)'], ['USUARIO', 'PERFIL DEL USUARIO']]) {
        const entradas = leer(dirDatos, tienda);
        if (!entradas.length) continue;
        const uso = usoDe(entradas);
        const pct = Math.round((uso * 100) / TOPES[tienda]);
        bloques.push(
            titulo + ' [' + pct + '% — ' + uso + '/' + TOPES[tienda] + ' caracteres]\n' +
            entradas.join('\n§\n')
        );
    }
    return bloques.join('\n\n');
}

/* ------------------------------------------------------------------ */
/* Chat                                                                */
/* ------------------------------------------------------------------ */

/** Pistas de que el hecho es sobre el usuario y no sobre el entorno. */
const PISTAS_USUARIO = /^(soy|me (gusta|gustan|molesta|molestan|encanta|encantan)|prefiero|odio|no me|mi |mis |trabajo|estudio|vivo|juego|duermo)/;

/**
 * Atiende los mensajes de memoria del chat; null si no es asunto nuestro.
 *  - «recuerda que …»           → guarda (USUARIO si habla de sí mismo).
 *  - «¿qué recuerdas (de mí)?»  → lista.
 *  - «olvida (lo de|que) …»     → borra coincidencias.
 */
function procesarMensaje(dirDatos, texto) {
    const t = normalizar(texto).replace(/[¿?¡!]/g, '').trim();

    let m = /^recuerda\s+que\s+(.+)$/.exec(t);
    if (m) {
        // Guardamos el texto ORIGINAL (con tildes), no el normalizado.
        const original = /recuerda\s+que\s+(.+)$/i.exec(String(texto).trim())[1].trim();
        const tienda = PISTAS_USUARIO.test(normalizar(original)) ? 'USUARIO' : 'MEMORIA';
        const r = agregar(dirDatos, tienda, original);
        if (r.ok) {
            return 'Anotado en mi ' + (tienda === 'USUARIO' ? 'perfil tuyo' : 'memoria') +
                   ' (' + r.uso + '/' + r.tope + ' caracteres). Lo tendré presente desde la próxima sesión.';
        }
        if (r.motivo === 'tope') {
            return 'No me cabe: mi ' + (tienda === 'USUARIO' ? 'perfil tuyo' : 'memoria') +
                   ' está en ' + r.uso + '/' + r.tope + ' caracteres y no boto nada en silencio. ' +
                   'Dime «olvida lo de …» para hacer espacio y vuelvo a intentar.';
        }
        return 'Eso quedó vacío después de limpiarlo; dime qué recordar.';
    }

    if (/^que recuerdas( de mi)?$/.test(t) || /^que sabes de mi$/.test(t)) {
        const mem = leer(dirDatos, 'MEMORIA');
        const usu = leer(dirDatos, 'USUARIO');
        if (!mem.length && !usu.length) return 'Todavía no me has pedido recordar nada. Dime «recuerda que …».';
        const partes = [];
        if (usu.length) partes.push('Sobre ti:\n' + usu.map((e) => '• ' + e).join('\n'));
        if (mem.length) partes.push('Mis notas:\n' + mem.map((e) => '• ' + e).join('\n'));
        return partes.join('\n');
    }

    m = /^olvida\s+(?:lo\s+de\s+|que\s+)?(.+)$/.exec(t);
    if (m) {
        const borradas = olvidar(dirDatos, 'MEMORIA', m[1]) + olvidar(dirDatos, 'USUARIO', m[1]);
        return borradas
            ? 'Listo, borré ' + borradas + ' nota(s) que hablaban de eso.'
            : 'No tenía ninguna nota que suene a «' + m[1] + '».';
    }

    return null;
}

module.exports = { TOPES, leer, agregar, olvidar, snapshot, procesarMensaje, _usoDe: usoDe };
