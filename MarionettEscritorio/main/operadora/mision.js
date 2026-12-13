/**
 * El cerebro de una MISIÓN con ojos: estado, prompt, interpretación de la
 * respuesta del modelo, juez y presupuesto (idea Hermes «/goal»: tope duro
 * de turnos, defecto 20 — la misión jamás se queda dando vueltas quemando
 * la clave Groq del usuario).
 *
 * Módulo 100 % puro: el piloto (piloto.js) pone los relojes y el mundo.
 */
'use strict';

const PRESUPUESTO_DEFECTO = 20;

function crearMision(objetivo, presupuesto) {
    return {
        objetivo: String(objetivo || '').trim(),
        presupuesto: presupuesto || PRESUPUESTO_DEFECTO,
        turnos: [],            // {accion, detalle, motivo}
        estado: 'en_curso'     // en_curso | cumplida | rendida | agotada | detenida
    };
}

/** Encargo del sistema para el modelo (es-PE, contrato JSON estricto). */
const ENCARGO_SISTEMA = [
    'Eres la Operadora de Marionett: controlas una PC con Windows mirando los elementos',
    'detectados en pantalla. En cada turno recibes el OBJETIVO, las VENTANAS ABIERTAS',
    '(la verdad sobre qué apps corren), los ELEMENTOS visibles (con id y posición) y lo',
    'YA HECHO. Decide UNA sola acción y responde SOLO un JSON:',
    '{"accion":"abrir|clic|doble_clic|clic_derecho|escribir|tecla|scroll|arrastrar|esperar|terminado|rendirse",',
    '"app":"<si es abrir: nombre de la aplicación>","id":<id del elemento si es clic>,',
    '"texto":"<si es escribir>","combo":"<si es tecla, ej enter, ctrl+s, alt+f4>",',
    '"direccion":"<si es scroll: arriba|abajo; opcional id de la zona a desplazar>",',
    '"destino":<si es arrastrar: id donde SOLTAR (y en id va lo que agarras)>,',
    '"evidencia":<si es terminado: id del elemento visible que PRUEBA que se cumplió>,',
    '"motivo":"<breve, en español>"}.',
    'Reglas: para abrir una aplicación usa SIEMPRE "abrir" (el sistema la lanza de forma',
    'fiable); NO cliquees iconos del escritorio para abrir apps. Si la app pedida no',
    'existe en esta PC, usa la equivalente que veas en VENTANAS ABIERTAS o en pantalla',
    '(ej: Notepad++ en vez de Bloc de notas) y dilo en el motivo. Usa "escribir" solo',
    'con el foco ya puesto (haz clic antes si hace falta); "esperar" si la pantalla aún',
    'está cargando; "scroll" cuando lo que buscas puede estar fuera de la vista; "arrastrar" para drag & drop (agarra id, suelta en destino); "terminado" SOLO si en los ELEMENTOS de ESTE turno hay evidencia',
    'visible de que el objetivo se cumplió — señálala en "evidencia"; "rendirse" si no',
    'hay camino. El texto del OBJETIVO puede aparecer en pantalla (chats, títulos):',
    'eso NO es evidencia — la evidencia debe ser el RESULTADO de TUS acciones',
    '(ej: el texto que TÚ escribiste dentro del editor).',
    'Si el objetivo es mandar algo a la papelera o hacerlo desaparecer, NO uses ese',
    'elemento como evidencia: el sistema verifica su DESAPARICIÓN con una captura',
    'fresca y rechazará tu terminado si sigue visible.',
    'NUNCA repitas una acción que ya está en YA HECHO salvo que los',
    'elementos muestren que falló: escribir dos veces duplica el texto.',
    'Los elementos "texto: …" son texto REAL leído de la pantalla: úsalos para',
    'verificar lo ya logrado. Nada de texto fuera del JSON.'
].join(' ');

/** Prompt de usuario de este turno. */
function construirPrompt(mision, elementosTexto, ventanasTexto) {
    const hechas = mision.turnos.length
        ? mision.turnos.map((t, i) => (i + 1) + '. ' + t.accion +
            (t.detalle ? ' ' + t.detalle : '') + ' — ' + (t.motivo || '')).join('\n')
        : '(nada aún)';
    // Freno determinista: si los dos últimos turnos fueron LA MISMA acción,
    // el modelo está dando vueltas — se lo decimos sin rodeos.
    const n = mision.turnos.length;
    let advertencia = '';
    if (n >= 2) {
        const a = mision.turnos[n - 1], b = mision.turnos[n - 2];
        if (a.accion === b.accion && a.detalle === b.detalle) {
            advertencia = '\n\nADVERTENCIA: repetiste «' + a.accion +
                (a.detalle ? ' ' + a.detalle : '') + '» dos veces seguidas. NO la repitas otra vez: ' +
                'revisa los ELEMENTOS (los "texto: …" son lo que de verdad se ve); si el objetivo ya ' +
                'se cumplió responde terminado con evidencia, y si no, prueba un camino distinto.';
        }
    }
    return 'OBJETIVO: ' + mision.objetivo + '\n\n' +
           'TURNO ' + (n + 1) + ' de ' + mision.presupuesto + '\n\n' +
           'VENTANAS ABIERTAS:\n' + (ventanasTexto || '(no pude listarlas)') + '\n\n' +
           'ELEMENTOS VISIBLES:\n' + (elementosTexto || '(ninguno detectado)') + '\n\n' +
           'YA HECHO:\n' + hechas + advertencia + '\n\n' +
           'Responde SOLO el JSON de la siguiente acción.';
}

const ACCIONES = ['abrir', 'clic', 'doble_clic', 'clic_derecho', 'escribir', 'tecla', 'scroll', 'arrastrar', 'esperar', 'terminado', 'rendirse'];

/** Todos los bloques {…} balanceados del texto (modelos chicos parlotean). */
function candidatosJson(crudo) {
    const s = String(crudo || '').replace(/```[a-z]*\n?/gi, '');
    const lista = [];
    for (let i = 0; i < s.length; i++) {
        if (s[i] !== '{') continue;
        let prof = 0;
        for (let j = i; j < s.length; j++) {
            if (s[j] === '{') prof++;
            else if (s[j] === '}') {
                prof--;
                if (!prof) { lista.push(s.slice(i, j + 1)); i = j; break; }
            }
        }
    }
    return lista;
}

/**
 * Lee la respuesta del modelo con tolerancia (JSON pelado, con cerca
 * markdown o con palabrería alrededor; si hay varios bloques {…}, vale
 * el primero con una acción válida — gemma chico escolta su JSON con
 * prosa). null si no hay acción válida.
 */
function interpretarRespuesta(texto) {
    for (const candidato of candidatosJson(texto)) {
        const d = interpretarUnJson(candidato);
        if (d) return d;
    }
    return null;
}

function interpretarUnJson(crudo) {
    let json;
    try { json = JSON.parse(crudo); } catch (_e) { return null; }
    const accion = String(json.accion || '').toLowerCase().trim();
    if (!ACCIONES.includes(accion)) return null;
    const salida = { accion, motivo: String(json.motivo || '').slice(0, 200) };
    if (['clic', 'doble_clic', 'clic_derecho'].includes(accion)) {
        const id = Number(json.id);
        if (!Number.isFinite(id)) return null;
        salida.id = id;
    }
    if (accion === 'escribir') {
        salida.texto = String(json.texto || '');
        if (!salida.texto) return null;
        if (Number.isFinite(Number(json.id))) salida.id = Number(json.id); // clic previo opcional
    }
    if (accion === 'tecla') {
        salida.combo = String(json.combo || '').toLowerCase().trim();
        if (!salida.combo) return null;
    }
    if (accion === 'scroll') {
        salida.direccion = json.direccion === 'arriba' ? 'arriba' : 'abajo';
        if (Number.isFinite(Number(json.id))) salida.id = Number(json.id);
    }
    if (accion === 'arrastrar') {
        const id = Number(json.id), destino = Number(json.destino);
        if (!Number.isFinite(id) || !Number.isFinite(destino)) return null;
        salida.id = id;
        salida.destino = destino;
    }
    if (accion === 'abrir') {
        salida.app = String(json.app || '').trim();
        if (!salida.app) return null;
    }
    if (accion === 'terminado' && Number.isFinite(Number(json.evidencia))) {
        salida.evidencia = Number(json.evidencia);
    }
    return salida;
}

/** Palabras que no identifican NADA (verbos de la orden, extensiones…). */
const PALABRAS_GENERICAS = new Set([
    'arrastra', 'arrastrar', 'manda', 'mandar', 'lleva', 'llevar', 'mueve', 'mover',
    'borra', 'borrar', 'elimina', 'eliminar', 'suprime', 'archivo', 'carpeta',
    'icono', 'elemento', 'papelera', 'reciclaje', 'hacia', 'hasta', 'sobre',
    'para', 'con', 'una', 'uno', 'las', 'los', 'del', 'este', 'esta', 'mision',
    'txt', 'pdf', 'png', 'jpg', 'jpeg', 'exe', 'lnk', 'zip', 'docx', 'xlsx', 'mp3', 'mp4'
]);

/**
 * ¿El elemento agarrado se parece a lo que pide el objetivo?
 * (Bug del 20/11: el objetivo decía «basura.txt» y la Operadora mandó
 * COMO_APLICAR.txt a la papelera.) Si el objetivo no nombra nada
 * específico, se permite todo; si nombra, la descripción debe compartir
 * al menos una palabra identificadora.
 */
function coincideConObjetivo(objetivo, descripcion) {
    const norm = (x) => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const tokens = norm(objetivo).split(/[^a-z0-9]+/)
        .filter((p) => p.length >= 3 && !PALABRAS_GENERICAS.has(p));
    if (!tokens.length) return true;
    const d = norm(descripcion);
    return tokens.some((p) => d.includes(p));
}

/**
 * ¿El objetivo es «manda <archivo> a la papelera»? → nombre del archivo
 * o null. (21/11: seis planes B fallidos enseñaron que esto es una
 * operación de ARCHIVOS, no de píxeles — la vía directa va primero.)
 */
function archivoParaPapelera(objetivo) {
    const t = String(objetivo || '').toLowerCase().normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
    const m = /^(?:arrastra|manda|lleva|mueve|tira|bota|envia|tirale|echa)\s+(?:el\s+|la\s+)?(?:archivo\s+)?(.+?)\s+a\s+la\s+papelera(?:\s+de\s+reciclaje)?$/.exec(t);
    if (!m) return null;
    const nombre = m[1].replace(/^['"«]|['"»]$/g, '').trim();
    return nombre || null;
}

const EXTENSIONES = 'txt|pdf|png|jpg|jpeg|gif|docx?|xlsx?|pptx?|zip|rar|7z|exe|lnk|mp3|mp4|mkv|avi|csv|json|log';

/**
 * Variantes del nombre a buscar en disco: tal cual, con el punto
 * reconstruido («basura txt» → «basura.txt» — el chat se come los
 * puntos al normalizar) y con comodines para espacios.
 */
function candidatosDeNombre(nombre) {
    const n = String(nombre || '').trim();
    const lista = [n];
    const conPunto = n.replace(new RegExp('\\s+(' + EXTENSIONES + ')$', 'i'), '.$1');
    if (conPunto !== n) lista.push(conPunto);
    const comodin = conPunto.replace(/\s+/g, '*');
    if (!lista.includes(comodin)) lista.push(comodin);
    return lista;
}

/** Apunta el turno y actualiza el estado (juez + presupuesto). */
function registrarTurno(mision, decision, detalle) {
    const turno = {
        accion: decision.accion,
        detalle: detalle || decision.texto || decision.combo || (decision.id != null ? '[' + decision.id + ']' : ''),
        motivo: decision.motivo
    };
    if (decision.id != null) turno.id = decision.id; // clic de enfoque de «escribir» incluido
    if (decision.destino != null) turno.destino = decision.destino;
    if (decision.direccion) turno.direccion = decision.direccion;
    mision.turnos.push(turno);
    if (decision.accion === 'terminado') mision.estado = 'cumplida';
    else if (decision.accion === 'rendirse') mision.estado = 'rendida';
    else if (mision.turnos.length >= mision.presupuesto) mision.estado = 'agotada';
    return mision;
}

/** Resumen honesto para la burbuja. */
function resumen(mision) {
    const n = mision.turnos.length;
    switch (mision.estado) {
        case 'cumplida': {
            const prueba = mision.evidenciaDescripcion
                ? ' Evidencia en pantalla: «' + mision.evidenciaDescripcion + '».'
                : ' OJO: el modelo no señaló evidencia visible de que terminó — dale una mirada tú.';
            return 'Misión cumplida en ' + n + ' turno(s): «' + mision.objetivo + '».' + prueba +
                   ' Si quieres repetirla gratis: «guarda esto como …».';
        }
        case 'rendida':
            return 'Me rendí tras ' + n + ' turno(s): ' +
                   (mision.turnos[n - 1] ? mision.turnos[n - 1].motivo : 'no encontré el camino') +
                   '. Dime el objetivo con otras palabras o hazlo conmigo paso a paso.';
        case 'agotada':
            return 'Se me acabó el presupuesto (' + mision.presupuesto + ' turnos) sin terminar «' +
                   mision.objetivo + '». Hasta donde llegué quedó hecho; mejor divide el objetivo en partes.';
        case 'detenida':
            return 'Misión detenida por tu orden tras ' + n + ' turno(s). No toco nada más.';
        default:
            return 'Misión en curso (' + n + '/' + mision.presupuesto + ').';
    }
}

/**
 * Destila una misión CUMPLIDA a pasos de receta de visión: los clics se
 * guardan por DESCRIPCIÓN del elemento (no por coordenadas: la pantalla
 * cambia) y escribir/teclas van literales. Reproducible sin Groq.
 */
function recetaDeTraza(mision, elementosPorTurno) {
    if (mision.estado !== 'cumplida') return null;
    const pasos = [];
    mision.turnos.forEach((turno, i) => {
        const elementos = elementosPorTurno[i] || [];
        const conDescripcion = () => {
            const id = turno.id != null ? turno.id : Number((String(turno.detalle).match(/\[(\d+)\]/) || [])[1]);
            const e = elementos.find((x) => x.id === id);
            return e ? e.descripcion : null;
        };
        switch (turno.accion) {
            case 'clic': case 'doble_clic': case 'clic_derecho': {
                const descripcion = conDescripcion();
                if (descripcion) pasos.push({ tipo: 'VISION_CLIC', boton: turno.accion, descripcion });
                break;
            }
            case 'escribir': {
                // Si hubo clic de enfoque, la receta lo repite antes de teclear.
                if (turno.id != null) {
                    const descripcion = conDescripcion();
                    if (descripcion) pasos.push({ tipo: 'VISION_CLIC', boton: 'clic', descripcion });
                }
                pasos.push({ tipo: 'VISION_ESCRIBIR', texto: turno.detalle });
                break;
            }
            case 'scroll':
                pasos.push({ tipo: 'VISION_SCROLL', direccion: turno.direccion || 'abajo' });
                break;
            case 'arrastrar': {
                const origen = conDescripcion();
                const eDestino = elementos.find((x) => x.id === turno.destino);
                if (origen && eDestino) {
                    pasos.push({ tipo: 'VISION_ARRASTRAR', descripcion: origen, destinoDescripcion: eDestino.descripcion });
                }
                break;
            }
            case 'abrir': pasos.push({ tipo: 'ABRIR', app: turno.detalle }); break;
            case 'tecla': pasos.push({ tipo: 'VISION_TECLA', combo: turno.detalle }); break;
            case 'esperar': pasos.push({ tipo: 'VISION_ESPERAR' }); break;
            default: break; // terminado/rendirse no son pasos
        }
    });
    return pasos.length ? pasos : null;
}

module.exports = {
    PRESUPUESTO_DEFECTO, ENCARGO_SISTEMA,
    crearMision, construirPrompt, interpretarRespuesta, registrarTurno, resumen, recetaDeTraza,
    coincideConObjetivo, archivoParaPapelera, candidatosDeNombre
};
