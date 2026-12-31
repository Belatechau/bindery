# Lets the Bindery page use Claude Code on this computer, with the Claude account it is signed in to.
# Listens on this computer only, answers only the pages listed below, and runs Claude with no tools,
# so it can write text but cannot touch files or run anything.
param([int]$Port = 8765, [switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
$site = 'https://belatechau.github.io'
$allowed = @($site, 'http://localhost:8123')
$utf8 = New-Object System.Text.UTF8Encoding($false)
[Console]::InputEncoding = $utf8

$claude = (Get-Command claude.exe -ErrorAction SilentlyContinue | Select-Object -First 1).Source
if (-not $claude) { $claude = Join-Path $env:USERPROFILE '.local\bin\claude.exe' }
if (-not (Test-Path $claude)) { Write-Host 'Claude Code was not found. Install it from https://claude.com/claude-code, sign in, then start this again.'; exit 1 }
$work = Join-Path $env:LOCALAPPDATA 'Bindery'   # an empty folder, so no project files or instructions are picked up
New-Item -ItemType Directory -Force $work | Out-Null

function Format-Arg([string]$s) { '"' + ($s -replace '(\\*)"', '$1$1\"' -replace '(\\+)$', '$1$1') + '"' }
function Start-Claude([string[]]$list) {
  $i = New-Object System.Diagnostics.ProcessStartInfo $claude, (($list | ForEach-Object { Format-Arg $_ }) -join ' ')
  $i.UseShellExecute = $false; $i.CreateNoWindow = $true; $i.WorkingDirectory = $work
  $i.RedirectStandardInput = $true; $i.RedirectStandardOutput = $true; $i.RedirectStandardError = $true
  $i.StandardOutputEncoding = $utf8; $i.StandardErrorEncoding = $utf8
  [System.Diagnostics.Process]::Start($i)
}
function Send-Text($res, [int]$code, [string]$text) {
  $b = $utf8.GetBytes($text); $res.StatusCode = $code; $res.OutputStream.Write($b, 0, $b.Length); $res.Close()
}

function Invoke-Ask($req, $res) {
  $model = $req.QueryString['model']; $effort = $req.QueryString['effort']
  if ($model -notmatch '^claude-[a-z0-9-]{1,40}$' -or $effort -notmatch '^(low|medium|high)$') { Send-Text $res 400 'bad request'; return }
  if ($req.ContentLength64 -gt 4MB) { Send-Text $res 413 'too large'; return }
  # The first line is the answer's JSON schema, or blank. The rest is the prompt.
  $body = (New-Object System.IO.StreamReader($req.InputStream, $utf8)).ReadToEnd()
  $cut = $body.IndexOf("`n"); $schema = $body.Substring(0, $cut).Trim(); $prompt = $utf8.GetBytes($body.Substring($cut + 1))
  $list = @('-p', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--tools', '', '--safe-mode', '--strict-mcp-config', '--setting-sources', '', '--disable-slash-commands', '--no-session-persistence', '--system-prompt', 'You help a novelist write a book. Follow the instructions in the message exactly.', '--model', $model, '--effort', $effort)
  if ($schema) { $list += @('--json-schema', $schema) }
  $p = Start-Claude $list
  try {
    $err = $p.StandardError.ReadToEndAsync()
    $in = $p.StandardInput.BaseStream; $in.Write($prompt, 0, $prompt.Length); $in.Close()
    $res.ContentType = 'application/x-ndjson; charset=utf-8'; $res.SendChunked = $true
    $line = $p.StandardOutput.ReadLineAsync()
    while ($true) {
      # A blank line each second while Claude thinks. The write fails once the page has gone or pressed Stop.
      if (-not $line.Wait(1000)) { $res.OutputStream.WriteByte(10); $res.OutputStream.Flush(); continue }
      if ($null -eq $line.Result) { break }
      $b = $utf8.GetBytes($line.Result + "`n"); $res.OutputStream.Write($b, 0, $b.Length); $res.OutputStream.Flush()
      $line = $p.StandardOutput.ReadLineAsync()
    }
    $p.WaitForExit()
    if ($p.ExitCode) { Write-Host "  Claude Code stopped with an error: $($err.Result)" }
    $res.Close()
  } finally { if (-not $p.HasExited) { $p.Kill(); Write-Host '  Stopped.' } }
}

$l = New-Object System.Net.HttpListener; $l.Prefixes.Add("http://localhost:$Port/")
try { $l.Start() } catch { Write-Host "Port $Port is in use. The Bindery helper may already be running in another window."; exit 1 }
Write-Host "Bindery helper is running. Keep this window open while you write, and close it when you're done."
if (-not $NoBrowser) { Start-Process "$site/bindery/" }
while ($l.IsListening) {
  $wait = $l.GetContextAsync(); while (-not $wait.Wait(500)) { }   # short waits keep Ctrl+C working
  $c = $wait.Result; $req = $c.Request; $res = $c.Response
  try {
    $origin = $req.Headers['Origin']
    if ($allowed -cnotcontains $origin) { Send-Text $res 403 'not allowed'; continue }
    $res.Headers.Add('Access-Control-Allow-Origin', $origin); $res.Headers.Add('Vary', 'Origin')
    $res.Headers.Add('Access-Control-Allow-Private-Network', 'true'); $res.Headers.Add('Access-Control-Allow-Methods', 'GET, POST')
    $route = "$($req.HttpMethod) $($req.Url.AbsolutePath)"
    if ($req.HttpMethod -eq 'OPTIONS') { Send-Text $res 204 '' }
    elseif ($route -eq 'GET /status') {
      $p = Start-Claude @('auth', 'status'); $p.StandardInput.Close(); $e = $p.StandardError.ReadToEndAsync(); $o = $p.StandardOutput.ReadToEnd(); $p.WaitForExit()
      Send-Text $res 200 $(if ($o -match '"loggedIn":\s*true') { 'ready' } else { 'signed-out' })
    }
    elseif ($route -eq 'POST /ask') { Write-Host "$(Get-Date -Format t)  Asking Claude"; Invoke-Ask $req $res }
    else { Send-Text $res 404 'not found' }
  } catch { try { $res.Abort() } catch { } }
}
