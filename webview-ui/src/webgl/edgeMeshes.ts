import { Buffer, BufferUsage, Container, Geometry, GlProgram, Mesh, Shader, UniformGroup } from "pixi.js";
import type { Cmd, Pt } from "../../../src/shared/pathGeometry";

type Bounds = { x0: number; y0: number; x1: number; y1: number };
type Part = { vertices: Float32Array; indices: Uint32Array; bounds: Bounds };
export type EdgeMeshEntry = {
  z: number;
  path: Part;
  arrow?: Part;
  width: number;
  color: number;
  alpha: number;
  dash: number[] | null;
  animated: boolean;
  markerColor: number;
  markerAlpha: number;
};

const CHUNK = 48;
const SHAPE = 6;
const STYLE = 7;
const EMPTY = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };

const vertex = `#version 300 es
in vec2 aPosition;
in vec2 aNormal;
in vec2 aPath;
in vec3 aStroke;
in vec4 aColor;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
uniform float uPixel;
out vec2 vPath;
flat out vec3 vStroke;
flat out vec4 vColor;
void main() {
  float radius = max(aStroke.x, 0.0) + uPixel;
  vec2 pos = aPosition + aNormal * radius;
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(pos, 1.0)).xy, 0.0, 1.0);
  vPath = vec2(aPath.x, aPath.y * radius);
  vStroke = aStroke;
  vColor = aColor;
}`;

const fragment = `#version 300 es
precision highp float;
in vec2 vPath;
flat in vec3 vStroke;
flat in vec4 vColor;
uniform float uPixel;
uniform float uSolid;
uniform float uDashOffset;
out vec4 finalColor;
float dashIntegral(float x, float period, float onLength) {
  return floor(x / period) * onLength + min(mod(x, period), onLength);
}
void main() {
  float coverage = 1.0;
  if (vStroke.x >= 0.0) {
    float pixel = max(uPixel, fwidth(vPath.y));
    float d = vPath.y;
    float overlap = min(d + pixel * 0.5, vStroke.x) - max(d - pixel * 0.5, -vStroke.x);
    coverage = clamp(overlap / pixel, 0.0, 1.0);
    float period = abs(vStroke.z);
    if (period > 0.0 && uSolid < 0.5) {
      float span = max(0.001, fwidth(vPath.x));
      float start = vPath.x - span * 0.5 + (vStroke.z < 0.0 ? uDashOffset : 0.0);
      coverage *= clamp((dashIntegral(start + span, period, vStroke.y) -
        dashIntegral(start, period, vStroke.y)) / span, 0.0, 1.0);
    }
  }
  float alpha = vColor.a * coverage;
  finalColor = vec4(vColor.rgb * alpha, alpha);
}`;

function distance(a: Pt, b: Pt) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

// ---- P18-C1 tessellation: flat number buffers, no per-point objects or per-vertex arrays ----

/** Sampled centerline, reused between calls (x0, y0, x1, y1, ...). */
let scratch = new Float64Array(4096);
let count = 0;
function push(x: number, y: number) {
  if (count * 2 + 2 > scratch.length) {
    const grown = new Float64Array(scratch.length * 2);
    grown.set(scratch);
    scratch = grown;
  }
  scratch[count * 2] = x;
  scratch[count * 2 + 1] = y;
  count++;
}

/** Adaptive subdivision, the same rule and tolerance as before (exact mode). */
function sampleCurve(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number, depth: number) {
  const ex = dx - ax, ey = dy - ay;
  const span = Math.hypot(ex, ey);
  const excess = Math.hypot(bx - ax, by - ay) + Math.hypot(cx - bx, cy - by) + Math.hypot(dx - cx, dy - cy) - span;
  const devB = Math.abs((bx - ax) * ey - (by - ay) * ex), devC = Math.abs((cx - ax) * ey - (cy - ay) * ex);
  if (depth >= 12 || (excess <= 0.2 && Math.max(devB, devC) <= 0.2 * span)) {
    push(dx, dy);
    return;
  }
  const abx = (ax + bx) / 2, aby = (ay + by) / 2, bcx = (bx + cx) / 2, bcy = (by + cy) / 2, cdx = (cx + dx) / 2, cdy = (cy + dy) / 2;
  const abcx = (abx + bcx) / 2, abcy = (aby + bcy) / 2, bcdx = (bcx + cdx) / 2, bcdy = (bcy + cdy) / 2;
  const mx = (abcx + bcdx) / 2, my = (abcy + bcdy) / 2;
  sampleCurve(ax, ay, abx, aby, abcx, abcy, mx, my, depth + 1);
  sampleCurve(mx, my, bcdx, bcdy, cdx, cdy, dx, dy, depth + 1);
}

/** Fixed subdivision (motion mode): the point count depends only on the command structure. */
function uniformCurve(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number, n: number) {
  for (let i = 1; i <= n; i++) {
    const t = i / n, u = 1 - t;
    const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
    push(a * ax + b * bx + c * cx + d * dx, a * ay + b * by + c * cy + d * dy);
  }
}

/** Segments of a cubic / quadratic in motion mode. */
export const MOTION_CUBIC_SEGMENTS = 12;
export const MOTION_QUAD_SEGMENTS = 6;

/** Index arrays depend only on the point count: shared between edges and frames. */
const indexCache = new Map<number, Uint32Array>();
function stripIndices(points: number) {
  let idx = indexCache.get(points);
  if (!idx) {
    idx = new Uint32Array(Math.max(0, points - 1) * 6);
    for (let i = 0, k = 0; i < points - 1; i++, k += 2) idx.set([k, k + 1, k + 2, k + 2, k + 1, k + 3], i * 6);
    if (indexCache.size < 4096) indexCache.set(points, idx);
  }
  return idx;
}

/**
 * The stroke mesh of a canonical route. `exact` (at rest): adaptive subdivision to 0.2 px, as before P18-C1.
 * `motion` (during a transition): fixed subdivision, so an edge's vertex count stays the same from frame to frame and
 * its chunk can be updated in place. Both modes pass through every command end point exactly (the anchors).
 */
/**
 * P18-F options for motion mode (EXPERIMENT-PROTOCOL.md):
 *   - `reuse` (A1): the edge's previous strip; when the point count is unchanged its vertex array is rewritten instead
 *     of allocating a new one (a new Part object is still returned, so chunks see the change);
 *   - `segments` (B1): per-curve segment counts for this edge, fixed for the transition. When given (same curve count)
 *     they replace the fixed 12 / 6; `tolerance` (world units) fills them on first use from a chord-error bound.
 */
export type MotionOptions = { reuse?: Part; segments?: number[]; tolerance?: number; /** P18-F E1: sqrt instead of Math.hypot in the strip loop (both modes) */ fast?: boolean };

/** P18-F B1: segments so the chord error of a cubic stays within `tol` (|B''| <= 6 max second difference; error <= M/8n^2). */
function cubicSegments(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number, tol: number, max: number) {
  const m = 6 * Math.max(Math.hypot(ax - 2 * bx + cx, ay - 2 * by + cy), Math.hypot(bx - 2 * cx + dx, by - 2 * cy + dy));
  const n = Math.ceil(Math.sqrt(m / (8 * Math.max(tol, 1e-3))));
  return Math.min(max, Math.max(2, n));
}

export function tessellateEdge(commands: Cmd[], mode: "exact" | "motion" = "exact", motion?: MotionOptions) {
  count = 0;
  let curve = 0;
  const segs = mode === "motion" ? motion?.segments : undefined;
  for (const { c, p } of commands) {
    const ex = p[p.length - 2], ey = p[p.length - 1];
    if (!count || c === "M" || c === "L") { push(ex, ey); continue; }
    const sx = scratch[count * 2 - 2], sy = scratch[count * 2 - 1];
    if (c === "C") {
      if (mode === "exact") sampleCurve(sx, sy, p[0], p[1], p[2], p[3], ex, ey, 0);
      else {
        let n = MOTION_CUBIC_SEGMENTS;
        if (segs) { if (segs[curve] === undefined && motion?.tolerance) segs[curve] = cubicSegments(sx, sy, p[0], p[1], p[2], p[3], ex, ey, motion.tolerance, MOTION_CUBIC_SEGMENTS); n = segs[curve] ?? n; }
        uniformCurve(sx, sy, p[0], p[1], p[2], p[3], ex, ey, n);
      }
    } else {
      const b1x = sx + (p[0] - sx) * 2 / 3, b1y = sy + (p[1] - sy) * 2 / 3;
      const b2x = ex + (p[0] - ex) * 2 / 3, b2y = ey + (p[1] - ey) * 2 / 3;
      if (mode === "exact") sampleCurve(sx, sy, b1x, b1y, b2x, b2y, ex, ey, 0);
      else {
        let n = MOTION_QUAD_SEGMENTS;
        if (segs) { if (segs[curve] === undefined && motion?.tolerance) segs[curve] = cubicSegments(sx, sy, b1x, b1y, b2x, b2y, ex, ey, motion.tolerance, MOTION_QUAD_SEGMENTS); n = segs[curve] ?? n; }
        uniformCurve(sx, sy, b1x, b1y, b2x, b2y, ex, ey, n);
      }
    }
    curve++;
  }
  // drop repeated points (exact mode only: motion mode keeps its fixed count; a zero-length segment draws nothing)
  let n = 0;
  for (let i = 0; i < count; i++) {
    if (mode === "exact" && n && Math.abs(scratch[i * 2] - scratch[n * 2 - 2]) + Math.abs(scratch[i * 2 + 1] - scratch[n * 2 - 1]) <= 0.0001) continue;
    scratch[n * 2] = scratch[i * 2];
    scratch[n * 2 + 1] = scratch[i * 2 + 1];
    n++;
  }
  const reuse = mode === "motion" ? motion?.reuse : undefined;
  const fast = Boolean(motion?.fast);
  const vertices = reuse && reuse.vertices.length === n * 2 * SHAPE ? reuse.vertices : new Float32Array(n * 2 * SHAPE);
  let along = 0;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  let lx = 0, ly = 0; // the normal of the segment before the point
  for (let i = 0; i < n; i++) {
    const px = scratch[i * 2], py = scratch[i * 2 + 1];
    if (px < x0) x0 = px;
    if (px > x1) x1 = px;
    if (py < y0) y0 = py;
    if (py > y1) y1 = py;
    let rx = 0, ry = 0;
    if (i + 1 < n) {
      const qx = scratch[i * 2 + 2], qy = scratch[i * 2 + 3];
      const len = fast ? Math.sqrt((qx - px) * (qx - px) + (qy - py) * (qy - py)) : Math.hypot(qx - px, qy - py);
      if (len > 0) { rx = (py - qy) / len; ry = (qx - px) / len; } else { rx = lx; ry = ly; }
    }
    if (i > 0) { const ux = px - scratch[i * 2 - 2], uy = py - scratch[i * 2 - 1]; along += fast ? Math.sqrt(ux * ux + uy * uy) : Math.hypot(ux, uy); }
    const lX = i > 0 ? lx : rx, lY = i > 0 ? ly : ry;
    const rX = i + 1 < n ? rx : lX, rY = i + 1 < n ? ry : lY;
    const denom = 1 + lX * rX + lY * rY;
    const nx = denom > 0.125 ? (lX + rX) / denom : rX;
    const ny = denom > 0.125 ? (lY + rY) / denom : rY;
    const o = i * 2 * SHAPE;
    vertices[o] = px; vertices[o + 1] = py; vertices[o + 2] = nx; vertices[o + 3] = ny; vertices[o + 4] = along; vertices[o + 5] = 1;
    vertices[o + 6] = px; vertices[o + 7] = py; vertices[o + 8] = -nx; vertices[o + 9] = -ny; vertices[o + 10] = along; vertices[o + 11] = -1;
    if (i + 1 < n) { lx = rx; ly = ry; }
  }
  const end = n ? { x: scratch[n * 2 - 2], y: scratch[n * 2 - 1] } : undefined;
  const last = commands.at(-1);
  const tangent = last && (last.c === "C" || last.c === "Q")
    ? { x: last.p[last.p.length - 4], y: last.p[last.p.length - 3] } : undefined;
  const before = end && tangent && distance(tangent, end) > 0.0001 ? tangent : n > 1 ? { x: scratch[n * 2 - 4], y: scratch[n * 2 - 3] } : undefined;
  return {
    part: { vertices, indices: stripIndices(n), bounds: { x0, y0, x1, y1 } },
    end,
    length: along,
    angle: end && before ? Math.atan2(end.y - before.y, end.x - before.x) : 0,
  };
}

function normal(a: Pt, b: Pt) {
  const length = distance(a, b) || 1;
  return { x: (a.y - b.y) / length, y: (b.x - a.x) / length };
}

function union(a: Bounds, b: Bounds) {
  a.x0 = Math.min(a.x0, b.x0);
  a.y0 = Math.min(a.y0, b.y0);
  a.x1 = Math.max(a.x1, b.x1);
  a.y1 = Math.max(a.y1, b.y1);
}

function boundsOf(points: Pt[]) {
  const bounds = { ...EMPTY };
  for (const p of points) union(bounds, { x0: p.x, y0: p.y, x1: p.x, y1: p.y });
  return bounds;
}

/** Sample the same centerline used by the stroke without retaining a second copy. */
export function sampleEdge(path: Part, distance: number): Pt {
  const stride = 2 * SHAPE;
  let lo = 0, hi = path.vertices.length / stride - 1;
  while (hi - lo > 1) {
    const mid = (hi + lo) >>> 1;
    if (path.vertices[mid * stride + 4] < distance) lo = mid;
    else hi = mid;
  }
  const a = lo * stride, b = hi * stride;
  const start = path.vertices[a + 4], end = path.vertices[b + 4];
  const t = end > start ? Math.max(0, Math.min(1, (distance - start) / (end - start))) : 0;
  return {
    x: path.vertices[a] + (path.vertices[b] - path.vertices[a]) * t,
    y: path.vertices[a + 1] + (path.vertices[b + 1] - path.vertices[a + 1]) * t,
  };
}

/** Fill the rounded marker silhouette once to preserve its translucent SVG opacity. */
export function tessellateArrow(end: Pt, angle: number, scale: number): Part {
  const corners = [{ x: -5, y: -4 }, { x: 0, y: 0 }, { x: -5, y: 4 }];
  const sin = Math.sin(angle), cos = Math.cos(angle);
  const points: Pt[] = [];
  for (let i = 0; i < corners.length; i++) {
    const corner = corners[i];
    const a = normal(corners[(i + 2) % 3], corner), b = normal(corner, corners[(i + 1) % 3]);
    const start = Math.atan2(-a.y, -a.x), stop = Math.atan2(-b.y, -b.x);
    const arc = (stop - start + Math.PI * 2) % (Math.PI * 2);
    for (let j = 0; j <= 4; j++) {
      const t = start + arc * j / 4;
      const x = corner.x + Math.cos(t) / 2, y = corner.y + Math.sin(t) / 2;
      points.push({ x: end.x + scale * (x * cos - y * sin), y: end.y + scale * (x * sin + y * cos) });
    }
  }
  const vertices = new Float32Array(points.length * SHAPE);
  const indices = new Uint32Array((points.length - 2) * 3);
  points.forEach((p, i) => vertices.set([p.x, p.y], i * SHAPE));
  for (let i = 1; i < points.length - 1; i++) indices.set([0, i, i + 1], (i - 1) * 3);
  return { vertices, indices, bounds: boundsOf(points) };
}

export function intersectsEdge(a: Bounds, b: Bounds, margin: number) {
  return a.x1 + margin >= b.x0 && a.x0 - margin <= b.x1 && a.y1 + margin >= b.y0 && a.y0 - margin <= b.y1;
}

function styleEquals(a: EdgeMeshEntry, b: EdgeMeshEntry) {
  return a.width === b.width && a.color === b.color && a.alpha === b.alpha &&
    a.markerColor === b.markerColor && a.markerAlpha === b.markerAlpha &&
    a.animated === b.animated && a.dash?.[0] === b.dash?.[0] && a.dash?.[1] === b.dash?.[1];
}

type Slice = { base: number; bounds: Bounds; visible: boolean };
class EdgeChunk {
  private shape = new Buffer({ data: new Float32Array(0), usage: BufferUsage.VERTEX | BufferUsage.COPY_DST });
  private style = new Buffer({ data: new Float32Array(0), usage: BufferUsage.VERTEX | BufferUsage.COPY_DST });
  private index = new Buffer({ data: new Uint32Array(0), usage: BufferUsage.INDEX | BufferUsage.COPY_DST });
  private geometry: Geometry;
  private mesh: Mesh<Geometry, Shader>;
  private entries: EdgeMeshEntry[] = [];
  private slices: Slice[] = [];
  private bounds = { ...EMPTY };
  private widest = 0;
  private visible = 0;
  hasVisibleMotion = false;
  private indicesDirty = true;

  constructor(layer: Container, shader: Shader, z: number) {
    this.geometry = new Geometry({
      attributes: {
        aPosition: { buffer: this.shape, format: "float32x2", stride: 24, offset: 0 },
        aNormal: { buffer: this.shape, format: "float32x2", stride: 24, offset: 8 },
        aPath: { buffer: this.shape, format: "float32x2", stride: 24, offset: 16 },
        aStroke: { buffer: this.style, format: "float32x3", stride: 28, offset: 0 },
        aColor: { buffer: this.style, format: "float32x4", stride: 28, offset: 12 },
      },
      indexBuffer: this.index,
    });
    this.mesh = new Mesh({ geometry: this.geometry, shader, zIndex: z });
    layer.addChild(this.mesh);
  }

  /** P18-C1: "none" (same meshes), "inPlace" (same vertex / index counts: vertices rewritten, buffers kept) or "rebuilt". */
  update(entries: EdgeMeshEntry[]): "none" | "inPlace" | "rebuilt" {
    const previous = this.entries;
    this.entries = entries;
    const sameLength = previous.length === entries.length;
    const moved = !sameLength || entries.some((edge, i) => edge.path !== previous[i]?.path || edge.arrow !== previous[i]?.arrow);
    // Same topology: every entry keeps its vertex and index counts, so slice offsets, index values and styles stay valid.
    const inPlace = moved && sameLength && this.shape.data.length > 0 && entries.every((e, i) => {
      const q = previous[i];
      return e.path.vertices.length === q.path.vertices.length && e.path.indices.length === q.path.indices.length &&
        (e.arrow?.vertices.length ?? 0) === (q.arrow?.vertices.length ?? 0) && (e.arrow?.indices.length ?? 0) === (q.arrow?.indices.length ?? 0);
    });
    const changed = moved && !inPlace;
    if (inPlace) {
      const shape = this.shape.data as Float32Array;
      this.bounds = { ...EMPTY };
      entries.forEach((e, i) => {
        const slice = this.slices[i];
        let offset = slice.base * SHAPE;
        shape.set(e.path.vertices, offset);
        offset += e.path.vertices.length;
        const bounds = { ...e.path.bounds };
        if (e.arrow) {
          shape.set(e.arrow.vertices, offset);
          union(bounds, e.arrow.bounds);
        }
        slice.bounds = bounds;
        union(this.bounds, bounds);
      });
      this.shape.update();
    }
    if (changed) {
      const vertexCount = entries.reduce((n, e) => n + (e.path.vertices.length + (e.arrow?.vertices.length ?? 0)) / SHAPE, 0);
      const indexCount = entries.reduce((n, e) => n + e.path.indices.length + (e.arrow?.indices.length ?? 0), 0);
      const shape = new Float32Array(vertexCount * SHAPE);
      this.style.data = new Float32Array(vertexCount * STYLE);
      this.index.data = new Uint32Array(indexCount);
      this.bounds = { ...EMPTY };
      let offset = 0;
      this.slices = entries.map((e) => {
        const bounds = { ...e.path.bounds };
        const slice = { base: offset / SHAPE, bounds, visible: false };
        shape.set(e.path.vertices, offset);
        offset += e.path.vertices.length;
        if (e.arrow) {
          shape.set(e.arrow.vertices, offset);
          offset += e.arrow.vertices.length;
          union(bounds, e.arrow.bounds);
        }
        union(this.bounds, bounds);
        return slice;
      });
      this.shape.data = shape;
      this.indicesDirty = true;
    }
    this.widest = 0;
    let firstStyle = Infinity, endStyle = 0;
    const styles = this.style.data as Float32Array;
    entries.forEach((e, i) => {
      this.widest = Math.max(this.widest, e.width);
      if (!changed && styleEquals(e, previous[i])) return;
      const from = this.slices[i].base * STYLE;
      const bodyEnd = from + e.path.vertices.length / SHAPE * STYLE;
      const end = bodyEnd + (e.arrow?.vertices.length ?? 0) / SHAPE * STYLE;
      const on = e.dash?.[0] ?? 0, off = e.dash?.[1] ?? 0;
      this.writeStyle(styles, from, bodyEnd, e.width / 2, on, e.animated ? -(on + off) : on + off, e.color, e.alpha);
      this.writeStyle(styles, bodyEnd, end, -1, 0, 0, e.markerColor, e.markerAlpha);
      firstStyle = Math.min(firstStyle, from);
      endStyle = Math.max(endStyle, end);
    });
    if (endStyle > firstStyle) this.style.update((endStyle - firstStyle) * 4, firstStyle * 4);
    return changed ? "rebuilt" : inPlace ? "inPlace" : "none";
  }

  private writeStyle(data: Float32Array, from: number, end: number, width: number, on: number, period: number, color: number, alpha: number) {
    const rgb = [((color >>> 16) & 255) / 255, ((color >>> 8) & 255) / 255, (color & 255) / 255];
    const values = [width, on, period, ...rgb, alpha];
    for (let k = from; k < end; k += STYLE) data.set(values, k);
  }

  cull(view: Bounds, margin: number) {
    const padded = margin + this.widest * 2;
    this.hasVisibleMotion = false;
    if (!intersectsEdge(this.bounds, view, padded)) {
      this.mesh.visible = false;
      return 0;
    }
    let dirty = this.indicesDirty;
    for (let i = 0; i < this.slices.length; i++) {
      const slice = this.slices[i];
      const visible = intersectsEdge(slice.bounds, view, padded);
      if (visible && this.entries[i].animated) this.hasVisibleMotion = true;
      if (visible !== slice.visible) dirty = true;
      slice.visible = visible;
    }
    if (dirty) {
      this.indicesDirty = false;
      const indices = this.index.data as Uint32Array;
      let offset = 0;
      this.visible = 0;
      this.entries.forEach((entry, i) => {
        const { visible, base } = this.slices[i];
        if (!visible) return;
        this.visible++;
        for (const index of entry.path.indices) indices[offset++] = base + index;
        if (entry.arrow) {
          const markerBase = base + entry.path.vertices.length / SHAPE;
          for (const index of entry.arrow.indices) indices[offset++] = markerBase + index;
        }
      });
      this.geometry.indexCount = offset;
      if (offset) this.index.update(offset * 4);
    }
    this.mesh.visible = this.geometry.indexCount > 0;
    return this.visible;
  }

  get vertexBytes() { return this.shape.data.byteLength + this.style.data.byteLength; }
  get indexBytes() { return this.index.data.byteLength; }
  get vertices() { return this.shape.data.length / SHAPE; }
  get indices() { return this.index.data.length; }

  destroy() {
    this.mesh.destroy();
    this.geometry.destroy(true);
  }
}

export class EdgeMeshes {
  private uniforms = new UniformGroup({
    uPixel: { value: 1, type: "f32" },
    uSolid: { value: 0, type: "f32" },
    uDashOffset: { value: 0, type: "f32" },
  });
  private shader = new Shader({
    glProgram: GlProgram.from({ vertex, fragment, name: "cogic-edge" }),
    resources: { edgeUniforms: this.uniforms },
  });
  private layers = new Map<number, EdgeChunk[]>();
  private created = 0;
  private disposed = 0;
  private uploads = 0;
  private inPlaceUpdates = 0;

  private layer: Container;

  constructor(layer: Container) {
    this.layer = layer;
  }

  /** Returns how many chunks were updated in place and how many rebuilt (P18-C1 statistics). */
  update(entries: EdgeMeshEntry[]): { inPlace: number; rebuilt: number } {
    const result = { inPlace: 0, rebuilt: 0 };
    const byZ = new Map<number, EdgeMeshEntry[]>();
    for (const entry of entries) {
      if (!byZ.has(entry.z)) byZ.set(entry.z, []);
      byZ.get(entry.z)!.push(entry);
    }
    for (const [z, chunks] of this.layers) {
      const needed = Math.ceil((byZ.get(z)?.length ?? 0) / CHUNK);
      while (chunks.length > needed) {
        chunks.pop()!.destroy();
        this.disposed++;
      }
      if (!needed) this.layers.delete(z);
    }
    for (const [z, list] of byZ) {
      const chunks = this.layers.get(z) ?? [];
      this.layers.set(z, chunks);
      for (let i = 0; i < list.length; i += CHUNK) {
        const n = i / CHUNK;
        if (!chunks[n]) {
          chunks[n] = new EdgeChunk(this.layer, this.shader, z);
          this.created++;
        }
        const r = chunks[n].update(list.slice(i, i + CHUNK));
        if (r === "rebuilt") { this.uploads++; result.rebuilt++; }
        else if (r === "inPlace") { this.inPlaceUpdates++; result.inPlace++; }
      }
    }
    return result;
  }

  hasVisibleMotion = false;

  render(view: Bounds, pixel: number, solid: boolean, dashOffset: number) {
    this.uniforms.uniforms.uPixel = pixel;
    this.uniforms.uniforms.uSolid = solid ? 1 : 0;
    this.uniforms.uniforms.uDashOffset = dashOffset;
    this.hasVisibleMotion = false;
    let visible = 0;
    for (const chunks of this.layers.values()) for (const chunk of chunks) {
      visible += chunk.cull(view, 4 * pixel);
      if (chunk.hasVisibleMotion) this.hasVisibleMotion = true;
    }
    return visible;
  }

  stats() {
    let meshes = 0, vertexBytes = 0, indexBytes = 0, vertices = 0, indices = 0;
    for (const chunks of this.layers.values()) for (const chunk of chunks) {
      meshes++;
      vertexBytes += chunk.vertexBytes;
      indexBytes += chunk.indexBytes;
      vertices += chunk.vertices;
      indices += chunk.indices;
    }
    return { meshes, vertexBytes, indexBytes, vertices, indices, created: this.created, disposed: this.disposed, chunkUpdates: this.uploads, chunkInPlace: this.inPlaceUpdates };
  }

  destroy() {
    this.update([]);
    // GlProgram.from shares programs across scenes. The shader and chunk buffers are scene-owned.
    this.shader.destroy();
  }
}
