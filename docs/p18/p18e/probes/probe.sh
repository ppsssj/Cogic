# run one probe: probe.sh <name> <workspace> <file> <depth> <mode> <view> <zoom> <probes> [shot]
T=/c/dev/p13/p18-edge-audit/docs/p18/tools
S=C:/dev/p13/p18c3-review/user-data/User/settings.json
ws=$(basename "$2")
powershell -ExecutionPolicy Bypass -File "$T/c3-launch.ps1" -Workspace "$2" >/dev/null
sleep 14
WS_TITLE=$ws CDP_PORT=9353 FILE=$3 DEPTH=$4 MODE=$5 VIEW=$6 ZOOM=$7 PROBES=$8 SHOT=$9 SETTINGS=$S timeout 1800 node $T/p18e-probe.mjs /c/dev/p13/p18e/out-$1.json > /c/dev/p13/p18e/log-$1.txt 2>&1; tail -8 /c/dev/p13/p18e/log-$1.txt
echo "## $1 EXIT $?"
WS_TITLE=$ws node $T/c3-close.mjs 9353
sleep 4
