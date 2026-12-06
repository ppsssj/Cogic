import { architecturePolicyIncludesEdge, architectureRelativePath, type DependencyPolicy, type LevelReport, type UnitMetrics } from "./architectureMetrics";
import type { ArchitectureMetric } from "./architectureViewState";
import type { ArchitectureView } from "./architectureView";
import type { GraphEdge } from "../shared/protocol";
import { aggregateEdges, type DrawnEdge, type VisualEdge } from "../shared/edgeAggregation";

export type ArchitectureNodeVisual = {
  state: "heat" | "cycle" | "self-loop" | "null" | "unmapped";
  bin?: number;
  value: number | null;
  coverage: UnitMetrics["coverage"] | "unmapped";
  groupId?: number;
  title: string;
};

export type ArchitecturePairRole = "incoming" | "outgoing" | "internal" | "cycle" | "overview" | "overviewCycle";
export type ArchitectureScale = { min: number; max: number; fixed: boolean; note: string };
export type ArchitectureLegendSummary = {
  metricLabel: string;
  levelLabel: string;
  scale: ArchitectureScale;
  analyzedFiles: number;
  referencedOnlyFiles: number;
  unitCount: number;
  dependencyPairs: number;
  unitsInCycles: number;
  scopeDescription: string;
  hasSelection: boolean;
  selectedUnits: number;
  guidance: string;
  unrepresentedPairs: number;
  /** Directed report pairs with a concrete Architecture edge in the current Canvas projection. */
  visiblePairs?: string[];
};

/** Uses the shared geometry grouping contract after candidates have been policy- and unit-filtered. */
export function aggregateArchitectureVisualEdges(candidates: readonly VisualEdge[]): DrawnEdge[] {
  return aggregateEdges(candidates.map((edge) => ({
    ...edge,
    kind: "calls",
    label: undefined,
    collapsedBridge: true,
    architecture: true,
    kindLabel: "dependency",
  })));
}

export function architectureFileUnit(path: string, root: string): string | null {
  return architectureRelativePath(path, root);
}

export function architectureFolderUnit(path: string, root: string): string | null {
  return architectureRelativePath(path, root);
}

export function architectureSelectionUnits(view: ArchitectureView, root: string, ids: readonly string[]): Set<string> {
  const units = new Set<string>();
  for (const id of ids) {
    const unit = view.nodeUnits.get(id);
    if (unit) {units.add(unit); continue;}
    if (view.report.level === "file" && id.startsWith("file:")) {
      const file = architectureFileUnit(id.slice(5), root);
      if (file) {units.add(file);}
    } else if (view.report.level === "folder" && id.startsWith("folder:")) {
      const folder = architectureFolderUnit(id.slice(7), root);
      if (folder) {units.add(folder);}
    }
  }
  return units;
}

export function architectureNodeUnit(view: ArchitectureView, root: string, node: { id: string; type?: string; data: Record<string, unknown> }): string | null {
  if (view.report.level === "symbol") {return node.type === "code" ? view.nodeUnits.get(node.id) ?? null : null;}
  if (view.report.level === "file" && node.type === "fileGroup") {return architectureFileUnit(String(node.data.file ?? ""), root);}
  if (view.report.level === "folder" && node.type === "folderGroup") {return architectureFolderUnit(String(node.data.path ?? ""), root);}
  return null;
}

export function architectureMetricValue(metric: ArchitectureMetric, unit: UnitMetrics): number | null {
  switch (metric) {
    case "fanIn": return unit.fanIn;
    case "fanOut": return unit.fanOut;
    case "instability": return unit.instability;
    case "cycles": return null;
  }
}

/** Fan metrics use a robust p90 cap and square-root compression; Instability remains a fixed 0..1 range. */
export function architectureScale(report: LevelReport, metric: ArchitectureMetric): ArchitectureScale {
  if (metric === "instability") {return { min: 0, max: 1, fixed: true, note: "Martin's Instability, 0 to 1; no quality direction implied." };}
  if (metric === "cycles") {return { min: 0, max: 0, fixed: true, note: "Each cycle group has its own categorical color; color does not encode severity." };}
  const values = report.metrics.map((unit) => architectureMetricValue(metric, unit)).filter((value): value is number => value !== null).sort((a, b) => a - b);
  if (!values.length) {return { min: 0, max: 0, fixed: false, note: "No metric values are available." };}
  let p90 = values[Math.max(0, Math.ceil(values.length * 0.9) - 1)] ?? 0;
  if (p90 === 0 && values.some((value) => value > 0)) {
    const positive = values.filter((value) => value > 0);
    p90 = positive[Math.max(0, Math.ceil(positive.length * 0.9) - 1)] ?? 0;
    return { min: 0, max: p90, fixed: false, note: `0 to ${p90} (p90 of positive values; zero remains the baseline, larger values share the top color).` };
  }
  return { min: 0, max: p90, fixed: false, note: p90 > 0 ? `0 to ${p90} (p90 cap; larger values share the top color).` : "All values are 0." };
}

export function architectureOverviewEdgeRoles(report: LevelReport, metric: ArchitectureMetric): Map<string, ArchitecturePairRole> {
  const roles = new Map<string, ArchitecturePairRole>();
  const unitScc = new Map(report.metrics.map((unit) => [unit.unit, unit.scc]));
  for (const [source, target] of report.edgeList) {
    const sourceScc = unitScc.get(source);
    const targetScc = unitScc.get(target);
    const inSameCycle = metric === "cycles" && sourceScc !== null && sourceScc !== undefined && sourceScc === targetScc;
    roles.set(architecturePairKey(source, target), inSameCycle ? "overviewCycle" : "overview");
  }
  return roles;
}

export function architectureLegendSummary(
  view: ArchitectureView,
  metric: ArchitectureMetric,
  hasSelection: boolean,
  selectedUnits: number,
  unrepresentedPairs: number,
  selectedCycleGroups = 0,
): ArchitectureLegendSummary {
  const metricLabel = metric === "fanIn" ? "Fan-in" : metric === "fanOut" ? "Fan-out" : metric === "instability" ? "Instability" : "Cycles";
  const levelLabel = view.report.level[0].toUpperCase() + view.report.level.slice(1);
  let guidance: string;
  if (hasSelection) {
    guidance = selectedUnits === 0 && selectedCycleGroups === 0
      ? "Selected visual target does not map to an Architecture unit."
      : metric === "fanIn" ? "Incoming dependencies: external → selected."
        : metric === "fanOut" ? "Outgoing dependencies: selected → external."
          : metric === "instability" ? "Incoming and outgoing dependencies use separate colors."
            : selectedCycleGroups === 0 ? "Selected unit is not in a multi-unit SCC; a self-loop is marked on its node." : "Cycle-colored edges show the selected SCC and its internal dependencies.";
    if (selectedUnits > 1) {guidance += " Internal selection dependencies are also shown.";}
  } else {
    guidance = metric === "cycles"
      ? "Cycle-colored edges are internal to separate SCCs; other dependencies are neutral."
      : "All in-scope dependencies use a neutral style; node color encodes the metric.";
  }
  if (unrepresentedPairs > 0) {guidance += ` ${unrepresentedPairs} dependency pair(s) have no matching visible Canvas edge.`;}
  return {
    metricLabel,
    levelLabel,
    scale: architectureScale(view.report, metric),
    analyzedFiles: view.analyzedFiles,
    referencedOnlyFiles: view.referencedOnlyFiles,
    unitCount: view.report.units,
    dependencyPairs: view.report.edgeList.length,
    unitsInCycles: view.report.unitsInCycles,
    scopeDescription: view.report.scope.description,
    hasSelection,
    selectedUnits,
    guidance,
    unrepresentedPairs,
  };
}

function binFor(value: number, scale: ArchitectureScale, metric: ArchitectureMetric): number {
  if (scale.max <= 0) {return 0;}
  const normalized = metric === "instability"
    ? Math.max(0, Math.min(1, value))
    : Math.sqrt(Math.max(0, Math.min(scale.max, value)) / scale.max);
  return Math.max(0, Math.min(5, Math.round(normalized * 5)));
}

export function architectureNodeVisuals(report: LevelReport, metric: ArchitectureMetric): Map<string, ArchitectureNodeVisual> {
  const scale = architectureScale(report, metric);
  const metrics = new Map(report.metrics.map((unit) => [unit.unit, unit]));
  const sccs = [...report.sccs].sort((a, b) => a.id - b.id);
  const sccBin = new Map(sccs.map((scc, index) => [scc.id, index % 6]));
  const out = new Map<string, ArchitectureNodeVisual>();
  for (const unit of report.metrics) {
    const coverage = unit.coverage;
    if (metric === "cycles") {
      if (unit.scc !== null) {
        out.set(unit.unit, { state: "cycle", bin: sccBin.get(unit.scc) ?? 0, value: null, coverage, groupId: unit.scc, title: `${unit.unit}: strongly connected component ${unit.scc + 1}; ${coverage} coverage.` });
      } else if (unit.selfLoops > 0) {
        out.set(unit.unit, { state: "self-loop", value: null, coverage, title: `${unit.unit}: ${unit.selfLoops} self-loop relation(s); not a multi-unit cycle. ${coverage} coverage.` });
      } else {
        out.set(unit.unit, { state: "null", value: null, coverage, title: `${unit.unit}: not in a multi-unit cycle; ${coverage} coverage.` });
      }
      continue;
    }
    const value = architectureMetricValue(metric, unit);
    if (value === null) {
      out.set(unit.unit, { state: "null", value: null, coverage, title: `${unit.unit}: unavailable for ${metric}; ${coverage} coverage.` });
    } else {
      out.set(unit.unit, { state: "heat", bin: binFor(value, scale, metric), value, coverage,
        title: `${unit.unit}: ${metric === "instability" ? value.toFixed(3) : value}${coverage === "referenced-only" ? "; referenced-only" : coverage === "unknown" ? "; coverage unknown" : ""}.` });
    }
  }
  for (const unit of metrics.keys()) {if (!out.has(unit)) {out.set(unit, { state: "unmapped", value: null, coverage: "unmapped", title: `${unit}: no visual mapping.` });}}
  return out;
}

/** Directs emphasis only through dependency pairs present in this policy's existing LevelReport. */
export function architectureDependencyEmphasis(
  report: LevelReport,
  metric: ArchitectureMetric,
  selectedUnits: ReadonlySet<string>,
): { units: Set<string>; pairs: Map<string, ArchitecturePairRole>; selectedSccs: Set<number> } {
  const units = new Set(selectedUnits);
  const pairs = new Map<string, ArchitecturePairRole>();
  const selectedSccs = new Set<number>();
  const byUnit = new Map(report.metrics.map((unit) => [unit.unit, unit]));
  const pairKey = (source: string, target: string) => JSON.stringify([source, target]);
  if (metric === "cycles") {
    for (const id of selectedUnits) {
      const scc = byUnit.get(id)?.scc;
      if (scc !== null && scc !== undefined) {selectedSccs.add(scc);}
    }
    for (const scc of report.sccs) {
      if (!selectedSccs.has(scc.id)) {continue;}
      for (const unit of scc.units) {units.add(unit);}
    }
    const inside = new Set(units);
    for (const [source, target] of report.edgeList) {if (inside.has(source) && inside.has(target) && (byUnit.get(source)?.scc !== null) && byUnit.get(source)?.scc === byUnit.get(target)?.scc) {pairs.set(pairKey(source, target), "cycle");}}
    return { units, pairs, selectedSccs };
  }
  for (const [source, target] of report.edgeList) {
    const fromSelected = selectedUnits.has(source), toSelected = selectedUnits.has(target);
    if (metric === "fanIn" && toSelected) {
      units.add(source);
      pairs.set(pairKey(source, target), fromSelected ? "internal" : "incoming");
    } else if (metric === "fanOut" && fromSelected) {
      units.add(target);
      pairs.set(pairKey(source, target), toSelected ? "internal" : "outgoing");
    } else if (metric === "instability" && (fromSelected || toSelected)) {
      units.add(source);
      units.add(target);
      pairs.set(pairKey(source, target), fromSelected && toSelected ? "internal" : fromSelected ? "outgoing" : "incoming");
    }
  }
  return { units, pairs, selectedSccs };
}

export function architecturePairKey(source: string, target: string): string {
  return JSON.stringify([source, target]);
}

/** A projected Canvas edge is emphasized only when every source member maps to the same semantic role. */
export function architectureProjectedEdgeRole(
  members: readonly { id: string; source: string; target: string }[],
  relationById: ReadonlyMap<string, GraphEdge>,
  nodeUnits: ReadonlyMap<string, string>,
  policy: DependencyPolicy,
  emphasizedPairs: ReadonlyMap<string, ArchitecturePairRole>,
): ArchitecturePairRole | null {
  if (!members.length) {return null;}
  let commonRole: ArchitecturePairRole | null = null;
  for (const member of members) {
    const relation = relationById.get(member.id);
    const source = nodeUnits.get(member.source);
    const target = nodeUnits.get(member.target);
    if (!relation || !architecturePolicyIncludesEdge(relation, policy) || !source || !target) {return null;}
    const role = emphasizedPairs.get(architecturePairKey(source, target));
    if (!role || (commonRole !== null && role !== commonRole)) {return null;}
    commonRole = role;
  }
  return commonRole;
}
