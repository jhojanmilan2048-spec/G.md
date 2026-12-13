# ============================================================
# Instalador de los OJOS de Marionett (OmniParser v2 local)
# Ejecutar en PowerShell DENTRO de la carpeta vision\:
#   powershell -ExecutionPolicy Bypass -File instalar_vision.ps1
# ============================================================
$ErrorActionPreference = "Stop"
$raiz = $PSScriptRoot

Write-Host ""
Write-Host "=== Ojos de Marionett: OmniParser v2 en tu RTX 4060 ===" -ForegroundColor Cyan
Write-Host ""
Write-Host "Esto va a DESCARGAR (con tu permiso):"
Write-Host "  1) PyTorch CUDA 12.4 + dependencias (pip)  ~ 3.2 GB"
Write-Host "  2) Detector de iconos (YOLO)      40.623.819 bytes"
Write-Host "     sha256 dab3d4351ad00b035db829909a4db98354d5a90f6990e4ac00222a9a95d4bf57"
Write-Host "  3) Descriptor Florence-2       1.083.916.964 bytes"
Write-Host "     sha256 01b934b0fe2d07b181e2d07752f16ae27c9d0ea88ddffe13a9a003aa9680f233"
Write-Host "  4) Archivos de configuracion y codigo (< 5 MB)"
Write-Host ""
Write-Host "Commits fijados: OmniParser-v2.0 @ f55d0750  |  Florence-2-base @ 5ca5edf5"
Write-Host "Licencias: OmniParser MIT; detector YOLO AGPL-3.0 (uso personal); Florence-2 MIT."
Write-Host "Espacio total necesario: ~ 4.5 GB. Todo queda DENTRO de esta carpeta."
Write-Host "Para desinstalar: borra vision\venv y vision\modelos. Nada mas se toca."
Write-Host ""
$ok = Read-Host "Escribe SI para continuar"
if ($ok -ne "SI") { Write-Host "Cancelado. No se descargo nada."; exit 1 }

# --- 1) Python y venv -------------------------------------------------
$py = Get-Command python -ErrorAction SilentlyContinue
if (-not $py) { throw "No encuentro Python. Instala Python 3.10-3.13 de python.org (marca 'Add to PATH')." }
$version = (python --version) 2>&1
Write-Host "Usando $version"

if (-not (Test-Path "$raiz\venv")) {
    Write-Host "[1/5] Creando entorno virtual..."
    python -m venv "$raiz\venv"
}
$pip = "$raiz\venv\Scripts\pip.exe"
& $pip install --upgrade pip --quiet

# --- 2) PyTorch CUDA + dependencias ------------------------------------
# torch 2.6.0 + cu124: es la primera version con rueda CUDA para
# Windows en Python 3.10 a 3.13. Si pip falla aqui, PARAMOS: seguir
# dejaria que ultralytics arrastre el torch de CPU (lento e inutil).
Write-Host "[2/5] Instalando PyTorch (CUDA 12.4)... esto es lo mas pesado."
& $pip install torch==2.6.0 torchvision==0.21.0 --index-url https://download.pytorch.org/whl/cu124
if ($LASTEXITCODE -ne 0) { throw "pip no pudo instalar PyTorch CUDA. NO sigo (evito el torch de CPU). Revisa tu version de Python (3.10-3.13) y reintenta." }
Write-Host "[3/5] Instalando el resto (transformers, ultralytics...)..."
& $pip install -r "$raiz\requirements.txt"
if ($LASTEXITCODE -ne 0) { throw "pip fallo con requirements.txt. Reintenta." }

# Verificacion: la GPU tiene que estar visible AHORA, no al final.
$cuda = & "$raiz\venv\Scripts\python.exe" -c "import torch; print(torch.cuda.is_available())"
if ("$cuda" -notmatch "True") { throw "torch quedo SIN CUDA (dijo: $cuda). Actualiza el driver NVIDIA (>= 551) y reinstala borrando vision\venv." }
Write-Host "  GPU visible para torch: OK" -ForegroundColor Green

# --- 3) Descarga de modelos con verificacion SHA-256 --------------------
$OMNI = "https://huggingface.co/microsoft/OmniParser-v2.0/resolve/f55d0750e5b94db2125ef0b45b0fa4a85ddc59b4"
$FLOR = "https://huggingface.co/microsoft/Florence-2-base/resolve/5ca5edf5bd017b9919c05d08aebef5e4c7ac3bac"

function Descargar($url, $destino, $sha) {
    if ((Test-Path $destino) -and $sha) {
        $actual = (Get-FileHash $destino -Algorithm SHA256).Hash.ToLower()
        if ($actual -eq $sha) { Write-Host "  ya estaba: $(Split-Path $destino -Leaf)"; return }
    }
    New-Item -ItemType Directory -Force -Path (Split-Path $destino) | Out-Null
    Write-Host "  bajando $(Split-Path $destino -Leaf)..."
    Invoke-WebRequest -Uri $url -OutFile $destino -UseBasicParsing
    if ($sha) {
        $actual = (Get-FileHash $destino -Algorithm SHA256).Hash.ToLower()
        if ($actual -ne $sha) { Remove-Item $destino; throw "SHA-256 NO coincide en $destino. Descarga corrupta: reintenta." }
        Write-Host "  sha256 verificado." -ForegroundColor Green
    }
}

Write-Host "[4/5] Descargando modelos..."
$md = "$raiz\modelos"
Descargar "$OMNI/icon_detect/model.pt"  "$md\icon_detect\model.pt"  "dab3d4351ad00b035db829909a4db98354d5a90f6990e4ac00222a9a95d4bf57"
Descargar "$OMNI/icon_detect/model.yaml" "$md\icon_detect\model.yaml" $null
Descargar "$OMNI/icon_caption/model.safetensors" "$md\icon_caption\model.safetensors" "01b934b0fe2d07b181e2d07752f16ae27c9d0ea88ddffe13a9a003aa9680f233"
Descargar "$OMNI/icon_caption/config.json" "$md\icon_caption\config.json" $null
Descargar "$OMNI/icon_caption/generation_config.json" "$md\icon_caption\generation_config.json" $null
# Florence-2-base aporta el procesador, tokenizador y el codigo del modelo.
foreach ($f in @("configuration_florence2.py","modeling_florence2.py","processing_florence2.py",
                 "preprocessor_config.json","tokenizer.json","tokenizer_config.json","vocab.json")) {
    Descargar "$FLOR/$f" "$md\icon_caption\$f" $null
}

# El config de OmniParser apunta al codigo remoto; lo apuntamos al LOCAL
# recien descargado para que todo funcione sin internet.
Write-Host "[5/5] Ajustando config para uso 100% local..."
$cfg = "$md\icon_caption\config.json"
# OJO: Set-Content -Encoding UTF8 en Windows PowerShell escribe BOM y
# transformers rechaza JSON con BOM. Escribimos UTF-8 SIN BOM a mano.
$texto = (Get-Content $cfg -Raw) -replace 'microsoft/Florence-2-base(-ft)?--', ''
[System.IO.File]::WriteAllText($cfg, $texto, (New-Object System.Text.UTF8Encoding $false))

Set-Content "$raiz\listo.txt" ("instalado " + (Get-Date -Format "yyyy-MM-dd HH:mm"))
Write-Host ""
Write-Host "=== LISTO ===" -ForegroundColor Green
Write-Host "Arranca los ojos con:  venv\Scripts\python.exe servidor_vision.py"
Write-Host "Dejalo abierto y en el chat de Marionett di:  mision: abre el bloc de notas y escribe hola"
