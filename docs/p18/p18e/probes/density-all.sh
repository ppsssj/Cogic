P=C:/dev/p13/p18e/probes/density.mjs
S=/c/Users/SCH/Desktop/Cogic-Edge-System/P18-E/screenshots/after
mkdir -p $S
run() { DSHOTS=C:/Users/SCH/Desktop/Cogic-Edge-System/P18-E/screenshots/after/$1-fit sh /c/dev/p13/p18e/probe.sh dens-$1 "$2" $3 $4 canonical symbol 0 $P; }
run demo-d2 C:/dev/p13/p18-edge-audit/docs/demo-workspace src/app/checkout.ts 2
run hono-context C:/dev/p11/projects/hono src/context.ts 2
run query-client C:/dev/p11/projects/query/packages/query-core src/queryClient.ts 2
run typeorm-entity-manager C:/dev/p11/projects/typeorm/packages/typeorm src/entity-manager/EntityManager.ts 1
run vite-server C:/dev/p11/projects/vite/packages/vite src/node/server/index.ts 2
run excalidraw-scene C:/dev/p11/projects/excalidraw/packages/element src/Scene.ts 2
run synthetic-650 C:/dev/p13/p18-data/fixture-650 src/main.ts 3
echo "## DENSITY DONE"
