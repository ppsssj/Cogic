export function writerMake(seed: number): number {
  return seed + 9;
}
export function writerDo(seed: number): number {
  return writerMake(seed) * 2;
}
