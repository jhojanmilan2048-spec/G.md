/**
 * E6b-2 — EL EQUIPO DE LA PROGRAMADORA (el diagrama del usuario, 2026-11-21):
 *
 *   ORQUESTADOR (este módulo, Node — Marionett ya era el director)
 *     ├─ PLANIFICADORA  (cerebro barato: descompone en tareas + criterios)
 *     ├─ ARQUITECTA     (cerebro barato: archivos previstos + decisiones)
 *     ├─ CODER          (cerebro POTENTE: escribe el proyecto completo)
 *     ├─ EXECUTOR       (taller-jaula: node/python, stdout/stderr/código)
 *     ├─ DOCTORA        (cerebro POTENTE: diagnostica el error y parcha;
 *     │                  si el error se REPITE, cambia de enfoque)
 *     ├─ REVISORA       (cerebro barato: calidad y seguridad; una ronda
 *     │                  de correcciones máximo — sin perfeccionismo)
 *     ├─ MEMORIA DE ERRORES (lecciones persistentes entre encargos)
 *     └─ BITÁCORA       (_bitacora.md en la jaula: el reasoning trace)
 *
 * Reparto acordado con el usuario: potente SOLO para Coder y Doctora
 * (≤ rondas llamadas potentes por encargo); los demás roles van con
 * Groq/Gemma. REGLA DE HIERRO: los agentes baratos son OPCIONALES —
 * si su cerebro calla o fabula, el encargo SIGUE (se confiesa y punto),
 * jamás muere por culpa de un rol de apoyo.
 */
'use strict';

const prog = require('./programadora');

/* ------------------------- encargos por rol ------------------------- */

const ENCARGO_PLANIFICADOR = [
    'Eres la Planificadora de un equipo que programa apps para Windows.',
    'Stack permitido: HTML/CSS/JS de navegador, node o python SOLO librerías estándar.',
    'Dado el pedido, respondes SOLO este JSON:',
    '{"tareas":["<3 a 7 pasos concretos>"],"criterios":["<2 a 5 criterios de aceptación medibles>"]}.',
    'Nada de texto fuera del JSON.'
].join(' ');

const ENCARGO_ARQUITECTO = [
    'Eres la Arquitecta del equipo. Decides la estructura técnica MÁS SIMPLE que cumpla:',
    'si alcanza con UN index.html autocontenido, eso (se abre con doble clic y',
    'localStorage guarda datos); node/python solo si hace falta de verdad. Respondes SOLO:',
    '{"archivos":[{"ruta":"<relativa>","proposito":"<1 línea>"}],"decisiones":["<1 a 5 decisiones clave>"]}.',
    'Nada de texto fuera del JSON.'
].join(' ');

const ENCARGO_DOCTOR = prog.ENCARGO_SISTEMA + ' AHORA ERES LA DOCTORA DEL EQUIPO: ' +
    'antes de corregir, diagnostica la CAUSA RAÍZ del error que te paso (no tapes síntomas). ' +
    'Si te digo que es el MISMO error de la ronda anterior, tu parche no funcionó: ' +
    'cambia de enfoque radicalmente (otra librería estándar, otra estructura, otro algoritmo).';

const ENCARGO_REVIEWER = [
    'Eres la Revisora de calidad y seguridad del equipo. Te paso el pedido, los criterios',
    'y el código. Apruebas si FUNCIONA y es razonable — nada de perfeccionismo.',
    'Rechaza solo por fallas reales: no cumple el pedido, pierde datos del usuario,',
    'bug evidente, o inseguridad (eval de entrada del usuario, rutas fuera del proyecto).',
    'Respondes SOLO: {"aprobado":true|false,"observaciones":["<máximo 3, concretas>"]}.',
    'Nada de texto fuera del JSON.'
].join(' ');

/* --------------------- parsers tolerantes por rol ------------------- */

function extraerJson(texto, validar) {
    for (const c of prog.candidatosJson(texto)) {
        let j;
        try { j = JSON.parse(c); } catch (_e) { continue; }
        const v = validar(j);
        if (v) return v;
    }
    return null;
}

function validarPlanTrabajo(j) {
    if (!j || !Array.isArray(j.tareas) || !j.tareas.length) return null;
    return {
        tareas: j.tareas.map(String).slice(0, 8),
        criterios: (Array.isArray(j.criterios) ? j.criterios : []).map(String).slice(0, 6)
    };
}

function validarArquitectura(j) {
    if (!j || !Array.isArray(j.archivos) || !j.archivos.length) return null;
    return {
        archivos: j.archivos.map((a) => ({ ruta: String((a && a.ruta) || ''), proposito: String((a && a.proposito) || '') })).slice(0, 20),
        decisiones: (Array.isArray(j.decisiones) ? j.decisiones : []).map(String).slice(0, 8)
    };
}

function validarVeredicto(j) {
    if (!j || typeof j.aprobado !== 'boolean') return null;
    return {
        aprobado: j.aprobado,
        observaciones: (Array.isArray(j.observaciones) ? j.observaciones : []).map(String).slice(0, 4)
    };
}

/* --------------------------- prompts -------------------------------- */

function textoLecciones(lecciones) {
    if (!lecciones || !lecciones.length) return '';
    return '\n\nLECCIONES DE ERRORES PASADOS de este equipo (NO los repitas):\n' +
        lecciones.slice(-5).map((l) => '- ' + String(l.error || '').slice(0, 160) +
            (l.cura ? ' → ' + String(l.cura).slice(0, 80) : '')).join('\n');
}

function promptCoder(pedido, planT, arq, lecciones) {
    let p = 'PEDIDO DEL USUARIO: ' + pedido;
    if (planT) {
        p += '\n\nPLAN DE LA PLANIFICADORA:\n' + planT.tareas.map((t, i) => (i + 1) + '. ' + t).join('\n');
        if (planT.criterios.length) p += '\nCRITERIOS DE ACEPTACIÓN:\n' + planT.criterios.map((c) => '- ' + c).join('\n');
    }
    if (arq) {
        p += '\n\nDISEÑO DE LA ARQUITECTA:\narchivos: ' +
            arq.archivos.map((a) => a.ruta + ' (' + a.proposito + ')').join('; ');
        if (arq.decisiones.length) p += '\ndecisiones: ' + arq.decisiones.join('; ');
    }
    p += textoLecciones(lecciones);
    return p + '\n\nResponde SOLO el JSON del proyecto completo.';
}

function promptDoctor(pedido, plan, resultado, repetido) {
    return prog.promptCorreccion(pedido, plan, resultado) +
        (repetido ? '\n\n¡ALERTA!: es el MISMO error que la ronda anterior — tu parche no sirvió. CAMBIA DE ENFOQUE radicalmente.' : '');
}

function promptRevision(pedido, plan, planT) {
    let codigo = '';
    for (const a of plan.archivos) {
        if (codigo.length > 5000) { codigo += '\n… (más archivos recortados)'; break; }
        codigo += '\n--- ' + a.ruta + ' ---\n' + a.contenido.slice(0, 2500);
    }
    return 'PEDIDO: ' + pedido +
        (planT && planT.criterios.length ? '\nCRITERIOS: ' + planT.criterios.join('; ') : '') +
        '\nEJECUCIÓN: ' + (plan.ejecutar ? 'pasó `' + plan.ejecutar + '` sin errores' : 'proyecto web (sin ejecución)') +
        '\n\nCÓDIGO:' + codigo + '\n\nResponde SOLO el JSON del veredicto.';
}

function promptArreglosRevision(pedido, observaciones) {
    return 'PEDIDO DEL USUARIO: ' + pedido +
        '\n\nTu proyecto FUNCIONA, pero la Revisora del equipo observó:\n' +
        observaciones.map((o) => '- ' + o).join('\n') +
        '\n\nCorrige SOLO eso y responde el JSON completo con TODOS los archivos que cambien (completos).';
}

/** Huella de un error para detectar bucles (números fuera: líneas cambian). */
function huellaDe(resultado) {
    return String((resultado && (resultado.stderr || resultado.stdout)) || '')
        .replace(/\d+/g, '#').replace(/\s+/g, ' ').trim().slice(0, 200);
}

/* ------------------------- el orquestador --------------------------- */

/**
 * io = { pensarPotente, pensarBarato, escribir, ejecutar, avisar,
 *        cargarMemoria?, guardarLeccion?, escribirBitacora? }
 * Devuelve {ok, texto, carpeta, rondas}.
 */
async function programarEnEquipo(pedido, io, opciones) {
    const rondasMax = (opciones && opciones.rondas) || prog.RONDAS_DEFECTO;
    const avisar = io.avisar || (() => {});
    const traza = ['# Bitácora del equipo', '', 'Pedido: ' + pedido, ''];
    const nota = (t) => traza.push('- ' + t);

    // PLANIFICADORA (barata, opcional)
    let planT = null;
    {
        const r = await io.pensarBarato(ENCARGO_PLANIFICADOR, 'PEDIDO DEL USUARIO: ' + pedido + '\nResponde SOLO el JSON.');
        if (r && r.ok) planT = extraerJson(r.texto, validarPlanTrabajo);
        if (planT) {
            avisar('Planificadora: ' + planT.tareas.length + ' tareas — ' + planT.tareas.join(' · ').slice(0, 220));
            nota('Planificadora: ' + planT.tareas.join(' | '));
        } else {
            avisar('La Planificadora (cerebro de apoyo) no dio un plan útil; el Coder va directo al código.');
            nota('Planificadora: sin plan (cerebro de apoyo mudo o inválido)');
        }
    }

    // ARQUITECTA (barata, opcional)
    let arq = null;
    {
        const r = await io.pensarBarato(ENCARGO_ARQUITECTO, 'PEDIDO: ' + pedido +
            (planT ? '\nTAREAS: ' + planT.tareas.join('; ') : '') + '\nResponde SOLO el JSON.');
        if (r && r.ok) arq = extraerJson(r.texto, validarArquitectura);
        if (arq) {
            avisar('Arquitecta: ' + arq.archivos.length + ' archivo(s) previstos (' + arq.archivos.map((a) => a.ruta).join(', ').slice(0, 180) + ')');
            nota('Arquitecta: ' + arq.archivos.map((a) => a.ruta).join(', ') + (arq.decisiones.length ? ' — ' + arq.decisiones.join('; ') : ''));
        } else {
            nota('Arquitecta: sin diseño (el Coder decide la estructura)');
        }
    }

    const lecciones = io.cargarMemoria ? io.cargarMemoria() : [];
    if (lecciones.length) nota('Memoria de errores: ' + lecciones.length + ' lección(es) cargadas');

    let sistema = prog.ENCARGO_SISTEMA;
    let prompt = promptCoder(pedido, planT, arq, lecciones);
    let rol = 'Coder';
    let plan = null, carpeta = null, ultimo = null;
    let yaRevisado = false, huellaPrevia = null, leccionPendiente = null;
    let resultado = null;

    for (let ronda = 1; ronda <= rondasMax; ronda++) {
        const r = await io.pensarPotente(sistema, prompt);
        if (!r.ok) {
            resultado = { ok: false, carpeta, rondas: ronda, texto: 'El equipo se quedó sin cerebro potente: ' + String(r.texto || '').slice(0, 160) };
            break;
        }
        const nuevo = prog.interpretarPlan(r.texto);
        if (!nuevo) {
            resultado = {
                ok: false, carpeta, rondas: ronda,
                texto: plan
                    ? 'La ' + rol + ' no devolvió una corrección válida; el código y su último error quedaron en ' + carpeta + '.'
                    : 'El Coder no devolvió un proyecto válido; reintenta o cambia de nube («usa coarena» / «usa sambanova»).'
            };
            break;
        }
        plan = nuevo;
        const esc = await io.escribir(plan.nombre, plan.archivos);
        if (!esc.ok) { resultado = { ok: false, carpeta, rondas: ronda, texto: 'No pude escribir en la jaula: ' + (esc.detalle || '') }; break; }
        carpeta = esc.carpeta;
        avisar(rol + ' (ronda ' + ronda + '/' + rondasMax + '): ' + plan.archivos.length + ' archivo(s) de «' + plan.nombre + '»' +
               (plan.ejecutar ? '; el Executor corre `' + plan.ejecutar + '`…' : '.'));
        nota(rol + ' ronda ' + ronda + ': ' + plan.archivos.map((a) => a.ruta).join(', '));

        if (plan.ejecutar) {
            ultimo = await io.ejecutar(carpeta, plan.ejecutar);
            if (ultimo.codigo !== 0) {
                const huella = huellaDe(ultimo);
                const repetido = huella === huellaPrevia;
                huellaPrevia = huella;
                leccionPendiente = { pedido: pedido.slice(0, 80), error: String(ultimo.stderr || ultimo.stdout || '').slice(0, 200) };
                nota('Executor ronda ' + ronda + ': FALLÓ (código ' + ultimo.codigo + ')' + (repetido ? ' — MISMO error que antes' : ''));
                if (ronda === rondasMax) break;
                sistema = ENCARGO_DOCTOR;
                prompt = promptDoctor(pedido, plan, ultimo, repetido);
                rol = 'Doctora';
                avisar('Doctora: error código ' + ultimo.codigo + (repetido ? ' — es el MISMO de antes, cambio de enfoque' : '') + '; diagnostico y corrijo…');
                continue;
            }
            nota('Executor ronda ' + ronda + ': OK (código 0)');
            if (leccionPendiente && io.guardarLeccion) {
                io.guardarLeccion(Object.assign({}, leccionPendiente, { cura: 'la Doctora lo resolvió en la ronda ' + ronda }));
                leccionPendiente = null;
            }
        }

        if (yaRevisado) { resultado = exito(plan, carpeta, ronda, 'con las observaciones de la Revisora corregidas'); nota('Entregado tras correcciones de la Revisora'); break; }

        // REVISORA (barata, opcional; una sola ronda de cambios)
        const rev = await io.pensarBarato(ENCARGO_REVIEWER, promptRevision(pedido, plan, planT));
        const ver = (rev && rev.ok) ? extraerJson(rev.texto, validarVeredicto) : null;
        if (!ver) {
            avisar('La Revisora (cerebro de apoyo) no respondió; entrego respaldado por la prueba de ejecución.');
            nota('Revisora: muda — entregado con prueba de ejecución');
            resultado = exito(plan, carpeta, ronda, 'la Revisora calló; vale la prueba de ejecución');
            break;
        }
        if (ver.aprobado) {
            avisar('Revisora: APROBADO' + (ver.observaciones.length ? ' (notas: ' + ver.observaciones.join('; ').slice(0, 160) + ')' : '.'));
            nota('Revisora: APROBADO' + (ver.observaciones.length ? ' — ' + ver.observaciones.join('; ') : ''));
            resultado = exito(plan, carpeta, ronda, 'aprobado por la Revisora');
            break;
        }
        if (ronda === rondasMax) {
            nota('Revisora: pidió cambios pero no quedan rondas: ' + ver.observaciones.join('; '));
            resultado = exito(plan, carpeta, ronda, 'FUNCIONA, pero la Revisora dejó pendientes: ' + ver.observaciones.join('; ').slice(0, 200));
            break;
        }
        yaRevisado = true;
        sistema = prog.ENCARGO_SISTEMA;
        rol = 'Coder';
        prompt = promptArreglosRevision(pedido, ver.observaciones);
        avisar('Revisora pidió cambios: ' + ver.observaciones.join('; ').slice(0, 200) + ' — el Coder corrige…');
        nota('Revisora: pidió ' + ver.observaciones.join('; '));
    }

    if (!resultado) {
        if (leccionPendiente && io.guardarLeccion) {
            io.guardarLeccion(Object.assign({}, leccionPendiente, { cura: 'SIN RESOLVER: evitar este enfoque' }));
        }
        nota('Rondas agotadas sin ejecución limpia');
        resultado = {
            ok: false, carpeta, rondas: rondasMax,
            texto: 'El equipo agotó ' + rondasMax + ' rondas sin dejarlo corriendo. Último error:\n' +
                   String((ultimo && (ultimo.stderr || ultimo.stdout)) || '(sin salida)').slice(0, 400) +
                   '\nEl código quedó en ' + (carpeta || 'la jaula') + ' y la lección quedó anotada en mi memoria de errores.'
        };
    }
    if (carpeta && io.escribirBitacora) io.escribirBitacora(carpeta, traza.join('\n') + '\n');
    return resultado;
}

function exito(plan, carpeta, ronda, sello) {
    return {
        ok: true, carpeta, rondas: ronda,
        texto: '¡Proyecto «' + plan.nombre + '» terminado en equipo (' + sello + ')! Carpeta: ' + carpeta +
               (plan.ejecutar
                   ? '\nProbado por el Executor con `' + plan.ejecutar + '` sin errores.'
                   : '\nEs web: doble clic a ' + (plan.archivos.find((a) => /\.html?$/i.test(a.ruta)) || plan.archivos[0]).ruta + '.') +
               (plan.notas ? '\nNotas: ' + plan.notas : '') +
               '\nBitácora del equipo: _bitacora.md (dentro de la carpeta).'
    };
}

module.exports = {
    ENCARGO_PLANIFICADOR, ENCARGO_ARQUITECTO, ENCARGO_DOCTOR, ENCARGO_REVIEWER,
    extraerJson, validarPlanTrabajo, validarArquitectura, validarVeredicto,
    textoLecciones, promptCoder, promptDoctor, promptRevision, promptArreglosRevision,
    huellaDe, programarEnEquipo
};
