import * as assert from "assert";
import type { GraphEdge, GraphNode, GraphPayload } from "../shared/protocol";
import {
  classifyDrawnEdge,
  computeFocusScope,
  DEFAULT_EDGE_FOCUS_ENABLED,
  diffVisibleEdges,
  EMPTY_EDGE_FOCUS,
  focusOnly,
  isFocusEmpty,
  parseEdgeFocusEnabled,
  pruneFocus,
  toggleFocusEdge,
  toggleFocusNode,
  visibleDrawnEdges,
  type EdgeFocus,
} from "../shared/edgeFocus";
import { checkEdgePartition, levelGroupState, projectEdges } from "../shared/semanticProjection";
import { DEFAULT_SEMANTIC_ZOOM_ENABLED, parseSemanticZoomEnabled } from "../shared/semanticZoom";
import { DEFAULT_CANVAS_RENDERER, parseCanvasRenderer } from "../shared/canvasRenderer";

const R = "/w";
const at = (line: number) => ({ start: { line, character: 0 }, end: { line, character: 1 } });
const node = (id: string, kind: GraphNode["kind"], file: string, extra: Partial<GraphNode> = {}): GraphNode =>
  ({ id, kind, name: id, file, range: at(1), ...extra });
const edge = (id: string, kind: GraphEdge["kind"], source: string, target: string): GraphEdge => ({ id, kind, source, target });

// /w/src/a.ts (fa1, fa2), /w/src/b.ts (class K with m1, m2), /w/lib/d.ts (fd), /w/lib/e.ts (fe)
const A = `${R}/src/a.ts`, B = `${R}/src/b.ts`, D = `${R}/lib/d.ts`, E = `${R}/lib/e.ts`;
const graph: GraphPayload = {
  nodes: [
    node("file:a", "file", A), node("file:b", "file", B), node("file:d", "file", D), node("file:e", "file", E),
    node("fa1", "function", A), node("fa2", "function", A),
    node("K", "class", B), node("K.m1", "method", B, { parentId: "K" }), node("K.m2", "method", B, { parentId: "K" }),
    node("fd", "function", D), node("fe", "function", E),
  ],
  edges: [
    edge("e1", "calls", "fa1", "fa2"), // a: fa1 -> fa2
    edge("e2", "calls", "fa1", "K.m1"), // fa1 -> m1 (outgoing of fa1)
    edge("e3", "calls", "K.m2", "fa1"), // m2 -> fa1 (incoming of fa1)
    edge("e4", "dataflow", "fa2", "fd"),
    edge("e5", "references", "fd", "fe"),
    edge("e6", "calls", "fe", "K.m1"),
    edge("e7", "calls", "fa2", "fe"),
  ],
};
const ids = (s: Set<string> | undefined) => [...(s ?? [])].sort();
const scopeOf = (f: EdgeFocus, g = graph) => computeFocusScope(g, f, R);

suite("P17-D.1 edge focus: scope", () => {
  test("empty focus: no scope, every drawn edge visible", () => {
    assert.ok(isFocusEmpty(EMPTY_EDGE_FOCUS));
    assert.strictEqual(scopeOf(EMPTY_EDGE_FOCUS), null);
    const drawn = [{ members: [{ id: "e1" }] }, { members: [{ id: "e5" }] }];
    assert.strictEqual(visibleDrawnEdges(drawn, null), drawn);
  });

  test("single node: its incoming and outgoing relations, in both directions, and their other ends", () => {
    const s = scopeOf(focusOnly("fa1"))!;
    assert.deepStrictEqual(ids(s.edgeIds), ["e1", "e2", "e3"], "e1, e2 outgoing; e3 incoming");
    assert.deepStrictEqual(ids(s.nodeIds), ["K.m1", "K.m2", "fa1", "fa2"]);
    assert.deepStrictEqual(ids(s.focusedNodeIds), ["fa1"]);
    assert.strictEqual(s.explicitEdgeIds.size, 0);
  });

  test("a plain click replaces the focus; Ctrl/Cmd adds and removes", () => {
    let f = focusOnly("fa1");
    f = focusOnly("fd");
    assert.deepStrictEqual(f, { nodes: ["fd"], edges: [] });
    f = toggleFocusNode(f, "fa1");
    assert.deepStrictEqual(f.nodes, ["fd", "fa1"]);
    f = toggleFocusNode(f, "fd");
    assert.deepStrictEqual(f.nodes, ["fa1"], "removing one keeps the others");
  });

  test("multi-focus: the union of each node's relations, each relation once", () => {
    const s = scopeOf({ nodes: ["fa1", "fa2"], edges: [] })!;
    assert.deepStrictEqual(ids(s.edgeIds), ["e1", "e2", "e3", "e4", "e7"], "e1 touches both: once");
    const drawn = projectEdges(graph, new Set(), new Set(), R).drawn;
    const visible = visibleDrawnEdges(drawn, s);
    const members = visible.flatMap((e) => e.members.map((m) => m.id));
    assert.strictEqual(new Set(members).size, members.length, "no relation drawn twice");
  });

  test("explicit relation: added and removed on its own; its ends are emphasised; other focus kept", () => {
    let f = toggleFocusEdge(focusOnly("fa1"), "e5");
    let s = scopeOf(f)!;
    assert.deepStrictEqual(ids(s.edgeIds), ["e1", "e2", "e3", "e5"]);
    assert.deepStrictEqual(ids(s.explicitEdgeIds), ["e5"]);
    assert.deepStrictEqual(ids(s.explicitEndpointIds), ["fd", "fe"]);
    // Focusing e2 explicitly, then removing it: e2 still touches fa1, so it stays drawn (not hidden by the removal).
    f = toggleFocusEdge(f, "e2");
    f = toggleFocusEdge(f, "e2");
    s = scopeOf(f)!;
    assert.ok(s.edgeIds.has("e2") && !s.explicitEdgeIds.has("e2"));
    // Only an explicit relation focused: just that relation.
    s = scopeOf({ nodes: [], edges: ["e6"] })!;
    assert.deepStrictEqual(ids(s.edgeIds), ["e6"]);
    assert.deepStrictEqual(ids(s.nodeIds), ["K.m1", "fe"]);
  });

  test("filters: a relation the filters removed is never brought back by the focus", () => {
    const filtered: GraphPayload = { nodes: graph.nodes.filter((n) => n.id !== "K.m1"), edges: graph.edges.filter((e) => e.source !== "K.m1" && e.target !== "K.m1") };
    const s = computeFocusScope(filtered, { nodes: ["fa1"], edges: ["e6"] }, R)!;
    assert.deepStrictEqual(ids(s.edgeIds), ["e1", "e3"]);
    assert.strictEqual(s.explicitEdgeIds.size, 0, "e6 is filtered out");
    assert.strictEqual(computeFocusScope(filtered, { nodes: ["K.m1"], edges: [] }, R), null, "nothing of the focus left: draw everything");
  });

  test("focus is independent of the primary selection (the module never reads it)", () => {
    const f = toggleFocusNode(focusOnly("fa1"), "fd");
    const selection = "K";
    assert.ok(!f.nodes.includes(selection));
    assert.deepStrictEqual(scopeOf(f)!.focusedNodeIds, new Set(["fa1", "fd"]));
  });

  test("clearing restores every relation", () => {
    const drawn = projectEdges(graph, new Set(), new Set(), R).drawn;
    assert.ok(visibleDrawnEdges(drawn, scopeOf(focusOnly("fe"))).length < drawn.length);
    assert.strictEqual(visibleDrawnEdges(drawn, scopeOf(EMPTY_EDGE_FOCUS)).length, drawn.length);
  });

  test("a file or folder group as focus: the relations with an end inside it", () => {
    const file = scopeOf(focusOnly("file:a"))!;
    assert.deepStrictEqual(ids(file.edgeIds), ["e1", "e2", "e3", "e4", "e7"]);
    const folder = scopeOf(focusOnly(`folder:${R}/lib`))!;
    assert.deepStrictEqual(ids(folder.edgeIds), ["e4", "e5", "e6", "e7"]);
    assert.deepStrictEqual(ids(folder.focusedNodeIds), [`folder:${R}/lib`]);
    assert.strictEqual(scopeOf(focusOnly(`folder:${R}/none`)), null, "a group with nothing inside is not focus");
  });
});

suite("P17-D.1 edge focus: Semantic Projection", () => {
  const all = [A, B, D, E];
  const level = (l: "folder" | "file" | "symbol") => levelGroupState(l, all, { files: new Set(), folders: new Set() }, { files: new Set(), folders: new Set() }, R);

  test("at the File and Folder levels only aggregates holding a focused relation are drawn; counts stay total", () => {
    for (const l of ["file", "folder"] as const) {
      const g = level(l);
      const p = projectEdges(graph, new Set(g.files), new Set(g.folders), R);
      assert.deepStrictEqual(checkEdgePartition(graph, p), [], `${l}: partition unchanged by focus`);
      const s = scopeOf(focusOnly("fd"))!; // fd: e4 (in), e5 (out)
      const visible = visibleDrawnEdges(p.drawn, s);
      const shown = visible.flatMap((e) => e.members.map((m) => m.id));
      assert.ok(shown.includes("e4") || p.internal.some((i) => i.id === "e4"), `${l}: e4 drawn or internal`);
      for (const e of visible) {
        const c = classifyDrawnEdge(e.members, s);
        assert.ok(c.visible && c.focusedMembers.length >= 1);
        assert.ok(c.focusedMembers.length <= e.members.length, "focused / total");
      }
      // An aggregate without a focused member is hidden even though its group holds the focused symbol's file.
      for (const e of p.drawn) {if (!e.members.some((m) => s.edgeIds.has(m.id))) {assert.ok(!visible.includes(e));}}
    }
  });

  test("focus IDs survive level changes: back at Symbol the same relations are drawn", () => {
    const f = toggleFocusNode(focusOnly("K.m1"), "fd");
    const sym = level("symbol");
    const before = visibleDrawnEdges(projectEdges(graph, new Set(sym.files), new Set(sym.folders), R).drawn, scopeOf(f)).map((e) => e.id).sort();
    const fol = level("folder");
    visibleDrawnEdges(projectEdges(graph, new Set(fol.files), new Set(fol.folders), R).drawn, scopeOf(f));
    const after = visibleDrawnEdges(projectEdges(graph, new Set(sym.files), new Set(sym.folders), R).drawn, scopeOf(f)).map((e) => e.id).sort();
    assert.deepStrictEqual(after, before);
    assert.deepStrictEqual(f.nodes, ["K.m1", "fd"], "the original IDs are kept, not their representatives");
  });

  test("a hidden member focused: its class card's relations are not all drawn, only its own", () => {
    const p = projectEdges(graph, new Set(), new Set(), R);
    const s = scopeOf(focusOnly("K.m2"))!; // only e3
    const visible = visibleDrawnEdges(p.drawn, s).flatMap((e) => e.members.map((m) => m.id));
    assert.deepStrictEqual(visible, ["e3"]);
  });
});

suite("P17-D.1 edge focus: data changes", () => {
  test("IDs that no longer exist are dropped, order kept, groups kept while they hold nodes", () => {
    const f: EdgeFocus = { nodes: ["gone", "fa1", `folder:${R}/lib`, `folder:${R}/old`], edges: ["e5", "x9"] };
    assert.deepStrictEqual(pruneFocus(f, graph, R), { nodes: ["fa1", `folder:${R}/lib`], edges: ["e5"] });
    const same = focusOnly("fa1");
    assert.strictEqual(pruneFocus(same, graph, R), same, "unchanged: same object");
    assert.deepStrictEqual(pruneFocus(f, undefined, R), EMPTY_EDGE_FOCUS);
  });

  test("visible edge changes are recorded as added and removed (for a later transition engine)", () => {
    assert.deepStrictEqual(diffVisibleEdges(new Set(["a", "b"]), new Set(["b", "c"])), { added: ["c"], removed: ["a"] });
  });
});

suite("0.1.0 release defaults: settings", () => {
  test("Edge Focus is on unless the setting is explicitly false", () => {
    assert.strictEqual(DEFAULT_EDGE_FOCUS_ENABLED, true);
    for (const v of [undefined, null, true, "true", "false", 0, 1, {}]) {assert.strictEqual(parseEdgeFocusEnabled(v), true, String(v));}
    assert.strictEqual(parseEdgeFocusEnabled(false), false);
  });

  test("Semantic Zoom and Edge Focus are read independently (every combination)", () => {
    for (const sz of [undefined, true, false]) {
      for (const ef of [undefined, true, false]) {
        assert.deepStrictEqual(
          [parseSemanticZoomEnabled(sz), parseEdgeFocusEnabled(ef)],
          [sz !== false, ef !== false],
          `semanticZoom=${String(sz)} edgeFocus=${String(ef)}`,
        );
      }
    }
    assert.strictEqual(DEFAULT_SEMANTIC_ZOOM_ENABLED, true);
  });

  test("renderer: WebGL by default, React Flow only when chosen explicitly", () => {
    assert.strictEqual(DEFAULT_CANVAS_RENDERER, "webgl");
    for (const v of [undefined, null, "webgl", "WebGL", "", 1]) {assert.strictEqual(parseCanvasRenderer(v), "webgl", String(v));}
    assert.strictEqual(parseCanvasRenderer("reactflow"), "reactflow");
  });
});
