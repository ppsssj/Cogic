/**
 * P18-D: label / badge placement shared by the renderers (src/shared/edgeLabel.ts).
 *
 * - The obstacles (cards, member rows, group headers, collapsed groups of the displayed layout) are set by CanvasPane,
 *   once per layout state.
 * - WebGL places every labelled edge of a state in one pass (`placeLabels`) at rest.
 * - React Flow has two modes. "global" (export: every element is rendered) collects the labelled edges and runs the
 *   same pass, so the export equals WebGL. "edge" (interactive React Flow, which renders only what is in view) places
 *   the labelled siblings of one node pair together (`placeLabels` over that group): siblings share both nodes, so
 *   they are in view together, and panning never moves a badge. Groups do not avoid each other in this mode.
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
const groupCache = new Map<string, { key: string; placements: Map<string, LabelPlacement> }>();
let groupNotify = false;
/** `repair` placements of a label alone on its node pair, kept per state (cleared with the obstacles). */
const repairCache = new Map<string, { key: string; placement: LabelPlacement }>();

const notify = () => { version++; for (const f of [...subs]) {f();} };
export const labelPlacementVersion = () => version;
export function subscribeLabelPlacement(f: () => void) { subs.add(f); return () => { subs.delete(f); }; }
export const getLabelBlocked = () => blocked;
export const labelObstaclesVersion = () => obstaclesVersion;

export function setLabelObstacles(index: ObstacleIndex | null) {
  blocked = index ? obstacleCounter((b) => index.query(b).map((o) => ({ box: o.box, kind: o.kind }))) : undefined;
  obstaclesVersion++;
  placedKeys = new Map();
  groupCache.clear();
  repairCache.clear();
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

/** React Flow: an edge with a label or badge reports its drawn route ("global": the state pass; "edge": its sibling group). */
export function registerLabel(item: LabelItem, key: string) {
  const prev = items.get(item.id);
  if (prev && prev.key === key) {return;}
  items.set(item.id, { ...item, key });
  schedule();
  if (mode === "edge" && item.group) {notifyGroup();}
}
export function unregisterLabel(id: string) {
  const it = items.get(id);
  if (items.delete(id)) { schedule(); if (mode === "edge" && it?.group) {notifyGroup();} }
}
/** "edge" mode: a sibling registered or left; the siblings of its group re-read their placement once. */
function notifyGroup() {
  if (groupNotify) {return;}
  groupNotify = true;
  queueMicrotask(() => { groupNotify = false; notify(); });
}

/**
 * The point for one labelled edge in React Flow: the state pass in "global" mode, else its own placement.
 * `repair`: a label alone on its node pair also gets the repair pass of `placeLabels` (WebGL's pass: a label that finds no clear place ON its route sits next to it,
 * joined by a leader) instead of only the point on the route. Only the JSX props label asks for it; relation badges keep their placement.
 */
export function labelPlacementFor(item: LabelItem, key: string, repair = false): LabelPlacement {
  if (mode === "global" && placedKeys.get(item.id) === key) {
    const p = placements.get(item.id);
    if (p) {return p;}
  }
  if (item.group) {
    const sibs = [...items.values()].filter((it) => it.group === item.group);
    if (sibs.length > 1 && sibs.some((it) => it.id === item.id && it.key === key)) {
      const gk = `${obstaclesVersion}#` + sibs.map((it) => `${it.id}|${it.key}`).sort().join(";");
      let c = groupCache.get(item.group);
      if (!c || c.key !== gk) { c = { key: gk, placements: placeLabels(sibs, blocked) }; groupCache.set(item.group, c); }
      const p = c.placements.get(item.id);
      if (p) {return p;}
    }
  }
  if (repair) {
    const k = `${obstaclesVersion}#${key}`;
    const hit = repairCache.get(item.id);
    if (hit && hit.key === k) {return hit.placement;}
    const p = placeLabels([item], blocked).get(item.id);
    if (p) { repairCache.set(item.id, { key: k, placement: p }); return p; }
  }
  return labelPointOnPath(item.cmds, item.size, { slot: item.slot, blocked });
}
