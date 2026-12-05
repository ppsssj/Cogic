import { analyzeLevel, architectureUnitForNode, POLICIES, type Level, type LevelReport } from "./architectureMetrics";
import { findExternalDuplicates } from "../shared/semanticProjection";
import type { GraphPayload } from "../shared/protocol";

export type ArchitecturePolicy = "default" | "value" | "type";
/** nodeUnits covers source GraphPayload node identities; it does not map projected folder/file group representatives. */
export type ArchitectureView = { report: LevelReport; nodeUnits: Map<string, string>; analyzedFiles: number; referencedOnlyFiles: number };

/** The input is the whole current graph, before renderer filters, Focus or projection. */
export function buildArchitectureView(graph: GraphPayload, root: string, level: Level, policy: ArchitecturePolicy): ArchitectureView {
  const report = analyzeLevel({ graph, root, policy: POLICIES[policy], scope: { kind: "partial", description: "Current graph, not project-wide" } }, level);
  const aliases = findExternalDuplicates(graph).aliases;
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  const nodeUnits = new Map<string, string>();
  const analyzed = new Set<string>(), referenced = new Set<string>();
  for (const node of graph.nodes) {
    const canonical = nodes.get(aliases.get(node.id) ?? node.id) ?? node;
    const unit = architectureUnitForNode(canonical, root, level);
    if (unit !== null) {nodeUnits.set(node.id, unit);}
    const file = architectureUnitForNode(node, root, "file");
    if (file !== null && node.kind === "file") {analyzed.add(file);}
    else if (file !== null && node.kind === "external") {referenced.add(file);}
  }
  for (const use of graph.fileValueUses ?? []) {
    const file = architectureUnitForNode({ file: use.target } as GraphPayload["nodes"][number], root, "file");
    if (file !== null) {referenced.add(file);}
  }
  for (const file of analyzed) {referenced.delete(file);}
  return { report, nodeUnits, analyzedFiles: analyzed.size, referencedOnlyFiles: referenced.size };
}
