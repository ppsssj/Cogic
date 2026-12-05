// 3-file cycle: c1 -> c2 -> c3 -> c1
import { c2 } from "./c2";
export function c1(n: number): number { return n > 9 ? n : c2(n + 1); }
