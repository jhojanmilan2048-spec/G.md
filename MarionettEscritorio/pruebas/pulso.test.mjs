/**
 * Pruebas del PULSO (E11c): saludo único, horario nocturno, intervalos,
 * respeto a la charla viva y a la pausa total, órdenes de control.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const pulso = require('../main/mente/pulso');

const MIN = 60 * 1000;
const dia = (hora) => ({ enPausa: false, activo: true, hora, hayContexto: true });

test('saludo: una sola vez, ~15 s tras arrancar, y cuenta como gesto', () => {
    const t0 = 1_000_000;
    const e = pulso.crearEstado(t0);
    assert.equal(pulso.latir(e, t0 + 5000, dia(10)), null, 'muy pronto');
    assert.deepEqual(pulso.latir(e, t0 + 16_000, dia(10)), { tipo: 'saludo' });
    assert.equal(pulso.latir(e, t0 + 17_000, dia(10)), null, 'jamás dos saludos');
    assert.equal(pulso.latir(e, t0 + 20 * MIN, dia(10)), null, 'el saludo abre el intervalo de 45 min');
});

test('comentario: tras 45 min, solo de día y solo con contexto', () => {
    const t0 = 1_000_000;
    const e = pulso.crearEstado(t0);
    pulso.latir(e, t0 + 16_000, dia(10));                       // saludo
    const t1 = t0 + 16_000 + 46 * MIN;
    assert.equal(pulso.latir(e, t1, dia(3)), null, 'de madrugada ni hablar');
    assert.equal(pulso.latir(e, t1, dia(23)), null, '23:00 ya es tarde');
    assert.equal(pulso.latir(e, t1, { ...dia(10), hayContexto: false }), null, 'sin diario ni perfil, silencio');
    assert.deepEqual(pulso.latir(e, t1, dia(10)), { tipo: 'comentario' });
    assert.equal(pulso.latir(e, t1 + 10 * MIN, dia(10)), null, 'otros 45 min de respeto');
});

test('la charla viva NO se interrumpe; la pausa y el apagado mandan', () => {
    const t0 = 1_000_000;
    const e = pulso.crearEstado(t0);
    pulso.latir(e, t0 + 16_000, dia(10));                       // saludo
    const t1 = t0 + 16_000 + 60 * MIN;
    pulso.registrarCharla(e, t1 - 2 * MIN);                     // el usuario habló hace 2 min
    assert.equal(pulso.latir(e, t1, dia(10)), null, 'conversación viva: silencio');
    assert.deepEqual(pulso.latir(e, t1 + 9 * MIN, dia(10)), { tipo: 'comentario' }, 'tras 10 min de silencio, sí');
    assert.equal(pulso.latir(e, t1 + 60 * MIN, { ...dia(10), enPausa: true }), null, 'pausa total manda');
    assert.equal(pulso.latir(e, t1 + 60 * MIN, { ...dia(10), activo: false }), null, 'pulsoActivo:false manda');
});

test('armarEncargo: el contexto real viaja; sin diario no se inventa sección', () => {
    const con = pulso.armarEncargo('saludo', { horaTexto: 'viernes 09:12', diario: 'AYER hablamos de: su examen', perfil: 'Le gusta el lofi' });
    assert.ok(con.includes('saludo') && con.includes('viernes 09:12') && con.includes('su examen') && con.includes('lofi'));
    const sin = pulso.armarEncargo('comentario', { horaTexto: '18:00', diario: '', perfil: '' });
    assert.ok(!sin.includes('DIARIO') && !sin.includes('PERFIL'));
});

test('órdenes: apagar y encender el pulso, con tildes y sin ellas', () => {
    assert.equal(pulso.procesarOrden('No comentes sola.').activar, false);
    assert.equal(pulso.procesarOrden('deja de comentar').activar, false);
    assert.equal(pulso.procesarOrden('comenta cuando quieras').activar, true);
    assert.equal(pulso.procesarOrden('¿puedes comentar esto?'), null, 'no confundir con pedidos normales');
});

test('guardianes: main.js late cada minuto, respeta config y pausa, y la clave existe', async () => {
    const fs = await import('node:fs');
    const src = fs.readFileSync(new URL('../main/main.js', import.meta.url), 'utf8');
    assert.ok(src.includes('iniciarRelojPulso()'), 'el reloj arranca');
    assert.ok(src.includes('enPausa: pausaGlobal'), 'la pausa total silencia al pulso');
    assert.ok(src.includes('config.pulsoActivo !== false'), 'la config manda');
    assert.ok(src.includes("guardarConfig(dirDatos, { pulsoActivo: dePulso.activar })"), 'las órdenes persisten');
    const cfg = fs.readFileSync(new URL('../main/config.js', import.meta.url), 'utf8');
    assert.ok(/pulsoActivo:\s*true/.test(cfg), 'pulsoActivo vive en CONFIG_POR_DEFECTO (nada de filtros silenciosos)');
    assert.ok(src.includes('pulso.registrarCharla(estadoPulso'), 'cada mensaje del usuario reinicia el silencio');
});

/* ---- E12g: la hora jamás la inventa el LLM («media noche» a las 17:39) ---- */

test('E12g: franja determinista y encargo con la hora como verdad absoluta', () => {
    assert.equal(pulso.franjaDe(17), 'tarde');
    assert.equal(pulso.franjaDe(3), 'madrugada');
    assert.equal(pulso.franjaDe(9), 'mañana');
    assert.equal(pulso.franjaDe(22), 'noche');
    const encargo = pulso.armarEncargo('saludo', { horaTexto: '17:39, jueves', hora: 17 });
    assert.ok(encargo.includes('17:39') && encargo.includes('es de tarde'), encargo);
    assert.ok(!encargo.includes('arrancar el día'), 'el saludo ya no sugiere «día»');
    assert.ok(pulso.SISTEMA_PULSO.includes('verdad absoluta'), 'regla dura contra horas inventadas');
});
