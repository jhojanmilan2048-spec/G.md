/**
 * Fachada de la Operadora: une intérprete + allowlist + recetas + bitácora
 * + tareas programadas con el chat. Es el espejo de orden/ordenador.js
 * para apps y ventanas.
 *
 * Las «manos» (io) se INYECTAN: main.js pasa win32 real + el área de
 * trabajo de Electron; las pruebas pasan stubs. Así el flujo completo se
 * prueba sin Windows.
 *
 * io = { listarVentanas(), abrirApp(app), cerrarVentana(c),
 *        moverVentana(c, rect), maximizarVentana(c), minimizarVentana(c),
 *        areaTrabajo() -> {x,y,ancho,alto} }
 */
'use strict';

const interprete = require('./interprete');
const allowlist = require('./allowlist');
const recetas = require('./recetas');
const propuestas = require('./propuestas');
const diario = require('./diario');
const programadas = require('./programadas');
const win32 = require('./win32');

/** Pasos esperando un sí/no/siempre/nunca. */
let pendiente = null;
/** Últimos pasos ejecutados con éxito (materia prima de «guarda esto como…»). */
let ultimaSecuencia = [];

/* ------------------------------------------------------------------ */
/* Ejecución de pasos                                                  */
/* ------------------------------------------------------------------ */

async function ejecutarPasos(dirDatos, pasos, io, ahoraMs, origen) {
    const hechos = [], fallidos = [];
    for (const paso of pasos) {
        let r = { ok: false };
        switch (paso.tipo) {
            case 'ABRIR': r = await io.abrirApp(paso.app); break;
            case 'CERRAR': r = await io.cerrarVentana(paso.objetivo); break;
            case 'MOVER': {
                const rect = win32.rectParaDisposicion(paso.disposicion, io.areaTrabajo());
                r = rect ? await io.moverVentana(paso.objetivo, rect) : { ok: false };
                break;
            }
            case 'MAXIMIZAR': r = await io.maximizarVentana(paso.objetivo); break;
            case 'MINIMIZAR': r = await io.minimizarVentana(paso.objetivo); break;
            case 'TECLEAR': r = io.manos ? await io.manos.escribir(paso.texto) : { ok: false, detalle: 'sin manos' }; break;
            case 'PULSAR': r = io.manos ? await io.manos.tecla(paso.combo) : { ok: false, detalle: 'sin manos' }; break;
            case 'SCROLL': r = io.manos ? await io.manos.scroll(0.5, 0.5, paso.direccion, 4) : { ok: false, detalle: 'sin manos' }; break;
            default: r = { ok: false };
        }
        if (r && r.ok) {
            hechos.push(paso);
            diario.apuntar(dirDatos, paso.tipo, paso.app || paso.objetivo || paso.texto || paso.combo || paso.direccion,
                (paso.disposicion || (r.detalle || '')) + (origen ? ' [' + origen + ']' : ''), ahoraMs);
        } else {
            fallidos.push({ paso, detalle: (r && r.detalle) || '' });
        }
    }
    if (hechos.length) ultimaSecuencia = pasos.slice();
    // P13: solo las órdenes del CHAT (sin origen) se observan para proponer
    // receta; las recetas ya guardadas y las tareas programadas no cuentan.
    let propuesta = null;
    if (hechos.length && !origen) propuesta = propuestas.observar(dirDatos, pasos, ahoraMs);
    return { hechos, fallidos, propuesta };
}

function textoResultado(resultado) {
    const partes = [];
    if (resultado.hechos.length) {
        partes.push('Listo: ' + resultado.hechos.map(interprete.describirHecho).join(', ') + '.');
    }
    for (const f of resultado.fallidos) {
        partes.push('No pude ' + interprete.describirPasoInfinitivo(f.paso) +
            (f.detalle ? ': ' + f.detalle : ' (¿la ventana existe? pídeme «qué ventanas hay»).'));
    }
    if (!partes.length) partes.push('No pude hacer nada de eso.');
    if (resultado.propuesta) partes.push(resultado.propuesta);
    return partes.join(' ');
}

/** ¿Qué pide la allowlist para estos pasos? 'nunca' > 'preguntar' > 'siempre'. */
function veredictoPara(dirDatos, pasos) {
    let resultado = 'siempre';
    for (const paso of pasos) {
        const clase = interprete.claseDe(paso);
        const v = clase ? allowlist.decidir(dirDatos, clase) : 'preguntar';
        if (v === 'nunca') return 'nunca';
        if (v === 'preguntar') resultado = 'preguntar';
    }
    return resultado;
}

function clasesDe(pasos) {
    return [...new Set(pasos.map(interprete.claseDe).filter(Boolean))];
}

/* ------------------------------------------------------------------ */
/* Chat                                                                */
/* ------------------------------------------------------------------ */

/**
 * Procesa un mensaje del chat. null = no es asunto de la Operadora.
 * @returns {Promise<string|null>}
 */
async function procesarMensaje(dirDatos, config, texto, ahoraMs, io) {
    // 1) Tareas programadas («cada noche a las 10 …», listar, cancelar).
    const tarea = programadas.parsear(texto);
    if (tarea) {
        const id = programadas.agregar(dirDatos, tarea, ahoraMs);
        return 'Agendado [' + id + ']: todos los días a las ' + tarea.descripcionHora +
               ' haré «' + tarea.orden + '». Corre sola aunque no estés; «¿qué tareas tienes?» las lista.';
    }
    {
        const t = interprete.normalizar(texto);
        if (/^que tareas( programadas)? (tienes|hay)$/.test(t) || /^lista (las )?tareas( programadas)?$/.test(t)) {
            return programadas.describir(dirDatos);
        }
        const m = /^cancela (?:la )?tarea\s+(.+)$/.exec(t);
        if (m) {
            const n = programadas.cancelar(dirDatos, m[1]);
            return n ? 'Cancelada(s) ' + n + ' tarea(s).' : 'No encontré esa tarea; «¿qué tareas tienes?» te muestra la lista.';
        }
    }

    // 1.5) P13: respuesta a una propuesta de receta («guárdala» /
    // «no la guardes») — solo si hay una pendiente; si no, seguimos.
    {
        const resp = propuestas.responder(dirDatos, interprete.normalizar(texto), ahoraMs);
        if (resp !== null) return resp;
    }

    // 2) Órdenes de la Operadora.
    const orden = interprete.interpretar(texto, !!pendiente);
    if (!orden) return null;

    switch (orden.tipo) {
        case 'CONFIRMAR': {
            const p = pendiente; pendiente = null;
            if (p.mision) return io.lanzarMision(p.mision);
            return textoResultado(await ejecutarPasos(dirDatos, p.pasos, io, ahoraMs));
        }
        case 'SIEMPRE': {
            const p = pendiente; pendiente = null;
            if (p.mision) {
                allowlist.registrar(dirDatos, 'MISION', 'siempre');
                return io.lanzarMision(p.mision);
            }
            for (const clase of clasesDe(p.pasos)) allowlist.registrar(dirDatos, clase, 'siempre');
            const r = await ejecutarPasos(dirDatos, p.pasos, io, ahoraMs);
            return textoResultado(r) + ' Y anotado: ' +
                   clasesDe(p.pasos).map((c) => allowlist.CLASES[c]).join(' y ') +
                   ' ya no necesita confirmación.';
        }
        case 'NUNCA': {
            const p = pendiente; pendiente = null;
            const clases = p.mision ? ['MISION'] : clasesDe(p.pasos);
            for (const clase of clases) allowlist.registrar(dirDatos, clase, 'nunca');
            return 'Entendido: ' + clases.map((c) => allowlist.CLASES[c]).join(' y ') +
                   ' queda BLOQUEADO. «¿Qué permisos tienes?» lo revisa.';
        }
        case 'CANCELAR':
            pendiente = null;
            return 'Como digas, no toco nada.';

        case 'LISTAR_VENTANAS': {
            const ventanas = await io.listarVentanas();
            if (ventanas === null) return 'No pude mirar las ventanas (¿PowerShell disponible?).';
            if (!ventanas.length) return 'No veo ninguna ventana abierta.';
            return 'Ventanas abiertas:\n' + ventanas.slice(0, 15).map((v) =>
                '• ' + v.titulo + ' (' + v.proceso + ')').join('\n');
        }

        case 'BITACORA':
            return diario.relatar(dirDatos, ahoraMs);

        case 'PERMISOS':
            return allowlist.describir(dirDatos);

        case 'GUARDAR_RECETA': {
            if (!ultimaSecuencia.length) {
                return 'Aún no he ejecutado ningún flujo que pueda guardar. Haz los pasos primero ' +
                       '(«abre spotify y ponlo a la derecha») y luego dime «guarda esto como …».';
            }
            const r = recetas.guardar(dirDatos, orden.nombre, ultimaSecuencia, ahoraMs);
            if (!r.ok) return 'No pude guardar la receta: ' + r.motivo + '.';
            return 'Receta «' + r.receta.nombre + '» guardada con ' + r.receta.pasos.length +
                   ' paso(s): ' + r.receta.pasos.map(interprete.describirPaso).join(', ') +
                   '. Está EN CUARENTENA: dime «aprueba la receta ' + r.receta.nombre + '» y queda lista.';
        }

        case 'APROBAR_RECETA': {
            const receta = recetas.aprobar(dirDatos, orden.nombre);
            if (!receta) return 'No tengo ninguna receta llamada «' + orden.nombre + '».';
            return 'Receta «' + receta.nombre + '» aprobada. «Haz la receta ' + receta.nombre +
                   '» la ejecuta cuando quieras.';
        }

        case 'LISTAR_RECETAS': {
            const lista = recetas.listar(dirDatos);
            if (!lista.length) return 'No tengo recetas todavía. Ejecuta un flujo y dime «guarda esto como …».';
            return 'Mis recetas:\n' + lista.map((r) =>
                '• ' + r.nombre + ' (' + r.pasos.length + ' pasos' +
                (r.estado === 'cuarentena' ? ', EN CUARENTENA' : '') + ')').join('\n');
        }

        case 'EJECUTAR_RECETA': {
            const receta = recetas.obtener(dirDatos, orden.nombre);
            if (!receta) return 'No tengo ninguna receta llamada «' + orden.nombre + '».';
            if (receta.estado === 'cuarentena') {
                return 'La receta «' + receta.nombre + '» sigue en cuarentena. ' +
                       '«Aprueba la receta ' + receta.nombre + '» primero.';
            }
            if (allowlist.decidir(dirDatos, 'RECETA') === 'nunca') {
                return 'Tengo bloqueado ejecutar recetas («¿qué permisos tienes?» lo muestra).';
            }
            // Receta de VISIÓN (aprendida en una misión): la repite el piloto.
            // Puede mezclar ABRIR determinista con pasos VISION_*.
            if (receta.pasos.some((p) => String(p.tipo).startsWith('VISION'))) {
                if (!io.ejecutarRecetaVision) return 'Las recetas de visión necesitan los ojos activos.';
                return io.ejecutarRecetaVision(receta);
            }
            const r = await ejecutarPasos(dirDatos, receta.pasos, io, ahoraMs, 'receta ' + receta.id);
            diario.apuntar(dirDatos, 'RECETA', receta.nombre, r.hechos.length + '/' + receta.pasos.length + ' pasos', ahoraMs);
            return textoResultado(r);
        }

        case 'MISION': {
            if (!io.lanzarMision) return 'Los ojos aún no están conectados en esta instalación.';
            const veredictoM = allowlist.decidir(dirDatos, 'MISION');
            if (veredictoM === 'nunca') {
                return 'Las misiones con ojos están BLOQUEADAS por tu orden («¿qué permisos tienes?»).';
            }
            if (veredictoM === 'siempre') return io.lanzarMision(orden.objetivo);
            pendiente = { pasos: [], mision: orden.objetivo };
            return 'Misión con ojos: «' + orden.objetivo + '» — voy a MIRAR tu pantalla (análisis local), ' +
                   'decidir con Groq y usar mouse y teclado de verdad, máximo ' +
                   '20 turnos. ¿Procedo? («sí» / «no» / «siempre» / «nunca»). «Detente» la frena en cualquier momento.';
        }

        case 'DETENER_MISION': {
            if (!io.detenerMision) return null;
            return io.detenerMision()
                ? 'Frenando la misión… no toco nada más.'
                : null; // no hay misión: el mensaje sigue su camino (quizá es otra charla)
        }

        default: {
            // Acción simple o secuencia → allowlist decide si pregunta.
            const pasos = orden.tipo === 'SECUENCIA' ? orden.pasos : [orden];
            const veredicto = veredictoPara(dirDatos, pasos);
            if (veredicto === 'nunca') {
                return 'Eso lo tengo BLOQUEADO por tu orden («nunca»). ' +
                       '«¿Qué permisos tienes?» lo muestra.';
            }
            if (veredicto === 'siempre') {
                return textoResultado(await ejecutarPasos(dirDatos, pasos, io, ahoraMs));
            }
            pendiente = { pasos };
            return 'Puedo hacerlo: ' + pasos.map(interprete.describirPaso).join(', y ') +
                   '. ¿Procedo? («sí» / «no» / «siempre» para no volver a preguntar / «nunca» para bloquearlo)';
        }
    }
}

/**
 * Ejecuta una orden programada con contexto fresco (sin confirmaciones:
 * el consentimiento se dio al agendarla). La usa el reloj de main.js.
 */
async function ejecutarProgramada(dirDatos, config, orden, ahoraMs, io) {
    const interpretada = interprete.interpretar(orden, false);
    if (!interpretada) return null;
    const pasos = interpretada.tipo === 'SECUENCIA' ? interpretada.pasos : [interpretada];
    const r = await ejecutarPasos(dirDatos, pasos, io, ahoraMs, 'tarea');
    diario.apuntar(dirDatos, 'TAREA', orden, r.hechos.length + '/' + pasos.length + ' pasos', ahoraMs);
    return textoResultado(r);
}

/**
 * Registra una secuencia ejecutada FUERA de este módulo (p. ej. la traza
 * de una misión con ojos) para que «guarda esto como …» también la vea.
 */
function registrarSecuencia(pasos) {
    if (Array.isArray(pasos) && pasos.length) ultimaSecuencia = pasos.slice();
}

/** Solo para pruebas. */
function _reiniciar() { pendiente = null; ultimaSecuencia = []; }

module.exports = { procesarMensaje, ejecutarProgramada, registrarSecuencia, _reiniciar };
