/**
 * Captura de pantalla del monitor principal con Electron (desktopCapturer):
 * cero dependencias. Devuelve PNG a resolución física real para que los
 * ojos vean los píxeles de verdad.
 */
'use strict';

// electron se carga perezoso: capturarSinMarionett es pura (testeable
// con node --test); solo capturarPantalla necesita Electron de verdad.

/**
 * Captura con las ventanas de Marionett INVISIBLES: si no, el OCR lee
 * nuestras propias burbujas («…y escribe hola») y el modelo toma su
 * propio chat como evidencia — el bug del espejo.
 * `ventanas` se inyecta (lista de BrowserWindow o dobles de prueba).
 */
async function capturarSinMarionett(ventanas, capturarFn, dormirFn) {
    const ocultadas = [];
    for (const v of ventanas || []) {
        try {
            if (!v.isDestroyed() && v.isVisible()) { v.setOpacity(0); ocultadas.push(v); }
        } catch (_e) { /* ventana a medio morir: la saltamos */ }
    }
    try {
        if (ocultadas.length) await dormirFn(150); // que el compositor respire
        return await capturarFn();
    } finally {
        for (const v of ocultadas) {
            try { if (!v.isDestroyed()) v.setOpacity(1); } catch (_e) { /* ídem */ }
        }
    }
}

async function capturarPantalla() {
    const { desktopCapturer, screen } = require('electron');
    const pantalla = screen.getPrimaryDisplay();
    const factor = pantalla.scaleFactor || 1;
    const tam = {
        width: Math.round(pantalla.size.width * factor),
        height: Math.round(pantalla.size.height * factor)
    };
    const fuentes = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: tam });
    const fuente = fuentes.find((f) => String(f.display_id) === String(pantalla.id)) || fuentes[0];
    if (!fuente) throw new Error('no hay fuente de pantalla');
    const imagen = fuente.thumbnail;
    const medida = imagen.getSize();
    return { png: imagen.toPNG(), ancho: medida.width, alto: medida.height, factor };
}

module.exports = { capturarPantalla, capturarSinMarionett };
