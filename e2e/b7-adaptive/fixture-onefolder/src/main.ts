import { alphaRun } from "./alpha";
import { betaRun } from "./beta";
import { gammaRun } from "./gamma";
import { deltaRun } from "./delta";
import { epsilonRun } from "./epsilon";
export function main(argument: string): string {
  let value = argument;
  value = alphaRun(value);
  value = betaRun(value);
  value = gammaRun(value);
  value = deltaRun(value);
  value = epsilonRun(value);
  return value;
}
