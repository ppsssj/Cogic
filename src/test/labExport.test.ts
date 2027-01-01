import * as assert from "assert";
import { execFileSync } from "child_process";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";

// The lab export (scripts/lab-export.mjs) writes a real analysis and its D2 layout as JSON for offline prototypes. It reads the compiled modules in out/ and changes nothing.
const SCRIPT = path.resolve(__dirname, "..", "..", "scripts", "lab-export.mjs");
const FIXTURE = path.resolve(__dirname, "..", "..", "e2e", "screens", "fixtures", "cardlook");

suite("Lab export (real analysis + D2 layout as JSON)", function () {
  this.timeout(90_000);
  let a: Record<string, any>;
  let b: Record<string, any>;
  const run = (out: string) => {
    execFileSync(process.execPath, [SCRIPT, "--workspace", FIXTURE, "--root", "src/cards.ts", "--depth", "1", "--name", "cardlook", "--out", out], { stdio: "pipe" });
    return JSON.parse(fs.readFileSync(out, "utf8"));
  };
  suiteSetup(() => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cogic-lab-"));
    a = run(path.join(dir, "a.json"));
    b = run(path.join(dir, "b.json"));
  });

  test("the schema carries hierarchy, boxes, nodes, relations, layer aggregates, policy thresholds and the decision table", () => {
    assert.strictEqual(a.schema, "cogic-lab-export/1");
    for (const k of ["project", "counts", "layout", "nodes", "relations", "layers", "policy", "measuredRoom"]) {assert.ok(k in a, k);}
    assert.ok(a.layout.boxes.some((x: any) => x.kind === "folder") && a.layout.boxes.some((x: any) => x.kind === "file") && a.layout.boxes.some((x: any) => x.kind === "card"));
    for (const l of ["symbol", "file", "folder"]) {assert.ok(Array.isArray(a.layers[l].drawn), l);}
    for (const lv of ["folder", "file", "symbol", "detail"]) {assert.ok(Number.isFinite(a.policy.thresholds[lv].exitZoom), lv);}
    assert.ok(a.policy.decision.up.length > 20 && a.policy.decision.up.length === a.policy.decision.down.length);
    assert.strictEqual(a.measuredRoom.available, false, "the room is a renderer measurement: not available offline");
  });

  test("the boxes are finite and every file box lies inside its folder box and every card inside its file box", () => {
    const by = new Map<string, any>(a.layout.boxes.map((x: any) => [x.id, x]));
    for (const x of a.layout.boxes) {
      assert.ok([x.x, x.y, x.w, x.h].every(Number.isFinite), x.id);
      const p = x.parent ? by.get(x.parent) : null;
      if (p) {assert.ok(x.x >= p.x - 0.5 && x.y >= p.y - 0.5 && x.x + x.w <= p.x + p.w + 0.5 && x.y + x.h <= p.y + p.h + 0.5, `${x.id} inside ${x.parent}`);}
    }
  });

  test("ids are portable: no absolute path of the machine is in the file", () => {
    const text = JSON.stringify(a);
    assert.ok(!text.toLowerCase().includes(FIXTURE.split(path.sep).join("/").toLowerCase()), "the workspace path is replaced by <ws>");
    assert.ok(text.includes("<ws>"));
  });

  test("the aggregates account for the relations: symbol layer draws what was analysed; the coarser layers draw no more than they hold", () => {
    const total = a.relations.length;
    const sym = a.layers.symbol;
    assert.ok(sym.drawn.reduce((s: number, d: any) => s + d.count, 0) + sym.internal + sym.excluded <= total + sym.drawn.length);
    assert.ok(a.layers.file.drawn.length <= sym.drawn.length && a.layers.folder.drawn.length <= a.layers.file.drawn.length + a.layers.symbol.drawn.length);
  });

  test("deterministic: the same project gives the same export (but for the time)", () => {
    const strip = (o: Record<string, any>) => JSON.stringify({ ...o, generated: "", project: { ...o.project, analysisMs: 0 } });
    assert.strictEqual(strip(a), strip(b));
  });
});
