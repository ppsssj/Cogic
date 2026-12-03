# P18-C2B — Live stability (isolated VS Code profile)

**Graph:** demo-d2 (`docs/demo-workspace`, `src/app/checkout.ts`, depth 2), mode `guarded`. It is the only live graph
where the guard accepted a change (decision B), so order retention could actually be tested. On the others the
decision was "original", and the layout is the product layout by construction.

**Harness:** `docs/p18/tools/c2b-stability.mjs`, plus `c2b-multifocus.mjs` and `c2b-race.mjs`.
**Raw data:** `raw/live/stability-demo-d2.json`.

**What each step records**
- the layout-order state: key, request count, cancels, stale replies, inherited flag, decision;
- the Symbol-level box positions against the reference taken right after the guarded result was applied;
- the camera, the selection, overlaps and containment problems.

## Results

| step | requests (ref 1) | key | Symbol boxes vs reference | notes |
|---|---|---|---|---|
| guarded result applied (reference) | 1 | K | — | worker round trip 224 ms, overlaps 0, containment 0 |
| Symbol → File → Folder → Symbol → Detail → Symbol, × 2 | 1 | K | **0 of 13 moved** (mean 0, max 0) | no new search or guard per level |
| Auto Semantic Zoom: 8 wheel steps out, 16 in | 1 | K | 0 moved after returning to Symbol | zoom 0.1 → 2.2 |
| Edge Focus (click one card) | 1 | K | 0 moved | selection 1 |
| **Multi-Focus: two cards** (click, Fit, Ctrl+click) | 1 | K | 0 moved | **asserted: selection = both ids** (`c2b-multifocus.mjs`: `twoSelected: true`) |
| Inspector shown / hidden (canvas resize) | 1 | K | 0 moved | no re-layout |
| depth 2 → 1 | 2 | K′ (new graph) | 2 of 12 common boxes moved (new graph) | **inherited** orders, guard only: decision original for that state |
| depth 1 → 2 | 2 | **K** | **0 moved** | cached state, identical coordinates |
| root `checkout.ts` → `cart.ts` (Cogic file picker) | 3 | K″ | (other graph) | inherited, guard → original |
| root back to `checkout.ts` | 3 | **K** | **0 moved** | cached state |
| explicit Re-layout (profile revision 2) | 4 | new | 0 moved (same decision on this graph) | fresh search |
| Re-layout, then an immediate wheel on the canvas | 5 | new | 0 moved | **deferred**: the result arrived after the user's input, so it was not applied |
| two Re-layouts 40 ms apart | 6 → 8 | latest revision | — | cancels +1, stale replies +1, the latest revision applied |
| two Re-layouts 5 ms apart | 8 → 10 | latest revision | — | cancels +1, the latest revision applied (the first worker was terminated before replying) |

The early mode-race step (cards / guarded switched 4× in 180 ms through settings.json) is not evidence: VS Code
coalesced the configuration changes into one event. The Re-layout race above replaces it.

## Reading

1. **Same state, same layout.** Semantic Zoom, Auto SZ, Edge Focus, Multi-Focus, selection, Inspector resize and
   repeated level round trips never started a search and never moved a box.
2. **Levels do not conflict.** One order set and one decision cover Symbol, File and Folder. The level round trips
   return exactly.
3. **Root and depth.** A new state inherits the session's orders and the guard re-checks them. Here the guard rejected
   them on both new states, so the original layout was shown. Returning to the first state reuses its cache:
   identical coordinates.
4. **No sudden re-arrangement.** A result that arrives after user input is deferred.
5. **Stale and cancelled requests** are handled: a terminated worker, or a dropped reply.
6. **Camera.** P17-E's anchor is unchanged code. Positions did not move in any step, so there was nothing for the
   anchor to compensate. Applying a changed order to a live state was not observed here, because the decision did not
   move any box in the default view.

## Limits

- **Measured on one live graph** (demo-d2), because the guard accepted nothing elsewhere in the live runs.
- The **"collapse one file → expand it again" step was not executed.** The canvas keyboard controls fill only on focus,
  and the script did not focus them first.
  - Expanding every group was exercised in the expanded comparison (LIVE-BENCHMARK): B moved 2 cards (overlaps were not read in that run).
  - **A collapse → expand round trip under guarded orders is not verified live.** In code, collapse does not change
    the key or the orders (unit-tested packing).
- **Webview reload:** switching away from the Cogic editor tab recreates the webview (no retained context). The
  in-memory order cache is lost; on return the same deterministic request runs again with the same result.
- **Memory stability over long sessions** was not measured here (see REPORT, unverified).
