export function entry(useLeft: boolean): number {
  return useLeft ? left() : right();
}

export function left(): number {
  return join(1);
}

export function right(): number {
  return join(2);
}

export function join(input: number): number {
  return finish(input);
}

export function finish(input: number): number {
  return input;
}

export function outside(): number {
  return 0;
}
