// One command for the screen regressions that keep coming back: Semantic Zoom layer and zoom path, props label (appears at the readable zoom, exact lines, hidden again),
// Alt / Ctrl zoom, pinned layers, Focus, policy fixed, aggregated edges, renderer switch, and (--export) exports; each on WebGL AND React Flow where the renderer draws it,
// and WebGL against React Flow side by side. Real VS Code Host through Playwright (see session.mjs); no real mouse or keyboard of the PC; heavy: run it by hand, not in CI.
//
//   npm run verify:screens                      current build, both renderers (about 17 minutes measured)
//   npm run verify:screens -- --quick           only the zoom/label/modifier/layer/focus session per renderer (about 5 minutes)
//   npm run verify:screens -- --baseline <extensionFolder>   also runs a baseline build (e.g. a checkout of the development branch) and compares the zoom path; adds Before columns
//   npm run verify:screens -- --export          adds the JPG / SVG / HTML export checks
//   npm run verify:screens -- --update-golden   records e2e/screens/golden.json from this run (only after the screens were approved)
// Options: --out <dir>  --extension <folder> (default: this repository)  --only zoom,fixed,aggregate,switch,ctor,export  --no-guard
// Needs: the extension built (npm run build:all), VSCODE_EXE and PLAYWRIGHT_CORE when the defaults do not apply (see session.mjs).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openCogic, resourceGuard, sleep } from "./session.mjs";
import { ctorComplexSession, ctorExportSession, ctorInheritSession, ctorNotebookSession, ctorParity, ctorShopSession, ctorSwitchSession } from "./ctor-checks.mjs";
import { aggregateSession, baselineSession, exportSession, fixedSession, mainSession, parity, switchSession } from "./checks.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const flag = (n) => argv.includes(`--${n}`);
const opt = (n, d) => { const i = argv.indexOf(`--${n}`); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[i + 1] : d; };
const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
const OUT = path.resolve(opt("out", path.join("out", "screens", stamp)));
const EXT = path.resolve(opt("extension", path.join(HERE, "..", "..")));
const BASELINE = opt("baseline", null) ? path.resolve(opt("baseline")) : null;
const quick = flag("quick");
const only = (opt("only", "") || "").split(",").filter(Boolean);
const want = (k) => (only.length ? only.includes(k) : k === "export" ? flag("export") : !quick || k === "zoom");
const goldenFile = path.join(HERE, "golden.json");
const golden = fs.existsSync(goldenFile) ? JSON.parse(fs.readFileSync(goldenFile, "utf8")) : null;
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const notes = [];
const ctx = {
  baseline: BASELINE,
  record(id, pass, detail) { results.push({ id, pass: Boolean(pass), detail }); console.log(`${pass ? "PASS" : "FAIL"} ${id}${pass ? "" : "  " + String(JSON.stringify(detail) ?? "").slice(0, 220)}`); },
  note(id, text) { notes.push({ id, text }); console.log(`NOTE ${id}: ${text}`); },
  async open(renderer, fixture, o = {}) {
    if (!flag("no-guard")) {
      for (let tries = 0; ; tries++) {
        const g = await resourceGuard();
        if (g.ok) break;
        if (tries >= 6) throw new Error("resource guard refused: " + g.problems.join("; "));
        console.log(`guard waiting (${g.problems.join("; ")})`); await sleep(15000);
      }
    }
    const dir = path.join(OUT, `${o.tag ?? "current"}-${renderer}-${o.name ?? fixture}`);   // one folder per session: a session wipes its own folder when it opens
    return openCogic({ extensionPath: o.extensionPath ?? EXT, workspaceSrc: path.join(HERE, "fixtures", fixture), outDir: dir, renderer, policy: o.policy ?? "adaptive", params: o.params === undefined ? { fixedGeometry: "d2" } : o.params, rootFile: o.rootFile ?? "App.tsx", depth: o.depth ?? "2" });
  },
};

const sessions = {};
try {
  if (want("zoom")) {
    for (const r of ["webgl", "reactflow"]) { sessions[r] = await mainSession(ctx, r, { golden }); await sleep(3000); }
    parity(ctx, sessions.reactflow, sessions.webgl);
    if (BASELINE) for (const r of ["webgl", "reactflow"]) { sessions[`baseline-${r}`] = await baselineSession(ctx, r, sessions[r]); await sleep(3000); }
    if (flag("update-golden")) {
      const g = {};
      for (const r of ["webgl", "reactflow"]) g[r] = { zooms: sessions[r].rows.map((x) => x.zoom), lods: sessions[r].rows.map((x) => x.lod), first: sessions[r].rows.find((x) => x.props > 0)?.zoom ?? null };
      fs.writeFileSync(goldenFile, JSON.stringify(g, null, 1)); console.log("golden recorded:", goldenFile);
    }
  }
  if (want("fixed")) for (const r of ["webgl", "reactflow"]) { await fixedSession(ctx, r); await sleep(3000); }
  if (want("aggregate")) for (const r of ["webgl", "reactflow"]) { await aggregateSession(ctx, r); await sleep(3000); }
  if (want("switch")) await switchSession(ctx);
  if (want("ctor")) {
    const cx = {};
    for (const r of ["webgl", "reactflow"]) { await ctorNotebookSession(ctx, r); await sleep(3000); await ctorShopSession(ctx, r); await sleep(3000); await ctorInheritSession(ctx, r); await sleep(3000); cx[r] = await ctorComplexSession(ctx, r); await sleep(3000); }
    ctorParity(ctx, cx.webgl, cx.reactflow);
    await ctorSwitchSession(ctx);
    await sleep(3000);
    for (const r of ["webgl", "reactflow"]) { await ctorExportSession(ctx, r); await sleep(3000); }
  }
  if (want("export")) for (const r of ["webgl", "reactflow"]) { await exportSession(ctx, r); await sleep(3000); }
} catch (e) {
  ctx.record("RUN no exception", false, String(e?.message ?? e));
} finally {
  // a session that failed while opening has no `finally` of its own: close any Host still open
  for (const app of [...(globalThis.__cogicOpenApps ?? [])]) await app.close().catch(() => {});
}

// ---- report: a table of checks and the main screens side by side (original size; click an image for the file)
const rel = (p) => path.relative(OUT, p).split(path.sep).join("/");
const screens = ["fit", "step-14", "step-16", "step-22", "focus-card"].map((n) => ({ n, cols: [["WebGL", sessions.webgl], ["React Flow", sessions.reactflow], ["Baseline WebGL", sessions["baseline-webgl"]], ["Baseline React Flow", sessions["baseline-reactflow"]]].map(([label, s]) => (s && fs.existsSync(path.join(s.shotsDir, n + ".png")) ? [label, rel(path.join(s.shotsDir, n + ".png"))] : null)).filter(Boolean) }));
for (const r of ["webgl", "reactflow"]) for (const n of ["aggregate-collapsed", "aggregate-inspector"]) {
  const f = path.join(OUT, `current-${r}-aggregate`, "shots", n + ".png");
  if (fs.existsSync(f)) { let row = screens.find((x) => x.n === n); if (!row) screens.push((row = { n, cols: [] })); row.cols.push([r === "webgl" ? "WebGL" : "React Flow", rel(f)]); }
}
const failed = results.filter((r) => !r.pass);
const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
const html = `<!doctype html><meta charset="utf-8"><title>Cogic screen verification</title>
<style>body{font:14px system-ui;background:#18181b;color:#e4e4e7;margin:16px}td,th{padding:3px 10px;text-align:left;vertical-align:top}.p{color:#4ade80}.f{color:#f87171}.n{color:#fbbf24}
.row{display:flex;gap:12px;margin:8px 0;align-items:flex-start}.row div{overflow:auto;max-width:48vw}img{display:block}h3{margin:20px 0 4px}</style>
<h2>Cogic screen verification: ${failed.length ? `<span class=f>${failed.length} FAILED</span>` : "<span class=p>all passed</span>"} (${results.length} checks)</h2>
<div>extension: ${esc(EXT)}${BASELINE ? " | baseline: " + esc(BASELINE) : ""} | ${stamp}</div>
<table>${results.map((r) => `<tr><td class=${r.pass ? "p" : "f"}>${r.pass ? "PASS" : "FAIL"}</td><td>${esc(r.id)}</td><td>${r.pass ? "" : esc(String(JSON.stringify(r.detail) ?? "")).slice(0, 200)}</td></tr>`).join("")}${notes.map((n) => `<tr><td class=n>NOTE</td><td>${esc(n.id)}</td><td>${esc(n.text)}</td></tr>`).join("")}</table>
${screens.filter((s) => s.cols.length).map((s) => `<h3>${s.n}</h3><div class=row>${s.cols.map(([l, f]) => `<div><b>${l}</b><a href="${f}"><img src="${f}"></a></div>`).join("")}</div>`).join("")}`;
fs.writeFileSync(path.join(OUT, "report.html"), html);
fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify({ extension: EXT, baseline: BASELINE, quick, results, notes }, null, 1));
console.log(`\n${results.length - failed.length}/${results.length} checks passed${failed.length ? ", FAILED: " + failed.map((f) => f.id).join("; ") : ""}\nreport: ${path.join(OUT, "report.html")}`);
process.exitCode = failed.length ? 1 : 0;
