# Downloads the two web fonts and rewrites the Google Fonts CSS to point at
# local files, so the page loads no third-party stylesheet at runtime.
param([string]$Root = (Split-Path -Parent $PSScriptRoot))
$ProgressPreference = 'SilentlyContinue'
$ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'
$outDir = Join-Path $Root 'public/fonts'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

$href = 'https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,400;6..72,600&family=Public+Sans:wght@400;500;600&display=swap'
$css = (Invoke-WebRequest -Uri $href -UserAgent $ua -TimeoutSec 40 -UseBasicParsing).Content

$index = 0
$css = [regex]::Replace($css, 'url\((https://fonts\.gstatic\.com/[^)]+)\)', {
  param($m)
  $script:index++
  $name = "f{0:d2}.woff2" -f $script:index
  $r = Invoke-WebRequest -Uri $m.Groups[1].Value -UserAgent $ua -TimeoutSec 40 -UseBasicParsing
  [IO.File]::WriteAllBytes((Join-Path $outDir $name), $r.Content)
  "url(./$name)"
})

Set-Content -Path (Join-Path $outDir 'fonts.css') -Value $css -Encoding utf8
Write-Output "$index font files, $(Get-ChildItem $outDir -Filter *.woff2 | Measure-Object Length -Sum | Select-Object -ExpandProperty Sum) bytes"
