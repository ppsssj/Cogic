// P18-C2B: replay a dumped live job (COGIC_LAYOUT_ORDER_DUMP) in the lab, optionally with another profile aspect.
import fs from "node:fs";
import { computeRelationOrders } from "../../../../src/shared/relationOrder";
const [file, aspect] = process.argv.slice(2);
const j = JSON.parse(fs.readFileSync(file, "utf8"));
const profile = aspect ? { aspect: Number(aspect), revision: 1 } : j.profile;
const r = computeRelationOrders({ graph: j.graph, root: j.root, profile, mode: "guarded", exhaustive: true, ignoreBudget: true });
const c = r.candidates;
console.log(JSON.stringify({ aspect: profile.aspect, decision: r.decision, reason: r.reason, unchanged: r.unchanged, rejected: r.rejectedContainers, cards: c ? Object.keys(c.c5lite.cards).length : null, folderItems: c ? Object.keys(c.c5lite.folderItems).length : null, tops: c?.c5lite.tops?.length ?? null, failures: r.failures.map((f) => `${f.level}/${f.candidate}/${f.gate} ${Math.round(f.value)}>${Math.round(f.limit)}`), relations: j.graph.edges.length }));
