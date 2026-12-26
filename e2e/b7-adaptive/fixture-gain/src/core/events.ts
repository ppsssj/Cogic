export function eventsMake(seed: number): number {
  return seed + 3;
}
export function eventsDo(seed: number): number {
  return eventsMake(seed) * 2;
}
