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

test("PRL-D2: a stop that happened before Start observation is not sampled", { todo: "PRL-D2" }, async () => {
  const t = await setup();
  await t.stop(); await t.reply(atStart);
  await t.lifecycle.start(request);
  // The user selects a frame of the same, older stop.
  t.host.events.stackItem.fire({ session: t.s1, threadId: 1, frameId: 1 });
  await t.flush(); await t.reply(atStart);
  assert.equal(t.state().status, "Waiting for Start");
  assert.equal(t.state().snapshots.length, 0);
});
