# P18-E — visual verification

**Screenshots:** `Desktop/Cogic-Edge-System/P18-E/screenshots/`. The live harness took them in the review profile with
the built VSIX, in a maximized window, with Fit, at the same canvas size.

## P18-D follow-up (before = the P18-D review set, after = this branch)

| item | before | after | same camera? |
|---|---|---|---|
| A: badge in the `orders` card (demo-d2 Folder, canonical, 3 wheel steps in) | `before/A-…` | `after/A-…` | **yes**: same harness, view, zoom steps and canvas |
| B: dim Focus dataflow badges (vite File, `config.ts` focused) | `before/B-…` | `after/B-…` | **yes**: the same Focus camera |
| C: overview density (fit view, canonical) | `before/C-*-file-canonical-fit` | `after/C-*-canonical-fit` (all levels) | yes for File; the before set has File only (P18-D took fit shots per level and routing; the overview rule did not exist) |
| C3: Focus at overview zoom | — | `after/vite-focus-overview`, `after/demo-d2-focus-overview` | — |

**Reading the C screenshots.**
- At the fit view the overview shows cards, groups and lines with no badges. Before, there were dozens of 1–5 px badges.
- The same graphs zoomed past 0.6 draw exactly the badges they drew before. This is measured, not only seen:
  P18D-VISUAL-FOLLOWUP.md, C2.

## P18-E interaction (`screenshots/interaction/`)

| file | what it shows |
|---|---|
| `*/hover.png` | the hover outline and the one-line tooltip on demo, hono, vite and synthetic-650. On vite and s650 at fit zoom the badge of that edge is hidden by the overview rule; the tooltip still reads it. |
| `*/click-detail.png` | the relation detail after a line click: `AGGREGATED RELATIONS` or `RELATION`, direction, "Between these ends", the members with the dataflow mapping, the "where it happens" note |
| `*/focus-edge-detail.png`, `*/focus-toggle.png` | a relation selected while an Edge Focus is active (the Focus stays); then the member Focus toggle added to the Focus |
| `source-nav/*` | the JSX fixture. The `calls` relation App → Button lists its two use sites; each opens App.tsx at that line; the target button opens Button.tsx at the declaration |

## Renderer and theme notes

- **The React Flow fallback** was checked by the E2E suites (BENCHMARK-RESULTS.md), not by screenshots. Its hover is
  a CSS stroke change plus the same tooltip.
- **The light theme was not captured.** The new UI uses the existing theme variables: `--fg`, `--surfaceCanvas`,
  `--accent`, the panel classes.
