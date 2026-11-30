# P16-E: one guarded VS Code session per WebGL fault point (small fixture unless WORKSPACE/FILE/DEPTH are set).
$ErrorActionPreference = "Continue"
cd C:\dev\p13\p16-webgl
$env:VSCODE_EXE = "$env:LOCALAPPDATA\Programs\Microsoft VS Code\Code.exe"
$env:PLAYWRIGHT_CORE = "C:\dev\p13\review-workbench\node_modules\playwright-core"
$env:MODE = "fault"; $env:RENDERER = "webgl"
if (-not $env:WORKSPACE) { $env:WORKSPACE = "C:\dev\p13\p15rc-data\default-runtime1\workspace"; $env:FILE = "src/server.js"; $env:DEPTH = "0" }
Remove-Item env:FIXTURE, env:EXPAND_ALL, env:CYCLES, env:WARM, env:VSIX -ErrorAction SilentlyContinue
$root = if ($env:P16E_ROOT) { $env:P16E_ROOT } else { "C:\dev\p13\p16-data\p16e\faults" }
New-Item -ItemType Directory -Path $root -Force | Out-Null
$points = if ($env:P16E_FAULTS) { $env:P16E_FAULTS.Split(",") } else { @("chunk", "warm-create", "compile", "resize", "create", "scene") }
foreach ($p in $points) {
  if (Get-Process Code -ErrorAction SilentlyContinue) { throw "A VS Code session is already running" }
  $env:FAULT = $p
  $out = Join-Path $root "fault-$p-$(Get-Date -Format HHmmss)"
  "##### $p"
  node e2e\webgl-compare\run.mjs $out *> "$out.log"
  "exit=$LASTEXITCODE"
  Get-Content "$out.log" | Select-String "fault |guard|ERROR" | ForEach-Object { $_.Line.Substring(0, [Math]::Min(500, $_.Line.Length)) }
  Start-Sleep -Seconds 15
}
"FAULTS DONE"
