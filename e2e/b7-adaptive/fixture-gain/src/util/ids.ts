export function idsMake(seed: number): number {
  return seed + 7;
}
export function idsDo(seed: number): number {
  return idsMake(seed) * 2;
}
