import type { Level } from "./architectureMetrics";
import type { SemanticLod, SemanticViewMode } from "../shared/semanticZoom";

export type ArchitectureMetric = "fanIn" | "fanOut" | "cycles" | "instability";

export type ArchitectureRenderer = "webgl" | "reactflow";
export type ArchitectureSemanticStatus = {
  applied: SemanticLod | null;
  webgl: boolean;
  suspended: "export" | "trace" | "runtime" | null;
} | null;

export function levelForSemanticLod(lod: SemanticLod | null): Level {
  return lod === "folder" || lod === "file" ? lod : "symbol";
}

/** Resolve the metric unit from the canvas state without mutating the user's View setting. */
export function resolveArchitectureLevel(input: {
  renderer: ArchitectureRenderer;
  semanticZoomEnabled: boolean;
  viewMode: SemanticViewMode;
  status: ArchitectureSemanticStatus;
  previousLevel: Level;
}): Level {
  const { renderer, semanticZoomEnabled, viewMode, status, previousLevel } = input;
  // Renderer choice affects capabilities, not the semantic projection. React Flow fallback draws the same applied
  // Semantic LOD, so Architecture must use it rather than forcing Symbol solely because WebGL is unavailable.
  void renderer;
  if (!semanticZoomEnabled) {
    return "symbol";
  }
  if (viewMode === "auto") {
    if (status?.suspended === "export") {
      return previousLevel;
    }
    return levelForSemanticLod(status?.applied ?? null);
  }
  return levelForSemanticLod(viewMode);
}

/** Instability remains the user's selected metric but is shown as Fan-in while Symbol is active. */
export function effectiveArchitectureMetric(metric: ArchitectureMetric, level: Level): ArchitectureMetric {
  return metric === "instability" && level === "symbol" ? "fanIn" : metric;
}

/** A small per-GraphPayload cache; old graph results are unreachable when the payload is replaced. */
export class ArchitectureViewCache<TGraph extends object, TResult> {
  private readonly byGraph = new WeakMap<TGraph, Map<string, TResult>>();
  private readonly maxEntriesPerGraph: number;

  constructor(maxEntriesPerGraph = 12) {
    this.maxEntriesPerGraph = maxEntriesPerGraph;
  }

  get(graph: TGraph, root: string, level: Level, policy: string, build: () => TResult): TResult {
    let entries = this.byGraph.get(graph);
    if (!entries) {
      entries = new Map();
      this.byGraph.set(graph, entries);
    }
    const key = JSON.stringify([root, level, policy]);
    const cached = entries.get(key);
    if (cached !== undefined) {
      entries.delete(key);
      entries.set(key, cached);
      return cached;
    }
    const result = build();
    entries.set(key, result);
    while (entries.size > this.maxEntriesPerGraph) {
      const oldest = entries.keys().next().value as string | undefined;
      if (oldest === undefined) {
        break;
      }
      entries.delete(oldest);
    }
    return result;
  }
}

