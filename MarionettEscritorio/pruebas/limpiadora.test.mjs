/** Pruebas de la Limpiadora: intérprete, parsing, informe, plan y el
 *  flujo diagnóstico→plan→sí→limpieza con PowerShell de mentira. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const limpiadora = require('../main/limpieza/limpiadora.js');

const GB = 1024 * 1024 * 1024;
const MB = 1024 * 1024;

function dirTemporal() {
    return mkdtempSync(join(tmpdir(), 'marionett-limpia-'));
}

/* ------------------------------------------------------------------ */
/* Intérprete                                                          */
/* ------------------------------------------------------------------ */

test('limpiadora: entiende diagnóstico, limpieza y confirmaciones', () => {
    assert.equal(limpiadora.interpretar('analiza el disco', false), 'DIAGNOSTICO');
    assert.equal(limpiadora.interpretar('¿Por qué está lleno el disco C?', false), 'DIAGNOSTICO');
    assert.equal(limpiadora.interpretar('¿cuánto espacio puedo liberar?', false), 'DIAGNOSTICO');
    assert.equal(limpiadora.interpretar('limpia el disco', false), 'LIMPIAR');
    assert.equal(limpiadora.interpretar('libera espacio', false), 'LIMPIAR');
    assert.equal(limpiadora.interpretar('haz una limpieza de disco', false), 'LIMPIAR');
    assert.equal(limpiadora.interpretar('sí', true), 'CONFIRMAR');
    assert.equal(limpiadora.interpretar('no', true), 'CANCELAR');
    // sin pendiente, sí/no no son míos
    assert.equal(limpiadora.interpretar('sí', false), null);
    assert.equal(limpiadora.interpretar('limpia la cocina', false), null);
    assert.equal(limpiadora.interpretar('hola', false), null);
});

test('limpiadora: las frases REALES que antes caían al LLM (bug v0.7.0)', () => {
    // Orden de limpieza en lenguaje natural
    assert.equal(limpiadora.interpretar('limpia mi disco C:', false), 'LIMPIAR');
    assert.equal(limpiadora.interpretar('limpia el disco duro', false), 'LIMPIAR');
    assert.equal(limpiadora.interpretar('límpiame el disco', false), 'LIMPIAR');
    assert.equal(limpiadora.interpretar('ayúdame a limpiar el disco', false), 'LIMPIAR');
    assert.equal(limpiadora.interpretar('limpia mi pc', false), 'LIMPIAR');
    assert.equal(limpiadora.interpretar('libera espacio en C:', false), 'LIMPIAR');
    assert.equal(limpiadora.interpretar('limpia la basura', false), 'LIMPIAR');
    assert.equal(limpiadora.interpretar('quiero limpiar mi disco', false), 'LIMPIAR');
    // Preguntas de diagnóstico en lenguaje natural
    assert.equal(limpiadora.interpretar('¿a dónde se fue mi espacio?', false), 'DIAGNOSTICO');
    assert.equal(limpiadora.interpretar('¿qué está ocupando mi disco?', false), 'DIAGNOSTICO');
    assert.equal(limpiadora.interpretar('por qué está lleno mi disco C:', false), 'DIAGNOSTICO');
    assert.equal(limpiadora.interpretar('revisa mi disco c', false), 'DIAGNOSTICO');
});

test('limpiadora: deja pasar lo que es terreno del Ordenador', () => {
    assert.equal(limpiadora.interpretar('ordena mis descargas', false), null);
    assert.equal(limpiadora.interpretar('limpia mis descargas', false), null);
    assert.equal(limpiadora.interpretar('limpia la carpeta de documentos', false), null);
    assert.equal(limpiadora.interpretar('vacía la papelera de cuarentena', false), null);
    assert.equal(limpiadora.interpretar('¿dónde pusiste mi archivo?', false), null);
});

/* ------------------------------------------------------------------ */
/* Parsing y formato                                                   */
/* ------------------------------------------------------------------ */

test('limpiadora: parsea medidas y apps tolerando basura', () => {
    const m = limpiadora.interpretarMedidas('papelera\t1073741824\r\nbasura sin tab\ntempUsuario\t52428800\nlibre\t18000000000\n');
    assert.equal(m.papelera, GB);
    assert.equal(m.tempUsuario, 50 * MB);
    assert.equal(m.libre, 18000000000);
    const a = limpiadora.interpretarApps('Unity Hub\t5368709120\nRoto\t\nGodot\t104857600\n');
    assert.deepEqual(a.map((x) => x.nombre), ['Unity Hub', 'Godot']);
});

test('limpiadora: formatearBytes legible', () => {
    assert.equal(limpiadora.formatearBytes(0), '0 MB');
    assert.equal(limpiadora.formatearBytes(5.5 * GB), '5.5 GB');
    assert.equal(limpiadora.formatearBytes(80 * MB), '80 MB');
});

/* ------------------------------------------------------------------ */
/* Plan e informe                                                      */
/* ------------------------------------------------------------------ */

const MEDIDAS = {
    papelera: 2 * GB, tempUsuario: 1.5 * GB, tempWindows: 300 * MB,
    wupdate: 4 * GB, doCache: 10 * MB,           // doCache bajo el mínimo
    hiberfil: 6 * GB, windowsOld: 25 * GB, libre: 16.8 * GB
};

test('limpiadora: el plan solo incluye zonas relevantes y marca las admin', () => {
    const plan = limpiadora.construirPlan(MEDIDAS);
    assert.deepEqual(plan.pasos.map((z) => z.id).sort(),
        ['papelera', 'tempUsuario', 'tempWindows', 'wupdate']);
    assert.equal(plan.hayAdmin, true);
    assert.equal(plan.totalBytes, 2 * GB + 1.5 * GB + 300 * MB + 4 * GB);
    const texto = limpiadora.describirPlan(plan);
    assert.ok(texto.includes('¿Procedo?'));
    assert.ok(texto.includes('UAC'));
    assert.ok(texto.includes('(†)'));
});

test('limpiadora: el informe separa lo mío de las decisiones del usuario', () => {
    const informe = limpiadora.construirInforme(MEDIDAS,
        [{ nombre: 'Unity Hub', bytes: 5 * GB }, { nombre: 'Godot', bytes: 100 * MB }]);
    assert.ok(informe.includes('BASURA SEGURA'));
    assert.ok(informe.includes('Windows Update: 4.0 GB'));
    assert.ok(informe.includes('DECISIONES TUYAS'));
    assert.ok(informe.includes('powercfg /h off'));         // hibernación: solo consejo
    assert.ok(informe.includes('Windows.old'));             // solo consejo
    assert.ok(informe.includes('Unity Hub (5.0 GB)'));      // apps: solo informe
    assert.ok(informe.includes('ordena mis descargas'));    // puente al Ordenador
    assert.ok(!informe.includes('Delivery'));               // 10 MB: ni se menciona
});

/* ------------------------------------------------------------------ */
/* Guiones PS                                                          */
/* ------------------------------------------------------------------ */

test('limpiadora: los guiones de borrado solo tocan las zonas pedidas', () => {
    const u = limpiadora.guionLimpiarUsuario(['papelera', 'tempUsuario', 'wupdate']);
    assert.ok(u.includes('Clear-RecycleBin'));
    assert.ok(u.includes('$env:TEMP'));
    assert.ok(!u.includes('SoftwareDistribution')); // eso es de admin
    const a = limpiadora.guionLimpiarAdmin(['tempWindows', 'wupdate']);
    assert.ok(a.includes('RunAs'));                 // una sola elevación UAC
    assert.ok(a.includes('SoftwareDistribution'));
    assert.ok(a.includes('wuauserv'));              // detiene y rearranca el servicio
    assert.ok(!a.includes('DeliveryOptimization'));
    assert.equal(limpiadora.guionLimpiarAdmin(['papelera']), null); // nada admin → null
    // Jamás comandos de borrado fuera del catálogo
    for (const g of [u, a]) {
        assert.ok(!g.includes('Documents') && !g.includes('Program Files'));
    }
});

/* ------------------------------------------------------------------ */
/* Flujo completo con PowerShell de mentira                            */
/* ------------------------------------------------------------------ */

function mundoPS() {
    const avisos = [];
    const corridos = [];
    let libre = 16 * GB;
    const io = {
        correrPS: async (guion) => {
            corridos.push(guion);
            if (guion.includes('Get-ChildItem')) {
                return 'papelera\t' + 2 * GB + '\ntempUsuario\t' + GB +
                       '\ntempWindows\t' + 500 * MB + '\nwupdate\t' + 3 * GB +
                       '\ndoCache\t0\nhiberfil\t0\nwindowsOld\t0\nlibre\t' + libre + '\n';
            }
            if (guion.includes('Get-PSDrive C')) {
                const r = 'libre\t' + libre + '\n';
                libre += 6 * GB; // la limpieza "liberó" 6 GB entre medidas
                return r;
            }
            if (guion.includes('Get-ItemProperty')) return 'Unity Hub\t' + 5 * GB + '\n';
            return ''; // borrados
        },
        avisar: (t) => avisos.push(t),
        ahora: () => Date.parse('2026-11-14T16:30:00')
    };
    return { io, avisos, corridos };
}

test('limpiadora: flujo limpiar → plan → sí → limpieza medida de verdad', async () => {
    limpiadora._reiniciar();
    const dir = dirTemporal();
    const { io, avisos, corridos } = mundoPS();

    // 1) «limpia el disco» responde al toque y el plan llega por burbuja.
    const r1 = limpiadora.procesarMensaje(dir, 'limpia el disco', io);
    assert.ok(r1.includes('TÚ decides'));
    await limpiadora._ultimaTarea();
    assert.ok(avisos[0].includes('¿Procedo?'));
    assert.ok(avisos[0].includes('6.5 GB')); // 2+1+0.5+3

    // 2) Nada se borró aún (el Remove-Item del TSV temporal de medidas no cuenta).
    assert.ok(!corridos.some((g) => g.includes('Remove-Item -Path') || g.includes('Clear-RecycleBin')));

    // 3) «sí» ejecuta: usuario + admin (UAC) y mide lo liberado.
    const r2 = limpiadora.procesarMensaje(dir, 'sí', io);
    assert.ok(r2.includes('UAC'));
    await limpiadora._ultimaTarea();
    assert.ok(corridos.some((g) => g.includes('Clear-RecycleBin')));
    assert.ok(corridos.some((g) => g.includes('RunAs')));
    const final = avisos[avisos.length - 1];
    assert.ok(final.includes('liberé 6.0 GB'));
    assert.ok(final.includes('medido, no estimado'));

    // 4) El diario quedó escrito.
    const { readFileSync } = await import('node:fs');
    const tsv = readFileSync(join(dir, 'operadora', 'bitacora.tsv'), 'utf8');
    assert.ok(tsv.includes('LIMPIEZA'));
    assert.ok(tsv.includes('6.0 GB'));
});

test('limpiadora: «no» cancela sin borrar nada', async () => {
    limpiadora._reiniciar();
    const dir = dirTemporal();
    const { io, corridos } = mundoPS();
    limpiadora.procesarMensaje(dir, 'limpia el disco', io);
    await limpiadora._ultimaTarea();
    const r = limpiadora.procesarMensaje(dir, 'no', io);
    assert.ok(r.includes('no borro nada'));
    assert.ok(!corridos.some((g) => g.includes('Remove-Item -Path') || g.includes('Clear-RecycleBin')));
    // y un «sí» tardío ya no hace nada
    assert.equal(limpiadora.procesarMensaje(dir, 'sí', io), null);
});

test('limpiadora: diagnóstico entrega la radiografía por burbuja', async () => {
    limpiadora._reiniciar();
    const { io, avisos } = mundoPS();
    const r = limpiadora.procesarMensaje(dirTemporal(), 'analiza el disco', io);
    assert.ok(r.includes('radiografía'));
    await limpiadora._ultimaTarea();
    assert.ok(avisos[0].includes('BASURA SEGURA'));
    assert.ok(avisos[0].includes('Unity Hub'));
});

test('limpiadora: si PowerShell muere, lo dice sin inventar', async () => {
    limpiadora._reiniciar();
    const avisos = [];
    const io = { correrPS: async () => null, avisar: (t) => avisos.push(t), ahora: () => 0 };
    limpiadora.procesarMensaje(dirTemporal(), 'analiza el disco', io);
    await limpiadora._ultimaTarea();
    assert.ok(avisos[0].includes('No pude medir'));
});

/* ------------------------------------------------------------------ */
/* Bugs de la captura v0.7.1: medición sin admin y desinstalar fingido */
/* ------------------------------------------------------------------ */

test('limpiadora: mide ELEVADO y si cancelan el UAC cae a parcial con aviso', async () => {
    limpiadora._reiniciar();
    const avisos = []; const corridos = [];
    const io = {
        correrPS: async (g) => {
            corridos.push(g);
            if (g.includes('RunAs')) return null; // usuario canceló el UAC
            if (g.includes('Get-ChildItem')) {
                return 'papelera\t0\ntempUsuario\t' + 200 * MB + '\ntempWindows\t0\nwupdate\t0\ndoCache\t0\nhiberfil\t0\nwindowsOld\t0\nlibre\t' + 16 * GB + '\n';
            }
            if (g.includes('Get-ItemProperty')) return 'Unity Hub\t' + 5 * GB + '\n';
            return '';
        },
        avisar: (t) => avisos.push(t), ahora: () => 1000
    };
    limpiadora.procesarMensaje(dirTemporal(), 'analiza el disco', io);
    await limpiadora._ultimaTarea();
    // Intentó elevado primero, cayó al plano, y el informe avisa que es parcial.
    assert.ok(corridos.some((g) => g.includes('RunAs') && g.includes('marionett_medidas.tsv')));
    assert.ok(avisos[0].includes('CIFRAS PARCIALES'));
    assert.ok(avisos[0].includes('Unity Hub'));
});

test('limpiadora: la medición cachea 5 min — un solo UAC para analizar y limpiar', async () => {
    limpiadora._reiniciar();
    const corridos = []; const avisos = [];
    const medicion = 'papelera\t' + 2 * GB + '\ntempUsuario\t' + GB + '\ntempWindows\t0\nwupdate\t0\ndoCache\t0\nhiberfil\t0\nwindowsOld\t0\nlibre\t' + 16 * GB + '\n';
    const io = {
        correrPS: async (g) => {
            corridos.push(g);
            if (g.includes('Get-ChildItem')) return medicion;
            if (g.includes('Get-ItemProperty')) return '';
            return 'libre\t' + 16 * GB + '\n';
        },
        avisar: (t) => avisos.push(t), ahora: () => 60000
    };
    const dir = dirTemporal();
    limpiadora.procesarMensaje(dir, 'analiza el disco', io);
    await limpiadora._ultimaTarea();
    limpiadora.procesarMensaje(dir, 'limpia el disco', io);
    await limpiadora._ultimaTarea();
    const medidasElevadas = corridos.filter((g) => g.includes('marionett_medidas.tsv'));
    assert.equal(medidasElevadas.length, 1); // la segunda usó el caché: cero UAC extra
    assert.ok(avisos[1].includes('¿Procedo?'));
});

test('limpiadora: entiende «desinstala X» y extrae el nombre', () => {
    assert.equal(limpiadora.interpretar('desinstala unity hub', false), 'DESINSTALAR');
    assert.equal(limpiadora.interpretar('Microsoft Edge desinstala este programa', false), 'DESINSTALAR');
    assert.equal(limpiadora.interpretar('quiero que desinstales WhatsApp', false), 'DESINSTALAR');
    assert.equal(limpiadora.nombreAppDe('desinstala unity hub'), 'unity hub');
    assert.equal(limpiadora.nombreAppDe('Microsoft Edge desinstala este programa'), 'microsoft edge');
    assert.equal(limpiadora.nombreAppDe('desinstálame el programa Godot por favor'), 'godot');
});

test('limpiadora: con Edge dice la VERDAD (Windows no deja desinstalarlo aquí)', () => {
    limpiadora._reiniciar();
    const r = limpiadora.procesarMensaje(dirTemporal(), 'Microsoft Edge desinstala este programa',
        { correrPS: async () => '', avisar: () => {}, ahora: () => 0 });
    assert.ok(r.includes('PROTEGE'));
    assert.ok(r.includes('no deja')); // honestidad, no un «listo, lo quité» falso
});

test('limpiadora: desinstalar real = buscar → confirmar → LANZAR el desinstalador oficial', async () => {
    limpiadora._reiniciar();
    const dir = dirTemporal();
    const avisos = []; const corridos = [];
    const io = {
        correrPS: async (g) => {
            corridos.push(g);
            if (g.includes('Get-ItemProperty')) return 'Unity Hub\t' + 5 * GB + '\tMsiExec.exe /X{ABC-123}\n';
            if (g.includes('marionett_desinstalar.cmd')) return 'lanzado\n';
            return '';
        },
        avisar: (t) => avisos.push(t), ahora: () => Date.parse('2026-11-14T17:30:00')
    };
    const r1 = limpiadora.procesarMensaje(dir, 'desinstala unity hub', io);
    assert.ok(r1.includes('buscar'));
    await limpiadora._ultimaTarea();
    assert.ok(avisos[0].includes('Unity Hub'));
    assert.ok(avisos[0].includes('¿Procedo?'));
    // Nada lanzado aún.
    assert.ok(!corridos.some((g) => g.includes('marionett_desinstalar.cmd')));

    limpiadora.procesarMensaje(dir, 'sí', io);
    await limpiadora._ultimaTarea();
    const lanzamiento = corridos.find((g) => g.includes('marionett_desinstalar.cmd'));
    assert.ok(lanzamiento.includes('MsiExec.exe /X{ABC-123}'));
    const final = avisos[avisos.length - 1];
    assert.ok(final.includes('Lancé'));
    assert.ok(final.includes('no terminado')); // honestidad: lanzado ≠ desinstalado
    const { readFileSync } = await import('node:fs');
    const tsv = readFileSync(join(dir, 'operadora', 'bitacora.tsv'), 'utf8');
    assert.ok(tsv.includes('DESINSTALAR'));
});

test('limpiadora: si el programa no existe lo dice, sin inventar', async () => {
    limpiadora._reiniciar();
    const avisos = [];
    const io = { correrPS: async () => '', avisar: (t) => avisos.push(t), ahora: () => 0 };
    limpiadora.procesarMensaje(dirTemporal(), 'desinstala fantasma 3000', io);
    await limpiadora._ultimaTarea();
    assert.ok(avisos[0].includes('No encontré'));
});

test('cerebro: el mensaje de sistema PROHÍBE fingir acciones (anti-fabulación)', async () => {
    const groq = (await import('../main/groq.js')).default ?? require('../main/groq.js');
    assert.ok(groq.MENSAJE_SISTEMA.includes('JAMÁS digas que desinstalaste'));
    assert.ok(groq.MENSAJE_SISTEMA.includes('desinstala <programa>'));
});

/* ------------------------------------------------------------------ */
/* Ronda v0.7.3: UAC roto por comillas, exploración a fondo, ubicación */
/* ------------------------------------------------------------------ */

test('limpiadora: los guiones ELEVADOS no llevan NI UNA comilla doble (bug v0.7.2)', () => {
    // La línea de comandos de Windows se come las comillas dobles al elevar:
    // el guion interno moría y la medición siempre caía a «parcial».
    for (const guion of [limpiadora.guionMedirAdmin(),
                         limpiadora.guionLimpiarAdmin(['tempWindows', 'wupdate', 'doCache'])]) {
        const interno = guion.split("'-Command','")[1].split("';")[0];
        assert.equal((interno.match(/"/g) || []).length, 0,
            'guion interno con comillas dobles: ' + interno.slice(0, 80));
    }
});

test('limpiadora: entiende exploración a fondo y elige unidades', () => {
    assert.equal(limpiadora.interpretar('analiza el disco D', false), 'EXPLORAR');
    assert.equal(limpiadora.interpretar('analiza el disco D:', false), 'EXPLORAR');
    assert.equal(limpiadora.interpretar('revisa todos mis archivos', false), 'EXPLORAR');
    assert.equal(limpiadora.interpretar('analiza a fondo el disco', false), 'EXPLORAR');
    assert.equal(limpiadora.interpretar('¿qué ocupa espacio en D:?', false), 'EXPLORAR');
    assert.equal(limpiadora.interpretar('analiza los discos C y D', false), 'EXPLORAR');
    // «analiza el disco» a secas sigue siendo el diagnóstico de C:
    assert.equal(limpiadora.interpretar('analiza el disco', false), 'DIAGNOSTICO');
    assert.deepEqual(limpiadora.unidadesDe('analiza el disco D:'), ['D']);
    assert.deepEqual(limpiadora.unidadesDe('analiza los discos C y D'), ['C', 'D']);
    assert.deepEqual(limpiadora.unidadesDe('revisa todos mis archivos'), ['C', 'D']);
});

test('limpiadora: entiende «¿dónde está X?» y extrae el objetivo', () => {
    assert.equal(limpiadora.interpretar('¿dónde está Ollama version?', false), 'UBICACION');
    assert.equal(limpiadora.interpretar('ubicación de VRoidStudio', false), 'UBICACION');
    assert.equal(limpiadora.interpretar('¿en qué carpeta está gemma?', false), 'UBICACION');
    assert.equal(limpiadora.nombreUbicacionDe('¿dónde está Ollama version?'), 'ollama');
    assert.equal(limpiadora.nombreUbicacionDe('ubicación de VRoidStudio'), 'vroidstudio');
    // «dónde pusiste» sigue siendo del Ordenador
    assert.equal(limpiadora.interpretar('¿dónde pusiste mi informe?', false), null);
});

test('limpiadora: parsea y reporta la exploración CON RUTAS', () => {
    const crudo = 'carpeta\t' + 50 * GB + '\tD:\\Proyectos\n' +
                  'archivo\t' + 8 * GB + '\tD:\\Proyectos\\escena.blend\n' +
                  'basura\t' + 300 * MB + '\tD:\\Descargas\\instalador_viejo.exe\n' +
                  'basuraTotal\t' + 500 * MB + '\n';
    const ex = limpiadora.interpretarExploracion(crudo);
    assert.equal(ex.carpetas[0].ruta, 'D:\\Proyectos');
    assert.equal(ex.archivos[0].bytes, 8 * GB);
    assert.equal(ex.basuraTotal, 500 * MB);
    const informe = limpiadora.construirInformeExploracion('D', ex);
    assert.ok(informe.includes('D:\\Proyectos\\escena.blend — 8.0 GB'));
    assert.ok(informe.includes('instalador_viejo.exe'));
    assert.ok(informe.includes('500 MB'));
    assert.ok(informe.includes('no la borro sola'));
});

test('limpiadora: flujo explorar → una burbuja por unidad', async () => {
    limpiadora._reiniciar();
    const avisos = []; const corridos = [];
    const io = {
        correrPS: async (g) => {
            corridos.push(g);
            return 'carpeta\t' + GB + '\tX:\\Algo\nbasuraTotal\t0\n';
        },
        avisar: (t) => avisos.push(t), ahora: () => 0
    };
    const r = limpiadora.procesarMensaje(dirTemporal(), 'analiza los discos C y D', io);
    assert.ok(r.includes('C:\\ y D:\\'));
    await limpiadora._ultimaTarea();
    assert.equal(avisos.length, 2);
    assert.ok(avisos[0].includes('A FONDO de C:'));
    assert.ok(avisos[1].includes('A FONDO de D:'));
    assert.ok(corridos[0].includes("$raiz='C:\\'"));
    assert.ok(corridos[1].includes("$raiz='D:\\'"));
});

test('limpiadora: «¿dónde está Ollama?» responde ruta + dónde viven los modelos', async () => {
    limpiadora._reiniciar();
    const avisos = [];
    const io = {
        correrPS: async (g) => g.includes('Uninstall')
            ? 'Ollama version 0.40.16\tC:\\Users\\Hermes\\AppData\\Local\\Programs\\Ollama\n'
            : '',
        avisar: (t) => avisos.push(t), ahora: () => 0
    };
    const r = limpiadora.procesarMensaje(dirTemporal(), '¿dónde está Ollama version?', io);
    assert.ok(r.includes('Buscando'));
    await limpiadora._ultimaTarea();
    assert.ok(avisos[0].includes('C:\\Users\\Hermes\\AppData\\Local\\Programs\\Ollama'));
    assert.ok(avisos[0].includes('.ollama\\models'));
    assert.ok(avisos[0].includes('ollama rm'));
});

test('limpiadora: ubicación cae a búsqueda por nombre y si no hay, lo dice', async () => {
    limpiadora._reiniciar();
    const avisos = [];
    // 1) ni programa ni archivos
    let io = { correrPS: async () => '', avisar: (t) => avisos.push(t), ahora: () => 0 };
    limpiadora.procesarMensaje(dirTemporal(), '¿dónde está fantasma3000?', io);
    await limpiadora._ultimaTarea();
    assert.ok(avisos[0].includes('No encontré'));
    // 2) no es programa pero aparece por nombre
    avisos.length = 0;
    io = {
        correrPS: async (g) => g.includes('Uninstall') ? '' :
            'hit\t' + 2 * GB + '\tD:\\Clips\\baile.vrma\nhit\t0\tD:\\Clips\\respaldo\n',
        avisar: (t) => avisos.push(t), ahora: () => 0
    };
    limpiadora.procesarMensaje(dirTemporal(), '¿dónde está baile?', io);
    await limpiadora._ultimaTarea();
    assert.ok(avisos[0].includes('D:\\Clips\\baile.vrma — 2.0 GB'));
});

/* ------------------------------------------------------------------ */
/* v0.8: basura a cuarentena y ubicación que consulta el diario        */
/* ------------------------------------------------------------------ */

test('limpiadora: explorar → «borra esa basura» → sí → cuarentena medida', async () => {
    limpiadora._reiniciar();
    const dir = dirTemporal();
    const avisos = []; const corridos = [];
    const io = {
        correrPS: async (g) => {
            corridos.push(g);
            if (g.includes('$raiz=')) {
                return 'carpeta\t' + 10 * GB + '\tD:\\Clips\n' +
                       'basura\t' + 300 * MB + '\tD:\\Descargas\\viejo.exe\n' +
                       'basura\t' + 100 * MB + '\tD:\\tmp\\resto.tmp\n' +
                       'basuraTotal\t' + 400 * MB + '\n';
            }
            if (g.includes('Move-Item')) return 'movidos\t2\t' + 400 * MB + '\n';
            return '';
        },
        avisar: (t) => avisos.push(t), ahora: () => Date.parse('2026-11-14T18:00:00')
    };
    limpiadora.procesarMensaje(dir, 'analiza el disco D:', io);
    await limpiadora._ultimaTarea();
    assert.ok(avisos[0].includes('«borra esa basura»')); // el informe invita

    const r1 = limpiadora.procesarMensaje(dir, 'borra esa basura', io);
    assert.ok(r1.includes('2 archivos'));
    assert.ok(r1.includes('400 MB'));
    assert.ok(r1.includes('¿Procedo?'));
    assert.ok(!corridos.some((g) => g.includes('Move-Item'))); // nada movido sin el sí

    limpiadora.procesarMensaje(dir, 'sí', io);
    await limpiadora._ultimaTarea();
    const guion = corridos.find((g) => g.includes('Move-Item'));
    assert.ok(guion.includes("'D:\\Descargas\\viejo.exe'"));
    assert.ok(guion.includes('Marionett')); // va a cuarentena, no a la nada
    assert.ok(guion.includes('$env:USERPROFILE')); // lo de C: iría al perfil
    const final = avisos[avisos.length - 1];
    assert.ok(final.includes('moví 2 de 2'));
    assert.ok(final.includes('2026-11-14'));
    const { readFileSync } = await import('node:fs');
    assert.ok(readFileSync(join(dir, 'operadora', 'bitacora.tsv'), 'utf8').includes('BASURA'));
});

test('limpiadora: «borra esa basura» sin exploración previa enseña el camino', () => {
    limpiadora._reiniciar();
    const r = limpiadora.procesarMensaje(dirTemporal(), 'borra esa basura',
        { correrPS: async () => '', avisar: () => {}, ahora: () => 0 });
    assert.ok(r.includes('analiza el disco'));
});

test('limpiadora: «¿dónde está X?» consulta el diario del Ordenador', async () => {
    limpiadora._reiniciar();
    const dir = dirTemporal();
    const { mkdirSync, writeFileSync } = await import('node:fs');
    mkdirSync(join(dir, 'orden'), { recursive: true });
    // El diario solo responde si el destino EXISTE de verdad: lo creamos.
    const destino = join(dir, 'Marionett', 'Ordenado', '2026-11', 'Documentos');
    mkdirSync(destino, { recursive: true });
    const rutaDestino = join(destino, 'recibo-luz.pdf').split('\\').join('/');
    writeFileSync(join(destino, 'recibo-luz.pdf'), 'pdf');
    writeFileSync(join(dir, 'orden', 'diario-1763000000000.tsv'),
        'MOVER\tC:/Users/h/Downloads/recibo-luz.pdf\t' + rutaDestino + '\n');
    const avisos = [];
    const io = { correrPS: async () => '', avisar: (t) => avisos.push(t), ahora: () => 0 };
    limpiadora.procesarMensaje(dir, '¿dónde está recibo-luz?', io);
    await limpiadora._ultimaTarea();
    assert.ok(avisos[0].includes('lo moví yo'));
    assert.ok(avisos[0].includes('recibo-luz.pdf'));
    assert.ok(avisos[0].includes('Ordenado'));
});

/* 2026-11-20: «No eran 1GB» — las cuentas se dan solas */
test('GUARDIÁN: si falta más del 10% de lo prometido, la limpiadora explica la diferencia', () => {
    const fuente = fs.readFileSync(new URL('../main/limpieza/limpiadora.js', import.meta.url), 'utf8');
    assert.ok(fuente.includes('plan.totalBytes * 0.9'), 'umbral del 10%, no del 50% (639 MB de 1 GB pasó callado)');
    assert.ok(fuente.includes('Prometí ~'), 'cuentas claras: prometido vs. medido');
});
