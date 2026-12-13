/**
 * Orquestador del Ordenador de PC: une escáner + planificador + ejecutor
 * con las órdenes del chat. Es la fachada que usa main.js.
 *
 * Niveles de autonomía (config.autonomia):
 *   'sugerir'    → solo muestra el plan, no toca nada.
 *   'confirmar'  → muestra el plan y espera un «sí» (por defecto).
 *   'automatico' → ejecuta de frente y cuenta el resultado.
 *
 * Zonas por defecto: Descargas y Escritorio del usuario (el primer nivel).
 * Documentos se puede añadir desde config.json (carpetasOrden).
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const escaner = require('./escaner');
const planificador = require('./planificador');
const ejecutor = require('./ejecutor');
const politica = require('./politica');

/** Plan aprobable en memoria (vive hasta que se confirme, cancele o reemplace). */
let planPendiente = null;

/** Zonas a ordenar: las de la config o las de defecto del perfil del usuario. */
function zonasDeOrden(config) {
    const propias = (config && config.carpetasOrden) || [];
    if (propias.length) return propias;
    const casa = os.homedir();
    return [path.join(casa, 'Downloads'), path.join(casa, 'Desktop')];
}

/** Raíz donde cuelgan Marionett/Ordenado y Marionett/Papelera. */
function raizDestino() {
    return escaner.conBarras(os.homedir());
}

/**
 * ¿La orden trae un objetivo explícito? («ordena el disco D», «ordena la
 * carpeta D:\Clips»). Devuelve { zonas, raiz } o null para las zonas de
 * siempre. La raíz de destino vive EN EL MISMO DISCO que lo ordenado:
 * jamás se arrastran gigas de D: hacia un C: que anda ahogado.
 */
function zonaObjetivo(texto) {
    const crudo = String(texto || '');
    const ruta = /([a-zA-Z]):[\\/]([^\s"'¿?¡!]+)/.exec(crudo);
    if (ruta) {
        const letra = ruta[1].toUpperCase();
        const carpeta = letra + ':/' + ruta[2].split(/[\\/]/).filter(Boolean).join('/').replace(/[.,;]+$/, '');
        return { zonas: [carpeta], raiz: letra === 'C' ? raizDestino() : letra + ':' };
    }
    const disco = /\b(?:disco|unidad)\s+([a-zA-Z])\b/.exec(crudo.toLowerCase());
    if (disco) {
        const letra = disco[1].toUpperCase();
        return { zonas: [letra + ':/'], raiz: letra === 'C' ? raizDestino() : letra + ':' };
    }
    return null;
}

/** Raíces que pueden tener Marionett/Papelera (la de casa y la de D:). */
function raicesDePapelera() {
    const raices = [raizDestino()];
    try {
        if (fs.existsSync('D:/Marionett')) raices.push('D:');
    } catch (_e) { /* sin D: no pasa nada */ }
    return raices;
}

/**
 * Procesa un mensaje del chat. Devuelve null si NO es asunto del Ordenador
 * (y entonces el mensaje sigue su camino normal hacia Groq), o un texto de
 * respuesta listo para la burbuja.
 */
function procesarMensaje(dirDatos, config, texto, ahoraMs) {
    // ¿Es una pregunta de ubicación? («¿dónde pusiste el informe?»)
    const consulta = politica.consultaUbicacion(texto);
    if (consulta) {
        const hallados = ejecutor.buscarEnDiarios(dirDatos, consulta);
        if (!hallados.length) {
            return 'No tengo anotado ningún archivo que suene a «' + consulta +
                   '». Solo recuerdo lo que yo misma ordené.';
        }
        const lineas = hallados.map((h) => '• ' + h.nombre + ' → ' +
            h.destino.split('/').join('\\') +
            (h.tipo !== 'MOVER' ? '  (en papelera)' : ''));
        return (hallados.length === 1 ? 'Lo tengo: lo puse en:\n' : 'Encontré esto en mi diario:\n') +
               lineas.join('\n');
    }

    const orden = politica.interpretar(texto, !!planPendiente);
    if (!orden) return null;
    const O = politica.ORDEN;

    switch (orden) {
        case O.ORDENAR: {
            const objetivo = zonaObjetivo(texto);
            const zonas = objetivo ? objetivo.zonas : zonasDeOrden(config);
            const raiz = objetivo ? objetivo.raiz : raizDestino();
            const archivos = escaner.escanear(zonas, ahoraMs);
            const papeleraDelDia = raiz + '/Marionett/Papelera/' + ejecutor.fechaDeHoy(ahoraMs);
            const plan = planificador.construir(
                archivos, raiz, papeleraDelDia, ahoraMs,
                (a) => ejecutor.hashDeArchivo(a.ruta.split('/').join(path.sep)),
                (a) => ejecutor.leerCabecera(a.ruta.split('/').join(path.sep))
            );
            if (!plan.acciones.length) return planificador.resumen(plan);
            if ((config.autonomia || 'confirmar') === 'automatico') {
                const resultado = ejecutor.ejecutar(dirDatos, plan, ahoraMs);
                return 'Listo: ' + planificador.resumen(plan) +
                       '. Ejecuté ' + resultado.hechas + ' acciones' +
                       (resultado.fallidas ? ' (' + resultado.fallidas + ' no se pudieron)' : '') +
                       '. Si algo no te gusta: «deshaz el orden».';
            }
            planPendiente = plan;
            return 'Esto es lo que haría: ' + planificador.resumen(plan) +
                   '. ¿Procedo? Dime «sí» para ejecutarlo o «no» para dejarlo así.';
        }

        case O.CONFIRMAR: {
            const plan = planPendiente;
            planPendiente = null;
            const resultado = ejecutor.ejecutar(dirDatos, plan, ahoraMs);
            return 'Hecho: ' + resultado.hechas + ' acciones ejecutadas' +
                   (resultado.fallidas ? ' (' + resultado.fallidas + ' no se pudieron)' : '') +
                   '. Todo quedó anotado en mi diario: «deshaz el orden» lo revierte.';
        }

        case O.CANCELAR:
            planPendiente = null;
            return 'Como digas, no toco nada. El plan queda descartado.';

        case O.DESHACER: {
            const resultado = ejecutor.deshacer(dirDatos);
            if (!resultado) return 'No tengo ningún orden reciente que deshacer.';
            return 'Deshecho: devolví ' + resultado.devueltos + ' archivos a su lugar' +
                   (resultado.fallidos ? ' (' + resultado.fallidos + ' no se pudieron)' : '') + '.';
        }

        case O.VACIAR_PAPELERA: {
            const estado = { archivos: 0, bytes: 0 };
            for (const raiz of raicesDePapelera()) {
                const e = ejecutor.vaciarPapelera(raiz);
                estado.archivos += e.archivos; estado.bytes += e.bytes;
            }
            if (!estado.archivos) return 'La papelera ya estaba vacía.';
            return 'Papelera vaciada: ' + estado.archivos + ' archivos (' +
                   Math.floor(estado.bytes / (1024 * 1024)) + ' MB) eliminados definitivamente.';
        }

        case O.ESTADO: {
            const estado = { archivos: 0, bytes: 0, dias: 0 };
            for (const raiz of raicesDePapelera()) {
                const e = ejecutor.estadoPapelera(raiz);
                estado.archivos += e.archivos; estado.bytes += e.bytes; estado.dias += e.dias;
            }
            if (!estado.archivos) return 'La papelera de Marionett está vacía.';
            return 'En la papelera hay ' + estado.archivos + ' archivos (' +
                   Math.floor(estado.bytes / (1024 * 1024)) + ' MB) en ' + estado.dias +
                   ' tanda(s). Lo que cumpla ' + ejecutor.DIAS_PAPELERA +
                   ' días se elimina solo; «vacía la papelera» lo adelanta.';
        }

        default:
            return null;
    }
}

/** Mantenimiento al arrancar la app: purga papeleras vencidas (30 días) en TODAS las raíces. */
function mantenimientoDeArranque(ahoraMs) {
    let purgadas = 0;
    for (const raiz of raicesDePapelera()) purgadas += ejecutor.purgarPapelera(raiz, ahoraMs);
    return purgadas;
}

/** Solo para pruebas: resetear el plan pendiente. */
function _reiniciar() { planPendiente = null; }

module.exports = { procesarMensaje, mantenimientoDeArranque, zonasDeOrden, raizDestino, zonaObjetivo, raicesDePapelera, _reiniciar };
