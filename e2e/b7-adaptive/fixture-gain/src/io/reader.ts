export function readerMake(seed: number): number {
  return seed + 8;
}
export function readerDo(seed: number): number {
  return readerMake(seed) * 2;
}
