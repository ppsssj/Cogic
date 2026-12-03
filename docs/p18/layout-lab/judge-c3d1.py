# P18-C3D.1: applies raw-c3d1/PREREGISTRATION.md mechanically to raw-c3d1/orient-c3d1.json (refined, against M0).
import json, sys
rows = json.load(open('raw-c3d1/orient-c3d1.json', encoding='utf-8'))
CLASS = ['typeorm-entity-manager', 'typeorm-select-qb', 'excalidraw-scene', 'query-client', 'anchor-fixture']
HOLD = 'pixi-graphics'
def pct(a, b): return (b - a) / a * 100 if a else (0.0 if b == a else float('inf'))
out = []
verdicts = {}
for arm in ['M1', 'M2']:
    lines = []; bounds_ok_all = True; improved_class = 0; budget_ok = True; hold_ok = None
    for r in rows:
        g = r['graph']; a = r['M0']['R3q']; b = r[arm]['R3q']
        thr, x, ln = pct(a['through'], b['through']), pct(a['crossings'], b['crossings']), pct(a['length'], b['length'])
        un_ok = (b['unrelated'] - a['unrelated'] <= 2000) if a['unrelated'] < 20000 else pct(a['unrelated'], b['unrelated']) <= 10
        bounds = thr <= 2 and x <= 2 and ln <= 3 and un_ok
        own_ok = a['ownRow'] >= 10 and pct(a['ownRow'], b['ownRow']) <= -20
        improved = thr <= -5 or x <= -5 or own_ok
        if arm == 'M2' and r[arm].get('m2', {}).get('budgetExceeded'): budget_ok = False
        if arm == 'M2' and r[arm]['decideMs'] > 50: budget_ok = False
        if arm == 'M1' and r[arm]['decideMs'] > 50: budget_ok = False
        bounds_ok_all &= bounds
        if g in CLASS and improved: improved_class += 1
        if g == HOLD: hold_ok = bounds and (improved if a['ownRow'] >= 10 else True)
        ow = f"{a['ownRow']} → {b['ownRow']}"
        lines.append(f"| {g} | {arm} | {r[arm]['membersReoriented']} | {r[arm]['decideMs']} | {thr:+.1f} % | {x:+.1f} % | {ow} | {b['unrelated'] - a['unrelated']:+,} px ({pct(a['unrelated'], b['unrelated']) if a['unrelated'] else 0:+.0f} %) | {ln:+.1f} % | {'yes' if bounds else '**no**'} | {'yes' if improved else 'no'} |")
    ready = bounds_ok_all and improved_class >= 3 and hold_ok and budget_ok
    verdicts[arm] = dict(bounds_all=bounds_ok_all, improved_class=improved_class, holdout=hold_ok, budget=budget_ok, verdict='MEMBER_PORTS_READY_FOR_REVIEW' if ready else 'MEMBER_PORTS_NOT_RECOMMENDED')
    out += lines
print('| graph | arm | rows switched | decide ms | through | crossings | own-row | unrelated overlap | length | bounds | improvement |')
print('|---|---|---|---|---|---|---|---|---|---|---|')
print('\n'.join(out)); print()
for k, v in verdicts.items(): print(f"- **{k}:** bounds on every graph: {v['bounds_all']}; class-heavy graphs improved: {v['improved_class']} / 5; holdout: {v['holdout']}; budget: {v['budget']} → **{v['verdict']}**")
