// PIT-01B: D2 and PRL-C1 against real VS Code events and the real JavaScript debug adapter.
// Run by copying to out/test/ (see README.md). Uses the compiled production bridge and lifecycle; no webview.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vscode = require("vscode");
const { RuntimeDebugBridge } = require("../panel/runtimeDebug");
const { RuntimeObservationLifecycle } = require("../runtime/runtimeObservationLifecycle");

const root = vscode.extensions.getExtension("ppsssj.cogic").extensionPath;
const fixture = path.join(root, "e2e", "pit-01b", "loop-fixture.cjs");
const out = process.env.COGIC_PIT_EVIDENCE;
const record = (entry) => { if (out) fs.appendFileSync(out, JSON.stringify(entry) + "\n"); };
const symbol = (id, start, lines) => ({ id, kind: "function", name: id, file: fixture, range: { start: { line: start, character: 0 }, end: { line: start + lines, character: 1 } } });
const graph = { nodes: [symbol("begin", 0, 3), symbol("middle", 5, 2), symbol("finish", 9, 2)], edges: [] };
const request = { graph, graphRevision: "pit", graphDepth: 0, startNodeId: "begin", endNodeId: "finish" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(predicate, label, ms = 15000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (predicate()) return; await sleep(50); }
  assert.fail("timeout: " + label);
}
const userBreakpoint = () => new vscode.SourceBreakpoint(new vscode.Location(vscode.Uri.file(fixture), new vscode.Position(1, 2)));
const pausedIn = (session) => vscode.debug.activeStackItem?.session.id === session.id && typeof vscode.debug.activeStackItem.frameId === "number";
// js-debug stops in a child of the launched session; that child is the debuggee the product observes.
// VS Code keeps focus on the first paused session, so the pause is read over DAP, not from the focused stack item.
async function launch(name) {
  let parent, child, threadId;
  const sub = vscode.debug.onDidStartDebugSession((s) => {
    if (s.configuration.name === name && !s.parentSession) parent = s;
    else if (parent && s.parentSession?.id === parent.id) child = s;
  });
  assert.ok(await vscode.debug.startDebugging(undefined, { name, type: "pwa-node", request: "launch", program: fixture, cwd: path.dirname(fixture), autoAttachChildProcesses: false }));
  const end = Date.now() + 15000;
  while (Date.now() < end && threadId === undefined) {
    try {
      for (const thread of (await child.customRequest("threads")).threads) {
        if ((await child.customRequest("stackTrace", { threadId: thread.id, levels: 1 })).stackFrames?.length) threadId = thread.id;
      }
    } catch { /* not paused yet */ }
    if (threadId === undefined) await sleep(100);
  }
  sub.dispose();
  assert.ok(threadId !== undefined, name + " paused at the user breakpoint");
  await sleep(700);
  child.pitThreadId = threadId;
  return child;
}

suite("PIT-01B real DAP", () => {
  test("D2: a stop from before the observation is ignored after a real stack frame change; a new stop is collected", async function () {
    this.timeout(60000);
    const bp = userBreakpoint();
    vscode.debug.addBreakpoints([bp]);
    const bridge = new RuntimeDebugBridge(() => {});
    const snapshots = [];
    bridge.onStackSnapshot((s) => snapshots.push({ stopEventId: s.stopEventId, reason: s.stopReason, line: s.frames[0]?.line }));
    const lifecycle = new RuntimeObservationLifecycle(bridge);
    let session;
    try {
      session = await launch("pit-d2");
      await waitFor(() => pausedIn(session), "the only session has focus");
      const before = snapshots.at(-1);
      assert.ok(before && before.stopEventId !== undefined, "the earlier stop was seen by the bridge");
      const state = await lifecycle.start(request);
      assert.strictEqual(state.status, "Waiting for Start", state.reason);
      const count = snapshots.length;
      let changes = 0;
      const sub = vscode.debug.onDidChangeActiveStackItem(() => { changes += 1; });
      await vscode.commands.executeCommand("workbench.action.debug.callStackDown");
      await sleep(800);
      await vscode.commands.executeCommand("workbench.action.debug.callStackUp");
      await waitFor(() => snapshots.slice(count).some((s) => s.stopEventId === before.stopEventId), "the old stop is re-read after selecting a frame");
      await sleep(800);
      sub.dispose();
      record({ case: "D2", phase: "frame-change", stackItemEvents: changes, reread: snapshots.slice(count), status: lifecycle.getState().status, samples: lifecycle.getState().snapshots.length });
      assert.strictEqual(lifecycle.getState().status, "Waiting for Start");
      assert.strictEqual(lifecycle.getState().snapshots.length, 0);
      // Continue: End is reached first (not a sample while waiting), then Start again (a new stop).
      for (let i = 0; i < 3 && lifecycle.getState().status === "Waiting for Start"; i += 1) {
        const seen = snapshots.length;
        await session.customRequest("continue", { threadId: vscode.debug.activeStackItem.threadId });
        await waitFor(() => snapshots.length > seen && pausedIn(session), "next stop");
        await sleep(500);
      }
      assert.strictEqual(lifecycle.getState().status, "Observing");
      await session.customRequest("continue", { threadId: vscode.debug.activeStackItem.threadId });
      await waitFor(() => lifecycle.getState().status === "Completed", "completion at End");
      record({ case: "D2", phase: "completed", status: "Completed", samples: lifecycle.getState().snapshots.map((s) => ({ stopEventId: s.snapshot.stopEventId, line: s.snapshot.frames[0]?.line })), endBeforeStart: lifecycle.getState().endBeforeStartCount });
      assert.ok(lifecycle.getState().snapshots.every((s) => s.snapshot.stopEventId > before.stopEventId));
      assert.ok(vscode.debug.breakpoints.some((b) => b.id === bp.id), "user breakpoint preserved");
      assert.strictEqual(vscode.debug.breakpoints.length, 1, "owned breakpoints removed");
    } finally {
      lifecycle.dispose(); bridge.dispose();
      await vscode.debug.stopDebugging();
      vscode.debug.removeBreakpoints([bp]);
      await sleep(1500);
    }
  });

  for (const ending of ["stop", "run-to-end"]) {
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      test(`C1 record: ${ending} of the observed session while another session exists (#${attempt})`, async function () {
        this.timeout(60000);
        const bp = userBreakpoint();
        vscode.debug.addBreakpoints([bp]);
        const bridge = new RuntimeDebugBridge(() => {});
        const lifecycle = new RuntimeObservationLifecycle(bridge);
        const events = [];
        const subs = [];
        try {
          const target = await launch("pit-target");
          const other = await launch("pit-other");
          const who = (s) => (!s ? "none" : s.id === target.id ? "target" : s.id === other.id ? "other" : "child");
          assert.strictEqual(vscode.debug.activeDebugSession?.id, target.id, "target is the active session");
          assert.strictEqual((await lifecycle.start(request)).status, "Waiting for Start");
          subs.push(vscode.debug.onDidChangeActiveDebugSession((s) => events.push("active:" + who(s))));
          subs.push(vscode.debug.onDidTerminateDebugSession((s) => events.push("terminate:" + who(s))));
          subs.push(lifecycle.onDidChangeState((s) => events.push("state:" + s.status)));
          if (ending === "stop") {
            await vscode.debug.stopDebugging(target);
          } else {
            vscode.debug.removeBreakpoints(vscode.debug.breakpoints.slice());
            await sleep(500);
            await target.customRequest("continue", { threadId: target.pitThreadId });
          }
          await waitFor(() => events.some((e) => e === "terminate:target"), "target termination");
          await sleep(1000);
          record({ case: "C1", ending, attempt, events, finalStatus: lifecycle.getState().status, reason: lifecycle.getState().reason });
        } finally {
          for (const s of subs) s.dispose();
          lifecycle.dispose(); bridge.dispose();
          await vscode.debug.stopDebugging();
          vscode.debug.removeBreakpoints(vscode.debug.breakpoints.slice());
          await sleep(1500);
        }
      });
    }
  }
});
