/**
 * E6c-2 — EL CHEF: la Editora con cerebro.
 *
 * El LLM aquí tiene UN poder y solo uno: PROPONER un plan escrito con las
 * órdenes exactas del catálogo determinista de editora.js. No ejecuta,
 * no inventa flags de ffmpeg, no toca el disco. El contrato:
 *
 *   1. El usuario pide libre: «edita charla.mp4 para whatsapp con subtítulos».
 *   2. El cerebro devuelve JSON {"pasos": ["orden 1", "orden 2", …]}.
 *   3. CADA paso se valida contra editora.interpretar(): si UNO solo no
 *      parsea, el plan entero se rechaza con honestidad (se enseña qué
 *      propuso y qué no se entendió). Nada de «ya veré en el camino».
 *   4. El plan validado se le enseña al usuario y NADA corre sin su «sí».
 *
 * Es la misma filosofía del equipo E6b: el modelo propone, lo determinista
 * dispone, y entre ambos siempre está el usuario.
 */
'use strict';

const MAX_PASOS = 6;

const SISTEMA_CHEF = [
    'Eres la planificadora de edición de video de Marionett. Te dan un pedido',
    'libre del usuario y respondes SOLO un JSON válido: {"pasos": ["…", "…"]}.',
    'Cada paso debe ser EXACTAMENTE una orden del catálogo (sin adornos, sin',
    'mayúsculas raras, sin comillas de más):',
    '',
    'corta <archivo> de <m:ss> a <m:ss>',
    'quita de <m:ss> a <m:ss> de <archivo>',
    'une <archivo> y <archivo>',
    'une <archivo> y <archivo> con fundido',
    'extrae el audio de <archivo>',
    'convierte <archivo> a mp4|mp3|gif|webm|wav|m4a',
    'comprime <archivo>',
    'silencia <archivo>',
    'normaliza <archivo>',
    'sube el volumen de <archivo> al doble',
    'baja el volumen de <archivo> a la mitad',
    'ponle la musica <archivo> a <archivo>',
    'acelera <archivo> a <factor>',
    'ralentiza <archivo> a la mitad',
    'rota <archivo> 90|180|270',
    'voltea <archivo>',
    'escala <archivo> a 480|720|1080',
    'haz <archivo> vertical',
    'ponle fundido a <archivo>',
    'saca una foto de <archivo> en <m:ss>',
    'ponle marca de agua <archivo> a <archivo>',
    'ponle el texto "<texto>" a <archivo>',
    'subtitula <archivo>',
    'incrusta los subtitulos en <archivo>',
    '',
    'REGLAS DE HIERRO: máximo ' + MAX_PASOS + ' pasos. El PRIMER paso usa el',
    'archivo que nombró el usuario, tal cual. Cada paso siguiente trabaja',
    'sobre el producto del anterior: nómbralo con la palabra exacta',
    '«resultado» (p. ej. "comprime resultado"). No inventes archivos ni',
    'tiempos que el usuario no dio; si el pedido no necesita un paso, no lo',
    'metas (menos es más). Si el pedido es imposible con este catálogo,',
    'responde {"pasos": []}. SOLO el JSON, ni una palabra más.'
].join('\n');

/** Saca el JSON de una respuesta de modelo (tolera ```json … ```). */
function extraerJson(crudo) {
    const sinCercas = String(crudo || '').replace(/```json/gi, '```').split('```')
        .map((p) => p.trim()).find((p) => p.startsWith('{')) || String(crudo || '').trim();
    const ini = sinCercas.indexOf('{'), fin = sinCercas.lastIndexOf('}');
    if (ini < 0 || fin <= ini) return null;
    try { return JSON.parse(sinCercas.slice(ini, fin + 1)); } catch (_e) { return null; }
}

/**
 * Pide el plan al cerebro y lo valida paso a paso contra el catálogo.
 * @param {string} pedido       Lo que el usuario quiere, en sus palabras.
 * @param {Function} consultar  (sistema, prompt) → {ok, texto} (cerebro.js).
 * @param {Function} interpretar  El parser REAL de editora.js: el único juez.
 * @returns {{ok:true, pasos:[{texto, orden}]}|{ok:false, error:string}}
 */
async function proponerPlan(pedido, consultar, interpretar) {
    const r = await consultar(SISTEMA_CHEF, 'Pedido del usuario: ' + pedido);
    if (!r || !r.ok) {
        return { ok: false, error: 'Mi cerebro no respondió para armar el plan (' + ((r && r.texto) || 'sin detalle') + '). Dime la orden exacta y voy directo: «¿qué sabes editar?».' };
    }
    const j = extraerJson(r.texto);
    if (!j || !Array.isArray(j.pasos)) {
        return { ok: false, error: 'Mi cerebro no devolvió un plan legible (esperaba JSON con "pasos"). No ejecuto nada a ciegas. Dime la orden exacta: «¿qué sabes editar?».' };
    }
    if (!j.pasos.length) {
        return { ok: false, error: 'Mi cerebro dice que ese pedido no sale con mi catálogo actual. «¿Qué sabes editar?» te enseña mis verbos; a lo mejor en dos órdenes sueltas sí sale.' };
    }
    if (j.pasos.length > MAX_PASOS) {
        return { ok: false, error: 'El plan salió con ' + j.pasos.length + ' pasos y mi tope sano es ' + MAX_PASOS + '. Divide el pedido en dos y vamos por partes.' };
    }
    const pasos = [];
    for (const crudoPaso of j.pasos) {
        const textoPaso = String(crudoPaso || '').trim();
        const orden = interpretar(textoPaso);
        if (!orden || orden.tipo === 'error' || orden.tipo === 'editar' || orden.tipo === 'ayuda' ||
            orden.tipo === 'info' || orden.tipo === 'buscar') {
            return {
                ok: false,
                error: 'Mi cerebro propuso un paso que NO está en mi catálogo («' + textoPaso + '») y yo no ejecuto inventos. ' +
                       'Plan completo descartado. Propuso:\n' +
                       j.pasos.map((p, i) => '  ' + (i + 1) + '. ' + p).join('\n') +
                       '\nDime tú las órdenes exactas y voy sin dudar.'
            };
        }
        pasos.push({ texto: textoPaso, orden });
    }
    return { ok: true, pasos };
}

module.exports = { proponerPlan, extraerJson, SISTEMA_CHEF, MAX_PASOS };
