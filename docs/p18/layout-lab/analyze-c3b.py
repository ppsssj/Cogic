# P18-C3B: 2x2 tables from raw-c3b/<graph>.json (and a sensitivity folder if given).
import json, glob, sys, os
src = sys.argv[1] if len(sys.argv) > 1 else "raw-c3b"
K = [("through", "through-node edges"), ("crossings", "crossings"), ("overlap", "overlap px"), ("length", "length px"), ("median", "median len"), ("p95", "p95 len"), ("corners", "dir. corners"), ("bends", "bends"), ("area", "area")]
out = []
def pc(a, b): return f"{b:,}" if a == b else f"{b:,} ({(b - a) / a * 100:+.1f} %)" if a else f"{b:,}"
out.append("| graph | role | moves | boxes moved | mean / max px | evaluated | illegal | rejected by policy | search ms | accepted @50/100/250/500/2000/10000 ms | incremental = full (sampled) |")
out.append("|---|---|---|---|---|---|---|---|---|---|---|")
rows = []
for f in sorted(glob.glob(src + "/*.json")):
    if f.endswith("batch.json"): continue
    d = json.load(open(f, encoding="utf-8")); rows.append(d)
    v = d["validation"]; ok = sum(1 for x in v if x["inc"] == x["fullDelta"])
    cp = d["checkpoints"]; cps = "/".join(str(cp.get(str(k), cp.get(k, "-"))) for k in [50, 100, 250, 500, 2000, 10000])
    out.append(f"| {d['graph']} | {d['role']} | {len(d['accepted'])} | {d['moved']} | {d['displacement']['mean']} / {d['displacement']['max']} | {d['evaluated']} | {d['rejectedIllegal']} | {d['rejectedPolicy']} | {d['searchMs']:,} | {cps} | {ok}/{len(v)} |")
out.append("")
for d in rows:
    r = d["results"]
    out.append(f"### {d['graph']} ({d['role']}, {d['edges']} edges)\n")
    out.append("| metric | L0-R0 | L0-R3q | Lopt-R0 | Lopt-R3q |")
    out.append("|---|---|---|---|---|")
    for k, lab in K:
        b = r["L0-R0"][k]
        out.append(f"| {lab} | {b:,} | {pc(b, r['L0-R3q'][k])} | {pc(b, r['Lopt-R0'][k])} | {pc(b, r['Lopt-R3q'][k])} |")
    out.append("")
    if d["accepted"]:
        out.append("Accepted moves: " + "; ".join(f"r{a['round']} {a['kind']} `{a['target'][-45:]}` Δthrough {a['dThrough']}, Δcross {a['dCross']}, Δlen {a['dLenPct']} %" for a in d["accepted"]) + "\n")
open(os.path.join(src, "tables.md"), "w", encoding="utf-8").write("\n".join(out))
print("\n".join(out[:16]))
