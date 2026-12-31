import { Special } from "./special";
import { Sub } from "./sub";

export function build() {
  return [new Special("x", 2), new Sub()];
}
