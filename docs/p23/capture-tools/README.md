# P23-C capture tools (documentation media)

How the README GIFs and screenshots were recorded. Kept for repeatability; they are not part of the extension
(`docs/**` is excluded from the VSIX) and contain machine-specific paths (the VS Code install, the scratch workspace,
ffmpeg) that must be adapted.

Pipeline: an isolated VS Code Extension Development Host (`launch.ps1`, maximised, CDP port 9334, `COGIC_E2E_OBSERVABILITY=1`)
is driven with real input through Playwright over CDP (`cap.mjs`, `show.mjs`: smooth pointer moves, clicks, drags, wheel).
`stage.mjs` arranges the window (one source editor on the left, Cogic wide on the right, no sidebar or panel).
The screen is recorded in real time with ffmpeg `gdigrab` at 30 fps (`record()` in `cap.mjs`, OS cursor hidden); because
CDP input does not move the OS cursor, `render2.py` draws the pointer and click rings from the commanded pointer track
and encodes a 24 fps GIF (`mkgif.sh` cuts a segment of the rendered video).

Scenario scripts: `hero-full.mjs` (main demo; Semantic Zoom and Multi-Focus are cut from the same recording),
`static-new.mjs`, `runtime-prep-new.mjs` + `runtime-new.mjs` (real Node debug session; the Compare GIF is cut from the
same recording), `arch-new.mjs`, `shots-hero.mjs` / `pf.mjs` / `shots2.mjs` / `shots3.mjs` (screenshots).
The demo code is `docs/demo-workspace` (`src/debug/compareDemo.ts` for Static, Runtime and Compare).
