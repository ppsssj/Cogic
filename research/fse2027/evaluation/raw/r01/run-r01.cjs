// R01 harness (protocol: ../../R01_TASK_COMPARISON_PROTOCOL.md). Script-based; NO UI driven; NOT a user study.
// V = TypeScript language-service operations that back VS Code's built-in navigation (called as an API).
// C = v0.2.0 analyzer GraphPayload + analyzeCallPaths (the data the Cogic webview renders).
const fs = require("fs"), path = require("path");
const C = require("../common.cjs");
const ts = require(path.join(process.env.EVAL_NODE_MODULES, "typescript"));
const CP = C.load("graphDebugger/callPathAnalysis.js"), SP = C.load("shared/semanticProjection.js");
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
const HONO = "<HONO>", DEMO = "<REPO>/docs/demo-workspace";
const norm = (p) => p.replace(/\\/g, "/");

function makeLS(root) {
  const cfgPath = ts.findConfigFile(root, ts.sys.fileExists, "tsconfig.json");
  const cfg = ts.getParsedCommandLineOfConfigFile(cfgPath, {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} }); if (process.env.R01_DEBUG) console.error(cfgPath, cfg.fileNames.length, cfg.fileNames.slice(0, 2));
  const versions = new Map(); if (!cfg.fileNames.length) cfg.fileNames = C.walk(path.join(root, "src")).filter(f => !/\.(test|spec)\./.test(f)).map(norm); // hono tsconfig has "files": []
  const host = { getScriptFileNames: () => cfg.fileNames, getScriptVersion: (f) => String(versions.get(f) ?? 0), getScriptSnapshot: (f) => ts.sys.fileExists(f) ? ts.ScriptSnapshot.fromString(ts.sys.readFile(f)) : undefined,
    getCurrentDirectory: () => root, getCompilationSettings: () => cfg.options, getDefaultLibFileName: (o) => ts.getDefaultLibFilePath(o), fileExists: ts.sys.fileExists, readFile: ts.sys.readFile, readDirectory: ts.sys.readDirectory, directoryExists: ts.sys.directoryExists, getDirectories: ts.sys.getDirectories };
  return ts.createLanguageService(host, ts.createDocumentRegistry());
}
function posOf(file, line1, name) { const text = fs.readFileSync(file, "utf8"); const lines = text.split(/\r?\n/); let off = 0; for (let i = 0; i < line1 - 1; i++) off += lines[i].length + (text.includes("\r\n") ? 2 : 1); const col = lines[line1 - 1].indexOf(name); if (col < 0) throw new Error(`name ${name} not on ${file}:${line1}`); return off + col; }
const relf = (root, f) => norm(f).replace(norm(root) + "/", "");

// ---- tasks (pre-registered answers)
const TASKS = [
  { id: "T1", root: HONO, project: "hono", startFile: "src/helper/cookie/index.ts", startLine: 99, start: "setCookie", targetFile: "src/utils/cookie.ts", target: "_serialize",
    calls: [["setCookie", "generateCookie"], ["generateCookie", "serialize"], ["serialize", "_serialize"]],
    flow: [{ from: "setCookie", to: "generateCookie", param: "value", at: ["src/helper/cookie/index.ts", 100] }, { from: "generateCookie", to: "serialize", param: "value", at: ["src/helper/cookie/index.ts", 85] }, { from: "serialize", to: "_serialize", param: "value", at: ["src/utils/cookie.ts", 268] }], depths: [1, 2] },
  { id: "T3", root: HONO, project: "hono", startFile: "src/hono-base.ts", startLine: 518, start: "request", targetFile: "src/compose.ts", target: "compose",
    calls: [["request", "fetch"], ["fetch", "#dispatch"], ["#dispatch", "compose"]], flow: [], depths: [1, 2] },
  { id: "T4", root: DEMO, project: "demo", startFile: "src/app/checkout.ts", startLine: 30, start: "priceCart", targetFile: null, target: null,
    calls: [["priceCart", "calculateSubtotal"], ["priceCart", "applyDiscount"], ["priceCart", "estimateShipping"], ["priceCart", "addTax"]],
    flow: [{ from: "priceCart", to: "applyDiscount", param: "subtotal", at: ["src/app/checkout.ts", 32] }, { from: "priceCart", to: "applyDiscount", param: "couponCode", at: ["src/app/checkout.ts", 32] }], depths: [1] },
];
const results = [];
async function main() {
  const lsCache = new Map(); const getLS = (root) => { if (!lsCache.has(root)) { const t = Date.now(); lsCache.set(root, { ls: makeLS(root), initMs: 0 }); } return lsCache.get(root).ls; };
  for (const T of TASKS) {
    const rec = { task: T.id, project: T.project, expectedCalls: T.calls.map(c => c.join("->")), V: {}, C: {} };
    // ---------- V: call hierarchy BFS
    try {
      const ls = getLS(T.root); const sf = norm(path.join(T.root, T.startFile));
      const t0 = Date.now(); let requests = 0; let found = null; const seen = new Set(); const visited = [];
      const startPos = posOf(sf, T.startLine, T.start.replace(/^#/, ""));
      const q = [{ file: sf, pos: startPos, name: T.start, trail: [T.start] }];
      const reached = new Map(); // name -> shortest trail for names in expected calls
      const wanted = new Set(T.calls.flat());
      while (q.length && requests < 400) {
        const cur = q.shift(); const key = cur.file + ":" + cur.pos; if (seen.has(key)) continue; seen.add(key);
        if (cur.trail.length > 6) continue;
        requests++; let outs = []; try { outs = ls.provideCallHierarchyOutgoingCalls(cur.file, cur.pos); } catch (e) { outs = []; }
        for (const o of outs) {
          const nm = o.to.name, f = relf(T.root, o.to.file);
          if (!reached.has(nm) && wanted.has(nm)) reached.set(nm, [...cur.trail, nm]);
          if (T.target && nm === T.target && f.endsWith(T.targetFile) && !found) found = { trail: [...cur.trail, nm], requestsAtFind: requests };
          if (!/node_modules|lib\..*\.d\.ts/.test(o.to.file)) q.push({ file: o.to.file, pos: o.to.selectionSpan.start, name: nm, trail: [...cur.trail, nm] });
        }
        if (found && T.target) break;
      }
      // direct outgoing set from start (for T4)
      const direct = ls.provideCallHierarchyOutgoingCalls(sf, startPos).map(o => ({ name: o.to.name, file: relf(T.root, o.to.file), line: ts.getLineAndCharacterOfPosition(ts.createSourceFile(o.to.file, fs.readFileSync(o.to.file, "utf8"), ts.ScriptTarget.Latest), o.to.selectionSpan.start).line + 1 }));
      rec.V.callHierarchy = { requestsIssued: requests, ms: Date.now() - t0, found: found ? found.trail : null, requestsAtFind: found?.requestsAtFind ?? null, minimalRequestsAlongPath: found ? found.trail.length - 1 : null, directCalleesOfStart: direct.map(d => `${d.name}@${d.file}:${d.line}`) };
      // signature help at the call sites in the answer key: parameter names shown (what VS Code parameter hints give)
      rec.V.signatureHelp = [];
      for (const f of T.flow) {
        const file = norm(path.join(T.root, f.at[0])); const p = posOf(file, f.at[1], f.to) + f.to.length + 1; // just after '('
        const sh = ls.getSignatureHelpItems(file, p, {});
        rec.V.signatureHelp.push({ call: `${f.from}->${f.to}`, param: f.param, items: sh ? sh.items.map(i => i.parameters.map(pp => (typeof pp.name === "string" ? pp.name : ts.displayPartsToString(pp.name))).join(",")) : null, hasParamName: !!sh && sh.items.some(i => i.parameters.some(pp => (typeof pp.name === "string" ? pp.name : ts.displayPartsToString(pp.name)) === f.param)) });
      }
      rec.V.status = "RAN";
    } catch (err) { rec.V.status = "ERROR"; rec.V.error = String(err && err.stack || err).slice(0, 400); }
    // ---------- C: analyzer graph + path query
    rec.C.byDepth = {};
    for (const depth of T.depths) {
      try {
        const sf = path.join(T.root, T.startFile);
        const runs = [];
        for (let rep = 0; rep < 3; rep++) { const { res, ms } = await C.analyze(T.root, sf, depth); runs.push({ graph: res.graph, ms }); }
        const g = runs[0].graph; const rg = SP.resolveExternalDuplicates(g).graph ?? g; // the display graph Cogic draws (external duplicates merged)
        const nm = new Map(rg.nodes.map(n => [n.id, n])); const short = (s) => s.split("(")[0].trim().replace(/^[\w$]+\./, ""); const name = (id) => short(nm.get(id)?.name ?? id);
        const find = (nameStr, fileEnd) => g.nodes.filter(n => short(n.name) === nameStr && n.kind !== "external" && n.kind !== "file" && (!fileEnd || norm(n.file).endsWith(fileEnd)));
        const entry = { graphHashStable: runs.every(r => C.hash(r.graph) === C.hash(g)), nodes: g.nodes.length, edges: g.edges.length, analysisMs: runs.map(r => Math.round(r.ms)) };
        const s = find(T.start, T.startFile);
        entry.startFound = s.length;
        if (T.target) {
          const e = find(T.target, T.targetFile); entry.targetFound = e.length;
          if (s.length === 1 && e.length === 1) {
            const r = CP.analyzeCallPaths(g, s[0].id, e[0].id, depth);
            entry.pathQuery = r.ok ? { reachable: r.analysis.reachable, representativePaths: r.analysis.representativePaths.map(p => p.nodeIds.map(name)), truncated: r.analysis.truncated } : { ok: false, reason: r.reason };
          }
        } else if (s.length === 1) { // T4: direct callees + source location
          const outs = rg.edges.filter(e => e.kind === "calls" && e.source === s[0].id).map(e => ({ to: name(e.target), file: norm(nm.get(e.target)?.file ?? "").replace(norm(T.root) + "/", ""), line: (nm.get(e.target)?.range.start.line ?? -1) + 1, edgeId: e.id }));
          entry.directCallees = outs;
        }
        // expected calls present as edges?
        entry.expectedCallEdgesPresent = T.calls.map(([a, b]) => ({ call: `${a}->${b}`, present: rg.edges.some(e => e.kind === "calls" && name(e.source) === a && name(e.target) === b) }));
        // dataflow segments
        const df = rg.edges.filter(e => e.kind === "dataflow");
        entry.flowSegments = T.flow.map(f => { const m = df.filter(e => name(e.source) === f.from && name(e.target) === f.to); return { seg: `${f.from}->${f.to}:${f.param}`, dataflowEdges: m.length, labels: m.map(e => e.label), paramPresentInLabel: m.some(e => (e.label || "").includes(f.param)) }; });
        rec.C.byDepth[depth] = entry;
      } catch (err) { rec.C.byDepth[depth] = { status: "ERROR", error: String(err && err.stack || err).slice(0, 400) }; }
    }
    results.push(rec);
  }
  fs.writeFileSync(path.join(out, "r01-results.json"), JSON.stringify({ node: process.version, ts: ts.version, results }, null, 1));
  console.log("done", results.length);
}
main().catch(e => { console.error("ERR", e); process.exit(1); });
