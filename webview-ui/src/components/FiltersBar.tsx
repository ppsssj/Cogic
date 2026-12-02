// import "./../App.css";
import type { KeyboardEvent } from "react";
import { Check } from "lucide-react";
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

function ViewControl({ mode, status, onChange }: NonNullable<Props["view"]>) {
  const webgl = status?.webgl ?? false;
  const suspended = status?.suspended ?? null;
  const disabled = !webgl || Boolean(suspended);
  const applied = status?.applied ?? null;
  const reason = !webgl
    ? "View levels are available with the WebGL renderer"
    : suspended
      ? `View levels are paused during ${suspended === "runtime" ? "runtime debugging" : suspended}`
      : undefined;
  const select = (next: SemanticViewMode) => {
    if (!disabled && next !== mode) onChange(next);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!step || disabled) return;
    event.preventDefault();
    const i = VIEW_OPTIONS.findIndex((o) => o.key === mode);
    const next = VIEW_OPTIONS[(i + step + VIEW_OPTIONS.length) % VIEW_OPTIONS.length].key;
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
        {VIEW_OPTIONS.map((o) => {
          const checked = o.key === mode;
          // Auto names the level it currently applies, so the actual level is always visible.
          const label = o.key === "auto" && checked && applied && !disabled ? `Auto · ${LEVEL_LABEL[applied]}` : o.label;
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
              title={reason ?? o.hint}
              onClick={() => select(o.key)}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function FiltersBar({ active, onChange, view }: Props) {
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
    <div className="filtersBar">
      <div className="filtersGroup">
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
        <>
          <span className="filtersDivider" aria-hidden="true" />
          <ViewControl {...view} />
        </>
      ) : null}
    </div>
  );
}
