// Case only IN (sink) and only OUT (onlyOut).
import { t3 } from "../z/targets";
export function sink(v: number) { return v; }
export function onlyOut() { return t3(); }
