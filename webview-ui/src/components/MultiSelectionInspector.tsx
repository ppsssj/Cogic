import { useEffect, useMemo, useState } from "react";
import { Box, Braces, Code2, FileCode2, FolderTree, Link2 } from "lucide-react";
import type { GraphEdge, GraphNode, EdgeSite, GraphPayload, JsxSite } from "../lib/vscode";
import { AggregatePanel, type AggregateMemberEnd } from "./AggregatePanel";
import { ReferenceContext } from "./ReferenceContext";
import type { EdgeMember } from "../../../src/shared/edgeAggregation";
import { classifySelectionRelations, initialRelationDirection } from "../../../src/shared/inspectorSelection";

function NodeIcon({ kind }: { kind?: GraphNode["kind"] }) {
  const Icon = kind === "file" ? FileCode2 : kind === "class" ? Box : kind === "interface" ? Braces : kind === "external" ? Link2 : kind ? Code2 : FolderTree;
  return <Icon size={16} aria-hidden="true" />;
}
function basename(path: string) { return path.split(/[/\\]/).filter(Boolean).pop() || path; }
function compact(text: string) {
  const singleLine = text.replace(/\s+/g, " ").trim();
  return singleLine.length > 64 ? `${singleLine.slice(0, 61)}…` : singleLine;
}
type FlowProps = { edges: GraphEdge[]; graph?: GraphPayload; onFocus: (flow: { edgeId: string; sourceId: string; targetId: string }) => void; onPreview?: (id: string | null) => void };
export function FlowGroups({ edges, graph, onFocus, onPreview }: FlowProps) {
  const names = new Map((graph?.nodes ?? []).map((n) => [n.id, n.name]));
  const groups = new Map<string, Map<string, GraphEdge[]>>();
  for (const edge of edges) {
    let callers = groups.get(edge.target);
    if (!callers) { callers = new Map(); groups.set(edge.target, callers); }
    const list = callers.get(edge.source) ?? []; list.push(edge); callers.set(edge.source, list);
  }
  if (!groups.size) return <p className="mutedText">No parameter flow detected.</p>;
  return <div className="multiFlows">{[...groups].map(([target, callers]) => <details className="multiFlowGroup" key={target} open onToggle={(e) => { if (!e.currentTarget.open) onPreview?.(null); }}>
    <summary title={names.get(target) ?? target}><span className="multiFlowCallee">{names.get(target) ?? target}</span><span className="mutedText">{callers.size} {callers.size === 1 ? "caller" : "callers"}</span></summary>
    {[...callers].map(([source, flows]) => <div className="multiFlowCaller" key={source}>
      <div className="multiFlowCallerName" title={names.get(source) ?? source}><span aria-label="Caller">↳</span> {names.get(source) ?? source}</div>
      {flows.map((edge) => {
        const raw = edge.label ?? "(param flow)";
        const parts = raw.split(" <- ");
        const mapping = parts.length === 2 && parts.every(Boolean) ? `${compact(parts[1])} → ${compact(parts[0])}` : compact(raw);
        return <button className="multiFlowMapping" type="button" key={edge.id} title={raw} aria-label={`${mapping}; recorded mapping: ${raw}`} onMouseEnter={() => onPreview?.(edge.id)} onMouseLeave={() => onPreview?.(null)} onFocus={() => onPreview?.(edge.id)} onBlur={() => onPreview?.(null)} onClick={() => onFocus({ edgeId: edge.id, sourceId: edge.source, targetId: edge.target })}>{mapping}</button>;
      })}
    </div>)}
  </details>)}</div>;
}

export type RelationDirection = "internal" | "incoming" | "outgoing";
type Props = Omit<FlowProps, "edges"> & { getInitialDirection?: () => RelationDirection | null; onDirectionChange?: (direction: RelationDirection) => void; selectedIds: string[]; onRemove: (id: string) => void; onClear: () => void; onLensSelectionChange?: (id: string | null) => void; onRegisterLensClose?: (close: (() => void) | null) => void; onOpenMember: (member: EdgeMember, end: AggregateMemberEnd) => void; onOpenSite?: (site: JsxSite | EdgeSite) => void; edgeFocus?: { nodes: readonly string[]; edges: readonly string[] }; edgeFocusAvailable?: boolean; onToggleFocusEdge?: (id: string) => void; };
export function MultiSelectionInspector({ graph, getInitialDirection, onDirectionChange, selectedIds, onRemove, onClear, onLensSelectionChange, onRegisterLensClose, onOpenMember, onOpenSite, edgeFocus, edgeFocusAvailable, onToggleFocusEdge, onPreview, onFocus }: Props) {
  const [detail, setDetail] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const grouped = useMemo(() => classifySelectionRelations(graph, selectedIds), [graph, selectedIds]);
  const [direction, setDirection] = useState<RelationDirection>(() => getInitialDirection?.() ?? initialRelationDirection(grouped));
  const [kind, setKind] = useState("all");
  const [nodeLimit, setNodeLimit] = useState(20);
  const [relationLimit, setRelationLimit] = useState(20);
  const names = new Map((graph?.nodes ?? []).map((node) => [node.id, node]));
  const matches = selectedIds.filter((id) => { const n = names.get(id); return `${n?.name ?? id} ${n?.file ?? ""} ${n?.kind ?? "folder"}`.toLowerCase().includes(query.toLowerCase()); });
  const all = [...grouped.internal, ...grouped.incoming, ...grouped.outgoing];
  const selectedEdge = all.find((edge) => edge.id === detail);
  useEffect(() => {
    onLensSelectionChange?.(selectedEdge?.id ?? null);
    return () => onLensSelectionChange?.(null);
  }, [onLensSelectionChange, selectedEdge?.id]);
  useEffect(() => {
    if (!selectedEdge) return;
    onRegisterLensClose?.(() => { onPreview?.(null); setDetail(null); });
    return () => onRegisterLensClose?.(null);
  }, [selectedEdge, onRegisterLensClose, onPreview]);
  const current = grouped[direction];
  const kinds = [...new Set(current.map((edge) => edge.kind))].sort();
  const matching = current.filter((edge) => kind === "all" || edge.kind === kind);
  if (selectedEdge) return <AggregatePanel selection={{ id: selectedEdge.id, kind: selectedEdge.kind, source: selectedEdge.source, target: selectedEdge.target, members: [{ id: selectedEdge.id, source: selectedEdge.source, target: selectedEdge.target, label: selectedEdge.label }] }} graph={graph} activeEdgeId={null} edgeFocus={edgeFocus} edgeFocusAvailable={edgeFocusAvailable} onToggleFocusEdge={onToggleFocusEdge} onOpenMember={onOpenMember} onOpenSite={onOpenSite} onPreview={onPreview} onClose={() => { onPreview?.(null); setDetail(null); }} />;
  return <div className="multiInspector">
    <section className="panel panel--selected"><div className="panelHeader"><div className="panelHeaderTitleWrap"><span className="panelHeaderTitleText">SELECTED NODES · {selectedIds.length}</span></div><button className="smallBtn" type="button" onClick={onClear}>Clear</button></div><div className="panelBody">
      <label className="inspectorRelationSearch">Search selected nodes<input value={query} onChange={(e) => { setQuery(e.target.value); setNodeLimit(20); }} /></label>
      <ul className="multiNodes">{matches.slice(0, nodeLimit).map((id) => { const n = names.get(id); const path = n?.file ?? id.slice(7); return <li className="inspectorIdentity" key={id}><NodeIcon kind={n?.kind} /><div className="inspectorIdentityText" title={path}><strong>{n?.name ?? basename(path)}</strong><span>{n?.kind ?? "folder"} · {basename(path)}</span></div><button type="button" className="smallBtn multiRemove" title="Remove from selection" aria-label={`Remove ${n?.name ?? id} from selection`} onClick={() => onRemove(id)}>×</button></li>; })}</ul>
      {matches.length > nodeLimit ? <button className="smallBtn" type="button" onClick={() => setNodeLimit(nodeLimit + 20)}>Show more nodes</button> : null}
    </div></section>
    <section className="panel panel--selected"><div className="panelHeader"><span className="panelHeaderTitleText">RELATIONS</span></div><div className="panelBody">
      <div className="inspectorNodeAreas multiRelationTabs" aria-label="Relation direction">{([['internal', 'Internal'], ['incoming', 'Incoming'], ['outgoing', 'Outgoing']] as const).map(([key, label]) => <button key={key} type="button" aria-pressed={direction === key} onClick={() => { onPreview?.(null); setDirection(key); onDirectionChange?.(key); setKind("all"); setRelationLimit(20); }}>{label} <span>{grouped[key].length}</span></button>)}</div>
      <p className="mutedText multiCountNote">Original graph relations</p>
      <label className="inspectorRelationSearch">Relation kind<select value={kind} onChange={(e) => { onPreview?.(null); setKind(e.target.value); setRelationLimit(20); }}><option value="all">All kinds</option>{kinds.map((k) => <option key={k} value={k}>{k} ({current.filter((edge) => edge.kind === k).length})</option>)}</select></label>
      <ul className="multiRelationList">
        {matching.slice(0, relationLimit).map((edge) => {
          const source = names.get(edge.source)?.name ?? edge.source;
          const target = names.get(edge.target)?.name ?? edge.target;
          return (
            <li
              className="selectedNodeEvidenceCard"
              key={edge.id}
              data-edge-id={edge.id}
              onMouseEnter={() => onPreview?.(edge.id)}
              onMouseLeave={() => onPreview?.(null)}
              onFocus={() => onPreview?.(edge.id)}
              onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) onPreview?.(null); }}
            >
              <button
                type="button"
                className="multiRelation"
                onClick={() => { onPreview?.(null); setDetail(edge.id); }}
                title={`${source} → ${target}${edge.label ? `\n${edge.label}` : ""}`}
              >
                <span className="inspectorRelationKind">{edge.kind === "references" ? "References" : edge.kind}</span>
                <span className="multiRelationPath"><span title={source}>{source}</span><span aria-label="to">→</span><span title={target}>{target}</span></span>
                {edge.kind === "references" ? <ReferenceContext contexts={edge.referenceContexts} /> : null}
              </button>
            </li>
          );
        })}
      </ul>
      {matching.length === 0 ? <p className="mutedText">No matching relations.</p> : null}
      {matching.length > relationLimit ? <button className="smallBtn" type="button" onClick={() => setRelationLimit(relationLimit + 20)}>Show more relations</button> : null}
    </div></section>
    <section className="panel panel--flow"><div className="panelHeader"><span className="panelHeaderTitleText">PARAM FLOW</span></div><div className="panelBody multiFlowSections"><details onToggle={(e) => { if (!e.currentTarget.open) onPreview?.(null); }}><summary>Internal Param Flow ({grouped.internal.filter((e) => e.kind === "dataflow").length})</summary><FlowGroups edges={grouped.internal.filter((e) => e.kind === "dataflow")} graph={graph} onFocus={onFocus} onPreview={onPreview} /></details><details onToggle={(e) => { if (!e.currentTarget.open) onPreview?.(null); }}><summary>External Param Flow ({[...grouped.incoming, ...grouped.outgoing].filter((e) => e.kind === "dataflow").length})</summary><FlowGroups edges={[...grouped.incoming, ...grouped.outgoing].filter((e) => e.kind === "dataflow")} graph={graph} onFocus={onFocus} onPreview={onPreview} /></details></div></section>
  </div>;
}
