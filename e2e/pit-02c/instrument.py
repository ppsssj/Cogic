# Temporary trace in the installed React Flow: array pushes only. Restored from rf.orig.js after the run.
import sys
p=sys.argv[1]; s=open(p,encoding='utf-8',newline='').read()
def after(anchor, text):
    global s
    assert s.count(anchor)==1, anchor; s=s.replace(anchor, anchor+text)
T="(globalThis.__rfTrace ??= []).push"
after("function createNodeInternals(nodes, nodeInternals, nodeOrigin, elevateNodesOnSelect) {", "\n    "+T+"({ t: performance.now(), e: 'setNodes', n: nodes.length, withDims: nodes.filter((x) => x.width && x.height).length, hadDims: [...nodeInternals.values()].filter((x) => x.width).length, ids: nodes.map((x) => [x.id, x.parentNode ?? null, !!x.hidden]) });")
after("    updateNodeDimensions: (updates) => {", "\n        "+T+"({ t: performance.now(), e: 'measure', n: updates.length });")
after("                    prevNodeRef.current = currNode;\n", "                    "+T+"({ t: performance.now(), e: 'observe', id, initialized, hasHandleBounds });\n")
anchor="                visibility: initialized ? 'visible' : 'hidden',"
assert s.count(anchor)==1
s=s.replace(anchor,"                visibility: ("+T+"({ t: performance.now(), e: 'render', id, initialized }), initialized) ? 'visible' : 'hidden',")
open(p,'w',encoding='utf-8',newline='').write(s)
