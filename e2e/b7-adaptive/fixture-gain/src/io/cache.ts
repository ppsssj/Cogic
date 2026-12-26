export function cacheMake(seed: number): number {
  return seed + 10;
}
export function cacheDo(seed: number): number {
  return cacheMake(seed) * 2;
}
