# ============================================================
# Instalador del OIDO de Marionett (faster-whisper local, E5b)
# Ejecutar en PowerShell DENTRO de la carpeta voz\:
#   powershell -ExecutionPolicy Bypass -File instalar_voz.ps1
# ============================================================
$ErrorActionPreference = "Stop"
$raiz = $PSScriptRoot

Write-Host ""
Write-Host "=== Oido de Marionett: Whisper local (nada de nube) ===" -ForegroundColor Cyan
Write-Host ""
Write-Host "Esto va a DESCARGAR (con tu permiso):"
Write-Host "  1) faster-whisper + dependencias (pip)        ~ 150 MB"
Write-Host "  2) Modelo whisper-small (es incluido):"
Write-Host "       model.bin        483.546.902 bytes"
Write-Host "       sha256 3e305921506d8872816023e4c273e75d2419fb89b24da97b4fe7bce14170d671"
Write-Host "       config.json            2.370 bytes"
Write-Host "       tokenizer.json     2.203.239 bytes"
Write-Host "       vocabulary.txt       459.861 bytes"
Write-Host ""
Write-Host "Commit fijado: Systran/faster-whisper-small @ 536b0662  |  Licencia: MIT"
Write-Host "Espacio total: ~ 0.7 GB. Todo queda DENTRO de esta carpeta."
Write-Host "Para desinstalar: borra voz\venv y voz\modelos. Nada mas se toca."
Write-Host ""
$ok = Read-Host "Escribe SI para continuar"
if ($ok -ne "SI") { Write-Host "Cancelado. No se descargo nada."; exit 1 }

# --- 1) Python y venv -------------------------------------------------
$py = Get-Command python -ErrorAction SilentlyContinue
if (-not $py) { throw "No encuentro Python. Instala Python 3.10-3.13 de python.org (marca 'Add to PATH')." }
$version = (python --version) 2>&1
Write-Host "Usando $version"

if (-not (Test-Path "$raiz\venv")) {
    Write-Host "[1/4] Creando entorno virtual..."
    python -m venv "$raiz\venv"
}
$python = "$raiz\venv\Scripts\python.exe"
$pip = "$raiz\venv\Scripts\pip.exe"
# pip se niega a modificarse a si mismo si lo llamas directo: python -m pip
& $python -m pip install --upgrade pip --quiet

# --- 2) faster-whisper -------------------------------------------------
Write-Host "[2/4] Instalando faster-whisper (CTranslate2 + PyAV)..."
& $pip install -r "$raiz\requirements.txt"
if ($LASTEXITCODE -ne 0) { throw "pip fallo con requirements.txt. Reintenta." }

# --- 3) Modelo con commit fijo y SHA-256 verificado ---------------------
$BASE = "https://huggingface.co/Systran/faster-whisper-small/resolve/536b0662742c02347bc0e980a01041f333bce120"
$dest = "$raiz\modelos\whisper-small"
New-Item -ItemType Directory -Force -Path $dest | Out-Null

$archivos = @(
    @{ n = "model.bin";      b = 483546902; sha = "3e305921506d8872816023e4c273e75d2419fb89b24da97b4fe7bce14170d671" },
    @{ n = "config.json";    b = 2370;      sha = "" },
    @{ n = "tokenizer.json"; b = 2203239;   sha = "" },
    @{ n = "vocabulary.txt"; b = 459861;    sha = "" }
)
$i = 0
foreach ($a in $archivos) {
    $i++
    $ruta = "$dest\$($a.n)"
    if ((Test-Path $ruta) -and ((Get-Item $ruta).Length -eq $a.b)) {
        Write-Host "[3/4] ($i/4) $($a.n) ya esta (tamano OK), lo salto."
        continue
    }
    Write-Host "[3/4] ($i/4) Bajando $($a.n)..."
    Invoke-WebRequest -Uri "$BASE/$($a.n)" -OutFile $ruta
    $largo = (Get-Item $ruta).Length
    if ($largo -ne $a.b) { Remove-Item $ruta; throw "$($a.n): tamano $largo != $($a.b). Descarga corrupta, reintenta." }
    if ($a.sha) {
        $hash = (Get-FileHash $ruta -Algorithm SHA256).Hash.ToLower()
        if ($hash -ne $a.sha) { Remove-Item $ruta; throw "$($a.n): SHA-256 NO coincide. Descarga corrupta o alterada, reintenta." }
        Write-Host "       SHA-256 verificado OK" -ForegroundColor Green
    }
}

# --- 4) Prueba de arranque ----------------------------------------------
Write-Host "[4/4] Probando que el modelo carga..."
# OJO: "$prueba" entre comillas. Un comando sin stdout devuelve @() y
# '@() -notmatch OK' es un array vacio = falsy: el throw JAMAS saltaba
# y el instalador cantaba LISTO con la prueba rota (bug real 2026-11-15).
$prueba = (& "$raiz\venv\Scripts\python.exe" -c "from faster_whisper import WhisperModel; m=WhisperModel(r'$dest', device='cpu', compute_type='int8'); print('OK')" 2>&1) | Out-String
if ("$prueba" -notmatch "OK") { throw "El modelo no cargo (dijo: $prueba). Borra voz\venv y voz\modelos y reinstala." }

Write-Host ""
Write-Host "=== LISTO. Para encender el oido: ===" -ForegroundColor Green
Write-Host "  cd voz"
Write-Host "  venv\Scripts\python.exe servidor_voz.py"
Write-Host "Dejalo abierto y en Marionett escribe:  activa la voz"
Write-Host "Luego di:  Marionett, que hora es"
