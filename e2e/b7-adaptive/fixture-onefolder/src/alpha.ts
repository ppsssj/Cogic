export function alphaPrepare(input: string, options: { verbose: boolean }): string {
  return options.verbose ? input + "alpha" : input;
}
export function alphaRun(input: string): string {
  return alphaPrepare(input, { verbose: false });
}
