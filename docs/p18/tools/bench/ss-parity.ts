// P18-C1: smoothStepCommands == React Flow getSmoothStepPath (all 16 side pairs, random geometry incl. near offsets).
import { getSmoothStepPath } from "reactflow";
import { parsePath } from "../../../../src/shared/pathGeometry";
import { smoothStepCommands, type Side } from "../../../../src/shared/edgeRoute";
const sides: Side[] = ["left", "right", "top", "bottom"];
let seed = 11; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
let cases = 0, maxDiff = 0, structMismatch = 0; const worst: unknown[] = [];
for (let k = 0; k < 4000; k++) {
  const sp = sides[k % 4], tp = sides[Math.floor(k / 4) % 4];
  const near = k % 7 === 0; // within the offset: the gap-offset branch
  const sx = rnd() * 800, sy = rnd() * 800;
  const tx = near ? sx + (rnd() - 0.5) * 40 : rnd() * 800, ty = near ? sy + (rnd() - 0.5) * 40 : rnd() * 800;
  const offset = [30, 52, 74][k % 3], radius = 18;
  const [d, lx, ly] = getSmoothStepPath({ sourceX: sx, sourceY: sy, sourcePosition: sp as never, targetX: tx, targetY: ty, targetPosition: tp as never, borderRadius: radius, offset });
  const rf = parsePath(d); const mine = smoothStepCommands(sx, sy, sp, tx, ty, tp, radius, offset);
  cases++;
  if (rf.length !== mine.cmds.length || rf.some((c, i) => c.c !== mine.cmds[i].c)) { structMismatch++; if (worst.length < 3) worst.push({ sp, tp, sx, sy, tx, ty, offset, rf: d, mine: mine.cmds }); continue; }
  rf.forEach((c, i) => c.p.forEach((v, j) => { maxDiff = Math.max(maxDiff, Math.abs(v - mine.cmds[i].p[j])); }));
  maxDiff = Math.max(maxDiff, Math.abs(lx - mine.labelX), Math.abs(ly - mine.labelY));
}
console.log(JSON.stringify({ cases, structMismatch, maxDiff, worst }));
