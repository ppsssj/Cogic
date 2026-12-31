// Constructor cases beyond the survey example: explicit with every kind of parameter, overloads, inherited, default, super, several `new` with different values, spread.
export class Money {
  constructor(public readonly amount: number, private currency: string = "KRW", readonly note?: string) {}
  format() { return `${this.amount} ${this.currency}`; }
}

export class Tags {
  constructor(label: string, ...rest: string[]) { void label; void rest; }
  count() { return 1; }
}

export class Shape {
  constructor(name: string);
  constructor(name: string, sides: number);
  constructor(name: string, sides?: number) { void name; void sides; }
  area() { return 0; }
}

export class Base {
  constructor(id: number, tag: string) { void id; void tag; }
  describe() { return "base"; }
}
export class Derived extends Base {
  constructor(id: number, extra: boolean) { super(id, "derived"); void extra; }
  run() {}
}
export class Inherited extends Base {
  go() {}
}
export class Plain {
  value = 1;
  show() { return this.value; }
}
export class OnlyCtor {
  constructor(readonly size: number) {}
}

const spreadArgs: [number, string] = [1, "s"];
export function build(extra: string[]) {
  const a = new Money(10);
  const b = new Money(20, "USD", "tip");
  const c = new Tags("x", "y", "z");
  const d = new Shape("tri");
  const e = new Shape("sq", 4);
  const f = new Derived(1, true);
  const g = new Inherited(2, "inh");
  const h = new Plain();
  const i = new OnlyCtor(3);
  const j = new Tags("k", ...extra);
  const k = new Base(...spreadArgs);
  return [a, b, c, d, e, f, g, h, i, j, k];
}
