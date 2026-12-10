import * as assert from "assert";
import * as path from "path";
import * as vscode from "vscode";
import type { GraphNode, GraphPayload } from "../shared/protocol";
import { RuntimeDebugBridge } from "../panel/runtimeDebug";
import { RuntimeObservationLifecycle } from "../runtime/runtimeObservationLifecycle";

const fixtureLine = {
  entry: 0,
  begin: 2,
  middle: 7,
  finish: 11,
  beginWithoutEnd: 15,
  middleWithoutEnd: 19,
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
    symbol("begin", file, fixtureLine.begin, fixtureLine.begin + 3),
    symbol("middle", file, fixtureLine.middle, fixtureLine.middle + 2),
    symbol("finish", file, fixtureLine.finish, fixtureLine.finish + 2),
    symbol("beginWithoutEnd", file, fixtureLine.beginWithoutEnd, fixtureLine.beginWithoutEnd + 2),
    symbol("middleWithoutEnd", file, fixtureLine.middleWithoutEnd, fixtureLine.middleWithoutEnd + 2),
  ];
  return {
    nodes,
    edges: [
      { id: "begin-middle", kind: "calls", source: "begin", target: "middle" },
      { id: "middle-finish", kind: "calls", source: "middle", target: "finish" },
    ],
  };
}

// Diagnostics only (appended to assertion messages): what VS Code reports as breakpoints at the moment of a failure.
function bpDump() {
  return JSON.stringify(vscode.debug.breakpoints.map((bp) => bp instanceof vscode.SourceBreakpoint
    ? { id: bp.id.slice(0, 8), enabled: bp.enabled, cond: bp.condition ?? null, hit: bp.hitCondition ?? null, log: bp.logMessage ?? null, line: bp.location.range.start.line, col: bp.location.range.start.character }
    : { id: bp.id.slice(0, 8), other: true }));
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitFor(predicate: () => boolean | Promise<boolean>, label: string | (() => string), timeoutMs = 10_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await predicate()) {return;}
    await delay(40);
  }
  assert.fail(`Timed out waiting for ${typeof label === "function" ? label() : label}`);
}

async function waitForPausedSession(getSessions: () => vscode.DebugSession[]) {
  let paused: { session: vscode.DebugSession; threadId: number } | undefined;
  let lastDiagnostic = "No DAP thread response yet";
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    for (const session of [...getSessions()].reverse()) {
      try {
        const response = await session.customRequest("threads");
        const threads = Array.isArray(response?.threads) ? response.threads : [];
        lastDiagnostic = `session=${session.id}; threads=${JSON.stringify(threads)}`;
        for (const thread of threads) {
          if (typeof thread.id !== "number") {continue;}
          const stack = await session.customRequest("stackTrace", { threadId: thread.id, startFrame: 0, levels: 1 });
          if (Array.isArray(stack?.stackFrames) && stack.stackFrames.length > 0) {
            paused = { session, threadId: thread.id };
            break;
          }
          lastDiagnostic = `session=${session.id}; thread=${thread.id}; stack=${JSON.stringify(stack)}`;
        }
      } catch (error) {
        lastDiagnostic = `session=${session.id}; ${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}`;
      }
      if (paused) {break;}
    }
    if (paused) {break;}
    await delay(40);
  }
  if (!paused) {assert.fail(`Timed out waiting for DAP paused stack; ${lastDiagnostic}`);}
  return paused!;
}

async function continueOwnThread(session: vscode.DebugSession, threadId: number) {
  await session.customRequest("continue", { threadId });
}

function currentDebugSessionId() {
  return (vscode.debug.activeDebugSession as vscode.DebugSession | undefined)?.id;
}

function watchBreakpointBinding() {
  const verified = new Set<string>();
  const verificationTracker = vscode.debug.registerDebugAdapterTrackerFactory("*", {
    createDebugAdapterTracker: session => ({
      onDidSendMessage: message => {
        const bp = message?.body?.breakpoint;
        if (message.event === "breakpoint" && bp?.verified) {verified.add(session.id + ":" + bp.line);}
        // The adapter may report an already-resolvable location as verified in the setBreakpoints response, with no later
        // "breakpoint" event; both are the same fact (the breakpoint is bound), so both count.
        if (message.type === "response" && message.command === "setBreakpoints" && Array.isArray(message.body?.breakpoints)) {
          for (const item of message.body.breakpoints) {if (item?.verified && typeof item.line === "number") {verified.add(session.id + ":" + item.line);}}
        }
      },
    }),
  });
  return {
    dispose: () => verificationTracker.dispose(),
    wait: (session: vscode.DebugSession, state: ReturnType<RuntimeObservationLifecycle["getState"]>) =>
      waitFor(() => [state.start, state.end].every(endpoint => endpoint && verified.has(session.id + ":" + (endpoint.line + 1))), () => `Start and End breakpoint verification; wanted=${JSON.stringify([state.start, state.end].map((e) => e && session.id + ":" + (e.line + 1)))} verifiedEvents=${JSON.stringify([...verified])} breakpoints=${bpDump()}`),
  };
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
      const entryBreakpoint = new vscode.SourceBreakpoint(
        new vscode.Location(vscode.Uri.file(fixture), new vscode.Position(fixtureLine.entry, 0)),
      );
      const observedSessions: vscode.DebugSession[] = [];
      const startListener = vscode.debug.onDidStartDebugSession((session) => observedSessions.push(session));
      vscode.debug.addBreakpoints([entryBreakpoint]);
      try {
        const started = await vscode.debug.startDebugging(undefined, {
          name: "Cogic isolated runtime observation fixture",
          type: "pwa-node",
          request: "launch",
          program: fixture,
          args,
          cwd: path.dirname(fixture),
          console: "internalConsole",
          stopOnEntry: false,
          autoAttachChildProcesses: false,
        });
        assert.strictEqual(started, true, "VS Code must start the isolated Node debug fixture");
        const paused = await waitForPausedSession(() => {
          const active = vscode.debug.activeDebugSession;
          return [...observedSessions, ...(active ? [active] : [])]
            .filter((session, index, all) => all.findIndex((item) => item.id === session.id) === index);
        });
        return paused;
      } finally {
        startListener.dispose();
        vscode.debug.removeBreakpoints([entryBreakpoint]);
      }
    };

    // Isolate the same-endpoint case when requested so a DAP failure is not
    // obscured by the preceding multi-session lifecycle scenarios.
    if (process.env.COGIC_RUNTIME_START_END_ONLY === "1") {
      const sameEndpointBridge = new RuntimeDebugBridge(() => undefined);
      const sameEndpointLifecycle = new RuntimeObservationLifecycle(sameEndpointBridge);
      const receivedSnapshots: unknown[] = [];
      const dapEvents: unknown[] = [];
      const snapshotSubscription = sameEndpointBridge.onStackSnapshot((snapshot) => receivedSnapshots.push(snapshot));
      const trackerRegistration = vscode.debug.registerDebugAdapterTrackerFactory("*", {
        createDebugAdapterTracker: (debugSession) => ({
          onWillReceiveMessage: (message: any) => {
            if (message?.type === "request" && message.command === "setBreakpoints") {
              dapEvents.push({ direction: "request", sessionId: debugSession.id, command: message.command, source: message.arguments?.source, breakpoints: message.arguments?.breakpoints });
            }
          },
          onDidSendMessage: (message: any) => {
            if (message?.type === "event" && ["stopped", "continued", "exited", "terminated", "breakpoint"].includes(message.event)) {
              dapEvents.push({ direction: "event", sessionId: debugSession.id, event: message.event, body: message.body });
            }
            if (message?.type === "response" && message.command === "setBreakpoints") {
              dapEvents.push({ direction: "response", sessionId: debugSession.id, command: message.command, body: message.body, success: message.success });
            }
          },
        }),
      });
      let sameEndpointSession: vscode.DebugSession | undefined;
      try {
        const launched = await launch();
        sameEndpointSession = launched.session;
        const state = await sameEndpointLifecycle.start({
          graph,
          graphRevision: "fixture-v1-same-endpoint-isolated",
          graphDepth: 2,
          startNodeId: "begin",
          endNodeId: "begin",
        });
        assert.strictEqual(state.status, "Waiting for Start");
        await waitFor(
          () => dapEvents.some((event: any) => state.start?.line !== undefined && event.direction === "event" && event.event === "breakpoint" && event.body?.breakpoint?.verified === true && event.body?.breakpoint?.line === state.start.line + 1),
          () => `endpoint breakpoint binding; endpoint=${JSON.stringify(state.start)}; dap=${JSON.stringify(dapEvents)}`,
        );
        await continueOwnThread(sameEndpointSession, launched.threadId);
        await waitFor(
          () => sameEndpointLifecycle.getState().status === "Completed",
          () => `Start=End completion; state=${JSON.stringify(sameEndpointLifecycle.getState())}; snapshots=${JSON.stringify(receivedSnapshots)}; dap=${JSON.stringify(dapEvents)}; payload=${JSON.stringify(sameEndpointBridge.getLastPayload())}; breakpoints=${JSON.stringify(vscode.debug.breakpoints.map((item) => ({ id: item.id, line: item instanceof vscode.SourceBreakpoint ? item.location.range.start.line : undefined, file: item instanceof vscode.SourceBreakpoint ? item.location.uri.fsPath : undefined })))}; activeSession=${vscode.debug.activeDebugSession?.id}; targetSession=${sameEndpointSession?.id}`,
        );
        assert.strictEqual(sameEndpointLifecycle.getState().snapshots.length, 1);
        assert.strictEqual(sameEndpointLifecycle.getState().start?.breakpoint, "verified");
        assert.strictEqual(sameEndpointLifecycle.getState().end?.breakpoint, "verified");
        assert.strictEqual(currentDebugSessionId(), sameEndpointSession.id);
      } finally {
        snapshotSubscription.dispose();
        trackerRegistration.dispose();
        sameEndpointLifecycle.dispose();
        sameEndpointBridge.dispose();
        if (sameEndpointSession && currentDebugSessionId() === sameEndpointSession.id) {await vscode.debug.stopDebugging(sameEndpointSession);}
      }
      return;
    }

    // First run: a user-owned breakpoint at middle is reused, never removed by Cogic.
    vscode.debug.addBreakpoints([userBreakpoint]);
    const bridge = new RuntimeDebugBridge(() => undefined);
    const lifecycle = new RuntimeObservationLifecycle(bridge);
    const binding = watchBreakpointBinding();
    let session: vscode.DebugSession | undefined;
    try {
      const launched = await launch(["end-first"]);
      session = launched.session;
      const { threadId } = launched;
      const location = new vscode.Location(vscode.Uri.file(fixture), new vscode.Position(fixtureLine.begin + 1, 2));
      const preConflictIds = vscode.debug.breakpoints.map((bp) => bp.id).sort();
      const conflicting = [
        new vscode.SourceBreakpoint(location, false),
        new vscode.SourceBreakpoint(location, true, "false"),
        new vscode.SourceBreakpoint(location, true, undefined, "2"),
        new vscode.SourceBreakpoint(location, true, undefined, undefined, "log"),
      ];
      for (const breakpoint of conflicting) {
        vscode.debug.addBreakpoints([breakpoint]);
        try {
          const rejected = await lifecycle.start({ graph, graphRevision: "fixture-v1", graphDepth: 2, startNodeId: "begin", endNodeId: "finish", requestId: "conflict" });
          assert.strictEqual(rejected.status, "Error");
          assert.match(rejected.reason ?? "", /conflicting-user-breakpoint/);
          assert.strictEqual(rejected.requestId, "conflict");
          assert.strictEqual(rejected.sessionId, session.id);
          assert.ok(vscode.debug.breakpoints.includes(breakpoint), "the user's conflicting breakpoint remains installed");
        } finally { vscode.debug.removeBreakpoints([breakpoint]); }
        // VS Code applies a removal to vscode.debug.breakpoints asynchronously (the host echoes the earlier add): wait until the
        // list is back to what it was before the next start reads it. The lifecycle's response is what is asserted above.
        await waitFor(() => !vscode.debug.breakpoints.includes(breakpoint) && JSON.stringify(vscode.debug.breakpoints.map((bp) => bp.id).sort()) === JSON.stringify(preConflictIds), () => `removal of the conflicting breakpoint; baseline=${JSON.stringify(preConflictIds)} current=${bpDump()}`);
        await delay(200); // a late host echo of the earlier add would reappear within this window
        await waitFor(() => JSON.stringify(vscode.debug.breakpoints.map((bp) => bp.id).sort()) === JSON.stringify(preConflictIds), () => `late echo of the conflicting breakpoint; baseline=${JSON.stringify(preConflictIds)} current=${bpDump()}`);
      }
      const state = await lifecycle.start({
        graph,
        graphRevision: "fixture-v1",
        graphDepth: 2,
        startNodeId: "begin",
        endNodeId: "finish",
      });
      assert.strictEqual(state.status, "Waiting for Start", `observation start failed: ${state.reason ?? "no reason supplied"}; breakpoints=${bpDump()}`);
      assert.strictEqual(state.start?.breakpointOwned, true);
      assert.strictEqual(state.end?.breakpointOwned, true);
      await binding.wait(session, state);
      await continueOwnThread(session, threadId);
      await waitFor(
        () => lifecycle.getState().endBeforeStartCount === 1,
        () => `End hit before Start is ignored; observation=${JSON.stringify({ status: lifecycle.getState().status, reason: lifecycle.getState().reason, start: lifecycle.getState().start, end: lifecycle.getState().end, endBeforeStartCount: lifecycle.getState().endBeforeStartCount, snapshots: lifecycle.getState().snapshots.length })}; runtime=${JSON.stringify(bridge.getLastPayload())}`,
      );
      assert.strictEqual(lifecycle.getState().status, "Waiting for Start");
      await continueOwnThread(session, threadId);
      await waitFor(() => lifecycle.getState().status === "Observing", () => `Start breakpoint observation; state=${JSON.stringify({ status: lifecycle.getState().status, reason: lifecycle.getState().reason, start: lifecycle.getState().start, end: lifecycle.getState().end })} breakpoints=${bpDump()}`);
      assert.strictEqual(lifecycle.getState().start?.breakpoint, "verified");
      assert.strictEqual(await lifecycle.stepInOnce(), true, "an explicit step request is accepted only while observing");
      await waitFor(() => lifecycle.getState().snapshots.some(sample => sample.observation.relations.some(r => r.staticEdgeIds.includes("begin-middle"))), "sampled step into middle");
      assert.strictEqual(lifecycle.getState().status, "Observing");
      await continueOwnThread(session, threadId);
      await waitFor(() => lifecycle.getState().status === "Completed", "End breakpoint completion");
      const completed = lifecycle.getState();
      assert.ok(completed.snapshots.some(sample => sample.observation.relations.some(r => r.staticEdgeIds.includes("middle-finish"))));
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
      binding.dispose();
      lifecycle.dispose();
      bridge.dispose();
      if (session && currentDebugSessionId() === session.id) {await vscode.debug.stopDebugging(session);}
      vscode.debug.removeBreakpoints([userBreakpoint]);
    }
    if (process.env.COGIC_RUNTIME_INTERMEDIATE_ONLY === "1") {return;}


    // Second run: End is never reached and session termination is Incomplete, not Completed.
    const noEndBridge = new RuntimeDebugBridge(() => undefined);
    const noEndLifecycle = new RuntimeObservationLifecycle(noEndBridge);
    const noEndBinding = watchBreakpointBinding();
    let noEndSession: vscode.DebugSession | undefined;
    try {
      const launched = await launch(["no-end"]);
      noEndSession = launched.session;
      const noEndThreadId = launched.threadId;
      const state = await noEndLifecycle.start({
        graph,
        graphRevision: "fixture-v1-no-end",
        graphDepth: 2,
        startNodeId: "beginWithoutEnd",
        endNodeId: "finish",
      });
      assert.strictEqual(state.status, "Waiting for Start");
      await noEndBinding.wait(noEndSession, state);
      await continueOwnThread(noEndSession, noEndThreadId);
      await waitFor(
        () => noEndLifecycle.getState().status === "Observing",
        () => `Start in no-End fixture path; observation=${JSON.stringify({ status: noEndLifecycle.getState().status, reason: noEndLifecycle.getState().reason, start: noEndLifecycle.getState().start, end: noEndLifecycle.getState().end, snapshots: noEndLifecycle.getState().snapshots.length })}; debug=${JSON.stringify(noEndBridge.getLastPayload())}`,
      );
      await continueOwnThread(noEndSession, noEndThreadId);
      await waitFor(() => noEndLifecycle.getState().status === "Incomplete", "session termination before End");
      assert.notStrictEqual(noEndLifecycle.getState().status, "Completed");
      assert.strictEqual(noEndLifecycle.getState().end?.breakpoint, "unverified");
    } finally {
      noEndBinding.dispose();
      noEndLifecycle.dispose();
      noEndBridge.dispose();
      if (noEndSession && currentDebugSessionId() === noEndSession.id) {await vscode.debug.stopDebugging(noEndSession);}
    }

    // Third run: Start=End completes at its first verified hit and never auto-resumes.
    const sameEndpointBridge = new RuntimeDebugBridge(() => undefined);
    const sameEndpointLifecycle = new RuntimeObservationLifecycle(sameEndpointBridge);
    const sameEndpointBinding = watchBreakpointBinding();
    let sameEndpointSession: vscode.DebugSession | undefined;
    try {
      const launched = await launch();
      sameEndpointSession = launched.session;
      const sameEndpointThreadId = launched.threadId;
      const state = await sameEndpointLifecycle.start({
        graph,
        graphRevision: "fixture-v1-same-endpoint",
        graphDepth: 2,
        startNodeId: "begin",
        endNodeId: "begin",
      });
      assert.strictEqual(state.status, "Waiting for Start");
      await sameEndpointBinding.wait(sameEndpointSession, state);
      await continueOwnThread(sameEndpointSession, sameEndpointThreadId);
      await waitFor(() => sameEndpointLifecycle.getState().status === "Completed", "Start=End completion");
      assert.strictEqual(sameEndpointLifecycle.getState().snapshots.length, 1);
      assert.strictEqual(currentDebugSessionId(), sameEndpointSession.id, "completion must leave the user's paused session alive");
    } finally {
      sameEndpointBinding.dispose();
      sameEndpointLifecycle.dispose();
      sameEndpointBridge.dispose();
      if (sameEndpointSession && currentDebugSessionId() === sameEndpointSession.id) {await vscode.debug.stopDebugging(sameEndpointSession);}
    }

    // Fourth run: explicit cancellation removes only Cogic breakpoints and leaves the session paused/alive.
    const cancelBridge = new RuntimeDebugBridge(() => undefined);
    const cancelLifecycle = new RuntimeObservationLifecycle(cancelBridge);
    let cancelSession: vscode.DebugSession | undefined;
    try {
      const launched = await launch();
      cancelSession = launched.session;
      const baselineIds = vscode.debug.breakpoints.map(bp => bp.id).sort();
      let transientSelectionLoss = 0;
      for (let cycle = 0; cycle < 24; cycle++) {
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
        // P24-C: the direct evidence that the thread was not resumed is the adapter's own answer, not the workbench's selection state
        // (activeStackItem is UI state and can be momentarily cleared while the call-stack view refreshes after a breakpoint change).
        // 1) The thread must still be stopped: a stackTrace for it returns frames. 2) The selection must come back within 3 s.
        const stillStopped = await (async () => {
          try {
            const threads = (await cancelSession!.customRequest("threads"))?.threads ?? [];
            for (const th of threads) { const st = await cancelSession!.customRequest("stackTrace", { threadId: th.id, startFrame: 0, levels: 1 }); if (Array.isArray(st?.stackFrames) && st.stackFrames.length) { return true; } }
          } catch { /* not stopped, or the request failed */ }
          return false;
        })();
        assert.ok(stillStopped, `cancellation must not resume the paused debug session: the adapter reports no stopped thread (cycle ${cycle + 1}, session ${cancelSession.id}, breakpoints=${bpDump()})`);
        const selectedImmediately = Boolean(vscode.debug.activeStackItem);
        await waitFor(() => Boolean(vscode.debug.activeStackItem), () => `active stack item after cancellation (cycle ${cycle + 1}); the thread is still stopped per DAP, so this is workbench selection state`, 3000);
        if (!selectedImmediately) { transientSelectionLoss += 1; console.log(`P24-C diagnostic: activeStackItem was undefined right after cancel in cycle ${cycle + 1} and recovered; DAP thread stayed stopped`); }
        await waitFor(
          () => JSON.stringify(vscode.debug.breakpoints.map(bp => bp.id).sort()) === JSON.stringify(baselineIds),
          () => `breakpoint cleanup after cycle ${cycle + 1}; baseline=${JSON.stringify(baselineIds)} current=${JSON.stringify(vscode.debug.breakpoints.map(bp => bp.id))}`,
        );
      }
      console.log(`P24-C diagnostic: 24 cancel cycles, activeStackItem transiently undefined in ${transientSelectionLoss}`);
    } finally {
      cancelLifecycle.dispose();
      cancelBridge.dispose();
      if (cancelSession && currentDebugSessionId() === cancelSession.id) {await vscode.debug.stopDebugging(cancelSession);}
    }
  });
});
