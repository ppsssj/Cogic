import fs from "node:fs";
const d = JSON.parse(fs.readFileSync(process.argv[2] + "/steps.json", "utf8"));
console.log("##", d.policy, d.params ?? "");
let prev = null, prevZ = null;
const out = [];
for (const s of d.steps) {
  if (s.lod !== prev) out.push(`${s.phase.padEnd(4)} ${String(prev ?? "-").padEnd(6)}->${s.lod.padEnd(6)} at z ${s.zoom} (prev z ${prevZ ?? "-"})  namePx ${s.namePx} step ${s.step} secOff ${s.secondaryOff} use ${s.useOfPane}`);
  prev = s.lod; prevZ = s.zoom;
}
console.log(out.join("\n"));
const z = d.steps.filter((s) => s.phase === "out");
const last = z.at(-1);
console.log(`zoom-out ended at z ${last.zoom} (${last.lod}) namePx ${last.namePx} use ${last.useOfPane}`);
const bad = d.steps.filter((s) => s.integrity && (s.integrity.overlaps || s.integrity.outsideGroup || s.integrity.maxEdgeGapPx > 4 || s.integrity.shownVsBoxPx > 1));
const worst = (k) => Math.max(0, ...d.steps.map((s) => s.integrity?.[k] ?? 0));
console.log(`integrity: steps ${d.steps.length}, with problems ${bad.length}; max overlaps ${worst("overlaps")}, max outsideGroup ${worst("outsideGroup")} (${worst("maxOutsidePx")}px), max edge gap ${worst("maxEdgeGapPx")}px, max shown-vs-box ${worst("shownVsBoxPx")}px`);
