# P18-C2B pre-registration (written 2026-12-03T13:30:40+09:00, before any guard run on the holdout)

- Holdout: excalidraw-scene (excalidraw packages/element, src/Scene.ts, depth 2; 292 nodes, 626 relations).
  Only its C0 measure timing was run before this note (c2b-prof: C0 crossings 26,618); no order or guard result seen.
- Product policy: **G0** (hard constraints, relation set, crossings <= C0, through-node edges <= C0), levels Symbol,
  File and Folder checked with one shared order set; fallback full -> cards (B) -> original (C0).
- G1 is reported on the holdout too, for comparison only.
- Budget: ORDER_BUDGET = { maxRelations: 1200, maxCards: 900 }, checked before any ordering work.
- Profile for all lab runs: aspect 1.6, revision 1.
- Nothing above is changed after the holdout run.
