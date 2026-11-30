# P16-E: run the verification sessions one at a time. Before each launch, wait (up to 10 min) for 1,900 MiB free;
# run.mjs keeps its own 1,400 MiB preflight and 500 MiB abort. A session stopped by the guard is retried at most
# twice, then recorded as unverified. User processes are never touched.
#   $env:P16E_ONLY = "name1,name2"  to run a subset.
$ErrorActionPreference = "Continue"
cd C:\dev\p13\p16-webgl
$env:VSCODE_EXE = "$env:LOCALAPPDATA\Programs\Microsoft VS Code\Code.exe"
$env:PLAYWRIGHT_CORE = "C:\dev\p13\review-workbench\node_modules\playwright-core"
$root = "C:\dev\p13\p16-data\p16e\queue"
New-Item -ItemType Directory -Path $root -Force | Out-Null
$small = @{ WORKSPACE = "C:\dev\p13\p15rc-data\default-runtime1\workspace"; FILE = "src/server.js"; DEPTH = "0" }
$hono = @{ WORKSPACE = "C:\dev\p11\projects\hono"; FILE = "src/helper/cookie/index.ts"; DEPTH = "2" }
$vite1 = @{ WORKSPACE = "C:\dev\p11\projects\vite"; FILE = "packages/vite/src/node/server/index.ts"; DEPTH = "1" }
$vite2 = @{ WORKSPACE = "C:\dev\p11\projects\vite"; FILE = "packages/vite/src/node/server/index.ts"; DEPTH = "2" }
$vsix = "C:\dev\p13\p16-data\p16e\cogic-p16e.vsix"
function S($name, $target, $vars) { $h = @{ name = $name }; foreach ($k in $target.Keys) { $h[$k] = $target[$k] }; foreach ($k in $vars.Keys) { $h[$k] = $vars[$k] }; $h }
$sessions = @(
  (S "lifecycle-small" $small @{ MODE = "lifecycle"; RENDERER = "webgl" }),
  (S "product-small" $small @{ MODE = "product"; RENDERER = "webgl"; SELECT = "compute()" }),
  (S "vsix-csp-small" $small @{ MODE = "csp"; RENDERER = "reactflow"; FAULT = "eval-probe"; VSIX = $vsix }),
  (S "switch-hono" $hono @{ MODE = "switch"; RENDERER = "reactflow"; SELECT = "getCookie()" }),
  (S "interaction-hono" $hono @{ MODE = "interaction"; RENDERER = "webgl" }),
  (S "product-hono" $hono @{ MODE = "product"; RENDERER = "webgl" }),
  (S "lifecycle-hono" $hono @{ MODE = "lifecycle"; RENDERER = "webgl" }),
  (S "runtime-small" @{ WORKSPACE = "C:\dev\p13\p15rc-data\default-runtime1\workspace"; FILE = "src/server.js"; DEPTH = "0" } @{ MODE = "runtime"; RENDERER = "webgl" }),
  (S "vsix-csp-hono" $hono @{ MODE = "csp"; RENDERER = "reactflow"; VSIX = $vsix }),
  (S "perf-hono-webgl-1" $hono @{ MODE = "perf"; RENDERER = "webgl"; PAN_MS = "5000"; WIDE = "1"; CYCLES = "2"; WARM = "0" }),
  (S "perf-hono-reactflow-1" $hono @{ MODE = "perf"; RENDERER = "reactflow"; PAN_MS = "5000"; WIDE = "1"; CYCLES = "2"; WARM = "0" }),
  (S "perf-hono-webgl-2" $hono @{ MODE = "perf"; RENDERER = "webgl"; PAN_MS = "5000"; WIDE = "1"; CYCLES = "2"; WARM = "0" }),
  (S "perf-hono-reactflow-2" $hono @{ MODE = "perf"; RENDERER = "reactflow"; PAN_MS = "5000"; WIDE = "1"; CYCLES = "2"; WARM = "0" }),
  (S "perf-hono-webgl-3" $hono @{ MODE = "perf"; RENDERER = "webgl"; PAN_MS = "5000"; WIDE = "1"; CYCLES = "2"; WARM = "0" }),
  (S "perf-hono-reactflow-3" $hono @{ MODE = "perf"; RENDERER = "reactflow"; PAN_MS = "5000"; WIDE = "1"; CYCLES = "2"; WARM = "0" }),
  (S "perf-vite1-webgl-1" $vite1 @{ MODE = "perf"; RENDERER = "webgl"; PAN_MS = "5000"; WIDE = "1"; CYCLES = "0"; WARM = "0" }),
  (S "perf-vite1-webgl-2" $vite1 @{ MODE = "perf"; RENDERER = "webgl"; PAN_MS = "5000"; WIDE = "1"; CYCLES = "0"; WARM = "0" }),
  (S "perf-vite1-webgl-3" $vite1 @{ MODE = "perf"; RENDERER = "webgl"; PAN_MS = "5000"; WIDE = "1"; CYCLES = "0"; WARM = "0" }),
  (S "smoke-vite2-webgl" $vite2 @{ MODE = "perf"; RENDERER = "webgl"; PAN_MS = "3000"; WIDE = "1"; CYCLES = "0"; WARM = "0" })
)
$only = if ($env:P16E_ONLY) { $env:P16E_ONLY.Split(",") } else { $null }
$keys = @("MODE", "RENDERER", "WORKSPACE", "FILE", "DEPTH", "SELECT", "FAULT", "VSIX", "PAN_MS", "WIDE", "CYCLES", "WARM", "FIXTURE", "EXPAND_ALL")
foreach ($s in $sessions) {
  if ($only -and -not ($only -contains $s.name)) { continue }
  for ($attempt = 1; $attempt -le 3; $attempt++) {
    if (Get-Process Code -ErrorAction SilentlyContinue) { "VS Code already running; skipping $($s.name)"; break }
    for ($i = 0; $i -lt 60; $i++) {
      $free = [math]::Round((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory / 1024)
      if ($free -ge 1900) { break }
      Start-Sleep -Seconds 10
    }
    foreach ($k in $keys) { Remove-Item "env:$k" -ErrorAction SilentlyContinue }
    foreach ($k in $s.Keys) { if ($k -ne "name") { Set-Item "env:$k" $s[$k] } }
    $out = Join-Path $root "$($s.name)-a$attempt"
    "##### $($s.name) attempt $attempt free=$free $(Get-Date -Format HH:mm:ss)"
    node e2e\webgl-compare\run.mjs $out *> "$out.log"
    $code = $LASTEXITCODE
    $guard = [bool](Get-Content "$out.log" | Select-String "memory guard|preflight")
    "exit=$code guard=$guard"
    Get-Content "$out.log" | Select-String '\{"ok"|ERROR' | ForEach-Object { $_.Line.Substring(0, [Math]::Min(260, $_.Line.Length)) }
    Start-Sleep -Seconds 20
    if (-not $guard) { break }
  }
}
"QUEUE DONE $(Get-Date -Format HH:mm:ss)"
