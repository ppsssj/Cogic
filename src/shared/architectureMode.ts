/** Entering Architecture opens the Inspector; exiting preserves its current open state. */
export function toggleArchitectureInspector(active: boolean, inspectorOpen: boolean) {
  return { active: !active, inspectorOpen: !active || inspectorOpen };
}
