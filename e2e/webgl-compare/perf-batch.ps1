$ErrorActionPreference = "Continue"
cd C:\dev\p13\p16-webgl
$env:VSCODE_EXE = "$env:LOCALAPPDATA\Programs\Microsoft VS Code\Code.exe"
$env:PLAYWRIGHT_CORE = "C:\dev\p13\review-workbench\node_modules\playwright-core"
$env:MODE = "perf"
$env:PAN_MS = "5000"
$env:WIDE = "1"
$sets = @(
  @{ name = "A-hono-d2"; ws = "C:\dev\p11\projects\hono"; file = "src/helper/cookie/index.ts"; depth = "2"; expand = "0"; warm = "1"; cycles = "3" },
  @{ name = "B-650-d3"; ws = "650"; file = "src/main.ts"; depth = "3"; expand = "1"; warm = "1"; cycles = "2" },
  @{ name = "C-vite-d1"; ws = "C:\dev\p11\projects\vite"; file = "packages/vite/src/node/server/index.ts"; depth = "1"; expand = "0"; warm = "1"; cycles = "2" },
  @{ name = "DE-vite-d2"; ws = "C:\dev\p11\projects\vite"; file = "packages/vite/src/node/server/index.ts"; depth = "2"; expand = "1"; warm = "0"; cycles = "0" }
)
$only = $env:P16_SETS
$renderers = if ($env:P16_RENDERERS) { $env:P16_RENDERERS.Split(",") } else { @("reactflow", "webgl") }
if ($only) {
  $sets = foreach ($name in $only.Split(",")) { $sets | Where-Object { $_.name -eq $name } }
}
$perfRoot = if ($env:P16_PERF_ROOT) { $env:P16_PERF_ROOT } else { "C:\dev\p13\p16-data\perf" }
foreach ($s in $sets) {
  if ($only -and -not ($only.Split(",") -contains $s.name)) { continue }
  $repetitions = if ($env:P16_REPS) { $env:P16_REPS.Split(",") } else { 1..3 }
  foreach ($rep in $repetitions) {
    foreach ($r in $renderers) {
      foreach ($k in "FIXTURE","WORKSPACE","EXPAND_ALL","WARM","CYCLES") { Remove-Item "env:$k" -ErrorAction SilentlyContinue }
      if ($s.ws -eq "650") { $env:FIXTURE = "650" } else { $env:WORKSPACE = $s.ws }
      $env:FILE = $s.file; $env:DEPTH = $s.depth; $env:RENDERER = $r
      if ($s.expand -eq "1" -and $env:P16_SKIP_EXPAND -ne "1") { $env:EXPAND_ALL = "1" }
      $env:WARM = if ($null -ne $env:P16_WARM) { $env:P16_WARM } else { $s.warm }
      $env:CYCLES = if ($null -ne $env:P16_CYCLES) { $env:P16_CYCLES } else { $s.cycles }
      $out = Join-Path $perfRoot "$($s.name)-$r-$rep"
      if (Get-Process Code -ErrorAction SilentlyContinue) {
        throw "A VS Code session is already running before $out"
      }
      "##### $($s.name) $r rep $rep  $(Get-Date -Format HH:mm:ss)"
      $runLog = "$out.log"
      New-Item -ItemType Directory -Path $perfRoot -Force | Out-Null
      node e2e\webgl-compare\run.mjs $out *> $runLog
      $runExit = $LASTEXITCODE
      Get-Content $runLog -Tail 5
      "exit=$runExit"
      Start-Sleep -Seconds 8
    }
  }
}
"PERF BATCH DONE $(Get-Date -Format HH:mm:ss)"
