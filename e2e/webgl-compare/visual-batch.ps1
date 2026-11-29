$ErrorActionPreference = "Continue"
cd C:\dev\p13\p16-webgl
$env:VSCODE_EXE = "$env:LOCALAPPDATA\Programs\Microsoft VS Code\Code.exe"
$env:PLAYWRIGHT_CORE = "C:\dev\p13\review-workbench\node_modules\playwright-core"
$env:MODE = "visual"
function Run($name, $ws, $file, $depth, $views, $extra) {
  foreach ($k in "FIXTURE","EXPAND_ALL","SELECT","FOCUS") { Remove-Item "env:$k" -ErrorAction SilentlyContinue }
  if ($ws -eq "650") { $env:FIXTURE = "650"; Remove-Item env:WORKSPACE -ErrorAction SilentlyContinue } else { $env:WORKSPACE = $ws }
  $env:FILE = $file; $env:DEPTH = $depth; $env:VIEWS = $views
  foreach ($kv in $extra.GetEnumerator()) { Set-Item "env:$($kv.Key)" $kv.Value }
  "##### $name"
  node e2e\webgl-compare\run.mjs "C:\dev\p13\p16-data\$name" 2>&1 | Select-Object -Last 12
  python e2e\webgl-compare\diff.py "C:\dev\p13\p16-data\$name" "$env:USERPROFILE\Desktop\Cogic-WebGL-Comparison" | Out-Null
  Start-Sleep -Seconds 5
}
Run "vis-hono-d1-sel" "C:\dev\p11\projects\hono" "src/helper/cookie/index.ts" "1" "fit,in3,in6" @{ SELECT = "getCookie()"; FOCUS = "1" }
Run "vis-r4-class" "C:\dev\p13\p14e-data\c1-audit\repro\workspace" "src/r4-method-decorators.ts" "0" "fit,in4" @{}
Run "vis-650-expanded" "650" "src/main.ts" "3" "fit,in4,in8" @{ EXPAND_ALL = "1" }
"BATCH DONE"
