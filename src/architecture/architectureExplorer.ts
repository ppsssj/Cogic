import type { GraphEdge, GraphNode, GraphPayload } from "../shared/protocol";
import { architectureRelationMemberIds, architectureUnitForNode, type DependencyPolicy, type LevelReport, type UnitMetrics } from "./architectureMetrics";
import { resolveExternalDuplicates } from "../shared/semanticProjection";
import type { ArchitectureMetric } from "./architectureViewState";

export type RankingRow = { unit: string; value: number | null; metrics: UnitMetrics; displayName: string; sourceNodeId: string | null };
export type DependencyDetail = {
  source: string; target: string; relationCount: number; members: GraphEdge[];
  /** Canvas member edges are an incomplete explanation when fileValueUses contributed to this pair. */
  fileValueUseCount: number; canvasMemberCount: number;
};
export const ARCHITECTURE_RANKING_PAGE_SIZE = 20;

/** Small, truthful paging window for the Inspector; callers render only `visible` rows. */
export function architectureRankingWindow(total: number, requestedVisible: number, pageSize = ARCHITECTURE_RANKING_PAGE_SIZE) {
  const safeTotal = Math.max(0, Math.floor(total));
  const visible = Math.min(safeTotal, Math.max(0, Math.floor(requestedVisible)));
  const nextVisible = Math.min(safeTotal, visible + Math.max(1, Math.floor(pageSize)));
  return { visible, remaining: safeTotal - visible, nextVisible, nextPageSize: nextVisible - visible };
}
const compareUnitIds = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

const unitValue = (metric: ArchitectureMetric, unit: UnitMetrics): number | null => metric === "fanIn" ? unit.fanIn : metric === "fanOut" ? unit.fanOut : metric === "instability" ? unit.instability : null;

export function buildMetricRanking(report: LevelReport, nodes: readonly GraphNode[], metric: Exclude<ArchitectureMetric, "cycles">, limit = 20): { rows: RankingRow[]; total: number } {
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const rows = report.metrics.map((metrics): RankingRow => {
    const node = report.level === "symbol" ? nodeById.get(metrics.unit) : undefined;
    const name = node?.name ?? metrics.unit.replace(/\\/g, "/").split("/").filter(Boolean).pop() ?? metrics.unit;
    return { unit: metrics.unit, metrics, value: unitValue(metric, metrics), displayName: name, sourceNodeId: node?.id ?? null };
  }).sort((a, b) => {
    if (a.value === null && b.value !== null) {return 1;}
    if (b.value === null && a.value !== null) {return -1;}
    return (b.value ?? 0) - (a.value ?? 0) || compareUnitIds(a.unit, b.unit);
  });
  return { rows: rows.slice(0, Math.max(0, limit)), total: rows.length };
}

/** Resolve report unit pairs to real, policy-included source members; never fabricates a Canvas relation. */
export function buildDependencyDetails(graph: GraphPayload, root: string, report: LevelReport, policy: DependencyPolicy): DependencyDetail[] {
  const normalized = resolveExternalDuplicates(graph).graph ?? graph;
  const nodeById = new Map(normalized.nodes.map((node) => [node.id, node]));
  const acceptedIds = architectureRelationMemberIds(graph, root, report.level, policy);
  const edgesByPair = new Map<string, GraphEdge[]>();
  const pairKey = (source: string, target: string) => JSON.stringify([source, target]);
  for (const edge of normalized.edges) {
    if (!acceptedIds.has(edge.id)) {continue;}
    const source = nodeById.get(edge.source), target = nodeById.get(edge.target);
    if (!source || !target) {continue;}
    const from = architectureUnitForNode(source, root, report.level), to = architectureUnitForNode(target, root, report.level);
    if (from === null || to === null || from === to) {continue;}
    const key = pairKey(from, to), group = edgesByPair.get(key) ?? [];
    if (!group.some((candidate) => candidate.id === edge.id)) {group.push(edge);}
    edgesByPair.set(key, group);
  }
  const fileUsesByPair = new Map<string, number>();
  if (policy.includeFileValueUses && report.level !== "symbol") {
    for (const use of graph.fileValueUses ?? []) {
      const from = architectureUnitForNode({ file: use.source } as GraphNode, root, report.level);
      const to = architectureUnitForNode({ file: use.target } as GraphNode, root, report.level);
      if (from === null || to === null || from === to) {continue;}
      const key = pairKey(from, to);
      fileUsesByPair.set(key, (fileUsesByPair.get(key) ?? 0) + 1);
    }
  }
  return report.edgeList.map(([source, target, relationCount]) => {
    const key = pairKey(source, target), members = edgesByPair.get(key) ?? [];
    return { source, target, relationCount, members, fileValueUseCount: fileUsesByPair.get(key) ?? 0, canvasMemberCount: members.length };
  });
}

