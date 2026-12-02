// P18-A anchor fixture: every kind of class member relation, one per member where possible.
import { compute, format, log } from "./util";
import { Logger } from "./logger";

export interface Shape {
  area(): number;
}

export class Base {
  protected name: string;
  constructor(name: string) {
    this.name = name;
  }
  baseInfo(): string {
    return this.name;
  }
}

/** class -> class (extends) and class -> interface (implements) */
export class Circle extends Base implements Shape {
  /** type reference from a field */
  private readonly logger: Logger;
  /** instance field initializer: runs at construction (owner: the class, C1) */
  private cache = compute(1);
  /** static field initializer */
  static unit = format(0, "cm");

  /** constructor (not a graph node; owner: the class, C1) */
  constructor(private radius: number) {
    super("circle");
    this.logger = new Logger();
    log("created");
  }

  /** method -> external function (calls + dataflow) */
  area(): number {
    return compute(this.radius);
  }

  /** method -> method of the same class; method -> external function with arguments */
  describe(prefix: string): string {
    return format(this.area(), prefix);
  }

  /** private method -> same-class method */
  private secret(): number {
    return this.area() * 2;
  }

  /** #private method -> method of another class */
  #hidden(): void {
    this.logger.write("hidden");
  }

  /** static method -> constructs the class */
  static create(radius: number): Circle {
    return new Circle(radius);
  }

  /** arrow-function class field -> another class's method and a same-class method */
  report = (): void => {
    this.logger.write(this.describe("r="));
  };

  /** getter (not a graph node) */
  get diameter(): number {
    return compute(this.radius) * 2;
  }

  /** method -> two same-class methods (private and #private) */
  run(): void {
    this.secret();
    this.#hidden();
  }
}
