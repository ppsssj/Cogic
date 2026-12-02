import {
  Check,
  ChevronDown,
  Download,
  FileCode2,
  GitBranch,
  Loader2,
  Play,
  RefreshCw,
  Search,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import logoLightUrl from "../../../assets/logo.svg";
import logoDarkUrl from "../../../assets/logo2.svg";
import "./Topbar.css";

type WorkspaceFileItem = {
  path: string;
  label: string;
};

type TraceScope = "single-file" | "current-depth";

type Props = {
  projectName: string;
  workspaceRootName: string | null;
  workspaceFiles: WorkspaceFileItem[];
  activeFilePath: string | null;
  graphDepth: number;
  onPickFile: (filePath: string) => void;
  onGraphDepthChange: (depth: number) => void;
  onRefresh: () => void;
  onGenerate: () => void;
  /** P17-G.1c: where the root controls (file, depth, refresh) are drawn: the canvas Root panel. */
  rootSlot?: HTMLElement | null;
  traceMode: boolean;
  traceScope: TraceScope;
  onTraceScopeChange: (scope: TraceScope) => void;
  onToggleTraceMode: () => void;
  onExportJson: () => void;
  onExportJpg: () => void;
  onExportSvg: () => void;
  exportEnabled: boolean;
  exportStatus: "idle" | "exporting" | "done";
  exportFormat: "json" | "jpg" | "svg" | null;
  searchQuery: string;
  onSearchQueryChange: (v: string) => void;
};

export function Topbar({
  projectName,
  workspaceRootName,
  workspaceFiles,
  activeFilePath,
  graphDepth,
  onPickFile,
  onGraphDepthChange,
  onRefresh,
  onGenerate,
  rootSlot,
  traceMode,
  traceScope,
  onTraceScopeChange,
  onToggleTraceMode,
  onExportJson,
  onExportJpg,
  onExportSvg,
  exportEnabled,
  exportStatus,
  exportFormat,
  searchQuery,
  onSearchQueryChange,
}: Props) {
  const isExporting = exportStatus === "exporting";
  const isDone = exportStatus === "done";
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState("");
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const pickerRef = useRef<HTMLDivElement | null>(null);
  const exportRef = useRef<HTMLDivElement | null>(null);

  const closePicker = () => {
    setPickerOpen(false);
    setPickerQuery("");
  };

  const togglePicker = () => {
    if (pickerOpen) {
      closePicker();
      return;
    }

    setExportMenuOpen(false);
    setPickerOpen(true);
  };

  const closeExportMenu = () => {
    setExportMenuOpen(false);
  };

  const toggleExportMenu = () => {
    if (!exportEnabled || isExporting) return;
    if (exportMenuOpen) {
      closeExportMenu();
      return;
    }

    closePicker();
    setExportMenuOpen(true);
  };

  const activeWorkspaceFile = useMemo(
    () => workspaceFiles.find((file) => file.path === activeFilePath) ?? null,
    [activeFilePath, workspaceFiles],
  );
  const filteredWorkspaceFiles = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    if (!q) return workspaceFiles;

    return workspaceFiles.filter((file) =>
      `${file.label} ${file.path}`.toLowerCase().includes(q),
    );
  }, [pickerQuery, workspaceFiles]);

  useEffect(() => {
    if (!pickerOpen && !exportMenuOpen) return;

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;

      if (!pickerRef.current?.contains(target)) {
        closePicker();
      }

      if (!exportRef.current?.contains(target)) {
        closeExportMenu();
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closePicker();
        closeExportMenu();
      }
    };

    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [exportMenuOpen, pickerOpen]);

  // P17-G.1c: the root controls (which file is analysed, how deep, refresh) live in the canvas Root panel, next to the
  // root they set. Same elements and handlers as before, drawn through a portal; nothing is drawn until the slot exists.
  const rootControls = (
    <div className="cgRootControls">
      <div className="projectPickerWrap" ref={pickerRef}>
        <button
          className={[
            "projectPicker",
            pickerOpen ? "projectPicker--open" : "",
          ].join(" ")}
          type="button"
          onClick={togglePicker}
          aria-expanded={pickerOpen}
          title="Root file: the file the graph is built from"
        >
          <FileCode2 className="icon projectPickerIcon" />
          <span className="projectName">
            {activeWorkspaceFile?.label ?? projectName}
          </span>
          <ChevronDown className="icon" />
        </button>

        {pickerOpen ? (
          <div className="projectMenu">
            <div className="projectMenuHeader">
              <span className="projectMenuTitle">Workspace</span>
              <span className="projectMenuRoot">
                {workspaceRootName ?? "No root"}
              </span>
            </div>

            <div className="projectMenuSearch">
              <Search className="icon" />
              <input
                className="projectMenuSearchInput"
                placeholder="Search files..."
                value={pickerQuery}
                onChange={(e) => setPickerQuery(e.target.value)}
                autoFocus
              />
            </div>

            <div className="projectMenuList" role="listbox">
              {filteredWorkspaceFiles.length > 0 ? (
                filteredWorkspaceFiles.map((file) => {
                  const active = file.path === activeFilePath;
                  return (
                    <button
                      key={file.path}
                      className={[
                        "projectMenuItem",
                        active ? "projectMenuItem--active" : "",
                      ].join(" ")}
                      type="button"
                      onClick={() => {
                        closePicker();
                        onPickFile(file.path);
                      }}
                    >
                      <span className="projectMenuItemLabel">{file.label}</span>
                      {active ? <Check className="icon" /> : null}
                    </button>
                  );
                })
              ) : (
                <div className="projectMenuEmpty">No matching files</div>
              )}
            </div>
          </div>
        ) : null}
      </div>

      <label className="depthControl" title="How many additional external hops to preload into the graph">
        <span className="depthCaption">Depth</span>
        <select
          className="depthSelect"
          value={String(graphDepth)}
          disabled={traceMode && traceScope === "single-file"}
          onChange={(e) => onGraphDepthChange(Number(e.target.value))}
          aria-label="Graph depth"
          title={
            traceMode
              ? traceScope === "single-file"
                ? "Single-file trace ignores graph depth."
                : "Trace follows the current graph depth."
              : "How many additional external hops to preload into the graph"
          }
        >
          <option value="0">0 · file only</option>
          <option value="1">1 · direct</option>
          <option value="2">2 · one more</option>
          <option value="3">3 · two more</option>
        </select>
      </label>

      <button
        className="iconBtn cgRootRefresh"
        title="Refresh (active file)"
        aria-label="Refresh (active file)"
        type="button"
        onClick={onRefresh}
      >
        <RefreshCw className="icon" />
      </button>
    </div>
  );

  return (
    <header
      className={[
        "topbar",
        traceMode ? "topbar--traceOn" : "",
        traceMode ? `topbar--trace-${traceScope}` : "",
      ].join(" ")}
    >
      {/* P17-G.1c header: logo, search (takes the free width), Download, Trace, Generate. */}
      <div className="brand" title="Cogic">
        <img className="brandLogoIcon logoLight" src={logoLightUrl} alt="Cogic" />
        <img className="brandLogoIcon logoDark" src={logoDarkUrl} alt="Cogic" />
      </div>

      <div className="searchWrap">
        <div className="searchBox">
          <span className="searchIcon">
            <Search className="icon" />
          </span>
          <input
            className="searchInput"
            placeholder="Search nodes, files, symbols..."
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            aria-label="Search nodes, files, symbols"
          />
        </div>
      </div>

      <div className="topbarRight">
        <div className="exportMenuWrap" ref={exportRef}>
          <button
            className={[
              "iconBtn",
              !exportEnabled ? "iconBtn--disabled" : "",
              isExporting ? "iconBtn--busy" : "",
              exportMenuOpen ? "iconBtn--activeMenu" : "",
            ].join(" ")}
            title={
              isExporting
                ? `Exporting ${exportFormat?.toUpperCase() ?? "graph"}`
                : isDone
                ? "Export complete"
                : !exportEnabled
                ? "No graph to export"
                : "Export graph"
            }
            type="button"
            onClick={toggleExportMenu}
            aria-disabled={!exportEnabled || isExporting}
            aria-expanded={exportMenuOpen}
            aria-label="Download"
          >
            {isExporting ? (
              <Loader2 className="icon spin" />
            ) : (
              <Download className="icon" />
            )}
          </button>

          {exportMenuOpen ? (
            <div className="exportMenu">
              <button
                className="exportMenuItem"
                type="button"
                onClick={() => {
                  closeExportMenu();
                  onExportJson();
                }}
              >
                <span className="exportMenuItemTitle">JSON export</span>
                <span className="exportMenuItemMeta">.json</span>
              </button>
              <button
                className="exportMenuItem"
                type="button"
                onClick={() => {
                  closeExportMenu();
                  onExportSvg();
                }}
              >
                <span className="exportMenuItemTitle">SVG snapshot</span>
                <span className="exportMenuItemMeta">.svg</span>
              </button>
              <button
                className="exportMenuItem"
                type="button"
                onClick={() => {
                  closeExportMenu();
                  onExportJpg();
                }}
              >
                <span className="exportMenuItemTitle">JPG snapshot</span>
                <span className="exportMenuItemMeta">.jpg</span>
              </button>
            </div>
          ) : null}
        </div>

        <button
          className={["traceBtn", traceMode ? "traceBtn--on" : ""].join(" ")}
          title={traceMode ? "Trace mode ON" : "Trace mode OFF"}
          type="button"
          onClick={onToggleTraceMode}
          aria-pressed={traceMode}
        >
          <GitBranch className="icon" />
          <span>Trace</span>
        </button>

        {traceMode ? (
          <label
            className="traceScopeControl depthControl"
            title="Choose how far trace mode can expand"
          >
            <select
              className="depthSelect"
              value={traceScope}
              onChange={(e) => onTraceScopeChange(e.target.value as TraceScope)}
              aria-label="Trace scope"
            >
              <option value="single-file">Single File</option>
              <option value="current-depth">Current Depth</option>
            </select>
          </label>
        ) : null}

        <button className="primaryBtn" type="button" onClick={onGenerate}>
          <Play className="icon primaryBtnIcon" />
          {traceMode ? "Load Trace" : "Generate"}
        </button>
      </div>
      {rootSlot ? createPortal(rootControls, rootSlot) : null}
    </header>
  );
}
