// Case IN 1 / OUT 5: fan calls five targets in src/z.
import { t1, t2, t3, t4, t5 } from "../z/targets";
export function fan() { return t1() + t2() + t3() + t4() + t5(); }
