/**
 * File and folder group collapse transitions, shared by both canvas renderers.
 *
 * A toggle is judged on the latest committed group state. The WebGL keyboard layer rebuilds its controls on the
 * next animation frame, so a second key press inside one frame calls the callback captured by the previous
 * render; deciding from that callback's render-time sets would repeat the first action (P16-E-F1).
 */
export type GroupToggleView = {
  collapsed: ReadonlySet<string>;
  collapsing: ReadonlySet<string>;
};

export type GroupToggleLists = {
  collapsed: string[];
  collapsing: string[];
  expanding: string[];
};

/** A collapsed or collapsing group expands; an expanded or expanding group starts collapsing. */
export function toggleExpands(view: GroupToggleView, key: string): boolean {
  return view.collapsed.has(key) || view.collapsing.has(key);
}

/**
 * Decide from the visible projection when default layout state is overridden by a semantic level.
 * Explicit user collapse and an in-flight collapse still use the latest stored state so a second
 * activation reverses that transition instead of repeating it.
 */
export function toggleExpandsDisplayed(view: GroupToggleView, key: string, explicitlyCollapsed: boolean, displayedCollapsed: boolean): boolean {
  if (explicitlyCollapsed || view.collapsing.has(key)) {return toggleExpands(view, key);}
  return displayedCollapsed;
}

/**
 * The next lists after toggling `key`. Expanding cancels a pending collapse and starts the expand transition;
 * collapsing cancels a pending expand and starts the collapse transition (its timer later marks it collapsed).
 * `normalize` maps stored items to the key's form (file paths are compared normalized).
 */
export function applyGroupToggle(
  lists: GroupToggleLists,
  key: string,
  expand: boolean,
  normalize: (item: string) => string = (item) => item,
): GroupToggleLists {
  const isKey = (item: string) => normalize(item) === key;
  if (expand) {
    return {
      collapsed: lists.collapsed.filter((item) => !isKey(item)),
      collapsing: lists.collapsing.filter((item) => !isKey(item)),
      expanding: lists.expanding.some(isKey) ? lists.expanding : [...lists.expanding, key],
    };
  }
  return {
    collapsed: lists.collapsed,
    collapsing: lists.collapsing.some(isKey) ? lists.collapsing : [...lists.collapsing, key],
    expanding: lists.expanding.filter((item) => !isKey(item)),
  };
}
