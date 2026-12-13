/**
 * El MAYORDOMO de Marionett: enciende, vigila y apaga sus propios
 * servidores locales — oído (whisper, 8777), ojos (OmniParser, 8765)
 * y cerebro (Ollama, 11434) — para que el usuario NUNCA tenga que
 * abrir una consola. La consola queda solo para instalar (una vez).
 *
 * Reglas de la casa:
 *  - Si el servicio ya está vivo (lo arrancó el usuario a mano, o quedó
 *    de una sesión anterior), NO se toca: se usa tal cual.
 *  - Si está instalado pero muerto, se arranca OCULTO (sin ventana) y
 *    se espera a que su /salud responda (los modelos tardan en cargar).
 *  - Si se muere solo, se reintenta hasta 3 veces por hora y se avisa.
 *  - Al cerrar Marionett, se apagan SOLO los procesos que ella arrancó.
 *  - Todo lo que el servidor escupe va a un registro en disco
 *    (<dirDatos>/registros/<servicio>.log) para diagnosticar sin vudú.
 *
 * Cero require('electron'): todo inyectable, todo testeable con node --test.
 */
'use strict';

const { spawn } = require('child_process');
const clienteOllama = require('./ollama');
const oidocpp = require('./voz/oidocpp');
const fs = require('fs');
const path = require('path');

/** Máximos del vigía de reinicios. */
const MAX_REINICIOS_POR_HORA = 3;

/** Ruta del python del venv según plataforma (tests corren en Linux). */
function pythonDeVenv(carpeta) {
    return process.platform === 'win32'
        ? path.join(carpeta, 'venv', 'Scripts', 'python.exe')
        : path.join(carpeta, 'venv', 'bin', 'python');
}

/**
 * Definiciones por defecto de los tres servicios. `raiz` es la carpeta
 * de la app (donde viven voz/ y vision/). Cada una dice: cómo saber si
 * está instalada, cómo arrancarla y cómo preguntarle si está viva.
 */
function definicionesPorDefecto(raiz, config) {
    const cfg = config || {};
    // E6e: el oído tiene DOS motores. 'cpp' = oido.exe (whisper.cpp
    // oficial, sin Python); 'python' = el clásico faster-whisper en venv.
    const oidoCpp = cfg.oidoMotor === 'cpp';
    return {
        voz: oidoCpp ? {
            titulo: 'mi oído nuevo (oido.exe, whisper.cpp)',
            instalado: () => !!cfg.oidoExe && fs.existsSync(cfg.oidoExe),
            comando: () => ({
                exe: cfg.oidoExe,
                args: oidocpp.argsServidor(cfg),
                cwd: path.dirname(cfg.oidoExe)
            }),
            // whisper-server no tiene /salud: si el puerto CONTESTA
            // (aunque sea 404), está vivo.
            urlSalud: 'http://127.0.0.1:' + (cfg.vozPuerto || 8777) + '/',
            vivoConCualquierRespuesta: true,
            esperaMaxMs: 60000,   // cargar el ggml es rápido comparado con torch
            comoInstalar: 'decirme «instala mi oído nuevo» (lo bajo yo, nada que compilar)'
        } : {
            titulo: 'mi oído (whisper local)',
            instalado: () => fs.existsSync(pythonDeVenv(path.join(raiz, 'voz'))),
            comando: () => ({
                exe: pythonDeVenv(path.join(raiz, 'voz')),
                args: ['-u', path.join(raiz, 'voz', 'servidor_voz.py'), String(cfg.vozPuerto || 8777)],
                cwd: path.join(raiz, 'voz')
            }),
            urlSalud: 'http://127.0.0.1:' + (cfg.vozPuerto || 8777) + '/salud',
            esperaMaxMs: 90000,   // cargar whisper puede tomar su rato
            comoInstalar: 'voz\\instalar_voz.ps1 (una sola vez)'
        },
        vision: {
            titulo: 'mis ojos (OmniParser local)',
            instalado: () => fs.existsSync(pythonDeVenv(path.join(raiz, 'vision'))),
            comando: () => ({
                exe: pythonDeVenv(path.join(raiz, 'vision')),
                args: ['-u', path.join(raiz, 'vision', 'servidor_vision.py'), String(cfg.visionPuerto || 8765)],
                cwd: path.join(raiz, 'vision')
            }),
            urlSalud: 'http://127.0.0.1:' + (cfg.visionPuerto || 8765) + '/salud',
            esperaMaxMs: 180000,  // YOLO + Florence tardan aún más
            comoInstalar: 'vision\\instalar_vision.ps1 (una sola vez)'
        },
        ollama: {
            titulo: 'mi cerebro local (Ollama)',
            // Ollama se instala solo y vive en el PATH; «instalado» = existe el comando.
            instalado: () => true,
            comando: () => {
                // Si la app de Ollama usaba OTRA carpeta de modelos (su
                // «Model location» pisa a OLLAMA_MODELS — issue #17867),
                // nuestro serve debe nacer mirando ESA misma carpeta:
                // la leemos de su server.log o del disco con manifests.
                const env = { ...process.env };
                // Prioridad: la bodega RECORDADA (hallada por el rastreador
                // y guardada en config) > server.log > disco con manifests.
                const delLog = clienteOllama.dirModelosSegunLog();
                const conModelos = clienteOllama.modelosEnDisco(undefined, cfg).find((d) => d.modelos.length);
                const dir = cfg.ollamaDirModelos || delLog || (conModelos && conModelos.dir);
                if (dir) env.OLLAMA_MODELS = dir;
                // El puerto de la config manda: si Marionett se mudó a su
                // puerto propio (p. ej. 11500 porque la app de Ollama acapara
                // el 11434 mirando la carpeta equivocada), el serve nace AHÍ.
                // Cero guerras de taskkill: cada quien su puerto.
                env.OLLAMA_HOST = '127.0.0.1:' + (cfg.ollamaPuerto || 11434);
                return { exe: 'ollama', args: ['serve'], cwd: raiz, env };
            },
            urlSalud: 'http://127.0.0.1:' + (cfg.ollamaPuerto || 11434) + '/api/tags',
            esperaMaxMs: 20000,
            comoInstalar: 'instalar Ollama desde ollama.com (una sola vez)'
        }
    };
}

/** ¿Responde el /salud de esa URL? (timeout corto: es local).
 *  aceptarCualquier: para servidores sin /salud (oido.exe), donde
 *  CUALQUIER respuesta HTTP —hasta un 404— prueba que está vivo. */
async function estaVivo(url, fetchImpl, aceptarCualquier) {
    const hacerFetch = fetchImpl || fetch;
    try {
        const r = await hacerFetch(url, { signal: AbortSignal.timeout(2500) });
        return aceptarCualquier ? true : r.ok;
    } catch {
        return false;
    }
}

/**
 * Crea el mayordomo. Opciones:
 *  - raiz: carpeta de la app (con voz/ y vision/).
 *  - dirDatos: carpeta de datos (para registros/).
 *  - leerConfig: () => config actual.
 *  - avisar: (texto) => void — burbuja espontánea al usuario.
 *  - definiciones: override completo para pruebas (opcional).
 *  - fetchImpl / ahora: inyectables para pruebas.
 */
function crearMayordomo(opciones) {
    const o = opciones || {};
    const avisar = o.avisar || (() => {});
    const ahora = o.ahora || (() => Date.now());
    const leerConfig = o.leerConfig || (() => ({}));
    const defs = () => o.definiciones || definicionesPorDefecto(o.raiz, leerConfig());

    /** nombre → { proc, reinicios: [ms...], apagandonos } */
    const vivos = new Map();
    let cerrando = false;

    function rutaRegistro(nombre) {
        const dir = path.join(o.dirDatos || o.raiz || '.', 'registros');
        fs.mkdirSync(dir, { recursive: true });
        return path.join(dir, nombre + '.log');
    }

    /** Arranca el proceso oculto, con registro en disco. */
    function lanzar(nombre, def) {
        const log = fs.openSync(rutaRegistro(nombre), 'a');
        fs.writeSync(log, '\n--- mayordomo: arranque ' + new Date(ahora()).toISOString() + ' ---\n');
        const c = def.comando();
        const proc = spawn(c.exe, c.args, {
            cwd: c.cwd,
            env: c.env || process.env,
            windowsHide: true,
            detached: false,
            stdio: ['ignore', log, log]
        });
        const ficha = vivos.get(nombre) || { reinicios: [] };
        ficha.proc = proc;
        vivos.set(nombre, ficha);
        proc.on('error', () => { /* exe inexistente: lo pilla la espera de salud */ });
        proc.on('exit', (codigo) => {
            try { fs.closeSync(log); } catch { /* ya cerrado */ }
            if (cerrando || ficha.apagandonos) return;
            // Muerte inesperada: reintentar con mesura y avisar.
            const hace1h = ahora() - 3600000;
            ficha.reinicios = ficha.reinicios.filter((t) => t > hace1h);
            if (ficha.reinicios.length >= MAX_REINICIOS_POR_HORA) {
                avisar('Se me murió ' + def.titulo + ' ' + MAX_REINICIOS_POR_HORA +
                    ' veces en una hora (código ' + codigo + '). Me rindo por ahora; ' +
                    'el detalle está en registros\\' + nombre + '.log.');
                return;
            }
            ficha.reinicios.push(ahora());
            avisar('Se me cayó ' + def.titulo + ' (código ' + codigo + '); lo reenciendo yo misma…');
            setTimeout(() => { if (!cerrando) lanzar(nombre, def); }, 3000);
        });
        return proc;
    }

    /** Espera a que /salud responda, sondeando cada 700 ms. */
    async function esperarSalud(def) {
        const limite = ahora() + def.esperaMaxMs;
        while (ahora() < limite) {
            if (await estaVivo(def.urlSalud, o.fetchImpl, def.vivoConCualquierRespuesta)) return true;
            await new Promise((r) => setTimeout(r, o.sondeoMs || 700));
        }
        return false;
    }

    /**
     * Garantiza que el servicio esté vivo. Devuelve:
     *  'ya' (ya respondía) | 'arrancado' (lo encendí yo) |
     *  'falta' (no está instalado) | 'fallo' (no levantó a tiempo).
     */
    async function asegurar(nombre) {
        const def = defs()[nombre];
        if (!def) return 'falta';
        if (await estaVivo(def.urlSalud, o.fetchImpl, def.vivoConCualquierRespuesta)) return 'ya';
        if (!def.instalado()) return 'falta';
        const ficha = vivos.get(nombre);
        // Si ya hay un proceso nuestro vivo pero aún cargando, solo esperar.
        if (!(ficha && ficha.proc && ficha.proc.exitCode === null)) lanzar(nombre, def);
        return (await esperarSalud(def)) ? 'arrancado' : 'fallo';
    }

    /** Texto listo para chat si asegurar() no dejó el servicio vivo. */
    function explicar(nombre, resultado) {
        const def = defs()[nombre] || { titulo: nombre, comoInstalar: '?' };
        if (resultado === 'falta') {
            return 'Todavía no está instalado en esta PC: ' + def.titulo + '. ' +
                   'Instálalo con ' + def.comoInstalar + ' y de ahí me encargo yo: ' +
                   'nunca más tendrás que abrir una consola para encenderlo.';
        }
        return 'Intenté encender ' + def.titulo + ' yo misma y no levantó a tiempo. ' +
               'El porqué exacto quedó en registros\\' + nombre + '.log (dentro de mi carpeta de datos).';
    }

    /**
     * Al abrir la app: enciende en SEGUNDO PLANO todo lo instalado que toque
     * (ojos siempre que estén instalados; oído solo si vozActiva; cerebro
     * local solo si el motor es ollama). No bloquea el arranque.
     */
    function arrancarInstalados() {
        const cfg = leerConfig();
        const tareas = [];
        const d = defs();
        if (d.vision && d.vision.instalado()) tareas.push('vision');
        if (d.voz && d.voz.instalado() && cfg.vozActiva) tareas.push('voz');
        if ((cfg.motor || 'groq') === 'ollama') tareas.push('ollama');
        for (const nombre of tareas) {
            asegurar(nombre).then((r) => {
                if (r === 'arrancado') avisar('Encendí ' + d[nombre].titulo + ' yo solita. En marcha.');
                else if (r === 'fallo') avisar(explicar(nombre, r));
                // 'ya' y 'falta' en silencio: ni ruido ni regaños al arrancar.
            }).catch(() => {});
        }
        return tareas;
    }

    /** Estado humano de los tres servicios (para «¿cómo están tus servicios?»). */
    async function estado() {
        const d = defs();
        const lineas = [];
        for (const nombre of Object.keys(d)) {
            const def = d[nombre];
            const vivo = await estaVivo(def.urlSalud, o.fetchImpl, def.vivoConCualquierRespuesta);
            const mio = vivos.get(nombre);
            lineas.push('• ' + def.titulo + ': ' + (vivo
                ? 'VIVO' + (mio && mio.proc && mio.proc.exitCode === null ? ' (lo enciendo yo)' : ' (externo)')
                : (def.instalado() ? 'apagado — lo enciendo cuando haga falta' : 'sin instalar (' + def.comoInstalar + ')')));
        }
        return lineas.join('\n');
    }

    /**
     * Reinicia un servicio A PROPÓSITO (p. ej. Ollama tras descubrir la
     * bodega de modelos correcta): mata el proceso propio sin que el
     * vigía lo confunda con una caída, espera y vuelve a asegurar.
     */
    async function reiniciar(nombre) {
        const ficha = vivos.get(nombre);
        if (ficha && ficha.proc && ficha.proc.exitCode === null) {
            ficha.apagandonos = true;
            try { ficha.proc.kill(); } catch { /* ya muerto */ }
        }
        vivos.delete(nombre);
        await new Promise((r) => setTimeout(r, 1200));
        return asegurar(nombre);
    }

    /** Apaga SOLO lo que el mayordomo encendió. Idempotente. */
    function detenerTodo() {
        cerrando = true;
        for (const [, ficha] of vivos) {
            if (ficha.proc && ficha.proc.exitCode === null) {
                ficha.apagandonos = true;
                try { ficha.proc.kill(); } catch { /* ya muerto */ }
            }
        }
        vivos.clear();
    }

    return { asegurar, explicar, arrancarInstalados, estado, detenerTodo, reiniciar };
}

/** ¿El texto pregunta por los servicios? («¿cómo están tus servicios?») */
function interpretarOrdenServicios(textoNormalizado) {
    const t = textoNormalizado;
    if (/^(como estan|cual es el estado de|estado de) (tus|los|mis) (servicios|servidores|motores internos)\??$/.test(t)) return 'estado';
    if (/^(enciende|arranca|levanta|prende) (tus|los) (servicios|servidores)$/.test(t)) return 'encender';
    return null;
}

module.exports = {
    crearMayordomo, definicionesPorDefecto, pythonDeVenv, estaVivo,
    interpretarOrdenServicios, MAX_REINICIOS_POR_HORA
};
