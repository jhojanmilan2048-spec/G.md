/** C5 (investigación de compañía): la alarma encarnada salta EN GRANDE. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('reaccionarAviso: el recordatorio tiene caso propio con gesto «saltar»', () => {
    const fuente = readFileSync(new URL('../renderer/AvatarWebView.html', import.meta.url), 'utf8');
    const caso = /case 'recordatorio':\s*window\.playGesture\('saltar'\); break;/.test(fuente);
    assert.ok(caso, 'falta el caso recordatorio con gesto grande (saltar)');
    // Antes caía en el default («negar»): verificar que ya NO es eso.
    const idxRec = fuente.indexOf("case 'recordatorio'");
    const idxDefault = fuente.indexOf('default:', idxRec);
    const tramo = fuente.slice(idxRec, idxDefault === -1 ? idxRec + 200 : idxDefault);
    assert.ok(!/negar/.test(tramo), 'el recordatorio no debe negar con la cabeza');
});

test('mascota: al vencer, planta al centro, reacciona y habla', () => {
    const fuente = readFileSync(new URL('../main/mascota/mascota.js', import.meta.url), 'utf8');
    assert.ok(fuente.includes('reaccionarAviso(\\"recordatorio\\")') ||
              fuente.includes('reaccionarAviso("recordatorio")'),
        'debe disparar la reacción de recordatorio en el motor');
    assert.ok(fuente.includes('Al centro de la pantalla'), 'la alarma se planta al centro');
    assert.ok(fuente.includes('¡Oye! Me pediste'), 'y lo dice con voz');
});
