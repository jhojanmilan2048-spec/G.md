/**
 * Ejecutor del plan + diario con deshacer + papelera con purga a 30 días.
 * Porte en espíritu de DiarioDeOrden.kt y EjecutorDeOrden.kt (1.29).
 *
 *  - Cada pasada escribe un diario TSV (tipo, origen, destino) en
 *    `<dirDatos>/orden/`. Deshacer = leer el último diario al revés y
 *    devolver cada archivo a su casa.
 *  - Colisión de destino → `nombre (2).ext`, nunca se pisa nada.
 *  - El ÚNICO borrado real del módulo es la purga de papeleras con más
 *    de 30 días (y el vaciado explícito que pide el usuario).
 */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

/** Días que vive un archivo en la papelera antes de la purga. */
const DIAS_PAPELERA = 30;

/* ------------------------------------------------------------------ */
/* Utilidades                                                          */
/* ------------------------------------------------------------------ */

/** SHA-256 del contenido, o null si no se pudo leer (ante la duda, no tocar). */
function hashDeArchivo(ruta) {
    try {
        return crypto.createHash('sha256').update(fs.readFileSync(ruta)).digest('hex');
    } catch (_e) {
        return null;
    }
}

/** "2026-11-12" local, carpeta de la papelera del día. */
function fechaDeHoy(ahoraMs) {
    const f = new Date(ahoraMs);
    return f.getFullYear() + '-' + String(f.getMonth() + 1).padStart(2, '0') +
           '-' + String(f.getDate()).padStart(2, '0');
}

/** Si el destino existe, busca «nombre (2).ext», «nombre (3).ext», … */
function destinoLibre(destino) {
    if (!fs.existsSync(destino)) return destino;
    const dir = path.dirname(destino);
    const ext = path.extname(destino);
    const base = path.basename(destino, ext);
    for (let i = 2; i < 1000; i++) {
        const candidato = path.join(dir, base + ' (' + i + ')' + ext);
        if (!fs.existsSync(candidato)) return candidato;
    }
    return null; // 999 colisiones: algo anda muy mal, mejor no tocar
}

/** Mueve creando carpetas; si el rename cruza discos (EXDEV), copia y borra. */
function mover(origen, destino) {
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    try {
        fs.renameSync(origen, destino);
    } catch (e) {
        if (e.code !== 'EXDEV') throw e;
        fs.copyFileSync(origen, destino);
        fs.unlinkSync(origen);
    }
}

/* ------------------------------------------------------------------ */
/* Diario                                                              */
/* ------------------------------------------------------------------ */

function carpetaDiarios(dirDatos) { return path.join(dirDatos, 'orden'); }

function escribirDiario(dirDatos, lineas, ahoraMs) {
    const carpeta = carpetaDiarios(dirDatos);
    fs.mkdirSync(carpeta, { recursive: true });
    const nombre = 'diario-' + ahoraMs + '.tsv';
    const contenido = lineas.map((l) => [l.tipo, l.origen, l.destino].join('\t')).join('\n');
    fs.writeFileSync(path.join(carpeta, nombre), contenido, 'utf8');
    return nombre;
}

function ultimoDiario(dirDatos) {
    try {
        const nombres = fs.readdirSync(carpetaDiarios(dirDatos))
            .filter((n) => n.startsWith('diario-') && n.endsWith('.tsv'))
            .sort();
        return nombres.length ? path.join(carpetaDiarios(dirDatos), nombres[nombres.length - 1]) : null;
    } catch (_e) {
        return null;
    }
}

/* ------------------------------------------------------------------ */
/* Ejecución, deshacer, papelera                                       */
/* ------------------------------------------------------------------ */

/**
 * Aplica el plan acción por acción. Una acción que falle se salta (y no va
 * al diario): el orden es mejor incompleto que roto a medias.
 * @returns {{hechas:number, fallidas:number, diario:string|null}}
 */
function ejecutar(dirDatos, plan, ahoraMs) {
    const hechas = [];
    let fallidas = 0;
    for (const accion of plan.acciones || []) {
        try {
            const destinoReal = destinoLibre(accion.destino.split('/').join(path.sep));
            if (!destinoReal) { fallidas++; continue; }
            mover(accion.origen.split('/').join(path.sep), destinoReal);
            hechas.push({ tipo: accion.tipo, origen: accion.origen, destino: destinoReal.split(path.sep).join('/') });
        } catch (_e) {
            fallidas++;
        }
    }
    const diario = hechas.length ? escribirDiario(dirDatos, hechas, ahoraMs) : null;
    return { hechas: hechas.length, fallidas, diario };
}

/**
 * Deshace el último diario: cada movimiento vuelve (destino → origen) en
 * orden inverso. El diario deshecho se archiva con sufijo `.deshecho` para
 * que un segundo «deshaz» no repita lo mismo.
 * @returns {{devueltos:number, fallidos:number}|null} null si no hay diario.
 */
function deshacer(dirDatos) {
    const ruta = ultimoDiario(dirDatos);
    if (!ruta) return null;
    const lineas = fs.readFileSync(ruta, 'utf8').split('\n').filter(Boolean)
        .map((linea) => {
            const [tipo, origen, destino] = linea.split('\t');
            return { tipo, origen, destino };
        });
    let devueltos = 0, fallidos = 0;
    for (const l of [...lineas].reverse()) {
        try {
            const origenReal = destinoLibre(l.origen.split('/').join(path.sep));
            mover(l.destino.split('/').join(path.sep), origenReal);
            devueltos++;
        } catch (_e) {
            fallidos++;
        }
    }
    fs.renameSync(ruta, ruta + '.deshecho');
    return { devueltos, fallidos };
}

/** Papelera raíz bajo la carpeta del usuario: `<raiz>/Marionett/Papelera`. */
function carpetaPapelera(raizDestino) {
    return path.join(raizDestino.split('/').join(path.sep), 'Marionett', 'Papelera');
}

/** Estado de la papelera: carpetas-fecha, archivos y bytes totales. */
function estadoPapelera(raizDestino) {
    const base = carpetaPapelera(raizDestino);
    let archivos = 0, bytes = 0, dias = [];
    try { dias = fs.readdirSync(base); } catch (_e) { return { dias: 0, archivos: 0, bytes: 0 }; }
    for (const dia of dias) {
        for (const ruta of listarRecursivo(path.join(base, dia))) {
            try { const s = fs.statSync(ruta); if (s.isFile()) { archivos++; bytes += s.size; } } catch (_e) { /* sigue */ }
        }
    }
    return { dias: dias.length, archivos, bytes };
}

/**
 * Purga SOLO las carpetas-fecha con más de [DIAS_PAPELERA] días.
 * @returns {number} carpetas eliminadas.
 */
function purgarPapelera(raizDestino, ahoraMs) {
    const base = carpetaPapelera(raizDestino);
    let purgadas = 0;
    let dias = [];
    try { dias = fs.readdirSync(base); } catch (_e) { return 0; }
    for (const dia of dias) {
        const fecha = Date.parse(dia + 'T00:00:00');
        if (!Number.isFinite(fecha)) continue;    // nombre raro: no tocar
        if (ahoraMs - fecha > DIAS_PAPELERA * 24 * 60 * 60 * 1000) {
            try { fs.rmSync(path.join(base, dia), { recursive: true, force: true }); purgadas++; } catch (_e) { /* siguiente */ }
        }
    }
    return purgadas;
}

/** Vaciado explícito (lo pide el usuario por chat): borra todo el contenido. */
function vaciarPapelera(raizDestino) {
    const base = carpetaPapelera(raizDestino);
    const estado = estadoPapelera(raizDestino);
    try { fs.rmSync(base, { recursive: true, force: true }); } catch (_e) { /* ya no estaba */ }
    return estado;
}

function listarRecursivo(carpeta) {
    const resultado = [];
    let nombres = [];
    try { nombres = fs.readdirSync(carpeta); } catch (_e) { return resultado; }
    for (const nombre of nombres) {
        const ruta = path.join(carpeta, nombre);
        try {
            if (fs.statSync(ruta).isDirectory()) resultado.push(...listarRecursivo(ruta));
            else resultado.push(ruta);
        } catch (_e) { /* siguiente */ }
    }
    return resultado;
}

/** Lee los primeros `tope` bytes de un archivo (cabecera para clasificar). */
function leerCabecera(ruta, tope = 16384) {
    let descriptor = null;
    try {
        descriptor = fs.openSync(ruta, 'r');
        const buffer = Buffer.alloc(tope);
        const leidos = fs.readSync(descriptor, buffer, 0, tope, 0);
        return buffer.slice(0, leidos);
    } catch (_e) {
        return null;
    } finally {
        if (descriptor !== null) { try { fs.closeSync(descriptor); } catch (_e) { /* nada */ } }
    }
}

/**
 * «¿Dónde pusiste X?» — la memoria del Ordenador son sus diarios: cada
 * movimiento quedó anotado con su destino REAL (incluidas las colisiones
 * renombradas). Busca del diario más reciente al más viejo, ignora los
 * `.deshecho` (esos volvieron a casa) y solo responde con destinos que
 * siguen existiendo.
 *
 * @returns {Array<{nombre:string, destino:string, tipo:string}>} hasta 5.
 */
function buscarEnDiarios(dirDatos, consulta) {
    const aguja = normalizarBusqueda(consulta);
    if (!aguja) return [];
    let nombres = [];
    try {
        nombres = fs.readdirSync(carpetaDiarios(dirDatos))
            .filter((n) => n.startsWith('diario-') && n.endsWith('.tsv'))
            .sort()
            .reverse();
    } catch (_e) {
        return [];
    }
    const resultados = [];
    const vistos = new Set();
    for (const nombre of nombres) {
        let lineas = [];
        try {
            lineas = fs.readFileSync(path.join(carpetaDiarios(dirDatos), nombre), 'utf8')
                .split('\n').filter(Boolean);
        } catch (_e) { continue; }
        for (const linea of lineas.reverse()) {
            const [tipo, origen, destino] = linea.split('\t');
            if (!destino) continue;
            const base = path.basename(destino);
            if (!normalizarBusqueda(base).includes(aguja) &&
                !normalizarBusqueda(path.basename(origen || '')).includes(aguja)) continue;
            if (vistos.has(base)) continue;
            if (!fs.existsSync(destino.split('/').join(path.sep))) continue;
            vistos.add(base);
            resultados.push({ nombre: base, destino, tipo });
            if (resultados.length >= 5) return resultados;
        }
    }
    return resultados;
}

/** minúsculas y sin tildes, para que «cálculo» encuentre «Calculo.pdf». */
function normalizarBusqueda(texto) {
    return String(texto || '').toLowerCase()
        .replace(/[áàä]/g, 'a').replace(/[éèë]/g, 'e').replace(/[íìï]/g, 'i')
        .replace(/[óòö]/g, 'o').replace(/[úùü]/g, 'u').trim();
}

module.exports = {
    DIAS_PAPELERA, hashDeArchivo, fechaDeHoy, destinoLibre,
    ejecutar, deshacer, ultimoDiario, leerCabecera, buscarEnDiarios,
    carpetaPapelera, estadoPapelera, purgarPapelera, vaciarPapelera
};
