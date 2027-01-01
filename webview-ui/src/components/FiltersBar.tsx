// import "./../App.css";
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { Check, LockKeyhole } from "lucide-react";
import "./FiltersBar.css";
import type { SemanticLod, SemanticViewMode } from "../../../src/shared/semanticZoom";
import type { SemanticViewStatus } from "./CanvasPane";
export type ChipKey =
  | "all"
  | "functions"
  | "classes"
  | "files"
  | "interfaces"
  | "variables";

type Props = {
  active: ChipKey[];
  onChange: (next: ChipKey[]) => void;
  /** P17-D View control; absent while Semantic Zoom is off (the hidden setting). */
  view?: {
    mode: SemanticViewMode;
    status: SemanticViewStatus | null;
    onChange: (next: SemanticViewMode) => void;
    /** View options not offered (the adaptive policy has no global Detail: Focus gives one card its Detail). */
    hidden?: readonly SemanticViewMode[];
  };
};

const chips: Array<{ key: ChipKey; label: string }> = [
  { key: "all", label: "All" },
  { key: "functions", label: "Functions" },
  { key: "classes", label: "Classes" },
  { key: "files", label: "Files" },
  { key: "interfaces", label: "Interfaces" },
  { key: "variables", label: "Variables" },
];

const LEVEL_LABEL: Record<SemanticLod, string> = {
  folder: "Folder",
  file: "File",
  symbol: "Symbol",
  detail: "Detail",
};

const VIEW_OPTIONS: Array<{ key: SemanticViewMode; label: string; hint: string }> = [
  { key: "auto", label: "Auto", hint: "Follow the zoom: Folder, File, Symbol, Detail" },
  { key: "folder", label: "Folder", hint: "Folders, relations aggregated between them" },
  { key: "file", label: "File", hint: "Files, relations aggregated between them" },
  { key: "symbol", label: "Symbol", hint: "Functions, classes, methods, interfaces and types" },
  { key: "detail", label: "Detail", hint: "Symbols with their signatures" },
];

function ViewControl({ mode, status, onChange, hidden }: NonNullable<Props["view"]>) {
  const options = hidden?.length ? VIEW_OPTIONS.filter((o) => !hidden.includes(o.key)) : VIEW_OPTIONS;
  const webgl = status?.webgl ?? false;
  const suspended = status?.suspended ?? null;
  const disabled = !webgl || Boolean(suspended);
  const applied = status?.applied ?? null;
  const activeLockReasons = [status?.geometricZoomActive ? "Alt + Scroll" : "", status?.selectionLodHeld ? "Selection Lock" : ""].filter(Boolean);
  const reason = !webgl
    ? "View levels are available with the WebGL renderer"
    : suspended
      ? `View levels are paused during ${suspended === "runtime" ? "runtime debugging" : suspended}`
      : status?.geometricZoomActive
        ? `${activeLockReasons.join(" + ")}: Zoom without changing View`
        : activeLockReasons.length
          ? `${activeLockReasons.join(" + ")}: Auto View is held while the lock condition remains`
          : status?.geometricLodHeld
            ? "Auto View resumes on the next regular Scroll"
          : undefined;
  const select = (next: SemanticViewMode) => {
    if (!disabled && next !== mode) onChange(next);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!step || disabled) return;
    event.preventDefault();
    const i = options.findIndex((o) => o.key === mode);
    const next = options[(i + step + options.length) % options.length].key;
    onChange(next);
    const group = event.currentTarget;
    requestAnimationFrame(() => group.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus());
  };

  return (
    <div
      className={["viewControl", disabled ? "viewControl--disabled" : ""].join(" ").trim()}
      data-view-mode={mode}
      data-applied-level={applied ?? ""}
      title={reason}
    >
      <span className="filtersLabel" id="cgViewLabel">View:</span>
      <div className="viewOptions" role="radiogroup" aria-labelledby="cgViewLabel" aria-disabled={disabled || undefined} onKeyDown={onKeyDown}>
        {options.map((o) => {
          const checked = o.key === mode;
          // Auto names the level it currently applies, so the actual level is always visible.
          // Scroll-linked zoom: while the Symbol layer is being prepared but the picture is still the File's, the View says so ("File → Symbol 35%"), not "Symbol".
          const blend = status?.blend;
          const shown = applied === "symbol" && blend !== undefined ? (blend < 0.05 ? LEVEL_LABEL.file : `${LEVEL_LABEL.file} → ${LEVEL_LABEL.symbol} ${Math.round(blend * 100)}%`) : applied ? LEVEL_LABEL[applied] : "";
          const label = o.key === "auto" && checked && applied && !disabled ? `Auto · ${shown}` : o.label;
          return (
            <button
              key={o.key}
              type="button"
              role="radio"
              aria-checked={checked}
              tabIndex={checked ? 0 : -1}
              disabled={disabled}
              className={["viewOption", checked ? "viewOption--active" : ""].join(" ").trim()}
              data-view={o.key}
              title={disabled ? reason : o.key === "auto" && checked ? reason ?? o.hint : o.hint}
              onClick={() => select(o.key)}
            >
              {label}{o.key === "auto" && checked && (status?.geometricZoomActive || status?.selectionLodHeld) ? <LockKeyhole className="viewOptionLock" size={12} aria-hidden="true" /> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function FiltersBar({ active, onChange, view }: Props) {
  // P17-G.1c: Filters and View share one line when both fit; otherwise the whole View group (with its divider) moves
  // to the next line and the divider is hidden. Decided from the groups' own content widths (max-content, capped at
  // the bar), which do not depend on where the groups sit, so the decision cannot oscillate.
  const barRef = useRef<HTMLDivElement | null>(null);
  const filtersRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<HTMLDivElement | null>(null);
  const [viewWrapped, setViewWrapped] = useState(false);
  const hasView = Boolean(view);
  useLayoutEffect(() => {
    const bar = barRef.current;
    if (!bar || !hasView) return;
    const measure = () => {
      const cs = getComputedStyle(bar);
      const available = bar.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const gap = parseFloat(cs.columnGap) || 0;
      const f = filtersRef.current?.getBoundingClientRect().width ?? 0;
      const v = viewRef.current?.querySelector(".viewControl")?.getBoundingClientRect().width ?? 0;
      const divider = 13; // 1 px line + 6 px margin either side
      setViewWrapped(f + gap + divider + gap + v > available + 0.5);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(bar);
    if (filtersRef.current) ro.observe(filtersRef.current);
    const vc = viewRef.current?.querySelector(".viewControl");
    if (vc) ro.observe(vc);
    return () => ro.disconnect();
  }, [hasView]);
  const toggleChip = (chip: ChipKey) => {
    if (chip === "all") {
      onChange(["all"]);
      return;
    }

    const current = active.includes("all")
      ? []
      : active.filter((key) => key !== "all");
    const next = current.includes(chip)
      ? current.filter((key) => key !== chip)
      : [...current, chip];

    onChange(next.length > 0 ? next : ["all"]);
  };

  return (
    <div className="filtersBar" ref={barRef} data-view-wrapped={hasView ? String(viewWrapped) : undefined}>
      <div className="filtersGroup" ref={filtersRef}>
        <span className="filtersLabel">Filters:</span>

        {chips.map((c) => {
          const isActive = active.includes(c.key);
          return (
            <button
              key={c.key}
              className={[
                "chip",
                `chip--${c.key}`,
                isActive ? "chip--active" : "",
              ]
                .join(" ")
                .trim()}
              type="button"
              onClick={() => toggleChip(c.key)}
            >
              {isActive ? <Check className="icon chipCheck" /> : null}
              {c.label}
            </button>
          );
        })}
      </div>
      {view ? (
        <div className="viewGroup" ref={viewRef}>
          <span className="filtersDivider" aria-hidden="true" />
          <ViewControl {...view} />
        </div>
      ) : null}
    </div>
  );
}
