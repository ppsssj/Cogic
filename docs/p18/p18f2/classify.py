"""Summarize settled snapshot correspondence; counts overlap and are not per-frame costs."""
import json, math, sys

data=json.load(open(sys.argv[1],encoding='utf-8-sig'))['probes']['snapshot.mjs']
a={r['id']:r for r in data['symbol']['routes'] if r.get('cmds')}
b={r['id']:r for r in data['file']['routes'] if r.get('cmds')}
same=set(a)&set(b); changed=set(a)^set(b)
counts={'symbol':len(a),'file':len(b),'sameId':len(same),'symbolOnly':len(set(a)-set(b)),'fileOnly':len(set(b)-set(a)), 'sameTopology':0,'differentTopology':0,'rigidTranslation':0,'unchangedGeometry':0,'sameTopologyButDeformed':0,'aggregateStable':0,'aggregateChangedIds':0}
for k in same:
 x,y=a[k]['cmds'],b[k]['cmds']; compatible=[c['c'] for c in x]==[c['c'] for c in y] and all(len(p['p'])==len(q['p']) for p,q in zip(x,y))
 if k.startswith('aggregate:'):counts['aggregateStable']+=1
 if not compatible:counts['differentTopology']+=1;continue
 counts['sameTopology']+=1
 dx=y[0]['p'][0]-x[0]['p'][0];dy=y[0]['p'][1]-x[0]['p'][1]
 rigid=all(abs(q['p'][i]-p['p'][i]-(dx if i%2==0 else dy))<1e-6 for p,q in zip(x,y) for i in range(len(p['p'])))
 if rigid:
  counts['rigidTranslation']+=1
  if abs(dx)<1e-6 and abs(dy)<1e-6:counts['unchangedGeometry']+=1
 else:counts['sameTopologyButDeformed']+=1
counts['aggregateChangedIds']=sum(k.startswith('aggregate:') for k in changed)
print(json.dumps({'counts':counts,'capabilities':data['capabilities'],'note':'settled endpoints only; ID equality is not proof of relation membership, anchor side or safe interpolated geometry'},indent=2))
