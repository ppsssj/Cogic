export class Service {
  constructor(public readonly value: number) {}
}

export function measure(input: Service): number {
  return input.value;
}
