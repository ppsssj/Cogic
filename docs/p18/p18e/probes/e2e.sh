#!/bin/bash
# usage: e2e.sh <label>  (runs from the current build of the worktree)
cd /c/dev/p13/p18-edge-audit
export VSCODE_EXE="$LOCALAPPDATA/Programs/Microsoft VS Code/Code.exe" PLAYWRIGHT_CORE=C:/dev/p13/review-workbench/node_modules/playwright-core
L=$1; OUTD=/c/dev/p13/p18e/e2e-$L; mkdir -p $OUTD
run() { # suite routing sz renderer
  for w in $(seq 1 90); do f=$(powershell -NoProfile -Command "[math]::Round((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory/1024)" | tr -dc 0-9); [ "$f" -ge 2250 ] && break; sleep 10; done
  echo "free before: $f MiB"
  echo "### $1 $2 semanticZoom=$3 renderer=$4"
  R=""; [ "$4" = reactflow ] && R=",\"cogic.experimental.renderer\":\"reactflow\""
  COGIC_E2E_SETTINGS="{\"cogic.experimental.edgeRouting\":\"$2\",\"cogic.experimental.semanticZoom\":$3$R}" timeout 1500 node e2e/$1/run.mjs $OUTD/$1-$2-$3-$4 2>&1 | grep -E "^FAIL|checks passed|preflight|Error" | tail -8
  echo "### EXIT $1 $2 $?"
}
# the suites read React Flow's DOM (they predate WebGL as default): React Flow renderer, as in P18-C3 / P18-D
for a in ${SUITES:-export-viewport:canonical:true export-viewport:refined:true trace-steps:canonical:true aggregate-inspector:canonical:false focus-context:canonical:false trace-exit:canonical:false}; do
  IFS=: read s m z <<< "$a"; run $s $m $z reactflow
done
echo "## E2E DONE"
