/**
 * Pruebas de la PULIDORA (E11e): la cortesía no esquiva a los oficios.
 * Nació de la queja del 26/11: «aunque estén escritas bien, no entiende
 * el comando». La batería cruzada es el corazón: frases NATURALES deben
 * despertar al módulo correcto tras pulirse.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const pul = require('../main/mente/pulidora');
const buscadora = require('../main/navegante/buscadora');
const piloto = require('../main/navegante/piloto');
const lector = require('../main/navegante/lector');
const oficinista = require('../main/oficina/oficinista');
const webera = require('../main/oficina/webera');
const recordatorios = require('../main/mascota/recordatorios');

test('pulir: vocativos, cortesía, colas y signos — sin inventar palabras', () => {
    assert.equal(pul.pulir('Oye Marionett, ¿puedes buscar la erupción del Misti por favor?'),
        'busca la erupción del Misti');
    assert.equal(pul.pulir('¿Podrías abrir youtube?'), 'abre youtube');
    assert.equal(pul.pulir('quiero que hagas un excel sobre el PIB porfa'), 'hazme un excel sobre el PIB');
    assert.equal(pul.pulir('hola, me haces el favor de leer https://x.io/a'), 'lee https://x.io/a');
    assert.equal(pul.pulir('busca el clima de hoy'), 'busca el clima de hoy', 'la orden seca no se toca');
    assert.equal(pul.pulir('te quiero mucho'), 'te quiero mucho', 'el cariño no es una orden');
});

test('pulir: «quiero un word sobre X» y combos con infinitivo', () => {
    assert.equal(pul.pulir('necesito un word sobre la cultura nazca'), 'hazme un word sobre la cultura nazca');
    assert.equal(pul.pulir('oye, podrías abrir youtube y buscar lofi y poner el primero'),
        'abre youtube y busca lofi y pon el primero');
});

test('CRUZADO: frases naturales reales despiertan al módulo correcto', () => {
    const casos = [
        ['Marionett, ¿puedes buscar información sobre la muralla china por favor?',
            (p) => buscadora.interpretar(p)?.consulta === 'la muralla china', 'buscadora'],
        ['oye, ¿podrías abrir youtube y buscar lofi para estudiar?',
            (p) => piloto.interpretar(p)?.busqueda === 'lofi para estudiar', 'piloto'],
        ['¿me puedes abrir youtube y buscar lofi y poner el primero?',
            (p) => piloto.interpretar(p)?.click === 1, 'piloto combo'],
        ['por favor lee https://es.wikipedia.org/wiki/Misti y dime su altura',
            (p) => lector.interpretar(p)?.pregunta !== null, 'lectora'],
        ['quiero que hagas una presentacion sobre los volcanes del Perú',
            (p) => oficinista.interpretar(p)?.tipo === 'crear', 'oficinista'],
        ['necesito un word sobre la independencia del Perú porfa',
            (p) => oficinista.interpretar(p)?.tipo === 'crear', 'oficinista quiero-cosa'],
        ['¿podrías crear una página web sobre ti?',
            (p) => (webera.interpretar(p)?.tema || '').includes('Marionett'), 'webera'],
        ['oye porfa recuérdame sacar el pan en 20 minutos',
            (p) => recordatorios.parsear(p, Date.now()) !== null, 'recordatorios']
    ];
    for (const [frase, despierta, quien] of casos) {
        const p = pul.pulir(frase);
        assert.ok(despierta(p), quien + ' NO despertó: «' + frase + '» → «' + p + '»');
    }
});

test('ayuda global: «¿qué sabes hacer?» → catálogo honesto; charla no', () => {
    for (const si of ['ayuda', 'que sabes hacer', 'que puedes hacer', 'lista de comandos', 'como te uso']) {
        assert.ok(pul.responderAyuda(si), si);
    }
    assert.ok(pul.CATALOGO_AYUDA.includes('busca la erupción') && pul.CATALOGO_AYUDA.includes('página web'));
    for (const no of ['ayudame a entender la vida', 'que haces', 'hola']) {
        assert.equal(pul.responderAyuda(no), null, no);
    }
});

test('guardianes: main.js pule UNA vez y TODOS los oficios reciben pulido', async () => {
    const fs = await import('node:fs');
    const src = fs.readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    assert.ok(src.includes('const pulido = pulidora.pulir(limpio)'), 'se pule una vez');
    assert.ok(src.includes("historial.push({ rol: 'usuario', texto: limpio })"),
        'el historial guarda la frase ORIGINAL del usuario');
    const oficios = ['pulso.procesarOrden(pulido)', 'iniciativa.procesarMensaje(dirDatos, pulido',
        'memoria.procesarMensaje(dirDatos, pulido)', 'pilotoWeb.procesarMensaje(leerConfig(dirDatos), pulido',
        'lector.procesarMensaje(leerConfig(dirDatos), pulido', 'buscadora.procesarMensaje(leerConfig(dirDatos), pulido',
        'webera.procesarMensaje(leerConfig(dirDatos), pulido', 'oficinista.procesarMensaje(dirDatos, leerConfig(dirDatos), pulido',
        'ordenador.procesarMensaje(dirDatos, leerConfig(dirDatos), pulido', 'enrutadora.decidir(pulido'];
    for (const o of oficios) assert.ok(src.includes(o), 'oficio sin pulir: ' + o);
    assert.ok(src.includes('pulidora.responderAyuda(llano)'), 'la ayuda global está cableada');
});
