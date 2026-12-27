# COMP-S3 call-site preservation (post-study result)

This is a NEW post-study record. The frozen research results (COMP-S3 main run: VS Code 19/19, Cogic 16/19; ACC-02 v0.3 run 1) are not modified; the raw files stay where they are.

## The miss, as the frozen record defines it
`FSE-comp03/comparison-study/comp-s3/main/MAIN-REPORT.md` (Hono `cd50668`, `helper/cookie/index.ts`): 19 facts = 3 relations + 15 argument correspondences + 1 transformation. VS Code 19/19; Cogic 16/19 tool-only.
The three not recovered by the tool were the **`value <- value` correspondences of the three `serialize(...)` calls in `generateCookie`** (S2 secure, S3 host, S4 default). Cause: one `dataflow` edge (hint `arg#1`) stands for all three calls, and the Relation detail said "Where it happens: not recorded".

## Change (minimal, optional metadata)
- `GraphEdge.sites?: EdgeSite[]` (`{file, line, column}`, 1-based) and `siteCount?` (set only when more were found than listed; `EDGE_SITE_CAP` = 50). Edge ids, kinds, endpoints, labels and the node set are not touched: a site never creates or splits an edge.
- Analyzer (`analyze.ts`): `addEdge(..., site?)` records the position of the *called name* (calls, constructs) or of the *argument expression* (dataflow, apply tuple); distinct positions only; written once, sorted by (file, line, column), before the graph is returned. References, updates and JSX use sites (`edge.jsx.sites`) are unchanged. No analysis algorithm changed.
- `mergeGraphPayload` unions the sites of the same relation analysed twice (same order and cap).
- Inspector (`AggregatePanel`): the existing site list now shows call sites (`at file:line:col`), more than 8 open on demand, the real count is shown when capped; each button opens the source at exactly that line and column (existing `openRelationSite`).
- Graph Data export: `sites` (workspace-relative files) and `siteCount` are exported as optional fields on edges; the schema id is unchanged (additive; older consumers ignore them).
- Cache: the analysis result cache is in-memory per panel session (not persisted), so no old cache can lack sites; nothing to version.

## Results (all measured on this PC)
| Check | Result |
|---|---|
| Unit tests (`callSites.test.ts`, 8) | single call; three calls; two calls on one line; cap 50 + `siteCount`; ids independent of the number of calls; determinism; constructs; merge. All pass; `exportSnapshot` site test passes; VS Code host suite 663 passing |
| Relation set before/after (v0.3.0 analyzer vs this build, `compare.cjs`) | demo 42/42, Hono cookie 64/64, Hono hono-base 166/166 edges: no edge only in one build, 0 field differences other than `sites`, same edge order, nodes identical |
| The COMP-S3 case on Hono `cd50668` | `generateCookie -> serialize`: calls sites 85:14, 87:14, 94:14; `value <- value` sites **85:44, 87:42, 94:30** (the three calls VS Code shows); also `secret <- secret`, `cookie <- cookie`, ... per call |
| Inspector + source jump (Playwright-Electron, WebGL D2, Hono depth 2) | the relation detail lists 85:44, 87:42, 94:30; each opens `index.ts` at Ln 85 Col 44 / Ln 87 Col 42 / Ln 94 Col 30 (status bar values read in run s5-4; the automated S2 check was corrected afterwards and a later full run hung in the tab switch, so S2 was not re-run as an automated PASS) |
| Graph Data export (same Hono run, s5-7) | the three sites with workspace-relative `src/helper/cookie/index.ts` and 1-based positions; no absolute local path in the file |
| ACC-02 (12 fixtures, 40 planned relations; same analyzer call and scorer v0.3 as the frozen run, `acc02-score/run.mjs`, new output folder) | v0.3.0 analyzer 12/12 exact, recall 1.0; this build 12/12 exact, recall 1.0; edge sets identical in all 12 cases; 40 edges carry sites |
| Cache on/off, cold/warm (Hono cookie, 189 files) | off twice, cold, warm, warm again: identical edges and sites; analysis 955 ms off, 506 cold, 123 warm |
| Payload | graph JSON +15-18 % (the repeated absolute file path per site is most of it); cold analysis time unchanged (v0.3.0 707/987/1066 ms vs 675/918/1004 ms on the three jobs) |

## What this does not claim
- The frozen 16/19 is not re-scored or overwritten. A new COMP-S3 run with human-style evaluation was not done; what is shown is that the information the study found missing is now present in the tool and reachable (Inspector, source jump, export).
- References and updates keep no sites (not part of the call-site family).
- The HTML report does not list sites (JSON does).
