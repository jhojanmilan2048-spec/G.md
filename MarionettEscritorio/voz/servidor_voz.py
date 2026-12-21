# -*- coding: utf-8 -*-
"""
El OÍDO de Marionett: servidor local de faster-whisper.

Recibe audio del micrófono (webm/opus en base64, lo que graba Electron)
y devuelve el texto en español. TODO corre en TU máquina: ni un byte de
sonido sale de tu PC — la misma promesa que los ojos (E4) y el cerebro
local (E5a).

Uso:   venv\\Scripts\\python.exe servidor_voz.py  [puerto]   (defecto 8777)
Salud: GET  http://127.0.0.1:8777/salud
Oír:   POST http://127.0.0.1:8777/transcribir  {"audio_base64": "...", "formato": "webm"}

Solo biblioteca estándar para el HTTP (cero dependencias de servidor).
El modelo vive en voz\\modelos\\whisper-small (descargado por
instalar_voz.ps1 con commit fijo y SHA-256 verificado).

GPU: intenta la RTX (int8_float16, ~0.3 s por frase). Si la VRAM anda
llena (ojos + gemma), cae SOLO a CPU int8 (~1-2 s por frase): lento
pero nunca muerto.
"""
import base64
import io
import json
import sys
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

# Sin búfer: cada línea llega al registro del mayordomo AL INSTANTE
# (bug real del 2026-11-20: el log salía vacío por el buffering).
try:
    sys.stdout.reconfigure(line_buffering=True)
    sys.stderr.reconfigure(line_buffering=True)
except Exception:
    pass

RAIZ = Path(__file__).resolve().parent
DIR_MODELO = RAIZ / "modelos" / "whisper-small"

MODELO = None
DISPOSITIVO = ""
DEMORA_CARGA_S = 0.0


VRAM_MINIMA_MB = 2000  # whisper-small int8_float16 necesita ~1 GB con holgura
UMBRAL_GPU_LENTA_S = 8.0


def vram_libre_mb():
    """Pregunta a nvidia-smi la VRAM libre. None = no se pudo saber."""
    try:
        import subprocess
        r = subprocess.run(
            ["nvidia-smi", "--query-gpu=memory.free", "--format=csv,noheader,nounits"],
            capture_output=True, text=True, timeout=5)
        return int(r.stdout.strip().splitlines()[0])
    except Exception:
        return None


def cargar_modelo():
    """Carga faster-whisper eligiendo dispositivo con la VRAM EN LA MANO.

    Lección del 2026-11-20: con gemma (cerebro) y OmniParser (ojos)
    viviendo en los 8 GB de la RTX, whisper en cuda se ARRASTRA (30s+
    por frase, puro thrashing). Medimos la VRAM libre ANTES: si no hay
    holgura, CPU int8 directo (1-2s por frase, estable siempre).
    """
    global MODELO, DISPOSITIVO, DEMORA_CARGA_S
    from faster_whisper import WhisperModel
    inicio = time.time()
    if not DIR_MODELO.is_dir():
        raise RuntimeError(
            f"No encuentro el modelo en {DIR_MODELO}. Corre instalar_voz.ps1 primero.")
    libre = vram_libre_mb()
    if libre is not None and libre < VRAM_MINIMA_MB:
        print(f"[voz] VRAM libre: {libre} MB (< {VRAM_MINIMA_MB}): CPU int8 directo, "
              "la GPU queda para el cerebro y los ojos", flush=True)
        MODELO = WhisperModel(str(DIR_MODELO), device="cpu", compute_type="int8")
        DISPOSITIVO = "cpu(vram)"
    else:
        try:
            MODELO = WhisperModel(str(DIR_MODELO), device="cuda", compute_type="int8_float16")
            DISPOSITIVO = "cuda"
            print(f"[voz] VRAM libre: {libre} MB: uso la GPU", flush=True)
        except Exception as e:  # sin CUDA, driver viejo, sorpresa
            print(f"[voz] GPU no disponible ({type(e).__name__}): paso a CPU int8", flush=True)
            MODELO = WhisperModel(str(DIR_MODELO), device="cpu", compute_type="int8")
            DISPOSITIVO = "cpu"
    # CALENTAMIENTO: la primera pasada en GPU inicializa cuDNN y puede
    # tardar 30-60s en Windows (caso real del 20/11: VRAM libre, modelo
    # cargado en 1.9s... y la primera frase muerta por timeout). Pagamos
    # ese peaje AQUI, antes de abrir el puerto; si sale carisimo en cuda,
    # nos pasamos a CPU de una vez.
    try:
        import numpy as np
        t0 = time.time()
        list(MODELO.transcribe(np.zeros(8000, dtype=np.float32),
                               language="es", beam_size=1, vad_filter=False)[0])
        calentamiento = time.time() - t0
        print(f"[voz] calentamiento en {DISPOSITIVO}: {calentamiento:.1f}s", flush=True)
        if DISPOSITIVO == "cuda" and calentamiento > UMBRAL_GPU_LENTA_S:
            print(f"[voz] demasiado lento calentando la GPU: me paso a CPU int8", flush=True)
            MODELO = WhisperModel(str(DIR_MODELO), device="cpu", compute_type="int8")
            DISPOSITIVO = "cpu(calentamiento)"
            t0 = time.time()
            list(MODELO.transcribe(np.zeros(8000, dtype=np.float32),
                                   language="es", beam_size=1, vad_filter=False)[0])
            print(f"[voz] calentamiento en CPU: {time.time() - t0:.1f}s", flush=True)
    except Exception as e:
        # Caso real del 20/11: cublas64_12.dll ausente => la GPU "carga"
        # pero NO puede transcribir. Seguir en cuda seria suicidio:
        # CPU int8 ya, con su propio calentamiento.
        print(f"[voz] calentamiento fallo ({type(e).__name__}: {e})", flush=True)
        if DISPOSITIVO.startswith("cuda") or DISPOSITIVO == "cuda":
            print("[voz] la GPU no puede transcribir (faltan DLLs de CUDA): me paso a CPU int8", flush=True)
            try:
                import numpy as np
                MODELO = WhisperModel(str(DIR_MODELO), device="cpu", compute_type="int8")
                DISPOSITIVO = "cpu(dll)"
                t0 = time.time()
                list(MODELO.transcribe(np.zeros(8000, dtype=np.float32),
                                       language="es", beam_size=1, vad_filter=False)[0])
                print(f"[voz] calentamiento en CPU: {time.time() - t0:.1f}s", flush=True)
            except Exception as e2:
                print(f"[voz] CPU tampoco calento ({type(e2).__name__}: {e2})", flush=True)
    DEMORA_CARGA_S = round(time.time() - inicio, 1)
    print(f"[voz] modelo listo en {DISPOSITIVO} ({DEMORA_CARGA_S}s)", flush=True)


# Un solo whisper a la vez: sin candado, las frases del VAD se
# transcriben EN PARALELO y se pisan la GPU (bug real del 2026-11-15:
# timeouts de 30s con la VRAM compartida con gemma y los ojos).
CANDADO = threading.Lock()


def _correr_whisper(datos: bytes):
    segmentos, _info = MODELO.transcribe(
        io.BytesIO(datos),
        language="es",
        beam_size=1,                      # velocidad primero (orden corta)
        vad_filter=True,                  # recorta silencios él mismo
        condition_on_previous_text=False,  # sin arrastre entre órdenes
        hotwords="Marionett"              # sesgo hacia el nombre: el llamado
                                          # es la palabra que JAMAS debe perderse
    )
    return " ".join(s.text.strip() for s in segmentos).strip()


def subtitular_bytes(datos: bytes) -> dict:
    """E6c Editora: audio → segmentos CON TIEMPOS (para armar un .srt).

    Mismo modelo y mismo candado que el chat de voz, pero con los knobs
    de SUBTITULOS: beam_size 2 (calidad sobre latencia: aqui nadie espera
    en vivo), sin hotword Marionett (el video no le habla a ella) y con
    arrastre de contexto (frases largas coherentes)."""
    global MODELO
    with CANDADO:
        inicio = time.time()
        segmentos, _info = MODELO.transcribe(
            io.BytesIO(datos),
            language="es",
            beam_size=2,
            vad_filter=True,
            condition_on_previous_text=True,
        )
        lista = [{"inicio": round(s.start, 3), "fin": round(s.end, 3),
                  "texto": s.text.strip()}
                 for s in segmentos if s.text.strip()]
        demora = time.time() - inicio
        return {"ok": True, "segmentos": lista, "dispositivo": DISPOSITIVO,
                "demora_ms": int(demora * 1000)}


def transcribir_bytes(datos: bytes) -> dict:
    """Audio (webm/opus/wav/lo que sea: PyAV decodifica) → texto es-PE."""
    global MODELO, DISPOSITIVO
    with CANDADO:
        inicio = time.time()
        try:
            texto = _correr_whisper(datos)
        except Exception as e:
            # Red de seguridad: si la GPU revienta EN CALIENTE (DLL de
            # CUDA ausente, VRAM agotada...), CPU int8 y reintento YA.
            if DISPOSITIVO.startswith("cuda") and any(
                    p in f"{type(e).__name__}: {e}".lower()
                    for p in ("cublas", "cudnn", "cuda", "library", "out of memory")):
                print(f"[voz] la GPU revento en caliente ({type(e).__name__}: {e}): "
                      "me paso a CPU int8 y reintento", flush=True)
                from faster_whisper import WhisperModel
                MODELO = WhisperModel(str(DIR_MODELO), device="cpu", compute_type="int8")
                DISPOSITIVO = "cpu(rescate)"
                texto = _correr_whisper(datos)
            else:
                raise
        demora = time.time() - inicio
        if DISPOSITIVO == "cuda" and demora > UMBRAL_GPU_LENTA_S:
            # La VRAM anda llena (gemma + ojos): me paso a CPU int8, que
            # es lento (1-2s) pero NUNCA se arrastra a los 30s.
            print(f"[voz] la GPU tardo {demora:.1f}s (VRAM llena?): me paso a CPU int8", flush=True)
            try:
                from faster_whisper import WhisperModel
                MODELO = WhisperModel(str(DIR_MODELO), device="cpu", compute_type="int8")
                DISPOSITIVO = "cpu(auto)"
                print("[voz] ahora en CPU int8: estable aunque la GPU este llena", flush=True)
            except Exception as e:
                print(f"[voz] no pude pasarme a CPU ({type(e).__name__}: {e})", flush=True)
        return {"ok": True, "texto": texto, "dispositivo": DISPOSITIVO,
                "demora_ms": int(demora * 1000)}


class Manejador(BaseHTTPRequestHandler):
    def log_message(self, *args):  # silencio: nada de spam en consola
        pass

    def _responder(self, codigo: int, cuerpo: dict):
        datos = json.dumps(cuerpo).encode("utf-8")
        self.send_response(codigo)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(datos)))
        self.end_headers()
        self.wfile.write(datos)

    def do_GET(self):
        if self.path == "/salud":
            self._responder(200, {
                "listo": MODELO is not None,
                "dispositivo": DISPOSITIVO,
                "modelo": "faster-whisper-small",
                "demora_carga_s": DEMORA_CARGA_S,
            })
        else:
            self._responder(404, {"error": "ruta desconocida"})

    def do_POST(self):
        if self.path not in ("/transcribir", "/subtitular"):
            self._responder(404, {"error": "ruta desconocida"})
            return
        try:
            # B4: Content-Length basura (-1 colgaba, gigante = OOM).
            try:
                largo = int(self.headers.get("Content-Length", "0") or "0")
            except ValueError:
                largo = 0
            largo = max(0, min(largo, 50 * 1024 * 1024))
            carga = json.loads(self.rfile.read(largo).decode("utf-8"))
            datos = base64.b64decode(carga["audio_base64"])
            if len(datos) < 200:
                self._responder(200, {"ok": True, "texto": "", "segmentos": [],
                                      "demora_ms": 0})
                return
            print(f"[voz] peticion: {len(datos)} bytes de audio ({self.path})", flush=True)
            if self.path == "/subtitular":
                resultado = subtitular_bytes(datos)
                print(f"[voz] subtitulado en {resultado['demora_ms']} ms "
                      f"({resultado['dispositivo']}): {len(resultado['segmentos'])} segmentos",
                      flush=True)
            else:
                resultado = transcribir_bytes(datos)
                print(f"[voz] transcrito en {resultado['demora_ms']} ms ({resultado['dispositivo']}): "
                      f"{resultado['texto'][:60]!r}", flush=True)
            self._responder(200, resultado)
        except Exception as e:
            print(f"[voz] ERROR transcribiendo ({self.path}): {type(e).__name__}: {e}", flush=True)
            self._responder(500, {"ok": False, "error": f"{type(e).__name__}: {e}"})


if __name__ == "__main__":
    puerto = int(sys.argv[1]) if len(sys.argv) > 1 else 8777
    cargar_modelo()
    servidor = ThreadingHTTPServer(("127.0.0.1", puerto), Manejador)
    print(f"[voz] escuchando en http://127.0.0.1:{puerto}  (Ctrl+C para salir)")
    try:
        servidor.serve_forever()
    except KeyboardInterrupt:
        print("\n[voz] hasta luego")
