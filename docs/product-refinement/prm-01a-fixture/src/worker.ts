export function transform(value: number): number {
  return increment(value) * 2;
}

function increment(value: number): number {
  return value + 1;
}
