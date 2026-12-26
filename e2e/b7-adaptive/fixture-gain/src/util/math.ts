export function mathMake(seed: number): number {
  return seed + 5;
}
export function mathDo(seed: number): number {
  return mathMake(seed) * 2;
}
