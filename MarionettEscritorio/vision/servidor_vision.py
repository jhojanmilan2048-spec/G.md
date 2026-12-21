# -*- coding: utf-8 -*-
"""
Los OJOS de Marionett: servidor local de OmniParser v2.

Recibe una captura de pantalla (PNG en base64) y devuelve los elementos
interactivos que ve: cajas, centros y una descripción corta de cada uno
(YOLO detecta los iconos/botones, Florence-2 describe cada recorte).

TODO corre en TU máquina (RTX 4060): la imagen jamás sale de tu PC.
A Groq solo viajan los TEXTOS de los elementos, nunca los píxeles.

Uso:  venv\\Scripts\\python.exe servidor_vision.py  [puerto]   (defecto 8765)
Salud: GET  http://127.0.0.1:8765/salud
Parse: POST http://127.0.0.1:8765/parse   {"png_base64": "..."}

Solo biblioteca estándar para el HTTP (cero dependencias de servidor).
"""
import base64
import io
import json
import sys
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

RAIZ = Path(__file__).resolve().parent
DIR_DETECTOR = RAIZ / "modelos" / "icon_detect"
DIR_CAPTION = RAIZ / "modelos" / "icon_caption"
MAX_ELEMENTOS = 60          # tope sano (el piloto solo manda 60 al prompt)
UMBRAL_CAJA = 0.05           # mismo umbral que usa OmniParser oficial
LOTE_CAPTION = 24            # recortes por tanda en Florence-2

def _curar_jsons():
    """Auto-curación de los .json de los modelos, una sola vez:
    1) Quita el BOM UTF-8 (Set-Content de Windows PowerShell lo mete y
       transformers lo rechaza como JSON inválido).
    2) Quita los prefijos «microsoft/Florence-2-base(-ft)--» del auto_map:
       si quedan, transformers descarga código del hub EN CALIENTE (sin
       commit fijado). El código ya está descargado y verificado al lado."""
    for ruta in list(DIR_CAPTION.glob("*.json")) + list(DIR_DETECTOR.glob("*.json")):
        datos = ruta.read_bytes()
        original = datos
        if datos.startswith(b"\xef\xbb\xbf"):
            datos = datos[3:]
            print(f"[vision] BOM quitado de {ruta.name}")
        for prefijo in (b"microsoft/Florence-2-base-ft--", b"microsoft/Florence-2-base--"):
            if prefijo in datos:
                datos = datos.replace(prefijo, b"")
                print(f"[vision] auto_map apuntado al código LOCAL en {ruta.name}")
        if datos != original:
            ruta.write_bytes(datos)


_curar_jsons()

# Candado: NADA sale a internet desde este servidor. Si faltara un archivo
# del modelo, preferimos un error honesto a una descarga sin commit fijado.
import os  # noqa: E402
os.environ.setdefault("HF_HUB_OFFLINE", "1")
os.environ.setdefault("TRANSFORMERS_OFFLINE", "1")

print("[vision] cargando modelos… (la primera vez tarda ~20 s)")
import torch                                   # noqa: E402
from PIL import Image                          # noqa: E402
from ultralytics import YOLO                   # noqa: E402
from transformers import AutoModelForCausalLM, AutoProcessor  # noqa: E402

DISPOSITIVO = "cuda" if torch.cuda.is_available() else "cpu"
TIPO = torch.float16 if DISPOSITIVO == "cuda" else torch.float32

detector = YOLO(str(DIR_DETECTOR / "model.pt"))
procesador = AutoProcessor.from_pretrained(str(DIR_CAPTION), trust_remote_code=True)
descriptor = AutoModelForCausalLM.from_pretrained(
    str(DIR_CAPTION), torch_dtype=TIPO, trust_remote_code=True
).to(DISPOSITIVO)
descriptor.eval()
print(f"[vision] listo en {DISPOSITIVO} ({'fp16' if TIPO == torch.float16 else 'fp32'})")


# Caché de descripciones: el mismo icono/botón entre turnos NO se
# re-describe (la pantalla casi no cambia turno a turno; esto convierte
# segundos de GPU en milisegundos). FIFO simple con tope.
import hashlib  # noqa: E402
_CACHE_DESCRIPCIONES = {}
_CACHE_TOPE = 4000


def _huella(recorte):
    """Huella estable de un recorte (reducido a 32x32 para tolerar ruido)."""
    return hashlib.md5(recorte.resize((32, 32)).tobytes()).hexdigest()


def describir_recortes(recortes):
    """Descripción de cada recorte: caché primero, Florence-2 solo lo nuevo."""
    huellas = [_huella(r) for r in recortes]
    pendientes = [i for i, h in enumerate(huellas) if h not in _CACHE_DESCRIPCIONES]
    if pendientes:
        nuevos = _describir_florence([recortes[i] for i in pendientes])
        for i, texto in zip(pendientes, nuevos):
            if len(_CACHE_DESCRIPCIONES) >= _CACHE_TOPE:
                _CACHE_DESCRIPCIONES.pop(next(iter(_CACHE_DESCRIPCIONES)))
            _CACHE_DESCRIPCIONES[huellas[i]] = texto
    print(f"[vision] {len(recortes)} elementos ({len(pendientes)} nuevos, "
          f"{len(recortes) - len(pendientes)} de caché)")
    return [_CACHE_DESCRIPCIONES[h] for h in huellas]


def _describir_florence(recortes):
    """Descripción corta de cada recorte, en tandas (Florence-2 <CAPTION>)."""
    textos = []
    for inicio in range(0, len(recortes), LOTE_CAPTION):
        tanda = recortes[inicio:inicio + LOTE_CAPTION]
        entradas = procesador(
            images=tanda, text=["<CAPTION>"] * len(tanda), return_tensors="pt"
        ).to(DISPOSITIVO, TIPO if TIPO == torch.float16 else None)
        with torch.no_grad():
            ids = descriptor.generate(
                input_ids=entradas["input_ids"],
                pixel_values=entradas["pixel_values"],
                max_new_tokens=16,
                num_beams=1,
                do_sample=False,
            )
        textos += [t.strip() for t in procesador.batch_decode(ids, skip_special_tokens=True)]
    return textos


# ---------------------------------------------------------------------
# OCR nativo de Windows (WinRT): lee el TEXTO real de la pantalla.
# Sin él, los ojos ven botones pero no saben leer — y el modelo escribe
# a ciegas (el bug del «holaholaholahola»).
# ---------------------------------------------------------------------
import subprocess  # noqa: E402
import tempfile    # noqa: E402

_OCR_GUION = RAIZ / "ocr_winrt.ps1"
_ocr_avisado = False


def leer_texto_pantalla(imagen):
    """OCR de la imagen completa → [(texto, x1, y1, x2, y2)]. [] si falla."""
    global _ocr_avisado
    if sys.platform != "win32" or not _OCR_GUION.exists():
        return []
    ruta = None
    try:
        with tempfile.NamedTemporaryFile(suffix=".png", delete=False, dir=str(RAIZ)) as f:
            ruta = f.name
        imagen.save(ruta, "PNG")
        r = subprocess.run(
            ["powershell.exe", "-NoProfile", "-NonInteractive", "-ExecutionPolicy",
             "Bypass", "-File", str(_OCR_GUION), "-Ruta", ruta],
            capture_output=True, timeout=15)
        lineas = []
        for cruda in r.stdout.decode("utf-8", "replace").splitlines():
            partes = cruda.rstrip("\r").split("\t")
            if len(partes) != 5:
                continue
            try:
                x, y, w, h = int(partes[1]), int(partes[2]), int(partes[3]), int(partes[4])
            except ValueError:
                continue
            if partes[0].strip():
                lineas.append((partes[0].strip(), x, y, x + w, y + h))
        return lineas
    except Exception as e:
        if not _ocr_avisado:
            _ocr_avisado = True
            print(f"[vision] OCR de Windows no disponible ({e}); sigo sin leer texto")
        return []
    finally:
        if ruta:
            try:
                Path(ruta).unlink()
            except OSError:
                pass


def fusionar_ocr(cajas, lineas_ocr):
    """Asigna a cada caja YOLO el texto OCR que cae dentro (si lo hay) y
    devuelve también los renglones de texto que quedaron fuera de toda caja.
    → (texto_por_caja: list[str|None], sueltas: [(texto,cx,cy,an,al)])"""
    usadas = set()
    texto_por_caja = []
    for (x1, y1, x2, y2) in cajas:
        dentro = []
        for j, (texto, ox1, oy1, ox2, oy2) in enumerate(lineas_ocr):
            cx, cy = (ox1 + ox2) / 2, (oy1 + oy2) / 2
            if x1 <= cx <= x2 and y1 <= cy <= y2:
                dentro.append(j)
        if dentro:
            usadas.update(dentro)
            texto_por_caja.append(" ".join(lineas_ocr[j][0] for j in dentro)[:120])
        else:
            texto_por_caja.append(None)
    sueltas = []
    for j, (texto, ox1, oy1, ox2, oy2) in enumerate(lineas_ocr):
        if j not in usadas:
            sueltas.append((texto, int((ox1 + ox2) / 2), int((oy1 + oy2) / 2),
                            int(ox2 - ox1), int(oy2 - oy1)))
    return texto_por_caja, sueltas


def analizar(imagen):
    """Imagen PIL → lista de elementos {id, x, y, ancho, alto, descripcion}."""
    t0 = time.time()
    resultado = detector.predict(
        imagen, conf=UMBRAL_CAJA, iou=0.1, imgsz=1280, verbose=False
    )[0]
    cajas = resultado.boxes.xyxy.cpu().numpy().tolist() if resultado.boxes is not None else []
    cajas = cajas[:MAX_ELEMENTOS]

    # 1) Leer el texto real de la pantalla (OCR nativo, rápido).
    lineas_ocr = leer_texto_pantalla(imagen)
    texto_por_caja, sueltas = fusionar_ocr(cajas, lineas_ocr)

    # 2) Florence-2 SOLO para las cajas sin texto legible (iconos puros).
    indices_mudos = [i for i, t in enumerate(texto_por_caja) if t is None]
    recortes = []
    for i in indices_mudos:
        x1, y1, x2, y2 = cajas[i]
        recortes.append(imagen.crop((max(0, x1 - 2), max(0, y1 - 2), x2 + 2, y2 + 2)).convert("RGB"))
    descripciones = describir_recortes(recortes) if recortes else []
    for i, d in zip(indices_mudos, descripciones):
        texto_por_caja[i] = d[:120]

    elementos = []
    for (x1, y1, x2, y2), descripcion in zip(cajas, texto_por_caja):
        elementos.append({
            "id": len(elementos),
            "x": int((x1 + x2) / 2),
            "y": int((y1 + y2) / 2),
            "ancho": int(x2 - x1),
            "alto": int(y2 - y1),
            "descripcion": descripcion,
        })
    # 3) El texto suelto también es un elemento (se puede cliquear y LEER).
    for (texto, cx, cy, an, al) in sueltas:
        if len(elementos) >= MAX_ELEMENTOS + 40:
            break
        elementos.append({
            "id": len(elementos), "x": cx, "y": cy, "ancho": an, "alto": al,
            "descripcion": ("texto: " + texto)[:120],
        })
    return elementos, int((time.time() - t0) * 1000)


# Calentamiento: una pasada de mentira para que el PRIMER turno real no
# pague la compilacion de kernels CUDA (ahorra varios segundos).
print("[vision] calentando GPU...")
_lienzo = Image.new("RGB", (640, 480), "white")
detector.predict(_lienzo, conf=0.5, imgsz=640, verbose=False)
_describir_florence([_lienzo.resize((64, 64))])
print("[vision] caliente: lista para misiones")


class Manejador(BaseHTTPRequestHandler):
    def log_message(self, *args):  # silencio: el log útil ya sale por stdout
        pass

    def _json(self, codigo, datos):
        cuerpo = json.dumps(datos).encode("utf-8")
        self.send_response(codigo)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(cuerpo)))
        self.end_headers()
        self.wfile.write(cuerpo)

    def do_GET(self):
        if self.path == "/salud":
            self._json(200, {"ok": True, "dispositivo": DISPOSITIVO})
        else:
            self._json(404, {"ok": False})

    def do_POST(self):
        if self.path != "/parse":
            return self._json(404, {"ok": False})
        try:
            # B4: Content-Length basura (-1 colgaba, gigante = OOM).
            try:
                largo = int(self.headers.get("Content-Length", "0") or "0")
            except ValueError:
                largo = 0
            largo = max(0, min(largo, 50 * 1024 * 1024))
            datos = json.loads(self.rfile.read(largo))
            imagen = Image.open(io.BytesIO(base64.b64decode(datos["png_base64"])))
            elementos, ms = analizar(imagen)
            self._json(200, {
                "ok": True, "elementos": elementos,
                "ancho": imagen.width, "alto": imagen.height, "ms": ms,
            })
        except Exception as e:  # el servidor jamás se cae por una imagen rara
            self._json(500, {"ok": False, "error": str(e)[:300]})


if __name__ == "__main__":
    puerto = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    servidor = ThreadingHTTPServer(("127.0.0.1", puerto), Manejador)
    print(f"[vision] escuchando en http://127.0.0.1:{puerto}  (Ctrl+C para salir)")
    servidor.serve_forever()
