# v1.31 — OPCIONAL: ya NO hace falta ejecutar esto.
# Gradle baja el motor de la voz de Daniela SOLO durante el Sync de Android
# Studio (ver settings.gradle.kts) y lo verifica byte a byte.
# Este guion queda únicamente como plan B si quieres bajar el AAR a mano
# (p. ej., para preparar el proyecto sin internet en otra máquina).

$carpeta = Join-Path $PSScriptRoot 'repo-local\com\k2fsa\sherpa\onnx\sherpa-onnx\1.12.40'
$destino = Join-Path $carpeta 'sherpa-onnx-1.12.40.aar'
$url     = 'https://github.com/k2-fsa/sherpa-onnx/releases/download/v1.12.40/sherpa-onnx-1.12.40.aar'
$shaBien = 'a7699d6a2e638a38791b2459cb0099c7577e6e5fca6b8ae916742c872a618b82'

if (-not (Test-Path (Join-Path $carpeta 'sherpa-onnx-1.12.40.pom'))) {
    Write-Error 'No encuentro repo-local\...\sherpa-onnx-1.12.40.pom — ¿ejecutaste este guion desde la carpeta descomprimida del proyecto?'
    exit 1
}

if (Test-Path $destino) {
    $sha = (Get-FileHash -Algorithm SHA256 $destino).Hash.ToLower()
    if ($sha -eq $shaBien) { Write-Host 'Ya estaba bajado y VERIFICADO. Nada que hacer.'; exit 0 }
    Write-Host 'Habia un archivo corrupto: lo bajo de nuevo...'
    Remove-Item $destino
}

Write-Host 'Bajando sherpa-onnx 1.12.40 oficial (~56 MB)...'
Invoke-WebRequest -Uri $url -OutFile $destino

$sha = (Get-FileHash -Algorithm SHA256 $destino).Hash.ToLower()
if ($sha -ne $shaBien) {
    Remove-Item $destino
    Write-Error "La descarga llego corrupta (hash $sha). Ejecuta este guion otra vez."
    exit 1
}
Write-Host "LISTO y VERIFICADO byte a byte: $destino"
Write-Host 'Ahora si: abre el proyecto en Android Studio, dale a "Sync" y compila como siempre.'
