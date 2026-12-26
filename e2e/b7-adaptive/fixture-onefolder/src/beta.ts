export function betaPrepare(input: string, options: { verbose: boolean }): string {
  return options.verbose ? input + "beta" : input;
}
export function betaRun(input: string): string {
  return betaPrepare(input, { verbose: false });
}
