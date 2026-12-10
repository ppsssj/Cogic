// P24-B9: behaviour tests for the export workflow (consistency between the picture, the displayed model and the analysis).
// Bundles webview-ui/src/export/exportController.ts with esbuild and drives it with a fake canvas and host. Run: node scripts/export-controller.test.mjs
import assert from "node:assert/strict";
import { buildSync } from "esbuild";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const dir = mkdtempSync(path.join(tmpdir(), "cogic-export-ctl-"));
const out = path.join(dir, "controller.mjs");
buildSync({ entryPoints: [path.join(HERE, "..", "src", "export", "exportController.ts")], bundle: true, format: "esm", platform: "node", outfile: out, logLevel: "silent" });
const { runExport, ExportAborted } = await import(pathToFileURL(out).href);

const ROOT = "/w/proj";
const range = { start: { line: 0, character: 0 }, end: { line: 1, character: 0 } };
const graph = { nodes: [
  { id: `file:${ROOT}/a.ts`, kind: "file", name: "a.ts", file: `${ROOT}/a.ts`, range },
  { id: `${ROOT}/a.ts#f`, kind: "function", name: "f", file: `${ROOT}/a.ts`, parentId: `file:${ROOT}/a.ts`, range }],
  edges: [] };
function harness(over = {}) {
  const state = { appKey: "k0", canvasKey: "c0", revision: "r0", saved: [], calls: [], cancel: false, provenanceHook: null };
  const exporter = async (req) => {
    state.calls.push(req.format);
    const display = { nodes: [{ id: `${ROOT}/a.ts#f`, kind: "code", x: 1, y: 2, w: 3, h: 4, parent: `file:${ROOT}/a.ts` }], edges: [] };
    const view = { collapsedFiles: [`${ROOT}/a.ts`], collapsedFolders: [`${ROOT}/lib`], semanticLevel: "symbol", key: state.canvasKey };
    if (req.format === "presentation") return { data: "", engine: "webgl-vector", display, notes: [], view };
    if (req.format === "jpg") return { data: "data:image/jpeg;base64,/9j/", engine: "webgl-jpg", display: null, notes: [], view };
    return { data: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><g data-node-id="${req.idOf(`${ROOT}/a.ts#f`)}"/></svg>`, engine: "webgl-vector", display, notes: [], view };
  };
  const ctx = {
    cogicVersion: "0.1.0", renderer: "webgl", roots: [ROOT], graph, baseName: "proj", currentRevision: () => state.revision, stateKey: () => state.appKey, exporter,
    identity: { graphRevision: "r0", graphDepth: 2, analysisAt: 100 },
    view: { mode: "explorer", semanticLevel: "symbol", semanticSetting: "auto", filter: "all", searchQuery: "", rootTarget: null, focusedIds: [], theme: "dark", collapsedFiles: [], collapsedFolders: [] },
    staticAnalysis: null, observation: null, architecture: null, ...over,
  };
  const host = {
    requestProvenance: async () => { await state.provenanceHook?.(); return state.provenance === undefined ? { gitAvailable: true, workspaceRoots: [ROOT], repos: [{ index: 0, commit: "abc1234", hasRemote: false, remote: null, trackingSince: 1 }], files: [{ file: `${ROOT}/a.ts`, repoIndex: 0, repoRelative: "a.ts", tracked: true, dirty: false, unsavedBuffer: false }] } : state.provenance; },
    saveText: (...a) => state.saved.push(a), saveDataUrl: (...a) => state.saved.push(a), progress: () => {},
  };
  return { state, ctx, host, run: (output, format) => runExport(ctx, { output, format, includeProvenance: true }, host, () => state.cancel) };
}
const rejects = async (p, re) => { try { await p; } catch (e) { assert.ok(e instanceof ExportAborted, String(e)); assert.match(e.message, re); return; } assert.fail("expected an abort"); };
let n = 0; const test = async (name, fn) => { await fn(); console.log("PASS", ++n, name); };

await test("app state (level/focus/filter/analysis) changing while Git is read aborts without saving", async () => {
  const h = harness(); h.state.provenanceHook = () => { h.state.appKey = "k1"; };
  await rejects(h.run("report", "html"), /view changed/); assert.equal(h.state.saved.length, 0);
});
await test("canvas state (group expansion / layout) changing while Git is read aborts without saving", async () => {
  const h = harness(); h.state.provenanceHook = () => { h.state.canvasKey = "c1"; };
  await rejects(h.run("snapshot", "svg"), /view changed/); assert.equal(h.state.saved.length, 0);
});
await test("Graph Data is checked the same way", async () => {
  const h = harness(); h.state.provenanceHook = () => { h.state.canvasKey = "c1"; };
  await rejects(h.run("data", "json"), /view changed/); assert.equal(h.state.saved.length, 0);
});
await test("graph regenerated while exporting aborts", async () => {
  const h = harness(); h.state.provenanceHook = () => { h.state.revision = "r1"; };
  await rejects(h.run("data", "json"), /regenerated/); assert.equal(h.state.saved.length, 0);
});
await test("cancel during the Git read aborts", async () => {
  const h = harness(); h.state.provenanceHook = () => { h.state.cancel = true; };
  await rejects(h.run("report", "html"), /cancelled/); assert.equal(h.state.saved.length, 0);
});
await test("order: presentation is read first, the picture next, Git last", async () => {
  const h = harness(); const order = []; const orig = h.host.requestProvenance;
  h.host.requestProvenance = async (...a) => { order.push("git"); return orig(...a); };
  const ex = h.ctx.exporter; h.ctx.exporter = async (r) => { order.push(r.format); return ex(r); };
  await h.run("report", "html"); assert.deepEqual(order.slice(0, 4), ["presentation", "presentation", "svg", "git"]); assert.equal(order.at(-1), "presentation"); assert.equal(h.state.saved.length, 1);
});
await test("Graph Data carries the displayed model, geometry and group expansion; no local path; JPG needs no Git", async () => {
  const h = harness(); await h.run("data", "json");
  const [name, text] = h.state.saved[0]; assert.match(name, /\.graph\..*\.json$/);
  const j = JSON.parse(text);
  assert.equal(j.schema, "cogic.export.v2");
  assert.deepEqual(j.presentation.collapsedFiles, ["a.ts"]); assert.deepEqual(j.presentation.collapsedFolders, ["lib"]);
  assert.equal(j.presentation.display.nodes[0].w, 3); assert.equal(j.presentation.display.nodes[0].parent, "file:a.ts");
  assert.ok(!/\/w\/proj/.test(text), "local path in Graph Data");
  assert.deepEqual(h.state.calls.filter((c) => c === "svg" || c === "jpg"), [], "Graph Data must not render a picture");
  const j2 = harness(); await j2.run("snapshot", "jpg"); assert.equal(j2.state.saved.length, 1);
});
await test("Git unavailable: the export still saves and says so", async () => {
  const h = harness(); h.state.provenance = null; await h.run("data", "json");
  const j = JSON.parse(h.state.saved[0][1]); assert.equal(j.provenance.state, "unavailable");
});
await test("picture ids and Graph Data ids come from one mapping", async () => {
  const h = harness(); await h.run("report", "html");
  const html = h.state.saved[0][1]; const id = html.match(/data-node-id="([^"]+)"/)[1];
  assert.equal(id, "a.ts#f"); assert.ok(html.includes('"a.ts#f"'));
});
await test("a view that never settles is not exported", async () => {
  const h = harness(); let k = 0; const ex = h.ctx.exporter;
  h.ctx.exporter = async (r) => { const out = await ex(r); return { ...out, view: { ...out.view, key: "moving" + ++k } }; };
  await rejects(h.run("data", "json"), /kept changing/); assert.equal(h.state.saved.length, 0);
});
console.log(`${n} passed`);

// ---- P24-C: remaining race scenarios ----
await test("A -> B -> A during the Git read: picture, display model and analysis all describe A, so the export is consistent and is saved", async () => {
  const h = harness(); h.state.provenanceHook = () => { h.state.appKey = "k1"; h.state.appKey = "k0"; };
  await h.run("report", "html"); assert.equal(h.state.saved.length, 1);
});
await test("navigation or regeneration AFTER the last check does not cancel and does not mix moments (everything serialised is already fixed by value)", async () => {
  const h = harness(); let calls = 0; const real = h.ctx.stateKey; h.ctx.stateKey = () => (++calls <= 2 ? real() : "moved");
  h.ctx.currentRevision = (() => { let k = 0; return () => (++k <= 3 ? "r0" : "r9"); })();
  await h.run("report", "html"); assert.equal(h.state.saved.length, 1);
});
await test("the canvas disappearing (renderer switched) before the end check aborts and saves nothing", async () => {
  const h = harness(); const orig = h.ctx.exporter; let n = 0;
  h.ctx.exporter = async (req) => { if (req.format === "presentation" && ++n >= 3) throw new Error("canvas unmounted"); return orig(req); };
  h.state.provenanceHook = () => { n = 2; };
  let failed = false; try { await h.run("snapshot", "svg"); } catch { failed = true; } assert.ok(failed); assert.equal(h.state.saved.length, 0);
});
await test("a renderer switch changes the app key and aborts", async () => {
  const h = harness(); h.state.provenanceHook = () => { h.state.appKey = "k0|reactflow"; };
  await rejects(h.run("report", "html"), /view changed/); assert.equal(h.state.saved.length, 0);
});
