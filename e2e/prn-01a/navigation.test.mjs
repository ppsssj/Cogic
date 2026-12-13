import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { graphFixture, fixtures, originalMembers, root } from "./fixture.mjs";
import { assertBadgeEvidence } from "./pointer.mjs";

const require = createRequire(import.meta.url);
const { buildSync } = require("esbuild");
const { createElement } = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const checkout = fileURLToPath(new URL("../..", import.meta.url));
const { outputFiles } = buildSync({
  absWorkingDir: checkout,
  stdin: {
    contents: `
      export * from "./src/shared/semanticProjection";
      export { computeFocusScope, visibleDrawnEdges } from "./src/shared/edgeFocus";
      export { buildExportSnapshot, graphDataJson } from "./src/shared/exportSnapshot";
      export { AggregatePanel } from "./webview-ui/src/components/AggregatePanel";
    `,
    resolveDir: checkout,
  },
  bundle: true, format: "cjs", jsx: "automatic", platform: "node", packages: "external", write: false,
});
const compiled = { exports: {} };
new Function("require", "module", "exports", outputFiles[0].text)(require, compiled, compiled.exports);
const {
  projectEdges, projectNodes, checkEdgePartition, checkDrawnEdgeKinds, levelGroupState, semanticallyHidden,
  recordExplicitGroupToggle, explicitCollapsedPaths, computeFocusScope, visibleDrawnEdges,
  AggregatePanel, buildExportSnapshot, graphDataJson,
} = compiled.exports;

const empty = () => ({ files: new Set(), folders: new Set() });
const collapsed = () => projectEdges(graphFixture(), new Set([fixtures.client, fixtures.service]), new Set(), root);
const noop = () => {};

test("fixed declarations point at fixture source and every relation matches explicit original endpoints", () => {
  const graph = graphFixture();
  assert.equal(graph.nodes.length, 8);
  assert.equal(new Set(graph.nodes.map(node => node.id)).size, 8);
  for (const node of graph.nodes) {
    const lines = fs.readFileSync(node.file, "utf8").split(/\r?\n/);
    if (node.kind !== "file") assert.ok(lines[node.range.start.line].includes(node.name.split(".").at(-1)));
  }
  assert.deepEqual(graph.edges.map(({ id, kind, source, target, referenceContexts }) =>
    [id, kind, source, target, referenceContexts ?? []]), [
    ["call-inspect", "calls", "inspect", "measure", []],
    ["call-follow", "calls", "follow", "measure", []],
    ["ref-type", "references", "inspect", "service", ["type"]],
    ["ref-value", "references", "choose-service", "service", ["type", "value"]],
  ]);
});

test("T06–T08 model projects two sibling badges with a renderer-independent partition", () => {
  const graph = graphFixture();
  const projection = collapsed();
  assert.deepEqual(checkEdgePartition(graph, projection), []);
  assert.deepEqual(checkDrawnEdgeKinds(graph, projection.drawn), []);
  assert.equal(projection.drawn.length, 2);
  for (const edge of projection.drawn) {
    assert.equal(edge.aggregated, true);
    assert.equal(edge.source, "file-client");
    assert.equal(edge.target, "file-service");
    assert.deepEqual(edge.members.map(member => member.id).sort(), originalMembers[edge.kind]);
    for (const member of edge.members) {
      const original = graph.edges.find(item => item.id === member.id);
      assert.deepEqual([member.source, member.target], [original.source, original.target]);
      assert.equal(original.kind, edge.kind);
    }
  }
});

test("T07 static AggregatePanel retains both references and their own contexts", () => {
  const selection = collapsed().drawn.find(edge => edge.kind === "references");
  const markup = renderToStaticMarkup(createElement(AggregatePanel, {
    selection, graph: graphFixture(), activeEdgeId: null, onOpenMember: noop, onClose: noop,
  }));
  assert.match(markup, /data-relation-count="2"/);
  for (const [id, context] of [["ref-type", "Type"], ["ref-value", "Type + Value"]]) {
    const end = markup.indexOf("</li>", markup.indexOf(`data-edge-id="${id}"`));
    const row = markup.slice(markup.indexOf(`data-edge-id="${id}"`), end);
    assert.ok(row.includes(`>${context}</span>`));
    assert.match(row, /aria-label="Go to target Service"/);
  }
});

test("I05 projection distinguishes selection's original ID from a potentially hidden representative", () => {
  const graph = graphFixture();
  const visibleFiles = [fixtures.client, fixtures.service];
  const explicit = explicitCollapsedPaths(recordExplicitGroupToggle([], fixtures.client, false));
  const selectedId = "inspect";
  const user = { files: explicit, folders: new Set() };
  const opened = { files: new Set([fixtures.client]), folders: new Set() };
  const detail = levelGroupState("detail", visibleFiles, empty(), empty(), root);
  const file = levelGroupState("file", visibleFiles, empty(), empty(), root);
  const manualOverride = levelGroupState("file", visibleFiles, user, opened, root);
  const folder = levelGroupState("folder", visibleFiles, empty(), empty(), root);
  const reps = groups => projectNodes(graph, groups.files, groups.folders, root);
  assert.deepEqual(reps(detail).get(selectedId), { visibleId: "navigator", reason: "class-member" });
  assert.deepEqual(reps(file).get(selectedId), { visibleId: "file-client", reason: "file-collapsed" });
  assert.equal(reps(folder).get(selectedId).reason, "folder-collapsed");
  assert.ok(semanticallyHidden(reps(detail), reps(file)).has(selectedId));
  assert.ok(manualOverride.files.has(fixtures.client), "a projection opening cannot override explicit collapse");
  assert.equal(reps(levelGroupState("symbol", visibleFiles, user, empty(), root)).get(selectedId).reason, "file-collapsed");
  assert.ok(graph.nodes.some(node => node.id === selectedId));
});

test("focus filters displayed aggregates while retaining their original member counts for export", () => {
  const graph = graphFixture();
  const projection = collapsed();
  const scope = computeFocusScope(graph, { nodes: [], edges: ["ref-type"] }, root);
  const drawn = visibleDrawnEdges(projection.drawn, scope);
  assert.equal(drawn.length, 1);
  assert.deepEqual(drawn[0].members.map(member => member.id).sort(), originalMembers.references);
  const makeSnapshot = renderer => JSON.parse(graphDataJson(buildExportSnapshot({
    cogicVersion: "0.2.0", exportedAt: "2026-12-13T00:00:00.000Z", renderer, roots: [root], graph,
    identity: { graphRevision: "fixed-prn", graphDepth: fixtures.depth, analysisAt: 1 },
    view: { mode: "explorer", semanticLevel: null, semanticSetting: "auto", filter: "all", searchQuery: fixtures.search,
      rootTarget: fixtures.client, focusedIds: [], theme: "dark", collapsedFiles: [fixtures.client, fixtures.service], collapsedFolders: [] },
    display: { nodes: graph.nodes.filter(node => node.kind === "file").map(({ id, kind }) => ({ id, kind })),
      edges: drawn.map(({ id, kind, source, target, members }) => ({ id, kind, type: kind, source, target, members: members.map(member => member.id) })) },
    provenance: null, options: { includeProvenance: false }, title: "PRN fixed model",
  })));
  const webgl = makeSnapshot("webgl");
  const reactflow = makeSnapshot("reactflow");
  assert.equal(webgl.schema, "cogic.export.v2");
  assert.deepEqual(webgl.graph, reactflow.graph);
  assert.deepEqual(webgl.presentation.display, reactflow.presentation.display);
  assert.deepEqual(webgl.presentation.display.edges[0].members.sort(), originalMembers.references);
  assert.equal(webgl.graph.edges.length, 4);
  assert.ok(webgl.graph.edges.every(edge => !("referenceContexts" in edge)), "existing portable schema keeps contexts in graph input only");
});

test("pointer evidence validator rejects geometry-only, wrong renderer, wrong member and stale selection fixtures", () => {
  const expected = { renderer: "webgl", id: "refs", kind: "references", members: originalMembers.references };
  const good = {
    renderer: expected.renderer, displayed: true, reached: true, before: null, input: "native-pointer",
    after: { id: expected.id, kind: expected.kind, members: expected.members },
    inspectorMembers: expected.members, inspectorCount: 2,
  };
  assertBadgeEvidence(good, expected); // Synthetic receipt validates the oracle, not the renderer.
  for (const bad of [
    { displayed: false }, { reached: false }, { input: "debug-hook" }, { renderer: "reactflow" },
    { before: good.after }, { after: { ...good.after, id: "calls" } },
    { after: { ...good.after, members: ["ref-type", "ref-type"] } },
    { inspectorMembers: ["call-inspect", "ref-type"] }, { inspectorCount: 1 },
  ]) {
    assert.throws(() => assertBadgeEvidence({ ...good, ...bad }, expected));
  }
});
