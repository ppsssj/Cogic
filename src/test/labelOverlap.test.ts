import * as assert from "assert";
import { flattenRoute, measureLabelOverlaps, summarizeOverlaps, type OverlapLabel, type OverlapRoute } from "../shared/labelOverlap";

const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h });
const VIEW = box(0, 0, 100, 100);

suite("label overlap measurement (issue #123)", () => {
  const label = (id: string, b = box(40, 40, 20, 10), edgeId: string | null = id): OverlapLabel => ({ id, edgeId, box: b });

  test("a label over a card, over another label and over another edge are told apart", () => {
    const labels = [label("a"), label("b", box(50, 42, 20, 10))];
    const cards = [{ id: "c1", box: box(30, 35, 15, 15) }, { id: "far", box: box(80, 80, 10, 10) }];
    const routes: OverlapRoute[] = [{ id: "e9", pts: [[0, 45], [100, 45]] }, { id: "a", pts: [[0, 45], [100, 45]] }];
    const [a] = measureLabelOverlaps(labels, cards, routes, VIEW);
    assert.deepStrictEqual(a.overCards, ["c1"]);
    assert.deepStrictEqual(a.overLabels, ["b"]);
    assert.deepStrictEqual(a.overEdges, ["e9"], "the label's own edge never counts");
  });

  test("touching boxes and a route beside the box do not overlap", () => {
    const rows = measureLabelOverlaps([label("a")], [{ id: "c", box: box(60, 40, 10, 10) }], [{ id: "e", pts: [[0, 60], [100, 60]] }], VIEW);
    assert.deepStrictEqual([rows[0].overCards, rows[0].overEdges], [[], []]);
  });

  test("a diagonal route that crosses the box corner is found; one that misses it is not", () => {
    const hit = measureLabelOverlaps([label("a")], [], [{ id: "e", pts: [[30, 35], [70, 55]] }], VIEW);
    const miss = measureLabelOverlaps([label("a")], [], [{ id: "e", pts: [[0, 0], [30, 5]] }], VIEW);
    assert.deepStrictEqual([hit[0].overEdges, miss[0].overEdges], [["e"], []]);
  });

  test("on-screen is told from off-screen and the summary counts both", () => {
    const labels = [label("in"), label("out", box(300, 300, 20, 10))];
    const cards = [{ id: "c", box: box(300, 300, 20, 10) }, { id: "c2", box: box(40, 40, 20, 10) }];
    const s = summarizeOverlaps(measureLabelOverlaps(labels, cards, [], VIEW));
    assert.deepStrictEqual(s, { total: 2, onScreen: 1, card: { all: 2, onScreen: 1 }, label: { all: 0, onScreen: 0 }, edge: { all: 0, onScreen: 0 } });
  });

  test("every kind of label is an obstacle; the summary can be taken per kind", () => {
    const labels: OverlapLabel[] = [{ ...label("p"), kind: "props" }, { ...label("r", box(50, 42, 20, 10)), kind: "relation" }];
    const rows = measureLabelOverlaps(labels, [], [], VIEW);
    assert.deepStrictEqual(rows.map((r) => [r.kind, r.overLabels]), [["props", ["r"]], ["relation", ["p"]]]);
    assert.strictEqual(summarizeOverlaps(rows, "props").total, 1);
    assert.strictEqual(summarizeOverlaps(rows, "props").label.all, 1);
    assert.strictEqual(summarizeOverlaps(rows).total, 2);
  });

  test("flattenRoute samples curves, ends on the end point and skips malformed commands", () => {
    const pts = flattenRoute([{ c: "M", p: [0, 0] }, { c: "C", p: [0, 10, 10, 10, 10, 0] }, { c: "L", p: [NaN, 1] }, { c: "Q", p: [1] }], 8);
    assert.strictEqual(pts.length, 1 + 8);
    assert.deepStrictEqual(pts[pts.length - 1], [10, 0]);
    assert.ok(pts.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y)));
  });
});
