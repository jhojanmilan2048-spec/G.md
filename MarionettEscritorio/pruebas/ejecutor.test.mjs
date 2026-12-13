/**
 * Prueba de integración del Ordenador con archivos REALES en un directorio
 * temporal: desorden → plan → ejecutar → verificar → deshacer → purgar.
 * (El mismo espíritu que exigimos siempre: probar contra el objeto real.)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const escaner = require('../main/orden/escaner.js');
const planificador = require('../main/orden/planificador.js');
const ejecutor = require('../main/orden/ejecutor.js');

const AHORA = Date.now();
const VIEJO = new Date(AHORA - 7 * 86400000); // hace una semana: bien frío

function montarEscenario() {
    const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'marionett-orden-'));
    const descargas = path.join(raiz, 'Downloads');
    const datos = path.join(raiz, 'datos');
    fs.mkdirSync(descargas, { recursive: true });
    fs.mkdirSync(datos, { recursive: true });

    const crear = (nombre, contenido, fecha = VIEJO) => {
        const ruta = path.join(descargas, nombre);
        fs.writeFileSync(ruta, contenido);
        fs.utimesSync(ruta, fecha, fecha);
        return ruta;
    };
    // El informe original es un día más viejo que su copia: el detector debe
    // conservar el antiguo y mandar la copia a papelera.
    crear('informe.pdf', 'contenido-pdf', new Date(VIEJO.getTime() - 86400000));
    crear('informe copia.pdf', 'contenido-pdf');          // duplicado exacto
    crear('foto.jpg', 'foto-unica');
    crear('bajando.crdownload', 'a-medias');              // basura
    crear('atajo.lnk', 'no-me-toques');                   // vetado
    fs.mkdirSync(path.join(descargas, 'Mi proyecto'));    // subcarpeta: jamás

    return { raiz: escaner.conBarras(raiz), raizSep: raiz, descargas, datos };
}

test('pasada completa: escanear → planear → ejecutar → deshacer → purgar', () => {
    const e = montarEscenario();

    // --- Escaneo: 4 archivos elegibles (ni .lnk ni subcarpeta) ----------
    const archivos = escaner.escanear([e.descargas], AHORA);
    assert.deepEqual(archivos.map((a) => a.nombre).sort(),
        ['bajando.crdownload', 'foto.jpg', 'informe copia.pdf', 'informe.pdf']);

    // --- Plan: 1 basura, 1 duplicado, 2 movimientos ----------------------
    const papeleraDelDia = e.raiz + '/Marionett/Papelera/' + ejecutor.fechaDeHoy(AHORA);
    const plan = planificador.construir(archivos, e.raiz, papeleraDelDia, AHORA,
        (a) => ejecutor.hashDeArchivo(a.ruta.split('/').join(path.sep)));
    const porTipo = (t) => plan.acciones.filter((a) => a.tipo === t);
    assert.equal(porTipo('CUARENTENA_BASURA').length, 1);
    assert.equal(porTipo('CUARENTENA_DUPLICADO').length, 1);
    assert.equal(porTipo('MOVER').length, 2);
    // el original del duplicado es el que se mueve, la copia va a papelera
    assert.match(porTipo('CUARENTENA_DUPLICADO')[0].motivo, /idéntico a/);

    // --- Ejecutar: los archivos viven donde el plan dijo ------------------
    const resultado = ejecutor.ejecutar(e.datos, plan, AHORA);
    assert.equal(resultado.hechas, 4);
    assert.equal(resultado.fallidas, 0);
    const anoMesInforme = planificador.anoMesDe(VIEJO.getTime() - 86400000);
    const anoMesFoto = planificador.anoMesDe(VIEJO.getTime());
    assert.ok(fs.existsSync(path.join(e.raizSep, 'Marionett', 'Ordenado', 'Documentos', anoMesInforme, 'informe.pdf')));
    assert.ok(fs.existsSync(path.join(e.raizSep, 'Marionett', 'Ordenado', 'Imágenes', anoMesFoto, 'foto.jpg')));
    assert.ok(!fs.existsSync(path.join(e.descargas, 'informe.pdf')));
    assert.ok(fs.existsSync(path.join(e.descargas, 'atajo.lnk')));          // vetado: intacto
    assert.ok(fs.existsSync(path.join(e.descargas, 'Mi proyecto')));        // subcarpeta: intacta

    // --- Papelera con contenido -------------------------------------------
    const estado = ejecutor.estadoPapelera(e.raiz);
    assert.equal(estado.archivos, 2); // crdownload + duplicado

    // --- Deshacer: todo vuelve a su casa -----------------------------------
    const vuelta = ejecutor.deshacer(e.datos);
    assert.equal(vuelta.devueltos, 4);
    assert.equal(vuelta.fallidos, 0);
    assert.ok(fs.existsSync(path.join(e.descargas, 'informe.pdf')));
    assert.ok(fs.existsSync(path.join(e.descargas, 'informe copia.pdf')));
    assert.ok(fs.existsSync(path.join(e.descargas, 'bajando.crdownload')));
    // y un segundo deshacer no tiene nada que hacer
    assert.equal(ejecutor.deshacer(e.datos), null);
});

test('colisión de nombres: nadie pisa a nadie', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'marionett-colision-'));
    fs.writeFileSync(path.join(dir, 'a.txt'), 'ocupado');
    const libre = ejecutor.destinoLibre(path.join(dir, 'a.txt'));
    assert.equal(path.basename(libre), 'a (2).txt');
});

test('purga: solo caen las tandas con más de 30 días', () => {
    const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'marionett-purga-'));
    const base = path.join(raiz, 'Marionett', 'Papelera');
    const vieja = ejecutor.fechaDeHoy(AHORA - 40 * 86400000);
    const nueva = ejecutor.fechaDeHoy(AHORA - 5 * 86400000);
    fs.mkdirSync(path.join(base, vieja), { recursive: true });
    fs.mkdirSync(path.join(base, nueva), { recursive: true });
    fs.writeFileSync(path.join(base, vieja, 'x.bin'), 'viejo');
    fs.writeFileSync(path.join(base, nueva, 'y.bin'), 'joven');
    assert.equal(ejecutor.purgarPapelera(escaner.conBarras(raiz), AHORA), 1);
    assert.ok(!fs.existsSync(path.join(base, vieja)));
    assert.ok(fs.existsSync(path.join(base, nueva, 'y.bin')));
});
