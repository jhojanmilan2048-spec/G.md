/**
 * Pruebas del SISTEMA (E12c/E12d): volumen/música/captura/hora/informe/
 * bloqueo/apagado con confirmación — todo determinista, cero LLM.
 * E12d: interpretar() entiende la INTENCIÓN dicha de cualquier forma
 * («ponle mute», «quiero apagar la compu») y la enrutadora traduce lo
 * demás a órdenes canónicas que ESTE módulo verifica.
 * E12b queda reducido a: gestos variados (2 personalidades, como antes).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const sistema = require('../main/orden/sistema');
const nucleo = require('../main/persona/nucleo');
const estado = require('../main/persona/estado');
const enrutadora = require('../main/mente/enrutadora');

function ioFake({ ps = 'ok' } = {}) {
    const corridos = [];
    const avisos = [];
    return {
        corridos, avisos,
        io: {
            correrPS: async (g) => { corridos.push(g); return ps; },
            rutaCaptura: () => 'C:\\Users\\u\\Pictures\\Marionett\\captura-x.png',
            avisar: (t) => avisos.push(t),
            ahora: () => Date.parse('2026-11-26T15:30:00')
        }
    };
}

test('interpretar: la batería canónica de órdenes de PC', () => {
    assert.deepEqual(sistema.interpretar('sube el volumen'), { accion: 'volumen', subir: true });
    assert.deepEqual(sistema.interpretar('Baja el volumen.'), { accion: 'volumen', subir: false });
    assert.deepEqual(sistema.interpretar('silénciate'), { accion: 'mute' });
    assert.deepEqual(sistema.interpretar('pausa la música'), { accion: 'media', tecla: 179 });
    assert.deepEqual(sistema.interpretar('siguiente canción'), { accion: 'media', tecla: 176 });
    assert.deepEqual(sistema.interpretar('canción anterior'), { accion: 'media', tecla: 177 });
    assert.deepEqual(sistema.interpretar('captura la pantalla'), { accion: 'captura' });
    assert.deepEqual(sistema.interpretar('¿qué hora es?'), { accion: 'hora' });
    assert.deepEqual(sistema.interpretar('¿qué día es hoy?'), { accion: 'fecha' });
    assert.deepEqual(sistema.interpretar('¿cómo está la pc?'), { accion: 'informe' });
    assert.deepEqual(sistema.interpretar('cuánta batería queda'), { accion: 'informe' });
    assert.deepEqual(sistema.interpretar('bloquea la pantalla'), { accion: 'bloquear' });
    assert.deepEqual(sistema.interpretar('apaga la pc'), { accion: 'apagar' });
    assert.deepEqual(sistema.interpretar('reinicia la computadora'), { accion: 'reiniciar' });
    assert.deepEqual(sistema.interpretar('cancela el apagado'), { accion: 'cancelar' });
});

test('E12d: la MISMA intención dicha de cualquier forma (la queja del 26/11)', () => {
    // sonido
    assert.deepEqual(sistema.interpretar('ponle mute'), { accion: 'mute' });
    assert.deepEqual(sistema.interpretar('quita el sonido porfa'), { accion: 'mute' });
    assert.deepEqual(sistema.interpretar('pon el sonido más fuerte'), { accion: 'volumen', subir: true });
    assert.deepEqual(sistema.interpretar('¿puedes bajar un poco el volumen?'), { accion: 'volumen', subir: false });
    assert.deepEqual(sistema.interpretar('más volumen'), { accion: 'volumen', subir: true });
    assert.deepEqual(sistema.interpretar('sube el volumen al máximo ya mismo'), { accion: 'volumen', subir: true, tope: true });
    // música
    assert.deepEqual(sistema.interpretar('pasa la canción'), { accion: 'media', tecla: 176 });
    assert.deepEqual(sistema.interpretar('apaga la música'), { accion: 'media', tecla: 179 });
    assert.deepEqual(sistema.interpretar('dale play'), { accion: 'media', tecla: 179 });
    assert.deepEqual(sistema.interpretar('regresa la canción'), { accion: 'media', tecla: 177 });
    // captura / hora / fecha / informe
    assert.deepEqual(sistema.interpretar('pantallazo'), { accion: 'captura' });
    assert.deepEqual(sistema.interpretar('tómale una foto a la pantalla'), { accion: 'captura' });
    assert.deepEqual(sistema.interpretar('¿qué horas son?'), { accion: 'hora' });
    assert.deepEqual(sistema.interpretar('¿a cuánto estamos hoy?'), { accion: 'fecha' });
    assert.deepEqual(sistema.interpretar('cuánta pila le queda'), { accion: 'informe' });
    assert.deepEqual(sistema.interpretar('revisa la compu'), { accion: 'informe' });
    // energía
    assert.deepEqual(sistema.interpretar('quiero apagar la compu'), { accion: 'apagar' });
    assert.deepEqual(sistema.interpretar('resetea la máquina'), { accion: 'reiniciar' });
    assert.deepEqual(sistema.interpretar('pon la laptop a dormir'), { accion: 'suspender' });
    assert.deepEqual(sistema.interpretar('no apagues nada'), { accion: 'cancelar' });
});

test('E12d: guardas anti-falso-positivo — preguntas y frases ajenas NO son órdenes', () => {
    for (const no of ['apaga la voz', 'apaga la luz', 'hora de dormir',
        'bloquea a ese usuario', 'pausa todo',
        '¿para qué sirve la música?', '¿por qué bajaste el volumen?',
        '¿a qué hora es el partido?', '¿qué día es el concierto?',
        '¿qué hora es en japón?', '¿qué opinas de esta canción?']) {
        assert.equal(sistema.interpretar(no), null, no);
    }
});

test('hora y fecha: del reloj local, jamás del LLM', () => {
    sistema._reiniciar();
    const f = ioFake();
    const hora = sistema.procesarMensaje('¿qué hora es?', f.io);
    assert.ok(hora.includes('3:30') || hora.includes('15:30'), hora);
    assert.ok(!hora.endsWith('..'), 'sin punto doble');
    assert.ok(/jueves/.test(sistema.procesarMensaje('¿qué día es hoy?', f.io)), 'el 26-11-2026 es jueves');
    assert.equal(f.corridos.length, 0, 'ni un PowerShell para esto');
});

test('volumen y media: teclas multimedia correctas (y «al máximo» aprieta más)', async () => {
    sistema._reiniciar();
    const f = ioFake();
    sistema.procesarMensaje('sube el volumen', f.io);
    await sistema.esperarTarea();
    assert.ok(f.corridos[0].includes('[char]175') && f.corridos[0].includes('1..' + sistema.PASOS_VOLUMEN));
    sistema.procesarMensaje('pausa la música', f.io);
    await sistema.esperarTarea();
    assert.ok(f.corridos[1].includes('[char]179'));
    sistema.procesarMensaje('volumen al máximo', f.io);
    await sistema.esperarTarea();
    assert.ok(f.corridos[2].includes('1..50'), 'tope = 50 pulsaciones');
});

test('captura: guarda en Imágenes\\Marionett y avisa la ruta (comillas escapadas)', async () => {
    sistema._reiniciar();
    const f = ioFake();
    const r = sistema.procesarMensaje('captura la pantalla', f.io);
    assert.ok(r.includes('Capturo'));
    await sistema.esperarTarea();
    assert.ok(f.corridos[0].includes('CopyFromScreen') && f.corridos[0].includes('captura-x.png'));
    assert.ok(f.avisos[0].includes('captura-x.png'));
    assert.ok(sistema.psCaptura("C:\\ruta con ' comilla.png").includes("'' comilla"), 'comilla PS escapada');
});

test('informe: parsea ram/batería/discos y reporta honesto', async () => {
    sistema._reiniciar();
    const f = ioFake({ ps: 'ram\t6.2\t15.7\nbat\t84\ndisco\tC\t120.5\t476.0\ndisco\tD\t800.1\t931.5' });
    sistema.procesarMensaje('¿cómo está la pc?', f.io);
    await sistema.esperarTarea();
    const aviso = f.avisos[0];
    assert.ok(aviso.includes('RAM: 6.2 de 15.7') && aviso.includes('Batería: 84%'));
    assert.ok(aviso.includes('Disco D: 800.1 GB libres de 931.5'));
});

test('apagar: dos pasos — sin «sí» NADA corre; «no» cancela; 60 s de ventana', async () => {
    sistema._reiniciar();
    const f = ioFake();
    const r1 = sistema.procesarMensaje('apaga la pc', f.io);
    assert.ok(r1.includes('¿Seguro') && f.corridos.length === 0, 'preguntó sin ejecutar');
    assert.equal(sistema.procesarMensaje('no', f.io), 'Cancelado, aquí no pasó nada.');
    sistema.procesarMensaje('apaga la pc', f.io);
    const r2 = sistema.procesarMensaje('sí', f.io);
    await sistema.esperarTarea();
    assert.ok(r2.includes('15 segundos') && f.corridos[0].includes('shutdown /s'));
    sistema.procesarMensaje('cancela el apagado', f.io);
    await sistema.esperarTarea();
    assert.ok(f.corridos[1].includes('shutdown /a'));
    sistema._reiniciar();
    assert.equal(sistema.procesarMensaje('sí', f.io), null, 'un «sí» suelto sin pendiente no es mío');
});

test('E12d: la enrutadora tiene la herramienta pc y el determinista VERIFICA su orden', () => {
    assert.ok(enrutadora.CATALOGO.some((h) => h.id === 'pc'), 'herramienta pc en el catálogo');
    const ok = enrutadora.validar({ herramienta: 'pc', argumentos: { orden: 'sube el volumen' } });
    assert.equal(ok.orden, 'sube el volumen', 'orden canónica válida pasa');
    // cada orden canónica que el catálogo le enseña al LLM DE VERDAD despierta al módulo
    const def = enrutadora.CATALOGO.find((h) => h.id === 'pc');
    for (const orden of def.args.orden.split(':')[1].split('|').map((s) => s.trim())) {
        assert.ok(sistema.interpretar(orden), 'la canónica «' + orden + '» no despierta al sistema');
    }
    assert.equal(enrutadora.validar({ herramienta: 'pc', argumentos: { orden: 'formatea el disco' } }), null, 'orden inventada NO pasa');
    assert.ok(enrutadora.parecePedido('ponme el volumen bien bajito'), 'las pistas de PC pagan el viaje al LLM');
});

/* -------- E12b (reducido): persona — 2 humores y gestos variados ----- */

test('persona: SOLO tsundere y cálida, ambas con la REGLA DE HIERRO', () => {
    for (const p of ['tsundere', 'calida']) {
        const base = nucleo.textoBase(p);
        assert.ok(base.includes('REGLA DE HIERRO'), p + ' sin contrato anti-fabulación');
        assert.ok(base.includes('Marionett'), p);
    }
    // las personalidades del malentendido del 26/11 NO existen
    assert.equal(nucleo.textoBase('juguetona'), nucleo.textoBase('tsundere'), 'juguetona eliminada (cae al default)');
    assert.equal(nucleo.textoBase('seria'), nucleo.textoBase('tsundere'), 'seria eliminada (cae al default)');
    assert.ok(!nucleo.textoBase('tsundere').includes('JUGUETONA'));
});

test('persona: gestos variados y prohibición del eterno brazo cruzado', () => {
    for (const p of ['tsundere', 'calida']) {
        const base = nucleo.textoBase(p);
        assert.ok(base.includes('JAMÁS repitas el gesto'), p);
        assert.ok(base.includes('*da una vueltita*'), p);
    }
});

test('persona: el motor afectivo tsun:dere es EXCLUSIVO de la tsundere', () => {
    const snap = { regimen: 'TSUNDERE', modo: 'NORMAL', ratio: '70:30', afinidad: 50, energia: 60, eventosRecientes: [] };
    assert.ok(nucleo.sistema({ personalidad: 'tsundere', snapshot: snap }).includes('ESTADO INTERNO'));
    assert.ok(!nucleo.sistema({ personalidad: 'calida', snapshot: snap }).includes('ESTADO INTERNO'));
});

test('persona: cambio de humor con frases naturales, no contraseñas', () => {
    assert.equal(estado.procesarOrden('personalidad cálida', { personalidad: 'tsundere' }).nuevaPersonalidad, 'calida');
    assert.equal(estado.procesarOrden('modo cálido', { personalidad: 'tsundere' }).nuevaPersonalidad, 'calida');
    assert.equal(estado.procesarOrden('ponte cálida', { personalidad: 'tsundere' }).nuevaPersonalidad, 'calida');
    assert.equal(estado.procesarOrden('vuelve a ser tsundere', { personalidad: 'calida' }).nuevaPersonalidad, 'tsundere');
    assert.equal(estado.procesarOrden('personalidad tsundere', { personalidad: 'calida' }).nuevaPersonalidad, 'tsundere');
    assert.equal(estado.procesarOrden('personalidad juguetona', {}), null, 'juguetona ya no existe');
    assert.equal(estado.procesarOrden('personalidad seria', {}), null, 'seria ya no existe');
    const lista = estado.procesarOrden('¿qué personalidades tienes?', {}).texto;
    assert.ok(lista.includes('dos humores') && !lista.includes('juguetona'));
});

test('guardianes: main.js cablea el sistema con PowerShell real y ayuda al día', async () => {
    const fs = await import('node:fs');
    const src = fs.readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    assert.ok(src.includes('sistema.procesarMensaje(pulido'), 'recibe texto pulido');
    assert.ok(src.includes("app.getPath('pictures')"), 'capturas a Imágenes');
    const a = src.indexOf('sistema.procesarMensaje');
    const b = src.indexOf('memoria.procesarMensaje');
    assert.ok(a > 0 && a < b, 'el sistema atiende temprano');
    const ayuda = (await import('node:module')).createRequire(import.meta.url)('../main/mente/pulidora.js').CATALOGO_AYUDA;
    assert.ok(ayuda.includes('sube/baja el volumen') && ayuda.includes('ponle mute'), 'la ayuda enseña que entiende frases naturales');
    assert.ok(!ayuda.includes('juguetona') && !ayuda.includes('seria'), 'la ayuda no ofrece humores eliminados');
});
