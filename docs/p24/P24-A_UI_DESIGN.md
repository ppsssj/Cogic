# P24-A Export Inspector UI design (§4)

**MOCKUP, not product.** Text wireframes with placeholder values; no analysis data is real.

## Entry / exit
- Toolbar "Export" button opens the Export Inspector (replaces the dropdown **only after P24-B approval**; the dropdown stays until then).
- It is a third Inspector mode beside Graph Debugger and Architecture Health: same `<aside className="inspector inspector--{placement}">`, same header actions (Hide Inspector, Settings, Exit), same placement/width rules and F1 resize preservation. No new UI system.
- Exit ("X") restores the previous content (Inspector node view, Graph Debugger, or Architecture Health). Their React state lives in `App.tsx` and is not unmounted by mode switching in the existing pattern (`architectureMode`, `graphDebuggerMode` booleans), so no state is cleared; verification item for P24-C.
- **Lifecycle:** opening/closing it never starts, cancels or alters Runtime Observation or Architecture settings; it only *reads* them when building a snapshot. Conflict to design for: Graph Debugger and Architecture Health are exclusive modes today (`toggleArchitectureInspector`); Export must be openable *from* either and return to it, so it is a **transient overlay mode** with a `returnTo` field rather than a third exclusive mode. Needs approval (D3).

## Layout (wide, sidebar-width ≈ 320 px; narrow = same, single column)
```
┌ Export                          [⚙][–][×] ┐
│ SCOPE  Current graph · Symbol level · 49   │
│        nodes · 183 relations   (read-only) │
│ OUTPUT ( ) Graph Snapshot   ( ) Report     │
│        ( ) Graph Data                      │
│ FORMAT  [SVG ▾]  (Snapshot)  /  [HTML]     │
│ INCLUDE [x] Legend  [x] Analysis summary   │
│         [x] Provenance  [ ] Source text    │
│         [ ] Runtime variable values        │
│ SUMMARY  Mode: Static · 3 representative   │
│   paths (limited) · Commit abc1234 (local- │
│   only) · 12 files have no source link     │
│ NOTICE  Private repo? recipients need acc… │
│ [ Cancel ]                  [ Save… ]      │
│ ▓▓▓▓░░ Building snapshot… 62 %   [Stop]    │
└────────────────────────────────────────────┘
```
- Targets/scope: the *current graph state* (not viewport). Mode-specific rows appear only when relevant (Static: endpoints + path limit note; Runtime: session id + "observation snapshot"; Compare: classification counts; Architecture: level + scope kind).
- Preview/summary: a text summary, no live preview (cost; a thumbnail is optional later).
- Save → host `showSaveDialog`; Cancel aborts build; progress phases: snapshot → serialise → save. Errors: inline red message + Retry, Inspector stays open, no canvas change.
- States: *analysis loading* (Save disabled, reason shown), *graph changed during build* (cancelled with message), *host save cancelled* (back to idle, not an error).
- Themes: uses existing Inspector CSS tokens (light/dark). Narrow: the Inspector already forces bottom placement in narrow containers; controls wrap in one column (F6 CSS rules apply; no fixed min-widths).
- Accessibility: radio groups with labels, `aria-live` progress, focus returns to the Export button on exit.

## Output examples
- `experiments/p24a/` produces Analysis Report samples (`fixture-real.html` from the real analyzer; synthetic samples labelled "EXAMPLE DATA" in the page). They are generated into a scratch folder, not committed as product assets.
- Graph Snapshot SVG and Graph Data JSON examples: the JSON is the `snapshotFrom()` output embedded in the HTML (`<script type="application/json" id="data">`); a standalone `.json` is the same object.
