/** Pruebas del dominio del Ordenador de PC (porte del 1.29). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const clasificador = require('../main/orden/clasificador.js');
const duplicados = require('../main/orden/duplicados.js');
const planificador = require('../main/orden/planificador.js');
const politica = require('../main/orden/politica.js');

const AHORA = Date.parse('2026-11-12T12:00:00');

function archivo(sobrescribe) {
    return {
        ruta: 'C:/Users/yo/Downloads/x.bin', nombre: 'x.bin', extension: 'bin',
        tamanoBytes: 10, modificadoEpochMs: AHORA - 86400000, zona: 'Downloads',
        ...sobrescribe
    };
}

/* --- Clasificador ---------------------------------------------------- */

test('categorías de PC: exe/msi instaladores, iso comprimido', () => {
    assert.equal(clasificador.categoriaDe('exe'), 'INSTALADOR');
    assert.equal(clasificador.categoriaDe('msi'), 'INSTALADOR');
    assert.equal(clasificador.categoriaDe('iso'), 'COMPRIMIDO');
    assert.equal(clasificador.categoriaDe('pdf'), 'DOCUMENTO');
    assert.equal(clasificador.categoriaDe('JPG'), 'IMAGEN');
    assert.equal(clasificador.categoriaDe('xyz'), 'OTRO');
});

test('basura: temporales siempre; vacíos solo si están fríos', () => {
    assert.ok(clasificador.esBasura(archivo({ extension: 'crdownload' }), AHORA));
    assert.ok(clasificador.esBasura(
        archivo({ tamanoBytes: 0, modificadoEpochMs: AHORA - 4 * 86400000 }), AHORA));
    assert.ok(!clasificador.esBasura(
        archivo({ tamanoBytes: 0, modificadoEpochMs: AHORA - 3600000 }), AHORA));
});

/* --- Duplicados ------------------------------------------------------ */

test('duplicados por contenido: el original es el más antiguo', () => {
    const a = archivo({ ruta: 'C:/d/a.jpg', nombre: 'a.jpg', modificadoEpochMs: 1000 });
    const b = archivo({ ruta: 'C:/d/b.jpg', nombre: 'b.jpg', modificadoEpochMs: 2000 });
    const c = archivo({ ruta: 'C:/d/c.jpg', nombre: 'c.jpg', tamanoBytes: 99 });
    const grupos = duplicados.encontrar([b, a, c], () => 'mismohash');
    assert.equal(grupos.length, 1);
    assert.equal(grupos[0].original.ruta, 'C:/d/a.jpg');
    assert.equal(grupos[0].copias.length, 1);
});

test('hash null = archivo intocable (ante la duda, no se toca)', () => {
    const a = archivo({ ruta: 'C:/d/a.jpg' });
    const b = archivo({ ruta: 'C:/d/b.jpg' });
    assert.equal(duplicados.encontrar([a, b], () => null).length, 0);
});

/* --- Planificador ----------------------------------------------------- */

test('prioridades: basura antes que duplicado, duplicado antes que mover', () => {
    const roto = archivo({ ruta: 'C:/u/Downloads/x.crdownload', nombre: 'x.crdownload', extension: 'crdownload' });
    const foto1 = archivo({ ruta: 'C:/u/Downloads/f1.jpg', nombre: 'f1.jpg', extension: 'jpg', modificadoEpochMs: 1000 });
    const foto2 = archivo({ ruta: 'C:/u/Downloads/f2.jpg', nombre: 'f2.jpg', extension: 'jpg', modificadoEpochMs: 2000 });
    const plan = planificador.construir(
        [roto, foto1, foto2], 'C:/u', 'C:/u/Marionett/Papelera/2026-11-12', AHORA, () => 'h');
    const tipos = plan.acciones.map((a) => a.tipo);
    assert.deepEqual(tipos.sort(), ['CUARENTENA_BASURA', 'CUARENTENA_DUPLICADO', 'MOVER']);
    const mueve = plan.acciones.find((a) => a.tipo === 'MOVER');
    assert.ok(mueve.destino.includes('Marionett/Ordenado/Imágenes/'));
    assert.match(mueve.destino, /\/\d{4}-\d{2}\/f1\.jpg$/);
});

test('un archivo que ya vive donde le toca no genera acción', () => {
    const anoMes = planificador.anoMesDe(AHORA - 86400000);
    const ya = archivo({
        ruta: 'C:/u/Marionett/Ordenado/Imágenes/' + anoMes + '/foto.jpg',
        nombre: 'foto.jpg', extension: 'jpg'
    });
    const plan = planificador.construir([ya], 'C:/u', 'C:/u/pap', AHORA, () => 'h');
    assert.equal(plan.acciones.length, 0);
});

test('resumen legible con MB recuperables', () => {
    const plan = {
        acciones: [
            { tipo: 'MOVER', bytes: 10 },
            { tipo: 'CUARENTENA_DUPLICADO', bytes: 5 * 1024 * 1024 }
        ]
    };
    const texto = planificador.resumen(plan);
    assert.match(texto, /1 para archivar/);
    assert.match(texto, /1 duplicados a papelera/);
    assert.match(texto, /~5 MB recuperables/);
});

/* --- Política de chat -------------------------------------------------- */

test('órdenes que sí son órdenes', () => {
    const O = politica.ORDEN;
    assert.equal(politica.interpretar('Ordena mis archivos', false), O.ORDENAR);
    assert.equal(politica.interpretar('¡organiza el escritorio!', false), O.ORDENAR);
    assert.equal(politica.interpretar('limpia mis descargas', false), O.ORDENAR);
    assert.equal(politica.interpretar('ordená la compu', false), O.ORDENAR);
    assert.equal(politica.interpretar('deshaz el orden', false), O.DESHACER);
    assert.equal(politica.interpretar('vacía la papelera', false), O.VACIAR_PAPELERA);
    assert.equal(politica.interpretar('¿qué hay en la papelera?', false), O.ESTADO);
});

test('frases que NO son órdenes', () => {
    assert.equal(politica.interpretar('mis archivos están ordenados', false), null);
    assert.equal(politica.interpretar('¿me ayudas con la tarea?', false), null);
    assert.equal(politica.interpretar('sí', false), null); // sin plan pendiente, un sí no es nada
});

test('con plan pendiente, sí/no confirman o cancelan', () => {
    const O = politica.ORDEN;
    assert.equal(politica.interpretar('sí', true), O.CONFIRMAR);
    assert.equal(politica.interpretar('dale, hazlo', true), O.CONFIRMAR);
    assert.equal(politica.interpretar('no, mejor no', true), O.CANCELAR);
    assert.equal(politica.interpretar('¿y si mañana?', true), null);
});

/* ------------------------------------------------------------------ */
/* v0.8: ordenar CUALQUIER carpeta o disco (el destino vive en su disco) */
/* ------------------------------------------------------------------ */

test('ordenador: zonaObjetivo entiende disco y carpeta explícita', () => {
    const ordenador = require('../main/orden/ordenador.js');
    // disco entero (solo archivos sueltos de la raíz; subcarpetas jamás)
    const d = ordenador.zonaObjetivo('ordena el disco D');
    assert.deepEqual(d.zonas, ['D:/']);
    assert.equal(d.raiz, 'D:'); // lo de D: se queda en D:
    // carpeta con ruta
    const c = ordenador.zonaObjetivo('ordena la carpeta D:\\Clips\\Viejos');
    assert.deepEqual(c.zonas, ['D:/Clips/Viejos']);
    assert.equal(c.raiz, 'D:');
    // carpeta en C: → el destino es el de siempre (perfil del usuario)
    const cc = ordenador.zonaObjetivo('ordena la carpeta C:\\Users\\h\\Videos');
    assert.equal(cc.raiz, ordenador.raizDestino());
    // sin objetivo → zonas de siempre
    assert.equal(ordenador.zonaObjetivo('ordena mis descargas'), null);
    // «unidad d» también vale
    assert.deepEqual(ordenador.zonaObjetivo('ordena la unidad d').zonas, ['D:/']);
});
