/**
 * D2 Wipe Reveal for React Flow (the contract of webgl/scene.ts, drawn with DOM clipping): Hidden runs the boundary from the group's right edge to its left edge and Show is the same
 * path in the other direction, 350 ms with the shared in-out ease; a wipe started while the same group's wipe runs goes on from the boundary where it is. The boundary and the
 * clipping are in world units (the node's own coordinates), so a camera move during the wipe does not disturb it. The state is committed first; this is only its picture.
 */
import { TRANSITION_MS, wipeLegDuration, wipeLegPosition } from "../../src/shared/transitionMath";

type Leg = { from: number; to: number; start: number; duration: number };
type Running = { boundary: number; stop: () => void };
const running = new Map<string, Running>();

export type WipeCard = { el: HTMLElement; left: number; width: number };

/** `left`/`right`: the group's edges in world x; `cards`: the elements that change, with their own world x and width. `hide`: the boundary heads for the left edge. */
export function runGroupWipe(groupId: string, left: number, right: number, cards: WipeCard[], hide: boolean, reducedMotion: boolean, onDone?: () => void): void {
  const prev = running.get(groupId);
  const from = prev ? prev.boundary : hide ? right : left;
  prev?.stop();
  const to = hide ? left : right;
  const clip = (b: number) => { for (const c of cards) { const visible = Math.max(0, Math.min(c.width, b - c.left)); c.el.style.clipPath = `inset(0 ${c.width - visible}px 0 0)`; } };
  const finish = () => { for (const c of cards) c.el.style.clipPath = ""; running.delete(groupId); onDone?.(); };
  if (reducedMotion || !cards.length) { finish(); return; }
  const leg: Leg = { from, to, start: performance.now(), duration: wipeLegDuration(TRANSITION_MS.wipe, left, right, from, to) };
  let raf = 0, stopped = false;
  const entry: Running = { boundary: from, stop: () => { stopped = true; cancelAnimationFrame(raf); } };
  running.set(groupId, entry);
  clip(from);
  const step = (now: number) => {
    if (stopped) return;
    const t = Math.min(1, (now - leg.start) / leg.duration);
    entry.boundary = wipeLegPosition(leg.from, leg.to, t);
    clip(entry.boundary);
    if (t < 1) raf = requestAnimationFrame(step);
    else finish();
  };
  raf = requestAnimationFrame(step);
}
