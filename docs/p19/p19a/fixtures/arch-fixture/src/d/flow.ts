// a call that also carries a dataflow relation (excluded by default)
import { sink } from "./sink";
export function flow(x: number): number { return sink(x); }
