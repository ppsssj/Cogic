import { Book } from "./book";

// no constructor of its own: `new Special(...)` runs Book's constructor (a base class in another file)
export class Special extends Book {
  tag = 1;
  describe() {}
}
