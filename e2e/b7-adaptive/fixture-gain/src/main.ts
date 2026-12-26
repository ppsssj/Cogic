import { modelDo } from "./core/model";
import { storeDo } from "./core/store";
import { rulesDo } from "./core/rules";
import { eventsDo } from "./core/events";
import { textDo } from "./util/text";
import { mathDo } from "./util/math";
import { datesDo } from "./util/dates";
import { idsDo } from "./util/ids";
import { readerDo } from "./io/reader";
import { writerDo } from "./io/writer";
import { cacheDo } from "./io/cache";
import { netDo } from "./io/net";
export function main(seed: number): number {
  let value = seed;
  value = modelDo(value);
  value = storeDo(value);
  value = rulesDo(value);
  value = eventsDo(value);
  value = textDo(value);
  value = mathDo(value);
  value = datesDo(value);
  value = idsDo(value);
  value = readerDo(value);
  value = writerDo(value);
  value = cacheDo(value);
  value = netDo(value);
  return value;
}
