// Pure path geometry for the P16 WebGL renderer: parses the SVG paths React Flow's path functions return,
// flattens curves, finds the marker angle and splits a polyline into SVG-style dashes. No DOM, no Pixi;
// unit-tested in src/test/webglGeometry.test.ts.

export type Pt = { x: number; y: number };

export type Cmd = { c: "M" | "L" | "Q" | "C"; p: number[] };

/** Parses the M/L/Q/C absolute commands React Flow emits. */
export function parsePath(d: string): Cmd[] {
  const out: Cmd[] = [];
  const re = /([MLQC])([^MLQC]*)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(d))) {
    const p = (m[2].match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi) ?? []).map(Number);
    out.push({ c: m[1] as Cmd["c"], p });
  }
  return out;
}

/** Flattens a path to a polyline (about one point per `step` px of curve). */
export function flatten(cmds: Cmd[], step = 6): Pt[] {
  const pts: Pt[] = [];
  let cur: Pt = { x: 0, y: 0 };
  for (const { c, p } of cmds) {
    if (c === "M") {
      cur = { x: p[0], y: p[1] };
      pts.push(cur);
    } else if (c === "L") {
      cur = { x: p[0], y: p[1] };
      pts.push(cur);
    } else if (c === "Q") {
      const [cx, cy, x, y] = p;
      const n = Math.max(2, Math.ceil((Math.hypot(cx - cur.x, cy - cur.y) + Math.hypot(x - cx, y - cy)) / step));
      for (let i = 1; i <= n; i++) {
        const t = i / n;
        const a = (1 - t) * (1 - t);
        const b = 2 * (1 - t) * t;
        const e = t * t;
        pts.push({ x: a * cur.x + b * cx + e * x, y: a * cur.y + b * cy + e * y });
      }
      cur = { x, y };
    } else {
      const [x1, y1, x2, y2, x, y] = p;
      const len = Math.hypot(x1 - cur.x, y1 - cur.y) + Math.hypot(x2 - x1, y2 - y1) + Math.hypot(x - x2, y - y2);
      const n = Math.max(4, Math.ceil(len / step));
      for (let i = 1; i <= n; i++) {
        const t = i / n;
        const u = 1 - t;
        pts.push({
          x: u * u * u * cur.x + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x,
          y: u * u * u * cur.y + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y,
        });
      }
      cur = { x, y };
    }
  }
  return pts;
}

/** The direction at the end of the path (the SVG marker's `orient=auto`). */
export function endAngle(cmds: Cmd[]): number {
  const last = cmds[cmds.length - 1];
  if (!last) {return 0;}
  const end = { x: last.p[last.p.length - 2], y: last.p[last.p.length - 1] };
  let prev: Pt | null = null;
  if (last.c === "C") {prev = { x: last.p[2], y: last.p[3] };}
  else if (last.c === "Q") {prev = { x: last.p[0], y: last.p[1] };}
  else {
    const before = cmds[cmds.length - 2];
    if (before) {prev = { x: before.p[before.p.length - 2], y: before.p[before.p.length - 1] };}
  }
  if (!prev || (prev.x === end.x && prev.y === end.y)) {
    const pts = flatten(cmds, 2);
    prev = pts[pts.length - 2] ?? end;
  }
  return Math.atan2(end.y - prev.y, end.x - prev.x);
}

/** Splits a polyline into dash runs (SVG stroke-dasharray with offset 0). */
export function dashSegments(pts: Pt[], pattern: number[]): Pt[][] {
  const runs: Pt[][] = [];
  if (pts.length < 2 || !pattern.length || pattern.every((v) => v <= 0)) {return runs;}
  let pi = 0;
  let left = pattern[0];
  let on = true;
  let run: Pt[] | null = null;
  for (let i = 1; i < pts.length; i++) {
    let a = pts[i - 1];
    const b = pts[i];
    let segLen = Math.hypot(b.x - a.x, b.y - a.y);
    while (segLen > 0) {
      const take = Math.min(left, segLen);
      const t = take / segLen;
      const m = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      if (on) {
        if (!run) {
          run = [a];
          runs.push(run);
        }
        run.push(m);
      }
      segLen -= take;
      left -= take;
      a = m;
      if (left <= 1e-6) {
        pi = (pi + 1) % pattern.length;
        left = pattern[pi];
        on = !on;
        run = null;
      }
    }
  }
  return runs;
}

export function parseDash(v: string | undefined): number[] | null {
  if (!v || v === "none") {return null;}
  const parts = v.split(/[\s,]+/).map(Number).filter((n) => Number.isFinite(n));
  if (!parts.length || parts.every((n) => n === 0)) {return null;}
  return parts.length % 2 ? [...parts, ...parts] : parts;
}

