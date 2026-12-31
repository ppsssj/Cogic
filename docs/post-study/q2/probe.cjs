// Read-only probe: what the analyzer gives today for constructors (no product change).
global.suite = () => {}; global.test = () => {}; global.setup = () => {}; global.teardown = () => {}; global.suiteSetup = () => {}; global.suiteTeardown = () => {};
const { analyzeFiles } = require("C:/dev/Cogic/out/test/analyzerCoverage.test.js");
const SRC = `export class Money {
  constructor(public readonly amount: number, readonly currency: string = "KRW") {}
}
export class Cart {
  total = 0;
  constructor(private items: string[], opts?: { tax: number }) { this.items = items; }
  add(item: string) { this.items.push(item); }
}
export class Plain { value = 1; }
export class Base { constructor(name: string) { void name; } }
export class Child extends Base { constructor(label: string, extra: number) { super(label); void extra; } }
export class Inherit extends Base {}
export class Over { constructor(a: string); constructor(a: number, b: number); constructor(a: any, b?: any) { void a; void b; } }
export function build(items: string[]) {
  const price = new Money(10, "USD");
  const cart = new Cart(items, { tax: 1 });
  const p = new Plain();
  const c = new Child("x", 2);
  const i = new Inherit("y");
  const o1 = new Over("s");
  const o2 = new Over(1, 2);
  return [price, cart, p, c, i, o1, o2];
}
`;
const g = analyzeFiles({ "main.ts": SRC }, "main.ts");
const name = (id) => (g.nodes.find((n) => n.id === id) || {}).name || id;
console.log("NODES:", g.nodes.filter((n) => n.kind !== "file").map((n) => `${n.kind}:${n.name}${n.parentId ? " (parent " + name(n.parentId) + ")" : ""}${n.sig ? " sig=" + JSON.stringify(n.sig.params.map((p) => p.name)) : ""}`).join("\n       "));
for (const e of g.edges.filter((e) => ["constructs", "dataflow"].includes(e.kind) && name(e.source) !== undefined)) {
  console.log(e.kind.padEnd(10), name(e.source), "->", name(e.target), "|", e.label ?? "", "|", e.key ?? e.id.slice(-20), e.sites ? "sites=" + e.sites.map((s) => s.line + ":" + s.column).join(",") : "");
}
console.log("CALLS:", g.edges.filter((e) => e.kind === "calls").map((e) => `${name(e.source)}->${name(e.target)}`).join(", "));
