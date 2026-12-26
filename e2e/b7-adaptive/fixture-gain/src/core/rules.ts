export function rulesMake(seed: number): number {
  return seed + 2;
}
export function rulesDo(seed: number): number {
  return rulesMake(seed) * 2;
}
