export type ArchitectureFocusRect = { x: number; y: number; width: number; height: number };
export type ArchitectureFocusPoint = { x: number; y: number };

/** Bounds the displayed nodes and the sampled path points of the currently rendered Architecture relations. */
export function architectureFocusBounds(rects: readonly ArchitectureFocusRect[], points: readonly ArchitectureFocusPoint[] = []): ArchitectureFocusRect | null {
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const rect of rects) {
    if (![rect.x, rect.y, rect.width, rect.height].every(Number.isFinite) || rect.width < 0 || rect.height < 0) {
      continue;
    }
    left = Math.min(left, rect.x); top = Math.min(top, rect.y);
    right = Math.max(right, rect.x + rect.width); bottom = Math.max(bottom, rect.y + rect.height);
  }
  for (const point of points) {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) {
      continue;
    }
    left = Math.min(left, point.x); top = Math.min(top, point.y);
    right = Math.max(right, point.x); bottom = Math.max(bottom, point.y);
  }
  return Number.isFinite(left) ? { x: left, y: top, width: right - left, height: bottom - top } : null;
}
