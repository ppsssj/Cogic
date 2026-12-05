import * as assert from "assert";
import { ArchitectureViewCache, effectiveArchitectureMetric, resolveArchitectureLevel } from "../architecture/architectureViewState";

suite("Architecture level follows the applied Semantic View", () => {
  const status = (applied: "folder" | "file" | "symbol" | "detail" | null, webgl = true, suspended: "export" | "trace" | "runtime" | null = null) => ({ applied, webgl, suspended });
  const resolve = (viewMode: "auto" | "folder" | "file" | "symbol" | "detail", applied: "folder" | "file" | "symbol" | "detail" | null = null, options: { renderer?: "webgl" | "reactflow"; enabled?: boolean; webgl?: boolean; suspended?: "export" | "trace" | "runtime" | null; previous?: "symbol" | "file" | "folder" } = {}) => resolveArchitectureLevel({
    renderer: options.renderer ?? "webgl",
    semanticZoomEnabled: options.enabled ?? true,
    viewMode,
    status: status(applied, options.webgl ?? true, options.suspended ?? null),
    previousLevel: options.previous ?? "symbol",
  });

  test("maps manual Views and Auto applied LODs to metric levels", () => {
    assert.strictEqual(resolve("folder", "symbol"), "folder");
    assert.strictEqual(resolve("file", "folder"), "file");
    assert.strictEqual(resolve("symbol", "folder"), "symbol");
    assert.strictEqual(resolve("detail", "folder"), "symbol");
    assert.strictEqual(resolve("auto", "folder"), "folder");
    assert.strictEqual(resolve("auto", "file"), "file");
    assert.strictEqual(resolve("auto", "detail"), "symbol");
  });

  test("uses Symbol when Semantic View is off or uninitialized and holds level during export", () => {
    assert.strictEqual(resolve("folder", "folder", { enabled: false }), "symbol");
    assert.strictEqual(resolve("auto", "folder", { renderer: "reactflow", webgl: false }), "folder");
    assert.strictEqual(resolve("folder", "folder", { renderer: "reactflow", webgl: false }), "folder");
    assert.strictEqual(resolve("auto", null), "symbol");
    assert.strictEqual(resolveArchitectureLevel({ renderer: "webgl", semanticZoomEnabled: true, viewMode: "auto", status: null, previousLevel: "folder" }), "symbol");
    assert.strictEqual(resolve("auto", null, { suspended: "export", previous: "file" }), "file");
  });

  test("keeps Instability preference while substituting Fan-in only at Symbol level", () => {
    assert.strictEqual(effectiveArchitectureMetric("instability", "symbol"), "fanIn");
    assert.strictEqual(effectiveArchitectureMetric("instability", "folder"), "instability");
    assert.strictEqual(effectiveArchitectureMetric("fanOut", "symbol"), "fanOut");
  });
});

suite("Architecture view result cache", () => {
  test("reuses matching inputs, distinguishes policy and level, and isolates replaced GraphPayload objects", () => {
    const cache = new ArchitectureViewCache<object, string>();
    const graph = {};
    let builds = 0;
    const build = () => `result-${++builds}`;
    assert.strictEqual(cache.get(graph, "/root", "file", "default", build), "result-1");
    assert.strictEqual(cache.get(graph, "/root", "file", "default", build), "result-1");
    assert.strictEqual(cache.get(graph, "/root", "symbol", "default", build), "result-2");
    assert.strictEqual(cache.get(graph, "/root", "file", "value", build), "result-3");
    assert.strictEqual(cache.get({}, "/root", "file", "default", build), "result-4");
    assert.strictEqual(builds, 4);
  });

  test("bounds entries per graph", () => {
    const cache = new ArchitectureViewCache<object, number>(2);
    const graph = {};
    let builds = 0;
    const build = () => ++builds;
    cache.get(graph, "/root", "symbol", "default", build);
    cache.get(graph, "/root", "file", "default", build);
    cache.get(graph, "/root", "folder", "default", build);
    assert.strictEqual(cache.get(graph, "/root", "symbol", "default", build), 4);
    assert.strictEqual(builds, 4);
  });
});
