#!/bin/sh
# P18-C3A: live benchmark of every graph, one isolated window per workspace (opened, measured, closed by its shortcut).
T=/c/dev/p13/p18-edge-audit/docs/p18/tools
SHOTS=${SHOTS:?set SHOTS to the screenshot folder}
OUT=${OUT:-/c/dev/p13/p18c3-live}
S=C:/dev/p13/p18c3-review/user-data/User/settings.json
run() { # name workspace file depth
  ws=$(basename "$2")
  powershell -ExecutionPolicy Bypass -File "$T/c3-launch.ps1" -Workspace "$2" >/dev/null
  sleep 14
  WS_TITLE=$ws CDP_PORT=9353 FILE=$3 DEPTH=$4 NAME=$1 SETTINGS=$S timeout 1500 node $T/c3-live.mjs $OUT/$1.json $SHOTS 2>&1 | tail -10
  echo "## $1 EXIT $?"
  WS_TITLE=$ws node $T/c3-close.mjs 9353
  sleep 4
}
for c in "$@"; do
  case $c in
    anchor) run anchor-fixture C:/dev/p13/p18-edge-audit/docs/p18/fixtures/anchor-fixture src/shapes.ts 2 ;;
    demo-d2) run demo-d2 C:/dev/p13/p18-edge-audit/docs/demo-workspace src/app/checkout.ts 2 ;;
    demo-d1) run demo-d1 C:/dev/p13/p18-edge-audit/docs/demo-workspace src/app/checkout.ts 1 ;;
    hono) run hono-context C:/dev/p11/projects/hono src/context.ts 2 ;;
    query) run query-client C:/dev/p11/projects/query/packages/query-core src/queryClient.ts 2 ;;
    s650) run synthetic-650 C:/dev/p13/p18-data/fixture-650 src/main.ts 3 ;;
    vite) run vite-server C:/dev/p11/projects/vite/packages/vite src/node/server/index.ts 2 ;;
    typeorm) run typeorm-entity-manager C:/dev/p11/projects/typeorm/packages/typeorm src/entity-manager/EntityManager.ts 1 ;;
    excalidraw) run excalidraw-scene C:/dev/p11/projects/excalidraw/packages/element src/Scene.ts 2 ;;
  esac
done
