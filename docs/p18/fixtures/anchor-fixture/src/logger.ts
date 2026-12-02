import { log } from "./util";

export class Logger {
  /** method of another class (target of Circle members) */
  write(message: string): void {
    log(message);
  }
}
