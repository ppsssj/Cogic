import * as assert from "assert";
import { architectureRankingWindow, buildDependencyDetails, buildMetricRanking } from "../architecture/architectureExplorer";
import { POLICIES, type LevelReport, type UnitMetrics } from "../architecture/architectureMetrics";
import type { GraphPayload } from "../shared/protocol";

const row = (unit: string, fanIn: number, fanOut: number, instability: number | null, scc: number | null = null): UnitMetrics => ({ unit, fanIn, fanOut, relIn: 0, relOut: 0, internal: 0, externalOut: 0, selfLoops: 0, instability, symbolOutRatio: null, scc, coverage: "analyzed" });
const report: LevelReport = {
  level: "file", policy: "default", scope: { kind: "partial", description: "current graph" }, units: 3, edges: 3, relations: 3, internal: 0, selfLoops: 0, externalRelations: 0, unitsInCycles: 3,
  sccs: [{ id: 0, units: ["a.ts", "b.ts", "c.ts"], edges: 3, exampleCycle: ["a.ts", "b.ts", "c.ts", "a.ts"] }],
  fanIn: { min: 0, median: 1, p90: 2, max: 2 }, fanOut: { min: 0, median: 1, p90: 2, max: 2 },
  metrics: [row("a.ts", 2, 1, null, 0), row("b.ts", 1, 1, 0.5, 0), row("c.ts", 0, 1, 0.5, 0)],
  edgeList: [["a.ts", "b.ts", 1], ["b.ts", "c.ts", 1], ["c.ts", "a.ts", 1]],
};
const graph: GraphPayload = {
  nodes: ["a.ts", "b.ts", "c.ts"].map((file) => ({ id: file, kind: "file" as const, name: file, file: `C:/ws/${file}`, range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } } })),
  edges: [
    { id: "ab", kind: "calls", source: "a.ts", target: "b.ts" },
    { id: "bc", kind: "references", referenceContexts: ["type"], source: "b.ts", target: "c.ts" },
    { id: "ca", kind: "updates", source: "c.ts", target: "a.ts" },
  ],
};

suite("Architecture explorer model", () => {
  test("ranks actual values descending, distinguishes null from zero, and stabilizes ties", () => {
    const ranked = buildMetricRanking({ ...report, metrics: [row("z", 2, 0, 0), row("b", 2, 0, null), row("a", 0, 0, 0)] }, [], "instability");
    assert.deepStrictEqual(ranked.rows.map((item) => [item.unit, item.value]), [["a", 0], ["z", 0], ["b", null]]);
    assert.strictEqual(ranked.total, 3);
  });

  test("resolves policy-included original edge members per directed unit pair", () => {
    const details = buildDependencyDetails(graph, "C:/ws", report, POLICIES.type);
    assert.deepStrictEqual(details.map((item) => item.members.map((member) => member.id)), [[], ["bc"], []]);
    assert.strictEqual(details[1].source, "b.ts");
    assert.strictEqual(details[1].target, "c.ts");
  });

  test("pages rankings past 200 without overstating remaining rows", () => {
    assert.deepStrictEqual(architectureRankingWindow(247, 20), { visible: 20, remaining: 227, nextVisible: 40, nextPageSize: 20 });
    assert.deepStrictEqual(architectureRankingWindow(247, 200), { visible: 200, remaining: 47, nextVisible: 220, nextPageSize: 20 });
    assert.deepStrictEqual(architectureRankingWindow(201, 200), { visible: 200, remaining: 1, nextVisible: 201, nextPageSize: 1 });
    assert.deepStrictEqual(architectureRankingWindow(0, 20), { visible: 0, remaining: 0, nextVisible: 0, nextPageSize: 0 });
  });

});
