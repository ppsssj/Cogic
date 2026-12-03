// through the barrel; two different functions call helper (two relations, one file dependency)
import { helper } from "../lib";
export function first(): number { return helper(); }
export function second(): number { return helper() + 1; }
