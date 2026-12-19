/**
 * DEPURACIÓN EXTREMA: carga main.js REAL con Electron emulado, deja
 * correr el arranque (relojes incluidos), dispara los handlers IPC más
 * delicados (doble clic = mira esto, motor:error) e imprime el buffer de
 * la consola de errores. Uso:  node herramientas/arranque-simulado.js
 */
'use strict';
const Module = require('module');
const path = require('path');

const rutaMock = path.join(__dirname, 'electron-mock.js');
const cargaOriginal = Module._load;
Module._load = function (request, ...resto) {
    if (request === 'electron') return cargaOriginal.call(this, rutaMock, ...resto);
    return cargaOriginal.call(this, request, ...resto);
};

const diagnostico = require('../main/diagnostico.js');
diagnostico._reiniciar();

const erroresNoVistos = [];
process.on('uncaughtException', (e) => {
    erroresNoVistos.push('UNCAUGHT: ' + (e.stack || e));
    console.log('UNCAUGHT:', e.stack || e);
});
process.on('unhandledRejection', (r) => {
    erroresNoVistos.push('RECHAZO: ' + ((r && r.stack) || r));
    console.log('RECHAZO:', (r && r.stack) || r);
});

console.log('== cargando main.js real (Electron emulado) ==');
try {
    require('../main/main.js');
} catch (e) {
    console.log('MAIN EXPLOTÓ AL CARGAR:', e.stack || e);
    for (const x of erroresNoVistos) console.log(x);
    process.exit(1);
}

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
    await dormir(1500);   // whenReady + primer tick del reloj del borde (400 ms)

    // El mock expone los canales registrados:
    const mock = require('electron');
    const oyentes = mock.ipcMain._oyentes;
    const manejadores = mock.ipcMain._manejadores;
    console.log('canales on:', [...oyentes.keys()].join(', '));
    console.log('canales handle:', [...manejadores.keys()].join(', '));

    // --- Disparar lo delicado ---
    try {
        const f = oyentes.get('motor:error');
        if (f) f({}, 'PRUEBA: VRM no encontrado (simulado)');
        else console.log('FALTA handler de motor:error');
    } catch (e) { console.log('motor:error EXPLOTÓ:', e.message); }

    try {
        const f = oyentes.get('avatar:dobleToque');
        if (f) await f({});
        else console.log('FALTA handler de avatar:dobleToque');
    } catch (e) { console.log('avatar:dobleToque EXPLOTÓ:', e.stack); }

    try {
        const f = oyentes.get('motor:listo');
        if (f) f({});
    } catch (e) { console.log('motor:listo EXPLOTÓ:', e.message); }

    // --- Más superficies: voz, config, caricia, pensamiento ---
    const invocar = async (canal, ...args) => {
        const f = manejadores.get(canal);
        if (!f) { console.log('FALTA handle de ' + canal); return null; }
        try { return await f({}, ...args); }
        catch (e) { console.log(canal + ' EXPLOTÓ:', e.stack || e); return null; }
    };
    const disparar = (canal, ...args) => {
        const f = oyentes.get(canal);
        if (!f) { console.log('FALTA on de ' + canal); return; }
        try { f({}, ...args); }
        catch (e) { console.log(canal + ' EXPLOTÓ:', e.stack || e); }
    };
    await invocar('config:leer');
    await invocar('animaciones:listar');
    await invocar('diagnostico:leer');
    await invocar('voz:transcribir', { base64: '', formato: 'webm' });
    disparar('avatar:toque', 0.5, 0.5);
    disparar('avatar:toque', 0.5, 0.5);
    disparar('avatar:toque', 0.5, 0.5);   // 3 toques = caricia (C3)
    disparar('motor:pensamiento', JSON.stringify({ texto: 'prueba de pensamiento' }));
    disparar('ventana:solida');
    disparar('ventana:fantasma');

    // --- ADVERSARIAL: cargas hostiles por IPC ---
    if (process.argv.includes('--ataque')) {
        console.log('modo ataque: cargas hostiles por IPC...');
        const inv = async (canal, ...args) => {
            const f = manejadores.get(canal);
            if (!f) return;
            try { return await f({}, ...args); }
            catch (e) { console.log('  ' + canal + ' rechazó (esperado):', String(e.message || e).slice(0, 90)); }
        };
        const dis = (canal, ...args) => {
            const f = oyentes.get(canal);
            if (!f) return;
            try { f({}, ...args); }
            catch (e) { console.log('  ' + canal + ' lanzó (NO esperado):', String(e.stack || e).slice(0, 300)); }
        };
        //1. config envenenada (debía tumbar el próximo arranque)
        await inv('config:guardar', { ventana: { x: 'hack', ancho: 'boom', y: null } });
        await inv('config:guardar', { __proto__: { polluted: true }, constructor: 'x' });
        const cfg = await inv('config:leer');
        const vv = (cfg && cfg.ventana) || {};
        const malos = ['x', 'y', 'ancho', 'alto'].filter((k) =>
            vv[k] !== undefined && !(typeof vv[k] === 'number' && Number.isFinite(vv[k])));
        console.log('  geometría envenenada que persistió:', malos.length ? malos : 'ninguna');
        console.log('  prototipo polluto:', {}.polluted !== undefined ? 'SÍ (FALLO)' : 'no');
        //2. pensamiento con JSON basura
        dis('motor:pensamiento', '{{{ no es json');
        dis('motor:pensamiento', null);
        dis('motor:pensamiento', JSON.stringify({ texto: 'x'.repeat(100000) }));
        //3. toques con NaN y coordenadas absurdas
        dis('avatar:toque', NaN, NaN);
        dis('avatar:toque', -99999, 99999);
        dis('avatar:toque', Infinity, 0);
        //4. ráfaga de doble clic (20 en50 ms)
        for (let i = 0; i < 20; i++) dis('avatar:dobleToque');
        //5. solido/fantasma en ráfaga
        for (let i = 0; i < 10; i++) { dis('ventana:solida'); dis('ventana:fantasma'); }
        //6. voz con cargas corruptas
        await inv('voz:transcribir', { base64: '!!!no-base64!!!', formato: 'webm' });
        await inv('voz:transcribir', { base64: 'A'.repeat(5000000), formato: 'webm' });
        await inv('voz:transcribir', null);
        await inv('chat:enviar', null);
        await inv('chat:enviar', 'x'.repeat(200000));
        //7. animaciones con rutas hostiles
        await inv('animaciones:importar', ['../../../etc/passwd', 'C:\\Windows\\System32\\config']);
        await inv('animaciones:listar');
        //8. dobleToque mientras mira + reloj invertido simulado ya cubierto en unit
        await dormir(1500);
        console.log('  ataques lanzados.');
    }

    await dormir(2500);   // segundo tick del borde + microtareas

    // --largo: deja correr relojes que tardan (tareas30 s, pulso60 s)
    if (process.argv.includes('--largo')) {
        console.log('modo largo: esperando70 s a los relojes de tareas y pulso...');
        await dormir(70000);
    }

    console.log('\n== CONSOLE DE ERRORES (buffer) ==');
    const entradas = diagnostico.leer();
    if (!entradas.length) console.log('(vacío: cero errores en el arranque simulado)');
    for (const e of entradas) {
        console.log('[' + new Date(e.ms).toISOString() + '] <' + e.area + '> ' +
            e.mensaje + (e.veces > 1 ? ' (x' + e.veces + ')' : '') +
            (e.detalle ? '\n    ' + String(e.detalle).split('\n').slice(0, 4).join('\n    ') : ''));
    }
    console.log('\nresumen:', JSON.stringify(diagnostico.resumen()));
    if (erroresNoVistos.length) {
        console.log('\n== EXCEPCIONES DEL PROPIO HARNESS ==');
        for (const x of erroresNoVistos) console.log(x);
    }
    const relojes = ['pulso', 'borde', 'iniciativa', 'tareas'];
    const areas = new Set(entradas.map((e) => e.area));
    console.log('\nrelojes con fallos:', relojes.filter((r) => areas.has(r)).join(', ') || 'ninguno');
    process.exit(0);
})().catch((e) => { console.log('HARNESS roto:', e.stack); process.exit(1); });
