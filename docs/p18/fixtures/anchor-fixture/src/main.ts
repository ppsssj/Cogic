import { Circle } from "./shapes";
import { useShape } from "./util";

/** function -> static method, arrow field, external function, getter */
export function main(): number {
  const circle = Circle.create(2);
  circle.report();
  useShape(circle);
  circle.run();
  return circle.diameter;
}

main();
