// Dashed strokes on very long edges are expensive to rasterize when zoomed out.
// Zoom 0.1 is the measured case (P12-E9); 0.2 is a conservative policy value, not a tuned optimum.
export const LOW_DETAIL_ENTER_ZOOM = 0.2;
export const LOW_DETAIL_EXIT_ZOOM = 0.25;

/** Hysteresis keeps the mode from flipping while the zoom hovers around one threshold. */
export function nextLowDetailEdges(current: boolean, zoom: number): boolean {
  return current ? zoom < LOW_DETAIL_EXIT_ZOOM : zoom <= LOW_DETAIL_ENTER_ZOOM;
}

/**
 * The current low-detail mode and its hysteresis, kept outside the DOM class so that pausing the
 * class (export draws the original strokes) does not reset it. One per canvas mount.
 */
export function createLowDetailMode(initial = false) {
  let low = initial;
  return {
    get low() {
      return low;
    },
    /** Applies a zoom; returns the new mode when it changes, otherwise null. */
    update(zoom: number): boolean | null {
      const next = nextLowDetailEdges(low, zoom);
      if (next === low) {
        return null;
      }
      low = next;
      return next;
    },
  };
}

/**
 * P18-E follow-up (P18D-VISUAL-FOLLOWUP.md §2, D2): below the legibility zoom an aggregate badge is not drawn unless it
 * is selected or related to the active Focus. Badge text is 10 px at zoom 1; below 6 px on screen it cannot be read,
 * so badges there add weight without information (the relation stays drawn; zoom in, Focus or the Inspector show it).
 * Policy values with a stated reason, not tuned: shown again at zoom ≥ 0.6, hidden below 0.55 (hysteresis).
 * WebGL only: React Flow badges keep at least their screen size (max(1, 1/zoom)), so they stay legible at every zoom
 * and the reason does not apply there.
 */
export const BADGE_LEGIBLE_ZOOM = 0.6;
export const BADGE_OVERVIEW_ZOOM = 0.55;

export function nextOverviewBadges(current: boolean, zoom: number): boolean {
  return current ? zoom < BADGE_LEGIBLE_ZOOM : zoom < BADGE_OVERVIEW_ZOOM;
}

/** Whether a badge stays drawn in the overview: selected, or with members related to the active Focus. */
export function badgeShownInOverview(badge: { selected?: boolean; focusRelated?: number }): boolean {
  return Boolean(badge.selected || (badge.focusRelated ?? 0) > 0);
}

export function createOverviewBadgeMode(initial = false) {
  let low = initial;
  return {
    get low() {
      return low;
    },
    update(zoom: number): boolean | null {
      const next = nextOverviewBadges(low, zoom);
      if (next === low) {
        return null;
      }
      low = next;
      return next;
    },
  };
}
