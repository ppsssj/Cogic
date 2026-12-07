import * as assert from "assert";
import * as path from "path";
import * as vscode from "vscode";
import type { GraphNode, GraphPayload } from "../shared/protocol";
import { RuntimeDebugBridge } from "../panel/runtimeDebug";
import { RuntimeObservationLifecycle } from "../runtime/runtimeObservationLifecycle";

const fixtureLine = {
  begin: 0,
  middle: 5,
  finish: 9,
  beginWithoutEnd: 13,
  middleWithoutEnd: 17,
};

function symbol(id: string, file: string, start: number, end: number): GraphNode {
  return {
    id,
    kind: "function",
    name: id,
    file,
    range: { start: { line: start, character: 0 }, end: { line: end, character: 0 } },
  };
}

function fixtureGraph(file: string): GraphPayload {
  const nodes = [
    symbol("begin", file, 0, 3),
    symbol("middle", file, 5, 7),
    symbol("finish", file, 9, 11),
    symbol("beginWithoutEnd", file, 13, 15),
    symbol("middleWithoutEnd", file, 17, 19),
  ];
  return {
    nodes,
    edges: [
      { id: "begin-middle", kind: "calls", source: "begin", target: "middle" },
      { id: "middle-finish", kind: "calls", source: "middle", target: "finish" },
    ],
  };
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitFor(predicate: () => boolean, label: string, timeoutMs = 10_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) {return;}
    await delay(40);
  }
  assert.fail(`Timed out waiting for ${label}`);
}

async function waitForActiveFrame(sessionId: string) {
  await waitFor(() => {
    const item = vscode.debug.activeStackItem as vscode.DebugStackFrame | undefined;
    return item?.session.id === sessionId && typeof item.frameId === "number";
  }, `paused frame for ${sessionId}`);
}

async function continueOwnThread(session: vscode.DebugSession) {
  const item = vscode.debug.activeStackItem as vscode.DebugStackFrame | undefined;
  await session.customRequest("continue", { threadId: item?.threadId ?? 1 });
}

function currentDebugSessionId() {
  return (vscode.debug.activeDebugSession as vscode.DebugSession | undefined)?.id;
}

suite("Scoped runtime observation lifecycle (real VS Code DAP)", () => {
  test("observes Start to End, preserves user breakpoints, and cleans up cancellation/incomplete runs", async function () {
    this.timeout(60_000);
    assert.strictEqual(vscode.debug.activeDebugSession, undefined, "test must not interfere with an existing debug session");
    const extension = vscode.extensions.getExtension("ppsssj.cogic");
    assert.ok(extension, "Cogic extension must be available in the Extension Host");
    const fixture = path.join(extension.extensionPath, "e2e", "p22-runtime-observation", "fixture.cjs");
    const graph = fixtureGraph(fixture);
    const userBreakpoint = new vscode.SourceBreakpoint(
      new vscode.Location(vscode.Uri.file(fixture), new vscode.Position(fixtureLine.middle + 1, 2)),
    );

    const launch = async (args: string[] = []) => {
      const started = await vscode.debug.startDebugging(undefined, {
        name: "Cogic isolated runtime observation fixture",
        type: "node",
        request: "launch",
        program: fixture,
        args,
        cwd: path.dirname(fixture),
        console: "internalConsole",
        stopOnEntry: true,
        autoAttachChildProcesses: false,
      });
      assert.strictEqual(started, true, "VS Code must start the isolated Node debug fixture");
      const session = vscode.debug.activeDebugSession;
      assert.ok(session);
      await waitForActiveFrame(session.id);
      return session;
    };

    // First run: a user-owned breakpoint at middle is reused, never removed by Cogic.
    vscode.debug.addBreakpoints([userBreakpoint]);
    const session = await launch(["end-first"]);
    const bridge = new RuntimeDebugBridge(() => undefined);
    const lifecycle = new RuntimeObservationLifecycle(bridge);
    try {
      const state = await lifecycle.start({
        graph,
        graphRevision: "fixture-v1",
        graphDepth: 2,
        startNodeId: "begin",
        endNodeId: "finish",
      });
      assert.strictEqual(state.status, "Waiting for Start");
      assert.strictEqual(state.start?.breakpointOwned, true);
      assert.strictEqual(state.end?.breakpointOwned, true);
      await continueOwnThread(session);
      await waitFor(() => lifecycle.getState().endBeforeStartCount === 1, "End hit before Start is ignored");
      assert.strictEqual(lifecycle.getState().status, "Waiting for Start");
      await continueOwnThread(session);
      await waitFor(() => lifecycle.getState().status === "Observing", "Start breakpoint observation");
      assert.strictEqual(lifecycle.getState().start?.breakpoint, "verified");
      await continueOwnThread(session);
      await waitFor(() => lifecycle.getState().snapshots.length >= 2, "intermediate user breakpoint snapshot");
      assert.strictEqual(lifecycle.getState().status, "Observing");
      await continueOwnThread(session);
      await waitFor(() => lifecycle.getState().status === "Completed", "End breakpoint completion");
      const completed = lifecycle.getState();
      assert.strictEqual(completed.endBeforeStartCount, 1);
      assert.strictEqual(completed.end?.breakpoint, "verified");
      assert.ok(completed.snapshots.length >= 3);
      assert.ok(completed.snapshots.some(({ observation }) => observation.mappings.some((mapping) => mapping.nodeId === "middle")));
      assert.ok(vscode.debug.breakpoints.includes(userBreakpoint), "the pre-existing user breakpoint remains installed");
      assert.ok(!vscode.debug.breakpoints.some((breakpoint) => breakpoint instanceof vscode.SourceBreakpoint &&
        breakpoint.location.uri.fsPath === fixture &&
        (breakpoint.location.range.start.line === fixtureLine.begin + 1 || breakpoint.location.range.start.line === fixtureLine.finish + 1)),
      "Cogic-owned Start/End breakpoints are removed after completion");
    } finally {
      lifecycle.dispose();
      bridge.dispose();
      if (currentDebugSessionId() === session.id) {await vscode.debug.stopDebugging(session);}
      vscode.debug.removeBreakpoints([userBreakpoint]);
    }

    // Second run: End is never reached and session termination is Incomplete, not Completed.
    const noEndSession = await launch(["no-end"]);
    const noEndBridge = new RuntimeDebugBridge(() => undefined);
    const noEndLifecycle = new RuntimeObservationLifecycle(noEndBridge);
    try {
      const state = await noEndLifecycle.start({
        graph,
        graphRevision: "fixture-v1-no-end",
        graphDepth: 2,
        startNodeId: "beginWithoutEnd",
        endNodeId: "finish",
      });
      assert.strictEqual(state.status, "Waiting for Start");
      await continueOwnThread(noEndSession);
      await waitFor(() => noEndLifecycle.getState().status === "Observing", "Start in no-End fixture path");
      await continueOwnThread(noEndSession);
      await waitFor(() => noEndLifecycle.getState().status === "Incomplete", "session termination before End");
      assert.notStrictEqual(noEndLifecycle.getState().status, "Completed");
      assert.strictEqual(noEndLifecycle.getState().end?.breakpoint, "unverified");
    } finally {
      noEndLifecycle.dispose();
      noEndBridge.dispose();
      if (currentDebugSessionId() === noEndSession.id) {await vscode.debug.stopDebugging(noEndSession);}
    }

    // Third run: Start=End completes at its first verified hit and never auto-resumes.
    const sameEndpointSession = await launch();
    const sameEndpointBridge = new RuntimeDebugBridge(() => undefined);
    const sameEndpointLifecycle = new RuntimeObservationLifecycle(sameEndpointBridge);
    try {
      const state = await sameEndpointLifecycle.start({
        graph,
        graphRevision: "fixture-v1-same-endpoint",
        graphDepth: 2,
        startNodeId: "begin",
        endNodeId: "begin",
      });
      assert.strictEqual(state.status, "Waiting for Start");
      await continueOwnThread(sameEndpointSession);
      await waitFor(() => sameEndpointLifecycle.getState().status === "Completed", "Start=End completion");
      assert.strictEqual(sameEndpointLifecycle.getState().snapshots.length, 1);
      assert.strictEqual(currentDebugSessionId(), sameEndpointSession.id, "completion must leave the user's paused session alive");
    } finally {
      sameEndpointLifecycle.dispose();
      sameEndpointBridge.dispose();
      if (currentDebugSessionId() === sameEndpointSession.id) {await vscode.debug.stopDebugging(sameEndpointSession);}
    }

    // Fourth run: explicit cancellation removes only Cogic breakpoints and leaves the session paused/alive.
    const cancelSession = await launch();
    const cancelBridge = new RuntimeDebugBridge(() => undefined);
    const cancelLifecycle = new RuntimeObservationLifecycle(cancelBridge);
    try {
      const state = await cancelLifecycle.start({
        graph,
        graphRevision: "fixture-v1-cancel",
        graphDepth: 2,
        startNodeId: "begin",
        endNodeId: "finish",
      });
      assert.strictEqual(state.status, "Waiting for Start");
      cancelLifecycle.cancel("fixture-cancel");
      assert.strictEqual(cancelLifecycle.getState().status, "Cancelled");
      assert.strictEqual(currentDebugSessionId(), cancelSession.id, "cancellation must not terminate the user's debug session");
      assert.ok(vscode.debug.activeStackItem, "cancellation must not resume the paused debug session");
      assert.ok(!vscode.debug.breakpoints.some((breakpoint) => breakpoint instanceof vscode.SourceBreakpoint &&
        breakpoint.location.uri.fsPath === fixture &&
        (breakpoint.location.range.start.line === fixtureLine.begin + 1 || breakpoint.location.range.start.line === fixtureLine.finish + 1)));
    } finally {
      cancelLifecycle.dispose();
      cancelBridge.dispose();
      if (currentDebugSessionId() === cancelSession.id) {await vscode.debug.stopDebugging(cancelSession);}
    }
  });
});
