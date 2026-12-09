// P24-B2/B4/B9: pure helpers shared by the extension host and the webview: portable (path-free) ids, local-path scrubbing and the
// escaping used at each output boundary (JSON-in-HTML, XML/SVG, HTML text, URLs). No DOM, no node/vscode imports.

export type RootSpec = { path: string };

const norm = (p: string) => p.replace(/\\/g, "/").replace(/\/+$/g, "");
const isWinPath = (p: string) => /^[A-Za-z]:\//.test(p);
const same = (a: string, b: string) => (isWinPath(a) || isWinPath(b) ? a.toLowerCase() === b.toLowerCase() : a === b);

/** cyrb53: deterministic, dependency-free 53-bit hash (not cryptographic; used only for stable aliases). */
export function stableHash(text: string): string {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

// An absolute path token inside free text: drive path, UNC, file URL, or a POSIX path under a well-known home/system prefix.
const ABS_PATH = /(?:file:\/\/\/?)?(?:(?<![A-Za-z0-9])[A-Za-z]:[\\/]|\\\\[^\s\\/]+[\\/])[^\s"'<>|#`]*|\/(?:Users|home|root|var|tmp|opt|mnt|private|workspace|workspaces|srv|data)\/[^\s"'<>|#`:]*/g;

export class PortableIds {
  private readonly roots: string[];
  private readonly forward = new Map<string, string>();
  private readonly reverse = new Map<string, string>();
  constructor(roots: readonly RootSpec[]) {
    // longest first so nested roots win
    this.roots = roots.map((r) => norm(r.path)).filter(Boolean).sort((a, b) => b.length - a.length || (a < b ? -1 : 1));
  }
  get multiRoot() { return this.roots.length > 1; }
  /** Index of the root containing `abs` and the relative path; null when outside every root. */
  private locate(abs: string): { root: number; rel: string } | null {
    const p = norm(abs);
    for (let i = 0; i < this.roots.length; i++) {
      const r = this.roots[i];
      if (p.length === r.length && same(p, r)) return { root: i, rel: "" };
      if (p.length > r.length && p[r.length] === "/" && same(p.slice(0, r.length), r)) return { root: i, rel: p.slice(r.length + 1) };
    }
    return null;
  }
  /** Root aliases follow the sorted (not input) order of normalised root paths, so output does not depend on call order. */
  private rootAlias(i: number) { return this.multiRoot ? `@r${[...this.roots].sort().indexOf(this.roots[i]) + 1}/` : ""; }
  /** A path inside a root becomes root-relative; one outside becomes `external/<hash>/<basename>`. */
  path(abs: string): string {
    return this.pathRaw(abs).replace(UNSAFE_TEXT, "");
  }
  private pathRaw(abs: string): string {
    const loc = this.locate(abs);
    if (loc) return this.rootAlias(loc.root) + loc.rel;
    const p = norm(abs);
    return `external/${stableHash(p.toLowerCase())}/${p.split("/").pop() || "path"}`;
  }
  /** Rewrites every absolute path inside an id/label string. Deterministic for a given input and root set. */
  text(input: string): string {
    let out = input.split("\\").join("/");
    for (let i = 0; i < this.roots.length; i++) {
      const r = this.roots[i];
      const esc = r.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
      const flags = isWinPath(r) ? "gi" : "g";
      out = out.replace(new RegExp(esc + "/", flags), () => this.rootAlias(i));
      out = out.replace(new RegExp(esc + "(?![A-Za-z0-9_.-])", flags), () => this.rootAlias(i).replace(/[/]$/, "") || ".");
    }
    // P24-C: ids and names are the same strings in the picture, the report and the data, so invisible/override characters are removed here (once),
    // not only when XML is written. Otherwise an id would differ between the SVG (stripped) and the JSON (kept), and a bidi override could spoof a file name.
    return scrubLabelPath(out.replace(UNSAFE_TEXT, "").replace(ABS_PATH, (m) => `external/${stableHash(m.toLowerCase())}/${m.split(/[\/]/).filter(Boolean).pop() ?? "path"}`));
  }
  /** Collision-free id mapping: two different originals never share an output (later ones, in sorted order, get `~n`). */
  assign(ids: readonly string[]) {
    for (const id of [...new Set(ids)].sort()) {
      if (this.forward.has(id)) continue;
      let candidate = this.text(id).replace(/^([a-z]+:)\/+(?=[^/])/, "$1");
      const base = candidate;
      for (let n = 2; this.reverse.has(candidate) && this.reverse.get(candidate) !== id; n++) candidate = `${base}~${n}`;
      this.forward.set(id, candidate);
      this.reverse.set(candidate, id);
    }
  }
  id(original: string): string {
    const hit = this.forward.get(original);
    if (hit !== undefined) return hit;
    this.assign([original]);
    return this.forward.get(original)!;
  }
}

/**
 * Canvas labels for folders outside the workspace are shortened absolute paths without a leading slash ("home/runner/.../@types/node",
 * "Users/me/.../x"). The user's home segment is replaced by "~" in text content (start of a text node or of a string).
 */
const HOME_LABEL = /(^|>)((?:[A-Za-z]:\/)?(?:home|Users)\/)[^/<>"'\s]+\//g;
export function scrubLabelPath(text: string): string {
  return text.replace(HOME_LABEL, (_m, lead: string) => `${lead}~/`);
}
/** Replaces any remaining absolute-local-path-looking token in free text (names, signatures, labels). Returns the text and count. */
export function scrubLocalPaths(text: string): { text: string; count: number } {
  let count = 0;
  const out = text.replace(ABS_PATH, () => { count++; return "<local-path>"; });
  return { text: out, count };
}

/** Finds absolute-path-like strings anywhere in a final artifact (used as the last privacy gate). */
export function findLocalPaths(artifact: string, limit = 5): string[] {
  const out: string[] = [];
  for (const m of artifact.matchAll(ABS_PATH)) { out.push(m[0].slice(0, 80)); if (out.length >= limit) break; }
  if (out.length < limit) for (const m of artifact.matchAll(HOME_LABEL)) { out.push(m[0].slice(0, 80)); if (out.length >= limit) break; }
  return out;
}

// ---- escaping at each boundary -------------------------------------------------------------------------------------------
const XML_INVALID = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g;
/** Control characters (except tab/newline), bidi marks, embeddings/overrides/isolates and line/paragraph separators. */
const charRange = (a: number, b?: number) => String.fromCharCode(a) + (b === undefined ? "" : "-" + String.fromCharCode(b));
const UNSAFE_TEXT = new RegExp("[" + [charRange(0, 8), charRange(0x0b, 0x0c), charRange(0x0e, 0x1f), charRange(0x7f), charRange(0x200e, 0x200f), charRange(0x61c), charRange(0x2028, 0x2029), charRange(0x202a, 0x202e), charRange(0x2066, 0x2069)].join("") + "]", "g");
const BIDI = /[\u202A-\u202E\u2066-\u2069]/g;
/** Text for an XML/HTML text node or attribute value. Control characters are dropped, bidi overrides removed. */
export function escapeXml(text: string): string {
  return String(text).replace(XML_INVALID, "").replace(BIDI, "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}
/** JSON that is safe inside <script type="application/json">: no `<`, `>`, `&`, U+2028/2029 can appear raw. */
export function jsonForHtml(value: unknown): string {
  return JSON.stringify(value).replace(/[<>&\u2028\u2029]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
}
/** Only https URLs without credentials are links; anything else is rejected (returns null). */
export function safeHttpsUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" || u.username || u.password || !u.hostname) return null;
    return u.toString();
  } catch { return null; }
}
