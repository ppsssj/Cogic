import { alpha } from "./alpha";
export function beta(n: number): number { return n > 3 ? n : alpha(n); }
