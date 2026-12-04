"""P18-C2A2 analysis: tables from raw2/<graph>/<family>.json -> raw2/tables.md (stdout too).

C8 guarded selection rule (fixed in this file before the full batch finished; only partial fixture / demo / Hono
rows had been printed while it was written):
  gates  : hard constraints ok; relation set == C0; crossings <= C0; through-node edges <= C0;
           bbox area <= 1.5 x C0; (Symbol) min card gap >= 32 px (the product's own minimum, CODE_CARD.rowSlack)
  choose : fewest crossings, then fewest through-node edges, then shortest total length
  cost   : sum of layout time of EVERY evaluated candidate (all seeds), plus one metric pass per candidate
  pools  : F-full = C0, C5-lite guarded, C4-Direct(+compact) all seeds, C6 fCoSE(+compact) all seeds, C7 ELK(+compact)
           F-lite = C0, C5-lite guarded, C7 ELK RIGHT +compact   (deterministic, one run each)
"""
import json, glob, os, statistics as st, sys

ORDER = ['anchor-fixture', 'demo-d1', 'demo-d2', 'synthetic-650', 'hono-context', 'vite-server', 'query-client']
ROLE = {}
rows, rss = [], {}
for p in glob.glob('raw2/*/*.json'):
    d = json.load(open(p))
    rss[(d['graph'], d['family'])] = d['peakRssMB']
    for r in d['rows']:
        r['family'] = d['family']; rows.append(r); ROLE[d['graph']] = d['role']
out = []
def P(s=''): out.append(s)
def pct(a, b): return '—' if not b else f'{(a - b) / b * 100:+.1f}%'
def get(g, lvl, label): return next((r for r in rows if r['graph'] == g and r.get('level') == lvl and r.get('label') == label and 'metrics' in r), None)
def m(r, k): return r['metrics'][k]
KEYS = [('crossings', 'cross'), ('intersectingEdges', 'thru'), ('totalLength', 'len'), ('bends', 'bends'), ('bboxArea', 'area')]

def line(r, c0):
    return ' | '.join(pct(m(r, k), m(c0, k)) for k, _ in KEYS)

# ---------------- 1. main comparison
for lvl in ['symbol', 'file']:
    P(f'\n## Main comparison, {lvl} level (change vs C0; seed 1 unless noted)\n')
    P('| graph | role | candidate | crossings | through | length | bends | area | min gap | layout ms |')
    P('|---|---|---|---|---|---|---|---|---|---|')
    for g in ORDER:
        c0 = get(g, lvl, 'C0 baseline')
        if not c0: continue
        P(f'| {g} | {ROLE.get(g,"")} | C0 (absolute) | {m(c0,"crossings"):,} | {m(c0,"intersectingEdges")} | {round(m(c0,"totalLength")):,} | {m(c0,"bends")} | {m(c0,"bboxArea")/1e6:.1f} M | {round(m(c0,"minGap"))} | 0 |')
        for label in ['C5-lite guarded (global)', 'B card order only', 'C4-Order uniform seed1', 'C4-Direct uniform seed1', 'C4-Direct+compact uniform seed1', 'C4-Order rawSum seed1', 'C4-Direct rawSum seed1', 'C4-Direct+compact rawSum seed1', 'C6 fCoSE seed1', 'C6 fCoSE+compact seed1', 'C7 ELK layered RIGHT', 'C7 ELK layered RIGHT +compact', 'C7 ELK layered RIGHT no model order', 'C7 ELK layered DOWN']:
            r = get(g, lvl, label)
            if not r: continue
            extra = f" ({r['chosen']})" if r.get('chosen') else ''
            hard = '' if r['hard']['ok'] and r['relationSetEqual'] else ' **HARD FAIL**'
            P(f'| | | {label}{extra}{hard} | {line(r, c0)} | {round(m(r,"minGap"))} | {r.get("layoutMs","")} |')

# ---------------- 2. RQ1/RQ2: same simulation, order+packing vs direct (iteration 1 and 3)
P('\n## RQ1/RQ2: C4-Order vs C4-Direct, same simulation inputs (crossings / through / length vs C0)\n')
P('| graph | level | weights | iters | C4-Order | C4-Direct | C4-Direct+compact |')
P('|---|---|---|---|---|---|---|')
for g in ORDER:
    for lvl in ['symbol', 'file']:
        c0 = get(g, lvl, 'C0 baseline')
        if not c0: continue
        for w in ['uniform', 'rawSum']:
            for it, suf in [(1, ' it1'), (3, '')]:
                o, d, dc = (get(g, lvl, f'{p} {w} seed1{suf}') for p in ['C4-Order', 'C4-Direct', 'C4-Direct+compact'])
                if not (o and d): continue
                f = lambda r: '/'.join(pct(m(r, k), m(c0, k)) for k in ['crossings', 'intersectingEdges', 'totalLength']) if r else '—'
                P(f'| {g} | {lvl} | {w} | {it} | {f(o)} | {f(d)} | {f(dc)} |')

# ---------------- 3. stage losses
P('\n## Stage analysis (coordinate candidates, seed 1, Symbol): crossings / length / through / overlaps / area, displacement from previous stage\n')
P('| graph | candidate | S1 simulation | S2 cards legalized | S3 groups contained | S4 final | S5 compacted |')
P('|---|---|---|---|---|---|---|')
for g in ORDER:
    for label in ['C4-Direct uniform seed1', 'C4-Direct rawSum seed1', 'C6 fCoSE seed1', 'C7 ELK layered RIGHT']:
        r = get(g, 'symbol', label)
        if not r or 'stages' not in r: continue
        cells = []
        for s in ['S1 simulation', 'S2 cards legalized', 'S3 groups contained', 'S4 final', 'S5 compacted']:
            x = r['stages'][s]
            cells.append(f"{x['crossings']:,} / {x['totalLength']:,} / {x['through']} / ov {x['nodeOverlaps']}+{x['groupOverlaps']} / {x['area']/1e6:.1f}M / Δ{x['dispFromPrev']}")
        P(f'| {g} | {label} | ' + ' | '.join(cells) + ' |')

# ---------------- 4. seeds
P('\n## Seeds: crossings change vs C0 — best / median / worst / stdev (pp) over seeds; reproducibility\n')
P('| graph | level | candidate | n | best | median | worst | stdev |')
P('|---|---|---|---|---|---|---|---|')
for g in ORDER:
    for lvl in ['symbol', 'file']:
        c0 = get(g, lvl, 'C0 baseline')
        if not c0: continue
        for fam in ['C4-Order uniform', 'C4-Order rawSum', 'C4-Direct uniform', 'C4-Direct+compact uniform', 'C4-Direct rawSum', 'C4-Direct+compact rawSum', 'C6 fCoSE', 'C6 fCoSE+compact']:
            rs = [r for r in rows if r['graph'] == g and r.get('level') == lvl and 'metrics' in r and r['label'].startswith(fam + ' seed') and not r['label'].endswith('it1')] if not fam.startswith('C6') else \
                 [r for r in rows if r['graph'] == g and r.get('level') == lvl and 'metrics' in r and r['label'].startswith(fam + ' seed')]
            if fam.startswith('C6') and '+compact' not in fam: rs = [r for r in rs if '+compact' not in r['label']]
            if len(rs) < 2: continue
            v = sorted((m(r, 'crossings') - m(c0, 'crossings')) / m(c0, 'crossings') * 100 for r in rs)
            P(f'| {g} | {lvl} | {fam} | {len(v)} | {v[0]:+.1f}% | {st.median(v):+.1f}% | {v[-1]:+.1f}% | {st.pstdev(v):.1f} |')
for r in rows:
    if 'reproducibility' in r.get('label', ''): P(f"- {r['graph']} {r['level']} {r['label']}: max position delta {r['maxDelta']:.3g} px")

# ---------------- 5. weight factorial
P('\n## Weight factorial (C4-Direct+compact, Symbol, 3 seeds): mean change vs C0 (crossings / through / length)\n')
wf = [r for r in rows if r['family'] == 'wfact' and 'metrics' in r]
graphs_wf = [g for g in ORDER if any(r['graph'] == g for r in wf)]
P('| configuration | ' + ' | '.join(graphs_wf) + ' |')
P('|---|' + '---|' * len(graphs_wf))
confs = sorted({(r['mult'], r['degNorm'], r['semantic']) for r in wf}, key=lambda x: (str(x[0]), x[1], x[2]))
def mean_change(sel, g, k):
    c0 = get(g, 'symbol', 'C0 baseline'); v = [(m(r, k) - m(c0, k)) / m(c0, k) * 100 for r in sel if r['graph'] == g]
    return (sum(v) / len(v)) if v else None
for c in confs:
    sel = [r for r in wf if (r['mult'], r['degNorm'], r['semantic']) == c]
    cells = []
    for g in graphs_wf:
        a = [mean_change(sel, g, k) for k in ['crossings', 'intersectingEdges', 'totalLength']]
        cells.append('—' if a[0] is None else f'{a[0]:+.0f} / {a[1]:+.0f} / {a[2]:+.0f}')
    P(f"| {c[0]}{' +degNorm' if c[1] else ''} · {c[2]} | " + ' | '.join(cells) + ' |')
P('\n### Main effects (mean crossings change vs C0, averaged over the other factors and seeds)\n')
for factor, idx, levels in [('multiplicity', 0, sorted({c[0] for c in confs})), ('degree normalization', 1, [False, True]), ('semantic weights', 2, ['uniform', 'calls', 'dataflow', 'balanced'])]:
    cells = []
    for lv in levels:
        sel = [r for r in wf if (r['mult'], r['degNorm'], r['semantic'])[idx] == lv and not str(r['mult']).startswith('sum cap')]
        vals = [mean_change(sel, g, 'crossings') for g in graphs_wf]
        cells.append(f"{lv}: " + ', '.join(f'{g.split("-")[0]} {v:+.0f}' for g, v in zip(graphs_wf, vals) if v is not None))
    P(f'- **{factor}** — ' + ' · '.join(cells))

# ---------------- 6. C8 guarded selection
P('\n## C8 guarded selection (rule in the file header; cost includes every evaluated candidate)\n')
P('| graph | level | pool | chosen | crossings | through | length | area | cost ms (layout) |')
P('|---|---|---|---|---|---|---|---|---|')
def gate(r, c0, lvl, tol=0.0):
    x = r['metrics']; y = c0['metrics']
    return r['hard']['ok'] and r['relationSetEqual'] and x['crossings'] <= y['crossings'] and x['intersectingEdges'] <= y['intersectingEdges'] and x['bboxArea'] <= 1.5 * y['bboxArea'] and (lvl != 'symbol' or x['minGap'] >= 32 - tol)
def c8_table(tol):
    for g in ORDER:
        for lvl in ['symbol', 'file']:
            c0 = get(g, lvl, 'C0 baseline')
            if not c0: continue
            R = [r for r in rows if r['graph'] == g and r.get('level') == lvl and 'metrics' in r]
            pools = {
                'F-full': [r for r in R if r['label'] in ('C0 baseline', 'C5-lite guarded (global)', 'C7 ELK layered RIGHT', 'C7 ELK layered RIGHT +compact') or (r['label'].startswith(('C4-Direct uniform seed', 'C4-Direct+compact uniform seed', 'C6 fCoSE seed', 'C6 fCoSE+compact seed')) and not r['label'].endswith('it1'))],
                'F-lite': [r for r in R if r['label'] in ('C0 baseline', 'C5-lite guarded (global)', 'C7 ELK layered RIGHT +compact')],
            }
            for name, pool in pools.items():
                ok = [r for r in pool if gate(r, c0, lvl, tol)]
                best = sorted(ok, key=lambda r: (m(r, 'crossings'), m(r, 'intersectingEdges'), m(r, 'totalLength')))[0]
                labels = {r['label']: int(r.get('layoutMs') or 0) for r in pool}
                # a '+compact' row's layoutMs already includes its base run; count the base once
                base = lambda lb: lb.replace(' +compact', '').replace('+compact', '')
                # a '+compact' row's layoutMs includes its own base run: when the base row is also in the pool,
                # count only the compaction part, so every simulation / library run is counted exactly once
                cost = sum(ms - labels[base(lb)] if '+compact' in lb and base(lb) in labels else ms for lb, ms in labels.items())
                P(f"| {g} | {lvl} | {name} ({len(pool)}) | {best['label']}{' ('+best['chosen']+')' if best.get('chosen') else ''} | {pct(m(best,'crossings'), m(c0,'crossings'))} | {pct(m(best,'intersectingEdges'), m(c0,'intersectingEdges'))} | {pct(m(best,'totalLength'), m(c0,'totalLength'))} | {pct(m(best,'bboxArea'), m(c0,'bboxArea'))} | {cost:,} |")

c8_table(0.0)
P(chr(10) + '### C8 sensitivity (POST-HOC, added after the results): Symbol min-gap gate with 0.5 px tolerance' + chr(10))
P('The compacted candidates end at a min card gap of 31.99 px (float residue of legalize), so the pre-declared gate (>= 32) rejects them by 0.01 px. This table only relaxes that gate to >= 31.5 px; everything else is unchanged. The pre-declared table above stays the primary result.' + chr(10))
P('| graph | level | pool | chosen | crossings | through | length | area | cost ms (layout) |')
P('|---|---|---|---|---|---|---|---|---|')
c8_table(0.5)

# ---------------- 7. Pareto (Symbol): candidates not dominated on crossings, through, length, bends, area
P('\n## Pareto front per graph (Symbol; seed-1 / deterministic variants; minimise crossings, through, length, bends, area)\n')
for g in ORDER:
    R = [r for r in rows if r['graph'] == g and r.get('level') == 'symbol' and 'metrics' in r and r['family'] != 'wfact' and (('seed' not in r['label']) or r['label'].endswith('seed1')) and r['hard']['ok']]
    ks = ['crossings', 'intersectingEdges', 'totalLength', 'bends', 'bboxArea']
    front = [r for r in R if not any(all(m(o, k) <= m(r, k) for k in ks) and any(m(o, k) < m(r, k) for k in ks) for o in R)]
    if R: P(f"- **{g}**: " + '; '.join(sorted(r['label'] for r in front)))

# ---------------- 8. peak RSS and time
P('\n## Peak RSS per (graph, family) process (MB) and slowest layout (ms)\n')
fams = ['c0', 'c5lite', 'c4order', 'c4direct', 'wfact', 'c6', 'c7']
P('| graph | ' + ' | '.join(fams) + ' |'); P('|---|' + '---|' * len(fams))
for g in ORDER:
    cells = []
    for f in fams:
        mx = max([int(r.get('layoutMs') or 0) for r in rows if r['graph'] == g and r['family'] == f and 'metrics' in r] or [0])
        cells.append(f"{rss[(g, f)]} MB / {mx:,} ms" if (g, f) in rss else '—')
    P(f'| {g} | ' + ' | '.join(cells) + ' |')
for r in rows:
    if r.get('error'): P(f"- ERROR {r['graph']} {r['level']} {r['label']}: {r['error'][:200]}")

open('raw2/tables.md', 'w', encoding='utf-8').write('\n'.join(out))
print('\n'.join(out))
