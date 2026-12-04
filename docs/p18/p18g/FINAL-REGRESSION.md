# Final regression checkpoint

The newly built P18-G review VSIX passed `vscode:prepublish` lint, strict webview TypeScript/Vite build, extension TypeScript compilation and VSIX dependency verification. Its 202 archive entries have identical uncompressed hashes to the F1 product VSIX; ZIP SHA-256 is recorded in HANDOFF.

New focused E2E changes have not run: free memory stayed below the existing preflight and the waiting wrapper was stopped. F1 ran 363 unit tests and its six React Flow E2E suites with three known failing assertions; these are inherited evidence, not P18-G passes. Final P18-G unit tests, full E2E, WebGL and React Flow live workflows, trace, Runtime Debug, source navigation, export, settings persistence, fallback/recovery and light/dark theme verification have not yet all been completed. See HANDOFF for the current execution state. No assertion is being skipped or a memory preflight bypassed.
