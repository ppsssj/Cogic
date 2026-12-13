// PRL-01B / D1: a closed panel cancels its work and causes no further side effects.
import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { deferred, load, openPanel, settle } from "./harness.mjs";

const analyze = (id) => ({ type: "analyzeActiveFile", payload: { graphDepth: 0, profileRequestId: id } });
async function setup() {
  const host = await load();
  host.vscode.workspace.getConfiguration = () => ({ get: (key, fallback) => (key === "analysisCache.enabled" ? false : fallback) });
  return { host, ...(await openPanel(host)) };
}
/** Everything the closed panel tried to post, whether or not the fake webview accepted it. */
const untouched = (p, before) => {
  assert.equal(p.panel.posted.length, before);
  assert.deepEqual(p.host.log.throwsAfterDispose, []);
  assert.deepEqual(p.panel.messages.rejections, []);
};
async function expanding() {
  const p = await setup();
  await p.send(analyze("web-A"));
  p.calls[0].finish(); await settle();
  const { generation } = p.results()[0].request;
  await p.send({ type: "expandNode", payload: { filePath: "/ws/b.ts", generation, profileRequestId: "web-X" } });
  return p;
}

test("D1-T01/T02/T06 a late active result is cancelled and nothing is posted", async () => {
  const p = await setup();
  await p.send(analyze("web-A"));
  p.panel.dispose();
  const before = p.panel.posted.length;
  assert.equal(p.calls[0].args.isCancelled(), true);
  p.calls[0].finish(); await settle();
  untouched(p, before);
});

test("D1-T03 an in-flight expand is cancelled and its late result dropped", async () => {
  const p = await expanding();
  assert.equal(p.calls[1].args.isCancelled(), false);
  p.panel.dispose();
  const before = p.panel.posted.length;
  assert.equal(p.calls[1].args.isCancelled(), true);
  p.calls[1].finish(); await settle();
  untouched(p, before);
});

test("D1-T02 an analyzer failure after close is not reported to the closed panel", async () => {
  const p = await setup();
  await p.send(analyze("web-A"));
  p.panel.dispose();
  const before = p.panel.posted.length;
  p.calls[0].gate.reject(new Error("boom")); await settle();
  untouched(p, before);
});

test("D1-T04 closing during editor activation posts nothing and starts no analysis", async () => {
  const p = await setup();
  const showing = deferred();
  const show = p.host.vscode.window.showTextDocument;
  p.host.vscode.window.showTextDocument = async (document) => { const editor = await show(document); await showing.promise; return editor; };
  await p.send({ type: "selectWorkspaceFile", payload: { filePath: "/ws/b.ts", profileRequestId: "web-S" } });
  p.panel.dispose();
  const before = p.panel.posted.length;
  showing.resolve(); await settle();
  assert.equal(p.calls.length, 0);
  untouched(p, before);
});

for (const close of [false, true]) {
  test(`D1-T04 ${close ? "closing" : "control: staying open"} while a code location opens ${close ? "blocks" : "allows"} the reveal`, async () => {
    const p = await setup();
    const showing = deferred();
    const revealed = [];
    p.host.vscode.window.showTextDocument = async () => { await showing.promise; return { revealRange: () => revealed.push(1), setDecorations() {} }; };
    await p.send({ type: "openLocation", payload: { filePath: "/ws/b.ts", range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } } } });
    if (close) p.panel.dispose();
    showing.resolve(); await settle();
    assert.equal(revealed.length, close ? 0 : 1);
    assert.deepEqual(p.host.log.throwsAfterDispose, []);
    p.panel.dispose();
  });
}

test("D1-T05 a debounced analysis does not run after close, and a queued message starts none", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const p = await setup();
    p.host.events.textChange.fire({ document: p.host.editor("/ws/a.ts").document });
    p.panel.dispose();
    mock.timers.tick(1000); await settle();
    await p.send(analyze("web-late"));
    assert.equal(p.calls.length, 0);
    assert.deepEqual(p.host.log.throwsAfterDispose, []);
  } finally { mock.timers.reset(); }
});

test("D1-T05 control: the same debounced analysis runs while the panel is open", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const p = await setup();
    p.host.events.textChange.fire({ document: p.host.editor("/ws/a.ts").document });
    mock.timers.tick(1000); await settle();
    assert.equal(p.calls.length, 1);
  } finally { mock.timers.reset(); }
});

test("D1-T07 closing the previous panel does not cancel its successor", async () => {
  const p = await setup();
  await p.send(analyze("web-A"));
  p.panel.dispose();
  const next = await openPanel(p.host);
  await next.send(analyze("web-B"));
  p.panel.dispose();
  p.calls[0].finish(); await settle();
  assert.equal(next.calls[0].args.isCancelled(), false);
  next.calls[0].finish(); await settle();
  assert.deepEqual(next.states("web-B"), ["running", "completed"]);
});

test("D1-T09 an open panel still reports analysis failures", async () => {
  const p = await setup();
  await p.send(analyze("web-A"));
  p.calls[0].gate.reject(new Error("boom")); await settle();
  assert.ok(p.states("web-A").includes("failed"));
  assert.ok(p.panel.posted.some((m) => m.type === "uiNotice" && m.payload.severity === "error"));
});
