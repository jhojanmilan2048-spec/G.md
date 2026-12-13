/**
 * WEBERA (E11d) — «crea una página web sobre X» de VERDAD.
 *
 * Nació de una fabulación: el chat dijo «creando una página web sobre
 * mí…» sin tener manos para hacerlo, y el usuario se quedó buscando un
 * archivo que no existía. Regla de la casa: si Marionett lo dice, tiene
 * que poder hacerlo. Ahora puede:
 *
 *  - El cerebro redacta el CONTENIDO (JSON con secciones, datos
 *    concretos, nada de relleno).
 *  - El HTML lo arma ESTE código, determinista: paleta museo de noche
 *    (la de las presentaciones E13b6), CSS embebido, cero dependencias
 *    de internet. Se guarda en Documentos\Marionett y se abre en el
 *    navegador predeterminado.
 *  - «sobre ti / sobre ti misma» → la página es sobre Marionett.
 *
 * io = { consultar, carpetaSalida, existe, escribir, abrir, avisar }.
 */
'use strict';

/* ------------------------------------------------------------------ */
/* Órdenes                                                             */
/* ------------------------------------------------------------------ */

const RE_WEB = /^(?:crea(?:me)?|haz(?:me)?|genera(?:me)?|arma(?:me)?|dise[nñ]a(?:me)?)\s+(?:una?\s+)?p[aá]gina\s+(?:web\s+)?(?:sobre|de|del|acerca\s+de)\s+(.+)$/i;

const SOBRE_MI = /^(?:ti(?:\s+misma?)?|ti\s+mismo|marionett)$/i;

/** Texto → { tema } o null. */
function interpretar(texto) {
    const limpio = String(texto || '').trim().replace(/[.!?¡¿]+$/, '').trim();
    const m = RE_WEB.exec(limpio);
    if (!m) return null;
    let tema = m[1].trim();
    if (SOBRE_MI.test(tema)) {
        tema = 'Marionett: la asistente de escritorio con carácter que vive en la PC del usuario ' +
            '(avatar que pasea por la pantalla, habla, busca en internet, crea documentos y cuida el disco)';
    }
    return { tema };
}

/* ------------------------------------------------------------------ */
/* El cerebro redacta; aquí se valida                                  */
/* ------------------------------------------------------------------ */

const SISTEMA_DISENADORA =
    'Eres la redactora web de Marionett. Te dan UN tema y escribes el contenido de una página ' +
    'web de UNA sola pantalla larga. Respondes SOLO JSON válido, sin markdown:\n' +
    '{"titulo":"…","eslogan":"frase corta con gancho","secciones":[{"titulo":"…",' +
    '"parrafos":["…"],"puntos":["…"]}],"cierre":"una línea final"}\n' +
    'REGLAS: 3 a 5 secciones; cada sección lleva 1–2 párrafos y 0–4 puntos; cada punto y ' +
    'párrafo con un DATO CONCRETO (año, lugar, medida, autor o cifra) — prohibido el relleno ' +
    'genérico tipo «es muy importante». Español natural. Nada de HTML dentro de los textos.';

/** JSON del cerebro → libro validado o null (con el porqué para el aviso). */
function validarLibro(json) {
    if (!json || typeof json !== 'object') return null;
    const titulo = typeof json.titulo === 'string' ? json.titulo.trim() : '';
    if (!titulo) return null;
    const secciones = [];
    for (const s of Array.isArray(json.secciones) ? json.secciones : []) {
        if (!s || typeof s.titulo !== 'string' || !s.titulo.trim()) continue;
        const parrafos = (Array.isArray(s.parrafos) ? s.parrafos : []).filter((p) => typeof p === 'string' && p.trim().length >= 20);
        const puntos = (Array.isArray(s.puntos) ? s.puntos : []).filter((p) => typeof p === 'string' && p.trim().length >= 8);
        if (!parrafos.length && !puntos.length) continue;      // regla E13: ninguna sección vacía
        secciones.push({ titulo: s.titulo.trim(), parrafos, puntos: puntos.slice(0, 4) });
    }
    if (secciones.length < 2) return null;
    return {
        titulo,
        eslogan: typeof json.eslogan === 'string' ? json.eslogan.trim() : '',
        secciones: secciones.slice(0, 5),
        cierre: typeof json.cierre === 'string' ? json.cierre.trim() : ''
    };
}

/* ------------------------------------------------------------------ */
/* HTML determinista (paleta museo de noche, cero dependencias)        */
/* ------------------------------------------------------------------ */

function escaparHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function construirHtml(libro) {
    const e = escaparHtml;
    const secciones = libro.secciones.map((s, i) => `
  <section${i % 2 ? ' class="alterna"' : ''}>
    <h2>${e(s.titulo)}</h2>
${s.parrafos.map((p) => '    <p>' + e(p) + '</p>').join('\n')}
${s.puntos.length ? '    <ul>\n' + s.puntos.map((p) => '      <li>' + e(p) + '</li>').join('\n') + '\n    </ul>' : ''}
  </section>`).join('\n');
    return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(libro.titulo)}</title>
<style>
  :root { --fondo:#0E1A23; --panel:#132430; --oro:#C9A961; --oro2:#E7CE92; --tinta:#E8E3D8; }
  * { margin:0; padding:0; box-sizing:border-box; }
  body { background:var(--fondo); color:var(--tinta); font-family:Georgia,'Times New Roman',serif; line-height:1.7; }
  header { padding:72px 24px 56px; text-align:center; border-bottom:3px double var(--oro);
           background:linear-gradient(180deg,#0A141B 0%,var(--fondo) 100%); }
  header h1 { color:var(--oro2); font-size:2.6em; letter-spacing:.5px; }
  header p.eslogan { color:var(--oro); font-style:italic; margin-top:14px; font-size:1.15em; }
  main { max-width:860px; margin:0 auto; padding:24px; }
  section { padding:34px 28px; margin:26px 0; background:var(--panel); border-left:4px solid var(--oro);
            border-radius:6px; }
  section.alterna { border-left:none; border-right:4px solid var(--oro); }
  h2 { color:var(--oro2); margin-bottom:12px; font-size:1.5em; }
  p { margin:10px 0; }
  ul { margin:12px 0 0 22px; }
  li { margin:7px 0; }
  li::marker { color:var(--oro); }
  footer { text-align:center; padding:34px 24px 44px; color:var(--oro); border-top:3px double var(--oro);
           margin-top:30px; font-style:italic; }
</style>
</head>
<body>
<header>
  <h1>${e(libro.titulo)}</h1>
${libro.eslogan ? '  <p class="eslogan">' + e(libro.eslogan) + '</p>' : ''}
</header>
<main>
${secciones}
</main>
<footer>${libro.cierre ? e(libro.cierre) + ' — ' : ''}Hecha por Marionett ✦</footer>
</body>
</html>
`;
}

/** Nombre de archivo sano a partir del tema. */
function nombreSano(tema) {
    const base = String(tema).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'pagina';
    return 'web-' + base + '.html';
}

/* ------------------------------------------------------------------ */
/* Flujo                                                               */
/* ------------------------------------------------------------------ */

let tareaEnCurso = Promise.resolve();

function extraerJson(texto) {
    const m = /\{[\s\S]*\}/.exec(String(texto || ''));
    if (!m) return null;
    try { return JSON.parse(m[0]); } catch (_e) { return null; }
}

function procesarMensaje(config, texto, io) {
    const orden = interpretar(texto);
    if (orden === null) return null;
    if (!io || typeof io.consultar !== 'function') {
        return 'Para diseñar una página web necesito un cerebro conectado (Groq u Ollama).';
    }
    tareaEnCurso = (async () => {
        try {
            const r = await io.consultar(SISTEMA_DISENADORA, 'TEMA DE LA PÁGINA: ' + orden.tema);
            if (!r || !r.ok) { io.avisar('Mi cerebro no respondió y sin él no hay página. ' + ((r && r.texto) || '')); return; }
            const libro = validarLibro(extraerJson(r.texto));
            if (!libro) { io.avisar('El contenido que redactó mi cerebro vino incompleto (menos de 2 secciones con sustancia). Repíteme la orden y lo intento de nuevo.'); return; }
            const html = construirHtml(libro);
            const carpeta = io.carpetaSalida();
            let nombre = nombreSano(orden.tema);
            let ruta = carpeta + require('path').sep + nombre;
            for (let i = 2; io.existe(ruta) && i < 50; i++) {
                ruta = carpeta + require('path').sep + nombre.replace(/\.html$/, '-' + i + '.html');
            }
            io.escribir(ruta, html);
            const abierta = await io.abrir(ruta);
            io.avisar('Tu página web está lista: «' + libro.titulo + '» con ' + libro.secciones.length +
                ' secciones.\nArchivo: ' + ruta + (abierta ? '\nYa la abrí en tu navegador.' : '\nÁbrela con doble clic.'));
        } catch (e) {
            io.avisar('La página tropezó a medio camino: ' + String((e && e.message) || e).slice(0, 120));
        }
    })();
    return 'Diseñando tu página web sobre ' + orden.tema.split(':')[0].trim() + '… te aviso con la ruta en cuanto esté.';
}

module.exports = {
    interpretar, validarLibro, construirHtml, escaparHtml, nombreSano,
    SISTEMA_DISENADORA, procesarMensaje, esperarTarea: () => tareaEnCurso
};
