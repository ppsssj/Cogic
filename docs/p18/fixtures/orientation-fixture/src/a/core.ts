// Case IN 5 / OUT 1: core is called by five callers in src/z (laid out to the right) and calls one helper.
import { util } from "./util";
export function core(x: number) { return util(x) + 1; }
