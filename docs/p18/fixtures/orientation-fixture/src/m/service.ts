// Case class members: methods call each other and across files.
import { core } from "../a/core";
import { t1 } from "../z/targets";
export class Service {
  run() { return this.load() + this.save(); }
  load() { return core(1) + this.parse(); }
  parse() { return t1(); }
  save() { return this.validate(); }
  validate() { return core(2); }
}
