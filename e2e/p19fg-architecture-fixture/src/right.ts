import { start } from "./left";
import { routeBack } from "./third";

export function throughRight(remaining: number): number {
  return remaining <= 0 ? remaining : routeBack(start(remaining - 1));
}
