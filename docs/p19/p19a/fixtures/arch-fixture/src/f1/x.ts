// folder cycle f1 <-> f2 without a file cycle: f1/x -> f2/y, f2/z -> f1/w
import { y } from "../f2/y";
export function x(): number { return y(); }
