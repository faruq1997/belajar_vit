# Prepares the sample photos listed in public/samples/credits.json:
#   tmp/src/<id>.jpg         900x900 download from Lorem Picsum (Unsplash)
#   public/samples/<id>.jpg  448x448, shown on the board
#   public/samples/t-<id>.jpg 128x128, used by the picker
#   tmp/raw/<id>.rgb         224x224 raw RGB, used by scripts/verify.mjs
param([string]$Root = (Split-Path -Parent $PSScriptRoot))
Add-Type -AssemblyName System.Drawing

$samples = Get-Content (Join-Path $Root 'public/samples/credits.json') -Raw | ConvertFrom-Json
$srcDir = Join-Path $Root 'tmp/src'
$rawDir = Join-Path $Root 'tmp/raw'
$outDir = Join-Path $Root 'public/samples'
New-Item -ItemType Directory -Force -Path $srcDir, $rawDir, $outDir | Out-Null

function Save-Square($bitmap, [int]$size) {
  $side = [Math]::Min($bitmap.Width, $bitmap.Height)
  $sx = [int](($bitmap.Width - $side) / 2)
  $sy = [int](($bitmap.Height - $side) / 2)
  $out = New-Object System.Drawing.Bitmap $size, $size
  $g = [System.Drawing.Graphics]::FromImage($out)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $dest = New-Object System.Drawing.Rectangle 0, 0, $size, $size
  $src = New-Object System.Drawing.Rectangle $sx, $sy, $side, $side
  $g.DrawImage($bitmap, $dest, $src, [System.Drawing.GraphicsUnit]::Pixel)
  $g.Dispose()
  return $out
}

function Save-Jpeg($bitmap, [string]$path, [int]$quality) {
  $codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() |
    Where-Object { $_.MimeType -eq 'image/jpeg' }
  $params = New-Object System.Drawing.Imaging.EncoderParameters 1
  $params.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter(
    [System.Drawing.Imaging.Encoder]::Quality, [int64]$quality)
  $bitmap.Save($path, $codec, $params)
}

foreach ($s in $samples) {
  $jpg = Join-Path $srcDir "$($s.id).jpg"
  if (-not (Test-Path $jpg)) {
    Invoke-WebRequest -Uri "https://picsum.photos/id/$($s.picsumId)/900/900" -OutFile $jpg -TimeoutSec 60
  }
  $original = [System.Drawing.Bitmap]::FromFile($jpg)

  $display = Save-Square $original 448
  Save-Jpeg $display (Join-Path $outDir "$($s.id).jpg") 86
  $display.Dispose()

  $thumb = Save-Square $original 128
  Save-Jpeg $thumb (Join-Path $outDir "t-$($s.id).jpg") 84
  $thumb.Dispose()

  # Raw 224 RGB for the Node verification run, in ImageData channel order.
  $small = Save-Square $original 224
  $bytes = New-Object byte[] (224 * 224 * 3)
  $i = 0
  for ($y = 0; $y -lt 224; $y++) {
    for ($x = 0; $x -lt 224; $x++) {
      $c = $small.GetPixel($x, $y)
      $bytes[$i++] = $c.R; $bytes[$i++] = $c.G; $bytes[$i++] = $c.B
    }
  }
  [IO.File]::WriteAllBytes((Join-Path $rawDir "$($s.id).rgb"), $bytes)
  $small.Dispose()
  $original.Dispose()
  Write-Output "$($s.id): ok"
}
