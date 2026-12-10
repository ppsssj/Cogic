import type { GraphNode } from "../shared/protocol";

/** Cheap eligibility check shared with the webview; source contents still require host validation. */
export function isRuntimeEndpointCandidate(node: GraphNode): boolean {
  return (node.kind === "function" || node.kind === "method") &&
    /^(?:[a-z]:[\\/]|\\\\|\/)/i.test(node.file) &&
    /\.(?:ts|tsx|mts|cts|js|jsx|mjs|cjs)$/i.test(node.file);
}

export function isReusableObservationBreakpoint(bp: { enabled: boolean; condition?: string; hitCondition?: string; logMessage?: string }, column: number, endpointColumn: number): boolean {
  return bp.enabled && !bp.condition && !bp.hitCondition && !bp.logMessage && column === endpointColumn;
}
