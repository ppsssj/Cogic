#!/bin/bash
# Run after the demo case. One isolated review window at a time; inspect each JSON and log, because probe.sh masks exit codes.
P=C:/dev/p13/p18f/probes/acc-levels.mjs
run() { H4="$5" sh /c/dev/p13/p18f/probe.sh "final-acc-$1" "$2" "$3" "$4" canonical symbol 0 "$P"; }
run hono C:/dev/p11/projects/hono src/context.ts 2 1
run query C:/dev/p11/projects/query/packages/query-core src/queryClient.ts 2 ''
run typeorm C:/dev/p11/projects/typeorm/packages/typeorm src/entity-manager/EntityManager.ts 1 ''
run vite C:/dev/p11/projects/vite/packages/vite src/node/server/index.ts 2 1
run excalidraw C:/dev/p11/projects/excalidraw/packages/element src/Scene.ts 2 ''
run synthetic C:/dev/p13/p18-data/fixture-650 src/main.ts 3 ''
