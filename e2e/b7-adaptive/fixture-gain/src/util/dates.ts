export function datesMake(seed: number): number {
  return seed + 6;
}
export function datesDo(seed: number): number {
  return datesMake(seed) * 2;
}
