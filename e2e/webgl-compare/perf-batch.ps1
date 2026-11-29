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
foreach ($s in $sets) {
  if ($only -and -not ($only.Split(",") -contains $s.name)) { continue }
  foreach ($rep in 1..3) {
    foreach ($r in @("reactflow", "webgl")) {
      foreach ($k in "FIXTURE","WORKSPACE","EXPAND_ALL","WARM","CYCLES") { Remove-Item "env:$k" -ErrorAction SilentlyContinue }
      if ($s.ws -eq "650") { $env:FIXTURE = "650" } else { $env:WORKSPACE = $s.ws }
      $env:FILE = $s.file; $env:DEPTH = $s.depth; $env:RENDERER = $r
      if ($s.expand -eq "1") { $env:EXPAND_ALL = "1" }
      $env:WARM = $s.warm; $env:CYCLES = $s.cycles
      $out = "C:\dev\p13\p16-data\perf\$($s.name)-$r-$rep"
      "##### $($s.name) $r rep $rep  $(Get-Date -Format HH:mm:ss)"
      node e2e\webgl-compare\run.mjs $out 2>&1 | Select-Object -Last 8
      Start-Sleep -Seconds 8
    }
  }
}
"PERF BATCH DONE $(Get-Date -Format HH:mm:ss)"
