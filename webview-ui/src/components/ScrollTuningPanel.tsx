import { useSyncExternalStore, useState } from "react";
import { getScrollTuning, resetScrollTuning, scrollTuningVersion, setScrollTuning, subscribeScrollTuning, wheelNotches, type BandMode } from "../../../src/shared/scrollTuning";
import type { ScrollBand } from "../../../src/shared/scrollZoom";

/**
 * Development panel for Scroll-linked Semantic Zoom (an experiment): every number that decides where the File -> Symbol picture starts and ends, how the cards grow and when a name appears,
 * changed live in the real window (the scene reads the tuning on every frame: no rebuild, no reopened window). Values are kept in localStorage.
 */
export function ScrollTuningPanel({ band, cardHeight, progress, zoom, tick, layer, openFolders }: { band: ScrollBand | null; cardHeight: number | null; progress: number; /** the global layer now: the File -> Symbol progress only exists in the Symbol layer */ layer?: string | null; openFolders?: number; zoom: number | null; /** changes with the tuning: the parent recomputed the band */ tick: number }) {
  useSyncExternalStore(subscribeScrollTuning, scrollTuningVersion);
  const t = getScrollTuning();
  const [open, setOpen] = useState(false);
  const ratio = band ? band.end / band.start : null;
  const px = (z: number | undefined) => (z !== undefined && cardHeight ? `${Math.round(z * cardHeight)}px` : "-");
  const slider = (label: string, key: "startMul" | "endMul" | "growFrom" | "growTo" | "earlier" | "later" | "sigma" | "structMax" | "structS0" | "structS1", min: number, max: number, step: number) => (
    <label className="cgTuningRow">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={t[key]} onChange={(e) => setScrollTuning({ [key]: Number(e.target.value) })} />
      <output>{t[key].toFixed(2)}</output>
    </label>
  );
  const number = (label: string, key: "startPx" | "endPx" | "startArea" | "endArea" | "nameMinPx" | "nameFadePx" | "readPx" | "folderPx" | "filePx" | "structMark", step: number) => (
    <label className="cgTuningRow">
      <span>{label}</span>
      <input type="number" step={step} value={t[key]} onChange={(e) => setScrollTuning({ [key]: Number(e.target.value) })} />
    </label>
  );
  const check = (label: string, key: "regional" | "folderOn" | "structOn" | "namesOn" | "interestOn" | "occupancyOn") => (
    <label className="cgTuningRow">
      <span>{label}</span>
      <input type="checkbox" checked={t[key]} onChange={(e) => setScrollTuning({ [key]: e.target.checked })} />
    </label>
  );
  return (
    <div className="cgTuning canvasOverlay" data-testid="scroll-tuning" data-tick={tick} onPointerDown={(e) => e.stopPropagation()} onWheel={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
      <div className="cgTuningHead">
        <strong>Scroll zoom tuning</strong>
        <button type="button" onClick={() => resetScrollTuning()} title="Back to the default values">Reset</button>
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}>{open ? "–" : "+"}</button>
      </div>
      <div className="cgTuningRead" data-tuning-read>
        {band ? <>band {band.start.toFixed(3)} → {band.end.toFixed(3)} (×{ratio!.toFixed(2)}, {wheelNotches(ratio!).toFixed(1)} wheel notches) · card {px(band.start)} → {px(band.end)} · now {zoom ? zoom.toFixed(3) : "-"} · {layer === "symbol" || layer === undefined ? `most advanced file ${Math.round(progress * 100)}%` : `layer ${layer}: File→Symbol not started`}{openFolders ? ` · ${openFolders} folder${openFolders > 1 ? "s" : ""} showing files` : ""}</> : <>no band (the mode has no input yet)</>}
      </div>
      {open ? (
        <div className="cgTuningBody">
          <label className="cgTuningRow">
            <span>mode</span>
            <select value={t.mode} onChange={(e) => setScrollTuning({ mode: e.target.value as BandMode })}>
              <option value="policy">policy (leave zoom × width)</option>
              <option value="cardpx">card size on screen (px)</option>
              <option value="density">cell density (policy area)</option>
            </select>
          </label>
          {t.mode === "policy" ? (
            <div className="cgTuningRow">
              <span>width</span>
              <span className="cgTuningButtons">
                {[1.5, 2, 3, 4].map((r) => (
                  <button key={r} type="button" aria-pressed={t.ratio === r} onClick={() => setScrollTuning({ ratio: r })}>{r}×</button>
                ))}
              </span>
            </div>
          ) : null}
          {t.mode === "cardpx" ? <>{number("0 % at card px", "startPx", 1)}{number("100 % at card px", "endPx", 1)}</> : null}
          {t.mode === "density" ? <>{number("0 % at area ×", "startArea", 0.1)}{number("100 % at area ×", "endArea", 0.1)}</> : null}
          {slider("start zoom ×", "startMul", 0.5, 2, 0.05)}
          {slider("end zoom ×", "endMul", 0.5, 2, 0.05)}
          <div className="cgTuningSep">cards grow over the progress</div>
          {slider("from", "growFrom", 0, 0.9, 0.05)}
          {slider("to", "growTo", 0.1, 1, 0.05)}
          <div className="cgTuningSep">name by the card's size on screen</div>
          {number("from card px", "nameMinPx", 1)}
          {number("fade over px", "nameFadePx", 1)}
          <div className="cgTuningSep">regional reveal (which files open first)</div>
          {check("regional on", "regional")}
          {check("folders show files (Folder→File)", "folderOn")}
          {check("structure of big files (size on screen)", "structOn")}
          {slider("structure cap", "structMax", 0.1, 0.7, 0.05)}
          {slider("starts at share", "structS0", 0.03, 0.4, 0.01)}
          {slider("full at share", "structS1", 0.1, 0.8, 0.05)}
          {number("outline min px", "structMark", 1)}
          {check("names readable on screen", "namesOn")}
          {number("folder name px", "folderPx", 1)}
          {number("file name px", "filePx", 1)}
          {check("interest (anchor, selection)", "interestOn")}
          {check("footprint on screen", "occupancyOn")}
          {slider("earlier (interest)", "earlier", 0, 0.5, 0.05)}
          <div className="cgTuningRow" data-testid="earlier-presets">
            <span>earlier preset</span>
            {[0.15, 0.25, 0.35, 0.45].map((v) => (
              <button key={v} type="button" aria-pressed={Math.abs(t.earlier - v) < 0.005} onClick={() => setScrollTuning({ earlier: v })}>{Math.round(v * 100)}%</button>
            ))}
          </div>
          {slider("later (others)", "later", 0, 0.8, 0.05)}
          {slider("radius (pitches)", "sigma", 0.4, 3, 0.1)}
          {number("readable card px", "readPx", 1)}
          <label className="cgTuningRow">
            <span>fade (else switch)</span>
            <input type="checkbox" checked={t.nameGradual} onChange={(e) => setScrollTuning({ nameGradual: e.target.checked })} />
          </label>
        </div>
      ) : null}
    </div>
  );
}
