/**
 * P18-E: the one-line relation tooltip shown while the pointer is over an edge (both renderers). Imperative and
 * outside React: a pointermove only moves it; its text changes only when the hovered edge changes.
 */
let tip: HTMLDivElement | null = null;

export function showEdgeTip(container: HTMLElement, text: string, x: number, y: number) {
  if (!tip || tip.parentElement !== container) {
    tip?.remove();
    tip = document.createElement("div");
    tip.className = "cgEdgeTip";
    tip.setAttribute("role", "tooltip");
    container.appendChild(tip);
  }
  if (tip.textContent !== text) {tip.textContent = text;}
  moveEdgeTip(x, y);
  tip.hidden = false;
}

/** x, y: container coordinates of the pointer. Kept inside the container. */
export function moveEdgeTip(x: number, y: number) {
  if (!tip || tip.hidden) {return;}
  const c = tip.parentElement!;
  const w = tip.offsetWidth, h = tip.offsetHeight;
  const left = Math.max(4, Math.min(c.clientWidth - w - 4, x + 14));
  const top = y + 18 + h > c.clientHeight ? y - h - 10 : y + 18;
  tip.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
}

export function hideEdgeTip() {
  if (tip) {tip.hidden = true;}
}

export const edgeTipText = () => (tip && !tip.hidden ? tip.textContent : null);
