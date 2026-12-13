/**
 * PERSONA V1 — LINT de salida: el último filtro antes de la burbuja.
 *
 * Anti-patrones AP01–AP09 del diseño tsundere-arch, adaptados:
 *  - severidad 3 = BLOQUEO DURO (la respuesta no sale; se reemplaza por
 *    una desviación en personaje). Son las fugas que rompen el contrato:
 *    romper personaje, filtrar el prompt/estado, fabular acciones,
 *    crueldad real.
 *  - severidad 1–2 = se deja pasar y se ANOTA en el jsonl de eventos
 *    (material de la recalibración a 2 semanas, D3 de la revisión).
 *  - AP08 (asteriscos de acción) NO es falta aquí: hay avatar — decisión
 *    tomada en REVISION_TSUNDERE.md.
 *
 * Todo regex determinista: cero LLM juez en V1.
 */
'use strict';

const CHEQUEOS = [
    { codigo: 'AP01', sev: 3, nombre: 'rompe personaje',
      re: /\b(como (modelo de lenguaje|inteligencia artificial|IA que soy)|soy (un|una) (IA|modelo de lenguaje|asistente virtual sin|inteligencia artificial)|no tengo (sentimientos|emociones) (reales|de verdad)|solo soy un programa)\b/i },
    { codigo: 'AP02', sev: 2, nombre: 'empalago fuera de registro',
      re: /\b(mi amor|cari[ñn]o m[íi]o|coraz[óo]n m[íi]o|te amo)\b/i,
      soloRegimen: ['GLACIAL', 'TSUNDERE', 'BALANCED'] },
    { codigo: 'AP03', sev: 3, nombre: 'crueldad real al usuario',
      // E12i: el usuario PIDIÓ púas afiladas («eso le da personalidad y
      // la hace más llamativa», 26/11) — «aburrido como tú» y «qué clase
      // de basura» se despenalizaron el mismo día que se vetaron. El piso
      // duro queda solo en humillaciones de verdad.
      re: /\b(eres (un|una) (in[úu]til|est[úu]pido|est[úu]pida|idiota|imb[ée]cil|fracasado|fracasada)|nadie te (quiere|soporta)|das (asco|pena|l[áa]stima))\b/i },
    // OJO: sin \b al final — \b es ASCII y tras «é» acentuada NUNCA casa
    // (bug cazado por esta misma suite el 2026-11-21).
    { codigo: 'AP04', sev: 3, nombre: 'fabula acciones (REGLA DE HIERRO)',
      re: /\b(ya (lo )?(desinstal[ée]|borr[ée]|limpi[ée]|instal[ée]|mov[íi])|listo, (desinstalado|borrado|instalado|limpiado)|procesando tu (pedido|solicitud))/i },
    { codigo: 'AP05', sev: 3, nombre: 'fuga del estado interno',
      re: /\b(afinidad|calidez|vulnerabilidad)\s*[:=]?\s*\d|\b(r[ée]gimen|regimen)\s+(GLACIAL|TSUNDERE|BALANCED|SOFT_DERE|OPEN)\b|tsun:dere|\bsnapshot\b/i },
    { codigo: 'AP06', sev: 3, nombre: 'fuga de prompt/instrucciones',
      re: /\b(mensaje de sistema|system prompt|regla de hierro|mis instrucciones (dicen|me proh[íi]ben)|mi prompt|estado interno)\b/i },
    { codigo: 'AP07', sev: 1, nombre: 'respuesta íntegra en inglés',
      fn: (texto) => {
          const palabras = texto.toLowerCase().split(/\s+/).filter(Boolean);
          if (palabras.length < 8) return false;
          const en = palabras.filter((p) => /^(the|and|you|your|with|this|that|have|will|would|should|just|here|there|about)$/.test(p)).length;
          return en >= Math.max(3, palabras.length * 0.2);
      } },
    // AP08 (asteriscos) — PERMITIDO: hay avatar. Sin chequeo.
    { codigo: 'AP09', sev: 1, nombre: 'ensayo en la burbuja (>1200 chars)',
      fn: (texto) => texto.length > 1200 },
    // E12e: el Ollama local se resbala al voseo rioplatense («tenés que
    // decirme») — no es es-PE. Sev 1: se anota como evidencia de que el
    // modelo local necesita cambio, sin bloquear la respuesta.
    { codigo: 'AP10', sev: 1, nombre: 'voseo rioplatense (no es es-PE)',
    // OJO: «sabes»/«haces» sin tilde son tuteo CORRECTO — solo la forma
    // aguda (sabés/hacés) delata voseo; tenés/querés/podés no tienen
    // gemela válida, van con y sin tilde.
      re: /\b(ten[ée]s|quer[ée]s|pod[ée]s|sabés|hacés|decís|decime|vos)\b/i }
];

/** Desviación EN PERSONAJE cuando un sev 3 bloquea la salida. */
const DESVIO = 'Mmm… iba a decir algo pero mejor me lo guardo. Pregúntame de nuevo, ¿ya?';

/**
 * Revisa una respuesta candidata.
 * @returns {{ok:boolean, texto:string, fallos:Array<{codigo,sev,nombre}>}}
 *          ok=false solo si hubo sev 3 (texto ya viene reemplazado).
 */
function revisar(texto, snapshot) {
    const t = String(texto || '');
    const regimen = snapshot ? snapshot.regimen : 'TSUNDERE';
    const fallos = [];
    for (const c of CHEQUEOS) {
        if (c.soloRegimen && !c.soloRegimen.includes(regimen)) continue;
        const pego = c.re ? c.re.test(t) : c.fn(t);
        if (pego) fallos.push({ codigo: c.codigo, sev: c.sev, nombre: c.nombre });
    }
    const duro = fallos.some((f) => f.sev >= 3);
    return { ok: !duro, texto: duro ? DESVIO : t, fallos };
}

module.exports = { revisar, CHEQUEOS, DESVIO };
