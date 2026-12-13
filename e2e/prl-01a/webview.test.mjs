// Webview ownership: production pure functions only. App.tsx itself is not rendered here.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { buildSync } = require("esbuild");
const { outputFiles } = buildSync({
  stdin: {
    contents: `export * from "./src/shared/traceExit"; export * from "./src/shared/requestOwnership"; export * from "./src/graphDebugger/observationProjection";`,
    resolveDir: fileURLToPath(new URL("../..", import.meta.url)),
  },
  bundle: true, format: "cjs", platform: "node", write: false,
});
const compiled = { exports: {} };
new Function("require", "module", "exports", outputFiles[0].text)(require, compiled, compiled.exports);
const { gateActiveResult, ownsLoading, observationForRequest, compatibleObservation } = compiled.exports;

const owner = { latestUserId: "web-B", userPending: true, userSequence: 2, latestAppliedSequence: 0, traceModeActive: false, traceExitBoundary: null };
const result = (requestId, sequence) => ({ requestId, sequence, hasTrace: false, traceRequest: false });

test("L01/L08 an older request neither applies nor releases the newer owner", () => {
  assert.equal(gateActiveResult(result("web-A", 1), owner), "not-owner");
  assert.equal(gateActiveResult(result("web-B", 2), owner), "apply");
  assert.equal(ownsLoading("web-B", "web-A"), false);
});

test("previous request, session, revision, depth and endpoints are rejected", () => {
  const state = { requestId: "obs-2", sessionId: "s2", status: "Completed", graphRevision: "r2", graphDepth: 1, start: { nodeId: "a" }, end: { nodeId: "b" } };
  assert.equal(observationForRequest(state, "obs-2", "s2"), state);
  assert.equal(observationForRequest(state, "obs-1", "s2"), null);
  assert.equal(observationForRequest(state, "obs-2", "s1"), null);
  assert.equal(compatibleObservation(state, "r2", 1, "a", "b"), state);
  for (const args of [["r1", 1, "a", "b"], ["r2", 2, "a", "b"], ["r2", 1, "x", "b"], ["r2", 1, "a", "x"]]) {
    assert.equal(compatibleObservation(state, ...args), null);
  }
  assert.equal(compatibleObservation({ ...state, status: "Cancelled" }, "r2", 1, "a", "b"), null);
});
