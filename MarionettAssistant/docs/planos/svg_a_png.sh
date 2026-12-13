#!/bin/sh
# M33 — rsvg-convert (librsvg) en el PC: convierte los planos SVG a
# PNG para vistas previas (README, docs, widgets).
#
# ¿POR QUÉ NO DENTRO DE LA APP? rsvg-convert es librsvg (C): parsea
# SVG y lo pinta con Cairo/Pango. Portarlo a Android = arrastrar
# glib+cairo+pango por NDK para algo que Android y el WebView ya
# hacen nativamente (VectorDrawable / <svg>). Aquí SOLO se usa como
# herramienta de build en tu máquina.
set -e
cd "$(dirname "$0")"

if ! command -v rsvg-convert >/dev/null 2>&1; then
    echo "No encuentro rsvg-convert. Instálalo:"
    echo "  Windows: winget install GNOME.Librsvg"
    echo "  Debian/Ubuntu: sudo apt install librsvg2-bin"
    exit 1
fi

for f in CASA_*.svg; do
    [ -e "$f" ] || continue
    out="${f%.svg}.png"
    rsvg-convert -w 1600 -o "$out" "$f"
    echo "OK $out"
done
echo "Listo: vistas PNG de los planos."
