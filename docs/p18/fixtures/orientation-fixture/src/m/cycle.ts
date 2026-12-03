// Case cycle / bidirectional calls across files.
import { pong } from "../z/pong";
export function ping(n: number): number { return n <= 0 ? 0 : pong(n - 1); }
