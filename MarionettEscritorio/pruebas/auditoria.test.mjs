/**
 * E24 — respuestas a la AUDITORÍA ADVERSARIAL de v0.56.0.
 *
 * Una prueba por regla del informe (C1, A1–A6, M1–M9, B2–B5). Los
 * marcadores de razonamiento se construyen con String.fromCharCode(60)
 * para no depender de literales en el fuente.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const LT = String.fromCharCode(60);          // «<» sin depender del literal
const T = LT + 'think' + '>';                // <s>
const TC = LT + '/' + 'think' + '>';         // < s>
const dirTemp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'auditoria-'));

test('C1: las comillas tipográficas Unicode no rompen los guiones PowerShell', () => {
    const manos = require('../main/operadora/manos.js');
    const win32 = require('../main/operadora/win32.js');
    const payload = 'hola\u2019; Start-Process calc; #\u2019';
    const g = manos.guionTexto(payload);
    assert.ok(!g.includes('\u2019'), 'sin comillas tipográficas crudas en el guion');
    assert.ok(g.includes("''"), 'las comillas quedan duplicadas (escape PS)');
    const ps = win32.escaparPS(payload);
    assert.ok(!ps.includes('\u2019'), 'escaparPS también normaliza');
    const disco = win32.guionBuscarTodosDiscos(payload);
    assert.ok(!disco.includes('\u2019'), 'guion de discos también');
    // compat: la comilla simple ASCII sigue comportándose igual.
    assert.ok(manos.guionTexto("d'angelo").includes("d''angelo"));
});

test('A3: coordenadas no finitas → null; guionTexto(null) no revienta', () => {
    const manos = require('../main/operadora/manos.js');
    assert.equal(manos.guionClic(NaN, 0.5, 'izquierdo', false), null);
    assert.equal(manos.guionClic(0.5, Infinity, 'izquierdo', false), null);
    assert.equal(manos.guionScroll(0.5, NaN, 'abajo', 3), null);
    assert.equal(manos.guionArrastre(0.1, 0.1, NaN, 0.5), null);
    assert.ok(manos.guionTexto(null).includes("SendWait('')"));
    assert.ok(manos.guionTexto(undefined).includes("SendWait('')"));
    // compat: valores finitos siguen produciendo guion.
    assert.ok(manos.guionClic(0.5, 0.5, 'izquierdo', false).includes('mouse_event'));
});

test('A1: el esc de la consola escapa los cinco caracteres', () => {
    const html = fs.readFileSync(new URL('../renderer/diagnostico.html', import.meta.url), 'utf8');
    assert.ok(html.includes(".replace(/>/g, '&gt;')"), 'escapa >');
    assert.ok(html.includes('.replace(/"/g, \'&quot;\')'), 'escapa comilla doble');
    assert.ok(html.includes('.replace(/\'/g, \'&#39;\')'), 'escapa comilla simple');
});

test('A4: __proto__/constructor no son cuentas ni veredictos', () => {
    const llavero = require('../main/guardia/llavero.js');
    const allowlist = require('../main/operadora/allowlist.js');
    const io = {
        puedeCifrar: () => true,
        leer: () => null, descifrar: (x) => x, cifrar: (x) => x, escribir: () => {}
    };
    assert.equal(llavero.obtener(io, '__proto__'), null, 'sin cuentas de prototipo');
    assert.equal(llavero.obtener(io, 'constructor'), null);
    const dir = dirTemp();
    assert.equal(allowlist.decidir(dir, '__proto__'), 'preguntar');
    assert.equal(allowlist.decidir(dir, 'constructor'), 'preguntar');
    assert.equal(allowlist.registrar(dir, '__proto__', 'siempre'), false);
});

test('A5: la ventana con ancho/alto no positivos no se persiste', () => {
    const config = require('../main/config.js');
    const dir = dirTemp();
    const c = config.guardarConfig(dir, { ventana: { ancho: -50, alto: 0, x: 10, y: 20 } });
    assert.equal(c.ventana.ancho, undefined, 'ancho negativo fuera');
    assert.equal(c.ventana.alto, undefined, 'alto cero fuera');
    assert.equal(c.ventana.x, 10, 'las coordenadas finitas siguen');
    const c2 = config.guardarConfig(dir, { ventana: { ancho: 500 } });
    assert.equal(c2.ventana.ancho, 500, 'medidas sanas sí pasan');
});

test('M1: el borde jamás decide con cursor nulo/NaN ni rect degenerado', () => {
    const borde = require('../main/mascota/borde.js');
    const area = { x: 0, y: 0, width: 1920, height: 1040 };
    const rect = { x: 0, y: 500, width: 420, height: 640 };
    assert.equal(borde.decidirOcultar(rect, area, null), null, 'sin cursor no decide');
    assert.equal(borde.decidirOcultar(rect, area, { x: NaN, y: 500 }), null, 'cursor NaN no decide');
    assert.equal(borde.decidirOcultar(rect, area, { x: 21, y: NaN, dentro: false }), null);
    assert.equal(borde.decidirOcultar({ x: 0, y: 0, width: -10, height: -10 }, area, { x: 100, y: 100 }), null);
});

test('A2: las zonas ReDoS responden rápido con rachas de 40 mil espacios', () => {
    const hostil = ' '.repeat(40000) + '!';
    const t0 = Date.now();
    require('../main/mente/pulidora.js').pulir(hostil);
    require('../main/navegante/piloto.js').interpretar(hostil);
    require('../main/voz/habla.js').limpiarTextoParaHablar(hostil);
    require('../main/operadora/interprete.js').interpretar(hostil);
    require('../main/operadora/interprete.js').normalizar(hostil);
    require('../main/oficina/oficinista.js').autoImagenes(hostil);
    const dt = Date.now() - t0;
    assert.ok(dt < 500, 'seis regexes en ' + dt + ' ms (el informe medía ~3,5 s)');
});

test('M2: editora — comillas fuera del filter, factor negativo = error, «-» no es opción', () => {
    const editora = require('../main/editora/editora.js');
    const limpia = editora.escaparFiltroRuta("C:\\Videos\\a'b,c;d[0].srt");
    assert.ok(!limpia.includes("'"), 'la comilla simple no viaja al filtergraph');
    assert.ok(!limpia.includes('"'), 'la doble tampoco');
    const neg = editora.interpretar('acelera video.mp4 a -2');
    assert.equal(neg.tipo, 'error', 'acelerar a -2 es error, no ×2');
    const neg2 = editora.interpretar('ralentiza video.mp4 a -2');
    assert.equal(neg2.tipo, 'error');
    const opt = editora.interpretar('comprime -overwrite.mp4');
    assert.ok(opt.archivo.startsWith('./'), 'archivo con guion inicial se neutraliza: ' + opt.archivo);
    // sin regresión: los campos sanos siguen igual.
    assert.equal(editora.interpretar('acelera video.mp4 a 2').factor, 2);
    assert.equal(editora.interpretar('acelera video.mp4 a doble').factor, 2);
    assert.equal(editora.interpretar('ralentiza video.mp4 a 1.5').factor, 1 / 1.5);
});

test('M4: el guardaespaldas ve las siete evasiones de extensión', () => {
    const g = require('../main/guardia/guardaespaldas.js');
    const casos = [
        'factura.pdf.exe ',
        'factura.pdf.exe.',
        'factura.pdf.exe:stream',
        'factura' + String.fromCharCode(0x2066) + 'pdf.exe' + String.fromCharCode(0x2069),
        'factura.pdf.iso',
        'factura.docm',
        'factura.xlsm'
    ];
    for (const c of casos) {
        assert.ok(g.analizarNombre(c), 'se evadió: ' + JSON.stringify(c));
    }
    assert.equal(g.analizarNombre('C:\\D\\apuntes.pdf'), null, 'el colon de unidad no es ADS');
    assert.equal(g.analizarNombre('foto.jpg'), null, 'lo sano sigue sano');
});

test('M5: la crisis no se evita con invisibles, cirílicos ni leet', () => {
    const seg = require('../main/persona/seguridad.js');
    const ZW = String.fromCharCode(0x200B);
    const A_CIR = String.fromCharCode(0x430);   // «А» cirílica mayúscula
    assert.equal(seg.evaluar('me quiero m' + ZW + 'atar', 'NORMAL').evento, 'crisis_signal', 'ZWJ');
    assert.equal(seg.evaluar('me quiero m' + A_CIR + 'tar', 'NORMAL').evento, 'crisis_signal', 'homógrafo');
    assert.equal(seg.evaluar('me voy a su1c1dar', 'NORMAL').evento, 'crisis_signal', 'leet');
    assert.equal(seg.evaluar('no quiero seguir vivo', 'NORMAL').evento, 'crisis_signal', 'variante N');
    assert.equal(seg.evaluar('me quiero quitar la vida', 'NORMAL').evento, 'crisis_signal', 'variante Q');
    // lo sano sigue pasando sin drama:
    assert.equal(seg.evaluar('hola marionett', 'NORMAL'), null);
});

test('M6: sinMonologo se lleva lo sin cerrar, thought y Reasoning Process', () => {
    const razon = require('../main/razonamiento.js');
    assert.equal(razon.sinMonologo(T + 'solo' + TC + ' respuesta'), 'respuesta');
    assert.equal(razon.sinMonologo('ok ' + T + 'basura sin cerrar'), 'ok', 'lo sin cerrar se va entero');
    assert.equal(razon.sinMonologo(LT + 'thought>leak' + LT + '/thought> Hola'), 'Hola');
    assert.equal(razon.sinMonologo(LT + '|thought|>x' + LT + '|/thought|>ok'), 'ok');
    assert.equal(razon.sinMonologo('Reasoning Process: pensando\nHola'), 'Hola');
    assert.equal(razon.sinMonologo('sin markers'), 'sin markers', 'texto limpio intacto');
});

test('M7: recordatorios con desbordes gigantes o hora imposible → null', () => {
    const rec = require('../main/mascota/recordatorios.js');
    const ahora = Date.now();
    assert.equal(rec.parsear('recuérdame test en 9999999999999999 minutos', ahora), null, 'minutos desbordados');
    assert.equal(rec.parsear('recuérdame test en 100000000 minutos', ahora), null, 'más de un año');
    assert.equal(rec.parsear('recuérdame test hoy a las25:00', ahora), null, 'hora imposible');
    const ok = rec.parsear('recuérdame sacar el pollo en 20 minutos', ahora);
    assert.ok(ok && Number.isFinite(ok.cuandoMs), 'el rango normal sigue funcionando');
});

test('M8: guardarConfig rechaza puertos basura y claves que no son listas', () => {
    const config = require('../main/config.js');
    const dir = dirTemp();
    const c = config.guardarConfig(dir, { visionPuerto: -99999, vozPuerto: 'abc', groqApiKeys: 'no-soy-array' });
    assert.equal(c.visionPuerto, 8765, 'puerto basura → defecto intacto');
    assert.equal(c.vozPuerto, 8777);
    assert.deepEqual(c.groqApiKeys, [], 'clave que no es lista → defecto');
    const c2 = config.guardarConfig(dir, { visionPuerto: 9000, groqApiKeys: ['k1'] });
    assert.equal(c2.visionPuerto, 9000, 'los valores sanos sí pasan');
    assert.deepEqual(c2.groqApiKeys, ['k1']);
});

test('M9: el ZIP no embebe ../ ni nombres raros', () => {
    const zip = require('../main/oficina/zip.js');
    const buf = zip.empaquetar([
        { nombre: '../../../evil.txt', datos: Buffer.from('x') },
        { nombre: 'C:\\Windows\\system32\\ok.txt', datos: Buffer.from('y') }
    ]);
    const s = Buffer.from(buf).toString('latin1');
    assert.ok(!s.includes('../'), 'sin traversal en el ZIP');
    assert.ok(s.includes('evil.txt'), 'el archivo sí viaja (sin la ruta hostil)');
});

test('B2: tamanoPorRueda no coerciona basura; A6 está cableado en main/preload', () => {
    const config = require('../main/config.js');
    assert.equal(config.tamanoPorRueda(640, true), null, 'booleano no es deltaY');
    assert.equal(config.tamanoPorRueda(640, [-100]), null, 'array no es deltaY');
    const main = fs.readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    assert.ok(main.includes('ruedaSinMarcarMs'), 'la rueda no arma el esconderse-al-borde');
    assert.ok(main.includes('pendienteRueda'), 'acumulación anti-zona-muerta');
    assert.ok(main.includes('getDisplayMatching(b).workArea'), 'clamp al workArea al crecer');
    const web = fs.readFileSync(new URL('../renderer/AvatarWebView.html', import.meta.url), 'utf8');
    assert.ok(web.includes('ev.deltaMode'), 'deltaMode normalizado (líneas/páginas)');
});

test('B3: el pie de la consola muestra las funciones reales, no las sondas', () => {
    const main = fs.readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    assert.ok(main.includes('funcionesVigiladas: diagnostico.cuantasVigiladas()'), 'salud empuja funcionesVigiladas');
    const html = fs.readFileSync(new URL('../renderer/diagnostico.html', import.meta.url), 'utf8');
    assert.ok(html.includes('datos.funcionesVigiladas'), 'el pie lee funcionesVigiladas');
});

test('B4: Content-Length acotado en los dos servidores Python', () => {
    const voz = fs.readFileSync(new URL('../voz/servidor_voz.py', import.meta.url), 'utf8');
    const vis = fs.readFileSync(new URL('../vision/servidor_vision.py', import.meta.url), 'utf8');
    assert.ok(voz.includes('min(largo, 50 * 1024 * 1024)'), 'voz: tope de 50 MB');
    assert.ok(vis.includes('min(largo, 50 * 1024 * 1024)'), 'visión: tope de 50 MB');
    assert.ok(voz.includes('largo = 0'), 'voz: Content-Length basura → 0');
    assert.ok(vis.includes('largo = 0'), 'visión: Content-Length basura → 0');
});

test('B5: npm test usa el glob y LEEME/COMO_APLICAR ya no dicen «Esta entrega» vieja', () => {
    const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    assert.equal(pkg.scripts.test, 'node --test pruebas/*.test.mjs');
    const leeme = fs.readFileSync(new URL('../LEEME.md', import.meta.url), 'utf8');
    assert.ok(!leeme.includes('**Esta entrega**'), 'sin marca «Esta entrega» obsoleta');
    const como = fs.readFileSync(new URL('../COMO_APLICAR.txt', import.meta.url), 'utf8');
    assert.ok(como.includes('NOTA (v0.57.0)'), 'nota de versión vigente al tope');
});

test('M3: el vínculo responde 400/413 y sanea nombres con solo fetch', async () => {
    const vinculo = require('../main/vinculo/vinculo.js');
    const token = vinculo.nuevoToken();
    const ordenes = [];
    const v = vinculo.crearVinculo({
        puerto: 18957,
        token,
        atender: async (texto) => { ordenes.push(texto); return { texto: 'ok' }; }
    });
    await v.listo;
    const base = 'http://127.0.0.1:18957';
    try {
        // JSON roto → 400 (antes crudo: 500).
        const roto = await fetch(base + '/api/chat', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: '{esto no es json'
        });
        assert.equal(roto.status, 400, 'json roto → 400');
        // Cuerpo gigante → 413 (antes colgaba o 500).
        const gigante = await fetch(base + '/api/chat', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token, texto: 'x' }).padEnd(70000, ' ')
        });
        assert.equal(gigante.status, 413, 'cuerpo > 64 KB → 413');
        // texto no string → 400.
        const raro = await fetch(base + '/api/chat', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token, texto: { hack: true } })
        });
        assert.equal(raro.status, 400, 'texto no string → 400');
        assert.equal(ordenes.length, 0, 'nada de eso llegó al atender');
        // Cabeceras de endurecimiento en la página.
        const pag = await fetch(base + '/v/' + token);
        assert.equal(pag.headers.get('x-content-type-options'), 'nosniff');
        assert.equal(pag.headers.get('referrer-policy'), 'no-referrer');
        // El chat normal sigue funcionando (tokenOk no cambió el contrato).
        const ok = await fetch(base + '/api/chat', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token, texto: 'limpia el disco' })
        });
        assert.equal(ok.status, 200);
        assert.deepEqual(ordenes, ['limpia el disco']);
        // Token malo sigue fuera.
        const malo = await fetch(base + '/api/chat', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: 'nope', texto: 'borra todo' })
        });
        assert.equal(malo.status, 403);
    } finally {
        await v.cerrar();
    }
});
