import { Buffer, BufferUsage, Container, Geometry, GlProgram, Mesh, Shader, UniformGroup } from "pixi.js";
import type { Cmd, Pt } from "../../../../src/shared/pathGeometry";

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

function midpoint(a: Pt, b: Pt): Pt {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function distance(a: Pt, b: Pt) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** Long straight sections cost one segment, regardless of dash count. */
function sampleCurve(points: Pt[], a: Pt, b: Pt, c: Pt, d: Pt, depth = 0) {
  const dx = d.x - a.x, dy = d.y - a.y;
  const span = distance(a, d);
  const deviation = (p: Pt) => Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx);
  const excess = distance(a, b) + distance(b, c) + distance(c, d) - span;
  if (depth >= 12 || (excess <= 0.2 && Math.max(deviation(b), deviation(c)) <= 0.2 * span)) {
    points.push(d);
    return;
  }
  const ab = midpoint(a, b), bc = midpoint(b, c), cd = midpoint(c, d);
  const abc = midpoint(ab, bc), bcd = midpoint(bc, cd);
  const center = midpoint(abc, bcd);
  sampleCurve(points, a, ab, abc, center, depth + 1);
  sampleCurve(points, center, bcd, cd, d, depth + 1);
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

export function tessellateEdge(commands: Cmd[]) {
  const sampled: Pt[] = [];
  for (const { c, p } of commands) {
    const end = { x: p[p.length - 2], y: p[p.length - 1] };
    const start = sampled.at(-1);
    if (!start || c === "M" || c === "L") sampled.push(end);
    else if (c === "C") sampleCurve(sampled, start, { x: p[0], y: p[1] }, { x: p[2], y: p[3] }, end);
    else {
      const control = { x: p[0], y: p[1] };
      sampleCurve(sampled, start, {
        x: start.x + (control.x - start.x) * 2 / 3, y: start.y + (control.y - start.y) * 2 / 3,
      }, {
        x: end.x + (control.x - end.x) * 2 / 3, y: end.y + (control.y - end.y) * 2 / 3,
      }, end);
    }
  }
  const points = sampled.filter((p, i) => !i || distance(p, sampled[i - 1]) > 0.0001);
  const vertices = new Float32Array(points.length * 2 * SHAPE);
  const indices = new Uint32Array(Math.max(0, points.length - 1) * 6);
  let along = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const prev = points[i - 1], next = points[i + 1];
    if (prev) along += distance(prev, p);
    const left = prev ? normal(prev, p) : next ? normal(p, next) : { x: 0, y: 0 };
    const right = next ? normal(p, next) : left;
    const denom = 1 + left.x * right.x + left.y * right.y;
    const nx = denom > 0.125 ? (left.x + right.x) / denom : right.x;
    const ny = denom > 0.125 ? (left.y + right.y) / denom : right.y;
    vertices.set([p.x, p.y, nx, ny, along, 1, p.x, p.y, -nx, -ny, along, -1], i * 2 * SHAPE);
    if (next) {
      const k = i * 2;
      indices.set([k, k + 1, k + 2, k + 2, k + 1, k + 3], i * 6);
    }
  }
  const end = points.at(-1);
  const last = commands.at(-1);
  const tangent = last && (last.c === "C" || last.c === "Q")
    ? { x: last.p[last.p.length - 4], y: last.p[last.p.length - 3] } : undefined;
  const before = end && tangent && distance(tangent, end) > 0.0001 ? tangent : points.at(-2);
  return {
    part: { vertices, indices, bounds: boundsOf(points) },
    end,
    length: along,
    angle: end && before ? Math.atan2(end.y - before.y, end.x - before.x) : 0,
  };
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

  update(entries: EdgeMeshEntry[]) {
    const previous = this.entries;
    this.entries = entries;
    const changed = previous.length !== entries.length ||
      entries.some((edge, i) => edge.path !== previous[i]?.path || edge.arrow !== previous[i]?.arrow);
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
    return changed;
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

  private layer: Container;

  constructor(layer: Container) {
    this.layer = layer;
  }

  update(entries: EdgeMeshEntry[]) {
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
        if (chunks[n].update(list.slice(i, i + CHUNK))) this.uploads++;
      }
    }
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
    return { meshes, vertexBytes, indexBytes, vertices, indices, created: this.created, disposed: this.disposed, chunkUpdates: this.uploads };
  }

  destroy() {
    this.update([]);
    // GlProgram.from shares programs across scenes. The shader and chunk buffers are scene-owned.
    this.shader.destroy();
  }
}
