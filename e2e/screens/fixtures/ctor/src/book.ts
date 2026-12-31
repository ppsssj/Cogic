import { log } from "./util";

export class Book {
  constructor(readonly title: string, readonly pages: number = 1) {
    log(title);
  }

  open() {}
}
