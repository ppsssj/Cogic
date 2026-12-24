import fs from "node:fs";
const dir = process.argv[2];
const d = JSON.parse(fs.readFileSync(dir + "/steps.json", "utf8"));
const px = (s) => (s.lod === "symbol" || s.lod === "detail") && s.cardNamePx?.n ? `cards min ${s.cardNamePx.min} / median ${s.cardNamePx.median}` : `header ${s.namePx}`;
console.log("##", dir.split("/").pop());
let prev = null, prevZ = null;
for (const s of d.steps) {
  if (s.lod !== prev) console.log(`  ${s.phase.padEnd(4)} ${String(prev ?? "-").padEnd(6)}->${s.lod.padEnd(6)} z ${s.zoom} (prev ${prevZ ?? "-"}) name px: ${px(s)} (step ${s.step})`);
  prev = s.lod; prevZ = s.zoom;
}
const last = d.steps.at(-1), mz = Math.min(...d.steps.map((s) => s.zoom));
console.log(`  zoom-out ends z ${last.zoom} (${last.lod}), ${px(last)}, pane use ${last.useOfPane}`);
const sym = d.steps.filter((s) => s.lod === "symbol" && s.cardNamePx?.n);
if (sym.length) {
  const mins = sym.map((s) => s.cardNamePx.min), meds = sym.map((s) => s.cardNamePx.median), p10 = sym.map((s) => s.cardNamePx.p10);
  const rd = (a) => a.filter((v) => v >= 6.5).length;
  console.log(`  Symbol steps ${sym.length}: card median px ${Math.min(...meds)}..${Math.max(...meds)}; share of steps where the worst card is >= 6.5 px: ${(rd(mins) / sym.length * 100).toFixed(0)} %, p10 card >= 6.5 px: ${(rd(p10) / sym.length * 100).toFixed(0)} %, median card >= 6.5: ${(rd(meds) / sym.length * 100).toFixed(0)} %`);
}
const bad = d.steps.filter((s) => s.integrity && (s.integrity.overlaps || s.integrity.outsideGroup));
const mg = Math.max(0, ...d.steps.map((s) => s.integrity?.maxEdgeGapPx ?? 0));
console.log(`  integrity: overlaps/outside-group steps ${bad.length}; max edge gap ${mg}px`);
let jump = 0; for (let i = 1; i < d.steps.length; i++) { const a = d.steps[i - 1], b = d.steps[i]; if (a.lod !== b.lod || !a.worldCentre) continue; jump = Math.max(jump, Math.hypot(a.worldCentre.x - b.worldCentre.x, a.worldCentre.y - b.worldCentre.y)); }
console.log(`  camera: largest world-centre move inside one level: ${Math.round(jump)}`);
