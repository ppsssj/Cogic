import * as assert from "assert";
import { EdgeHitIndex, edgeHitTolerancePx, type Polyline } from "../shared/edgeHitIndex";

const line = (pts: Array<[number, number]>): Polyline => ({ data: pts.flat(), stride: 2, count: pts.length });
/** a renderer-like vertex array: centreline x, y every 12 floats (the tessellated strip layout) */
const strip = (pts: Array<[number, number]>): Polyline => { const v = new Float32Array(pts.length * 12); pts.forEach(([x, y], i) => { v[i * 12] = x; v[i * 12 + 1] = y; v[i * 12 + 6] = x; v[i * 12 + 7] = y; }); return { data: v, stride: 12, count: pts.length }; };

suite("P18-E edge hit index", () => {
  test("straight line: inside the tolerance hits, outside does not (analytic distances)", () => {
    const ix = new EdgeHitIndex();
    ix.set("a", "k", line([[0, 0], [300, 0]]));
    assert.deepStrictEqual(ix.query(150, 5.9, 6, 1).hits.map((h) => h.id), ["a"]);
    assert.strictEqual(ix.query(150, 6.1, 6, 1).hits.length, 0);
    assert.strictEqual(ix.query(-4, 0, 6, 1).hits[0].d, 4, "beyond the end: distance to the end point");
    assert.strictEqual(ix.query(310, 0, 6, 1).hits.length, 0);
  });

  test("a curve given as the renderer's strip: points on the analytic circle hit, points 10 px off do not", () => {
    const pts: Array<[number, number]> = [];
    for (let i = 0; i <= 64; i++) { const a = (i / 64) * Math.PI / 2; pts.push([1000 + 200 * Math.cos(a), 500 + 200 * Math.sin(a)]); }
    const ix = new EdgeHitIndex();
    ix.set("arc", "k", strip(pts));
    for (let k = 1; k < 20; k++) {
      const a = (k / 20) * Math.PI / 2;
      for (const [r, want] of [[200, true], [203, true], [197, true], [210, false], [190, false]] as const) {
        const hit = ix.query(1000 + r * Math.cos(a), 500 + r * Math.sin(a), 6, 1).hits.length > 0;
        assert.strictEqual(hit, want, `r ${r} angle ${k}`);
      }
    }
  });

  test("parallel lines: 1 px apart is ambiguous (both, nearest first); 4 px apart is not", () => {
    const ix = new EdgeHitIndex();
    ix.set("b", "k", line([[0, 0], [200, 0]]));
    ix.set("a", "k", line([[0, 1], [200, 1]]));
    ix.set("c", "k", line([[0, 5], [200, 5]]));
    const q = ix.query(100, 0.2, 6, 1);
    assert.deepStrictEqual(q.hits.map((h) => h.id), ["b", "a"]);
    const r = ix.query(100, 4.8, 6, 1);
    assert.deepStrictEqual(r.hits.map((h) => h.id), ["c"], "c at 0.2, a at 3.8: not within 1");
  });

  test("equal distances are ordered by id (deterministic)", () => {
    const ix = new EdgeHitIndex();
    ix.set("z", "k", line([[0, -2], [100, -2]]));
    ix.set("m", "k", line([[0, 2], [100, 2]]));
    assert.deepStrictEqual(ix.query(50, 0, 6, 1).hits.map((h) => h.id), ["m", "z"]);
  });

  test("replace and delete: a changed route (new key) is hit at its new place only; same key is a no-op", () => {
    const ix = new EdgeHitIndex();
    assert.strictEqual(ix.set("e", "k1", line([[0, 0], [100, 0]])), true);
    assert.strictEqual(ix.set("e", "k1", line([[0, 500], [100, 500]])), false, "same key: geometry kept");
    assert.strictEqual(ix.query(50, 0, 6, 1).hits.length, 1);
    ix.set("e", "k2", line([[0, 500], [100, 500]]));
    assert.strictEqual(ix.query(50, 0, 6, 1).hits.length, 0);
    assert.strictEqual(ix.query(50, 500, 6, 1).hits.length, 1);
    assert.strictEqual(ix.segmentCount, 1);
    ix.delete("e");
    assert.strictEqual(ix.query(50, 500, 6, 1).hits.length, 0);
    assert.strictEqual(ix.segmentCount, 0);
    assert.strictEqual(ix.size, 0);
  });

  test("accept filters edges (hidden ones are never hit)", () => {
    const ix = new EdgeHitIndex();
    ix.set("a", "k", line([[0, 0], [100, 0]]));
    ix.set("b", "k", line([[0, 3], [100, 3]]));
    assert.deepStrictEqual(ix.query(50, 0, 6, 1, (id) => id !== "a").hits.map((h) => h.id), ["b"]);
  });

  test("random polylines: the grid agrees with a brute-force search over every segment", function () {
    this.timeout(20000);
    let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    const ix = new EdgeHitIndex();
    const all = new Map<string, Array<[number, number]>>();
    for (let e = 0; e < 300; e++) {
      const pts: Array<[number, number]> = []; let x = rnd() * 3000, y = rnd() * 2000;
      for (let k = 0; k < 2 + Math.floor(rnd() * 12); k++) { pts.push([x, y]); x += (rnd() - 0.5) * 300; y += (rnd() - 0.5) * 300; }
      all.set(`e${e}`, pts); ix.set(`e${e}`, "k", line(pts));
    }
    const brute = (qx: number, qy: number, tol: number) => {
      const out: Array<{ id: string; d: number }> = [];
      for (const [id, pts] of all) {
        let best = Infinity;
        for (let i = 0; i + 1 < pts.length; i++) {
          const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
          if (qx < Math.min(ax, bx) - tol || qx > Math.max(ax, bx) + tol || qy < Math.min(ay, by) - tol || qy > Math.max(ay, by) + tol) {continue;}
          // closest point by dense sampling (independent of the projection formula; error < 0.6 px on segments <= 300 px)
          for (let s = 0; s <= 256; s++) { const t = s / 256; best = Math.min(best, Math.hypot(ax + (bx - ax) * t - qx, ay + (by - ay) * t - qy)); }
        }
        if (best <= tol + 1) {out.push({ id, d: best });}
      }
      return out.sort((a, b) => a.d - b.d || (a.id < b.id ? -1 : 1));
    };
    let compared = 0, nearestCompared = 0;
    for (let k = 0; k < 400; k++) {
      // half the queries near a random vertex (so many hit), half anywhere
      const pts = all.get(`e${Math.floor(rnd() * 300)}`)!; const v = pts[Math.floor(rnd() * pts.length)];
      const qx = k % 2 ? rnd() * 3000 : v[0] + (rnd() - 0.5) * 20, qy = k % 2 ? rnd() * 2000 : v[1] + (rnd() - 0.5) * 20;
      const want = brute(qx, qy, 8), got = ix.query(qx, qy, 8, 0).hits;
      const wantBest = want[0]?.d ?? Infinity;
      // away from the tolerance border (sampling error), "is any edge hit" must agree
      if (wantBest < 7.4 || wantBest > 8.6) { assert.strictEqual(got.length > 0, wantBest < 8, `query ${k}: hit ${got.length > 0}, oracle ${wantBest}`); compared++; }
      // when the oracle's nearest edge is clearly nearest (gap > 1 px), it is the index's first hit
      if (wantBest < 7.4 && (want[1]?.d ?? Infinity) - wantBest > 1) { assert.strictEqual(got[0].id, want[0].id, `query ${k} nearest`); nearestCompared++; }
    }
    assert.ok(compared > 350 && nearestCompared > 100, `compared ${compared}, nearest ${nearestCompared}`);
  });

  test("tolerance: 6 px, wider for wide strokes", () => {
    assert.strictEqual(edgeHitTolerancePx(2), 6);
    assert.strictEqual(edgeHitTolerancePx(10), 8);
  });
});
