/**
 * P18-C2B: the webview side of guarded relation orders (src/shared/relationOrder.ts).
 *
 * Contract (what keeps exploration stable):
 *   - One order set per layout STATE: key = mode + profile (aspect, revision) + root + the display graph's ids. Level
 *     changes (Semantic Zoom, Auto SZ), Edge Focus, Multi-Focus, expand / collapse, selection, camera, Inspector and
 *     window resize do not change the key, so they reuse the same orders: no new search, no new guard, no new layout
 *     rule. Every level packs with the same orders (one guard decision covers Symbol, File and Folder).
 *   - The search runs in an extension-host worker thread (never on the frame path). Until its guarded result is in,
 *     the state shows the original layout; nothing unverified is shown.
 *   - A result is applied only if it is for the current request and the user has not interacted with the canvas since
 *     the request was sent; otherwise it is kept as "deferred" (no sudden re-arrangement while exploring) and the
 *     state stays on the original layout until an explicit Re-layout.
 *   - A new state of the same session (root, depth or filter change) does not search again: it inherits the session's
 *     accepted orders (new items after the known ones, in product order) and only re-runs the guard on that state.
 *   - Re-layout (a new profile revision) starts a fresh search.
 *   - Graphs above the budget (relations / cards) keep the original layout without any request.
 */
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import type { GraphPayload } from "../../src/shared/protocol";
import type { LayoutOrders, LayoutProfile } from "../../src/shared/canvasLayout";
import { ORDER_BUDGET, type LayoutOrderMode, type LayoutOrdersReply, type OrderDecision } from "../../src/shared/relationOrder";

export type LayoutOrderJob = { requestId: string; graph: GraphPayload; root: string | null; profile: LayoutProfile; mode: LayoutOrderMode; inherit: LayoutOrders | null };
export type LayoutOrderReply = { requestId: string; result: LayoutOrdersReply | null; error: string | null; workerMs: number };

type Entry = {
  key: string;
  decision: OrderDecision;
  orders: LayoutOrders | null;
  reason: string;
  deferred: boolean;
  inherited: boolean;
  reply: LayoutOrdersReply | null;
  requestedAt: number;
  roundTripMs: number | null;
  workerMs: number | null;
};

export type LayoutOrderStatus = {
  mode: LayoutOrderMode;
  key: string | null;
  state: "off" | "pending" | "applied" | "deferred" | "budget" | "error";
  decision: OrderDecision | null;
  reason: string | null;
  inherited: boolean;
  roundTripMs: number | null;
  workerMs: number | null;
  requests: number;
  staleReplies: number;
  cancels: number;
  failures: LayoutOrdersReply["failures"];
  timings: Record<string, number>;
  quality: LayoutOrdersReply["quality"] | null;
};

function hashIds(ids: string[]) {
  let h = 2166136261;
  for (const id of ids) {
    for (let i = 0; i < id.length; i++) {h = Math.imul(h ^ id.charCodeAt(i), 16777619);}
    h = Math.imul(h ^ 124, 16777619);
  }
  return (h >>> 0).toString(36);
}

export function graphLayoutSignature(graph: GraphPayload | undefined | null): string {
  if (!graph) {return "none";}
  return `${graph.nodes.length}.${graph.edges.length}.${hashIds(graph.nodes.map((n) => n.id).sort())}.${hashIds(graph.edges.map((e) => e.id).sort())}`;
}

function topLevelCards(graph: GraphPayload) {
  const ids = new Set(graph.nodes.map((n) => n.id));
  return graph.nodes.filter((n) => n.kind !== "file" && !(n.parentId && ids.has(n.parentId))).length;
}

export function useLayoutOrders(opts: {
  mode: LayoutOrderMode;
  graph: GraphPayload | undefined | null;
  root: string | null | undefined;
  profile: LayoutProfile | null;
  /** trace replay and other states where the layout must stay the product's */
  disabled: boolean;
  reply: LayoutOrderReply | null;
  request: (job: LayoutOrderJob) => void;
  cancel: (requestId: string) => void;
  /** increases on every user interaction with the canvas (pointer, wheel, key) */
  interactions: MutableRefObject<number>;
}): { orders: LayoutOrders | null; status: LayoutOrderStatus } {
  const { mode, graph, root, profile, disabled, reply, request, cancel, interactions } = opts;
  const signature = useMemo(() => graphLayoutSignature(graph), [graph]);
  const key = !disabled && mode !== "original" && graph && profile ? `${mode}|${profile.revision}|${profile.aspect}|${root ?? ""}|${signature}` : null;
  const cache = useRef(new Map<string, Entry>());
  const pending = useRef<{ requestId: string; key: string; interactions: number; inherited: boolean; at: number } | null>(null);
  const session = useRef<{ revision: number; mode: LayoutOrderMode; orders: LayoutOrders } | null>(null);
  const counters = useRef({ requests: 0, staleReplies: 0, cancels: 0, seq: 0 });
  const [version, setVersion] = useState(0);

  // a new key: cached → use it; over budget → original at once; else request (inheriting the session's orders)
  useEffect(() => {
    if (!key || !graph || !profile) {
      if (pending.current) { cancel(pending.current.requestId); counters.current.cancels++; pending.current = null; }
      return;
    }
    if (cache.current.has(key)) {return;}
    if (pending.current?.key === key) {return;}
    if (pending.current) { cancel(pending.current.requestId); counters.current.cancels++; pending.current = null; }
    const now = performance.now();
    if (graph.edges.length > ORDER_BUDGET.maxRelations || topLevelCards(graph) > ORDER_BUDGET.maxCards) {
      cache.current.set(key, { key, decision: "original", orders: null, reason: "budget", deferred: false, inherited: false, reply: null, requestedAt: now, roundTripMs: 0, workerMs: null });
      setVersion((v) => v + 1);
      return;
    }
    const s = session.current;
    const inherit = s && s.revision === profile.revision && s.mode === mode ? s.orders : null;
    const requestId = `layout-order-${++counters.current.seq}`;
    pending.current = { requestId, key, interactions: interactions.current, inherited: Boolean(inherit), at: now };
    counters.current.requests++;
    request({ requestId, graph, root: root ?? null, profile, mode, inherit });
    setVersion((v) => v + 1);
  }, [cancel, graph, interactions, key, mode, profile, request, root]);

  // a reply: only the current request's; applied if the user has not interacted since the request
  const handled = useRef<LayoutOrderReply | null>(null);
  useEffect(() => {
    if (!reply || reply === handled.current) {return;}
    handled.current = reply;
    const p = pending.current;
    if (!p || p.requestId !== reply.requestId) { counters.current.staleReplies++; setVersion((v) => v + 1); return; }
    pending.current = null;
    const r = reply.result;
    const deferred = interactions.current !== p.interactions;
    const entry: Entry = {
      key: p.key,
      decision: r?.decision ?? "original",
      orders: r && !deferred ? r.orders : null,
      reason: reply.error ? `error: ${reply.error}` : deferred ? "deferred (user interacted)" : r?.reason ?? "none",
      deferred,
      inherited: p.inherited,
      reply: r,
      requestedAt: p.at,
      roundTripMs: performance.now() - p.at,
      workerMs: reply.workerMs,
    };
    cache.current.set(p.key, entry);
    if (entry.orders && profile) {session.current = { revision: profile.revision, mode, orders: entry.orders };}
    setVersion((v) => v + 1);
  }, [interactions, mode, profile, reply]);

  // a new profile revision (Re-layout) or mode starts a fresh session
  useEffect(() => {
    if (session.current && profile && (session.current.revision !== profile.revision || session.current.mode !== mode)) {session.current = null;}
  }, [mode, profile]);

  const entry = key ? cache.current.get(key) ?? null : null;
  const orders = entry?.orders ?? null;
  const status: LayoutOrderStatus = useMemo(() => ({
    mode,
    key,
    state: !key ? "off" : !entry ? "pending" : entry.reason === "budget" ? "budget" : entry.reason.startsWith("error") ? "error" : entry.deferred ? "deferred" : "applied",
    decision: entry?.decision ?? null,
    reason: entry?.reason ?? null,
    inherited: entry?.inherited ?? false,
    roundTripMs: entry?.roundTripMs ?? null,
    workerMs: entry?.workerMs ?? null,
    requests: counters.current.requests,
    staleReplies: counters.current.staleReplies,
    cancels: counters.current.cancels,
    failures: entry?.reply?.failures ?? [],
    timings: entry?.reply?.timings ?? {},
    quality: entry?.reply?.quality ?? null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [entry, key, mode, version]);
  return { orders, status };
}
