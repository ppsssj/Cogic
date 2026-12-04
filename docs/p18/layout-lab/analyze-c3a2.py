"""P18-C3A2 ablation tables from raw-c3a2/<graph>.json -> raw-c3a2/tables.md."""
import json, os
G = ['anchor-fixture', 'demo-d1', 'demo-d2', 'hono-context', 'query-client', 'excalidraw-scene', 'synthetic-650', 'vite-server', 'typeorm-entity-manager']
out = []; P = out.append
def pc(a, b): return '0' if a == b else ('—' if not b else f'{(a - b) / b * 100:+.0f}%')
for level in ['symbol', 'file']:
    P(f'\n## {level.title()}: R0 absolute, others change vs R0\n')
    P('| graph | variant | through | crossings | overlap | length | bends (C1) | directional corners | rounded | waypoints | detour ratio med / p95 | guard rejected (lost hits) | nudge applied / failed | ms |')
    P('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|')
    for g in G:
        p = f'raw-c3a2/{g}.json'
        if not os.path.exists(p): continue
        rows = [r for r in json.load(open(p))['rows'] if r['level'] == level]
        r0 = next(r for r in rows if r['variant'] == 'R0')
        for r in rows:
            nd = r['nudge']; app = nd.get('applied', 0); fail = sum(v for k, v in nd.items() if k not in ('applied', 'no shared channel'))
            c = r['corners']
            if r is r0:
                P(f"| {g} | **R0** | {r['through']} | {r['crossings']:,} | {r['overlap']:,} | {r['length']['total']:,} | {r['bends']} | {c['directional']} | {c['rounded']} | {c['waypoints']} | 1 / 1 | — | — | 0 |")
            else:
                P(f"| | {r['variant']} | {pc(r['through'], r0['through'])} ({r['through']}) | {pc(r['crossings'], r0['crossings'])} | {pc(r['overlap'], r0['overlap'])} | {pc(r['length']['total'], r0['length']['total'])} | {r['bends']} | {c['directional']} | {c['rounded']} | {c['waypoints']} | {r['detourRatio']['median']} / {r['detourRatio']['p95']} | {r['guard']['rejected']} ({r['guard']['lostHitReduction']}) | {app} / {fail} | {r['ms']} |")
bad = [f"{g} {r['level']} {r['variant']}" for g in G if os.path.exists(f'raw-c3a2/{g}.json') for r in json.load(open(f'raw-c3a2/{g}.json'))['rows'] if not (r['anchorsKept'] and r['nanFree'])]
P('\n- every run NaN-free with every anchor kept: ' + ('**yes**' if not bad else 'NO: ' + ', '.join(bad)))
P('\n## C3B inputs (R3q, Symbol): top blockers, congested channels, fallback hot spots\n')
for g in G:
    p = f'raw-c3a2/{g}.json'
    if not os.path.exists(p): continue
    r = next((x for x in json.load(open(p))['rows'] if x['level'] == 'symbol' and x['variant'].startswith('R3q (')), None)
    if not r: continue
    P(f"### {g}\n")
    P('| blocker (node / group id, tail) | edges it blocks | extra length (sum, px) | extra corners |')
    P('|---|---|---|---|')
    for b in r.get('topBlockers', [])[:6]: P(f"| `{b['id'][-60:]}` | {b['edges']} | {b['extraLength']:,} | {b['extraCorners']} |")
    P(f"\n- congested channels (axis + coordinate, runs): {', '.join(f'{k} ({v})' for k, v in r.get('congestedChannels', [])[:6])}")
    P(f"- fallback hot spots (512 px cell, edges): {', '.join(f'{k} ({v})' for k, v in r.get('fallbackHotspots', [])[:6])}\n")
open('raw-c3a2/tables.md', 'w', encoding='utf-8').write('\n'.join(out) + '\n')
print('\n'.join(out))
