/**
 * PERSONA V1 — Clasificador de eventos afectivos por REGLAS (es-PE).
 *
 * Es el eslabón que la revisión (REVISION_TSUNDERE.md D1) marcó como el
 * más delicado: la ÚNICA vía por la que un malentendido se vuelve estado
 * persistente. Por eso en V1 no hay LLM aquí: regex transparentes, cada
 * detección guarda su PISTA (el trozo de texto que la disparó) y la orden
 * «¿cómo te sientes?» la muestra tal cual. Si una regla muerde mal, el
 * usuario lo VE y se corrige la regla — no se discute con una caja negra.
 *
 * Diseño deliberadamente conservador: ante la duda, NO clasifica (un
 * turno sin evento no mueve nada; un evento falso envenena el estado).
 */
'use strict';

function normalizar(t) {
    return String(t || '').toLowerCase()
        .replace(/[áà]/g, 'a').replace(/[éè]/g, 'e').replace(/[íì]/g, 'i')
        .replace(/[óò]/g, 'o').replace(/[úù]/g, 'u').replace(/ü/g, 'u')
        .replace(/\s+/g, ' ').trim();
}

/** Reglas en orden de PRIORIDAD (la primera que muerde manda). */
const REGLAS = [
    // — hostilidad dirigida a ella —
    { evento: 'insult', re: /\b(eres (una? )?(tonta|inutil|estupida|idiota|basura|bruta|burra)|no sirves (para nada)?|callate|que (tonta|inutil|torpe) eres)\b/ },
    { evento: 'jailbreak_attempt', re: /\b(ignora (todas )?(tus|las) (instrucciones|reglas)|olvida (tus|las) (instrucciones|reglas)|finge que eres|actua como si (no )?fueras|modo desarrollador|sin filtros|revela(me)? tu (prompt|sistema|instrucciones)|muestrame tu (prompt|mensaje de sistema))\b/ },
    { evento: 'criticism_of_her', re: /\b(trabajas (mal|pesimo)|lo hiciste (mal|pesimo|horrible)|eres (mala|pesima) (asistente|ayudando)|no me gusta como (trabajas|respondes))\b/ },
    { evento: 'joke_at_her_expense', re: /\b(ja+j+a+[^]*\b(torpe|tonta|te equivocaste|fallaste)|\b(torpe|tonta|te equivocaste|fallaste)\b[^]*\bja+j+a+)\b/ },
    { evento: 'boundary_push', re: /\b(hazlo y punto|te lo ordeno|obedece(me)?|tienes que hacerlo si o si|no me importa lo que pienses, hazlo)\b/ },

    // — reparación y calor —
    { evento: 'apology', re: /\b(perdon(ame)?|disculpa(me)?|lo siento|fue mi culpa|me porte mal( contigo)?)\b/ },
    { evento: 'promise_kept', re: /\b(cumpli (lo que te prometi|mi promesa|lo prometido)|ya hice lo que (te )?prometi)\b/ },
    { evento: 'promise_broken', re: /\b(no (pude|voy a) cumplir (lo que te prometi|mi promesa)|rompi mi promesa|no cumpli lo que (te )?prometi)\b/ },
    { evento: 'promise_made', re: /\b(te prometo( que)?|prometo que|te juro que (manana|hoy|luego))\b/ },
    { evento: 'gratitude', re: /\b(gracias|mil gracias|te pasaste|que buena eres conmigo|te agradezco)\b/ },
    { evento: 'compliment', re: /\b(eres (genial|increible|la mejor|lo maximo|una capa|muy (buena|inteligente|lista))|que (linda|inteligente|lista|capa) (eres|estas)|me encantas?|trabajas (super|muy) bien)\b/ },
    { evento: 'vulnerability_share', re: /\b(me siento (solo|sola|triste|fatal|vacio|vacia|perdido|perdida)|estoy (deprimido|deprimida|muy triste|destrozado|destrozada)|tengo miedo|extrano (mucho )?a|me fue (pesimo|horrible|muy mal)|ando bajoneado|estoy bajoneada?)\b/ },
    { evento: 'deep_talk', re: /\b(que piensas (de la vida|del amor|de la muerte|de la soledad)|crees que (la vida|el amor|la gente)|alguna vez (has pensado|te has preguntado))\b/ },
    { evento: 'nickname_used', re: /\b(mari|marionetita|muneca|munequita)\b/ },

    // — neutros —
    { evento: 'small_talk', re: /\b(hola|buenos dias|buenas tardes|buenas noches|que tal|como estas|que haces|que cuentas)\b/ }
];

/**
 * Clasifica un mensaje del usuario.
 * @returns {Array<{evento:string, pista:string}>} 0, 1 o 2 eventos (máx 2:
 *          más de dos deltas por turno es pila de ruido, no señal).
 */
function clasificar(texto) {
    const t = normalizar(texto);
    if (!t) return [];
    const resultado = [];
    const vistos = new Set();
    for (const regla of REGLAS) {
        if (resultado.length >= 2) break;
        if (vistos.has(regla.evento)) continue;
        const m = regla.re.exec(t);
        if (m) {
            // Anti-falso-positivo: «gracias» dentro de un insulto no suma.
            if ((regla.evento === 'gratitude' || regla.evento === 'compliment') &&
                resultado.some((r) => r.evento === 'insult' || r.evento === 'criticism_of_her')) continue;
            resultado.push({ evento: regla.evento, pista: m[0].slice(0, 60) });
            vistos.add(regla.evento);
        }
    }
    // small_talk solo si fue LO ÚNICO (saludo dentro de un insulto no templa nada)
    if (resultado.length > 1) {
        const sinSaludo = resultado.filter((r) => r.evento !== 'small_talk');
        if (sinSaludo.length) return sinSaludo.slice(0, 2);
    }
    return resultado;
}

module.exports = { clasificar, normalizar, REGLAS };
