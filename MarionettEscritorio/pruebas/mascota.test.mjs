/** Pruebas del modo mascota: zonas, vida propia, recordatorios, geometría. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { Module } from 'node:module';

const require = createRequire(import.meta.url);
// E25: mascota.js pide 'electron' al cargar (screen); usamos el mock
// (mismo truco que universal.test) para probar el paseo en node puro.
const rutaMock = fileURLToPath(new URL('../herramientas/electron-mock.js', import.meta.url));
const cargaOriginal = Module._load;
Module._load = function (request, ...resto) {
    if (request === 'electron') return cargaOriginal.call(this, rutaMock, ...resto);
    return cargaOriginal.call(this, request, ...resto);
};
const zonas = require('../main/mascota/zonas.js');
const mascota = require('../main/mascota/mascota.js');
const vida = require('../main/mascota/vidaPropia.js');
const recordatorios = require('../main/mascota/recordatorios.js');
const geometria = require('../main/mascota/geometriaVentanas.js');

/* --- Zonas (click-through) ------------------------------------------ */

test('zonas: barra y chat abierto son sólidos, esquinas son fantasma', () => {
    const ANCHO = 420, ALTO = 640;
    assert.ok(zonas.esSolido(400, 10, ANCHO, ALTO, null));              // barra
    assert.ok(zonas.esSolido(200, ALTO - 20, ANCHO, ALTO, null, true)); // pie con chat abierto
    assert.ok(zonas.esSolido(210, 320, ANCHO, ALTO, null));             // cuerpo del avatar
    assert.ok(!zonas.esSolido(10, 320, ANCHO, ALTO, null));             // borde izq: fantasma
    assert.ok(!zonas.esSolido(410, 100, ANCHO, ALTO, null));            // borde der: fantasma
    assert.ok(zonas.esSolido(10, 320, ANCHO, ALTO, 'ui'));              // un botón siempre captura
    // E14.3: chat CERRADO → la banda inferior deja de capturar el mouse
    // (si no, habría una franja muerta sobre el escritorio).
    assert.ok(!zonas.esSolido(200, ALTO - 20, ANCHO, ALTO, null));
    assert.ok(!zonas.esSolido(50, ALTO - 10, ANCHO, ALTO, null, false));
});

/* --- Vida propia ------------------------------------------------------ */

const CTX_BASE = {
    cursorVelocidadPxS: 0,
    msSinActividadUsuario: 1000,
    msDesdeUltimaAccion: 0,
    ventana: { x: 100, y: 100, ancho: 420, alto: 640 },
    areaTrabajo: { x: 0, y: 0, ancho: 1920, alto: 1040 },
    cursor: { x: 960, y: 500 },
    ventanaActiva: null,
    intensidad: 'salvaje',
    aleatorio: 0.999
};

test('vida: se duerme sin actividad y despierta al volver el mouse', () => {
    const duerme = vida.decidir('despierta', { ...CTX_BASE, msSinActividadUsuario: vida.MS_PARA_DORMIR + 1 });
    assert.equal(duerme.accion, 'dormir');
    const sigue = vida.decidir('dormida', { ...CTX_BASE, msSinActividadUsuario: 60000 });
    assert.equal(sigue.accion, 'nada');
    const despierta = vida.decidir('dormida', { ...CTX_BASE, msSinActividadUsuario: 500 });
    assert.equal(despierta.accion, 'despertar');
});

test('vida: cursor frenético = persecución (salvo tranquila)', () => {
    const caza = vida.decidir('despierta', { ...CTX_BASE, cursorVelocidadPxS: 2000 });
    assert.equal(caza.accion, 'perseguir');
    assert.ok(caza.destino.x >= 0 && caza.destino.y >= 0);
    const pasiva = vida.decidir('despierta',
        { ...CTX_BASE, cursorVelocidadPxS: 2000, intensidad: 'tranquila' });
    assert.notEqual(pasiva.accion, 'perseguir');
});

test('vida: salvaje pasea con azar favorable; tranquila casi nunca', () => {
    const pasea = vida.decidir('despierta', { ...CTX_BASE, aleatorio: 0.05 });
    assert.ok(['pasear', 'posarse'].includes(pasea.accion));
    const quieta = vida.decidir('despierta', { ...CTX_BASE, intensidad: 'tranquila', aleatorio: 0.5 });
    assert.equal(quieta.accion, 'nada');
});

test('vida: se posa en la ventana activa y el destino queda en pantalla', () => {
    const activa = { x: 500, y: 300, ancho: 800, alto: 500, titulo: 'Notepad' };
    const r = vida.decidir('despierta', { ...CTX_BASE, ventanaActiva: activa, aleatorio: 0.01 });
    assert.equal(r.accion, 'posarse');
    assert.equal(r.estado, 'posada');
    assert.ok(r.destino.x >= 0 && r.destino.x <= 1920 - 420);
    assert.ok(r.destino.y >= 0 && r.destino.y <= 1040 - 640);
});

test('vida: sujetar nunca deja la ventana fuera del área', () => {
    const lejos = vida.sujetar({ x: -500, y: 99999 },
        { ancho: 420, alto: 640 }, { x: 0, y: 0, ancho: 1920, alto: 1040 });
    assert.equal(lejos.x, 0);
    assert.equal(lejos.y, 1040 - 640);
});

/* --- Recordatorios ----------------------------------------------------- */

const MEDIODIA = new Date(2026, 10, 12, 12, 0, 0).getTime();

test('recordatorio relativo: «en 20 minutos»', () => {
    const r = recordatorios.parsear('recuérdame sacar el pollo en 20 minutos', MEDIODIA);
    assert.equal(r.texto, 'sacar el pollo');
    assert.equal(r.cuandoMs, MEDIODIA + 20 * 60000);
});

test('recordatorio absoluto: «a las 3:30 pm» y el salto a mañana', () => {
    const r = recordatorios.parsear('recuérdame la reunión a las 3:30 pm', MEDIODIA);
    assert.equal(new Date(r.cuandoMs).getHours(), 15);
    assert.equal(new Date(r.cuandoMs).getMinutes(), 30);
    const ayer = recordatorios.parsear('recuérdame tomar agua a las 9 am', MEDIODIA);
    assert.ok(ayer.cuandoMs > MEDIODIA); // las 9 am ya pasaron → mañana
});

test('frases que no son recordatorios devuelven null', () => {
    assert.equal(recordatorios.parsear('¿me recuerdas?', MEDIODIA), null);
    assert.equal(recordatorios.parsear('hola, ¿cómo estás?', MEDIODIA), null);
    assert.equal(recordatorios.parsear('recuérdame en 0 minutos', MEDIODIA), null);
});

test('vencidos separa bien y confirma con hora legible', () => {
    const lista = [
        { texto: 'ya', cuandoMs: MEDIODIA - 1 },
        { texto: 'luego', cuandoMs: MEDIODIA + 60000 }
    ];
    const { listos, pendientes } = recordatorios.vencidos(lista, MEDIODIA);
    assert.equal(listos.length, 1);
    assert.equal(pendientes.length, 1);
    assert.match(recordatorios.confirmacion(lista[1]), /12:01/);
});

/* --- Geometría (el parser puro del PowerShell) -------------------------- */

test('geometría: salida válida, título con tabs ausentes y basura', () => {
    const v = geometria.interpretarSalida('Mi Documento - Word\t100\t50\t900\t700\n');
    assert.deepEqual(v, { titulo: 'Mi Documento - Word', x: 100, y: 50, ancho: 800, alto: 650 });
    assert.equal(geometria.interpretarSalida('basura sin tabs'), null);
    assert.equal(geometria.interpretarSalida('t\t0\t0\t0\t0'), null); // rect vacío
});

/* E25 — el paseo propio avisa con fecha límite (no se confunde con arrastre). */

test('mascota: moverSuave avisa alMoverInterno con ~1 s de cola en cada paso', async () => {
    let ultimoMs = 0, avisos = 0;
    mascota.activar({
        ventana: () => null, enMotor: () => {}, decir: () => {},
        comentarioIA: async () => {}, leerConfig: () => ({}),
        alMoverInterno: (ms) => { ultimoMs = ms; avisos++; }
    });
    try {
        const win = {
            getBounds: () => ({ x: 0, y: 0, width: 420, height: 640 }),
            setPosition: () => {}
        };
        mascota.moverSuave(win, { x: 60, y: 60 }, 60);
        assert.ok(avisos >= 1, 'al primer instante debe avisar');
        const ahora = Date.now();
        assert.ok(ultimoMs >= ahora + 800 && ultimoMs <= ahora + 1300,
            'la cola es ~' + (ultimoMs - ahora) + ' ms (esperado ~' + mascota.MOVER_COLA_MS + ')');
        await new Promise((r) => setTimeout(r, 140));   // deja terminar la animación corta
        assert.ok(avisos >= 2, 'cada paso renueva el aviso');
        assert.ok(ultimoMs <= Date.now() + mascota.MOVER_COLA_MS + 200,
            'la cola nunca sobrepasa su tope');
    } finally {
        mascota.desactivar();
    }
});

/* E26 — la mascota Cede la ventana al arrastre del usuario. */

function ventanaFalsa(contador) {
    return {
        isDestroyed: () => false,
        isVisible: () => true,
        getBounds: () => ({ x: 0, y: 0, width: 420, height: 640 }),
        setPosition: () => { contador.pasos++; }
    };
}

test('mascota: moverSuave se detiene al instante si el usuario agarra a mitad de paseo', async () => {
    let arrastre = false;
    const contador = { pasos: 0 };
    mascota.activar({
        ventana: () => null, enMotor: () => {}, decir: () => {},
        comentarioIA: async () => {}, leerConfig: () => ({}),
        enArrastre: () => arrastre
    });
    try {
        mascota.moverSuave(ventanaFalsa(contador), { x: 300, y: 300 }, 4000);
        await new Promise((r) => setTimeout(r, 80));
        const durante = contador.pasos;
        assert.ok(durante > 0, 'el paseo arranca solo');
        arrastre = true;   // el usuario agarra la ventana
        await new Promise((r) => setTimeout(r, 80));
        assert.equal(contador.pasos, durante, 'al agarrar, el paseo no da ni un paso más');
    } finally {
        mascota.desactivar();
    }
});

test('mascota: con arrastre el latido no pasea ni persigue; sin arrastre vuelve a pasear', async () => {
    let arrastre = true;
    const contador = { pasos: 0 };
    const win = ventanaFalsa(contador);
    mascota.activar({
        ventana: () => win, enMotor: () => {}, decir: () => {},
        comentarioIA: async () => {}, leerConfig: () => ({}),
        enArrastre: () => arrastre
    });
    try {
        // Fase1: con arrastre — sesenta latidos jamás mueven la ventana.
        for (let i = 0; i < 60; i++) mascota._latido();
        await new Promise((r) => setTimeout(r, 60));
        assert.equal(contador.pasos, 0, 'con arrastre: ni un paso');
        // Fase2: sin arrastre — con ~34 % por latido, en pocos tarda pasea.
        arrastre = false;
        let hallado = false;
        for (let i = 0; i < 40 && !hallado; i++) {
            mascota._latido();
            await new Promise((r) => setTimeout(r, 25));
            if (contador.pasos > 0) hallado = true;
        }
        assert.ok(hallado, 'sin arrastre: ella vuelve a pasear (salvaje, ~34 % por latido)');
    } finally {
        mascota.desactivar();
    }
});
