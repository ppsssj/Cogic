export function textMake(seed: number): number {
  return seed + 4;
}
export function textDo(seed: number): number {
  return textMake(seed) * 2;
}
