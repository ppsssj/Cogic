# P18-C3B: builds layout-playground/index.html from raw-c3b/<graph>.json + svg/ (2x2 per graph, before/after toggle).
import json, os, sys, html, glob
src = sys.argv[1] if len(sys.argv) > 1 else "raw-c3b"
dst = sys.argv[2] if len(sys.argv) > 2 else "layout-playground"
os.makedirs(dst + "/svg", exist_ok=True)
rows, cards = [], []
KEYS = ["through", "crossings", "overlap", "length", "p95", "corners", "bends", "area"]
for f in sorted(glob.glob(src + "/*.json")):
    if f.endswith("batch.json"): continue
    d = json.load(open(f, encoding="utf-8")); g = d["graph"]; r = d["results"]
    rows.append((g, d))
    svgs = {}
    for k in ["L0-R0", "L0-R3q", "Lopt-R0", "Lopt-R3q"]:
        p = f"{src}/svg/{g}-{k}.svg"
        if os.path.exists(p) and os.path.getsize(p) < 6_000_000:
            open(f"{dst}/svg/{g}-{k}.svg", "wb").write(open(p, "rb").read()); svgs[k] = f"svg/{g}-{k}.svg"
    table = "<tr><th></th>" + "".join(f"<th>{k}</th>" for k in KEYS) + "</tr>" + "".join(
        "<tr><th>%s</th>%s</tr>" % (k, "".join(f"<td>{r[k][m]:,}</td>" for m in KEYS)) for k in ["L0-R0", "L0-R3q", "Lopt-R0", "Lopt-R3q"])
    moves = "".join(f"<li>{html.escape(a['kind'])} · {html.escape(a['target'])} · Δthrough {a['dThrough']} · Δcross {a['dCross']} · Δlen {a['dLenPct']} %</li>" for a in d["accepted"]) or "<li>no move accepted</li>"
    imgs = "".join(f'<figure><figcaption>{k}</figcaption><img loading="lazy" src="{v}"></figure>' for k, v in svgs.items())
    cards.append(f'<section id="{g}"><h2>{g} <small>{d["role"]} · {d["edges"]} edges · moved {d["moved"]} boxes (mean {d["displacement"]["mean"]} px, max {d["displacement"]["max"]} px) · evaluated {d["evaluated"]} · search {d["searchMs"]:,} ms</small></h2><table>{table}</table><ul>{moves}</ul><div class="grid">{imgs}</div></section>')
idx = "".join(f'<a href="#{g}">{g}</a>' for g, _ in rows)
open(dst + "/index.html", "w", encoding="utf-8").write(f"""<!DOCTYPE html><html><head><meta charset="utf-8"><title>P18-C3B local layout playground</title>
<style>body{{background:#0f1115;color:#d8dee9;font:14px system-ui;margin:24px}}a{{color:#7aa2f7;margin-right:12px}}table{{border-collapse:collapse;margin:8px 0}}td,th{{border:1px solid #2b3140;padding:3px 8px;text-align:right}}
.grid{{display:grid;grid-template-columns:1fr 1fr;gap:12px}}figure{{margin:0;border:1px solid #2b3140}}figure img{{width:100%;background:#0f1115}}figcaption{{padding:4px 8px;color:#f5b301}}small{{color:#8a93a6;font-weight:normal}}</style></head>
<body><h1>P18-C3B — edge-aware local layout moves (lab)</h1><p>Each graph: the existing Cogic layout (L0) and the locally optimised one (Lopt, moved boxes outlined in amber), each under canonical (R0) and refined (R3q) routing. Lab render: boxes and routes only, not the product renderer. Metrics are whole-graph.</p><nav>{idx}</nav>{''.join(cards)}</body></html>""")
print("wrote", dst, len(rows), "graphs")
