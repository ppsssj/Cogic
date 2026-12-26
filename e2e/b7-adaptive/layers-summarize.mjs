import fs from "node:fs";
const dir = process.argv[2];
const d = JSON.parse(fs.readFileSync(dir + "/steps.json", "utf8"));
const px = (s) => ((s.lod === "symbol" || s.lod === "detail") && s.cardNamePx?.n ? "cards min " + s.cardNamePx.min + "/med " + s.cardNamePx.median : "header " + s.namePx);
const out = { dir: dir.split("/").pop() };
const phases = ["out1", "in", "out2"];
out.layersReached = [...new Set(d.steps.map((s) => s.lod))];
out.fit = { lod: d.steps[0].lod, zoom: d.steps[0].zoom };
const trans = [];
let prev = d.steps[0];
for (const s of d.steps.slice(1)) { if (s.lod !== prev.lod) trans.push(s.phase + " " + prev.lod + ">" + s.lod + " at z " + s.zoom + " (prev " + prev.zoom + ") " + px(s) + " use " + s.useOfPane); prev = s; }
out.transitions = trans;
// zoom direction: during an out phase zoom must not rise, during in it must not fall; abrupt = more than two normal steps
const rev = [], jump = [];
for (let i = 1; i < d.steps.length; i++) { const a = d.steps[i - 1], b = d.steps[i]; if (b.phase !== a.phase) continue; const r = Math.log(b.zoom / a.zoom); const dir = b.phase === "in" ? 1 : -1; if (r * dir < -0.005) rev.push(b.phase + " step " + b.i + " z " + a.zoom + ">" + b.zoom); if (Math.abs(r) > 0.14) jump.push(b.phase + " step " + b.i + " z " + a.zoom + ">" + b.zoom); }
out.zoomReversals = rev; out.abruptZoomSteps = jump;
const last1 = d.steps.filter((s) => s.phase === "out1").at(-1), last2 = d.steps.filter((s) => s.phase === "out2").at(-1);
out.zoomOutEnd = { first: [last1.lod, last1.zoom, px(last1), "use " + last1.useOfPane], again: [last2.lod, last2.zoom] };
// layer changes per monotone sweep (a back-and-forth would show as more changes than layers crossed)
const changes = {}; for (const ph of phases) { const st = d.steps.filter((s) => s.phase === ph); let n = 0; for (let i = 1; i < st.length; i++) if (st[i].lod !== st[i - 1].lod) n++; changes[ph] = n; }
out.layerChangesPerSweep = changes;
out.sameLevelsOnReturn = JSON.stringify(d.steps.filter((s) => s.phase === "out1").map((s) => s.lod)) === JSON.stringify(d.steps.filter((s) => s.phase === "out2").map((s) => s.lod));
const bad = d.steps.filter((s) => s.integrity && (s.integrity.overlaps || s.integrity.outsideGroup));
out.integrity = { overlapOrExitSteps: bad.length, maxEdgeGapPx: Math.max(0, ...d.steps.map((s) => s.integrity?.maxEdgeGapPx ?? 0)) };
let cj = 0; for (let i = 1; i < d.steps.length; i++) { const a = d.steps[i - 1], b = d.steps[i]; if (a.lod !== b.lod || !a.worldCentre) continue; cj = Math.max(cj, Math.hypot(a.worldCentre.x - b.worldCentre.x, a.worldCentre.y - b.worldCentre.y)); }
out.cameraCentreMoveInLevel = Math.round(cj);
console.log(JSON.stringify(out, null, 1));
