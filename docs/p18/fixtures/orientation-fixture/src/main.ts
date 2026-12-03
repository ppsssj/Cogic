// P18-C3D orientation fixture entry: pulls every case into one graph.
import { c1, c2, c3, c4, c5 } from "./z/callers";
import { fan } from "./a/fan";
import { bal } from "./a/balanced";
import { onlyOut } from "./a/only";
import { ping } from "./m/cycle";
import { Service } from "./m/service";
import { hubUser } from "./z/hubUsers";
export function main() { c1(); c2(); c3(); c4(); c5(); fan(); bal(); onlyOut(); ping(3); new Service().run(); hubUser(); }
