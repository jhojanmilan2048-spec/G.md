/**
 * E6b — LA PROGRAMADORA: «programa: una app de lista de tareas» →
 * el cerebro más potente disponible escribe el proyecto COMPLETO en una
 * CARPETA JAULA, lo ejecuta, lee el error y se corrige solo (hasta N
 * rondas). Nada se escribe fuera de la jaula; solo se ejecutan node y
 * python; sin instalación de paquetes (librerías estándar).
 *
 * Contrato con el cerebro (JSON estricto, parser tolerante):
 *   {"nombre":"lista-tareas","archivos":[{"ruta":"index.html","contenido":"…"}],
 *    "ejecutar":"node servidor.js" | "python main.py" | "",
 *    "listo":true|false, "notas":"…"}
 *
 * Todo el mundo exterior se INYECTA (io): se prueba completo con un
 * cerebro de mentira, sin red y sin Windows.
 */
'use strict';

const RONDAS_DEFECTO = 3;
const MAX_ARCHIVOS = 30;
const MAX_BYTES_ARCHIVO = 300 * 1024;

/** «programa: …» (texto CRUDO: el pedido conserva mayúsculas y puntos). */
function interpretarOrden(textoCrudo) {
    const m = /^\s*programa[:,]\s*(.+)$/is.exec(String(textoCrudo || '').trim());
    if (!m || m[1].trim().length < 5) return null;
    return { pedido: m[1].trim() };
}

const ENCARGO_SISTEMA = [
    'Eres la Programadora de Marionett: escribes programas COMPLETOS y FUNCIONALES',
    'en español (Perú) para una PC con Windows. Respondes SOLO un JSON:',
    '{"nombre":"<kebab-case corto>","archivos":[{"ruta":"<relativa>","contenido":"<código completo>"}],',
    '"ejecutar":"<node archivo.js | python archivo.py | vacío si es HTML puro>",',
    '"listo":true,"notas":"<cómo usarlo, 1-3 líneas>"}.',
    'Reglas: rutas RELATIVAS simples (sin .., sin C:, sin \\\\); código COMPLETO (nunca',
    '«// resto igual»); SOLO librerías estándar de node/python o HTML/CSS/JS de navegador',
    '(sin npm install, sin pip install); si es una app visual, prefiere UN index.html',
    'autocontenido (CSS y JS adentro) — se abre con doble clic; comentarios en español.',
    'Si te paso un ERROR de ejecución, corrige y devuelve el MISMO JSON con los archivos',
    'arreglados (todos los que cambien, completos). Nada de texto fuera del JSON.'
].join(' ');

/** Bloques {…} balanceados (los modelos escoltan su JSON con prosa). */
function candidatosJson(crudo) {
    const s = String(crudo || '').replace(/```[a-z]*\n?/gi, '');
    const lista = [];
    for (let i = 0; i < s.length; i++) {
        if (s[i] !== '{') continue;
        let prof = 0, enCadena = false, escape = false;
        for (let j = i; j < s.length; j++) {
            const ch = s[j];
            if (escape) { escape = false; continue; }
            if (ch === '\\') { escape = true; continue; }
            if (ch === '"') { enCadena = !enCadena; continue; }
            if (enCadena) continue;
            if (ch === '{') prof++;
            else if (ch === '}') {
                prof--;
                if (!prof) { lista.push(s.slice(i, j + 1)); i = j; break; }
            }
        }
    }
    return lista;
}

/** ¿La ruta es segura dentro de la jaula? (sin fugas ni rarezas) */
function rutaSegura(ruta) {
    const r = String(ruta || '').trim();
    if (!r || r.length > 180) return false;
    if (/^[a-zA-Z]:|^[\\/]/.test(r)) return false;        // absolutas
    if (r.includes('..')) return false;                    // escapes
    if (/[<>:"|?*\0]/.test(r)) return false;               // ilegales en Windows
    return /^[\w\-. \/]+$/.test(r);
}

/** Valida y normaliza el plan del cerebro. {plan} o {error}. */
function validarPlan(json) {
    if (!json || typeof json !== 'object') return { error: 'no es un objeto' };
    const nombre = String(json.nombre || 'proyecto').toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'proyecto';
    const archivos = Array.isArray(json.archivos) ? json.archivos : [];
    if (!archivos.length) return { error: 'no trajo archivos' };
    if (archivos.length > MAX_ARCHIVOS) return { error: 'demasiados archivos (' + archivos.length + ')' };
    const limpios = [];
    for (const a of archivos) {
        const ruta = String((a && a.ruta) || '');
        const contenido = String((a && a.contenido) || '');
        if (!rutaSegura(ruta)) return { error: 'ruta insegura: «' + ruta.slice(0, 60) + '»' };
        if (Buffer.byteLength(contenido, 'utf8') > MAX_BYTES_ARCHIVO) {
            return { error: 'archivo gigante: ' + ruta };
        }
        limpios.push({ ruta: ruta.replace(/\\/g, '/'), contenido });
    }
    let ejecutar = String(json.ejecutar || '').trim();
    if (ejecutar) {
        const m = /^(node|python)\s+([\w\-. \/]+)$/.exec(ejecutar);
        if (!m || !rutaSegura(m[2])) return { error: 'orden de ejecución no permitida: «' + ejecutar.slice(0, 60) + '»' };
        ejecutar = m[1] + ' ' + m[2];
    }
    return {
        plan: {
            nombre, archivos: limpios, ejecutar,
            notas: String(json.notas || '').slice(0, 500)
        }
    };
}

/** Lee la respuesta del cerebro → plan validado o null. */
function interpretarPlan(texto) {
    for (const candidato of candidatosJson(texto)) {
        let json;
        try { json = JSON.parse(candidato); } catch (_e) { continue; }
        const v = validarPlan(json);
        if (v.plan) return v.plan;
    }
    return null;
}

function promptInicial(pedido) {
    return 'PEDIDO DEL USUARIO: ' + pedido + '\n\nResponde SOLO el JSON del proyecto completo.';
}

function promptCorreccion(pedido, plan, resultado) {
    return 'PEDIDO DEL USUARIO: ' + pedido +
        '\n\nTu proyecto «' + plan.nombre + '» FALLÓ al ejecutar `' + plan.ejecutar + '`.' +
        '\nCÓDIGO DE SALIDA: ' + resultado.codigo +
        '\nSALIDA DE ERROR (recortada):\n' + String(resultado.stderr || resultado.stdout || '(vacía)').slice(0, 3000) +
        '\n\nCorrige y responde SOLO el JSON con TODOS los archivos que cambien (completos).';
}

/**
 * El ciclo completo. io = {
 *   pensar(sistema, prompt) -> {ok, texto},
 *   escribir(nombreProyecto, archivos) -> {ok, carpeta, detalle?},
 *   ejecutar(carpeta, orden) -> {ok, codigo, stdout, stderr},
 *   avisar(texto)
 * }. Devuelve {ok, texto, carpeta, rondas}.
 */
async function programar(pedido, io, opciones) {
    const rondasMax = (opciones && opciones.rondas) || RONDAS_DEFECTO;
    const avisar = io.avisar || (() => {});
    let plan = null, carpeta = null, ultimo = null;

    for (let ronda = 1; ronda <= rondasMax; ronda++) {
        const prompt = ronda === 1 ? promptInicial(pedido) : promptCorreccion(pedido, plan, ultimo);
        const r = await io.pensar(ENCARGO_SISTEMA, prompt);
        if (!r.ok) return { ok: false, texto: 'Mi cerebro programador no respondió: ' + String(r.texto || '').slice(0, 140), rondas: ronda };
        const nuevo = interpretarPlan(r.texto);
        if (!nuevo) {
            if (ronda === 1) return { ok: false, texto: 'El cerebro no devolvió un proyecto válido; reintenta o cambia de nube («usa coarena»).', rondas: ronda };
            break; // en corrección: nos quedamos con lo que hay y confesamos
        }
        plan = nuevo;
        const esc = await io.escribir(plan.nombre, plan.archivos);
        if (!esc.ok) return { ok: false, texto: 'No pude escribir en la jaula: ' + (esc.detalle || ''), rondas: ronda };
        carpeta = esc.carpeta;
        avisar('Ronda ' + ronda + '/' + rondasMax + ': escribí ' + plan.archivos.length +
               ' archivo(s) de «' + plan.nombre + '»' + (plan.ejecutar ? '; lo pruebo con `' + plan.ejecutar + '`…' : '.'));

        if (!plan.ejecutar) {
            return {
                ok: true, carpeta, rondas: ronda,
                texto: '¡Proyecto «' + plan.nombre + '» listo! (' + plan.archivos.length + ' archivos, sin ejecución: es web/estático). ' +
                       'Carpeta: ' + carpeta + (plan.notas ? '\nNotas: ' + plan.notas : '') +
                       '\nÁbrelo con doble clic en ' + (plan.archivos.find((a) => /\.html?$/i.test(a.ruta)) || plan.archivos[0]).ruta + '.'
            };
        }
        ultimo = await io.ejecutar(carpeta, plan.ejecutar);
        if (ultimo.ok && ultimo.codigo === 0) {
            return {
                ok: true, carpeta, rondas: ronda,
                texto: '¡Programa «' + plan.nombre + '» FUNCIONANDO a la ronda ' + ronda + '! ' +
                       'Carpeta: ' + carpeta + '\nLo corrí con `' + plan.ejecutar + '` y terminó sin errores.' +
                       (String(ultimo.stdout || '').trim() ? '\nSu salida (recorte):\n' + String(ultimo.stdout).trim().slice(0, 600) : '') +
                       (plan.notas ? '\nNotas: ' + plan.notas : '')
            };
        }
        avisar('Ronda ' + ronda + ': falló (código ' + ultimo.codigo + '). Le paso el error al cerebro para que se corrija…');
    }

    return {
        ok: false, carpeta, rondas: rondasMax,
        texto: 'Agoté ' + rondasMax + ' rondas sin dejarlo corriendo. El código quedó en ' + (carpeta || 'la jaula') +
               ' con su último error:\n' + String((ultimo && (ultimo.stderr || ultimo.stdout)) || '(sin salida)').slice(0, 500) +
               '\nPuedes pedírmelo con otras palabras o con otra nube («usa coarena» / «usa sambanova»).'
    };
}

/**
 * Pensar con RESPALDO (lección de campo 2026-11-21: un 402 de Coarena
 * mataba el encargo entero). Recorre los candidatos [{id, pensar}] en
 * orden de poder: si uno falla, AVISA y prueba el siguiente; solo se
 * rinde cuando el último también falla. Una vez que uno responde bien,
 * se queda con él (consistencia entre rondas).
 */
function pensarConRespaldo(candidatos, avisar) {
    const aviso = avisar || (() => {});
    let actual = 0;
    return {
        idActual: () => (candidatos[actual] ? candidatos[actual].id : '(ninguno)'),
        pensar: async (sistema, prompt) => {
            let r = { ok: false, texto: 'sin cerebros candidatos' };
            while (actual < candidatos.length) {
                r = await candidatos[actual].pensar(sistema, prompt);
                if (r.ok) return r;
                if (actual + 1 < candidatos.length) {
                    aviso('El cerebro ' + candidatos[actual].id + ' falló: ' +
                          String(r.texto || '').slice(0, 120) +
                          ' — sigo con ' + candidatos[actual + 1].id + '…');
                    actual++;
                    continue;
                }
                return r;
            }
            return r;
        }
    };
}

module.exports = {
    RONDAS_DEFECTO, ENCARGO_SISTEMA, pensarConRespaldo,
    interpretarOrden, candidatosJson, rutaSegura, validarPlan, interpretarPlan,
    promptInicial, promptCorreccion, programar
};
