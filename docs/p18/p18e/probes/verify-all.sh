#!/bin/bash
P=C:/dev/p13/p18e/probes/interactions.mjs
D=/c/dev/p13/p18e/shots
mkdir -p $D/demo-sym $D/demo-file $D/vite-file $D/s650-folder $D/hono-file
SHOTDIR=C:/dev/p13/p18e/shots/demo-sym KEEP_INSPECTOR=1 LEVELS=folder,file REGEN=1 sh /c/dev/p13/p18e/probe.sh int-demo-sym C:/dev/p13/p18-edge-audit/docs/demo-workspace src/app/checkout.ts 2 canonical symbol 2 $P
SHOTDIR=C:/dev/p13/p18e/shots/demo-file KEEP_INSPECTOR=1 FILTER=1 sh /c/dev/p13/p18e/probe.sh int-demo-file C:/dev/p13/p18-edge-audit/docs/demo-workspace src/app/checkout.ts 2 canonical file 1 $P
SHOTDIR=C:/dev/p13/p18e/shots/hono-file KEEP_INSPECTOR=1 LEVELS=folder,symbol sh /c/dev/p13/p18e/probe.sh int-hono-file C:/dev/p11/projects/hono src/context.ts 2 canonical file 2 $P
SHOTDIR=C:/dev/p13/p18e/shots/vite-file KEEP_INSPECTOR=1 sh /c/dev/p13/p18e/probe.sh int-vite-file C:/dev/p11/projects/vite/packages/vite src/node/server/index.ts 2 canonical file 3 $P
SHOTDIR=C:/dev/p13/p18e/shots/s650-folder KEEP_INSPECTOR=1 sh /c/dev/p13/p18e/probe.sh int-s650-folder C:/dev/p13/p18-data/fixture-650 src/main.ts 3 refined folder 1 $P
echo "## INT DONE"
bash /c/dev/p13/p18e/acc-all.sh
bash /c/dev/p13/p18e/perf-all.sh p18e
echo "## VERIFY DONE"
