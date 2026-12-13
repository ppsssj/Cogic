// I08: production RuntimeDebugBridge + RuntimeObservationLifecycle with controlled DAP replies.
// The bridge's 30 ms debounce runs on mocked timers.
import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { deferred, load, settle } from "./harness.mjs";

const file = "/ws/a.ts";
const source = "function begin() {\n  work();\n}\nfunction finish() {\n  work();\n}\n";
const symbol = (id, line) => ({ id, kind: "function", name: id, file, range: { start: { line, character: 0 }, end: { line: line + 2, character: 1 } } });
const graph = { nodes: [symbol("begin", 0), symbol("finish", 3)], edges: [] };
const request = { requestId: "obs-1", graph, graphRevision: "r1", graphDepth: 0, startNodeId: "begin", endNodeId: "finish" };
const at = (line) => ({ stackFrames: [{ id: line, name: "f", source: { path: file }, line: line + 1, column: 3 }], totalFrames: 1 });
const atStart = at(1);
const atEnd = at(4);

async function setup() {
  mock.timers.reset();
  mock.timers.enable({ apis: ["setTimeout"] });
  const host = await load();
  host.sources.set(file, source);
  const { debug } = host.vscode;
  const stacks = [];
  const session = (id) => ({
    id, name: id, type: "node",
    customRequest(command) {
      if (command !== "stackTrace") return Promise.resolve({});
      const gate = deferred();
      stacks.push(gate);
      return gate.promise;
    },
  });
  const s1 = session("s1");
  const s2 = session("s2");
  debug.activeDebugSession = s1;
  const bridge = new host.RuntimeDebugBridge(() => {});
  const lifecycle = new host.RuntimeObservationLifecycle(bridge);
  const emitted = [];
  bridge.onStackSnapshot((snapshot) => emitted.push(snapshot));
  const trackers = new Map([s1, s2].map((s) => [s.id, host.trackers[0].createDebugAdapterTracker(s)]));
  const flush = async () => { mock.timers.tick(30); await settle(); };
  const event = (s, name, body) => trackers.get(s.id).onDidSendMessage({ type: "event", event: name, body });
  const stop = async (threadId = 1, reason = "breakpoint", s = s1) => { event(s, "stopped", { threadId, reason }); await flush(); };
  const reply = async (body, index = stacks.length - 1) => { stacks[index].resolve(body); await settle(); };
  return { host, debug, s1, s2, stacks, emitted, lifecycle, event, stop, reply, flush, state: () => lifecycle.getState() };
}

test("control: stops received after Start observation move Waiting -> Observing -> Completed", async () => {
  const t = await setup();
  await t.lifecycle.start(request);
  await t.stop(); await t.reply(atStart);
  assert.equal(t.state().status, "Observing");
  await t.stop(); await t.reply(atEnd);
  assert.equal(t.state().status, "Completed");
  assert.equal(t.state().snapshots.length, 2);
  assert.deepEqual(t.debug.breakpoints, []);
});

test("late stackTrace reply after a session switch is not recorded", async () => {
  const t = await setup();
  await t.lifecycle.start(request);
  await t.stop();
  t.debug.activeDebugSession = t.s2;
  t.host.events.activeSession.fire(t.s2);
  await t.reply(atStart, 0);
  assert.equal(t.emitted.length, 0);
  assert.equal(t.state().status, "Cancelled");
  assert.equal(t.state().snapshots.length, 0);
});

test("late stackTrace reply after continued is not recorded", async () => {
  const t = await setup();
  await t.lifecycle.start(request);
  await t.stop();
  t.event(t.s1, "continued", {});
  await t.reply(atStart);
  assert.equal(t.emitted.length, 0);
  assert.equal(t.state().status, "Waiting for Start");
});

test("stops replying in reverse order record only the newest", async () => {
  const t = await setup();
  await t.lifecycle.start(request);
  await t.stop();
  await t.stop();
  await t.reply(atStart, 1);
  await t.reply(atStart, 0);
  assert.equal(t.state().snapshots.length, 1);
});

test("another thread's stop and a repeated frame selection are ignored while observing", async () => {
  const t = await setup();
  await t.lifecycle.start(request);
  await t.stop(1); await t.reply(atStart);
  await t.stop(2); await t.reply(atEnd);
  assert.equal(t.state().status, "Observing");
  await t.stop(1); await t.reply(atStart);
  t.host.events.stackItem.fire({ session: t.s1, threadId: 1, frameId: 1 });
  await t.flush(); await t.reply(atStart);
  assert.equal(t.state().snapshots.length, 2);
});

test("a previous request's in-flight reply cannot fill the next request after continued", async () => {
  const t = await setup();
  await t.lifecycle.start(request);
  await t.stop();
  t.event(t.s1, "continued", {});
  await t.lifecycle.start({ ...request, requestId: "obs-2" });
  await t.reply(atStart, 0);
  assert.equal(t.state().requestId, "obs-2");
  assert.equal(t.state().snapshots.length, 0);
});

test("cancel during endpoint resolution registers no breakpoint", async () => {
  const t = await setup();
  const pending = t.lifecycle.start(request);
  t.lifecycle.cancel();
  await pending;
  assert.deepEqual(t.host.log.added, []);
});

test("source edit during Observing cancels and removes owned breakpoints", async () => {
  const t = await setup();
  await t.lifecycle.start(request);
  await t.stop(); await t.reply(atStart);
  t.host.events.textChange.fire({ document: { uri: t.host.vscode.Uri.file(file) } });
  assert.equal(t.state().status, "Cancelled");
  assert.equal(t.state().reason, "endpoint-source-changed");
  assert.deepEqual(t.debug.breakpoints, []);
});

test("session end alone is Incomplete, user cancel is Cancelled", async () => {
  const ended = await setup();
  await ended.lifecycle.start(request);
  ended.debug.activeDebugSession = undefined;
  ended.host.events.activeSession.fire(undefined);
  ended.host.events.terminateSession.fire(ended.s1);
  assert.equal(ended.state().status, "Incomplete");
  const cancelled = await setup();
  await cancelled.lifecycle.start(request);
  cancelled.lifecycle.cancel();
  assert.equal(cancelled.state().status, "Cancelled");
});

test("PRL-C1 (order assumed, not observed in VS Code): active switch before terminate still ends Incomplete", { todo: "PRL-C1" }, async () => {
  const t = await setup();
  await t.lifecycle.start(request);
  t.debug.activeDebugSession = t.s2;
  t.host.events.activeSession.fire(t.s2);
  t.host.events.terminateSession.fire(t.s1);
  assert.equal(t.state().status, "Incomplete");
});

test("PRL-D2: a stop that happened before Start observation is not sampled", async () => {
  const t = await setup();
  await t.stop(); await t.reply(atStart);
  await t.lifecycle.start(request);
  // The user selects a frame of the same, older stop.
  t.host.events.stackItem.fire({ session: t.s1, threadId: 1, frameId: 1 });
  await t.flush(); await t.reply(atStart);
  assert.equal(t.state().status, "Waiting for Start");
  assert.equal(t.state().snapshots.length, 0);
});

// PRL-01B / D2: collection starts when the observation becomes active; earlier stops never count.
const selectFrame = async (t, threadId = 1) => {
  t.host.events.stackItem.fire({ session: t.s1, threadId, frameId: 1 });
  await t.flush();
};
/** Start an observation whose endpoint source read is held, so stops can arrive during initialization. */
async function initializing(t) {
  const gate = deferred();
  const read = t.host.vscode.workspace.fs.readFile;
  t.host.vscode.workspace.fs.readFile = async (uri) => { await gate.promise; return read(uri); };
  const started = t.lifecycle.start(request);
  return async () => { gate.resolve(); await started; };
}
const untouched = (t) => {
  assert.equal(t.state().status, "Waiting for Start");
  assert.equal(t.state().snapshots.length, 0);
};

test("D2-T01 an earlier stop whose reply arrives after activation is ignored", async () => {
  const t = await setup();
  await t.stop();
  await t.lifecycle.start(request);
  await t.reply(atStart);
  assert.equal(t.emitted.length, 1);
  untouched(t);
});

test("D2-T03 a new Start stop is collected after an ignored one", async () => {
  const t = await setup();
  await t.stop(); await t.reply(atStart);
  await t.lifecycle.start(request);
  await selectFrame(t); await t.reply(atStart);
  untouched(t);
  t.event(t.s1, "continued", {});
  await t.stop(); await t.reply(atStart);
  assert.equal(t.state().status, "Observing");
  assert.equal(t.state().snapshots.length, 1);
});

for (const replyBeforeActivation of [true, false]) {
  test(`D2-T05 a stop during initialization is excluded (reply ${replyBeforeActivation ? "before" : "after"} activation)`, async () => {
    const t = await setup();
    const activate = await initializing(t);
    await t.stop();
    if (replyBeforeActivation) await t.reply(atStart);
    await activate();
    if (!replyBeforeActivation) await t.reply(atStart);
    await selectFrame(t); await t.reply(atStart);
    untouched(t);
  });
}

test("D2-T06 another session's stop is not collected", async () => {
  const t = await setup();
  await t.lifecycle.start(request);
  await t.stop(1, "breakpoint", t.s2);
  for (let i = 0; i < t.stacks.length; i += 1) await t.reply(atStart, i);
  untouched(t);
});

test("D2-T07 while Waiting, the first new Start stop fixes the thread", async () => {
  const t = await setup();
  await t.stop(1); await t.reply(atStart);
  await t.lifecycle.start(request);
  await t.stop(2); await t.reply(atStart);
  assert.equal(t.state().threadId, 2);
  await t.stop(1); await t.reply(atEnd);
  assert.equal(t.state().status, "Observing");
});

test("D2-T08 a cancelled and restarted observation takes a new boundary", async () => {
  const t = await setup();
  await t.lifecycle.start(request);
  await t.stop(); await t.reply(atStart);
  t.lifecycle.cancel();
  await t.lifecycle.start({ ...request, requestId: "obs-2" });
  await selectFrame(t); await t.reply(atStart);
  untouched(t);
  await t.stop(); await t.reply(atStart);
  assert.equal(t.state().status, "Observing");
  assert.equal(t.state().requestId, "obs-2");
});

test("D2-T09 the previous revision's pending reply is dropped after a restart", async () => {
  const t = await setup();
  await t.lifecycle.start(request);
  await t.stop();
  await t.lifecycle.start({ ...request, requestId: "obs-2" });
  await t.reply(atStart);
  assert.equal(t.emitted.length, 1);
  untouched(t);
});
