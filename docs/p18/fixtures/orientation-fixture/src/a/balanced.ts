// Case balanced: two callers and two callees on the far side.
import { t1, t2 } from "../z/targets";
export function bal() { return t1() + t2(); }
export function balCaller() { return bal(); }
