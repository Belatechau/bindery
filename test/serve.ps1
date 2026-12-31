# Tiny static server for local use: powershell -ExecutionPolicy Bypass -File test\serve.ps1
param([int]$Port = 8123)
$root = (Resolve-Path "$PSScriptRoot\..").Path
$types = @{ '.html'='text/html; charset=utf-8'; '.js'='text/javascript; charset=utf-8'; '.css'='text/css; charset=utf-8'; '.svg'='image/svg+xml' }
$l = New-Object System.Net.HttpListener; $l.Prefixes.Add("http://localhost:$Port/"); $l.Start()
Write-Host "Bindery: http://localhost:$Port/docs/"
$held = @()
while ($l.IsListening) {
  $c = $l.GetContext()
  $p = [Uri]::UnescapeDataString($c.Request.Url.AbsolutePath); if ($p.EndsWith('/')) { $p += 'index.html' }
  if ($p -eq '/test/hang') { $held += ,$c; continue } # left unanswered so headless Chrome waits for the test
  $f = [IO.Path]::GetFullPath((Join-Path $root $p.TrimStart('/')))
  if ($f.StartsWith($root + '\') -and (Test-Path $f -PathType Leaf)) {
    $b = [IO.File]::ReadAllBytes($f); $t = $types[[IO.Path]::GetExtension($f)]; if ($t) { $c.Response.ContentType = $t }
    $c.Response.OutputStream.Write($b, 0, $b.Length)
  } else { $c.Response.StatusCode = 404 }
  $c.Response.Close()
}
