import * as assert from "assert";
import { extractArchitectureCycles } from "../architecture/architectureCycles";
import type { LevelReport } from "../architecture/architectureMetrics";

const base = (edgeList: Array<[string, string, number]>, sccs: LevelReport["sccs"]): LevelReport => ({
  level: "file", policy: "default", scope: { kind: "partial", description: "fixture" }, units: 5, edges: edgeList.length, relations: edgeList.length, internal: 0, selfLoops: 0, externalRelations: 0, unitsInCycles: sccs.reduce((n, scc) => n + scc.units.length, 0), sccs,
  fanIn: { min: 0, median: 0, p90: 0, max: 0 }, fanOut: { min: 0, median: 0, p90: 0, max: 0 }, metrics: [], edgeList,
});

suite("Architecture cycle path extraction", () => {
  test("extracts actual directed cycles deterministically and excludes cross-SCC links", () => {
    const report = base([["a", "b", 1], ["b", "c", 1], ["c", "a", 1], ["a", "x", 1], ["x", "y", 1], ["y", "x", 1]], [
      { id: 0, units: ["a", "b", "c"], edges: 3, exampleCycle: ["a", "b", "c", "a"] },
      { id: 1, units: ["x", "y"], edges: 2, exampleCycle: ["x", "y", "x"] },
    ]);
    const first = extractArchitectureCycles(report, 0), second = extractArchitectureCycles(report, 0);
    assert.deepStrictEqual(first, second);
    assert.deepStrictEqual(first.paths[0].units, ["a", "b", "c", "a"]);
    assert.strictEqual(extractArchitectureCycles(report, 1).paths[0].units.includes("a"), false);
    assert.deepStrictEqual(extractArchitectureCycles(report, 99).paths, []);
  });

  test("samples multiple distinct real cycles without reversing edge direction", () => {
    const report = base([["a", "b", 1], ["b", "a", 1], ["a", "c", 1], ["c", "a", 1], ["b", "c", 1], ["c", "b", 1]], [
      { id: 0, units: ["a", "b", "c"], edges: 6, exampleCycle: ["a", "b", "a"] },
    ]);
    const cycles = extractArchitectureCycles(report, 0);
    assert.ok(cycles.paths.length >= 3);
    assert.ok(cycles.paths.every((path) => path.units[0] === path.units[path.units.length - 1]));
  });

  test("bounds path count and edge expansions and reports truncation", () => {
    const report = base([["a", "b", 1], ["b", "a", 1], ["a", "c", 1], ["c", "a", 1], ["b", "c", 1], ["c", "b", 1]], [
      { id: 0, units: ["a", "b", "c"], edges: 6, exampleCycle: ["a", "b", "a"] },
    ]);
    assert.strictEqual(extractArchitectureCycles(report, 0, { maxPaths: 1 }).truncated, true);
    const expansionBound = extractArchitectureCycles(report, 0, { maxPaths: 100, maxExpansions: 1 });
    assert.strictEqual(expansionBound.truncated, true);
    assert.ok(expansionBound.expansions <= 1);
  });
});
