# Builds the "publish" folder: only the files needed to run the app on a phone (GitHub Pages etc.)
$Root = Split-Path -Parent $PSScriptRoot
$Out = Join-Path $Root 'publish'
if (Test-Path $Out) { Remove-Item $Out -Recurse -Force }
New-Item -ItemType Directory -Path $Out | Out-Null
foreach ($f in 'index.html', 'manifest.webmanifest', 'sw.js', 'tests.html') { Copy-Item (Join-Path $Root $f) $Out }
foreach ($d in 'css', 'js', 'icons') { Copy-Item (Join-Path $Root $d) (Join-Path $Out $d) -Recurse }
$n = (Get-ChildItem $Out -Recurse -File).Count
Write-Host "公開用フォルダを作成しました（$n ファイル）: $Out"
Write-Host "この publish フォルダの中身をすべて GitHub にアップロードしてください（手順は docs/OPERATIONS.md）。"
Start-Process explorer.exe $Out