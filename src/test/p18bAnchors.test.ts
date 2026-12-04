import * as assert from "assert";
import * as fs from "fs";
import * as path from "path";
import { CLASS_HEADER_ANCHOR_Y } from "../shared/graphSizeSpec";
import type { GraphEdge, GraphNode, GraphPayload } from "../shared/protocol";
import { checkDrawnEdgeKinds, checkEdgePartition, findExternalDuplicates, projectEdges, resolveExternalDuplicates } from "../shared/semanticProjection";
import { CARD_CLEARANCE, PORT_CAPACITY, PORT_GAP, exitXFor, portLoad, portOffset, rightSideSourceOf, routeEdge, sameCardXFor, type PathFn } from "../shared/edgeRoute";
import { parsePath } from "../shared/pathGeometry";

const at = (sl: number, sc: number, el: number, ec: number) => ({ start: { line: sl, character: sc }, end: { line: el, character: ec } });
const node = (id: string, kind: GraphNode["kind"], file: string, range = at(1, 0, 1, 1), extra: Partial<GraphNode> = {}): GraphNode =>
  ({ id, kind, name: id, file, range, ...extra });
const edge = (id: string, kind: GraphEdge["kind"], source: string, target: string): GraphEdge => ({ id, kind, source, target });
const set = (...xs: string[]) => new Set(xs);

// Two files: shapes.ts holds class Circle with methods create (static factory) and describe; util.ts calls describe.
const S = "/w/src/shapes.ts", U = "/w/src/util.ts";
const rCircle = at(19, 0, 74, 1), rCreate = at(55, 2, 57, 3), rDescribe = at(40, 2, 42, 3);
const base: GraphPayload = {
  nodes: [
    node("file:s", "file", S), node("file:u", "file", U),
    node(`class:${S}:444`, "class", S, rCircle),
    node(`method:${S}:1476`, "method", S, rCreate, { parentId: `class:${S}:444` }),
    node(`method:${S}:1130`, "method", S, rDescribe, { parentId: `class:${S}:444` }),
    node(`function:${U}:421`, "function", U, at(17, 0, 19, 1)),
    // util.ts's own analysis saw shapes.ts declarations as externals (same declaration start and range)
    node(`external:${S}:1130`, "external", S, rDescribe, { name: "Circle.describe (shapes.ts)" }),
    node(`external:${S}:444`, "external", S, rCircle, { name: "Circle (shapes.ts)" }),
  ],
  edges: [
    edge("c1", "constructs", `method:${S}:1476`, `class:${S}:444`), // static create() { return new Circle() }
    edge("r1", "references", `method:${S}:1476`, `class:${S}:444`),
    edge("c2", "calls", `class:${S}:444`, `method:${S}:1130`), // constructor body calls this.describe()
    edge("c3", "calls", `function:${U}:421`, `external:${S}:1130`), // util -> describe (as an external)
    edge("r2", "references", `function:${U}:421`, `external:${S}:444`),
    edge("loop", "calls", `method:${S}:1130`, `method:${S}:1130`), // a true self-loop stays excluded
  ],
};

suite("P18-B projection: member -> own class (Q4)", () => {
  test("member -> own class and class -> own member are drawn; a symbol to itself stays a self-loop", () => {
    const p = projectEdges(base, set(), set(), "/w");
    const drawnIds = new Set(p.drawn.flatMap((d) => d.members.map((m) => m.id)));
    for (const id of ["c1", "r1", "c2"]) {assert.ok(drawnIds.has(id), `${id} drawn`);}
    const c1 = p.drawn.find((d) => d.members.some((m) => m.id === "c1"));
    assert.strictEqual(c1?.sourceHandleId, `out-child-method:${S}:1476`);
    assert.strictEqual(c1?.targetHandleId, undefined, "the class's own end: its header");
    assert.deepStrictEqual(p.excluded.map((x) => [x.id, x.reason]), [["loop", "self-loop"]]);
    assert.deepStrictEqual(checkEdgePartition(base, p), []);
    assert.deepStrictEqual(checkDrawnEdgeKinds(base, p.drawn), []);
  });

  test("inside a collapsed file the same relations stay internal", () => {
    const p = projectEdges(base, set(S), set(), "/w");
    const internal = new Set(p.internal.map((x) => x.id));
    for (const id of ["c1", "r1", "c2", "loop"]) {assert.ok(internal.has(id), `${id} internal`);}
    assert.deepStrictEqual(checkEdgePartition(base, p), []);
  });
});

suite("P18-B projection: external duplicates (Q3)", () => {
  test("an external is resolved only on the same file, declaration start and range, to exactly one node", () => {
    const r = findExternalDuplicates(base);
    assert.deepStrictEqual([...r.aliases].sort(), [[`external:${S}:1130`, `method:${S}:1130`], [`external:${S}:444`, `class:${S}:444`]].sort());
    // same position but another range: not the same declaration
    const other = { ...base, nodes: base.nodes.map((n) => (n.id === `external:${S}:1130` ? { ...n, range: at(40, 2, 44, 0) } : n)) };
    assert.ok(!findExternalDuplicates(other).aliases.has(`external:${S}:1130`));
    // a name never decides: another file with the same name and range is not matched
    const moved = { ...base, nodes: base.nodes.map((n) => (n.id === `external:${S}:444` ? { ...n, id: `external:/w/src/other.ts:444`, file: "/w/src/other.ts" } : n)) };
    assert.ok(!findExternalDuplicates(moved).aliases.has(`external:/w/src/other.ts:444`));
    // two analyzed nodes at one declaration (e.g. a synthetic owner): ambiguous, left as it is
    const twin = { ...base, nodes: [...base.nodes, node(`function:${S}:1130`, "function", S, rDescribe, { parentId: `class:${S}:444` })] };
    const t = findExternalDuplicates(twin);
    assert.ok(!t.aliases.has(`external:${S}:1130`) && t.ambiguous.includes(`external:${S}:1130`));
  });

  test("the display graph keeps every relation ID, records the original end, and draws the analyzed row", () => {
    const { graph, resolution } = resolveExternalDuplicates(base);
    assert.ok(graph);
    assert.strictEqual(resolution.aliases.size, 2);
    assert.ok(!graph.nodes.some((n) => resolution.aliases.has(n.id)), "duplicates not drawn");
    assert.deepStrictEqual(graph.edges.map((e) => e.id), base.edges.map((e) => e.id), "same relations, same order");
    const c3 = graph.edges.find((e) => e.id === "c3");
    assert.deepStrictEqual([c3?.target, c3?.resolvedFrom], [`method:${S}:1130`, { target: `external:${S}:1130` }]);
    const p = projectEdges(graph, set(), set(), "/w");
    const d3 = p.drawn.find((d) => d.members.some((m) => m.id === "c3"));
    assert.strictEqual(d3?.targetHandleId, `in-child-method:${S}:1130`, "ends at the analyzed member row");
    assert.deepStrictEqual(d3?.members.find((m) => m.id === "c3")?.resolvedFrom, { target: `external:${S}:1130` });
    assert.deepStrictEqual(checkEdgePartition(graph, p), []);
    assert.strictEqual(p.drawn.reduce((s, d) => s + d.members.length, 0) + p.internal.length + p.excluded.length, new Set(base.edges.map((e) => e.id)).size);
  });

  test("module externals (declaration -1) and graphs without duplicates are unchanged", () => {
    const g = { ...base, nodes: [...base.nodes, node(`external:${S}:-1`, "external", S)] };
    assert.ok(!findExternalDuplicates(g).aliases.has(`external:${S}:-1`));
    const none = { nodes: base.nodes.filter((n) => n.kind !== "external"), edges: [] };
    assert.strictEqual(resolveExternalDuplicates(none).graph, none);
  });
});

suite("P18-B anchors: ports and routes", () => {
  const line: PathFn = (a) => [`M${a.sourceX},${a.sourceY} C${a.sourceX + 50},${a.sourceY} ${a.targetX - 50},${a.targetY} ${a.targetX},${a.targetY}`, (a.sourceX + a.targetX) / 2, (a.sourceY + a.targetY) / 2];

  test("ports: centred, PORT_GAP apart up to capacity, then bundled without leaving the span", () => {
    assert.strictEqual(portOffset(0, 1), 0);
    assert.deepStrictEqual([0, 1, 2].map((i) => portOffset(i, 3)), [-PORT_GAP, 0, PORT_GAP]);
    const many = Array.from({ length: 12 }, (_, i) => portOffset(i, 12));
    const lim = ((PORT_CAPACITY - 1) / 2) * PORT_GAP;
    assert.ok(many.every((v) => Math.abs(v) <= lim + 1e-9), "within the span");
    assert.strictEqual(new Set(many).size, PORT_CAPACITY);
    assert.ok(many.every((v, i) => i === 0 || v >= many[i - 1]), "order kept");
    assert.strictEqual(portLoad(12), Math.ceil(12 / PORT_CAPACITY));
  });

  test("a member end starts AT the row and leaves the card straight; the arrow end arrives at the row", () => {
    const s = { x: 104, y: 200, pos: "right" as const, exitX: exitXFor(0, 100, "right") };
    const t = { x: 396, y: 260, pos: "left" as const, exitX: exitXFor(400, 100, "left") };
    const { d } = routeEdge(s, t, { kind: "bezier" }, line, line);
    const cmds = parsePath(d);
    assert.deepStrictEqual(cmds[0], { c: "M", p: [104, 200] });
    assert.deepStrictEqual(cmds[1], { c: "L", p: [100 + CARD_CLEARANCE, 200] }, "straight out of the card");
    assert.deepStrictEqual(cmds.at(-1), { c: "L", p: [396, 260] }, "ends on the target row");
  });

  test("a same-card relation is a bracket right of the card: no point inside the card", () => {
    const X = sameCardXFor(0, 260, 1);
    const { d } = routeEdge({ x: 252, y: 140, pos: "right", dy: 9 }, { x: 252, y: 330, pos: "right" }, { kind: "bezier", sameCardX: X }, line, line);
    const nums = parsePath(d).flatMap((c) => c.p.filter((_, i) => i % 2 === 0));
    assert.ok(nums.every((x) => x >= 252 && x <= X), "x stays between the row edge and the bracket");
    assert.deepStrictEqual(parsePath(d)[0], { c: "M", p: [252, 149] }, "port offset applied");
  });

  test("dataflow lanes spread along top / bottom borders only; left / right ends use their ports", () => {
    let seen: unknown[] = [];
    const spy: PathFn = (a) => { seen = [a.sourceX, a.sourceY, a.targetX, a.targetY]; return line(a); };
    routeEdge({ x: 0, y: 0, pos: "bottom" }, { x: 100, y: 100, pos: "top" }, { kind: "smoothstep", lane: 1 }, line, spy);
    assert.deepStrictEqual(seen, [18, 0, 118, 100]);
    routeEdge({ x: 0, y: 0, pos: "right", dy: 9 }, { x: 100, y: 100, pos: "left" }, { kind: "smoothstep", lane: 1 }, line, spy);
    assert.deepStrictEqual(seen, [0, 9, 100, 100]);
  });

  test("right-side target handles resolve through the source handle at the same place", () => {
    assert.strictEqual(rightSideSourceOf("in-child-right-method:/w/a.ts:5"), "out-child-method:/w/a.ts:5");
    assert.strictEqual(rightSideSourceOf("in-control-right"), "out-control");
    assert.strictEqual(rightSideSourceOf("in-control"), null);
  });
});

suite("P18-B anchors: one class header anchor for both renderers", () => {
  test("React Flow's CSS uses CLASS_HEADER_ANCHOR_Y (WebGL's handleAnchor reads the constant)", () => {
    const css = fs.readFileSync(path.resolve(__dirname, "../../webview-ui/src/components/CanvasPane.css"), "utf8");
    const rule = css.slice(css.indexOf('[data-handleid="in-control-right"]'));
    const top = rule.slice(0, rule.indexOf("}")).match(/top:\s*(\d+(?:\.\d+)?)px/);
    assert.strictEqual(Number(top?.[1]), CLASS_HEADER_ANCHOR_Y, "CSS top equals the constant");
  });
});
