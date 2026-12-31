import { useEffect, useMemo, useRef, useState } from "react";
import { Spline } from "lucide-react";
import type { EdgeMember } from "../../../src/shared/edgeAggregation";
import type { EdgeSite, GraphEdge, GraphEdgeKind, GraphNode, GraphPayload, JsxSite } from "../../../src/shared/protocol";
import type { AggregateSelection, RelationRef } from "./AggregateEdge";
import { ReferenceContext } from "./ReferenceContext";
import { JsxPropsList } from "./JsxPropsList";

const PAGE_SIZE = 20;

export type AggregateMemberEnd = "source" | "target";

function shortPath(file: string) {
  return file.replace(/\\/g, "/").split("/").slice(-3).join("/");
}

/** Drawn endpoint: a collapsed folder or file, or a single node. */
function endpointText(id: string, node: GraphNode | undefined) {
  if (id.startsWith("folder:")) return { kind: "folder", name: shortPath(id.slice("folder:".length)) };
  if (id.startsWith("file:") || node?.kind === "file") {
    return { kind: "file", name: shortPath(node?.file ?? id.replace(/^file:/, "").replace(/:\d+$/, "")) };
  }
  return { kind: node?.kind ?? "node", name: node ? `${node.name} (${shortPath(node.file)})` : id };
}

/** P18-E: what one relation of a kind means, in the words of RELATION-INSPECTOR-CONTRACT.md. */
const KIND_MEANING: Record<GraphEdgeKind, string> = {
  calls: "calls",
  constructs: "creates an instance of",
  references: "references",
  updates: "writes to",
  dataflow: "passes a value to",
};

/** Where a relation happens, as far as the analysis recorded it: JSX use sites (P18-E) or, for calls / constructs / dataflow, the call sites (COMP-S3). */
function sitesOf(edge: GraphEdge | undefined): Array<JsxSite | EdgeSite> {
  return edge?.jsx?.sites ?? edge?.sites ?? [];
}
const siteCountOf = (edge: GraphEdge | undefined) => edge?.siteCount ?? sitesOf(edge).length;

/** Remount with `key={selection.id}` to reset paging. */
export function AggregatePanel({
  selection,
  graph,
  activeEdgeId,
  onOpenMember,
  onClose,
  onOpenSite,
  onSelectRelation,
  onPreview,
  edgeFocus,
  edgeFocusAvailable = false,
  onToggleFocusEdge,
}: {
  selection: AggregateSelection;
  graph: GraphPayload | undefined;
  activeEdgeId: string | null;
  onOpenMember: (member: EdgeMember, end: AggregateMemberEnd) => void;
  onClose: () => void;
  /** P18-E: open a recorded use site (1-based line / column) */
  onOpenSite?: (site: JsxSite | EdgeSite) => void;
  /** P18-E: select another drawn edge (a sibling between the same ends, or one under the pointer just as close) */
  onSelectRelation?: (id: string) => void;
  onPreview?: (id: string | null) => void;
  edgeFocus?: { nodes: readonly string[]; edges: readonly string[] };
  edgeFocusAvailable?: boolean;
  onToggleFocusEdge?: (edgeId: string) => void;
}) {
  const [limit, setLimit] = useState(PAGE_SIZE);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const nodeById = useMemo(
    () => new Map((graph?.nodes ?? []).map((node) => [node.id, node])),
    [graph],
  );
  const edgeById = useMemo(
    () => new Map((graph?.edges ?? []).map((edge) => [edge.id, edge])),
    [graph],
  );
  const from = endpointText(selection.source, nodeById.get(selection.source));
  const to = endpointText(selection.target, nodeById.get(selection.target));
  const showReferenceContext = !selection.architecture && selection.kind === "references";
  const displayKind = selection.kindLabel ?? (showReferenceContext ? "References" : selection.kind);
  const remaining = selection.members.length - limit;
  const single = selection.members.length === 1 ? selection.members[0] : null;
  const siblings = selection.siblings ?? [];
  const overlapping = selection.overlapping ?? [];
  const pairTotal = selection.members.length + siblings.reduce((n, r) => n + r.count, 0);
  const sitesKnown = selection.members.some((m) => sitesOf(edgeById.get(m.id)).length > 0);
  const jsxSites = selection.members.some((m) => (edgeById.get(m.id)?.jsx?.sites.length ?? 0) > 0);

  useEffect(() => () => onPreview?.(null), [onPreview, selection.id]);

  // Bring the panel into view without scrolling any other ancestor.
  useEffect(() => {
    rootRef.current?.closest(".inspectorBody")?.scrollTo({ left: 0, top: 0 });
  }, [selection.id]);

  return (
    <div className="panel panel--aggregate" ref={rootRef} role="region" aria-label={single ? "Relation" : "Aggregated relations"} data-relation-count={selection.members.length}>
      <div className="panelHeader">
        <span className="panelHeaderTitleText">{selection.architecture ? "ARCHITECTURE DEPENDENCY" : single ? "RELATION" : "AGGREGATED RELATIONS"}</span>
        <button className="smallBtn" type="button" onClick={onClose}>
          Close
        </button>
      </div>
      <div className="panelBody">
        <div className="inspectorRelationIdentity" data-direction={`${from.name} ${selection.architecture ? "depends on" : KIND_MEANING[selection.kind] ?? selection.kind} ${to.name}`}>
          <span className="inspectorRelationKind">{displayKind}{single ? "" : ` ×${selection.members.length}`}</span>
          <div className="inspectorRelationPath"><span title={`${from.kind}: ${from.name}`}>{from.name}</span><span aria-label="to">→</span><span title={`${to.kind}: ${to.name}`}>{to.name}</span></div>
          {showReferenceContext && single ? <ReferenceContext contexts={edgeById.get(single.id)?.referenceContexts} /> : null}
        </div>
        {overlapping.length ? (
          <div className="relationSection" data-overlapping>
            <div className="mutedText">{`Also under the pointer (${overlapping.length})`}</div>
            {overlapping.map((r) => <RelationButton key={r.id} rel={r} onSelect={onSelectRelation} onPreview={onPreview} nodeById={nodeById} />)}
          </div>
        ) : null}
        {siblings.length ? (
          <div className="relationSection" data-siblings>
            <div className="mutedText">{`Between these ends: ${pairTotal} relations in ${siblings.length + 1} kinds`}</div>
            {siblings.map((r) => <RelationButton key={r.id} rel={r} onSelect={onSelectRelation} onPreview={onPreview} nodeById={nodeById} />)}
          </div>
        ) : null}
        <div className="mutedText relationSiteNote" data-site-note>
          {sitesKnown
            ? (jsxSites ? "Use sites are listed per relation." : "Call sites are listed per relation: each place where it happens.")
            : "Where it happens: not recorded by the analysis for this kind. The buttons open the declarations."}
        </div>
        <ul className="aggregateList" aria-label="Original relations">
          {selection.members.slice(0, limit).map((member) => (
            <li
              key={member.id}
              data-edge-id={member.id}
              onMouseEnter={() => onPreview?.(member.id)}
              onMouseLeave={() => onPreview?.(null)}
              onFocus={() => onPreview?.(member.id)}
              onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) onPreview?.(null); }}
              className={[
                "aggregateItem",
                member.id === activeEdgeId ? "aggregateItem--active" : "",
              ].join(" ")}
            >
              <div className="aggregateEnds">
                <EndButton
                  end="source"
                  id={member.source}
                  node={nodeById.get(member.source)}
                  onOpen={() => onOpenMember(member, "source")}
                />
                <span aria-hidden="true">{"->"}</span>
                <EndButton
                  end="target"
                  id={member.target}
                  node={nodeById.get(member.target)}
                  onOpen={() => onOpenMember(member, "target")}
                />
              </div>
              {selection.architecture ? <span className="inspectorRelationKind aggregateMemberKind">{edgeById.get(member.id)?.kind ?? "relation"}</span> : null}
              {showReferenceContext && !single ? <ReferenceContext contexts={edgeById.get(member.id)?.referenceContexts} /> : null}
              {member.label ? <div className="mono aggregateLabel" data-mapping={selection.kind === "dataflow" ? "" : undefined}>{selection.kind === "dataflow" ? `parameter ← argument: ${member.label}` : member.label}</div> : null}
              <MemberSites callbacks={edgeById.get(member.id)?.callbackSites} sites={sitesOf(edgeById.get(member.id))} total={siteCountOf(edgeById.get(member.id))} jsx={Boolean(edgeById.get(member.id)?.jsx)} onOpenSite={onOpenSite} />
              {!single ? <MemberProps sites={edgeById.get(member.id)?.jsx?.sites} /> : null}
              {edgeFocusAvailable && onToggleFocusEdge ? (
                <button
                  className={["evidenceFocusBtn", edgeFocus?.edges.includes(member.id) ? "evidenceFocusBtn--on" : ""].join(" ").trim()}
                  type="button"
                  aria-pressed={Boolean(edgeFocus?.edges.includes(member.id))}
                  aria-label={`${edgeFocus?.edges.includes(member.id) ? "Remove this relation from" : "Add this relation to"} the edge focus`}
                  title={edgeFocus?.edges.includes(member.id) ? "Relation in focus: click to remove" : "Focus this relation and its two ends"}
                  data-focus-edge={member.id}
                  onClick={() => onToggleFocusEdge(member.id)}
                >
                  <Spline size={13} aria-hidden="true" />
                </button>
              ) : null}
              <div className="mutedText mono aggregateId" title={member.id}>
                {member.id}
              </div>
            </li>
          ))}
        </ul>
        {remaining > 0 ? (
          <button
            className="smallBtn"
            type="button"
            onClick={() => setLimit((current) => current + PAGE_SIZE)}
          >
            {`Show ${Math.min(PAGE_SIZE, remaining)} more (${remaining} left)`}
          </button>
        ) : null}
      </div>
    </div>
  );
}

function EndButton({
  end,
  id,
  node,
  onOpen,
}: {
  end: AggregateMemberEnd;
  id: string;
  node: GraphNode | undefined;
  onOpen: () => void;
}) {
  return (
    <button
      className="aggregateEndBtn"
      type="button"
      disabled={!node}
      title={node?.file ?? id}
      aria-label={`Go to ${end} ${node?.name ?? id}`}
      onClick={onOpen}
    >
      <span className="mono">{node?.name ?? id}</span>
      {node ? <span className="mutedText mono">{shortPath(node.file)}</span> : null}
    </button>
  );
}

function RelationButton({ rel, onSelect, onPreview, nodeById }: { rel: RelationRef; onSelect?: (id: string) => void; onPreview?: (id: string | null) => void; nodeById: Map<string, GraphNode> }) {
  const a = endpointText(rel.source, nodeById.get(rel.source)).name, b = endpointText(rel.target, nodeById.get(rel.target)).name;
  return (
    <button className="smallBtn relationRefBtn mono" type="button" disabled={!onSelect} data-relation-id={rel.id} onMouseEnter={() => onPreview?.(rel.id)} onMouseLeave={() => onPreview?.(null)} onFocus={() => onPreview?.(rel.id)} onBlur={() => onPreview?.(null)} onClick={() => onSelect?.(rel.id)} title={`${a} → ${b}`}>
      {`${rel.kind} ×${rel.count} · ${a} → ${b}`}
    </button>
  );
}

/** The recorded sites of one relation: JSX element starts (P18-E) or call / argument positions (COMP-S3), each opening the code there. More than 8 open on demand; `total` counts sites beyond the analysis cap. */
function MemberSites({ sites, total, jsx, onOpenSite, callbacks }: { sites: Array<JsxSite | EdgeSite>; total: number; jsx: boolean; onOpenSite?: (site: JsxSite | EdgeSite) => void; callbacks?: GraphEdge["callbackSites"] }) {
  const [all, setAll] = useState(false);
  if (!sites.length) return null;
  // Q4: a call written inside an anonymous callback names the call the callback is an argument of (read from the source; nothing about when or how often it runs)
  const inCallback = new Map((callbacks ?? []).map((c) => [`${c.line}:${c.column}`, c.chain]));
  const shown = all ? sites : sites.slice(0, 8);
  return (
    <div className="relationSites" data-sites={total}>
      {shown.map((site) => {
        const chain = inCallback.get(`${site.line}:${site.column}`);
        const key = `${site.file}:${site.line}:${site.column}`;
        return (
          <span key={key} className="relationSite">
          <button className="smallBtn mono" type="button" disabled={!onOpenSite} data-site={`${site.line}:${site.column}`} onClick={() => onOpenSite?.(site)} title={`${site.file}:${site.line}:${site.column}`}>
            {`${jsx ? "use at" : "at"} ${shortPath(site.file)}:${site.line}:${site.column}`}
          </button>
            {chain ? <span className="mutedText mono relationSiteVia" data-callback-site={`${site.line}:${site.column}`} title={chain.map((x) => `${x.via}(${x.callback})`).join(" > ")}>{`in ${chain.map((x) => `${x.via}(${x.callback})`).join(" > ")}`}</span> : null}
          </span>
        );
      })}
      {sites.length > 8 && !all ? <button className="smallBtn" type="button" data-sites-more onClick={() => setAll(true)}>{`Show all ${sites.length} sites`}</button> : null}
      {total > sites.length ? <span className="mutedText" data-sites-capped>{`+${total - sites.length} more not listed (${total} in all)`}</span> : null}
    </div>
  );
}

/**
 * The props written at the use sites of ONE relation of an aggregate, on demand (the aggregated relations are never merged into one value).
 * Collapsed by default; shown only when a use site has something to show (a written prop, a spread or children); one entry per use site, in source order.
 */
function MemberProps({ sites }: { sites: JsxSite[] | undefined }) {
  const [open, setOpen] = useState(false);
  if (!sites?.some((site) => site.props.length > 0 || site.spreads.length > 0 || site.children)) return null;
  return (
    <div className="memberProps">
      <button className="smallBtn" type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)}>Props</button>
      {open ? <JsxPropsList sites={sites} /> : null}
    </div>
  );
}
