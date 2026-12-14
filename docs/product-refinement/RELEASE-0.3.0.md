# Cogic 0.3.0

A stabilization release and the research baseline version. No new features, settings or export schema changes.

**Important (Windows):** 0.2.0 could mark uncommitted, unsaved or reverted files as `verified` in exports. Do not rely on a
`verified` state in an export made with 0.2.0; re-export with 0.3.0.

Also fixed: stale analysis cache, `@types` resolution, work left running after the panel closes, stale debugger stops in
Runtime, and a blank canvas / Fit Graph level flicker in the React Flow renderer. Details: [CHANGELOG](https://github.com/ppsssj/Cogic/blob/v0.3.0/CHANGELOG.md).

Verified on Windows 11 with VS Code 1.149.0. Other platforms were not verified for this release.

Marketplace: https://marketplace.visualstudio.com/items?itemName=ppsssj.cogic
