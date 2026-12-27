const fs = require("fs"), path = require("path");
const base = "C:/dev/cogic-vscode-sandbox/recordings/b7/perf";
const runs = {}; for (const d of fs.readdirSync(base)) { const f = path.join(base, d, "perf-run.json"); if (!fs.existsSync(f)) continue; const m = /^(p650|hono)-(fixed|d2)-r(\d+)$/.exec(d); if (!m) continue; (runs[m[1] + "-" + m[2]] ??= []).push(JSON.parse(fs.readFileSync(f, "utf8"))); }
const med = (a) => { const s = a.filter((x) => x !== null && x !== undefined).sort((x, y) => x - y); if (!s.length) return null; const k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };
const rng = (a) => { const s = a.filter((x) => x !== null && x !== undefined); return s.length ? [Math.min(...s), Math.max(...s)] : null; };
const f1 = (x) => (x === null || x === undefined ? "-" : (Math.round(x * 10) / 10).toString());
const out = []; const keys = Object.keys(runs).sort();
for (const ws of ["p650", "hono"]) {
  out.push(`### ${ws === "p650" ? "650-node generator project" : "Hono cd50668 (hono-base.ts, depth 2)"}`);
  const fx = runs[ws + "-fixed"] ?? [], d2 = runs[ws + "-d2"] ?? [];
  out.push(`runs: fixed ${fx.length}, D2 ${d2.length}. Drawn graph default: fixed ${JSON.stringify(fx[0]?.graphDefault)}, D2 ${JSON.stringify(d2[0]?.graphDefault)}; all open (manual Symbol view): fixed ${JSON.stringify(fx[0]?.graphAllOpen)}, D2 ${JSON.stringify(d2[0]?.graphAllOpen)}.`);
  out.push("", "| operation | fixed p95 ms (median [min-max]) | D2 p95 | fixed max-frame ms | D2 max-frame | fixed >100 ms frames (sum) | D2 >100 | fixed long-task ms (median) | D2 long-task ms |", "|---|---|---|---|---|---|---|---|---|");
  const ops = [...new Set([...fx, ...d2].flatMap((r) => Object.keys(r.ops)))];
  for (const op of ops) {
    const g = (list, k) => list.map((r) => r.ops[op]?.[k]).filter((x) => x !== undefined);
    const cell = (list, k) => { const a = g(list, k); return a.length ? `${f1(med(a))} [${rng(a).map(f1).join("-")}]` : "-"; };
    out.push(`| ${op} | ${cell(fx, "p95")} | ${cell(d2, "p95")} | ${cell(fx, "max")} | ${cell(d2, "max")} | ${g(fx, "over100").reduce((a, b) => a + b, 0) || (g(fx, "over100").length ? 0 : "-")} | ${g(d2, "over100").reduce((a, b) => a + b, 0) || (g(d2, "over100").length ? 0 : "-")} | ${f1(med(g(fx, "longTaskMs")))} | ${f1(med(g(d2, "longTaskMs")))} |`);
  }
  out.push("", `Heap (forced GC, MiB): start fixed ${JSON.stringify(fx.map((r) => r.heapStartMiB))}, D2 ${JSON.stringify(d2.map((r) => r.heapStartMiB))}; end fixed ${JSON.stringify(fx.map((r) => r.heapEndMiB))}, D2 ${JSON.stringify(d2.map((r) => r.heapEndMiB))}.`);
  out.push(`Heap trend over 4 rounds x 30 operations (GC after each): fixed ${JSON.stringify(fx.map((r) => r.heapTrendMiB))}; D2 ${JSON.stringify(d2.map((r) => r.heapTrendMiB))}.`);
  out.push(`GPU process CPU % (max over operations, median of runs): fixed ${f1(med(fx.map((r) => Math.max(...Object.values(r.ops).map((o) => o.gpuProcCpuPct ?? 0)))))}, D2 ${f1(med(d2.map((r) => Math.max(...Object.values(r.ops).map((o) => o.gpuProcCpuPct ?? 0)))))}.`);
  const ig = (r) => JSON.stringify({ allOpen: r.integrityAllOpen, afterViews: r.integrityAfterViews });
  out.push(`Integrity all open (cards, overlaps, max edge-end gap px, label overlaps): fixed ${fx[0] ? ig(fx[0]) : "-"}; D2 ${d2[0] ? ig(d2[0]) : "-"}.`);
  if (d2[0]) out.push(`D2 expansion integrity (run 1): single ${JSON.stringify(d2[0].integrityDetail)}, multi ${JSON.stringify(d2[0].integrityMulti)}, released ${JSON.stringify(d2[0].integrityReleased)}.`);
  out.push(`Render stats snapshot all open (run 1): fixed ${JSON.stringify(fx[0]?.statsAllOpen)}; D2 ${JSON.stringify(d2[0]?.statsAllOpen)}.`, "");
}
fs.writeFileSync(path.join(__dirname, "perf-summary.md"), out.join("\n")); console.log(out.join("\n").slice(0, 6000));
