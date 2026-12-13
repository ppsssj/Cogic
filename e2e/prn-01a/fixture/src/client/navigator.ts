import { Service, measure } from "../service/service";

export class Navigator {
  inspect(input: Service): number {
    return measure(input);
  }
}

export function follow(input: Service): number {
  return measure(input);
}

export function chooseService(): Service | typeof Service {
  return Service;
}
