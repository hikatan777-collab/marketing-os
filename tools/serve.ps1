# Marketing OS local server
# - Serves the app on http://localhost:<Port>/ (localhost only)
# - /api/status : lets a second start.bat detect that Marketing OS is already running
param([string]$Root = (Split-Path -Parent $PSScriptRoot), [int]$Port = 8765, [switch]$Open)

$ErrorActionPreference = 'Stop'
$Root = [System.IO.Path]::GetFullPath($Root)
$Origin = "http://localhost:$Port"

function Send-Json($ctx, [int]$status, [string]$json) {
  $bytes = [Text.Encoding]::UTF8.GetBytes($json)
  $ctx.Response.StatusCode = $status
  $ctx.Response.ContentType = 'application/json; charset=utf-8'
  $ctx.Response.Headers.Add('Cache-Control', 'no-store')
  $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
}

$types = @{ '.html'='text/html; charset=utf-8'; '.js'='application/javascript; charset=utf-8'; '.css'='text/css; charset=utf-8'; '.json'='application/json'; '.png'='image/png'; '.svg'='image/svg+xml'; '.md'='text/plain; charset=utf-8'; '.ico'='image/x-icon'; '.webmanifest'='application/manifest+json' }
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("$Origin/")
try {
  $listener.Start()
} catch {
  # Port already in use: if it is Marketing OS itself, just open the browser (same address = same saved data)
  $running = $false
  try {
    $r = Invoke-WebRequest -UseBasicParsing "$Origin/api/status" -Headers @{ 'X-MOS' = '1' } -TimeoutSec 3
    if ($r.Content -match '"server":true') { $running = $true }
  } catch { }
  if ($running) {
    Write-Host "Marketing OS はすでに起動しています。ブラウザで開きます: $Origin/"
    if ($Open) { Start-Process "$Origin/" }
    Start-Sleep -Seconds 2
    exit 0
  }
  Write-Host ""
  Write-Host "【起動できませんでした】ポート $Port を別のアプリが使用しています。" -ForegroundColor Red
  Write-Host "  対処：PCを再起動するか、ポート $Port を使っているアプリを終了してから、もう一度 start.bat を実行してください。"
  Write-Host ("  詳細: " + $_.Exception.Message)
  exit 1
}
if ($Open) { Start-Process "$Origin/" }
Write-Host "Marketing OS: $Origin/"
Write-Host "このウィンドウを閉じるとアプリが停止します。"

while ($listener.IsListening) {
  $ctx = $listener.GetContext()
  try {
    $path = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath)
    if ($path -eq '/api/status') {
      $o = $ctx.Request.Headers['Origin']
      if (($o -and $o -ne $Origin) -or $ctx.Request.Headers['X-MOS'] -ne '1') { Send-Json $ctx 403 '{"error":"forbidden"}' }
      else { Send-Json $ctx 200 '{"server":true}' }
    } else {
      if ($path -eq '/') { $path = '/index.html' }
      $full = [System.IO.Path]::GetFullPath((Join-Path $Root $path.TrimStart('/')))
      $name = [System.IO.Path]::GetFileName($full)
      if ($full.StartsWith($Root) -and (Test-Path $full -PathType Leaf) -and -not $name.StartsWith('.')) {
        $bytes = [System.IO.File]::ReadAllBytes($full)
        $ext = [System.IO.Path]::GetExtension($full).ToLower()
        $ctx.Response.ContentType = $(if ($types.ContainsKey($ext)) { $types[$ext] } else { 'application/octet-stream' })
        $ctx.Response.Headers.Add('Cache-Control', 'no-store')
        $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
      } else { $ctx.Response.StatusCode = 404 }
    }
  } catch {
    try { $ctx.Response.StatusCode = 500 } catch { }
  }
  try { $ctx.Response.Close() } catch { }
}
