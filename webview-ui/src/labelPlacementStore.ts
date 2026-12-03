/**
 * P18-D: label / badge placement shared by the renderers (src/shared/edgeLabel.ts).
 *
 * - The obstacles (cards, member rows, group headers, collapsed groups of the displayed layout) are set by CanvasPane,
 *   once per layout state.
 * - WebGL places every labelled edge of a state in one pass (`placeLabels`) at rest.
 * - React Flow has two modes. "global" (export: every element is rendered) collects the labelled edges and runs the
 *   same pass, so the export equals WebGL. "edge" (interactive React Flow, which renders only what is in view) places
 *   each label on its own route against the obstacles only (`labelPointOnPath`), so panning never moves a badge.
 */
import { labelPointOnPath, obstacleCounter, placeLabels, type LabelBox, type LabelItem, type LabelPlacement } from "../../src/shared/edgeLabel";
import type { ObstacleIndex } from "../../src/shared/obstacleRoute";

let blocked: ((b: LabelBox) => number) | undefined;
let obstaclesVersion = 0;
let mode: "edge" | "global" = "edge";
let version = 0;
const subs = new Set<() => void>();
const items = new Map<string, LabelItem & { key: string }>();
let placements = new Map<string, LabelPlacement>();
let placedKeys = new Map<string, string>();
let scheduled = false;

const notify = () => { version++; for (const f of [...subs]) {f();} };
export const labelPlacementVersion = () => version;
export function subscribeLabelPlacement(f: () => void) { subs.add(f); return () => { subs.delete(f); }; }
export const getLabelBlocked = () => blocked;
export const labelObstaclesVersion = () => obstaclesVersion;

export function setLabelObstacles(index: ObstacleIndex | null) {
  blocked = index ? obstacleCounter((b) => index.query(b).map((o) => ({ box: o.box, kind: o.kind }))) : undefined;
  obstaclesVersion++;
  placedKeys = new Map();
  schedule();
  notify();
}

export function setLabelPlacementMode(m: "edge" | "global") {
  if (m === mode) {return;}
  mode = m;
  placedKeys = new Map();
  schedule();
  notify();
}

function schedule() {
  if (mode !== "global" || scheduled) {return;}
  scheduled = true;
  queueMicrotask(() => {
    scheduled = false;
    placements = placeLabels([...items.values()], blocked);
    placedKeys = new Map([...items].map(([id, it]) => [id, it.key]));
    notify();
  });
}

/** React Flow: an edge with a label or badge reports its drawn route (only used in "global" mode). */
export function registerLabel(item: LabelItem, key: string) {
  const prev = items.get(item.id);
  if (prev && prev.key === key) {return;}
  items.set(item.id, { ...item, key });
  schedule();
}
export function unregisterLabel(id: string) {
  if (items.delete(id)) {schedule();}
}

/** The point for one labelled edge in React Flow: the state pass in "global" mode, else its own placement. */
export function labelPlacementFor(item: LabelItem, key: string): LabelPlacement {
  if (mode === "global" && placedKeys.get(item.id) === key) {
    const p = placements.get(item.id);
    if (p) {return p;}
  }
  return labelPointOnPath(item.cmds, item.size, { slot: item.slot, blocked });
}
