"""P18-C2B: tables from the live benchmark (c2b-live.mjs outputs + the env-gated job dumps). Usage: python c2b-live-tables.py <liveDir> <jobsDir>"""
import json, glob, os, sys

live, jobs = sys.argv[1], sys.argv[2]
sizes = {}
for p in glob.glob(os.path.join(jobs, '*.json')):
    j = json.load(open(p))
    sizes[os.path.basename(j['root'].replace(chr(92), '/'))] = (len(j['graph']['nodes']), len(j['graph']['edges']))
ws = {'anchor-fixture': 'anchor-fixture', 'hono-context': 'hono', 'query-client': 'query-core', 'excalidraw-scene': 'element', 'synthetic-650': 'fixture-650', 'vite-server': 'vite'}
G = ['anchor-fixture', 'demo-d1', 'demo-d2', 'hono-context', 'query-client', 'excalidraw-scene', 'synthetic-650', 'vite-server']
print('| graph | live nodes / relations sent | profile aspect | first draw ms | mode | state | decision | reason | round trip ms | worker ms | boxes moved (Symbol, default view) |')
print('|---|---|---|---|---|---|---|---|---|---|---|')
for g in G:
    d = json.load(open(os.path.join(live, g + '.json')))
    o = d['modes']['original']
    for m in ['cards', 'guarded']:
        st = d['modes'][m]['status'] or {}
        a = o['views']['symbol']['positions']; b = d['modes'][m]['views']['symbol']['positions']
        moved = sum(1 for k in a if k in b and a[k] != b[k])
        sz = sizes.get(ws.get(g, ''))
        size = '%d / %d' % sz if sz else ('over budget (not sent)' if st.get('reason') == 'budget' else 'see demo dumps')
        print(f"| {g} | {size} | {o['profile']['aspect']:.2f} | {d['firstDrawMs']} | {m} | {st.get('state')} | {st.get('decision')} | {st.get('reason')} | {round(st.get('roundTripMs') or 0)} | {round(st.get('workerMs') or 0)} | {moved}/{len(a)} |")
print()
print('## Live P18-C1 metric per level (the webview\'s own routes; original → guarded where different)')
print()
print('| graph | level | edges | crossings | through-node edges | bends | length | fit zoom |')
print('|---|---|---|---|---|---|---|---|')
for g in G:
    d = json.load(open(os.path.join(live, g + '.json')))
    for v in ['symbol', 'file', 'folder']:
        a = d['modes']['original']['views'][v]['metrics']; b = d['modes']['guarded']['views'][v]['metrics']
        f = lambda k: f"{a[k]:,}" if a[k] == b[k] else f"{a[k]:,} → {b[k]:,}"
        print(f"| {g} | {v} | {a['edges']} | {f('crossings')} | {f('intersectingEdges')} | {f('bends')} | {f('totalLength')} | {d['modes']['original']['views'][v]['fitZoom']:.3f} |")
