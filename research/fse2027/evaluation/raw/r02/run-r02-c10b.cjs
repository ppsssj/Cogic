// POST-HOC SUPPLEMENT (ungraded, see R02_RESULTS.md): the pre-registered C10 scenario START=entry,END=asyncLeaf has no static path
// (nothing in entry reaches asyncCase), so it observes nothing. This runs START=run,END=asyncLeaf, where a static path exists.
const fs = require("fs"), path = require("path");
const C = require("../common.cjs");
const CP = C.load("graphDebugger/callPathAnalysis.js"), OP = C.load("graphDebugger/observationProjection.js"), RO = C.load("runtime/runtimeObservation.js");
const d = JSON.parse(fs.readFileSync(path.join(__dirname, "out", "r02-results.json"), "utf8"));
const graph = JSON.parse(fs.readFileSync(path.join(__dirname, "out", "r02-graph.json"), "utf8"));
const nm = new Map(graph.nodes.map(n => [n.id, n.name])); const idOf = (x) => graph.nodes.find(n => n.name === x && /app\.js$/.test(n.file) && n.kind !== "external").id;
const r = CP.analyzeCallPaths(graph, idOf("run"), idOf("asyncLeaf"), 1);
// rebuild the async snapshot from the recorded rep0 frames
const rec = d.rep0.snaps.find(s => s.tag === "C9-async");
let id = 1000;
const frames = rec.frames.map((raw, i) => { const m = raw.match(/\((file:.*):(\d+):(\d+)\)$/) || raw.match(/at (?:async )?(file:.*):(\d+):(\d+)$/); const f = { id: ++id, name: raw, stackIndex: i, line: 0, column: 0 }; if (m) { f.filePath = m[1]; f.line = +m[2] - 1; f.column = +m[3] - 1; } return f; });
const snap = { sessionId: "r02", threadId: 1, observedAt: "t", frames, requestedFrameLimit: 50, truncated: false };
const obs = RO.buildRuntimeObservation(snap, graph);
const p = OP.projectObservation(graph, r.ok ? r.analysis.edges : [], { snapshots: [{ observation: obs }] });
const en = (i) => { const e = graph.edges.find(x => x.id === i); return e ? nm.get(e.source) + "->" + nm.get(e.target) : i; };
const res = { scenario: "C10b START=run END=asyncLeaf (post-hoc, ungraded)", scoped: r.ok ? r.analysis.edges.map(e => nm.get(e.source) + "->" + nm.get(e.target)) : [], observed: [...p.observed].map(en), staticOnly: p.staticOnly.map(en), uncertain: [...p.uncertain].map(en), async_frames_in_stack: rec.frames.filter(f => f.includes("at async")).length };
fs.writeFileSync(path.join(__dirname, "out", "r02-c10b.json"), JSON.stringify(res, null, 1)); console.log(JSON.stringify(res));
