export type GroupBodyHit =
  | { type: "node" }
  | { type: "background" }
  | { type: "edge"; edgeId: string };

/** Resolves clicks in an expanded group body after controls and real nodes have already had hit-test priority. */
export function resolveGroupBodyHit(isExpandedGroupBody: boolean, edgeId: string | null): GroupBodyHit {
  if (!isExpandedGroupBody) {
    return { type: "node" };
  }
  return edgeId ? { type: "edge", edgeId } : { type: "background" };
}
