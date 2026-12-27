#!/bin/bash
# Formal large-graph batch: fixed vs D2, 3 repetitions, alternating, one run at a time (nothing else may use the UI meanwhile).
cd /c/dev/cogic-vscode-sandbox/tools
export NOVIDEO=1 DY=60
run() { # name ws file depth policy params d2
  local name=$1 ws=$2 file=$3 depth=$4 pol=$5 prm=$6 d2=$7
  export WORKSPACE=$ws ROOT_FILE=$file ROOT_ROW=$file D2=$d2
  echo "START $name $(date +%T)" >> /tmp/perf-batch.log
  timeout 1500 node s9.mjs $pol ../recordings/b7/perf/$name "$prm" $depth > /tmp/perf-$name.out 2>&1
  echo "END $name exit $? $(date +%T)" >> /tmp/perf-batch.log
}
mkdir -p ../recordings/b7/perf
for rep in 1 2 3; do
  run p650-fixed-r$rep /c/dev/work/fixture-650 main.ts 3 fixed "" 0
  run p650-d2-r$rep    /c/dev/work/fixture-650 main.ts 3 adaptive '{"fixedGeometry":"d2"}' 1
  run hono-fixed-r$rep /c/dev/work/hono-w2 hono-base.ts 2 fixed "" 0
  run hono-d2-r$rep    /c/dev/work/hono-w2 hono-base.ts 2 adaptive '{"fixedGeometry":"d2"}' 1
done
echo ALLDONE >> /tmp/perf-batch.log
