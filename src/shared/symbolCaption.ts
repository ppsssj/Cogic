/**
 * P17-C.1: a code card's secondary line, "function - index.ts:27", is drawn by WebGL as a caption above the name:
 * the kind (caption style, symbol colour) and the location (quiet), joined by a separator. The subtitle text itself
 * is unchanged (React Flow, the Inspector and exports still show it as before).
 */
export type SymbolCaption = { kind: string; location: string };

const SEPARATOR = " - ";

export function splitSymbolCaption(subtitle: string): SymbolCaption {
  const at = subtitle.indexOf(SEPARATOR);
  if (at <= 0) {return { kind: "", location: subtitle };}
  return { kind: subtitle.slice(0, at), location: subtitle.slice(at + SEPARATOR.length) };
}

/** The separator WebGL draws between kind and location. */
export const CAPTION_SEPARATOR = " · ";
