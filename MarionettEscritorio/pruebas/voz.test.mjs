/** Pruebas del OÍDO local (E5b): llamado, estados, fantasmas, servidor. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const voz = require('../main/voz/voz.js');
const fs = require('fs');
const mayordomoRe = require('../main/mayordomo.js');

const AHORA = Date.parse('2026-11-15T10:00:00');

/* ------------------------------------------------------------------ */
/* Palabra de activación                                               */
/* ------------------------------------------------------------------ */

test('voz: detecta el llamado con todas las grafías que inventa Whisper', () => {
    for (const frase of ['Marionett', 'marioneta', 'Marionet.', 'mario net',
                         'Oye Marionett', 'Hola marioneta', 'ok marionet']) {
        assert.equal(voz.detectarLlamado(frase).llamada, true, frase);
    }
    assert.equal(voz.detectarLlamado('hola maría').llamada, false);
    assert.equal(voz.detectarLlamado('las marionetas del teatro').llamada, true); // tolerado: mejor sobrar
    assert.equal(voz.detectarLlamado('¿qué hora es?').llamada, false);
});

test('voz: separa la orden dicha tras el nombre', () => {
    const r = voz.detectarLlamado('Marionett, limpia el disco');
    assert.equal(r.llamada, true);
    assert.equal(r.resto, 'limpia el disco');
    assert.equal(voz.detectarLlamado('oye marioneta ¿qué hora es?').resto, 'que hora es');
    assert.equal(voz.detectarLlamado('Marionett.').resto, '');
});

/* ------------------------------------------------------------------ */
/* Fantasmas de Whisper                                                */
/* ------------------------------------------------------------------ */

test('voz: filtra las alucinaciones clásicas del silencio', () => {
    for (const fantasma of ['Subtítulos realizados por la comunidad de Amara.org',
                            'Gracias.', 'Gracias por ver', '¡Música!', 'Mmm', '  ']) {
        assert.equal(voz.esFantasma(fantasma), true, fantasma);
    }
    assert.equal(voz.esFantasma('limpia el disco'), false);
    assert.equal(voz.esFantasma('gracias marionett'), false); // con nombre no es fantasma
});

/* ------------------------------------------------------------------ */
/* Máquina de estados                                                  */
/* ------------------------------------------------------------------ */

test('voz: nombre + orden en una sola frase → atender directo', () => {
    const r = voz.procesarTranscripcion('Marionett, ¿qué hora es?', { modo: 'pasivo' }, AHORA);
    assert.equal(r.accion, 'atender');
    assert.equal(r.orden, 'que hora es');
    assert.equal(r.estado.modo, 'pasivo');
});

test('voz: nombre a secas → despierta 15 segundos y atiende lo siguiente', () => {
    const r1 = voz.procesarTranscripcion('¡Marionett!', { modo: 'pasivo' }, AHORA);
    assert.equal(r1.accion, 'despertar');
    assert.equal(r1.estado.modo, 'atenta');
    assert.equal(r1.estado.hasta, AHORA + voz.VENTANA_ATENTA_MS);
    // dentro de la ventana: la frase ES la orden
    const r2 = voz.procesarTranscripcion('abre spotify', r1.estado, AHORA + 5000);
    assert.equal(r2.accion, 'atender');
    assert.equal(r2.orden, 'abre spotify');
    // la ventana se cierra tras atender
    const r3 = voz.procesarTranscripcion('abre chrome', r2.estado, AHORA + 6000);
    assert.equal(r3.accion, 'ignorar');
});

test('voz: la ventana de atención expira y lo demás se ignora', () => {
    const atenta = { modo: 'atenta', hasta: AHORA + voz.VENTANA_ATENTA_MS };
    const tarde = voz.procesarTranscripcion('abre spotify', atenta, AHORA + 20000);
    assert.equal(tarde.accion, 'ignorar');
    // conversación ajena sin el nombre: jamás se atiende
    const ajena = voz.procesarTranscripcion('y entonces le dije que no', { modo: 'pasivo' }, AHORA);
    assert.equal(ajena.accion, 'ignorar');
    // fantasma durante la ventana atenta: se ignora SIN gastar la ventana
    const fant = voz.procesarTranscripcion('Gracias.', atenta, AHORA + 1000);
    assert.equal(fant.accion, 'ignorar');
    assert.equal(fant.estado.modo, 'atenta');
});

/* ------------------------------------------------------------------ */
/* Órdenes de chat                                                     */
/* ------------------------------------------------------------------ */

test('voz: entiende activar / desactivar / estado por chat', () => {
    assert.equal(voz.interpretarOrdenVoz('activa la voz'), 'activar');
    assert.equal(voz.interpretarOrdenVoz('enciende el micrófono'), 'activar');
    assert.equal(voz.interpretarOrdenVoz('escúchame'), 'activar');
    assert.equal(voz.interpretarOrdenVoz('apaga la voz'), 'desactivar');
    assert.equal(voz.interpretarOrdenVoz('deja de escucharme'), 'desactivar');
    assert.equal(voz.interpretarOrdenVoz('¿me escuchas?'), 'estado');
    assert.equal(voz.interpretarOrdenVoz('activa el modo turbo'), null);
    assert.equal(voz.interpretarOrdenVoz('hola'), null);
});

/* ------------------------------------------------------------------ */
/* Servidor local (fetch falso)                                        */
/* ------------------------------------------------------------------ */

test('voz: salud y transcribir hablan con el servidor local', async () => {
    const llamadas = [];
    const fetchFalso = async (url, opciones) => {
        llamadas.push({ url, opciones });
        if (url.endsWith('/salud')) {
            return { ok: true, json: async () => ({ listo: true, dispositivo: 'cuda', modelo: 'faster-whisper-small' }) };
        }
        const cuerpo = JSON.parse(opciones.body);
        assert.equal(cuerpo.formato, 'webm');
        return { ok: true, json: async () => ({ ok: true, texto: ' Marionett, abre el bloc. ', demora_ms: 240 }) };
    };
    const config = { vozPuerto: 8777 };
    const s = await voz.salud(config, fetchFalso);
    assert.deepEqual(s, { vivo: true, listo: true, dispositivo: 'cuda', modelo: 'faster-whisper-small' });
    const t = await voz.transcribir(config, 'QUJD', 'webm', fetchFalso);
    assert.equal(t.ok, true);
    assert.equal(t.texto.trim(), 'Marionett, abre el bloc.');
    assert.equal(t.demoraMs, 240);
    assert.ok(llamadas[0].url.startsWith('http://127.0.0.1:8777'));
});

test('voz: servidor muerto → respuestas honestas, jamás lanza', async () => {
    const fetchMuerto = async () => { throw new Error('ECONNREFUSED'); };
    const s = await voz.salud({}, fetchMuerto);
    assert.equal(s.vivo, false);
    const t = await voz.transcribir({}, 'QUJD', 'webm', fetchMuerto);
    assert.equal(t.ok, false);
});

test('voz: el flujo completo oído→orden pasa por la misma puerta del chat', () => {
    // Simula la secuencia del IPC voz:transcribir en main.js:
    let estado = { modo: 'pasivo' };
    const r1 = voz.procesarTranscripcion('Marionett', estado, AHORA);
    estado = r1.estado;
    assert.equal(r1.accion, 'despertar');
    const r2 = voz.procesarTranscripcion('¿qué versión eres?', estado, AHORA + 3000);
    assert.equal(r2.accion, 'atender');
    assert.equal(r2.orden, 'que version eres'); // llega normalizada: el bloque versión la entiende
});

/* ------------------------------------------------------------------ */
/* Guardián de encoding (bug real 2026-11-15): pip lee con cp1252      */
/* ------------------------------------------------------------------ */

test('voz: requirements e instaladores son ASCII PURO (pip de Windows revienta con tildes)', async () => {
    const { readFileSync } = await import('node:fs');
    const { fileURLToPath } = await import('node:url');
    const { dirname, join } = await import('node:path');
    const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
    for (const ruta of ['voz/requirements.txt', 'voz/instalar_voz.ps1', 'vision/requirements.txt']) {
        const crudo = readFileSync(join(raiz, ruta));
        for (let i = 0; i < crudo.length; i++) {
            assert.ok(crudo[i] <= 0x7f, ruta + ': byte no ASCII 0x' +
                crudo[i].toString(16) + ' en posición ' + i);
        }
    }
});

test('voz: el instalador usa python -m pip (pip no puede modificarse a sí mismo)', async () => {
    const { readFileSync } = await import('node:fs');
    const { fileURLToPath } = await import('node:url');
    const { dirname, join } = await import('node:path');
    const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
    const ps1 = readFileSync(join(raiz, 'voz/instalar_voz.ps1'), 'utf8');
    assert.ok(ps1.includes('python -m pip install --upgrade pip') ||
              ps1.includes('-m pip install --upgrade pip'));
    assert.ok(!ps1.includes('& $pip install --upgrade pip'));
});

test('voz: requirements fija requests y huggingface_hub 0.x (hub 1.x soltó requests)', async () => {
    const { readFileSync } = await import('node:fs');
    const { fileURLToPath } = await import('node:url');
    const { dirname, join } = await import('node:path');
    const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
    const req = readFileSync(join(raiz, 'voz/requirements.txt'), 'utf8');
    assert.ok(req.includes('faster-whisper==1.1.1'));
    assert.ok(/huggingface_hub==0\./.test(req));
    assert.ok(/requests==\d/.test(req));
});

test('voz/vision: los -notmatch de los instaladores comparan TEXTO, no arrays', async () => {
    // Un comando sin stdout devuelve @() y «@() -notmatch X» es falsy:
    // el instalador cantaba LISTO con la prueba rota (bug real 2026-11-15).
    const { readFileSync } = await import('node:fs');
    const { fileURLToPath } = await import('node:url');
    const { dirname, join } = await import('node:path');
    const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
    for (const ruta of ['voz/instalar_voz.ps1', 'vision/instalar_vision.ps1']) {
        const ps1 = readFileSync(join(raiz, ruta), 'utf8');
        for (const linea of ps1.split('\n')) {
            if (linea.includes('-notmatch') && linea.trim().startsWith('if')) {
                assert.ok(/if \("\$\w+" -notmatch/.test(linea),
                    ruta + ': -notmatch sin comillas: ' + linea.trim());
            }
        }
    }
});

test('voz: «prueba el micrófono» es orden de diagnóstico', () => {
    assert.equal(voz.interpretarOrdenVoz('prueba el micrófono'), 'probar');
    assert.equal(voz.interpretarOrdenVoz('prueba la voz'), 'probar');
    assert.equal(voz.interpretarOrdenVoz('prueba tu oído'), 'probar');
    assert.equal(voz.interpretarOrdenVoz('prueba el sonido'), null);
});

/* ------------------------------------------------------------------ */
/* 2026-11-15: el oído AUTOCURABLE (fósil de consola en preload.js)    */
/* ------------------------------------------------------------------ */

test('GUARDIÁN: NINGÚN archivo de la app manda al usuario a arrancar servidores por consola', () => {
    const archivos = [
        new URL('../main/main.js', import.meta.url),
        new URL('../preload/preload.js', import.meta.url)
    ];
    for (const a of archivos) {
        const fuente = fs.readFileSync(a, 'utf8');
        assert.ok(!fuente.includes('servidor_voz.py'),
            a.pathname + ' recita la orden de consola del oído (eso es del mayordomo)');
        assert.ok(!fuente.includes('servidor_vision.py'),
            a.pathname + ' recita la orden de consola de los ojos');
    }
});

test('GUARDIÁN: voz:transcribir se AUTOCURA con el mayordomo y reintenta una vez', () => {
    const main = fs.readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    const bloque = main.slice(main.indexOf("ipcMain.handle('voz:transcribir'"));
    const cuerpo = bloque.slice(0, bloque.indexOf('ipcMain.handle(', 10));
    assert.ok(cuerpo.includes("mayordomo.asegurar('voz')"), 'debe encender el oído él mismo');
    assert.ok(cuerpo.includes("mayordomo.explicar('voz'"), 'y explicar la verdad si no pudo');
    // E6e: el handler llama al DESPACHADOR (oirTranscribir elige motor
    // python/cpp); la intención del guardián sigue: reintento tras encender.
    assert.ok((cuerpo.match(/await oirTranscribir\(/g) || []).length >= 2, 'reintento tras encender');
});

test('GUARDIÁN: avisarErrorVoz muestra el texto que manda main (la verdad, no un sermón fijo)', () => {
    const preload = fs.readFileSync(new URL('../preload/preload.js', import.meta.url), 'utf8');
    assert.ok(preload.includes('avisarErrorVoz(r.texto)'), 'el error del IPC viaja a la burbuja');
    assert.ok(preload.includes('function avisarErrorVoz(texto)'), 'la función acepta el texto');
});

/* ------------------------------------------------------------------ */
/* 2026-11-15: el motivo del fallo VIAJA (nada de tragarse errores)     */
/* ------------------------------------------------------------------ */

test('transcribir: el error del servidor Python llega entero al que llama', async () => {
    // 500 con cuerpo JSON {error}: el detalle exacto debe sobrevivir.
    const fetch500 = async () => ({
        ok: false, status: 500,
        json: async () => ({ ok: false, error: 'RuntimeError: no pude decodificar webm' })
    });
    const r1 = await voz.transcribir({}, 'QUJD', 'webm', fetch500);
    assert.equal(r1.ok, false);
    assert.ok(r1.error.includes('RuntimeError'), 'se tragó el motivo: ' + r1.error);
    // ok:false en 200: también viaja.
    const fetchOkFalse = async () => ({ ok: true, json: async () => ({ ok: false, error: 'ValueError: audio vacio' }) });
    const r2 = await voz.transcribir({}, 'QUJD', 'webm', fetchOkFalse);
    assert.ok(r2.error.includes('ValueError'));
    // Excepción de red: el mensaje también.
    const fetchBoom = async () => { throw new Error('fetch failed: ECONNREFUSED'); };
    const r3 = await voz.transcribir({}, 'QUJD', 'webm', fetchBoom);
    assert.ok(r3.error.includes('ECONNREFUSED'));
});

test('GUARDIÁN: el fallo final de voz:transcribir incluye la CAUSA y ofrece el registro', () => {
    const main = fs.readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    assert.ok(main.includes('Causa: '), 'la burbuja debe decir la causa');
    assert.ok(main.includes('muéstrame el registro de voz'), 'y ofrecer el registro');
    assert.ok(/registro\|log/.test(main), 'la orden de registros debe existir');
});

/* ------------------------------------------------------------------ */
/* 2026-11-15: PyAV 19 rompio av.open — pin av<19 + «repara mi oído»   */
/* ------------------------------------------------------------------ */

test('requirements de voz: av FIJADO bajo 19 (PyAV 19 mato metadata_errors)', () => {
    const req = fs.readFileSync(new URL('../voz/requirements.txt', import.meta.url), 'latin1');
    const linea = req.split(/\r?\n/).find((l) => l.startsWith('av=='));
    assert.ok(linea, 'falta el pin de av');
    const mayor = parseInt(linea.slice(4), 10);
    assert.ok(mayor < 19, 'av debe quedar BAJO 19: ' + linea);
    // Y sigue siendo ASCII puro (la regla de hierro de Windows/cp1252).
    assert.ok([...req].every((ch) => ch.charCodeAt(0) < 128), 'requirements.txt dejo de ser ASCII');
});

test('interpretarOrdenVoz: «repara mi oído» y variantes', () => {
    assert.equal(voz.interpretarOrdenVoz('repara mi oído'), 'reparar');
    assert.equal(voz.interpretarOrdenVoz('arregla el micrófono'), 'reparar');
    assert.equal(voz.interpretarOrdenVoz('cura tu voz'), 'reparar');
    assert.equal(voz.interpretarOrdenVoz('prueba el micrófono'), 'probar');   // no se pisan
    assert.equal(voz.interpretarOrdenVoz('repara la computadora'), null);
});

test('GUARDIÁN: la reparación corre pip ELLA MISMA y la causa reparable la sugiere', () => {
    const main = fs.readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    assert.ok(main.includes("'-m', 'pip', 'install', '--no-cache-dir', '-r'"), 'pip de verdad, sin cache, en segundo plano');
    assert.ok(main.includes("mayordomo.reiniciar('voz')"), 'y reenciende el oído tras reparar');
    assert.ok(main.includes('metadata_errors|ModuleNotFoundError'), 'detecta causas reparables');
    assert.ok(main.includes('repara mi oído'), 'y ofrece la orden en la burbuja');
});

/* ------------------------------------------------------------------ */
/* 2026-11-15: reparación VERIFICADA (nunca cantar éxito sin mirar)    */
/* ------------------------------------------------------------------ */

test('interpretarOrdenVoz: «¿qué piezas tiene tu oído?» y variantes', () => {
    assert.equal(voz.interpretarOrdenVoz('¿qué piezas tiene tu oído?'), 'piezas');
    assert.equal(voz.interpretarOrdenVoz('que versiones tiene el oido'), 'piezas');
    assert.equal(voz.interpretarOrdenVoz('repara mi oído'), 'reparar');   // no se pisan
});

test('GUARDIÁN: la reparación VERIFICA las piezas antes de cantar éxito', () => {
    const main = fs.readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    assert.ok(main.includes('--no-cache-dir'), 'pip sin caché rancio');
    assert.ok(main.includes('versionesOido'), 'debe preguntar las versiones reales');
    const idxVerifica = main.indexOf('await versionesOido(python)');
    const idxExito = main.indexOf('Oído reparado, VERIFICADO');
    assert.ok(idxVerifica !== -1 && idxExito !== -1 && idxVerifica < idxExito,
        'la verificación va ANTES del mensaje de éxito');
    assert.ok(main.includes('>= 19'), 'y detecta av 19+ como fracaso aunque pip diga ok');
});

/* ------------------------------------------------------------------ */
/* 2026-11-15: GPU llena → timeouts; tildes rompían órdenes            */
/* ------------------------------------------------------------------ */

test('GUARDIÁN: el servidor de voz tiene candado y fuga a CPU cuando la GPU se arrastra', () => {
    const srv = fs.readFileSync(new URL('../voz/servidor_voz.py', import.meta.url), 'utf8');
    assert.ok(srv.includes('threading.Lock()'), 'sin candado, las frases del VAD se pisan la GPU');
    assert.ok(srv.includes('UMBRAL_GPU_LENTA_S'), 'debe medir la lentitud de la GPU');
    assert.ok(srv.includes('device="cpu", compute_type="int8"'), 'y poder fugarse a CPU');
    assert.ok(srv.includes('with CANDADO'), 'la transcripción va DENTRO del candado');
});

test('GUARDIÁN: las órdenes internas usan texto LLANO (tildes y ¿? no las rompen)', () => {
    const main = fs.readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    assert.ok(main.includes('const llano = '), 'falta la versión llana del texto');
    assert.ok(main.includes('.exec(llano)'), 'el registro debe matchear sin tildes');
    assert.ok(main.includes('interpretarOrdenServicios(llano)'), 'servicios también');
    assert.ok(!main.includes('.exec(limpio);\n            if (mReg)'), 'la regex del registro no debe usar limpio');
    // La trampa exacta del 15/11: «muéstrame el registro de voz» con tilde.
    const llano = 'muéstrame el registro de voz'.toLowerCase().normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '').replace(/[¿?¡!.,;]/g, '').trim();
    assert.match(llano, /^(muestrame|muestra|ensename|ensena) (el )?(registro|log) de (la )?(voz|oido|ollama|cerebro|vision|ojos)$/);
});

test('GUARDIÁN: el timeout dice la VERDAD (vivo pero lento), no «apagado»', () => {
    const main = fs.readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    assert.ok(main.includes('/timeout|abort/i'), 'debe distinguir el timeout');
    assert.ok(main.includes('VIVO pero esa frase tardó'), 'y contarlo tal cual');
    assert.ok(main.includes("arranque === 'arrancado' && Date.now()"),
        '«estaba apagado» solo cuando DE VERDAD lo encendió');
});

/* ------------------------------------------------------------------ */
/* 2026-11-20: VRAM medida ANTES de elegir + registros sin búfer       */
/* ------------------------------------------------------------------ */

test('GUARDIÁN: el servidor de voz mide la VRAM antes de elegir dispositivo', () => {
    const srv = fs.readFileSync(new URL('../voz/servidor_voz.py', import.meta.url), 'utf8');
    assert.ok(srv.includes('nvidia-smi'), 'debe preguntar la VRAM real');
    assert.ok(srv.includes('memory.free'), 'la VRAM LIBRE, no la total');
    assert.ok(srv.includes('VRAM_MINIMA_MB'), 'con umbral explícito');
    assert.ok(srv.includes('line_buffering=True'), 'y registro sin búfer (log vacío del 20/11)');
});

test('GUARDIÁN: el mayordomo lanza python con -u (sin búfer, doble seguro)', () => {
    const d = mayordomoRe.definicionesPorDefecto('/raiz', {});
    assert.equal(d.voz.comando().args[0], '-u');
    assert.equal(d.vision.comando().args[0], '-u');
});

/* ------------------------------------------------------------------ */
/* 2026-11-20: VRAM libre + timeout => el peaje cuDNN de la 1ª pasada  */
/* ------------------------------------------------------------------ */

test('GUARDIÁN: el servidor CALIENTA el modelo antes de abrir el puerto y anota cada petición', () => {
    const srv = fs.readFileSync(new URL('../voz/servidor_voz.py', import.meta.url), 'utf8');
    assert.ok(srv.includes('calentamiento'), 'el peaje cuDNN se paga al arrancar, no en tu primera frase');
    assert.ok(srv.includes('np.zeros(8000'), 'con medio segundo de silencio');
    assert.ok(srv.includes('cpu(calentamiento)'), 'y si la GPU calienta lento, CPU de una vez');
    assert.ok(srv.includes('peticion:'), 'cada petición queda en el diario');
    assert.ok(srv.includes('transcrito en'), 'con su demora y texto');
    assert.ok(srv.includes('ERROR transcribiendo'), 'y los errores con nombre');
    // El calentamiento ocurre ANTES de declarar el modelo listo.
    assert.ok(srv.indexOf('calentamiento en {DISPOSITIVO}') < srv.indexOf('modelo listo en {DISPOSITIVO}'));
});

/* ------------------------------------------------------------------ */
/* 2026-11-20: cublas64_12.dll ausente — la GPU rota JAMÁS se tolera   */
/* ------------------------------------------------------------------ */

test('GUARDIÁN: calentamiento fallido => CPU inmediato (nunca «sigo igual» con GPU rota)', () => {
    const srv = fs.readFileSync(new URL('../voz/servidor_voz.py', import.meta.url), 'utf8');
    assert.ok(!srv.includes('sigo igual'), 'PROHIBIDO seguir en cuda tras fallar el calentamiento');
    assert.ok(srv.includes('cpu(dll)'), 'fallo de calentamiento => CPU con etiqueta clara');
    assert.ok(srv.includes('cpu(rescate)'), 'y red de seguridad por petición');
    assert.ok(srv.includes('cublas'), 'detecta el error exacto del 20/11');
    assert.ok(srv.includes('me paso a CPU int8 y reintento'), 'reintenta la MISMA frase en CPU');
});

test('GUARDIÁN: «Marionett» va como hotword (el llamado jamás debe perderse)', () => {
    const srv = fs.readFileSync(new URL('../voz/servidor_voz.py', import.meta.url), 'utf8');
    assert.ok(srv.includes('hotwords="Marionett"'));
});
