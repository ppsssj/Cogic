#!/bin/sh
# P18-C2A2 batch: one process per (graph, family); 1800 s stop rule per process.
for g in anchor-fixture demo-d1 demo-d2 hono-context query-client synthetic-650 vite-server; do
  for f in c0 c5lite c4order c4direct wfact c6 c7; do
    if [ "$g" = "vite-server" ] && [ "$f" = "wfact" ]; then echo "## $g $f SKIPPED (time budget, pre-declared)"; continue; fi
    timeout 1800 node --max-old-space-size=3072 build/run2.mjs $g $f || echo "## $g $f EXIT $?"
  done
done
echo "## ALL DONE"
