import { analyzeCallPaths, type CallPathAnalysis } from "./callPathAnalysis";
import type { GraphPayload } from "../shared/protocol";

export function createHoverPreview(graph: GraphPayload | undefined, depth: number) {
  const cache = new Map<string, CallPathAnalysis | null>();
  return (start: string | null, end: string | null) => {
    if (!graph || !start || !end) {return null;}
    const key = JSON.stringify([start, end]);
    if (cache.has(key)) {return cache.get(key) ?? null;}
    const result = analyzeCallPaths(graph, start, end, depth);
    const preview = result.ok && result.analysis.reachable ? result.analysis : null;
    if (cache.size >= 32) {cache.delete(cache.keys().next().value!);}
    cache.set(key, preview);
    return preview;
  };
}

export function shouldFocusFrame(frame: string | null, follow: boolean, requestedFrame: string | null) {
  return Boolean(frame && (follow || frame === requestedFrame));
}
