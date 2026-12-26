export function netMake(seed: number): number {
  return seed + 11;
}
export function netDo(seed: number): number {
  return netMake(seed) * 2;
}
