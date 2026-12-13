import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { buildSync } = require("esbuild");
const { createElement } = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { outputFiles } = buildSync({
  absWorkingDir: fileURLToPath(new URL("../..", import.meta.url)),
  stdin: {
    contents: `
      export { GraphDebuggerControls } from "./webview-ui/src/components/GraphDebuggerControls";
      export * from "./src/graphDebugger/observationProjection";
      export { buildExportSnapshot, graphDataJson } from "./src/shared/exportSnapshot";
      export { buildReportHtml } from "./src/shared/exportReport";
    `,
    resolveDir: fileURLToPath(new URL("../..", import.meta.url)),
  },
  bundle: true,
  format: "cjs",
  jsx: "automatic",
  loader: { ".css": "empty" },
  platform: "node",
  packages: "external",
  write: false,
});
const compiled = { exports: {} };
new Function("require", "module", "exports", outputFiles[0].text)(require, compiled, compiled.exports);
const {
  GraphDebuggerControls, projectObservation, compatibleObservation, observationForRequest,
  buildExportSnapshot, graphDataJson, buildReportHtml,
} = compiled.exports;

const range = { start: { line: 0, character: 0 }, end: { line: 1, character: 0 } };
const nodes = ["a", "b", "c", "d"].map(id => ({ id, name: id, kind: "function", file: `/fixture/${id}.ts`, range }));
const scope = [
  { id: "e1", source: "a", target: "b", kind: "calls" },
  { id: "e2", source: "a", target: "c", kind: "constructs" },
  { id: "e3", source: "b", target: "c", kind: "calls" },
];
const outside = { id: "outside", source: "d", target: "b", kind: "calls" };
const graph = { nodes, edges: [...scope, outside] };
const metricKeys = ["matchesStatic", "staticOnly", "runtimeOnly", "unresolvedObservations", "possiblyObservedStaticRelations"];
const state = (snapshots = [], overrides = {}) => ({
  requestId: "req", sessionId: "session", status: "Completed", graphRevision: "r", graphDepth: 2,
  start: { nodeId: "a" }, end: { nodeId: "c" }, snapshots, ...overrides,
});
function sample({ from = ["a"], to = [], mapped = false, staticEdgeIds = [] } = {}) {
  const status = mapped ? "mapped" : to.length ? "ambiguous" : "unmapped";
  const observedAt = "2026-01-01T00:00:00.000Z";
  return {
    snapshot: { observedAt },
    observation: {
      sessionId: "session", threadId: 1, observedAt,
      mappings: [from, to].map((candidateNodeIds, i) => ({ frameId: i + 1, stackIndex: i, candidateNodeIds })),
      relations: [{
        id: "record", sourceFrameId: 1, targetFrameId: 2, status, staticEdgeIds,
        classification: mapped ? staticEdgeIds.length ? "matches-static" : "runtime-only" : "unresolved",
        sourceNodeId: from[0], targetNodeId: to[0], evidence: "observed-stack-adjacency", observedAt,
      }],
    },
  };
}
const oneToMany = sample({ to: ["b", "c"] });
const onlyE1 = sample({ to: ["b"] });
const confirmed = sample({ to: ["b"], mapped: true, staticEdgeIds: ["e1"] });
const runtimePair = sample({ from: ["a"], to: ["d"], mapped: true });
const reversePair = sample({ from: ["d"], to: ["a"], mapped: true });
const overlayId = 'runtime:["a","d"]';

function counts(result) {
  return [result.observed.size, result.staticOnly.length, result.overlay.length, result.unresolved, result.uncertain.size];
}
for (const [name, samples, expected, observed, staticOnly, uncertain, overlay] of [
  ["T1", [oneToMany], [0, 1, 0, 1, 2], [], ["e3"], ["e1", "e2"], []],
  ["T2", [onlyE1, onlyE1], [0, 2, 0, 2, 1], [], ["e2", "e3"], ["e1"], []],
  ["T3", [oneToMany, confirmed], [1, 1, 0, 1, 1], ["e1"], ["e3"], ["e2"], []],
  ["T3 reversed", [confirmed, oneToMany], [1, 1, 0, 1, 1], ["e1"], ["e3"], ["e2"], []],
  ["T4", [sample()], [0, 3, 0, 1, 0], [], ["e1", "e2", "e3"], [], []],
  ["T5", [runtimePair, runtimePair], [0, 3, 1, 0, 0], [], ["e1", "e2", "e3"], [], [overlayId]],
  ["T5 reverse pair", [runtimePair, reversePair, runtimePair, reversePair], [0, 3, 2, 0, 0], [], ["e1", "e2", "e3"], [], [overlayId, 'runtime:["d","a"]']],
]) {
  test(`${name} projection populations and IDs`, () => {
    const before = JSON.stringify(graph);
    const projection = projectObservation(graph, scope, state(samples));
    assert.deepEqual(counts(projection), expected);
    assert.deepEqual([...projection.observed], observed);
    assert.deepEqual(projection.staticOnly, staticOnly);
    assert.deepEqual([...projection.uncertain], uncertain);
    assert.deepEqual(projection.overlay.map(edge => edge.id), overlay);
    assert.deepEqual([...observed, ...staticOnly, ...uncertain].sort(), ["e1", "e2", "e3"]);
    assert.equal(JSON.stringify(graph), before);
  });
}

function render(runtimeState, projection, overrides = {}) {
  return renderToStaticMarkup(createElement(GraphDebuggerControls, {
    mode: "compare", graph, runtimeState, projection, startId: "a", endId: "c", graphDepth: 2,
    runtimeDebugState: "paused", selectedRelationIds: [], startCandidateIds: new Set(["a"]),
    endCandidateIds: new Set(["c"]), displayedEdgeIds: new Set(), ...overrides,
  }));
}
const values = markup => [...markup.matchAll(/data-metric="[^"]+"[^>]*>.*?<dd>([^<]*)<\/dd>/g)].map(match => match[1]);

test("T6 initial, waiting and incompatible samples use dashes", () => {
  const initial = render(null, null);
  assert.match(initial, /Ready to observe in Runtime/);
  assert.match(initial, /No compatible stack samples yet/);
  assert.deepEqual(values(initial), Array(5).fill("—"));
  const waiting = state([], { status: "Waiting for Start" });
  const markup = render(waiting, projectObservation(graph, scope, waiting));
  assert.match(markup, /Waiting for Start/);
  assert.deepEqual(values(markup), Array(5).fill("—"));
});

test("T7 sampled with no relation records has measurable zeroes", () => {
  const entry = sample();
  entry.observation.relations = [];
  const sampled = state([entry]);
  const markup = render(sampled, projectObservation(graph, scope, sampled));
  assert.match(markup, /samples contain no observation relations/);
  assert.deepEqual(values(markup), ["0", "3", "0", "0", "0"]);
});

test("T8 Cancelled excludes retained samples and Incomplete shows counts and reason", () => {
  const cancelled = state([runtimePair], { status: "Cancelled", reason: "user-cancelled" });
  assert.equal(compatibleObservation(cancelled, "r", 2, "a", "c"), null);
  for (const mode of ["compare", "runtime"]) {
    const markup = render(cancelled, null, { mode });
    assert.match(markup, /Cancelled · user-cancelled/);
    assert.ok(values(markup).every(value => value === "—"));
    assert.doesNotMatch(markup, /Unmapped frame|a → d/);
  }
  const incomplete = state([oneToMany], { status: "Incomplete", reason: "snapshot-limit-reached" });
  assert.equal(compatibleObservation(incomplete, "r", 2, "a", "c"), incomplete);
  const markup = render(incomplete, projectObservation(graph, scope, incomplete));
  assert.match(markup, /Incomplete · The stack sample limit was reached/);
  assert.deepEqual(values(markup), ["0", "1", "0", "1", "2"]);
  const noSamples = state([], { status: "Incomplete", reason: "debug-session-ended-before-end" });
  assert.match(render(noSamples, projectObservation(graph, scope, noSamples)), /The debug session ended before reaching End/);
  assert.deepEqual(values(render(noSamples, projectObservation(graph, scope, noSamples))), Array(5).fill("—"));
});

test("T9 revision, depth, each endpoint, request and session replacement exclude previous projection", () => {
  const prior = state([runtimePair]);
  for (const [request, session, revision, depth, start, end] of [
    ["req", "session", "new", 2, "a", "c"], ["req", "session", "r", 3, "a", "c"],
    ["req", "session", "r", 2, "b", "c"], ["req", "session", "r", 2, "a", "b"],
    ["req", "new", "r", 2, "a", "c"], ["new", "session", "r", 2, "a", "c"],
  ]) {
    const scopes = compatibleObservation(observationForRequest(prior, request, session), revision, depth, start, end);
    assert.equal(scopes, null);
    const markup = render(scopes, null, { selectedRelationIds: [overlayId] });
    assert.deepEqual(values(markup), Array(5).fill("—"));
    assert.doesNotMatch(markup, /a → d/);
    const current = state([oneToMany], {
      requestId: request, sessionId: session, graphRevision: revision, graphDepth: depth,
      start: { nodeId: start }, end: { nodeId: end },
    });
    const fresh = compatibleObservation(observationForRequest(current, request, session), revision, depth, start, end);
    assert.equal(fresh, current);
    assert.deepEqual(values(render(fresh, projectObservation(graph, scope, fresh))), ["0", "1", "0", "1", "2"]);
  }
});

test("T10 selected edge status checks overlay membership and preserves declaration actions", () => {
  const sampled = state([oneToMany, confirmed, runtimePair]);
  const markup = render(sampled, projectObservation(graph, scope, sampled), { selectedRelationIds: ["outside", "e1", "e2", "e3", overlayId] });
  for (const [id, label] of [["outside", "Outside comparison scope"], ["e1", "Static + Runtime"], ["e2", "Candidate static edge"], ["e3", "Static Only"]]) {
    const row = markup.split(`data-edge-id="${id}"`)[1].split("</div>")[0];
    assert.ok(row.includes(`>${label}</span>`));
    assert.match(row, /Open caller.*Open callee/);
  }
  assert.match(markup, /a → d · <span[^>]*>Runtime Only<\/span>/);
  assert.match(markup, /A grouped edge shows green/);
});

function exportInput(mode, observation) {
  return {
    cogicVersion: "0.2.0", exportedAt: "2026-01-01", renderer: "webgl", roots: ["/fixture"], graph, display: null,
    identity: { graphRevision: "r", graphDepth: 2, analysisAt: 0 },
    view: { mode, semanticLevel: null, semanticSetting: "auto", filter: "all", searchQuery: "", rootTarget: null,
      focusedIds: [], theme: "light", collapsedFiles: [], collapsedFolders: [] },
    provenance: null, options: { includeProvenance: false }, title: "Compare fixture", observation,
  };
}
const reportValues = html => [...html.matchAll(/data-metric="[^"]+"><th[^>]*>[^<]+<\/th><td>([^<]*)/g)].map(match => match[1]);

test("T11 compare UI and HTML agree and Runtime omits Compare-only counts", async () => {
  const sampled = state([oneToMany, oneToMany, confirmed, runtimePair], { status: "Incomplete", reason: "snapshot-limit-reached" });
  const projection = projectObservation(graph, scope, sampled);
  const observation = { status: sampled.status, snapshots: sampled.snapshots.length, observedAts: [], ...Object.fromEntries(metricKeys.map((key, i) => [key, counts(projection)[i]])) };
  const compare = buildExportSnapshot(exportInput("compare", observation));
  const { html } = await buildReportHtml(compare, {}, sampled.reason);
  assert.deepEqual(reportValues(html), values(render(sampled, projection)));
  assert.deepEqual(reportValues(html), ["1", "1", "1", "2", "1"]);
  for (const label of ["Relation comparison", "Observation uncertainty", "Unresolved observation relations", "Candidate static edges", "The stack sample limit was reached"]) {
    assert.ok(html.includes(label));
  }
  assert.doesNotMatch(html, /frames that could not be mapped/);
  const runtime = buildExportSnapshot(exportInput("runtime", observation));
  const runtimeHtml = (await buildReportHtml(runtime, {})).html;
  assert.deepEqual(reportValues(runtimeHtml), ["1", "1", "2"]);
  assert.doesNotMatch(runtimeHtml, /Static Only|Candidate static edges/);
  const runtimeUi = render(sampled, projection, { mode: "runtime" });
  assert.deepEqual(values(runtimeUi), ["1"]);
  assert.match(runtimeUi, /Stack samples/);
  assert.doesNotMatch(runtimeUi, /runtime-only observations/);
});

test("T12 existing JSON keys, numerical data and topology survive absent and sampled presentation", async () => {
  const input = exportInput("compare", null);
  const absent = buildExportSnapshot(input);
  assert.equal(JSON.parse(graphDataJson(absent)).analysis.observation, undefined);
  assert.deepEqual(reportValues((await buildReportHtml(absent, {})).html), Array(5).fill("—"));
  const blank = { status: "Waiting for Start", snapshots: 0, observedAts: [], matchesStatic: 0, runtimeOnly: 0, staticOnly: 3, possiblyObservedStaticRelations: 0, unresolvedObservations: 0 };
  const waiting = buildExportSnapshot({ ...input, observation: blank });
  assert.deepEqual(reportValues((await buildReportHtml(waiting, {})).html), Array(5).fill("—"));
  const serialized = JSON.parse(graphDataJson(waiting));
  assert.equal(serialized.schema, "cogic.export.v2");
  const metadata = { kind: "observed-stack-samples", completeTrace: false };
  assert.deepEqual(serialized.analysis.observation, { ...blank, ...metadata });
  const incomplete = { ...blank, status: "Incomplete", snapshots: 2, matchesStatic: 1, runtimeOnly: 1, staticOnly: 1, possiblyObservedStaticRelations: 1, unresolvedObservations: 2 };
  const data = JSON.parse(graphDataJson(buildExportSnapshot({ ...input, observation: incomplete })));
  assert.deepEqual(data.analysis.observation, { ...incomplete, ...metadata });
  assert.deepEqual(data.graph, serialized.graph);
  assert.deepEqual(data.graph.edges.map(({ kind, source, target }) => [kind, source, target]),
    graph.edges.map(({ kind, source, target }) => [kind, source, target]));
});
