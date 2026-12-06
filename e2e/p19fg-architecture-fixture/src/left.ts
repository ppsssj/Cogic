import { throughRight } from "./right";

export function start(remaining: number): number {
  return remaining <= 0 ? remaining : throughRight(remaining - 1);
}

export function identity(value: number): number {
  return value;
}
