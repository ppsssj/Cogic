import { transform } from "./worker";

export function entry(value: number): number {
  return transform(value);
}
