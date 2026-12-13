/**
 * E8a — QR del vínculo: la URL larga se vuelve un cuadrito escaneable.
 *
 * El motor es qrgen.js (QR Code Generator de Kazuhiko Arase, MIT,
 * vendoreado tal cual: cero npm install, cero red). Este envoltorio
 * solo sabe DOS cosas:
 *  - qrASvg(texto): el QR como SVG inline (módulos oscuros + zona de
 *    silencio de 4 módulos, como manda la norma);
 *  - paginaQr(url, urlsExtra): la ventanita completa que el escritorio
 *    muestra al decir «vincula mi teléfono» — QR gigante, instrucciones
 *    es-PE y la URL por si el teléfono no tiene cámara.
 */
'use strict';

const qrgen = require('./qrgen');

/** Texto → SVG (string). Lanza solo si el texto no cabe en un QR. */
function qrASvg(texto, modulo) {
    const celda = modulo || 8;
    const q = qrgen(0, 'M');           // 0 = tamaño automático, corrección M
    q.addData(String(texto));
    q.make();
    const n = q.getModuleCount();
    const margen = 4;                   // zona de silencio reglamentaria
    const lado = (n + margen * 2) * celda;
    let rects = '';
    for (let f = 0; f < n; f++) {
        for (const [c0, c1] of filasOscuras(q, f, n)) {
            rects += '<rect x="' + ((c0 + margen) * celda) + '" y="' + ((f + margen) * celda) +
                '" width="' + ((c1 - c0 + 1) * celda) + '" height="' + celda + '"/>';
        }
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + lado + ' ' + lado +
        '" shape-rendering="crispEdges"><rect width="' + lado + '" height="' + lado +
        '" fill="#ffffff"/><g fill="#14101c">' + rects + '</g></svg>';
}

/** Corre por una fila y junta los módulos oscuros contiguos (SVG chico). */
function filasOscuras(q, fila, n) {
    const tramos = [];
    let inicio = -1;
    for (let c = 0; c < n; c++) {
        if (q.isDark(fila, c)) {
            if (inicio === -1) inicio = c;
        } else if (inicio !== -1) {
            tramos.push([inicio, c - 1]);
            inicio = -1;
        }
    }
    if (inicio !== -1) tramos.push([inicio, n - 1]);
    return tramos;
}

/** La ventana del escritorio: QR + instrucciones (HTML autosuficiente). */
function paginaQr(url, urlsExtra) {
    const extras = (urlsExtra || []).filter((u) => u !== url);
    return '<!DOCTYPE html><html lang="es"><head><meta charset="utf-8">' +
        '<title>Marionett — vincular teléfono</title><style>' +
        ':root{color-scheme:dark}*{box-sizing:border-box;margin:0}' +
        'body{font-family:system-ui,sans-serif;background:#14101c;color:#eee;' +
        'display:flex;flex-direction:column;align-items:center;gap:14px;padding:22px;text-align:center}' +
        'h1{font-size:19px}h1 span{color:#e7507a}' +
        '.qr{width:min(78vw,340px);border-radius:14px;overflow:hidden;box-shadow:0 8px 30px #0008}' +
        '.qr svg{display:block;width:100%;height:auto}' +
        'ol{text-align:left;font-size:14px;line-height:1.55;color:#cbc4d8;padding-left:22px}' +
        'code{background:#262033;padding:2px 7px;border-radius:7px;font-size:12px;word-break:break-all}' +
        '.pie{font-size:12px;color:#8d8499}</style></head><body>' +
        '<h1><span>Marionett</span> — escanéame con tu teléfono</h1>' +
        '<div class="qr">' + qrASvg(url) + '</div>' +
        '<ol><li>Conecta el teléfono a la <b>misma Wi-Fi</b> que esta PC.</li>' +
        '<li>Abre la cámara y apúntala al QR (o escanea desde el navegador).</li>' +
        '<li>Toca el enlace: se abre mi chat. En el menú del navegador elige ' +
        '<b>«Añadir a pantalla de inicio»</b> y quedo como una app más.</li></ol>' +
        '<div>Sin cámara, escribe: <code>' + url + '</code></div>' +
        (extras.length ? '<div class="pie">Otras IPs de esta PC: ' +
            extras.map((u) => '<code>' + u + '</code>').join(' ') + '</div>' : '') +
        '<div class="pie">La llave viaja en la URL: no compartas este QR. Todo queda en tu red local.</div>' +
        '</body></html>';
}

module.exports = { qrASvg, paginaQr };
