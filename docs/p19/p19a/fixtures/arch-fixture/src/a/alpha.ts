// 2-file cycle: alpha -> beta -> alpha
import { beta } from "./beta";
export function alpha(n: number): number { return beta(n + 1); }
