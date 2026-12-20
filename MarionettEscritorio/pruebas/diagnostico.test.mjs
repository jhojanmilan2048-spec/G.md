/** E17 — consola de errores: anillo, dedupe, resumen y cableado. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';

const require = createRequire(import.meta.url);
const diag = require('../main/diagnostico.js');

test('registrar y leer: cronológico, con área, mensaje y detalle', () => {
    diag._reiniciar();
    diag.reg('pulso', 'latido fallido', 'Error: x');
    diag.reg('mira', 'no pude ver');
    const e = diag.leer();
    assert.equal(e.length, 2);
    assert.equal(e[0].area, 'pulso');
    assert.equal(e[0].mensaje, 'latido fallido');
    assert.equal(e[0].detalle, 'Error: x');
    assert.equal(e[0].veces, 1);
    assert.equal(e[1].area, 'mira');
    assert.equal(e[1].detalle, '');
    assert.ok(Number.isFinite(e[0].ms), 'marca de tiempo real');
    // leer devuelve copia: mutarla no rompe el registro
    e[0].mensaje = 'hackeado';
    assert.equal(diag.leer()[0].mensaje, 'latido fallido');
});

test('dedupe: el mismo fallo en2 s es UNA entrada con contador', () => {
    diag._reiniciar();
    const real = Date.now;
    let t = 1000000;
    try {
        Date.now = () => t;
        diag.reg('voz', 'reproducción fallida');
        t += 500;
        diag.reg('voz', 'reproducción fallida');
        t += 500;
        diag.reg('voz', 'reproducción fallida');
        assert.equal(diag.leer().length, 1, 'tres golpes seguidos = una línea');
        assert.equal(diag.leer()[0].veces, 3, 'pero el contador dice la verdad');
        t += 3000;   // pasó la ventana
        diag.reg('voz', 'reproducción fallida');
        assert.equal(diag.leer().length, 2, 'más tarde sí es otra entrada');
    } finally { Date.now = real; }
});

test('anillo: tope duro de500, se cae lo más viejo', () => {
    diag._reiniciar();
    for (let i = 0; i < 505; i++) {
        Date.now; // noop
        diag.reg('area' + (i % 7), 'fallo ' + i);
    }
    const e = diag.leer();
    assert.equal(e.length, diag.TOPE);
    assert.equal(e[0].mensaje, 'fallo 5', 'la más vieja que quedó');
    assert.equal(e[e.length - 1].mensaje, 'fallo 504', 'la más nueva');
});

test('limpiarTexto: sin control, sin emojis, con tope', () => {
    assert.equal(diag.limpiarTexto('hola\u0000\u0007 mundo', 100), 'hola mundo');
    assert.equal(diag.limpiarTexto('error \u{1F525} grave', 100), 'error grave',
        'cero emojis incluso si vienen de afuera');
    const largo = diag.limpiarTexto('x'.repeat(600), 500);
    assert.equal(largo.length, 500, 'tope con puntos suspensivos');
    assert.ok(largo.endsWith('…'));
    assert.equal(diag.limpiarTexto(null, 10), '');
    assert.equal(diag.limpiarTexto(undefined, 10), '');
});

test('reg con basura no revienta: área y mensaje por defecto', () => {
    diag._reiniciar();
    const e = diag.reg(null, undefined, null);
    assert.equal(e.area, 'general');
    assert.equal(e.mensaje, '(sin mensaje)');
    assert.equal(e.detalle, '');
    assert.equal(e.veces, 1);
});

test('resumen y contar: qué está fallando, de más a menos', () => {
    diag._reiniciar();
    diag.reg('voz', 'a');
    diag.reg('voz', 'b');
    diag.reg('mira', 'c');
    const r = diag.resumen();
    assert.equal(r[0].area, 'voz');
    assert.equal(r[0].veces, 2);
    assert.equal(r[1].area, 'mira');
    assert.equal(r[1].veces, 1);
    assert.equal(diag.contar('voz'), 2);
    assert.equal(diag.contar('inexistente'), 0);
    diag.limpiar();
    assert.equal(diag.leer().length, 0);
    assert.equal(diag.resumen().length, 0);
});

test('guardián: la terminal está cableada (ventana, icono, IPC y relojes)', () => {
    const main = readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    assert.ok(main.includes("diagnostico.reg('pulso'"), 'reloj del pulso sigue mudo');
    assert.ok(main.includes("diagnostico.reg('borde'"), 'reloj del borde sigue mudo');
    assert.ok(main.includes("diagnostico.reg('iniciativa'"), 'iniciativa sigue muda');
    assert.ok(main.includes("diagnostico.reg('tareas'"), 'tareas sigue mudo');
    assert.ok(main.includes("uncaughtException"), 'excepciones globales sin capturar');
    assert.ok(main.includes("unhandledRejection"), 'promesas sin capturar');
    assert.ok(main.includes("console-message"), 'errores del renderer sin capturar');
    assert.ok(main.includes('function abrirTerminalErrores'), 'ventana de la consola ausente');
    assert.ok(main.includes('crearBandejaDiagnostico'), 'icono aparte ausente');
    assert.ok(main.includes("ipcMain.handle('diagnostico:leer'"), 'IPC de lectura ausente');
    assert.ok(main.includes("label: 'Consola de errores…'"), 'entrada en el menú de bandeja ausente');
    const preload = readFileSync(new URL('../preload/preload.js', import.meta.url), 'utf8');
    assert.ok(preload.includes('diagnosticoLeer'), 'API del preload ausente');
    const html = readFileSync(new URL('../renderer/diagnostico.html', import.meta.url), 'utf8');
    assert.ok(html.includes('diagnosticoLeer'), 'la terminal no usa la API real');
    assert.ok(!/\p{Extended_Pictographic}/u.test(html), 'sin emojis en la terminal');
    assert.ok(existsSync(new URL('../renderer/icono-diagnostico.png', import.meta.url)),
        'icono aparte no encontrado');
});

/* ---------------- LOGCAT en tiempo real (v0.51.1) ---------------- */

test('alRegistrar: cada línea nueva se empuja al instante (y un oyente roto no apaga el log)', () => {
    diag._reiniciar();
    const vistos = [];
    const malo = () => { throw new Error('oyente roto'); };
    diag.alRegistrar(malo);
    diag.alRegistrar((e) => vistos.push(e));
    diag.reg('voz', 'linea en vivo', null, 'W');
    assert.equal(vistos.length, 1, 'el oyente bueno recibió la línea');
    assert.equal(vistos[0].nivel, 'W');
    assert.equal(vistos[0].area, 'voz');
    // el dedupe también notifica (con la entrada ya existente)
    diag.reg('voz', 'linea en vivo', null, 'W');
    assert.equal(vistos.length, 2, 'la repetición también viaja (con el contador)');
    assert.equal(vistos[1].veces, 2);
});

test('niveles estilo logcat: E defecto, W/I válidos, basura → E', () => {
    assert.equal(diag.normalizarNivel('I'), 'I');
    assert.equal(diag.normalizarNivel('w'), 'W');
    assert.equal(diag.normalizarNivel('error'), 'E');
    assert.equal(diag.normalizarNivel(null), 'E');
    assert.equal(diag.normalizarNivel(''), 'E');
    diag._reiniciar();
    const e = diag.reg('motor', 'listo', null, 'I');
    assert.equal(e.nivel, 'I');
    const e2 = diag.reg('otro', 'fallo');
    assert.equal(e2.nivel, 'E', 'sin nivel = error');
});

test('guardián: el canal en vivo está cableado de punta a punta', () => {
    const main = readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    assert.ok(main.includes('diagnostico.alRegistrar'), 'suscripción en vivo ausente');
    assert.ok(main.includes("webContents.send('diagnostico:tiempo-real'"), 'empuje al canal ausente');
    assert.ok(main.includes("ipcMain.on('motor:error'"), 'handler de motor:error sigue ausente');
    assert.ok(main.includes("ipcMain.on('motor:listo'"), 'handler de motor:listo sigue ausente');
    const preload = readFileSync(new URL('../preload/preload.js', import.meta.url), 'utf8');
    assert.ok(preload.includes('diagnosticoEnVivo'), 'API en vivo del preload ausente');
    assert.ok(preload.includes("ipcRenderer.on('diagnostico:tiempo-real'"), 'oyente del canal ausente');
    const html = readFileSync(new URL('../renderer/diagnostico.html', import.meta.url), 'utf8');
    assert.ok(html.includes('diagnosticoEnVivo'), 'la terminal no se suscribe en vivo');
    assert.ok(html.includes('EN VIVO'), 'indicador de vivo ausente');
    assert.ok(!/\p{Extended_Pictographic}/u.test(html), 'sin emojis en el logcat');
});

/* ------------- E18 — vigilancia activa (logcat vigila) ------------- */

test('envolver: cuenta llamadas, registra la excepción con pila y no duplica', () => {
    diag._reiniciar(); diag._reiniciarVigilancia();
    const conError = diag.envolver('chat:enviar', () => {
        throw new Error('llave mala');
    }, { relanzar: false });
    assert.equal(conError(), undefined, 'relanzar:false traga el error');
    const e = diag.leer().find((x) => x.area === 'chat:enviar');
    assert.ok(e, 'la excepción llegó al log');
    assert.equal(e.nivel, 'E');
    assert.match(e.mensaje, /excepción: llave mala/);
    assert.match(e.detalle, /at /, 'lleva la pila');
    const act = diag.actividadResumen().find((a) => a.nombre === 'chat:enviar');
    assert.equal(act.llamadas, 1);
    assert.equal(act.fallos, 1);
    // relanzar:true re-lanza (contrato de handle intacto)
    const frontal = diag.envolver('x', () => { throw new Error('boom'); });
    assert.throws(() => frontal(), /boom/);
});

test('envolver: una llamada lenta genera aviso W (umbral configurable)', () => {
    diag._reiniciar(); diag._reiniciarVigilancia();
    const lenta = diag.envolver('voz:transcribir', () => 'ok', { umbralMs: -1 });
    assert.equal(lenta(), 'ok', 'el retorno pasa intacto');
    const e = diag.leer().find((x) => x.area === 'voz:transcribir');
    assert.ok(e, 'aviso de lentitud registrado');
    assert.equal(e.nivel, 'W');
    assert.match(e.mensaje, /lenta: \d+ ms/);
    const act = diag.actividadResumen().find((a) => a.nombre === 'voz:transcribir');
    assert.equal(act.fallos, 0, 'lento no es fallo');
});

test('chequearSalud: falla registra UNA vez; la caída solo sube el contador', async () => {
    diag._reiniciar(); diag._reiniciarVigilancia();
    let rota = true;
    diag.vigilar('ojos', () => rota
        ? { estado: 'falla', detalle: 'sin omni' } : 'ok');
    await diag.chequearSalud(1000);
    await diag.chequearSalud(2000);
    await diag.chequearSalud(3000);
    const lineas = diag.leer().filter((x) => x.mensaje.indexOf('FALLA ojos') === 0);
    assert.equal(lineas.length, 1, 'sin spam: una sola línea de falla');
    const reg = diag.saludLista().find((s) => s.nombre === 'ojos');
    assert.equal(reg.fallas, 3, 'pero el contador dice la verdad');
    rota = false;
    await diag.chequearSalud(4000);
    assert.ok(diag.leer().some((x) => x.mensaje === 'RECUPERADA ojos' && x.nivel === 'I'),
        'la recuperación también se entera');
    assert.equal(diag.saludLista().find((s) => s.nombre === 'ojos').estado, 'ok');
});

test('latidos: la vigilancia de relojes detecta uno detenido', async () => {
    diag._reiniciar(); diag._reiniciarVigilancia();
    diag.latir('pulso'); diag.latir('borde'); diag.latir('iniciativa'); diag.latir('tareas');
    diag.vigilar('relojes', (t) => {
        const esperados = [['pulso', 150000], ['borde', 4000],
            ['iniciativa', 400000], ['tareas', 120000]];
        const detenidos = esperados
            .filter(([n, margen]) => t - diag.latidoDe(n) > margen)
            .map(([n]) => n);
        return detenidos.length
            ? { estado: 'falla', detalle: 'sin latir: ' + detenidos.join(', ') } : 'ok';
    });
    // latir() usa Date.now real: los chequeos también (tiempo real, no falso)
    const t0 = Date.now();
    let s = await diag.chequearSalud(t0);
    assert.equal(s.find((x) => x.nombre === 'relojes').estado, 'ok', 'todos latiendo');
    // el borde deja de latir (margen de4 s)
    s = await diag.chequearSalud(t0 + 5000);
    const caido = s.find((x) => x.nombre === 'relojes');
    assert.equal(caido.estado, 'falla');
    assert.match(caido.detalle, /sin latir: borde/);
    assert.ok(diag.leer().some((x) => x.mensaje.indexOf('FALLA relojes') === 0));
});

test('guardián: la vigilancia está cableada (canales envueltos, relojes, UI)', () => {
    const main = readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    assert.ok(main.includes('diagnostico.envolver(canal, fn'), 'canales sin envolver');
    assert.ok(main.includes("diagnostico.latir('pulso')"), 'latido del pulso ausente');
    assert.ok(main.includes("diagnostico.latir('borde')"), 'latido del borde ausente');
    assert.ok(main.includes("diagnostico.latir('iniciativa')"), 'latido de iniciativa ausente');
    assert.ok(main.includes("diagnostico.latir('tareas')"), 'latido de tareas ausente');
    assert.ok(main.includes('function instalarVigilancia'), 'vigilancia no instalada');
    assert.ok(main.includes("diagnostico.vigilar('cerebro'"), 'sonda del cerebro ausente');
    assert.ok(main.includes("diagnostico.vigilar('ojos'"), 'sonda de los ojos ausente');
    assert.ok(main.includes('instalarVigilancia();'), 'no se arranca en el arranque');
    assert.ok(main.includes("webContents.send('diagnostico:salud'"), 'empuje de salud ausente');
    const preload = readFileSync(new URL('../preload/preload.js', import.meta.url), 'utf8');
    assert.ok(preload.includes('diagnosticoSalud'), 'API de salud del preload ausente');
    const html = readFileSync(new URL('../renderer/diagnostico.html', import.meta.url), 'utf8');
    for (const cosa of ['vigilia', 'niv-btn', 'buscar', 'EN VIVO', 'funciones vigiladas']) {
        assert.ok(html.includes(cosa), 'UI sin: ' + cosa);
    }
    assert.ok(!/\p{Extended_Pictographic}/u.test(html), 'sin emojis en la UI');
});

/* E21 — VIGILANCIA TOTAL (instrumentar todas las funciones de main/) */

test('E21 instrumentar: envuelve sin romper: la función sigue igual, idempotente, clases y solo-lectura intactas', async () => {
  const d = await import('../main/diagnostico.js')
    d._reiniciar(); d._reiniciarVigilancia()
    const mod = { suma: (a, b) => a + b, Clase: class Intocable { metodo() { return 7 } } }
    Object.defineProperty(mod, 'fija', { value: () => 1, writable: false })
    const claseAntes = mod.Clase
    const fijaAntes = mod.fija
    const n1 = d.instrumentar('prueba', mod)
    assert.ok(n1 >= 1, 'envuelve al menos la suma')
    assert.strictEqual(mod.suma(2, 3), 5, 'el comportamiento no cambia')
    assert.strictEqual(d.instrumentar('prueba', mod), 0, 'idempotente')
    assert.strictEqual(mod.Clase, claseAntes, 'clases intactas')
    assert.strictEqual(mod.fija, fijaAntes, 'solo lectura intacta')
    assert.strictEqual(d.instrumentar('prueba', { noFunciona: 'texto' }), 0, 'no-funciones no se tocan')
  })

test('E21 envolver: excepción y lentitud quedan en el log con el nombre de la función', async () => {
  const d = await import('../main/diagnostico.js')
    d._reiniciar(); d._reiniciarVigilancia()
    const mod = { mala: () => { throw new Error('boom') } }
    d.instrumentar('prueba', mod)
    assert.throws(() => mod.mala(), /boom/, 'relanza: el contrato no cambia')
    const mala = d.leer().find((e) => e.area === 'prueba.mala')
    assert.ok(mala, 'el fallo entra al log')
    assert.strictEqual(mala.nivel, 'E')
    assert.ok(mala.mensaje.includes('boom'))
    // lentitud: umbral bajo para no alargar la suite
    const lenta = d.envolver('prueba.lenta', () => {
      const t = Date.now(); while (Date.now() - t < 12) {} return 'x'
    }, { umbralMs: 5 })
    lenta()
    const regLenta = d.leer().find((e) => e.area === 'prueba.lenta')
    assert.ok(regLenta && regLenta.nivel === 'W' && regLenta.mensaje.includes('lenta:'))
    const act = d.actividadResumen().find((a) => a.nombre === 'prueba.mala')
    assert.ok(act && act.fallos === 1 && act.llamadas === 1, 'actividad cuenta el fallo')
  })

test('E21 instrumentarCache cubre main/ y el latido deja constancia visible', async () => {
  const d = await import('../main/diagnostico.js')
    const { createRequire } = await import('node:module')
    const req = createRequire(import.meta.url)
    const xlsx = req('../main/oficina/xlsx.js')
    d._reiniciar()
    const total = d.instrumentarCache()
    assert.ok(total >= 1, 'al menos xlsx envuelto: ' + total)
    assert.strictEqual(xlsx.letraCol(0), 'A', 'letraCol sigue devolviendo lo mismo')
    assert.strictEqual(d.instrumentarCache(), total, 'segunda pasada: nada nuevo (idempotente)')
    d.latido()
    const lat = d.leer().find((e) => e.mensaje.includes('funciones vigiladas'))
    assert.ok(lat, 'el latido entra al log')
    assert.strictEqual(lat.nivel, 'I')
    assert.ok(lat.mensaje.includes('sondas'))
  })


test('E22 guardián: el reloj de tareas late en CADA tick (no solo con tareas vencidas)', async () => {
    const fs = await import('node:fs')
    const ruta = new URL('../main/main.js', import.meta.url)
    const fuente = fs.readFileSync(ruta, 'utf8')
    const bloque = fuente.slice(
        fuente.indexOf('relojTareas = setInterval'),
        fuente.indexOf('relojTareas = setInterval') + 400)
    const iLatir = bloque.indexOf("diagnostico.latir('tareas')")
    const iReclamar = bloque.indexOf('reclamarVencidas')
    assert.ok(iLatir >= 0, 'el tick de tareas late')
    assert.ok(iLatir < iReclamar, 'late ANTES de reclamar: sin tareas vencidas también')
})
