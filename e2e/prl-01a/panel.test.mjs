// I10: production CodeGraphPanel message handling with a gated analyzer and a fake webview.
// `todo` cases assert the expected contract and currently fail; they record defects without hiding them.
import assert from "node:assert/strict";
import { test } from "node:test";
import { deferred, load, openPanel, settle } from "./harness.mjs";

const analyze = (id) => ({ type: "analyzeActiveFile", payload: { graphDepth: 0, profileRequestId: id } });
const ids = (results) => results.map((m) => m.request.requestId);
async function setup() {
  const host = await load();
  // The cache would let a later request skip the gated analyzer.
  host.vscode.workspace.getConfiguration = () => ({ get: (key, fallback) => (key === "analysisCache.enabled" ? false : fallback) });
  return { host, ...(await openPanel(host)) };
}

test("L01 control: a request that completes before its successor is posted", async () => {
  const p = await setup();
  await p.send(analyze("web-A"));
  p.calls[0].finish(); await settle();
  await p.send(analyze("web-B"));
  p.calls[1].finish(); await settle();
  assert.deepEqual(ids(p.results()), ["web-A", "web-B"]);
});

test("L01/L08 reverse completion posts only the latest request and ends each request under its own id", async () => {
  const p = await setup();
  await p.send(analyze("web-A"));
  await p.send(analyze("web-B"));
  p.calls[1].finish(); await settle();
  p.calls[0].finish(); await settle();
  assert.deepEqual(ids(p.results()), ["web-B"]);
  assert.deepEqual(p.states("web-A"), ["running", "cancelled"]);
  assert.deepEqual(p.states("web-B"), ["running", "completed"]);
});

test("L02 host-side cancelAnalysis drops the pending result", async () => {
  const p = await setup();
  await p.send(analyze("web-A"));
  await p.send({ type: "cancelAnalysis", payload: { requestId: "web-A" } });
  assert.equal(p.calls[0].args.isCancelled(), true);
  p.calls[0].finish(); await settle();
  assert.equal(p.results().length, 0);
  assert.deepEqual(p.states("web-A"), ["running", "cancelled", "cancelled"]);
});

test("L03 observed: setGraphDepth or setGraphRoot alone does not cancel an in-flight analysis", async () => {
  for (const message of [
    { type: "setGraphDepth", payload: { graphDepth: 2 } },
    { type: "setGraphRoot", payload: { root: null } },
  ]) {
    const p = await setup();
    await p.send(analyze("web-A"));
    await p.send(message);
    assert.equal(p.calls[0].args.isCancelled(), false);
    p.calls[0].finish(); await settle();
    assert.deepEqual(ids(p.results()), ["web-A"]);
  }
});

test("L03 a new request with another depth supersedes the old depth", async () => {
  const p = await setup();
  await p.send(analyze("web-A"));
  await p.send({ type: "analyzeActiveFile", payload: { graphDepth: 2, profileRequestId: "web-B" } });
  p.calls[0].finish(); p.calls[1].finish(); await settle();
  assert.deepEqual(ids(p.results()), ["web-B"]);
  assert.equal(p.calls[1].args.graphDepth, 2);
});

test("expand result of an earlier generation is dropped", async () => {
  const p = await setup();
  await p.send(analyze("web-A"));
  p.calls[0].finish(); await settle();
  const { generation } = p.results()[0].request;
  await p.send({ type: "expandNode", payload: { filePath: "/ws/b.ts", generation, profileRequestId: "web-X" } });
  await p.send(analyze("web-B"));
  p.calls[1].finish(); p.calls[2].finish(); await settle();
  assert.deepEqual(ids(p.results()), ["web-A", "web-B"]);
  assert.equal(p.states("web-X").includes("completed"), false);
});

test("L05/L06 PRL-D1: closing the panel cancels in-flight analysis", { todo: "PRL-D1" }, async () => {
  const p = await setup();
  await p.send(analyze("web-A"));
  p.panel.dispose();
  assert.equal(p.calls[0].args.isCancelled(), true);
});

test("L06 PRL-D1: a late result does not touch the disposed webview", { todo: "PRL-D1" }, async () => {
  const p = await setup();
  await p.send(analyze("web-A"));
  p.panel.dispose();
  p.calls[0].finish(); await settle();
  assert.deepEqual(p.host.log.throwsAfterDispose, []);
  assert.deepEqual(p.host.events.message.rejections, []);
});

test("L06 PRL-D1: a pending file selection does not open an editor after close", { todo: "PRL-D1" }, async () => {
  const p = await setup();
  const opening = deferred();
  const open = p.host.vscode.workspace.openTextDocument;
  p.host.vscode.workspace.openTextDocument = async (uri) => { await opening.promise; return open(uri); };
  await p.send({ type: "selectWorkspaceFile", payload: { filePath: "/ws/b.ts", profileRequestId: "web-S" } });
  p.panel.dispose();
  opening.resolve(); await settle();
  assert.deepEqual(p.host.log.shown, []);
});

test("L07 a reopened panel receives only its own request", async () => {
  const p = await setup();
  await p.send(analyze("web-A"));
  p.panel.dispose();
  const next = await openPanel(p.host);
  await next.send(analyze("web-B"));
  next.calls[0].finish(); p.calls[0].finish(); await settle();
  assert.notEqual(next.panel, p.panel);
  assert.deepEqual(next.panel.posted.filter((m) => m.type === "analysisResult").map((m) => m.request.requestId), ["web-B"]);
});

const source = "function begin() {\n  work();\n}\nfunction finish() {\n  work();\n}\n";
const symbol = (id, line) => ({ id, kind: "function", name: id, file: "/ws/a.ts", range: { start: { line, character: 0 }, end: { line: line + 2, character: 1 } } });
const startObservation = {
  type: "startRuntimeObservation",
  payload: { requestId: "obs-1", graph: { nodes: [symbol("begin", 0), symbol("finish", 3)], edges: [] }, graphRevision: "r1", graphDepth: 0, startNodeId: "begin", endNodeId: "finish" },
};
const observations = (p) => p.host.log.posted.filter((m) => m.type === "runtimeObservation").map((m) => `${m.payload.status}:${m.payload.reason ?? ""}`);
async function debugging() {
  const p = await setup();
  p.host.sources.set("/ws/a.ts", source);
  p.host.vscode.debug.activeDebugSession = { id: "s1", name: "s1", type: "node", customRequest: async () => ({}) };
  const { vscode } = p.host;
  p.userBreakpoint = new vscode.SourceBreakpoint(new vscode.Location(vscode.Uri.file("/ws/a.ts"), new vscode.Position(4, 2)));
  vscode.debug.breakpoints.push(p.userBreakpoint);
  return p;
}

test("L10 a newly posted graph cancels the observation and keeps the user breakpoint", async () => {
  const p = await debugging();
  await p.send(analyze("web-A"));
  await p.send(startObservation);
  assert.equal(p.host.log.added.length, 1);
  p.calls[0].finish(); await settle();
  assert.equal(observations(p).at(-1), "Cancelled:graph-payload-changed");
  assert.deepEqual(p.host.vscode.debug.breakpoints, [p.userBreakpoint]);
});

test("L10 a superseded analysis does not cancel the observation", async () => {
  const p = await debugging();
  await p.send(analyze("web-A"));
  await p.send(analyze("web-B"));
  await p.send(startObservation);
  p.calls[0].finish(); await settle();
  assert.equal(observations(p).at(-1), "Waiting for Start:");
});

test("L10 a graph posted while endpoints are resolving prevents breakpoint registration", async () => {
  const p = await debugging();
  const reading = deferred();
  const read = p.host.vscode.workspace.fs.readFile;
  await p.send(analyze("web-A"));
  p.host.vscode.workspace.fs.readFile = async (uri) => { await reading.promise; return read(uri); };
  await p.send(startObservation);
  p.calls[0].finish(); await settle();
  reading.resolve(); await settle();
  assert.deepEqual(p.host.log.added, []);
  assert.equal(observations(p).some((s) => s.startsWith("Waiting")), false);
});

test("L05 closing the panel removes only Cogic's breakpoints", async () => {
  const p = await debugging();
  await p.send(startObservation);
  p.panel.dispose(); await settle();
  assert.equal(p.host.log.removed.length, 1);
  assert.deepEqual(p.host.vscode.debug.breakpoints, [p.userBreakpoint]);
});
