# P16-D paired initialization batch: P16-C webview (extracted from its VSIX) vs the current build, both renderers.
# One VS Code session at a time; run.mjs applies the existing 1,400 MiB launch / 500 MiB abort guard.
#   $env:P16D_SETS = "A-hono-d2,C-vite-d1"   $env:P16D_REPS = "1,2"   $env:P16D_ROOT = "C:\dev\p13\p16-data\p16d\init"
$ErrorActionPreference = "Continue"
cd C:\dev\p13\p16-webgl
$env:VSCODE_EXE = "$env:LOCALAPPDATA\Programs\Microsoft VS Code\Code.exe"
$env:PLAYWRIGHT_CORE = "C:\dev\p13\review-workbench\node_modules\playwright-core"
$env:MODE = "perf"; $env:PAN_MS = "5000"; $env:WIDE = "1"; $env:CYCLES = "0"; $env:WARM = "0"
Remove-Item env:FIXTURE, env:EXPAND_ALL -ErrorAction SilentlyContinue
$sets = @{
  "A-hono-d2" = @{ ws = "C:\dev\p11\projects\hono"; file = "src/helper/cookie/index.ts"; depth = "2" }
  "C-vite-d1" = @{ ws = "C:\dev\p11\projects\vite"; file = "packages/vite/src/node/server/index.ts"; depth = "1" }
  "small"     = @{ ws = "C:\dev\p13\p15rc-data\default-runtime1\workspace"; file = "src/server.js"; depth = "0" }
}
$names = if ($env:P16D_SETS) { $env:P16D_SETS.Split(",") } else { @("A-hono-d2", "C-vite-d1") }
$reps = if ($env:P16D_REPS) { $env:P16D_REPS.Split(",") } else { @("1", "2") }
$versions = if ($env:P16D_VERSIONS) { $env:P16D_VERSIONS.Split(",") } else { @("c", "d") }
$renderers = if ($env:P16D_RENDERERS) { $env:P16D_RENDERERS.Split(",") } else { @("webgl", "reactflow") }
$root = if ($env:P16D_ROOT) { $env:P16D_ROOT } else { "C:\dev\p13\p16-data\p16d\init" }
New-Item -ItemType Directory -Path $root -Force | Out-Null
foreach ($name in $names) {
  $s = $sets[$name]
  foreach ($rep in $reps) {
    foreach ($r in $renderers) {
      foreach ($v in $versions) {
        if (Get-Process Code -ErrorAction SilentlyContinue) { throw "A VS Code session is already running" }
        # Wait (up to 5 min) for the host to have room above the harness's own 1,400 MiB preflight.
        for ($i = 0; $i -lt 30; $i++) {
          $free = [math]::Round((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory / 1024)
          if ($free -ge 1800) { break }
          Start-Sleep -Seconds 10
        }
        "free=$free MiB"
        & "C:\Program Files\Git\bin\sh.exe" C:/dev/p13/p16-data/p16d/swap-media.sh $v | Out-Null
        $env:WORKSPACE = $s.ws; $env:FILE = $s.file; $env:DEPTH = $s.depth; $env:RENDERER = $r
        $out = Join-Path $root "$name-$v-$r-$rep"
        "##### $name $v $r rep $rep  $(Get-Date -Format HH:mm:ss)"
        node e2e\webgl-compare\run.mjs $out *> "$out.log"
        "exit=$LASTEXITCODE"
        Get-Content "$out.log" | Select-String "guard|ERROR" | Select-Object -First 2
        Start-Sleep -Seconds 30
      }
    }
  }
}
& "C:\Program Files\Git\bin\sh.exe" C:/dev/p13/p16-data/p16d/swap-media.sh d | Out-Null
"P16D BATCH DONE $(Get-Date -Format HH:mm:ss)"
