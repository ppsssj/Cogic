export function epsilonPrepare(input: string, options: { verbose: boolean }): string {
  return options.verbose ? input + "epsilon" : input;
}
export function epsilonRun(input: string): string {
  return epsilonPrepare(input, { verbose: false });
}
