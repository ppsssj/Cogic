// P16-D: summarize p16d-batch.ps1 runs. Usage: node e2e/webgl-compare/p16d-report.mjs <root> [more roots]
// A run counts only when it finished (result.json has the default phase with a verified topology).
import fs from "node:fs";
import path from "node:path";

const rows = [];
for (const root of process.argv.slice(2)) {
  for (const dir of fs.readdirSync(root)) {
    const file = path.join(root, dir, "result.json");
    if (!fs.existsSync(file)) continue;
    const m = /^(.+)-(c|d)-(webgl|reactflow)-(.+)$/.exec(dir);
    if (!m) continue;
    const r = JSON.parse(fs.readFileSync(file, "utf8"));
    const run = r.runs?.[0];
    const ok = Boolean(run?.default?.topologyVerified);
    const js = (run?.boot?.resources ?? []).filter((x) => /\.js$/.test(x.name));
    const entry = js.find((x) => /^index-/.test(x.name) && x.decodedBodySize > 100_000);
    const init = run?.cold?.state?.stats?.init ?? null;
    rows.push({
      run: dir, set: m[1], version: m[2], renderer: m[3], rep: m[4], ok,
      analysisMs: round(run?.cold?.timings?.analysisMs),
      receiveToTwoFramesMs: run?.cold?.timings?.receiveToFirstFrameMs ?? null,
      webglReceiveToFirstFrameMs: run?.cold?.webglReceiveToFirstFrameMs ?? null,
      jsFiles: js.length,
      jsBytes: js.reduce((n, x) => n + x.decodedBodySize, 0),
      entryDownloadEnd: round(entry?.responseEnd),
      entryEvaluatedAt: round(run?.boot?.boot?.entryEvaluatedAt),
      entryEvalMs: entry && run?.boot?.boot ? round(run.boot.boot.entryEvaluatedAt - entry.responseEnd) : null,
      chunkLoadMs: round(run?.boot?.chunk?.loadMs),
      warm: run?.boot?.warm ? { createMs: round(run.boot.warm.createMs), compileMs: round(run.boot.warm.compileMs), adopted: run.boot.warm.adopted } : null,
      init: init ? {
        rendererMs: round(init.rendererMs), setupMs: round(init.setupMs),
        sceneBuildMs: round(init.firstSetData?.totalMs), firstFrameMs: round(init.firstFrame?.totalMs),
        firstRenderMs: round(init.firstFrame?.renderMs), atlasPaints: init.firstFrame?.atlasPaints, atlasRes: init.firstFrame?.atlasResolution,
      } : null,
      coldMem: run?.cold?.mem ? { renderer: run.cold.mem.renderersMB, gpu: run.cold.mem.gpuMB, heap: run.cold.mem.heapMB } : null,
      afterInputMem: run?.default?.memAfter ? { renderer: run.default.memAfter.renderersMB, gpu: run.default.memAfter.gpuMB, heap: run.default.memAfter.heapMB } : null,
      fps: run?.default ? { idle: run.default.idle?.fps, pan: run.default.pan?.fps, zoomedPan: run.default.panZoomed?.fps, wheel: run.default.wheel?.fps } : null,
      p95: run?.default ? { pan: run.default.pan?.p95, zoomedPan: run.default.panZoomed?.p95, wheel: run.default.wheel?.p95 } : null,
      longTasks: run?.default ? (run.default.pan?.longTasks ?? 0) + (run.default.panZoomed?.longTasks ?? 0) + (run.default.wheel?.longTasks ?? 0) : null,
      minFreeMiB: run?.minFreeMiB ?? null,
    });
  }
}
function round(v) {
  return typeof v === "number" ? Math.round(v * 10) / 10 : null;
}
console.log(JSON.stringify(rows, null, 1));
