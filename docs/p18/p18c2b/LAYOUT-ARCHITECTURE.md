# P18-C2B — Layout architecture (guarded relationship-aware orders)

## Scope

**Built:** P18-C2A2 Option A, "guarded C5-lite", as product code behind a **hidden** setting.

**The product default is unchanged.**
- With the setting unset, or `"original"`, the layout is the existing one with the same coordinates. This is tested:
  `computeCanvasLayout` without orders, with `null` orders or with empty orders gives identical boxes.
- The setting is not declared in `package.json`, so there is no Settings UI entry.

**Not added:**
- no runtime dependency;
- no ELK or fCoSE, no multiple algorithms or seeds at runtime;
- no routing, analyzer, contract, GT, scorer, relation, trace, runtime-debug or telemetry change.

## Modules

```text
src/shared/canvasLayout.ts      computeCanvasLayout(graph, files, folders, root, profile, orders?)   ← optional, last
                                  orders absent / null / empty / no profile → the product layout, same code path
                                computeCanvasLayoutWith(..., hooks)  (cardColumns, folderItems, tops hooks)
                                layoutHooksFor(LayoutOrders)          stored orders → hooks (unknown items appended in
                                                                      product order, missing ids skipped)
                                placeCardColumns(columns, sizeOf)     product pitch: card height + rowSlack, min row
                                type LayoutOrders = { version: 1, cards: {file → card ids per column},
                                                      folderItems: {folder → "file:<p>" / "folder:<p>" keys}, tops }

src/shared/relationOrder.ts     computeRelationOrders({graph, root, profile, mode, policy=G0, levels, inherit?})
                                  pure and deterministic (no randomness; the clock only feeds the timing report)
                                  1. budget check (≤ 1,200 relations and ≤ 900 cards) BEFORE any work
                                  2. relation units: uniform kind weights, log multiplicity, at card / folder-item / top
                                  3. member-aware card order: layered order over all relations of the file's cards
                                     (member rows included), split into the product's own column count
                                  4. folder items, tops: weighted barycenter + greedy swap (≤ 40 items), 4 passes with
                                     positional feedback, then one freezing pass
                                  5. local guard per file / folder / root (weighted Manhattan distance of the relations
                                     touching the container must not grow)
                                  6. global guard on Symbol, File and Folder with ONE order set:
                                     full → card orders only (B) → original (C0)
                                  inherit: sticky orders of an earlier state; no search, no local guard, the global
                                  guard still decides
src/shared/layoutQuality.ts     the guard's measure: headless P18-B anchors and port order, P18-C1 canonical routes,
                                  P18-C1 definitions (crossings, edges through unrelated cards / rows / headers, bends,
                                  length) and bounding box. guardGeometry = measureGeometry's numbers, faster (numeric
                                  grid keys, bounding-box test per segment pair, early exit per edge); equal on 7 lab
                                  graphs and in a unit test.
src/shared/geometryMetrics.ts   measureGeometry(..., { overlap: false }) option (skips only the overlap pass)

src/layout/layoutOrderService.ts extension host: one worker_threads Worker per job; a new request or a cancel TERMINATES
                                 the running thread (real cancellation, real parallelism: the extension host's event loop
                                 and the webview's frames are not blocked)
src/layout/orderWorker.ts        the worker: computeRelationOrders → a reply without relation id lists
src/panel/CodeGraphPanel.ts      hidden setting cogic.experimental.layoutOrder → "layoutOrder" message;
                                 computeLayoutOrders / cancelLayoutOrders → service; disposed with the panel

webview-ui/src/layoutOrderState.ts  useLayoutOrders: the state contract (below)
webview-ui/src/App.tsx              receives layoutOrder / layoutOrdersResult; sends jobs (debug event: sizes only)
webview-ui/src/components/CanvasPane.tsx  passes the state's orders to computeCanvasLayout; exposes the status in the
                                          profile-only debug snapshot (layoutOrders)
```

## The state contract (most important requirement)

**One order set per layout state.**
- The key is: mode + profile (aspect, revision) + workspace root + the display graph's node and relation ids.
- **Same key, same orders, no new search or guard.** Changing any of the following leaves the key unchanged:
  - Zoom, Semantic Zoom levels and Auto SZ;
  - Edge Focus, Multi-Focus, selection;
  - expand / collapse;
  - camera, Inspector and window resize.

**Levels cannot conflict.**
- The orders are computed once, on the Symbol state.
- The global guard checks the same orders on Symbol, File and Folder, and makes one decision for all levels.
- So a common parent group never has a different order at another level.
- A pass on one level is not taken as a pass on another: every checked level must pass.

**Nothing unverified is shown.**
- Until the worker's guarded result is in, the state shows the original layout.

**No sudden re-arrangement while exploring.**
- A result is applied only if the user has not touched the canvas since the request: pointer, wheel or key, anywhere
  in the canvas.
- Otherwise it is cached as *deferred*. The state stays on the original layout until an explicit Re-layout.

**Stale and cancelled requests.**
- Only the current request id is accepted.
- A new key cancels the pending request; the host terminates the thread.
- Counters: `requests`, `cancels`, `staleReplies` in the debug snapshot.

**Root / depth / filter changes.**
- A new state of the same session (same profile revision and mode) **inherits** the session's accepted orders.
- New items go after the known ones, in product order. Only the guard runs.
- Going back to an earlier state reuses its cache entry, which gives identical coordinates.

**Re-layout** (a new profile revision) starts a fresh session and search.

**Budget.**
- Above 1,200 relations or 900 cards, the state keeps the original layout with no request (reason "budget").
- The webview checks this before sending; the worker checks it again.

**Trace replay** keeps the product layout (orders off while trace is visible).

**Cache ownership**
- Entries are owned by the webview's CanvasPane instance (a ref Map). They die with the panel.
- The extension host keeps no layout state; it holds at most one running worker per panel.
- Results carry their request id and are applied only to the key that issued them.

## Invariants (tested: `src/test/p18c2bLayoutOrder.test.ts`; lab: `docs/p18/layout-lab`)

1. **Identity:** no, `null` or empty orders, or no profile → identical boxes.
2. **Determinism:** same input → same orders, decision and reply.
3. **The hierarchy is unchanged.** Parent, kind and card size of every box; member rows in declaration order; no
   overlap; no containment problem; the relation set is unchanged at every level.
4. **Stored orders never drop or invent a node.** New cards go to the last column in source order; new folder items
   go after the known ones.
5. **Guard measure:** `guardGeometry` equals `measureGeometry` on crossings, through-node edges, bends and length.
6. **The global guard:** a decision is never worse than C0 in crossings or through-node edges on any checked level.
7. **Equality with the C2A2 lab:** the product module gives the same boxes as the lab C5-lite (after the local
   guard) on 6 graphs: 0 differing boxes out of 15 / 35 / 42 / 205 / 252 / 363.

## Contract for P18-C3 (obstacle-aware routing)

**What C3 can rely on:**
- Every box keeps its id, parent, kind and size; positions change only by container order.
- Routing gets the same boxes, rows and headers whatever the mode.
- The relation set and the projection are unchanged.
- The orders never depend on routes.
- The guard measures the C1 canonical routes. If C3 changes the routes, the guard's measure must use C3's routes too:
  `layoutQuality.drawnRoutes` is the single place to change.

**Limits**
- The guard measure is a headless reproduction of the P18-B / C1 rules. The live webview's numbers differ in absolute
  terms (see LIVE-BENCHMARK); the guard compares two layouts of the same state with the same measure.
- Bends and area are not guarded under G0, the product policy.
