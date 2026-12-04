import json, glob, os, sys, collections
B = 'C:/dev/p13/p18e/'
def load(p):
    with open(p, encoding='utf-8') as f: return json.load(f)
out = []
P = lambda s='': out.append(s)
# accuracy
G = ['demo-d2','hono-context','query-client','typeorm-entity-manager','vite-server','excalidraw-scene','synthetic-650']
P('### Accuracy (H1-H3): 300 on-route and 200 off-route samples per state; fit view and zoomed view')
P()
P('| graph | level | view | zoom | drawn edges | unambiguous | H1 correct | ambiguous | H2 one of the near edges | H2 overlap reported | off-route | H3 no edge |')
P('|---|---|---|---|---|---|---|---|---|---|---|---|')
classes = collections.defaultdict(lambda: [0, 0]); h4rows = []
tot = collections.Counter()
for g in G:
    d = load(B + f'out-acc-{g}.json')['probes']['acc-levels.mjs']
    for v in ['symbol', 'file', 'folder']:
        for k in ['fit', 'zoomed']:
            r = d[v][k]; o = r['onRoute']
            h2 = r['H2'] or {}
            P(f"| {g} | {v} | {k} | {r['zoom']:.2f} | {r['routes']} | {o['unambiguous']} | {o['correct']} ({(r['H1'] or 0)*100:.1f} %) | {o['ambiguous']} | {o['ambiguousOk']} | {o['ambiguousReported']} | {r['offRoute']['n']} | {r['offRoute']['n']-r['offRoute']['hitEdge']} |")
            tot['unamb'] += o['unambiguous']; tot['correct'] += o['correct']; tot['amb'] += o['ambiguous']; tot['ambok'] += o['ambiguousOk']; tot['ambrep'] += o['ambiguousReported']; tot['off'] += r['offRoute']['n']; tot['offhit'] += r['offRoute']['hitEdge']
            for c, x in r['classes'].items(): classes[c][0] += x['n']; classes[c][1] += x['ok']
    if 'h4' in d:
        for k in ['before', 'afterSwap', 'afterToggle']:
            if k in d['h4']: h4rows.append((g, k, d['h4'][k]))
P()
P(f"**Totals:** H1 {tot['correct']} / {tot['unamb']} unambiguous on-route samples; H2 {tot['ambok']} / {tot['amb']} picked a near edge, {tot['ambrep']} / {tot['amb']} reported the overlap; H3 {tot['off']-tot['offhit']} / {tot['off']} off-route samples hit no edge.")
P()
P('**By edge class** (unambiguous samples, all states):')
P()
P('| class | samples | correct |')
P('|---|---|---|')
for c, (n, ok) in sorted(classes.items()): P(f'| {c} | {n} | {ok} |')
P()
P('### H4: after a canonical -> refined swap and after a collapse / expand (File view)')
P()
P('| graph | state | unambiguous | H1 | off-route | H3 |')
P('|---|---|---|---|---|---|')
for g, k, r in h4rows: P(f"| {g} | {k} | {r['onRoute']['unambiguous']} | {r['onRoute']['correct']} ({(r['H1'] or 0)*100:.1f} %) | {r['offRoute']['n']} | {r['offRoute']['n']-r['offRoute']['hitEdge']} |")
P()
# perf
P('### Performance (largest states; B0 = the #100 build before P18-E, same harness)')
P()
P('| state | build | pointermove p50 / p95 / p99 / max (ms) | frame gap p50 / p95 / p99 / max (ms) | long tasks during pan / zoom | JS heap (MB) | index: edges / segments | index full sync last / max (ms) | max slice (ms) |')
P('|---|---|---|---|---|---|---|---|---|')
for n in ['vite-file', 'vite-folder', 's650-folder', 'typeorm-file']:
    for L in ['b0', 'p18e']:
        f = B + f'out-perf-{L}-{n}.json'
        if not os.path.exists(f): continue
        d = load(f)['probes']['perf.mjs']; pm = d['pointermove']; fg = d['frameGap']; eh = d.get('edgeHit')
        ix = f"{eh['edges']} / {eh['segments']}" if eh else '—'
        sy = f"{eh['lastSyncMs']:.1f} / {eh['maxSyncMs']:.1f}" if eh else '—'
        sl = f"{eh.get('maxSliceMs', 0):.1f}" if eh else '—'
        P(f"| {n} | {'B0' if L=='b0' else 'P18-E'} | {pm['p50']} / {pm['p95']} / {pm['p99']} / {pm['max']} | {fg['p50']} / {fg['p95']} / {fg['p99']} / {fg['max']} | {d['longTasks'] or 'none'} | {d['heapMB']} | {ix} | {sy} | {sl} |")
P()
# interactions
P('### Interaction checks (F1 / F2) and click -> Inspector (P5)')
P()
P('| run | passed | not run | failed | click -> panel (ms) |')
P('|---|---|---|---|---|')
fails = []; clicks = []
for n in ['int-demo-sym', 'int-demo-file', 'int-hono-file', 'int-vite-file', 'int-s650-folder']:
    f = B + f'out-{n}.json'
    if not os.path.exists(f): P(f'| {n} | no output | | | |'); continue
    d = load(f)['probes']['interactions.mjs']; cs = d['checks']
    clicks += [c for c in d.get('clickMs') or [] if c is not None]
    for c in cs:
        if c['pass'] is False: fails.append((n, c['name'], c['detail']))
    P(f"| {n} | {sum(1 for c in cs if c['pass'] is True)} | {sum(1 for c in cs if c['pass'] is None)} | {sum(1 for c in cs if c['pass'] is False)} | {', '.join(f'{c:.0f}' for c in d.get('clickMs') or [] if c is not None)} |")
P()
for n, name, det in fails: P(f'- FAIL {n}: {name} — {json.dumps(det)[:300]}')
P(f'Check names: ' + '; '.join(sorted({c["name"] for n in ["int-demo-sym"] for c in load(B+f"out-{n}.json")["probes"]["interactions.mjs"]["checks"]})) if os.path.exists(B+'out-int-demo-sym.json') else '')
open(B + 'tables.md', 'w', encoding='utf-8').write('\n'.join(out))
print('\n'.join(out[:5])); print('...', len(out), 'lines')
