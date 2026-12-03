import { util } from "../a/util";
import { t4, t5 } from "../z/targets";
export function hub(n: number) { return leafA(n) + leafB(n) + leafC(n) + util(n) + t4() + t5(); }
function leafA(n: number) { return n; }
function leafB(n: number) { return n + 1; }
function leafC(n: number) { return n + 2; }
