export function deltaPrepare(input: string, options: { verbose: boolean }): string {
  return options.verbose ? input + "delta" : input;
}
export function deltaRun(input: string): string {
  return deltaPrepare(input, { verbose: false });
}
