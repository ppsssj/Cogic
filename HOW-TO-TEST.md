# P18-H review

Install `cogic-p18h-review.vsix` in VS Code using **Extensions: Install from VSIX**, open a TypeScript project and run **Cogic: Open Editor Panel**. Auto currently uses the existing Fixed policy; this review package does not claim an adopted adaptive default.

Open VS Code Settings and search for **Cogic Semantic Zoom Policy**. Choose **adaptive** for A1 or **fixed** for B0; move the zoom after changing the setting to apply the selected policy. Fixed is the default. The setting and live switch have not yet been verified in P18-H.

Compare the same graph, viewport and camera path in each policy, including fit, local exploration, threshold jitter, focus, collapse, filter and renderer fallback. E2E runs require the existing 2,250 MiB start preflight; do not bypass it. No P18-H live E2E or before/after screenshots have yet been completed.
