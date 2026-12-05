import type { EdgeMember } from "./edgeAggregation";

/** A projected edge represents its original members; preview never changes the projection or focus. */
export function isPreviewedRelation(members: readonly Pick<EdgeMember, "id">[], previewId: string | null | undefined, drawnId?: string): boolean {
  return Boolean(previewId && (previewId === drawnId || members.some((member) => member.id === previewId)));
}

/** Shared edge style consumed by both React Flow and WebGL. */
export const RELATION_PREVIEW_STYLE = { stroke: "#fbbf24", strokeWidth: 3.4, opacity: 1 } as const;

/** Hover takes precedence; leaving restores the open lens selection. */
export function relationHighlightId(hover: string | null | undefined, inspectorSelection: string | null | undefined, canvasSelection: string | null | undefined): string | null {
  return hover ?? inspectorSelection ?? canvasSelection ?? null;
}
