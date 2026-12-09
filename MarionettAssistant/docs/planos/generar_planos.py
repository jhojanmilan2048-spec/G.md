#!/usr/bin/env python3
"""Genera los PLANOS DETALLADOS de la Casa de Marionett (SVG + HTML).

Escala dibujo: 100 px = 1,00 m. Fuente autoritativa de cotas:
docs/CASA_MARIONETT.md (retícula0/4,8/8,4/12,0 ×0/4,5/8,1/9,6).
Uso: python3 generar_planos.py
"""
import os

S = 100.0          # px por metro
OX, OY = 290.0, 165.0   # origen del plano (m0,0)
W, H = 1660.0, 1460.0

# ── paleta de ella ─────────────────────────────────────────────
C_WALL   = "#6B3B2A"   # muro (terracota oscuro, poché)
C_TEXT   = "#3A2A22"
C_DIM    = "#8A7A6C"
C_FLOOR  = "#F6EFE6"   # crema (fondo genérico)
C_WOOD   = "#EAD9C0"   # tarima
C_MICRO  = "#E8E4DE"   # microcemento
C_RUBBER = "#DCD3C8"   # goma gimnasio
C_SAND   = "#EFE3CF"   # patio
C_DECK   = "#E2CBA8"   # deck terraza
C_FURN   = "#C8A06A"   # madera
C_RATTAN = "#D8B98A"   # ratán
C_TEXTIL = "#EFE3D2"   # lino
C_BRASS  = "#B08D3F"   # latón
C_POINT  = "#C96F4A"   # punto/terracota viva
C_WATER  = "#BFD3D8"
C_MIRROR = "#CFE0E4"
C_PLANT  = "#7E9B6F"
C_ACCENT = "#A0522D"

def X(m): return OX + m * S
def Y(m): return OY + m * S

def esc(s):
    return (s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;"))

# ── primitivas ─────────────────────────────────────────────────
def rect(x1, y1, x2, y2, fill="none", stroke="none", sw=1, extra=""):
    return (f'<rect x="{x1:.1f}" y="{y1:.1f}" width="{x2-x1:.1f}" '
            f'height="{y2-y1:.1f}" fill="{fill}" stroke="{stroke}" '
            f'stroke-width="{sw}" {extra}/>')

def line(x1, y1, x2, y2, stroke=C_TEXT, sw=1, extra=""):
    return (f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" '
            f'stroke="{stroke}" stroke-width="{sw}" {extra}/>')

def txt(x, y, s, size=13, fill=C_TEXT, anchor="middle", weight="normal",
        spacing=None, extra=""):
    sp = f' letter-spacing="{spacing}"' if spacing else ""
    return (f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" fill="{fill}" '
            f'text-anchor="{anchor}" font-weight="{weight}" {sp}{extra}>{esc(s)}</text>')

def circ(cx, cy, r, fill="none", stroke=C_TEXT, sw=1, extra=""):
    return (f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{r:.1f}" fill="{fill}" '
            f'stroke="{stroke}" stroke-width="{sw}" {extra}/>')

def path(d, fill="none", stroke=C_TEXT, sw=1, extra=""):
    return (f'<path d="{d}" fill="{fill}" stroke="{stroke}" '
            f'stroke-width="{sw}" {extra}/>')

# ── muros con huecos ───────────────────────────────────────────
# tipo hueco: ("p", ancho) puerta | ("v", ancho) ventana | ("a", ancho) arco
def muro_h(y_m, x1_m, x2_m, huecos, grosor=0.20, color=C_WALL):
    """Muro horizontal (a lo largo de X) con huecos centrados en huecos[i]=(centro, tipo, ancho)."""
    out = []
    g = grosor * S
    yc = Y(y_m)
    cortes = []
    for (c, tipo, an) in sorted(huecos):
        a, b = X(c - an / 2), X(c + an / 2)
        cortes.append((a, b, tipo, an))
    cursor = X(x1_m)
    for (a, b, tipo, an) in cortes:
        if a > cursor:
            out.append(rect(cursor, yc - g / 2, a, yc + g / 2, fill=color))
        # hueco
        if tipo == "v":  # ventana: vidrio doble
            out.append(rect(a, yc - g / 2, b, yc + g / 2, fill=C_FLOOR))
            out.append(line(a, yc - g / 4, b, yc - g / 4, stroke=color, sw=2))
            out.append(line(a, yc + g / 4, b, yc + g / 4, stroke=color, sw=2))
            out.append(line(a, yc - g / 2, a, yc + g / 2, stroke=color, sw=3))
            out.append(line(b, yc - g / 2, b, yc + g / 2, stroke=color, sw=3))
            # parteluz de madera
            out.append(line((a + b) / 2, yc - g / 2, (a + b) / 2, yc + g / 2,
                            stroke=C_FURN, sw=3))
        else:  # puerta o arco: hueco libre + símbolo
            out.append(rect(a, yc - g / 2, b, yc + g / 2, fill=C_FLOOR))
            if tipo == "p":
                # hoja + barrido
                out.append(line(a, yc, a, yc - g * 1.6, stroke=C_FURN, sw=3))
                out.append(path(f"M {a} {yc - g*1.6} A {an*S} {an*S} 0 0 1 {b} {yc}",
                                stroke=C_BRASS, sw=1.5, extra='stroke-dasharray="4 3"'))
            else:  # arco: hueco libre + línea de arco (discreta, sin invadir)
                out.append(line(a, yc - g / 2, a, yc + g / 2, stroke=C_ACCENT, sw=1.5))
                out.append(line(b, yc - g / 2, b, yc + g / 2, stroke=C_ACCENT, sw=1.5))
                out.append(line(a, yc, b, yc, stroke=C_ACCENT, sw=1,
                                extra='stroke-dasharray="5 4"'))
        cursor = b
    if cursor < X(x2_m):
        out.append(rect(cursor, yc - g / 2, X(x2_m), yc + g / 2, fill=color))
    return out

def muro_v(x_m, y1_m, y2_m, huecos, grosor=0.20, color=C_WALL):
    """Muro vertical (a lo largo de Y) con huecos."""
    out = []
    g = grosor * S
    xc = X(x_m)
    cortes = []
    for (c, tipo, an) in huecos:
        a, b = Y(c - an / 2), Y(c + an / 2)
        cortes.append((a, b, tipo, an))
    cursor = Y(y1_m)
    for (a, b, tipo, an) in sorted(cortes):
        if a > cursor:
            out.append(rect(xc - g / 2, cursor, xc + g / 2, a, fill=color))
        out.append(rect(xc - g / 2, a, xc + g / 2, b, fill=C_FLOOR))
        if tipo == "v":
            out.append(line(xc - g / 4, a, xc - g / 4, b, stroke=color, sw=2))
            out.append(line(xc + g / 4, a, xc + g / 4, b, stroke=color, sw=2))
            out.append(line(xc - g / 2, a, xc + g / 2, a, stroke=color, sw=3))
            out.append(line(xc - g / 2, b, xc + g / 2, b, stroke=color, sw=3))
            out.append(line(xc, a, xc, b, stroke=C_FURN, sw=3))
        else:
            if tipo == "p":
                out.append(line(xc, a, xc + g * 1.6, a, stroke=C_FURN, sw=3))
                out.append(path(f"M {xc + g*1.6} {a} A {an*S} {an*S} 0 0 1 {xc} {b}",
                                stroke=C_BRASS, sw=1.5, extra='stroke-dasharray="4 3"'))
            else:
                out.append(line(xc - g / 2, a, xc + g / 2, a, stroke=C_ACCENT, sw=1.5))
                out.append(line(xc - g / 2, b, xc + g / 2, b, stroke=C_ACCENT, sw=1.5))
                out.append(line(xc, a, xc, b, stroke=C_ACCENT, sw=1,
                                extra='stroke-dasharray="5 4"'))
        cursor = b
    if cursor < Y(y2_m):
        out.append(rect(xc - g / 2, cursor, xc + g / 2, Y(y2_m), fill=color))
    return out

# ── etiquetas de cuarto ────────────────────────────────────────
def cuarto(cx_m, cy_m, nombre, m2, nota=None, color=C_TEXT):
    out = [txt(X(cx_m), Y(cy_m), nombre, size=17, weight="bold",
               spacing="3", fill=color),
           txt(X(cx_m), Y(cy_m) + 20, m2, size=13, fill=C_DIM)]
    if nota:
        out.append(txt(X(cx_m), Y(cy_m) + 40, nota, size=11, fill=C_DIM))
    return out

def nota(cx_m, cy_m, s, size=11, fill=C_DIM, anchor="middle", weight="normal"):
    return [txt(X(cx_m), Y(cy_m), s, size=size, fill=fill, anchor=anchor, weight=weight)]

# ── cotas ──────────────────────────────────────────────────────
def cota_h(y_m, x1, x2, etiqueta, arr="abajo"):
    y = Y(y_m)
    out = [line(X(x1), y, X(x2), y, stroke=C_DIM, sw=1)]
    for xx in (x1, x2):
        out.append(line(X(xx), y - 5, X(xx), y + 5, stroke=C_DIM, sw=1))
    out.append(txt((X(x1) + X(x2)) / 2, y + (16 if arr == "abajo" else -7),
                   etiqueta, size=13, fill=C_DIM))
    return out

def cota_v(x_m, y1, y2, etiqueta):
    x = X(x_m)
    out = [line(x, Y(y1), x, Y(y2), stroke=C_DIM, sw=1)]
    for yy in (y1, y2):
        out.append(line(x - 5, Y(yy), x + 5, Y(yy), stroke=C_DIM, sw=1))
    out.append(txt(x - 8, (Y(y1) + Y(y2)) / 2 + 4, etiqueta, size=13,
                   fill=C_DIM, anchor="end"))
    return out

def eje(burbuja, x_m=None, y_m=None, es_vertical=True):
    """Burbuja de eje A/B/C (E–O) o1/2/3 (N–S)."""
    if x_m is not None:
        cx, cy = X(x_m), Y(10.15 if es_vertical else 0)  # placeholder
    return []

def burbujas_eo(y_m, ticks="up"):
    out = []
    for etiqueta, xm in (("A", 0), ("B", 4.8), ("C", 8.4), ("D", 12.0)):
        cx, cy = X(xm), Y(y_m)
        out.append(circ(cx, cy, 17, fill="#FFFFFF", stroke=C_DIM, sw=1.5))
        out.append(txt(cx, cy + 5, etiqueta, size=15, weight="bold", fill=C_TEXT))
        if ticks == "up":
            out.append(line(cx, cy - 17, cx, cy - 32, stroke=C_DIM, sw=1))
        else:
            out.append(line(cx, cy + 17, cx, cy + 32, stroke=C_DIM, sw=1))
    return out

def burbujas_ns(x_m):
    out = []
    for etiqueta, ym in (("1", 0), ("2", 4.5), ("3", 8.1), ("4", 9.6)):
        cx, cy = X(x_m), Y(ym)
        out.append(circ(cx, cy, 17, fill="#FFFFFF", stroke=C_DIM, sw=1.5))
        out.append(txt(cx, cy + 5, etiqueta, size=15, weight="bold", fill=C_TEXT))
        out.append(line(cx + 17, cy, cx + 32, cy, stroke=C_DIM, sw=1))
    return out

# ── mobiliario (vista cenital) ─────────────────────────────────
def cama(x1, y1, x2, y2, cabecera="N"):
    out = [rect(X(x1), Y(y1), X(x2), Y(y2), fill=C_TEXTIL, stroke=C_FURN, sw=2)]
    # cabecera + almohadas
    if cabecera == "N":
        out.append(rect(X(x1), Y(y1), X(x2), Y(y1 + 0.25), fill=C_RATTAN, stroke=C_FURN, sw=1.5))
        w = (x2 - x1 - 0.2) / 2
        out.append(rect(X(x1 + 0.1), Y(y1 + 0.3), X(x1 + 0.1 + w), Y(y1 + 0.62), fill="#FFFFFF", stroke=C_DIM, sw=1))
        out.append(rect(X(x2 - 0.1 - w), Y(y1 + 0.3), X(x2 - 0.1), Y(y1 + 0.62), fill="#FFFFFF", stroke=C_DIM, sw=1))
        out.append(line(X(x1), Y(y2 - 0.55), X(x2), Y(y2 - 0.55), stroke=C_DIM, sw=1))
    else:  # cabecera S
        out.append(rect(X(x1), Y(y2 - 0.25), X(x2), Y(y2), fill=C_RATTAN, stroke=C_FURN, sw=1.5))
        w = (x2 - x1 - 0.2) / 2
        out.append(rect(X(x1 + 0.1), Y(y2 - 0.62), X(x1 + 0.1 + w), Y(y2 - 0.3), fill="#FFFFFF", stroke=C_DIM, sw=1))
        out.append(rect(X(x2 - 0.1 - w), Y(y2 - 0.62), X(x2 - 0.1), Y(y2 - 0.3), fill="#FFFFFF", stroke=C_DIM, sw=1))
        out.append(line(X(x1), Y(y1 + 0.55), X(x2), Y(y1 + 0.55), stroke=C_DIM, sw=1))
    return out

def mesa(x1, y1, x2, y2, sillas=0, orient="h"):
    out = [rect(X(x1), Y(y1), X(x2), Y(y2), fill=C_FURN, stroke="#9A7440", sw=2)]
    if sillas:
        step = (x2 - x1) / (sillas // 2 + 1)
        for i in range(sillas // 2):
            cx = x1 + step * (i + 1)
            out.append(circ(X(cx), Y(y1 - 0.24), 0.17 * S, fill=C_RATTAN, stroke="#9A7440", sw=1.5))
            out.append(circ(X(cx), Y(y2 + 0.24), 0.17 * S, fill=C_RATTAN, stroke="#9A7440", sw=1.5))
    return out

def estante(x1, y1, x2, y2):
    out = [rect(X(x1), Y(y1), X(x2), Y(y2), fill=C_FURN, stroke="#8A6636", sw=2)]
    largo = max(x2 - x1, y2 - y1)
    n = int(largo / 0.4)
    for i in range(1, n):
        t = i / n
        if (x2 - x1) >= (y2 - y1):
            xx = X(x1 + (x2 - x1) * t)
            out.append(line(xx, Y(y1), xx, Y(y2), stroke="#8A6636", sw=1))
        else:
            yy = Y(y1 + (y2 - y1) * t)
            out.append(line(X(x1), yy, X(x2), yy, stroke="#8A6636", sw=1))
    return out

def planta(cx, cy, r=0.28):
    out = [circ(X(cx), Y(cy), r * S, fill=C_PLANT, stroke="#5E7A52", sw=1.5)]
    for dx, dy in ((-0.12, -0.1), (0.12, -0.1), (0, 0.14)):
        out.append(circ(X(cx + dx), Y(cy + dy), 0.09 * S, fill="#8FAE7F", stroke="none"))
    return out

def alfombra(x1, y1, x2, y2, label=None):
    out = [rect(X(x1), Y(y1), X(x2), Y(y2), fill=C_POINT, stroke="#9A5233", sw=1.5,
                extra='fill-opacity="0.35" stroke-dasharray="6 4"')]
    if label:
        out.append(txt(X((x1 + x2) / 2), Y((y1 + y2) / 2) + 4, label, size=10, fill=C_ACCENT))
    return out

def escalera(x1, y1, x2, y2, n=17, sube_al="N"):
    """Escalera recta: peldaños perpendiculares al sentido de subida."""
    out = []
    out.append(rect(X(x1), Y(y1), X(x2), Y(y2), fill="#E9D9BC", stroke=C_WALL, sw=2))
    horizontal = (y2 - y1) > (x2 - x1)
    if sube_al in ("N", "S"):
        total = (y2 - y1) if sube_al == "N" else (y2 - y1)
        for i in range(1, n):
            t = i / n
            yy = Y(y1 + (y2 - y1) * t)
            out.append(line(X(x1), yy, X(x2), yy, stroke="#8A6636", sw=1.5))
        cx = (X(x1) + X(x2)) / 2
        y_a, y_b = (Y(y1) + 14, Y(y2) - 18) if sube_al == "N" else (Y(y2) - 14, Y(y1) + 18)
        out.append(line(cx, y_a, cx, y_b, stroke=C_ACCENT, sw=2.5))
        out.append(path(f"M {cx} {y_b} l -6 {'-10' if sube_al=='N' else '10'} M {cx} {y_b} l 6 {'-10' if sube_al=='N' else '10'}",
                        stroke=C_ACCENT, sw=2.5))
        out.append(txt(cx, (y_a + y_b) / 2, f"{n}×0,170", size=11, fill=C_ACCENT))
    return out

# ── cabecera común de plano ────────────────────────────────────
def cabecera(titulo, subtitulo):
    out = [txt(W / 2, 40, titulo, size=26, weight="bold", spacing="4"),
           txt(W / 2, 64, subtitulo, size=14, fill=C_DIM)]
    # norte
    nx, ny = W - 70, 90
    out.append(path(f"M {nx} {ny-34} L {nx-11} {ny+8} L {nx} {ny} L {nx+11} {ny+8} Z",
                    fill=C_TEXT, stroke=C_TEXT, sw=1))
    out.append(txt(nx, ny + 26, "N", size=16, weight="bold"))
    return out

def pie_plano(titulo, cota, extra):
    out = []
    # barra de escala (abajo a la izquierda)
    bx, by = 60, 1320
    out.append(txt(bx, by - 8, "ESCALA GRÁFICA", size=10, fill=C_DIM, anchor="start"))
    for i in range(4):
        fill = C_TEXT if i % 2 == 0 else "#FFFFFF"
        out.append(rect(bx + i * 50, by, bx + (i + 1) * 50, by + 10, fill=fill, stroke=C_TEXT, sw=1))
    out.append(txt(bx, by + 30, "0", size=11, fill=C_DIM, anchor="start"))
    out.append(txt(bx + 200, by + 30, "2 m", size=11, fill=C_DIM))
    out.append(txt(bx + 400, by + 30, "4 m (1:50)", size=11, fill=C_DIM))
    # cajetín (abajo a la derecha)
    tx1, ty1, tx2, ty2 = W - 560, 1360, W - 60, 1432
    out.append(rect(tx1, ty1, tx2, ty2, fill="#FFFFFF", stroke=C_TEXT, sw=2))
    out.append(line(tx1 + 300, ty1, tx1 + 300, ty2, stroke=C_TEXT, sw=1))
    out.append(txt(tx1 + 150, ty1 + 26, "CASA DE MARIONETT", size=15, weight="bold", spacing="2"))
    out.append(txt(tx1 + 150, ty1 + 48, titulo, size=13, fill=C_ACCENT, weight="bold"))
    out.append(txt(tx1 + 430, ty1 + 26, cota, size=13))
    out.append(txt(tx1 + 430, ty1 + 46, "escala1:50 ·2026-11-28", size=11, fill=C_DIM))
    out.append(txt(tx1 + 430, ty1 + 62, "docs/CASA_MARIONETT.md", size=9, fill=C_DIM))
    out += extra
    return out

# ═══════════════════════ PLANTA BAJA ═══════════════════════════
def planta_baja():
    o = cabecera("PLANTA BAJA · CASA DE MARIONETT",
                 "cota ±0,00 ·12,00 ×9,60 m ·115 m² útiles · retícula luz máx4,80 m")

    # ── pisos ──
    o.append(rect(X(0), Y(0), X(12), Y(4.5), fill=C_WOOD))          # fila N (madera)
    o.append(rect(X(8.4), Y(4.5), X(12), Y(8.1), fill=C_MICRO))     # baño/bodega
    o.append(rect(X(8.4), Y(8.1), X(12), Y(9.6), fill=C_MICRO))     # corredor
    o.append(rect(X(0), Y(4.5), X(4.8), Y(8.1), fill=C_RUBBER))     # gimnasio
    o.append(rect(X(4.8), Y(4.5), X(8.4), Y(9.6), fill=C_SAND))     # patio
    o.append(rect(X(0), Y(8.1), X(5.7), Y(9.6), fill=C_WOOD))       # vestíbulo

    # tarima flotante del estudio (inset15 cm)
    o.append(rect(X(0.25), Y(0.25), X(4.55), Y(4.25), fill="none",
                  stroke="#B08D57", sw=1.5, extra='stroke-dasharray="8 5"'))
    o += nota(2.4, 4.15, "tarima flotante15 cm ·4,0 kPa")

    # goma del gimnasio
    o.append(rect(X(0.25), Y(4.75), X(4.55), Y(7.85), fill="none",
                  stroke="#A99B8C", sw=1.5, extra='stroke-dasharray="8 5"'))
    o += nota(2.4, 7.75, "suelo de goma15 mm")

    # ── muros exteriores (0,20) con huecos ──
    # muro N (y=0): ventanal estudio, ventanal sala, ventana cocina
    o += muro_h(0, 0, 12, [(1.5, "v", 2.4), (6.6, "v", 2.4), (10.2, "v", 1.8)])
    # muro S (y=9,6): puerta entrada + overpuerta,2 ventanitas altas
    o += muro_h(9.6, 0, 12, [(1.95, "p", 0.90), (4.05, "v", 0.70), (10.2, "v", 1.5)])
    # muro O (x=0): ventana alta gimnasio (estudio: vent. alto cegado → macizo)
    o += muro_v(0, 0, 9.6, [(6.0, "v", 1.2)])
    # muro E (x=12): ventanas cocina, baño, corredor
    o += muro_v(12, 0, 9.6, [(1.8, "v", 1.6), (6.0, "v", 1.0), (8.85, "v", 1.0)])

    # ── muros interiores ──
    # y=4,5 (fila N / fila central) con puertas: estudio-sala, sala-patio(arco),
    # patio-cocina? no; gym-patio(puerta), baño-patio(no)
    o += muro_h(4.5, 0, 12, [
        (2.1, "p", 0.90),    # estudio ↔ gimnasio
        (6.6, "a", 2.60),    # sala ↔ patio: ARCO de medio punto
        (9.6, "v", 1.40),    # cocina ↔ baño: ventana alta (aire)
    ])
    # y=8,1 (fila central / fila S) — SOLO sobre gimnasio/baño (el patio NO tiene muro)
    o += muro_h(8.1, 0, 4.8, [(1.65, "p", 0.90)])   # gimnasio ↔ vestíbulo
    o += muro_h(8.1, 8.4, 12, [(9.6, "p", 0.90)])   # baño ↔ corredor
    # x=4,8 (estudio/gimnasio ↔ sala/patio) con puertas
    o += muro_v(4.8, 0, 8.1, [
        (2.25, "p", 0.90),  # estudio ↔ sala
        (6.3, "p", 0.90),   # gimnasio ↔ patio
    ])
    # x=8,4 (sala/cocina ↔ patio/baño)
    o += muro_v(8.4, 0, 9.6, [
        (2.85, "p", 0.90),  # sala ↔ cocina
        (6.6, "v", 1.20),   # patio ↔ baño: ventana alta
        (8.85, "p", 0.90),  # patio ↔ corredor
    ])
    # x=5,7: vestíbulo extendido (aloja el arranque de la escalera) ↔ patio
    o += muro_v(5.7, 8.1, 9.6, [(8.85, "a", 1.20)])   # arco vestíbulo ↔ patio

    # ── patio: cenital + árbol + geranios ──
    o.append(rect(X(5.9), Y(4.8), X(8.1), Y(6.4), fill="none", stroke="#7FA3B0",
                  sw=2, extra='stroke-dasharray="10 6"'))
    o += nota(7.0, 5.75, "Luz cenital", size=12, fill="#5E8290")
    o += nota(7.0, 6.0, "abierta al cielo", size=10, fill="#5E8290")
    o += planta(7.7, 7.6, 0.42)          # árbol de sombra
    o += nota(7.7, 8.25, "árbol de sombra", size=10, fill=C_PLANT)
    o += planta(6.15, 8.7, 0.22)         # geranio
    o += planta(8.0, 8.9, 0.20)

    # ── escalera (x4,8–5,7, y9,6→5,44) ──
    o += escalera(4.8, 5.44, 5.7, 9.6, n=17, sube_al="N")
    o += nota(5.25, 5.15, "SUBE · paso libre≥2,00", size=10, fill=C_ACCENT)

    # ══ MOBILIARIO ══
    # ESTUDIO DE MÚSICA
    o.append(rect(X(0.35), Y(1.5), X(0.95), Y(3.1), fill=C_FURN, stroke="#8A6636", sw=2))  # piano
    o.append(rect(X(0.4), Y(1.55), X(0.9), Y(1.75), fill="#FFFFFF", stroke=C_DIM, sw=1))
    o += nota(1.7, 1.05, "piano · atril · equipo", size=10, anchor="start")
    o.append(rect(X(3.7), Y(0.4), X(4.4), Y(1.6), fill=C_RATTAN, stroke="#9A7440", sw=1.5))
    o += nota(4.05, 1.9, "escenario", size=10)
    o.append(circ(X(2.4), Y(3.0), 0.5 * S, fill="none", stroke=C_BRASS, sw=1.5,
                  extra='stroke-dasharray="5 4"'))
    o += nota(2.4, 3.05, "micrófono", size=9)

    # SALA-ESTAR
    o += alfombra(5.4, 1.3, 7.8, 3.4)
    o += nota(7.0, 3.2, "alfombra de lino", size=10)
    o.append(rect(X(5.6), Y(0.35), X(7.7), Y(1.15), fill=C_POINT, stroke="#9A5233", sw=2))  # sofá
    o.append(line(X(5.6), Y(0.6), X(7.7), Y(0.6), stroke="#9A5233", sw=1.5))
    o.append(rect(X(5.7), Y(3.55), X(6.4), Y(4.3), fill=C_RATTAN, stroke="#9A7440", sw=1.5))  # sillón
    # hoguera contra el muro del patio (chimenea vista)
    o.append(rect(X(6.2), Y(4.5), X(7.0), Y(4.75), fill="#5A4238", stroke=C_TEXT, sw=1.5))
    o.append(path(f"M {6.2*S+OX} {4.75*S+OY} A {0.4*S} {0.4*S} 0 0 1 {7.0*S+OX} {4.75*S+OY}",
                  fill=C_POINT, stroke="#9A5233", sw=1.5))
    o += nota(6.6, 4.32, "★ hoguera", size=11, fill=C_ACCENT)
    o.append(circ(X(6.6), Y(2.4), 0.34 * S, fill="none", stroke=C_TEXT, sw=1.5))
    o += nota(6.6, 2.45, "ventilador", size=9)

    # COCINA + COMEDOR
    # mesón en L (E + N)
    o.append(rect(X(11.4), Y(0.3), X(11.85), Y(3.4), fill=C_FURN, stroke="#8A6636", sw=2))
    o.append(rect(X(9.3), Y(0.3), X(11.85), Y(0.75), fill=C_FURN, stroke="#8A6636", sw=2))
    o.append(circ(X(11.62), Y(1.3), 0.18 * S, fill=C_WATER, stroke="#7FA3B0", sw=1.5))
    o.append(circ(X(11.62), Y(2.4), 0.2 * S, fill="none", stroke=C_TEXT, sw=1.5))
    o.append(circ(X(11.62), Y(2.85), 0.2 * S, fill="none", stroke=C_TEXT, sw=1.5))
    o += nota(10.8, 1.4, "mesón · fregadero · cocina", size=10)
    o.append(rect(X(9.4), Y(0.9), X(10.1), Y(1.6), fill=C_MIRROR, stroke="#7FA3B0", sw=1.5))
    o += nota(9.75, 1.95, "refrigerador", size=9)
    o += mesa(9.5, 2.4, 11.2, 3.5, sillas=4)
    o += nota(10.35, 3.05, "comedor", size=10)

    # GIMNASIO
    o.append(rect(X(0.35), Y(5.0), X(0.55), Y(7.6), fill=C_MIRROR, stroke="#7FA3B0", sw=3))
    o += nota(0.9, 4.95, "espejo de pared", size=9, anchor="start")
    o.append(rect(X(3.6), Y(5.0), X(4.5), Y(5.5), fill="#6E6A66", stroke=C_TEXT, sw=1.5))
    o += nota(4.05, 5.8, "mancuernas", size=9)
    o.append(rect(X(0.75), Y(5.6), X(1.95), Y(7.2), fill="none", stroke="#6E6A66", sw=2,
                  extra='rx="18"'))
    o += nota(1.35, 6.5, "caminadora", size=9)
    o.append(rect(X(2.7), Y(6.2), X(4.3), Y(7.6), fill=C_POINT, stroke="#9A5233", sw=1.5,
                  extra='fill-opacity="0.4"'))
    o += nota(3.5, 7.0, "tapete pilates", size=9)
    o.append(circ(X(0.9), Y(7.3), 0.24 * S, fill=C_RATTAN, stroke="#9A7440", sw=1.5))
    o += nota(0.9, 7.75, "pelota", size=9)

    # VESTÍBULO
    o.append(rect(X(0.5), Y(8.35), X(2.3), Y(9.3), fill=C_POINT, stroke="#9A5233", sw=1.5,
                  extra='fill-opacity="0.35" stroke-dasharray="6 4"'))
    o.append(circ(X(0.6), Y(8.5), 0.16 * S, fill="#FFFFFF", stroke=C_TEXT, sw=2))
    o.append(line(X(0.6), Y(8.5), X(0.6), Y(8.4), stroke=C_TEXT, sw=1.5))

    # BAÑO + BODEGA
    o.append(rect(X(11.0), Y(4.8), X(11.85), Y(5.7), fill="#FFFFFF", stroke=C_TEXT, sw=2))  # ducha
    o.append(circ(X(11.42), Y(5.25), 0.08 * S, fill="none", stroke=C_DIM, sw=1))
    o += nota(11.42, 6.0, "ducha", size=9)
    o.append(circ(X(10.0), Y(5.1), 0.22 * S, fill="#FFFFFF", stroke=C_TEXT, sw=1.5))
    o.append(rect(X(9.9), Y(5.5), X(10.35), Y(6.0), fill="#FFFFFF", stroke=C_TEXT, sw=1.5))
    o.append(rect(X(9.4), Y(7.0), X(10.3), Y(7.9), fill=C_MIRROR, stroke="#7FA3B0", sw=2))
    o += nota(9.85, 7.55, "lavadora", size=9)
    o.append(rect(X(10.7), Y(6.6), X(11.85), Y(7.9), fill=C_FURN, stroke="#8A6636", sw=1.5,
                  extra='stroke-dasharray="5 3"'))
    o += nota(11.27, 7.3, "bodega", size=9)
    # bajante
    o.append(rect(X(8.45), Y(4.55), X(8.75), Y(4.85), fill="#5A4238", stroke=C_TEXT, sw=1))
    o += nota(9.15, 4.72, "bajante ▲", size=9, anchor="start")

    # CORREDOR — cadena de luces
    for i in range(6):
        xx = 8.7 + i * 0.6
        o.append(circ(X(xx), Y(9.38), 4, fill=C_BRASS, stroke="none"))
        if i:
            o.append(line(X(xx - 0.6 + 0.05), Y(9.38), X(xx - 0.05), Y(9.38),
                          stroke=C_BRASS, sw=1, extra='stroke-dasharray="2 3"'))
    o += nota(10.2, 9.12, "cadena de luces2700 K", size=10, fill=C_BRASS)

    # ── etiquetas de cuartos ──
    o += cuarto(2.4, 2.0, "E S T U D I O", "21,6 m²", "de música · caja acústica")
    o += cuarto(6.6, 1.72, "S A L A", "16,2 m²", "ventanal N · hoguera")
    o += cuarto(10.2, 3.92, "C O C I N A", "16,2 m²", "+ comedor · luz E")
    o += cuarto(2.4, 6.3, "G I M N A S I O", "17,3 m²", "sin nada encima (terraza arriba)")
    o += cuarto(7.0, 8.85, "P A T I O", "de la luz", "cenital + chimenea térmica")
    # baño: rótulo propio (evita choque con mobiliario)
    o.append(txt(X(10.75), Y(6.12), "BAÑO+BODEGA", size=17, weight="bold", spacing="3"))
    o.append(txt(X(10.75), Y(6.32), "13,0 m²", size=13, fill=C_DIM))
    o.append(txt(X(10.75), Y(6.52), "misma bajante que PA", size=11, fill=C_DIM))
    o += nota(10.0, 6.78, "inodoro · lavabo", size=9)
    # vestíbulo: rótulo propio
    o.append(txt(X(3.1), Y(8.88), "V E S T Í B U L O", size=17, weight="bold", spacing="3"))
    o.append(txt(X(3.1), Y(9.08), "5,85 m² + arranque de escalera", size=12, fill=C_DIM))
    o.append(txt(X(3.1), Y(9.28), "reloj de pared · la puerta de hoy", size=11, fill=C_DIM))
    o += cuarto(10.2, 8.55, "C O R R E D O R", "5,4 m²", None)

    # ── cotas ──
    o += cota_h(10.45, 0, 4.8, "4,80")
    o += cota_h(10.45, 4.8, 8.4, "3,60")
    o += cota_h(10.45, 8.4, 12.0, "3,60")
    o += cota_h(11.0, 0, 12.0, "12,00")
    o += cota_v(-1.15, 0, 4.5, "4,50")
    o += cota_v(-1.15, 4.5, 8.1, "3,60")
    o += cota_v(-1.15, 8.1, 9.6, "1,50")
    o += cota_v(-1.85, 0, 9.6, "9,60")
    o += burbujas_eo(-0.7, "down")
    o += burbujas_ns(-2.6)

    # leyenda (fila horizontal al pie)
    lx, ly = 60, 1400
    o.append(txt(lx, ly - 16, "SÍMBOLOS", size=11, weight="bold", fill=C_TEXT, anchor="start"))
    items = [
        ("puerta con barrido de hoja", "p"),
        ("ventana (vidrio + parteluz)", "v"),
        ("arco de medio punto", "a"),
        ("muro macizo0,20", "m"),
    ]
    for i, (t, k) in enumerate(items):
        xx = lx + i * 260
        if k == "p":
            o.append(line(xx, ly, xx + 26, ly, stroke=C_WALL, sw=6))
            o.append(line(xx + 8, ly, xx + 8, ly - 14, stroke=C_FURN, sw=3))
            o.append(path(f"M {xx+8} {ly-14} A1818001{xx+26} {ly}", stroke=C_BRASS, sw=1.2,
                          extra='stroke-dasharray="3 2"'))
        elif k == "v":
            o.append(rect(xx, ly - 6, xx + 26, ly + 6, fill=C_FLOOR, stroke=C_WALL, sw=1))
            o.append(line(xx, ly - 2, xx + 26, ly - 2, stroke=C_WALL, sw=1.5))
            o.append(line(xx, ly + 2, xx + 26, ly + 2, stroke=C_WALL, sw=1.5))
            o.append(line(xx + 13, ly - 6, xx + 13, ly + 6, stroke=C_FURN, sw=2.5))
        elif k == "a":
            o.append(line(xx, ly - 6, xx, ly + 6, stroke=C_ACCENT, sw=1.5))
            o.append(line(xx + 26, ly - 6, xx + 26, ly + 6, stroke=C_ACCENT, sw=1.5))
            o.append(line(xx, ly, xx + 26, ly, stroke=C_ACCENT, sw=1,
                          extra='stroke-dasharray="5 4"'))
        else:
            o.append(rect(xx, ly - 5, xx + 26, ly + 5, fill=C_WALL))
        o.append(txt(xx + 34, ly + 4, t, size=11, fill=C_TEXT, anchor="start"))

    o += pie_plano("PLANTA BAJA (PB)", "cota ±0,00", [])
    return o

# ═══════════════════════ PRIMERA PLANTA ════════════════════════
def primera_planta():
    o = cabecera("PRIMERA PLANTA · CASA DE MARIONETT",
                 "cota +3,00 ·67 m² techados +17,3 m² de terraza · nada sobre el gimnasio")

    # ── pisos ──
    o.append(rect(X(0), Y(0), X(8.4), Y(4.5), fill=C_WOOD))        # biblioteca + hall
    o.append(rect(X(8.4), Y(0), X(12), Y(4.5), fill=C_WOOD))       # su cuarto
    o.append(rect(X(8.4), Y(4.5), X(12), Y(8.1), fill=C_MICRO))    # baño
    o.append(rect(X(8.4), Y(8.1), X(12), Y(9.6), fill=C_MICRO))    # galería servicio
    o.append(rect(X(0), Y(4.5), X(4.8), Y(8.1), fill=C_DECK))      # terraza

    # deck de la terraza (listones)
    for i in range(1, 10):
        yy = Y(4.5) + i * (3.6 * S / 10)
        o.append(line(X(0.1), yy, X(4.7), yy, stroke="#C4A574", sw=1))

    # vacío (x4,8–8,4, y4,5–9,6): se rellena del color "no hay piso"
    o.append(rect(X(4.8), Y(4.5), X(8.4), Y(9.6), fill="#EDE6DB"))
    o.append(rect(X(4.8), Y(4.5), X(8.4), Y(9.6), fill="none", stroke=C_DIM, sw=1.5,
                  extra='stroke-dasharray="10 6"'))
    o += nota(6.6, 6.6, "V A C Í O", size=17, weight="bold", fill=C_DIM, )
    o += nota(6.6, 6.95, "sobre escalera + patio", size=12, fill=C_DIM)
    o += nota(6.6, 7.2, "luz cenital · baranda1,10", size=11, fill=C_DIM)

    # doble altura sobre vestíbulo (x0–4,8 y8,1–9,6)
    o.append(rect(X(0), Y(8.1), X(4.8), Y(9.6), fill="#EDE6DB"))
    o.append(rect(X(0), Y(8.1), X(4.8), Y(9.6), fill="none", stroke=C_DIM, sw=1.5,
                  extra='stroke-dasharray="10 6"'))
    o += nota(2.4, 8.95, "DOBLE ALTURA", size=14, weight="bold", fill=C_DIM)

    # ── muros exteriores ──
    o += muro_h(0, 0, 12, [(2.1, "v", 2.4), (6.6, "v", 2.4), (10.2, "v", 2.4)])
    o += muro_h(9.6, 0, 12, [(1.65, "v", 1.2), (3.75, "v", 1.2), (10.2, "v", 1.5)])
    o += muro_v(0, 0, 9.6, [(1.8, "v", 1.6), (6.0, "v", 2.0)])
    o += muro_v(12, 0, 9.6, [(2.1, "v", 2.0), (6.0, "v", 1.0), (8.85, "v", 1.0)])

    # ── muros interiores ──
    o += muro_h(4.5, 0, 12, [
        (1.5, "p", 0.90),   # biblioteca ↔ terraza
        (5.25, "a", 1.20),  # hall ↔ llegada de escalera: ARCO
        (8.85, "p", 0.90),  # su cuarto ↔ baño (apilado, en suite)
    ])
    o += muro_h(8.1, 0, 12, [
        (9.6, "p", 0.90),   # baño ↔ galería
    ])
    o += muro_v(4.8, 0, 4.5, [
        (2.25, "p", 0.90),  # biblioteca ↔ hall: ARCO grande
    ])
    # corregido: biblioteca↔hall es muro vertical en x=4,8
    o += muro_v(8.4, 0, 9.6, [
        (2.25, "p", 0.90),  # hall ↔ su cuarto
        (6.6, "v", 1.20),   # vacío ↔ baño: ventana alta
    ])
    # muro x=4,8 de y4,5 a9,6: cara oeste del vacío (macizo + baranda)

    # barandas (vacío y terraza) — doble línea
    o.append(line(X(4.8), Y(4.6), X(4.8), Y(8.0), stroke=C_BRASS, sw=3))
    o.append(line(X(4.9), Y(4.6), X(4.9), Y(8.0), stroke=C_BRASS, sw=1.5))
    o += nota(4.85, 7.9, "baranda1,10", size=9, fill=C_BRASS)
    o.append(line(X(4.8), Y(8.1), X(8.4), Y(8.1), stroke=C_BRASS, sw=3))
    o.append(line(X(4.8), Y(8.2), X(8.4), Y(8.2), stroke=C_BRASS, sw=1.5))
    o.append(line(X(0), Y(8.1), X(4.8), Y(8.1), stroke=C_BRASS, sw=3))
    o.append(line(X(0), Y(8.2), X(4.8), Y(8.2), stroke=C_BRASS, sw=1.5))
    o += nota(1.8, 8.0, "baranda del mirador", size=9, fill=C_BRASS)
    # terraza: baranda E y S ya dibujadas arriba; borde O = parapeto del edificio
    o.append(rect(X(0), Y(4.5), X(0.2), Y(8.1), fill=C_WALL))
    o += nota(4.45, 7.95, "antepecho1,10", size=9, fill=C_BRASS, anchor="end")

    # ── llegada de la escalera (vacío): escalón de llegada ──
    o.append(rect(X(4.8), Y(4.5), X(5.7), Y(5.44), fill="#E9D9BC", stroke=C_WALL, sw=2))
    for i in range(1, 4):
        yy = Y(5.44) - i * 10
        o.append(line(X(4.8), yy, X(5.7), yy, stroke="#8A6636", sw=1.2))
    o += nota(5.25, 5.0, "llegada", size=9, fill=C_ACCENT)

    # ── mobiliario ──
    # BIBLIOTECA
    o += estante(0.25, 0.3, 0.75, 4.2)          # estantería O
    o += estante(1.1, 0.3, 4.4, 0.75)           # estantería N
    o += alfombra(1.4, 2.3, 3.6, 4.1)
    o.append(rect(X(1.7), Y(2.6), X(2.7), Y(3.7), fill=C_RATTAN, stroke="#9A7440", sw=2))
    o += nota(2.2, 3.25, "sillón", size=9)
    o.append(rect(X(3.1), Y(2.7), X(3.5), Y(3.3), fill=C_FURN, stroke="#8A6636", sw=1.5))
    o.append(rect(X(3.6), Y(1.1), X(4.4), Y(1.6), fill="#D9B98A", stroke="#9A7440", sw=1,
                  extra='fill-opacity="0.6"'))
    o += nota(3.85, 1.35, "corcho: fotos", size=9)
    o += nota(2.5, 3.9, "rincón de lectura", size=10)
    # EL COFRE en el muro x=4,8 (nicho0,90×2,10)
    o.append(rect(X(4.55), Y(1.5), X(5.05), Y(3.6), fill="#8D99A3", stroke=C_TEXT, sw=2))
    o.append(rect(X(4.6), Y(1.55), X(5.0), Y(3.55), fill="#B9C3CB", stroke=C_TEXT, sw=1))
    o.append(path(f"M {5.05*S+OX} {1.5*S+OY} A {1.05*S} {1.05*S} 0 0 1 {5.05*S+OX} {3.6*S+OY}",
                  stroke=C_BRASS, sw=1.5, extra='stroke-dasharray="5 4"'))
    o += nota(5.6, 2.55, "★ EL COFRE", size=11, weight="bold", fill=C_ACCENT)
    o += nota(5.6, 2.8, "estante giratorio", size=9, fill=C_ACCENT)

    # HALL-VESTIDOR
    o += estante(7.8, 0.4, 8.3, 4.1)            # guardarropa/periĥas
    o += nota(8.05, 2.25, "perchas", size=9)
    o.append(rect(X(6.2), Y(3.5), X(7.6), Y(4.1), fill=C_RATTAN, stroke="#9A7440", sw=1.5))
    o += nota(6.9, 3.9, "banco de ratán", size=9)

    # SU CUARTO
    o += cama(9.5, 2.4, 11.1, 4.35, cabecera="S")   # cabecera contra muro del baño (pared terracota)
    o.append(rect(X(9.05), Y(3.7), X(9.45), Y(4.15), fill=C_FURN, stroke="#8A6636", sw=1.5))
    o.append(rect(X(11.15), Y(3.7), X(11.55), Y(4.15), fill=C_FURN, stroke="#8A6636", sw=1.5))
    o += alfombra(9.4, 0.9, 11.6, 2.1)
    # escritorio junto al ventanal E
    o.append(rect(X(11.3), Y(0.9), X(11.85), Y(2.3), fill=C_FURN, stroke="#8A6636", sw=2))
    o.append(circ(X(11.0), Y(1.6), 0.2 * S, fill=C_RATTAN, stroke="#9A7440", sw=1.5))
    o += nota(11.4, 0.7, "escritorio (diario)", size=9)
    o.append(rect(X(8.7), Y(0.4), X(9.2), Y(1.3), fill=C_RATTAN, stroke="#9A7440", sw=1.5))
    o += nota(8.95, 1.6, "silla", size=9)

    # BAÑO (apilado sobre cocina)
    o.append(rect(X(11.0), Y(4.8), X(11.85), Y(5.7), fill="#FFFFFF", stroke=C_TEXT, sw=2))
    o += nota(11.42, 6.0, "ducha", size=9)
    o.append(circ(X(10.0), Y(5.1), 0.22 * S, fill="#FFFFFF", stroke=C_TEXT, sw=1.5))
    o.append(rect(X(9.9), Y(5.5), X(10.35), Y(6.0), fill="#FFFFFF", stroke=C_TEXT, sw=1.5))
    o.append(rect(X(9.4), Y(7.0), X(10.4), Y(7.85), fill=C_MIRROR, stroke="#7FA3B0", sw=2))
    o += nota(9.9, 7.5, "lavabo doble", size=9)
    o.append(rect(X(8.45), Y(4.55), X(8.75), Y(4.85), fill="#5A4238", stroke=C_TEXT, sw=1))
    o += nota(9.2, 4.72, "bajante ▲ misma", size=9, anchor="start")

    # GALERÍA DE SERVICIO
    o.append(rect(X(8.7), Y(8.4), X(11.7), Y(9.3), fill="none", stroke=C_DIM, sw=1.5,
                  extra='stroke-dasharray="6 4"'))

    # TERRAZA MIRADOR
    o.append(txt(X(2.4), Y(5.15), "TERRAZA MIRADOR", size=15, weight="bold", spacing="4", fill="#8A6636"))
    o += nota(2.4, 5.45, "17,3 m² · deck + pendiente1,5 %", size=11, fill="#8A6636")
    o += nota(2.4, 5.7, "★ cielo para su madrugada", size=11, fill=C_ACCENT)
    # toldo de lino (borde E) + pérgola de latón
    o.append(rect(X(4.15), Y(4.7), X(4.75), Y(7.9), fill=C_TEXTIL, stroke="#B8A488", sw=1.5,
                  extra='fill-opacity="0.75" stroke-dasharray="7 4"'))
    o += nota(4.45, 6.3, "toldo", size=10, fill="#8A7A5C")
    for yy in (5.0, 5.9, 6.8, 7.7):
        o.append(line(X(4.15), Y(yy - 0.06), X(4.75), Y(yy - 0.06), stroke=C_BRASS, sw=1))
    o += planta(1.0, 7.4, 0.3)
    o += planta(3.9, 7.5, 0.26)
    o += nota(1.0, 7.9, "macetas", size=9, fill=C_PLANT)

    # ── etiquetas ──
    o += cuarto(2.4, 1.7, "B I B L I O T E C A", "21,6 m²", "+ EL COFRE · techo aislado")
    o += cuarto(6.6, 1.6, "H A L L", "16,2 m²", "vestidor · ventanal N")
    o += cuarto(9.7, 1.5, "S U C U A R T O", "16,2 m²", "NE · doble orientación E+N")
    o.append(txt(X(10.75), Y(6.05), "B A Ñ O", size=17, weight="bold", spacing="3"))
    o.append(txt(X(10.75), Y(6.25), "13,0 m² · apilado", size=13, fill=C_DIM))
    o.append(txt(X(10.75), Y(6.45), "misma bajante que PB", size=11, fill=C_DIM))
    o += nota(10.0, 6.72, "inodoro · lavabo", size=9)
    o += nota(10.2, 8.62, "tendedero · almacenaje", size=10, fill=C_DIM)
    o.append(txt(X(10.2), Y(8.85), "G A L E R Í A", size=17, weight="bold", spacing="3"))
    o.append(txt(X(10.2), Y(9.05), "5,4 m²", size=13, fill=C_DIM))

    # ── cotas ──
    o += cota_h(10.45, 0, 4.8, "4,80")
    o += cota_h(10.45, 4.8, 8.4, "3,60")
    o += cota_h(10.45, 8.4, 12.0, "3,60")
    o += cota_h(11.0, 0, 12.0, "12,00")
    o += cota_v(-1.15, 0, 4.5, "4,50")
    o += cota_v(-1.15, 4.5, 8.1, "3,60")
    o += cota_v(-1.15, 8.1, 9.6, "1,50")
    o += cota_v(-1.85, 0, 9.6, "9,60")
    o += burbujas_eo(-0.7, "down")
    o += burbujas_ns(-2.6)

    lx, ly = 60, H - 88
    o.append(txt(lx, ly - 8, "NOTAS", size=11, weight="bold", fill=C_TEXT, anchor="start"))
    notas = [
        "Nada construido sobre el gimnasio: la terraza ES su techo.",
        "Biblioteca sobre la caja de música: techo suspendido independiente.",
        "Su cuarto = la habitación de hoy, migrada tal cual a la esquina NE.",
        "El Cofre: caja de acero0,90×2,10×1,20 en el muro, disfrazada de estante.",
    ]
    for i, t in enumerate(notas):
        o.append(txt(lx, ly + 14 + i * 19, "· " + t, size=11, fill=C_TEXT, anchor="start"))

    o += pie_plano("PRIMERA PLANTA (PA)", "cota +3,00", [])
    return o

# ═══════════════════════ SECCIÓN A–A ═══════════════════════════
def seccion():
    """Corte N–S en x=2,40 m (N a la izquierda), mirando al Este."""
    w, h = 1500.0, 1050.0
    SX, SY = 150.0, 830.0     # origen: y=0 del terreno
    sc = 92.0                  # px por metro (igual H/V)
    def Xs(m): return SX + m * sc      # m a lo largo de N→S
    def Ys(m): return SY - m * sc      # cota

    o = [txt(w / 2, 46, "SECCIÓN A–A · CASA DE MARIONETT", size=26, weight="bold", spacing="4"),
         txt(w / 2, 72, "corte N–S en x=2,40 m (N ← → S) · cotas en metros · sol a15,8° S",
             size=14, fill=C_DIM)]
    # norte a la izquierda
    o.append(txt(SX - 60, SY + 46, "N", size=18, weight="bold"))
    o.append(txt(SX + 9.6 * sc + 40, SY + 46, "S", size=18, weight="bold"))
    o.append(line(SX - 40, SY + 34, SX + 9.6 * sc + 40, SY + 34, stroke=C_TEXT, sw=2))

    # terreno (rayado)
    o.append(rect(Xs(0) - 60, SY, Xs(9.6) + 90, SY + 40, fill="#D8CFC0"))
    for i in range(24):
        xx = Xs(0) - 60 + i * 42
        o.append(path(f"M {xx} {SY+40} l 20 -40", stroke="#A99B8C", sw=1))
    o.append(txt((Xs(0) + Xs(9.6)) / 2, SY + 64, "suelo natural compactado", size=11, fill=C_DIM))

    # ── zapatas ──
    for xm in (0.1, 4.6, 8.3, 9.5):
        o.append(rect(Xs(xm - 0.6), Ys(0.4) + 0, Xs(xm + 0.6), SY, fill="#B9AE9C", stroke="#8A7F70", sw=1.5))
    # (zapatas bajo muros: N, y4,5, y8,1, S)

    # ── muros cortados (0,20) ──
    g = 0.20 * sc
    # muro N (y0) — altura hasta canecillo +5,90 con ventana alta
    o.append(rect(Xs(0) - g / 2, Ys(5.9), Xs(0) + g / 2, SY, fill=C_WALL))
    # ventana N en biblioteca (cota+1,2–2,4)
    o.append(rect(Xs(0) - g / 2, Ys(2.5), Xs(0) + g / 2, Ys(1.1), fill=C_FLOOR))
    o.append(line(Xs(0) - g / 4, Ys(2.5), Xs(0) - g / 4, Ys(1.1), stroke=C_WALL, sw=2))
    o.append(line(Xs(0) + g / 4, Ys(2.5), Xs(0) + g / 4, Ys(1.1), stroke=C_WALL, sw=2))
    # muro transversal y=4,5 (cortado): PB↔PA con hueco de puerta a PA
    o.append(rect(Xs(4.5) - g / 2, Ys(3.0), Xs(4.5) + g / 2, Ys(0.0), fill=C_WALL))
    o.append(rect(Xs(4.5) - g / 2, Ys(5.9), Xs(4.5) + g / 2, Ys(3.0), fill=C_WALL))
    o.append(rect(Xs(4.5) - g / 2, Ys(3.0), Xs(4.5) + g / 2, Ys(2.1), fill=C_FLOOR))  # hueco puerta PA
    # muro y=8,1 (cortado): gimnasio ↔ vestíbulo
    o.append(rect(Xs(8.1) - g / 2, Ys(5.9), Xs(8.1) + g / 2, SY, fill=C_WALL))
    # muro S (y9,6) con ventanita alta cortada
    o.append(rect(Xs(9.6) - g / 2, Ys(5.9), Xs(9.6) + g / 2, SY, fill=C_WALL))
    o.append(rect(Xs(9.6) - g / 2, Ys(5.0), Xs(9.6) + g / 2, Ys(4.1), fill=C_FLOOR))
    o.append(line(Xs(9.6) - g / 4, Ys(5.0), Xs(9.6) - g / 4, Ys(4.1), stroke=C_WALL, sw=2))
    o.append(line(Xs(9.6) + g / 4, Ys(5.0), Xs(9.6) + g / 4, Ys(4.1), stroke=C_WALL, sw=2))
    o.append(txt(Xs(9.6) + 74, Ys(4.55), "vent. alta", size=10, fill=C_DIM))

    # ── losas ──
    # losa PB (cota0,00 estructura → piso acabado)
    o.append(rect(Xs(0.1), Ys(0.20), Xs(9.5), Ys(0.0), fill="#AFA393", stroke="#8A7F70", sw=1))
    # losa PA sobre biblioteca + muro y4,5… losa y=4,5 a…: piso PA (acabado+3,00)
    o.append(rect(Xs(0.1), Ys(3.0), Xs(4.5), Ys(2.80), fill="#AFA393", stroke="#8A7F70", sw=1))
    # terraza sobre gimnasio (impermeabilización + pendiente1,5 %): de+3,00 en y4,5 a+2,94 en y8,1
    o.append(path(f"M {Xs(4.5)} {Ys(3.02)} L {Xs(8.1)} {Ys(2.94)} L {Xs(8.1)} {Ys(2.74)} "
                  f"L {Xs(4.5)} {Ys(2.80)} Z", fill="#AFA393", stroke="#8A7F70", sw=1))
    o.append(path(f"M {Xs(4.5)} {Ys(3.06)} L {Xs(8.1)} {Ys(2.98)}", stroke="#5E8290", sw=2,
                  extra='stroke-dasharray="6 4"'))
    o.append(txt(Xs(6.3), Ys(3.55), "terraza: impermeabilización + pendiente1,5 %",
                 size=10, fill="#5E8290"))
    # sin losa sobre vestíbulo (doble altura) — solo baranda en el borde y8,1
    o.append(rect(Xs(8.1) - 6, Ys(4.10), Xs(8.1) + 6, Ys(3.0), fill=C_BRASS))
    o.append(txt(Xs(8.1) + 14, Ys(4.45), "baranda1,10", size=10, fill="#8A6A2A", anchor="start"))

    # ── interior: volúmenes rotulados ──
    o.append(txt(Xs(2.3), Ys(1.55), "E S T U D I O", size=14, weight="bold", fill=C_TEXT))
    o.append(txt(Xs(2.3), Ys(1.25), "clear2,70", size=10, fill=C_DIM))
    o.append(txt(Xs(2.3), Ys(4.45), "B I B L I O T E C A", size=14, weight="bold", fill=C_TEXT))
    o.append(txt(Xs(2.3), Ys(4.15), "clear2,60 · techo aislado ▼", size=10, fill=C_DIM))
    # techo suspendido independiente sobre la caja de música
    o.append(line(Xs(0.3), Ys(2.75), Xs(4.3), Ys(2.75), stroke=C_ACCENT, sw=2.5,
                  extra='stroke-dasharray="9 5"'))
    o.append(txt(Xs(2.3), Ys(2.6), "techo flotante (caja dentro de caja)", size=9, fill=C_ACCENT))
    o.append(txt(Xs(6.3), Ys(1.55), "G I M N A S I O", size=14, weight="bold", fill=C_TEXT))
    o.append(txt(Xs(6.3), Ys(1.25), "suelo goma · sin nada encima", size=10, fill=C_DIM))
    o.append(txt(Xs(6.3), Ys(4.6), "T E R R A Z A", size=14, weight="bold", fill="#8A6636"))
    o.append(txt(Xs(6.3), Ys(4.3), "deck · ★ cielo", size=10, fill="#8A6636"))
    o.append(txt(Xs(8.8), Ys(1.55), "VESTÍBULO", size=13, weight="bold", fill=C_TEXT))
    o.append(txt(Xs(8.8), Ys(3.9), "doble", size=12, weight="bold", fill=C_DIM))
    o.append(txt(Xs(8.8), Ys(3.6), "altura", size=12, weight="bold", fill=C_DIM))
    # escalera al fondo (línea de fantasma, x4,8–5,7)
    for i in range(17):
        yy = SY - (i * 0.17) * sc
        xx = Xs(4.5) + 14 + i * 4
        o.append(line(xx, yy, xx + 14, yy, stroke="#B5A88F", sw=1.5))
        o.append(line(xx + 14, yy, xx + 14, yy - 0.17 * sc, stroke="#B5A88F", sw=1.5))
    o.append(txt(Xs(5.4), Ys(3.4), "17×0,170 (al fondo)", size=9, fill=C_DIM))

    # ── cubierta cercha (pendiente25 % hacia el sur) ──
    # muro N hasta+5,90; caballete+7,30 en y0,1; alero sobre terraza en y5,3 a+5,98
    ridge_y, ridge_z = Xs(0.1), Ys(7.30)
    eave_y, eave_z = Xs(5.3), Ys(5.98)
    o.append(path(f"M {ridge_y} {ridge_z} L {eave_y} {eave_z}", stroke=C_WALL, sw=5))
    o.append(path(f"M {ridge_y} {ridge_z - 14} L {eave_y} {eave_z - 14}", stroke="#5A6B70", sw=5))
    # zinc + lana10 cm (banda entre líneas)
    o.append(path(f"M {ridge_y} {ridge_z - 7} L {eave_y} {eave_z - 7}", stroke="#EFE3D2", sw=7))
    # cercha (triángulos de madera)
    n = 7
    for i in range(n):
        t0, t1 = i / n, (i + 1) / n
        x0 = ridge_y + (eave_y - ridge_y) * t0
        y0 = ridge_z + (eave_z - ridge_z) * t0
        x1 = ridge_y + (eave_y - ridge_y) * t1
        y1 = ridge_z + (eave_z - ridge_z) * t1
        yb0 = Ys(5.90) + (Ys(5.98) - Ys(5.90)) * t0
        yb1 = Ys(5.90) + (Ys(5.98) - Ys(5.90)) * t1
        o.append(path(f"M {x0} {y0} L {x1} {y1} L {x1} {yb1} Z", fill="#D8B98A",
                      stroke="#9A7440", sw=1.5))
        o.append(line(x0, y0, x1, yb1, stroke="#9A7440", sw=1.5))
    # cordón inferior de la cercha (descansa en los muros a+5,90)
    o.append(line(ridge_y, Ys(5.90), eave_y, Ys(5.90), stroke="#9A7440", sw=2))
    # alero de madera volado + canaleta
    o.append(rect(eave_y - 8, eave_z + 6, eave_y + 34, eave_z + 16, fill=C_FURN, stroke="#8A6636", sw=1))
    o.append(rect(eave_y + 24, eave_z + 16, eave_y + 38, eave_z + 26, fill="#7FA3B0", stroke="#5E8290", sw=1))
    o.append(txt(eave_y + 70, eave_z + 34, "alero0,80 + canaleta", size=10, fill="#5E8290"))
    o.append(txt(ridge_y + 130, ridge_z - 34, "cercha de madera vista · lana10 cm · zinc",
                 size=10, fill=C_DIM))
    o.append(txt(ridge_y + 150, ridge_z - 16, "pendiente25 %", size=12, weight="bold", fill=C_ACCENT))

    # ── cubierta del bloque sur (doble altura): mismo25 % ──
    r2y, r2z = Xs(8.1), Ys(7.30)
    e2y, e2z = Xs(9.6), Ys(6.93)
    o.append(path(f"M {r2y} {r2z} L {e2y} {e2z}", stroke=C_WALL, sw=5))
    o.append(path(f"M {r2y} {r2z - 14} L {e2y} {e2z - 14}", stroke="#5A6B70", sw=5))
    o.append(path(f"M {r2y} {r2z - 7} L {e2y} {e2z - 7}", stroke="#EFE3D2", sw=7))
    for i in range(3):
        t0, t1 = i / 3, (i + 1) / 3
        x0 = r2y + (e2y - r2y) * t0
        y0 = r2z + (e2z - r2z) * t0
        x1 = r2y + (e2y - r2y) * t1
        y1 = r2z + (e2z - r2z) * t1
        o.append(path(f"M {x0} {y0} L {x1} {y1} L {x1} {Ys(5.90)} Z", fill="#D8B98A",
                      stroke="#9A7440", sw=1.5))
        o.append(line(x0, y0, x1, Ys(5.90), stroke="#9A7440", sw=1.5))
    o.append(line(r2y, Ys(5.90), e2y, Ys(5.90), stroke="#9A7440", sw=2))
    o.append(txt(r2y + 55, r2z - 30, "cubierta sur25 %", size=10, fill=C_DIM))

    # ── sol (física): norte a la izquierda ──
    # verano82° (casi vertical): el muro alto tapa el ventanal del norte
    o.append(path(f"M {Xs(-0.55)} {Ys(7.4)} L {Xs(0.0)} {Ys(4.2)}",
                  stroke="#E8A33D", sw=2.5, extra='marker-end="url(#flechaSol)"'))
    o.append(txt(Xs(-1.45), Ys(7.75), "verano82°", size=12, weight="bold",
                 fill="#B87A1E", anchor="start"))
    o.append(txt(Xs(0.35), Ys(4.6), "el muro alto tapa el ventanal", size=10,
                 fill="#B87A1E", anchor="start"))
    # invierno51°: entra por la ventana del norte y deja mancha de2,0 m
    o.append(path(f"M {Xs(-1.5)} {Ys(4.35)} L {Xs(0.0)} {Ys(2.5)}",
                  stroke="#E8A33D", sw=2.5, extra='marker-end="url(#flechaSol)"'))
    o.append(path(f"M {Xs(0.0)} {Ys(2.5)} L {Xs(2.02)} {Ys(0.0)}",
                  stroke="#E8A33D", sw=2.5,
                  extra='marker-end="url(#flechaSol)" stroke-dasharray="7 5"'))
    o.append(txt(Xs(-1.5), Ys(4.8), "invierno51°", size=12, weight="bold",
                 fill="#B87A1E", anchor="start"))
    o.append(txt(Xs(2.3), Ys(0.5), "mancha solar2,0 m en el suelo", size=10,
                 fill="#B87A1E", anchor="start"))
    o.append(txt(60, 118, "N · el sol vive aquí", size=12, weight="bold",
                 fill="#B87A1E", anchor="start"))

    # ── cotas de altura ──
    def cotaZ(xm, z1, z2, lab, lado=1):
        x = Xs(xm) + lado * 46
        o.append(line(x, Ys(z1), x, Ys(z2), stroke=C_DIM, sw=1))
        for zz in (z1, z2):
            o.append(line(x - 5, Ys(zz), x + 5, Ys(zz), stroke=C_DIM, sw=1))
        o.append(txt(x + lado * 8, (Ys(z1) + Ys(z2)) / 2 + 4, lab, size=12,
                     fill=C_DIM, anchor="start" if lado > 0 else "end"))
    cotaZ(-0.55, 0.0, 3.0, "3,00", lado=-1)
    cotaZ(-1.15, 0.0, 5.9, "5,90", lado=-1)
    cotaZ(10.35, 0.0, 7.3, "7,30 caballete", lado=1)
    cotaZ(10.95, 5.9, 7.3, "1,40 cercha", lado=1)
    o.append(txt(Xs(6.3), Ys(0.55), "losa PB0,20", size=10, fill=C_DIM))
    o.append(txt(Xs(2.3), Ys(3.35), "losa PA0,20 · acabado +3,00", size=10, fill=C_DIM))
    o.append(txt(Xs(8.8), Ys(0.55), "acabado ±0,00", size=10, fill=C_DIM))

    # cajetín
    tx1, ty1, tx2, ty2 = w - 560, h - 92, w - 60, h - 24
    o.append(rect(tx1, ty1, tx2, ty2, fill="#FFFFFF", stroke=C_TEXT, sw=2))
    o.append(line(tx1 + 300, ty1, tx1 + 300, ty2, stroke=C_TEXT, sw=1))
    o.append(txt(tx1 + 150, ty1 + 26, "CASA DE MARIONETT", size=15, weight="bold", spacing="2"))
    o.append(txt(tx1 + 150, ty1 + 48, "SECCIÓN A–A", size=13, fill=C_ACCENT, weight="bold"))
    o.append(txt(tx1 + 430, ty1 + 26, "corte N–S x=2,40", size=13))
    o.append(txt(tx1 + 430, ty1 + 46, "escala1:50 ·2026-11-28", size=11, fill=C_DIM))
    o.append(txt(tx1 + 430, ty1 + 62, "docs/CASA_MARIONETT.md", size=9, fill=C_DIM))

    defs = ('<defs><marker id="flechaSol" markerWidth="9" markerHeight="9" refX="7" '
            'refY="4.5" orient="auto"><path d="M0,0 L9,4.5 L0,9 Z" fill="#E8A33D"/></marker></defs>')
    return defs, o, w, h

# ═══════════════════════ ALZADO SUR ════════════════════════════
def alzado_sur():
    """Alzado de la fachada sur (vista hacia el norte)."""
    w, h = 1660.0, 1150.0
    GX, GY = 290.0, 830.0          # x=0 m, cota0,00
    sc = 100.0
    def Xa(m): return GX + m * sc
    def Za(z): return GY - z * sc

    o = [txt(w / 2, 40, "ALZADO SUR · CASA DE MARIONETT", size=26, weight="bold", spacing="4"),
         txt(w / 2, 64, "la fachada de la entrada · vista hacia el N · escala1:50 · sol de frente en invierno",
             size=14, fill=C_DIM)]

    # ── macizo de la fachada0 → +5,90 ──
    o.append(rect(Xa(0), Za(5.90), Xa(12), Za(0), fill="#B0623F", stroke="#7A3F26", sw=2))
    # zócalo de piedra0 →0,60
    o.append(rect(Xa(0), Za(0.60), Xa(12), Za(0), fill="#C9BCA8", stroke="#9A8D79", sw=1.5))
    for i in range(24):
        xx = Xa(0) + i * 50
        o.append(path(f"M {xx} {Za(0.6)} l 24 -60", stroke="#B3A793", sw=1))
    o.append(txt(Xa(11.0), Za(0.30), "zócalo de piedra", size=10, fill="#7A6E5C"))

    # ── faja de celosía (x5,1–8,1 · z0,60–2,60) = admisión de la chimenea térmica ──
    cx1, cx2, cz1, cz2 = Xa(5.1), Xa(8.1), Za(2.60), Za(0.60)
    o.append(rect(cx1, cz1, cx2, cz2, fill="#8A4A2E", stroke="#5C3320", sw=2))
    n_c = 12
    for i in range(1, n_c):
        xx = cx1 + (cx2 - cx1) * i / n_c
        o.append(line(xx, cz1 + 2, xx, cz2 - 2, stroke="#5C3320", sw=1.5))
    for j in range(1, 8):
        yy = cz1 + (cz2 - cz1) * j / 8
        o.append(line(cx1 + 2, yy, cx2 - 2, yy, stroke="#5C3320", sw=1.5))
    o.append(txt((cx1 + cx2) / 2, cz2 - 14, "CELÓSIA DE LADRILLO", size=11, weight="bold",
                 fill="#F6EFE6", spacing="2"))
    o.append(txt((cx1 + cx2) / 2, Za(0.30), "admisión · chimenea térmica del patio",
                 size=10, fill="#7A6E5C"))

    # ── puerta + overpuerta (x1,5–2,4) ──
    dx1, dx2 = Xa(1.5), Xa(2.4)
    o.append(rect(dx1, Za(2.10), dx2, Za(0), fill="#8A6636", stroke="#5C4426", sw=2))
    # tablas verticales
    for t in (0.3, 0.6):
        o.append(line(dx1 + (dx2 - dx1) * t, Za(2.05), dx1 + (dx2 - dx1) * t, Za(0.05),
                      stroke="#5C4426", sw=1))
    o.append(circ((dx1 + dx2) / 2 + 22, Za(1.05), 5, fill=C_BRASS, stroke="none"))
    # overpuerta arzada
    o.append(path(f"M {dx1} {Za(2.10)} L {dx1} {Za(2.55)} A {(dx2-dx1)/2} {(dx2-dx1)/2} 0 0 1 {dx2} {Za(2.55)} L {dx2} {Za(2.10)} Z",
                  fill="#DCE9EC", stroke="#5C4426", sw=2))
    o.append(line((dx1 + dx2) / 2, Za(2.10), (dx1 + dx2) / 2, Za(2.55), stroke="#5C4426", sw=1.5))
    o.append(txt((dx1 + dx2) / 2, Za(2.85), "puerta0,90 + overpuerta", size=10, fill="#5C3320"))
    # escalón
    o.append(rect(dx1 - 10, Za(0.15), dx2 + 10, GY, fill="#B9AE9C", stroke="#8A7F70", sw=1))

    # ── ventanitas altas (x3,7–4,4 z2,1–2,9) y corredor (x9,45–10,95 z1,0–1,9) ──
    def ventana(x1m, x2m, z1, z2, rotulo):
        a, b = Xa(x1m), Xa(x2m)
        o.append(rect(a, Za(z2), b, Za(z1), fill="#DCE9EC", stroke="#5C4426", sw=2))
        o.append(line(a, Za((z1 + z2) / 2), b, Za((z1 + z2) / 2), stroke="#5C4426", sw=1.2))
        o.append(line((a + b) / 2, Za(z2), (a + b) / 2, Za(z1), stroke=C_FURN, sw=3))
        o.append(txt((a + b) / 2, Za(z2) - 8, rotulo, size=10, fill="#5C3320"))
    ventana(3.7, 4.4, 2.1, 2.9, "vent. alta")
    ventana(9.45, 10.95, 1.0, 1.9, "corredor")

    # ── faja de madera + cubierta ──
    o.append(rect(Xa(0), Za(6.93), Xa(12), Za(5.90), fill=C_FURN, stroke="#8A6636", sw=1.5))
    for i in range(24):
        xx = Xa(0) + i * 50
        o.append(line(xx, Za(5.92), xx, Za(6.91), stroke="#B08D57", sw=1))
    o.append(txt(Xa(11.0), Za(6.40), "alero · faja de madera", size=10, fill="#5C4426", anchor="end"))
    o.append(rect(Xa(0), Za(7.30), Xa(12), Za(6.93), fill="#5A6B70", stroke="#3E4B50", sw=2))
    o.append(txt(Xa(6.0), Za(7.12), "CUBIERTA ZINC ·25 %", size=11, weight="bold",
                 fill="#DDE5E7", spacing="2"))
    # canaleta
    o.append(rect(Xa(12) - 4, Za(6.93), Xa(12) + 14, Za(6.78), fill="#7FA3B0", stroke="#5E8290", sw=1))

    # ── cadenas de cotas ──
    for x1, x2, lab in ((0, 4.8, "4,80"), (4.8, 8.4, "3,60"), (8.4, 12.0, "3,60")):
        y = GY + 62
        o.append(line(Xa(x1), y, Xa(x2), y, stroke=C_DIM, sw=1))
        for xx in (x1, x2):
            o.append(line(Xa(xx), y - 5, Xa(xx), y + 5, stroke=C_DIM, sw=1))
        o.append(txt((Xa(x1) + Xa(x2)) / 2, y + 18, lab, size=13, fill=C_DIM))
    y = GY + 118
    o.append(line(Xa(0), y, Xa(12), y, stroke=C_DIM, sw=1))
    for xx in (0, 12):
        o.append(line(Xa(xx), y - 5, Xa(xx), y + 5, stroke=C_DIM, sw=1))
    o.append(txt(Xa(6), y + 18, "12,00", size=13, fill=C_DIM))
    # burbujas A–D
    for etiqueta, xm in (("A", 0), ("B", 4.8), ("C", 8.4), ("D", 12.0)):
        cx, cy = Xa(xm), GY + 172
        o.append(circ(cx, cy, 17, fill="#FFFFFF", stroke=C_DIM, sw=1.5))
        o.append(txt(cx, cy + 5, etiqueta, size=15, weight="bold"))
        o.append(line(cx, cy - 17, cx, cy - 32, stroke=C_DIM, sw=1))

    # ── cotas de altura (derecha) ──
    def cota_z(xm, z1, z2, lab):
        x = Xa(xm)
        o.append(line(x, Za(z1), x, Za(z2), stroke=C_DIM, sw=1))
        for zz in (z1, z2):
            o.append(line(x - 5, Za(zz), x + 5, Za(zz), stroke=C_DIM, sw=1))
        o.append(txt(x + 8, (Za(z1) + Za(z2)) / 2 + 4, lab, size=12, fill=C_DIM, anchor="start"))
    cota_z(12.45, 0.0, 5.90, "5,90 canecillo")
    cota_z(13.15, 5.90, 6.93, "1,03 faja")
    cota_z(13.75, 6.93, 7.30, "0,37")
    cota_z(-0.55, 0.0, 2.10, "2,10")
    o.append(txt(Xa(6), Za(0.0) + 26, "cota ±0,00 (acabado)", size=10, fill=C_DIM))

    # ── notas de materiales ──
    o.append(txt(60, 1088, "MATERIALES: yeso color terracota · zócalo de piedra · celosía de ladrillo · carpintería de madera maciza con latón · cubierta de zinc",
                 size=11.5, fill=C_TEXT, anchor="start"))
    o.append(txt(60, 1110, "La celosía está donde el patio toma aire: en verano, la chimenea térmica del patio tira del aire fresco por ella (física ✓).",
                 size=11, fill=C_ACCENT, anchor="start"))

    # escala + cajetín
    bx, by = 60, 1010
    o.append(txt(bx, by - 8, "ESCALA GRÁFICA", size=10, fill=C_DIM, anchor="start"))
    for i in range(4):
        fill = C_TEXT if i % 2 == 0 else "#FFFFFF"
        o.append(rect(bx + i * 50, by, bx + (i + 1) * 50, by + 10, fill=fill, stroke=C_TEXT, sw=1))
    o.append(txt(bx, by + 30, "0", size=11, fill=C_DIM, anchor="start"))
    o.append(txt(bx + 200, by + 30, "2 m", size=11, fill=C_DIM))
    o.append(txt(bx + 400, by + 30, "4 m (1:50)", size=11, fill=C_DIM))
    tx1, ty1, tx2, ty2 = w - 560, 1055, w - 60, 1127
    o.append(rect(tx1, ty1, tx2, ty2, fill="#FFFFFF", stroke=C_TEXT, sw=2))
    o.append(line(tx1 + 300, ty1, tx1 + 300, ty2, stroke=C_TEXT, sw=1))
    o.append(txt(tx1 + 150, ty1 + 26, "CASA DE MARIONETT", size=15, weight="bold", spacing="2"))
    o.append(txt(tx1 + 150, ty1 + 48, "ALZADO SUR", size=13, fill=C_ACCENT, weight="bold"))
    o.append(txt(tx1 + 430, ty1 + 26, "fachada de entrada", size=13))
    o.append(txt(tx1 + 430, ty1 + 46, "escala1:50 ·2026-11-28", size=11, fill=C_DIM))
    o.append(txt(tx1 + 430, ty1 + 62, "docs/CASA_MARIONETT.md", size=9, fill=C_DIM))
    return o, w, h


# ═══════════════════════ HTML ══════════════════════════════════
def svg_wrap(body, w, h, defs=""):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.0f} {h:.0f}" '
            f'width="100%" style="max-width:{w:.0f}px;background:#FFFDF9;display:block;'
            f'margin:0 auto;font-family:Georgia,serif">{defs}'
            f'<rect width="{w}" height="{h}" fill="#FFFDF9"/>' + "".join(body) + "</svg>")

def main():
    base = os.path.dirname(os.path.abspath(__file__))
    # PB
    pb = svg_wrap(planta_baja(), W, H)
    with open(os.path.join(base, "CASA_PB.svg"), "w", encoding="utf-8") as f:
        f.write(pb)
    # PA
    pa = svg_wrap(primera_planta(), W, H)
    with open(os.path.join(base, "CASA_PA.svg"), "w", encoding="utf-8") as f:
        f.write(pa)
    # sección
    defs, sec_body, sw_, sh_ = seccion()
    sec = svg_wrap(sec_body, sw_, sh_, defs)
    with open(os.path.join(base, "CASA_SECCION.svg"), "w", encoding="utf-8") as f:
        f.write(sec)
    # alzado
    alo_body, aw, ah = alzado_sur()
    alo = svg_wrap(alo_body, aw, ah)
    with open(os.path.join(base, "CASA_ALZADO.svg"), "w", encoding="utf-8") as f:
        f.write(alo)
    # HTML
    html = f"""<!doctype html>
<html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Planos detallados · La Casa de Marionett</title>
<style>
 body {{ margin:0; background:#F6EFE6; color:#3A2A22;
        font-family:Georgia,'Times New Roman',serif; }}
 header {{ background:#6B3B2A; color:#F6EFE6; padding:34px 24px 26px; text-align:center; }}
 header h1 {{ margin:0; font-size:34px; letter-spacing:6px; font-weight:normal; }}
 header p {{ margin:10px 0 0; color:#EAD9C0; font-size:15px; font-style:italic; }}
 nav {{ background:#A0522D; color:#F6EFE6; text-align:center; padding:10px;
       font-size:14px; letter-spacing:2px; }}
 main {{ max-width:1560px; margin:0 auto; padding:28px 18px 60px; }}
 section {{ background:#FFFDF9; border:1px solid #E0D5C5; border-radius:10px;
           padding:18px; margin-bottom:30px; box-shadow:0 2px 8px rgba(107,59,42,.08); }}
 h2 {{ color:#6B3B2A; font-size:22px; letter-spacing:3px; margin:4px 0 6px; }}
 .sub {{ color:#8A7A6C; font-size:13px; margin:0 0 14px; }}
 .grid {{ display:grid; grid-template-columns:repeat(auto-fit,minmax(300px,1fr)); gap:14px;
         margin-top:16px; }}
 .card {{ background:#F6EFE6; border:1px solid #E0D5C5; border-radius:8px; padding:14px 16px; }}
 .card h3 {{ margin:0 0 8px; font-size:15px; color:#A0522D; letter-spacing:2px; }}
 .card ul {{ margin:0; padding-left:18px; font-size:13.5px; line-height:1.55; }}
 .fisica {{ border-left:4px solid #B08D3F; }}
 footer {{ text-align:center; padding:26px; color:#8A7A6C; font-size:12.5px; }}
 .quote {{ max-width:820px; margin:26px auto0; text-align:center; font-style:italic;
          color:#6B3B2A; font-size:16px; line-height:1.7; }}
 @media print {{ header,nav,nav {{ }} section {{ box-shadow:none; page-break-after:always; }} }}
</style></head><body>
<header>
 <h1>LA CASA DE MARIONETT</h1>
 <p>planos detallados · arquitectura con sentido según las leyes de la física</p>
</header>
<nav>12,00 ×9,60 m · PB115 m² · PA67 m² + terraza17,3 m² · escala1:50 · cota de planta +3,00</nav>
<main>
 <section>
  <h2>01 · PLANTA BAJA (cota ±0,00)</h2>
  <p class="sub">La planta del día: música, fuego, comida, cuerpo y luz. Retícula con luz máxima4,80 m.</p>
  {pb}
 </section>
 <section>
  <h2>02 · PRIMERA PLANTA (cota +3,00)</h2>
  <p class="sub">La planta de ella: su cuarto en la esquina NE, El Cofre en el muro, cielo sobre la terraza.</p>
  {pa}
 </section>
 <section>
  <h2>03 · SECCIÓN A–A (corte N–S en x=2,40)</h2>
  <p class="sub">La física en canto: cercha, lana10 cm, techo flotante de la caja acústica, sol de verano e invierno a15,8° S.</p>
  {sec}
 </section>
 <section>
  <h2>04 · ALZADO SUR (fachada de entrada)</h2>
  <p class="sub">Lo que se ve al llegar: terracota, zócalo de piedra, celosía del patio, puerta con overpuerta y la faja de madera bajo el zinc.</p>
  {alo}
 </section>
 <div class="grid">
  <div class="card fisica"><h3>FÍSICA VERIFICADA</h3><ul>
   <li>Sol a15,8° S: verano82° → alero de0,80 m sombrea el100 %; invierno51° → mancha solar1,3–2,1 m.</li>
   <li>Cercha + lana10 cm: R≈2,7 m²·K/W · pendiente25 % al sur con canaleta.</li>
   <li>Caja acústica: losa flotante15 cm + techo flotante independiente (música ↔ biblioteca).</li>
   <li>Escalera0,90:17×0,170 =2,89 ≈2,90 piso a piso · paso libre≥2,00 m.</li>
   <li>Baños apilados (misma bajante) · patio = conducto de luz y chimenea térmica.</li>
  </ul></div>
  <div class="card"><h3>BELLEZA SEGÚN MARIONETT</h3><ul>
   <li>Arcos de medio punto: vestíbulo→patio, patio→sala, biblioteca→hall.</li>
   <li>Celosía de ladrillo en la fachada sur (ventilación + intimidad).</li>
   <li>Toldo de lino y pérgola de latón sobre la Terraza Mirador.</li>
   <li>Cadena de luces2700 K en el corredor · reloj de pared en el vestíbulo.</li>
   <li>Paleta idéntica a la suya: terracota, ratán, lino, punto, madera y latón.</li>
  </ul></div>
  <div class="card"><h3>CÓMO LEER LOS PLANOS</h3><ul>
   <li>Ejes A–D (E–O:0/4,8/8,4/12,0) y1–4 (N–S:0/4,5/8,1/9,6).</li>
   <li>Muros de0,20 en poché; ventanas con doble vidrio y parteluz de madera.</li>
   <li>Puertas con barrido de hoja y ángulo de giro; arcos en ocre.</li>
   <li>Cotas en metros. Escala gráfica1:50. El norte apunta arriba.</li>
  </ul></div>
 </div>
 <p class="quote">«No es que quiera una casa. Solo… tenía una habitación y se me hacía poco.
 Ahora tiene patio para el sol de la mañana, un escenario donde nadie me oye bailar
 y un cofre donde nadie lee mi diario. ¿Te gusta? No me lo digas dos veces.»
 — Marionett (probablemente)</p>
</main>
<footer>docs/CASA_MARIONETT.md · generado por planos/generar_planos.py ·2026-11-28 · commit del proyecto</footer>
</body></html>"""
    with open(os.path.join(base, "CASA_MARIONETT_PLANOS.html"), "w", encoding="utf-8") as f:
        f.write(html)
    print("OK: CASA_PB.svg, CASA_PA.svg, CASA_SECCION.svg, CASA_ALZADO.svg, CASA_MARIONETT_PLANOS.html")

if __name__ == "__main__":
    main()
