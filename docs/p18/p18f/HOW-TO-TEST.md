# P18-F1 review

The product review package is `cogic-p18f1-product.vsix` (SHA-256 `3431cf2477d27faa974cc6f9f0836d6f21d636f90248cb8783ce5ddd13229992`). It contains P18-E production behavior: no P18-F experimental optimization was adopted. It is distinct from `cogic-p18f1-audit.vsix` and the old experiment VSIX.

Use a separate VS Code profile and extension directory for review. Install the package with VS Code's **Extensions: Install from VSIX** command, open a TypeScript/JavaScript workspace, then run **Cogic: Open Editor Panel** and Generate. Exercise Symbol/File transitions, hover a visible edge, select it, inspect the relation, and try canonical/refined routes and export. Expect the existing P18-E H2 boundary misses documented in this folder; there is no widened ambiguity threshold.

`REPORT.md` gives the outcome; `SELECTIVE-ADOPTION-RESULTS.md` gives each candidate's decision. `raw/` contains measurements and `HANDOFF.md` lists remaining verification limits. The earlier TypeORM and Hono holdouts were used for the rejected FINAL combination and are not independent proof of a new product optimization.
