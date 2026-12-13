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
    if (!/<think>/i.test(t)) return t;
    const despues = t.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
    return despues || t.replace(/<\/?think>/gi, '').trim();
}

/**
 * ¿Este texto ES un monólogo de razonamiento crudo (y no una respuesta)?
 * Marcadores típicos del CoT en inglés que JAMÁS deben llegar a una burbuja.
 */
function esRazonamientoCrudo(texto) {
    const t = String(texto || '');
    if (/<think>/i.test(t)) return true;
    return /thinking process|analyze the request|determine persona|draft potential|chain[- ]of[- ]thought|let'?s break (?:this|it) down|\*\*analyze|my reasoning:/i.test(t);
}

module.exports = { sinMonologo, esRazonamientoCrudo };
