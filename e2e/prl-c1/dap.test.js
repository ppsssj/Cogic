// PRL-C1: the order of VS Code's session events, and the observation's final state, for each way a session can end or
// lose focus while another session exists. Real js-debug, the compiled production bridge and lifecycle; no webview.
// Run: cp e2e/prl-c1/dap.test.js out/test/prlC1.test.js  (after npm run compile), then
// COGIC_TEST_FILES='["out/test/prlC1.test.js"]' COGIC_PIT_EVIDENCE=<file> node scripts/run-vscode-tests.mjs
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

const frameOf = async (session) => (await session.customRequest("stackTrace", { threadId: session.pitThreadId, levels: 1 })).stackFrames[0];
const evaluate = async (session, expression) => (await session.customRequest("evaluate", { expression, frameId: (await frameOf(session)).id, context: "repl" })).result;
const resume = (session) => session.customRequest("continue", { threadId: session.pitThreadId });
/** How the observed (target) session ends. */
const ENDINGS = {
  "api-stop": (s) => vscode.debug.stopDebugging(s),
  "ui-stop-command": () => vscode.commands.executeCommand("workbench.action.debug.stop"),
  "dap-disconnect": (s) => s.customRequest("disconnect", { terminateDebuggee: true }),
  "kill-process": async (s) => { process.kill(Number(await evaluate(s, "process.pid"))); },
  "process-exit": async (s) => { await evaluate(s, "setTimeout(() => process.exit(0), 200)"); vscode.debug.removeBreakpoints(vscode.debug.breakpoints.slice()); await sleep(300); await resume(s); },
};

suite("PRL-C1 real session end and switch", () => {
  const scenario = (title, body) => test(title, async function () {
    this.timeout(90000);
    const bp = userBreakpoint();
    vscode.debug.addBreakpoints([bp]);
    const bridge = new RuntimeDebugBridge(() => {});
    const lifecycle = new RuntimeObservationLifecycle(bridge);
    const subs = [];
    try {
      const target = await launch("c1-target");
      const other = await launch("c1-other");
      const sessions = { target, other };
      const who = (s) => (!s ? "none" : Object.keys(sessions).find((k) => sessions[k].id === s.id) ?? "parent-or-new");
      assert.strictEqual(vscode.debug.activeDebugSession?.id, target.id, "target is the active session");
      assert.strictEqual((await lifecycle.start(request)).status, "Waiting for Start");
      const events = [];
      const watch = () => {
        subs.push(vscode.debug.onDidChangeActiveDebugSession((s) => events.push("active:" + who(s))));
        subs.push(vscode.debug.onDidTerminateDebugSession((s) => events.push("terminate:" + who(s))));
        subs.push(lifecycle.onDidChangeState((s) => events.push("state:" + s.status)));
      };
      await body({ target, other, sessions, lifecycle, events, watch });
    } finally {
      for (const s of subs) s.dispose();
      lifecycle.dispose(); bridge.dispose();
      for (let i = 0; i < 6 && vscode.debug.activeDebugSession; i++) { await vscode.debug.stopDebugging(); await sleep(500); }
      vscode.debug.removeBreakpoints(vscode.debug.breakpoints.slice());
      await sleep(1500);
    }
  });
  const toObserving = async (target, lifecycle) => {
    for (let i = 0; i < 4 && lifecycle.getState().status === "Waiting for Start"; i += 1) { await resume(target); await sleep(1200); }
    assert.strictEqual(lifecycle.getState().status, "Observing");
  };

  for (const phase of ["waiting", "observing"]) {
    for (const [ending, end] of Object.entries(ENDINGS)) {
      for (let attempt = 1; attempt <= 3; attempt += 1) {
        scenario(`${phase}: ${ending} #${attempt}`, async ({ target, lifecycle, events, watch }) => {
          if (phase === "observing") await toObserving(target, lifecycle);
          watch();
          let error = null;
          try { await end(target); await waitFor(() => events.includes("terminate:target"), "target termination", 20000); }
          catch (e) { error = String(e?.message ?? e).slice(0, 200); }
          await sleep(1200);
          record({ case: "end", phase, ending, attempt, events, finalStatus: lifecycle.getState().status, reason: lifecycle.getState().reason, error });
        });
      }
    }
  }
  /** The user's own way to move focus: the session picker. Steps down the list until the focus leaves the target. */
  const pickAnotherSession = async (target) => {
    for (let down = 0; down < 6 && vscode.debug.activeDebugSession?.id === target.id; down += 1) {
      void vscode.commands.executeCommand("workbench.action.debug.selectDebugSession");
      await sleep(700);
      for (let i = 0; i < down; i += 1) await vscode.commands.executeCommand("workbench.action.quickOpenSelectNext");
      await vscode.commands.executeCommand("workbench.action.acceptSelectedQuickOpenItem");
      await sleep(900);
    }
  };
  for (const phase of ["waiting", "observing"]) {
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      scenario(`switch: the user picks another session while ${phase} #${attempt}`, async ({ target, sessions, lifecycle, events, watch }) => {
        if (phase === "observing") await toObserving(target, lifecycle);
        watch();
        await pickAnotherSession(target);
        const switched = vscode.debug.activeDebugSession?.id !== target.id;
        const afterSwitch = lifecycle.getState().status;
        // The session that lost focus ends afterwards: the final state must not change again.
        await vscode.debug.stopDebugging(target);
        await sleep(1500);
        record({ case: "switch", phase, attempt, switched, to: Object.keys(sessions).find((k) => sessions[k].id === vscode.debug.activeDebugSession?.id) ?? "other-or-parent", afterSwitch, events, finalStatus: lifecycle.getState().status, reason: lifecycle.getState().reason });
      });
    }
  }
});
