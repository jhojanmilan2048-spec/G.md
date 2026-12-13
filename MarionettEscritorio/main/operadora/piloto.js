/**
 * El PILOTO: corre una misión con ojos de principio a fin.
 *
 *   capturar → ojos (OmniParser local) → cerebro (Groq decide UNA acción)
 *   → manos (SendInput) → juez/presupuesto → repetir.
 *
 * Todo el mundo exterior se INYECTA (io), así el ciclo completo se prueba
 * con ojos/manos/Groq falsos sin Windows ni GPU:
 *
 * io = { capturar() -> {png, ancho, alto},
 *        analizar(png) -> {ok, elementos, ancho, alto},
 *        manos: {clic(fx,fy,boton,doble), escribir(t), tecla(c)},
 *        pensar(encargoSistema, prompt) -> {ok, texto},
 *        dormir(ms), avisar(texto) }
 */
'use strict';

const mision = require('./mision');
const vision = require('./vision');
const diario = require('./diario');

let detenerPedido = false;
let misionActiva = null;

/** Pide frenar la misión en curso (desde el chat: «detente»). */
function detener() {
    if (!misionActiva) return false;
    detenerPedido = true;
    return true;
}

function hayMisionActiva() { return !!misionActiva; }

/** Ejecuta la decisión del modelo con las manos. */
async function ejecutarDecision(decision, elementos, captura, io) {
    const haciaFraccion = (e) => ({ fx: e.x / captura.ancho, fy: e.y / captura.alto });
    switch (decision.accion) {
        case 'abrir':
            return io.abrirApp
                ? io.abrirApp(decision.app)
                : { ok: false, detalle: 'no tengo cómo abrir apps' };
        case 'clic': case 'doble_clic': case 'clic_derecho': {
            const e = vision.elementoPorId(elementos, decision.id);
            if (!e) return { ok: false, detalle: 'el elemento [' + decision.id + '] no existe' };
            const { fx, fy } = haciaFraccion(e);
            return io.manos.clic(fx, fy,
                decision.accion === 'clic_derecho' ? 'derecho' : 'izquierdo',
                decision.accion === 'doble_clic');
        }
        case 'escribir': {
            if (decision.id != null) {
                const e = vision.elementoPorId(elementos, decision.id);
                if (e) { const { fx, fy } = haciaFraccion(e); await io.manos.clic(fx, fy, 'izquierdo', false); await io.dormir(300); }
            }
            return io.manos.escribir(decision.texto);
        }
        case 'tecla': return io.manos.tecla(decision.combo);
        case 'scroll': {
            let fx = 0.5, fy = 0.5; // sin zona señalada: el centro de la pantalla
            if (decision.id != null) {
                const e = vision.elementoPorId(elementos, decision.id);
                if (e) { const f = haciaFraccion(e); fx = f.fx; fy = f.fy; }
            }
            return io.manos.scroll
                ? io.manos.scroll(fx, fy, decision.direccion, 4)
                : { ok: false, detalle: 'no tengo rueda' };
        }
        case 'arrastrar': {
            const a = vision.elementoPorId(elementos, decision.id);
            const b = vision.elementoPorId(elementos, decision.destino);
            if (!a || !b) return { ok: false, detalle: 'origen o destino no existen en pantalla' };
            if (!io.manos.arrastrar) return { ok: false, detalle: 'no sé arrastrar' };
            const fa = haciaFraccion(a), fb = haciaFraccion(b);
            return io.manos.arrastrar(fa.fx, fa.fy, fb.fx, fb.fy);
        }
        case 'esperar': await io.dormir(1500); return { ok: true };
        default: return { ok: true }; // terminado / rendirse no mueven nada
    }
}

/**
 * Corre la misión completa. Devuelve {mision, texto, pasosReceta}.
 */
async function correrMision(dirDatos, objetivo, presupuesto, io, ahora) {
    if (misionActiva) return { texto: 'Ya tengo una misión en curso; «detente» la frena primero.' };
    const m = mision.crearMision(objetivo, presupuesto);
    misionActiva = m;
    detenerPedido = false;
    const elementosPorTurno = [];
    const arrastres = []; // descripciones de lo agarrado: el juez las vigila
    let arrastresFallidos = 0; // seguidos; 2 activan el plan B (vía Suprimir)

    try {
        while (m.estado === 'en_curso') {
            if (detenerPedido) { m.estado = 'detenida'; break; }

            // Ojos.
            const t0 = Date.now();
            const captura = await io.capturar();
            const visto = await io.analizar(captura.png);
            const msOjos = Date.now() - t0;
            if (!visto.ok) {
                m.estado = 'rendida';
                m.turnos.push({ accion: 'rendirse', detalle: '', motivo: 'los ojos fallaron: ' + (visto.error || '') });
                break;
            }
            const marco = { ancho: visto.ancho || captura.ancho, alto: visto.alto || captura.alto };

            // Cerebro. Las ventanas abiertas son la VERDAD del sistema:
            // el modelo no puede imaginarse apps que no existen.
            let ventanasTexto = '';
            if (io.listarVentanas) {
                const vs = await io.listarVentanas();
                if (vs) ventanasTexto = vs.map((v) => '- ' + v.titulo + ' (' + v.proceso + ')').join('\n');
            }
            const prompt = mision.construirPrompt(m, vision.compactarElementos(visto.elementos, 60), ventanasTexto);
            const t1 = Date.now();
            // Tres oportunidades por turno (visto 2026-11-21 con gemma chico):
            // 1) el cerebro configurado; 2) el mismo con regaño «SOLO JSON»;
            // 3) el respaldo de nube si existe (el usuario lo autorizó en E4).
            let r = await io.pensar(mision.ENCARGO_SISTEMA, prompt);
            let decision = r.ok ? mision.interpretarRespuesta(r.texto) : null;
            if (!decision) {
                const regano = prompt + '\n\nATENCION: tu respuesta anterior ' +
                    (r.ok ? 'NO fue el JSON pedido' : 'falló (' + String(r.texto || '').slice(0, 80) + ')') +
                    '. Responde UNICAMENTE el JSON, sin ningún texto alrededor.';
                r = await io.pensar(mision.ENCARGO_SISTEMA, regano);
                decision = r.ok ? mision.interpretarRespuesta(r.texto) : null;
            }
            if (!decision && io.pensarRespaldo) {
                if (io.avisar) io.avisar('Mi cerebro local se enredó en este turno; decide mi respaldo en la nube (tú lo autorizaste para la Operadora).');
                r = await io.pensarRespaldo(mision.ENCARGO_SISTEMA, prompt);
                decision = r.ok ? mision.interpretarRespuesta(r.texto) : null;
            }
            const msCerebro = Date.now() - t1;
            if (!decision) {
                m.estado = 'rendida';
                m.turnos.push({
                    accion: 'rendirse', detalle: '',
                    motivo: r.ok ? 'no entendí la respuesta del modelo (ni con reintento)'
                                 : 'Mi cerebro no respondió: ' + (r.texto || '').slice(0, 80)
                });
                break;
            }

            if (detenerPedido) { m.estado = 'detenida'; break; }

            // «Terminado» con evidencia: anotamos QUÉ elemento lo prueba;
            // si no señaló ninguno válido, el resumen lo advertirá.
            if (decision.accion === 'terminado') {
                const prueba = decision.evidencia != null
                    ? vision.elementoPorId(visto.elementos, decision.evidencia) : null;
                m.evidenciaDescripcion = prueba ? prueba.descripcion : null;
            }

            // JUEZ CON OJOS (bug del 20/11: canté victoria con basura.txt
            // AÚN en el escritorio). Si hubo arrastres, el «terminado» se
            // verifica con una captura FRESCA: lo agarrado debe haber
            // DESAPARECIDO. Ningún modelo puede señalar una ausencia;
            // la compruebo yo.
            if (decision.accion === 'terminado' && arrastres.length) {
                const foto2 = await io.capturar();
                const vista2 = await io.analizar(foto2.png);
                const vivo = vista2.ok
                    ? arrastres.find((d) => vision.elementoPorDescripcion(vista2.elementos, d))
                    : null;
                if (vivo) {
                    m.turnos.push({
                        accion: 'juez', detalle: vivo,
                        motivo: 'RECHACÉ tu terminado: verifiqué con una captura fresca y «' + vivo +
                                '» SIGUE en pantalla — el arrastre no surtió efecto. Reintenta (quizá más al centro del destino) o ríndete con honestidad.'
                    });
                    elementosPorTurno.push(visto.elementos);
                    if (io.avisar) {
                        io.avisar('¡Alto! Mi juez miró con ojos frescos: «' + vivo +
                                  '» sigue en pantalla. NO canto victoria; sigo trabajando.');
                    }
                    if (m.turnos.length >= m.presupuesto) { m.estado = 'agotada'; break; }
                    await io.dormir(800);
                    continue;
                }
            }

            // Manos. (El juez memoriza qué se agarra en cada arrastre, y la
            // GUARDIA se niega a agarrar lo que no se parece al objetivo —
            // el 20/11 mandé COMO_APLICAR.txt a la papelera por basura.txt.)
            let hecho;
            let planB = null;
            if (decision.accion === 'arrastrar') {
                const agarrado = vision.elementoPorId(visto.elementos, decision.id);
                if (agarrado && !mision.coincideConObjetivo(m.objetivo, agarrado.descripcion)) {
                    hecho = {
                        ok: false,
                        detalle: 'me negué a agarrar «' + agarrado.descripcion +
                                 '»: no se parece a lo que nombra el objetivo'
                    };
                } else {
                    if (agarrado && agarrado.descripcion) arrastres.push(agarrado.descripcion);
                    hecho = await ejecutarDecision(decision, visto.elementos, marco, io);
                }
                // VERIFICACIÓN INSTANTÁNEA (el 20/11 hice 19 arrastres a
                // ciegas): tras cada arrastre miro si lo agarrado desapareció.
                if (hecho.ok && arrastres.length) {
                    await io.dormir(1000);
                    const fotoV = await io.capturar();
                    const vistaV = await io.analizar(fotoV.png);
                    const agarradoDesc = arrastres[arrastres.length - 1];
                    const sigueAhi = vistaV.ok
                        ? vision.elementoPorDescripcion(vistaV.elementos, agarradoDesc) : null;
                    if (!sigueAhi) {
                        arrastresFallidos = 0;
                    } else {
                        arrastresFallidos++;
                        hecho = { ok: false, detalle: 'el arrastre no surtió efecto: «' + agarradoDesc + '» sigue en pantalla' };
                        // PLAN B SIN PULSO: si esta pantalla no deja arrastrar y el
                        // objetivo es mandarlo a la papelera, selecciono y Suprimir.
                        if (arrastresFallidos >= 2 && /papelera|borra|elimina|suprim/i.test(m.objetivo) && io.manos.tecla) {
                            if (io.avisar) io.avisar('El arrastre no prende en esta pantalla. Cambio al plan B infalible: seleccionar y tecla Suprimir.');
                            const marcoV = { ancho: vistaV.ancho || fotoV.ancho, alto: vistaV.alto || fotoV.alto };
                            await io.manos.clic(sigueAhi.x / marcoV.ancho, sigueAhi.y / marcoV.alto, 'izquierdo', false);
                            await io.dormir(500);
                            await io.manos.tecla('suprimir');
                            await io.dormir(600);
                            // Si Windows pregunta «¿mover a la papelera?», Enter
                            // confirma; sin diálogo y sin selección, no hace nada.
                            await io.manos.tecla('enter');
                            await io.dormir(1200);
                            const foto3 = await io.capturar();
                            const vista3 = await io.analizar(foto3.png);
                            const aunVivo = vista3.ok
                                ? vision.elementoPorDescripcion(vista3.elementos, agarradoDesc) : sigueAhi;
                            planB = aunVivo
                                ? { exito: false, motivo: 'ni con Suprimir: «' + agarradoDesc + '» sigue en pantalla.' }
                                : { exito: true, motivo: 'seleccioné «' + agarradoDesc + '» y pulsé Suprimir: verifiqué con mis ojos que ya no está.' };
                            arrastresFallidos = 0; // sin spam: 2 fracasos NUEVOS para reintentarlo
                        }
                    }
                }
            } else {
                hecho = await ejecutarDecision(decision, visto.elementos, marco, io);
            }
            elementosPorTurno.push(visto.elementos);
            // El detalle alimenta la receta destilada: clics → «[id]»,
            // abrir → la app, escribir → el texto literal, tecla → el combo.
            const detalle = ['clic', 'doble_clic', 'clic_derecho'].includes(decision.accion)
                ? '[' + decision.id + ']'
                : decision.accion === 'arrastrar' ? '[' + decision.id + ']->[' + decision.destino + ']'
                : decision.accion === 'scroll' ? decision.direccion
                : (decision.app || decision.texto || decision.combo || '');
            mision.registrarTurno(m, decision, detalle);
            if (!hecho.ok && m.estado === 'en_curso') {
                m.turnos[m.turnos.length - 1].motivo += ' (falló: ' + (hecho.detalle || '') + ')';
            }
            if (planB) {
                m.turnos.push({ accion: 'plan_b', detalle: arrastres[arrastres.length - 1] || '', motivo: planB.motivo });
                elementosPorTurno.push(visto.elementos);
                if (planB.exito) {
                    m.estado = 'cumplida';
                    m.evidenciaDescripcion = 'desaparición verificada de «' + (arrastres[arrastres.length - 1] || '') + '» (vía Suprimir)';
                    if (io.avisar) io.avisar('Plan B cumplido: ' + planB.motivo);
                    break;
                }
                // El fracaso del plan B JAMÁS es silencioso (el 21/11 disparó
                // 6 veces sin contar nunca el desenlace).
                if (io.avisar) io.avisar('El plan B tampoco pudo: ' + planB.motivo + ' ¿Quedó algún diálogo abierto en pantalla?');
            }
            // FRENO ANTI-BUCLE (19 arrastres idénticos el 20/11): la misma
            // acción puntual con el mismo detalle 3 veces seguidas = rendirse
            // con dignidad. (scroll/esperar quedan fuera: repetirlos es legítimo.)
            const nT = m.turnos.length;
            if (m.estado === 'en_curso' && nT >= 3) {
                const repetibles = ['arrastrar', 'clic', 'doble_clic', 'clic_derecho', 'abrir', 'escribir'];
                const [u, v, w] = [m.turnos[nT - 1], m.turnos[nT - 2], m.turnos[nT - 3]];
                if (repetibles.includes(u.accion) &&
                    u.accion === v.accion && v.accion === w.accion &&
                    u.detalle === v.detalle && v.detalle === w.detalle) {
                    u.motivo += ' — FRENO: la misma acción fracasó 3 veces seguidas; me rindo antes de quemar el presupuesto. Dame otro camino o hazlo conmigo paso a paso.';
                    m.estado = 'rendida';
                    break;
                }
            }

            if (io.avisar && m.estado === 'en_curso') {
                io.avisar('Turno ' + m.turnos.length + '/' + m.presupuesto + ': ' +
                    decision.accion + (decision.motivo ? ' — ' + decision.motivo : '') +
                    ' [ojos ' + (msOjos / 1000).toFixed(1) + 's, cerebro ' +
                    (msCerebro / 1000).toFixed(1) + 's]');
            }
            // Que la pantalla reaccione antes de volver a mirar
            // (abrir una app tarda más que un clic).
            await io.dormir(decision.accion === 'abrir' ? 2500 : 1200);
        }
    } finally {
        misionActiva = null;
    }

    diario.apuntar(dirDatos, 'MISION', m.objetivo, m.estado + ' en ' + m.turnos.length + ' turnos', ahora || Date.now());
    const pasosReceta = mision.recetaDeTraza(m, elementosPorTurno);
    return { mision: m, texto: mision.resumen(m), pasosReceta };
}

/**
 * Repite una receta de visión SIN Groq: localiza cada elemento por su
 * descripción con los ojos y actúa. Si la pantalla cambió y un elemento
 * no aparece, se detiene con honestidad (degradación receta → misión).
 */
async function correrRecetaVision(dirDatos, receta, io, ahora) {
    let hechos = 0;
    for (const paso of receta.pasos) {
        if (paso.tipo === 'ABRIR') {
            if (!io.abrirApp) return { ok: false, texto: 'Esta receta abre apps y no tengo cómo.' };
            await io.abrirApp(paso.app); hechos++; await io.dormir(2500); continue;
        }
        if (paso.tipo === 'VISION_ESPERAR') { await io.dormir(1500); hechos++; continue; }
        if (paso.tipo === 'VISION_ESCRIBIR') { await io.manos.escribir(paso.texto); hechos++; await io.dormir(600); continue; }
        if (paso.tipo === 'VISION_TECLA') { await io.manos.tecla(paso.combo); hechos++; await io.dormir(600); continue; }
        if (paso.tipo === 'VISION_SCROLL') { await io.manos.scroll(0.5, 0.5, paso.direccion, 4); hechos++; await io.dormir(600); continue; }
        if (paso.tipo === 'VISION_ARRASTRAR') {
            const captura = await io.capturar();
            const visto = await io.analizar(captura.png);
            if (!visto.ok) return { ok: false, texto: 'Los ojos fallaron a mitad de la receta (' + hechos + ' pasos hechos).' };
            const marco = { ancho: visto.ancho || captura.ancho, alto: visto.alto || captura.alto };
            const a = vision.elementoPorDescripcion(visto.elementos, paso.descripcion);
            const b = vision.elementoPorDescripcion(visto.elementos, paso.destinoDescripcion);
            if (!a || !b) {
                return {
                    ok: false,
                    texto: 'La pantalla cambió: ya no encuentro «' +
                           (a ? paso.destinoDescripcion : paso.descripcion) + '» (' + hechos +
                           ' pasos hechos). Corre la misión de nuevo («misión: …») y la re-aprendo.'
                };
            }
            await io.manos.arrastrar(a.x / marco.ancho, a.y / marco.alto, b.x / marco.ancho, b.y / marco.alto);
            hechos++;
            await io.dormir(1200);
            continue;
        }
        if (paso.tipo === 'VISION_CLIC') {
            const captura = await io.capturar();
            const visto = await io.analizar(captura.png);
            if (!visto.ok) return { ok: false, texto: 'Los ojos fallaron a mitad de la receta (' + hechos + ' pasos hechos).' };
            const marco = { ancho: visto.ancho || captura.ancho, alto: visto.alto || captura.alto };
            const e = vision.elementoPorDescripcion(visto.elementos, paso.descripcion);
            if (!e) {
                return {
                    ok: false,
                    texto: 'La pantalla cambió: ya no encuentro «' + paso.descripcion + '» (' + hechos +
                           ' pasos hechos). Corre la misión de nuevo («misión: …») y la re-aprendo.'
                };
            }
            await io.manos.clic(e.x / marco.ancho, e.y / marco.alto,
                paso.boton === 'clic_derecho' ? 'derecho' : 'izquierdo', paso.boton === 'doble_clic');
            hechos++;
            await io.dormir(1200);
        }
    }
    diario.apuntar(dirDatos, 'RECETA', receta.nombre, hechos + '/' + receta.pasos.length + ' pasos (visión)', ahora || Date.now());
    return { ok: true, texto: 'Receta «' + receta.nombre + '» repetida: ' + hechos + ' paso(s), sin gastar un solo token.' };
}

module.exports = { correrMision, correrRecetaVision, detener, hayMisionActiva };
