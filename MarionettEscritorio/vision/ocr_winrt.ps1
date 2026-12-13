# OCR nativo de Windows (WinRT) para los ojos de Marionett.
# Lee el texto REAL de la pantalla — cero descargas, todo local.
# Uso:  powershell -File ocr_winrt.ps1 -Ruta captura.png
# Salida: una linea por renglon detectado:  texto <TAB> x <TAB> y <TAB> ancho <TAB> alto
param([Parameter(Mandatory=$true)][string]$Ruta)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false

Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTaskGenerico = ([System.WindowsRuntimeSystemExtensions].GetMethods() |
    Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and
                   $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]

function Esperar($tarea, $tipo) {
    $asTask = $asTaskGenerico.MakeGenericMethod($tipo)
    $neta = $asTask.Invoke($null, @($tarea))
    $neta.Wait(-1) | Out-Null
    $neta.Result
}

[Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime] | Out-Null
[Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime] | Out-Null
[Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType = WindowsRuntime] | Out-Null

$archivo = Esperar ([Windows.Storage.StorageFile]::GetFileFromPathAsync((Resolve-Path $Ruta).Path)) ([Windows.Storage.StorageFile])
$flujo = Esperar ($archivo.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
$decodificador = Esperar ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($flujo)) ([Windows.Graphics.Imaging.BitmapDecoder])
$mapa = Esperar ($decodificador.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])

$motor = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
if ($null -eq $motor) { $motor = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage((New-Object Windows.Globalization.Language "en-US")) }
if ($null -eq $motor) { exit 2 }

$resultado = Esperar ($motor.RecognizeAsync($mapa)) ([Windows.Media.Ocr.OcrResult])

foreach ($linea in $resultado.Lines) {
    $x1 = [double]::MaxValue; $y1 = [double]::MaxValue; $x2 = 0.0; $y2 = 0.0
    foreach ($palabra in $linea.Words) {
        $r = $palabra.BoundingRect
        if ($r.X -lt $x1) { $x1 = $r.X }
        if ($r.Y -lt $y1) { $y1 = $r.Y }
        if (($r.X + $r.Width) -gt $x2) { $x2 = $r.X + $r.Width }
        if (($r.Y + $r.Height) -gt $y2) { $y2 = $r.Y + $r.Height }
    }
    $texto = ($linea.Text -replace "`t", " ").Trim()
    if ($texto.Length -gt 0) {
        Write-Output ($texto + "`t" + [int]$x1 + "`t" + [int]$y1 + "`t" + [int]($x2 - $x1) + "`t" + [int]($y2 - $y1))
    }
}
