// P17-G.1d: diagnostic badge icons, shared by the WebGL painter and the React Flow cards.
// Lucide icons (https://lucide.dev), ISC License, Copyright (c) Lucide Contributors: circle-x (error) and
// triangle-alert (warning), path data as in lucide-react on its 24-unit grid (the circle written as a path).
import type { SymbolIcon } from "./symbolIconSets";

export type DiagKind = "error" | "warning";

export const DIAG_ICONS: Record<DiagKind, SymbolIcon> = {
  error: {
    viewBox: [0, 0, 24, 24],
    parts: [
      { d: "M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0Z", mode: "stroke" },
      { d: "m15 9-6 6", mode: "stroke" },
      { d: "m9 9 6 6", mode: "stroke" },
    ],
  },
  warning: {
    viewBox: [0, 0, 24, 24],
    parts: [
      { d: "m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3", mode: "stroke" },
      { d: "M12 9v4", mode: "stroke" },
      { d: "M12 17h.01", mode: "stroke" },
    ],
  },
};

/** Icon square and the gap before the count, in CSS px (webgl.css .cgDiagIcon uses the same values). */
export const DIAG_ICON_PX = 10;
export const DIAG_ICON_GAP = 3;
/** Lucide's stroke weight (2 on its 24-unit grid). */
export const DIAG_ICON_STROKE = 2;
