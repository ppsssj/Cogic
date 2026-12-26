export function storeMake(seed: number): number {
  return seed + 1;
}
export function storeDo(seed: number): number {
  return storeMake(seed) * 2;
}
