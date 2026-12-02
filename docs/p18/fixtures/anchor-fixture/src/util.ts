// P18-A anchor fixture: plain functions used by and using class members.
import type { Circle } from "./shapes";

export function log(message: string): void {
  console.log(message);
}

export function format(value: number, unit: string): string {
  return `${value.toFixed(2)}${unit}`;
}

export function compute(radius: number): number {
  return Math.PI * radius * radius;
}

/** external function -> class method */
export function useShape(shape: Circle): string {
  return shape.describe("area=");
}
