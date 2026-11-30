export type KeyboardControl = {
  id: string;
  name: string;
  rect: () => { left: number; top: number; right: number; bottom: number };
  activate: (event: MouseEvent) => void;
  expanded?: boolean;
  pressed?: boolean;
};

export class GraphKeyboard {
  private layer = document.createElement("div");
  private controls = new Map<string, KeyboardControl>();
  private buttons = new Map<string, HTMLButtonElement>();
  private entry = document.createElement("button");
  private reveal: (x: number, y: number) => void;
  active = false;

  constructor(host: HTMLElement, activate: () => void, reveal: (x: number, y: number) => void) {
    this.reveal = reveal;
    this.layer.className = "cgWebglKeyboard";
    this.layer.setAttribute("role", "group");
    this.layer.setAttribute("aria-label", "Graph");
    const entry = this.entry;
    entry.type = "button";
    entry.textContent = "Graph";
    entry.addEventListener("focus", () => {
      this.active = true;
      activate();
    });
    this.layer.append(entry);
    host.append(this.layer);
  }

  sync(controls: KeyboardControl[]) {
    this.controls = new Map(controls.map((control) => [control.id, control]));
    const focused = document.activeElement;
    let next = this.layer.firstElementChild;
    for (const control of controls) {
      const { id, name, expanded, pressed } = control;
      let button = this.buttons.get(id);
      if (!button) {
        button = document.createElement("button");
        button.type = "button";
        button.value = id;
        button.addEventListener("focus", () => this.positionFocus(true));
        button.addEventListener("click", (event) => this.controls.get(id)?.activate(event));
        this.buttons.set(id, button);
      }
      button.setAttribute("aria-label", name);
      if (expanded !== undefined) button.setAttribute("aria-expanded", String(expanded));
      if (pressed !== undefined) button.setAttribute("aria-pressed", String(pressed));
      if (button !== next) this.layer.insertBefore(button, next);
      next = button.nextElementSibling;
    }
    for (const [id, button] of this.buttons) {
      if (this.controls.has(id)) continue;
      button.remove();
      this.buttons.delete(id);
    }
    if (controls.length && this.entry.isConnected) {
      if (focused === this.entry) this.buttons.get(controls[0].id)?.focus({ preventScroll: true });
      this.entry.remove();
    } else if (focused instanceof HTMLButtonElement && this.layer.contains(focused)) {
      focused.focus({ preventScroll: true });
    }
  }

  positionFocus(reveal = false) {
    const button = document.activeElement;
    if (!(button instanceof HTMLButtonElement) || !this.layer.contains(button)) return;
    const rect = this.controls.get(button.value)?.rect();
    if (!rect) return;
    const { clientWidth: w, clientHeight: h } = this.layer;
    if (reveal && (rect.right < 0 || rect.bottom < 0 || rect.left > w || rect.top > h)) {
      this.reveal((rect.left + rect.right) / 2, (rect.top + rect.bottom) / 2);
      return;
    }
    const left = Math.max(0, Math.min(rect.left, w)), top = Math.max(0, Math.min(rect.top, h));
    Object.assign(button.style, {
      left: left + "px", top: top + "px",
      width: Math.max(1, Math.min(rect.right, w) - left) + "px",
      height: Math.max(1, Math.min(rect.bottom, h) - top) + "px",
    });
  }

  destroy() {
    this.layer.remove();
    this.controls.clear();
    this.buttons.clear();
  }
}
