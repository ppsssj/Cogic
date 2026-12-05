# P18-H review

Install `cogic-p18h-review.vsix` in VS Code using **Extensions: Install from VSIX**, open a TypeScript project and run **Cogic: Open Editor Panel**. Auto currently uses the existing Fixed policy; this review package does not claim an adopted adaptive default.

Open VS Code Settings and search for **Cogic Semantic Zoom Policy**. Choose **adaptive** for A1 or **fixed** for B0; move the zoom after changing the setting to apply the selected policy. Fixed is the default. The live harness verified switching by writing the VS Code settings file; the Settings UI itself was not exercised.

Compare the same graph, viewport and camera path in each policy, including fit, local exploration, threshold jitter, focus, collapse, filter and renderer fallback. The existing screenshots and the exact scope and failures of the live tests are in `docs/p18/p18h/REPORT.md`. The user permitted the P18-H live continuation to start below the previous 2,250 MiB preflight; the run-time memory guard remained active.
