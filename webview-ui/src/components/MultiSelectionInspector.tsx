import { useMemo, useState } from "react";
import type { GraphEdge, GraphPayload, JsxSite } from "../lib/vscode";
import { AggregatePanel, type AggregateMemberEnd } from "./AggregatePanel";
import type { EdgeMember } from "../../../src/shared/edgeAggregation";
import { classifySelectionRelations } from "../../../src/shared/inspectorSelection";

type FlowProps = { edges: GraphEdge[]; graph?: GraphPayload; onFocus: (flow: { edgeId: string; sourceId: string; targetId: string }) => void };
export function FlowGroups({ edges, graph, onFocus }: FlowProps) {
  const names = new Map((graph?.nodes ?? []).map((n) => [n.id, n.name]));
  const groups = new Map<string, Map<string, GraphEdge[]>>();
  for (const edge of edges) {
    let callers = groups.get(edge.target); if (!callers) { callers = new Map(); groups.set(edge.target, callers); }
    const list = callers.get(edge.source) ?? []; list.push(edge); callers.set(edge.source, list);
  }
  if (!groups.size) return <p className="mutedText">No parameter flow detected.</p>;
  return <div className="multiFlows">{[...groups].map(([target, callers]) => <div key={target}><strong title={target}>Callee: {names.get(target) ?? target}</strong>{[...callers].map(([source, flows]) => <div className="multiFlowCaller" key={source}><span title={source}>Caller: {names.get(source) ?? source} → callee</span>{flows.map((edge) => {
    const raw = edge.label ?? "(param flow)";
    const parts = raw.split(" <- ");
    const mapping = parts.length === 2 && parts.every(Boolean) ? `${parts[1]} → ${parts[0]}` : raw;
    return <button className="multiFlowMapping" type="button" key={edge.id} title={raw} onClick={() => onFocus({ edgeId: edge.id, sourceId: edge.source, targetId: edge.target })}>{mapping}</button>;
  })}</div>)}</div>)}</div>;
}

type Props = Omit<FlowProps, "edges"> & { selectedIds: string[]; onRemove: (id: string) => void; onClear: () => void; onOpenMember: (member: EdgeMember, end: AggregateMemberEnd) => void; onOpenSite?: (site: JsxSite) => void; edgeFocus?: { nodes: readonly string[]; edges: readonly string[] }; edgeFocusAvailable?: boolean; onToggleFocusEdge?: (id: string) => void; onPreview?: (id: string | null) => void };
export function MultiSelectionInspector({ graph, selectedIds, onRemove, onClear, onOpenMember, onOpenSite, edgeFocus, edgeFocusAvailable, onToggleFocusEdge, onPreview, onFocus }: Props) {
  const [detail, setDetail] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [direction, setDirection] = useState("all");
  const [kind, setKind] = useState("all");
  const [limit, setLimit] = useState(20);
  const grouped = useMemo(() => classifySelectionRelations(graph, selectedIds), [graph, selectedIds]);
  const names = new Map((graph?.nodes ?? []).map((node) => [node.id, node]));
  const matches = selectedIds.filter((id) => { const n = names.get(id); return `${n?.name ?? id} ${n?.file ?? ""} ${n?.kind ?? "folder"}`.toLowerCase().includes(query.toLowerCase()); });
  const all = [...grouped.internal, ...grouped.incoming, ...grouped.outgoing];
  const kinds = [...new Set(all.map((edge) => edge.kind))].sort();
  const selectedEdge = all.find((edge) => edge.id === detail);
  const relations = (edges: GraphEdge[]) => edges.filter((edge) => kind === "all" || edge.kind === kind);
  const rows = (edges: GraphEdge[]) => <ul className="multiRelationList">{relations(edges).slice(0, limit).map((edge) => <li key={edge.id} onMouseEnter={() => onPreview?.(edge.id)} onMouseLeave={() => onPreview?.(null)} onFocus={() => onPreview?.(edge.id)} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) onPreview?.(null); }}><button type="button" className="multiRelation" onClick={() => { onPreview?.(null); setDetail(edge.id); }} title={edge.label ?? edge.id}><span>{edge.kind}</span> {names.get(edge.source)?.name ?? edge.source} → {names.get(edge.target)?.name ?? edge.target}</button></li>)}</ul>;
  if (selectedEdge) return <AggregatePanel selection={{ id: selectedEdge.id, kind: selectedEdge.kind, source: selectedEdge.source, target: selectedEdge.target, members: [{ id: selectedEdge.id, source: selectedEdge.source, target: selectedEdge.target, label: selectedEdge.label }] }} graph={graph} activeEdgeId={null} edgeFocus={edgeFocus} edgeFocusAvailable={edgeFocusAvailable} onToggleFocusEdge={onToggleFocusEdge} onOpenMember={onOpenMember} onOpenSite={onOpenSite} onClose={() => setDetail(null)} />;
  return <div className="multiInspector"><div className="multiHeading"><h2>Selected Nodes ({selectedIds.length})</h2><button className="smallBtn" type="button" onClick={onClear}>Clear</button></div>
    <label>Search selected nodes <input value={query} onChange={(e) => setQuery(e.target.value)} /></label>
    <ul className="multiNodes">{matches.slice(0, limit).map((id) => { const n = names.get(id); return <li key={id}><span title={n?.file ?? id}><strong>{n?.name ?? id.split(/[/\\]/).pop()}</strong> <small>{n?.kind ?? "folder"} · {n?.file ?? id.slice(7)}</small></span><button type="button" className="smallBtn" aria-label={`Remove ${n?.name ?? id} from selection`} onClick={() => onRemove(id)}>×</button></li>; })}</ul>
    {matches.length > limit ? <button className="smallBtn" type="button" onClick={() => setLimit(limit + 20)}>Show more nodes</button> : null}
    <p className="mutedText">Counts are original graph relations, not displayed aggregates.</p>
    <label>Relation kind <select value={kind} onChange={(e) => setKind(e.target.value)}><option value="all">All</option>{kinds.map((k) => <option key={k}>{k}</option>)}</select></label>
    <h2>Internal Relations ({grouped.internal.length})</h2><p className="mutedText">{kinds.map((k) => `${k}: ${grouped.internal.filter((e) => e.kind === k).length}`).join(" · ")}</p>{rows(grouped.internal)}
    <h2>External Relations ({grouped.incoming.length + grouped.outgoing.length})</h2><label>Direction <select value={direction} onChange={(e) => setDirection(e.target.value)}><option value="all">All</option><option value="incoming">Incoming</option><option value="outgoing">Outgoing</option></select></label>
    {direction !== "outgoing" ? <><h3>Incoming ({grouped.incoming.length})</h3>{rows(grouped.incoming)}</> : null}{direction !== "incoming" ? <><h3>Outgoing ({grouped.outgoing.length})</h3>{rows(grouped.outgoing)}</> : null}
    {all.length > limit ? <button className="smallBtn" type="button" onClick={() => setLimit(limit + 20)}>Show more relations</button> : null}
    <details><summary>Internal Param Flow</summary><FlowGroups edges={grouped.internal.filter((e) => e.kind === "dataflow")} graph={graph} onFocus={onFocus} /></details><details><summary>External Param Flow</summary><FlowGroups edges={[...grouped.incoming, ...grouped.outgoing].filter((e) => e.kind === "dataflow")} graph={graph} onFocus={onFocus} /></details>
  </div>;
}
