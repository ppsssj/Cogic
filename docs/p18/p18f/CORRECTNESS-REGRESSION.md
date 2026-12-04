# Correctness and regression evidence

The product candidate has the same production source files as P18-E `bfd60cc`; P18-F1 changes to those files remove the flagged experiments. This identity is stronger evidence of unchanged source behavior, but is not a substitute for executing every requested live workflow.

S4 demo fit/zoom H1/H3 passed, H4 passed after swap and both group state changes, and H2 retained the B0 boundary misses: File fit 0.9875, Folder zoom 0.9787. The seven-fixture FINAL results used C3 and therefore cannot establish S4 H2 parity across every fixture. C3 is excluded.

Product `npm test` passed 363, package build ran strict TypeScript/Vite and lint, and the new VSIX passed its packaging dependency verification. Product WebGL demo ran 12 checks, including hover, click, relation detail, selection, focus escape and graph regeneration, with no failures or skipped checks (`raw/out-f1-product-live-demo.json`). React Flow E2E covered JSON/SVG/JPG export and trace steps; the aggregate-inspector, focus-context and trace-exit failures match earlier P18-E comparison failures and are not counted as passes.

Full live source navigation, Runtime Debug, filter or regeneration during an index slice, focus/multi-focus during that slice, renderer fallback/recovery with selection, long mixed-operation disposal, and per-frame independent anchor/pixel validation were not re-executed on the final VSIX. The production-source identity supports comparison to P18-E but does not turn these unrun scenarios into passes.
