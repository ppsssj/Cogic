export function gammaPrepare(input: string, options: { verbose: boolean }): string {
  return options.verbose ? input + "gamma" : input;
}
export function gammaRun(input: string): string {
  return gammaPrepare(input, { verbose: false });
}
