/**
 * Defensa contra el MONÓLOGO INTERNO de los modelos razonadores.
 *
 * Campo 2026-11-21: una burbuja espontánea mostró, en inglés y completo,
 * el «Thinking Process: 1. **Analyze the Request:** …» de un modelo,
 * en vez del comentario de 25 palabras pedido. Los razonadores (gpt-oss,
 * DeepSeek, qwen…) a veces devuelven su cadena de pensamiento cruda:
 * entre <think>…</think>, o directamente como texto.
 */
'use strict';

/**
 * Quita los bloques <think>…</think> y entrega solo la respuesta.
 * Si TODO venía dentro del bloque, entrega el interior (mejor que nada).
 */
function sinMonologo(texto) {
    const t = String(texto || '');
    if (!/<think>|<\/think>|<\|?thought|reasoning process\s*:/i.test(t)) return t;
    // 1) Bloques CERRADOS: se llevan el contenido (anidados incluidos).
    const trasCerrados = t
        .replace(/<think>[\s\S]*?<\/think>/gi, '')
        .replace(/<thought>[\s\S]*?<\/thought>/gi, '')
        .replace(/<\|thought\|>[\s\S]*?<\|\/thought\|>/gi, '');
    const habiaCerrado = trasCerrados !== t;
    let limpio = trasCerrados;
    // 2) Sin cerrar: del marcador de apertura al final (antes sobrevivía).
    if (/<think>|<thought>|<\|thought\|>/i.test(limpio)) {
        limpio = limpio.replace(/(<think>|<thought>|<\|thought\|>)[\s\S]*$/i, '');
    }
    // 3) Marcadores sueltos + «Reasoning Process:» en su propia línea.
    limpio = limpio.replace(/<\/?think>|<\/?thought>|<\|thought\|>/gi, '')
        .replace(/\breasoning process\s*:[^\n]*/gi, '').trim();
    // 4) Todo venía dentro de un bloque CERRADO: mejor el interior que
    //    nada (contrato histórico). Sin bloque cerrado (caso sin cerrar)
    //    se devuelve vacío: jamás se filtra el monólogo.
    if (!limpio && habiaCerrado) {
        limpio = t.replace(/<\/?think>|<\/?thought>|<\|thought\|>/gi, '')
            .replace(/\breasoning process\s*:[^\n]*/gi, '').trim();
    }
    return limpio;
}

/**
 * ¿Este texto ES un monólogo de razonamiento crudo (y no una respuesta)?
 * Marcadores típicos del CoT en inglés que JAMÁS deben llegar a una burbuja.
 */
function esRazonamientoCrudo(texto) {
    const t = String(texto || '');
    if (/<think>|<thought>|<\|thought\|>/i.test(t)) return true;
    return /thinking process|analyze the request|determine persona|draft potential|chain[- ]of[- ]thought|let'?s break (?:this|it) down|\*\*analyze|my reasoning:/i.test(t);
}

module.exports = { sinMonologo, esRazonamientoCrudo };
