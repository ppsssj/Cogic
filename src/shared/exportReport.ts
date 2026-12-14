// P24-B6: the standalone Analysis Report. One HTML file, no network, no external assets. Static sections are generated here with
// every dynamic string escaped; the small viewer script only reads the embedded JSON through textContent / attributes.
import { escapeXml as esc, jsonForHtml, safeHttpsUrl } from "./exportPortable";
import { sourceLinkFor, type ExportSnapshot, type ObservationSummary, type PortableNode } from "./exportSnapshot";
import {
  COMPARISON_METRICS, incompleteObservationReason, NO_COMPATIBLE_SAMPLES,
  OBSERVATION_UNCERTAINTY, RELATION_COMPARISON, RELATION_METRICS, UNCERTAINTY_METRICS, UNCERTAINTY_NOTE,
} from "./runtimeComparisonPresentation";

export const REPORT_CSS = `
:root{color-scheme:light;--bg:#fff;--fg:#1f2328;--muted:#59636e;--line:#d1d9e0;--panel:#f6f8fa;--accent:#0969da;--warn:#9a6700;--bad:#cf222e}
html[data-theme=dark]{color-scheme:dark;--bg:#0d1117;--fg:#e6edf3;--muted:#9198a1;--line:#30363d;--panel:#151b23;--accent:#4493f8;--warn:#d29922;--bad:#f85149}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
header,section{padding:12px 20px}header{border-bottom:1px solid var(--line)}h1{font-size:18px;margin:0 0 2px}h2{font-size:15px;margin:0 0 8px}
.meta{color:var(--muted);font-size:12px}.notice{border-left:3px solid var(--warn);background:var(--panel);padding:6px 10px;margin:6px 0;font-size:13px}
.bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:8px}button{font:inherit;color:var(--fg);background:var(--panel);border:1px solid var(--line);border-radius:6px;padding:2px 10px;cursor:pointer}button:focus-visible,a:focus-visible,[data-node-id]:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
#main{display:flex;gap:12px;align-items:stretch}#graphwrap{flex:1;min-width:0;height:62vh;border:1px solid var(--line);border-radius:6px;overflow:hidden;background:var(--panel)}
#graphwrap svg,#graphwrap img{width:100%;height:100%;display:block;cursor:grab;touch-action:none}#side{width:320px;max-height:62vh;overflow:auto;border:1px solid var(--line);border-radius:6px;padding:8px 10px}
[data-node-id]{cursor:pointer}svg.sel [data-edge-id]{opacity:.14}svg.sel [data-edge-id].hot{opacity:1}svg.sel [data-edge-id].hot path{stroke-width:3px}[data-node-id].selected{filter:drop-shadow(0 0 3px var(--accent))}
table{border-collapse:collapse;width:100%;font-size:13px}th,td{border-bottom:1px solid var(--line);padding:3px 6px;text-align:left;vertical-align:top}th{color:var(--muted);font-weight:600}
code{font:12px ui-monospace,Consolas,monospace;word-break:break-all}.chip{display:inline-block;border:1px solid var(--line);border-radius:10px;padding:0 8px;font-size:12px;margin-right:4px}
.state-verified{color:#1a7f37}.state-local-only,.state-unverified{color:var(--warn)}.state-modified,.state-unavailable{color:var(--bad)}
@media (max-width:760px){#main{flex-direction:column}#side{width:auto;max-height:none}#graphwrap{height:50vh}}
@media print{#side,.bar button,#filters{display:none}#main{display:block}#graphwrap{height:auto;border:0}#graphwrap svg,#graphwrap img{height:auto;max-height:90vh}body{background:#fff;color:#000}section{break-inside:avoid}a{color:#000}}
`;

export const REPORT_JS = `(function(){"use strict";
var D=JSON.parse(document.getElementById("cogic-data").textContent),wrap=document.getElementById("graphwrap"),svg=wrap.querySelector("svg"),side=document.getElementById("detail");
var nodes={};D.nodes.forEach(function(n){nodes[n.id]=n});
function txt(tag,t,p){var e=document.createElement(tag);e.textContent=t;if(p)p.appendChild(e);return e}
function fit(){if(!svg)return;var w=Number(svg.getAttribute("data-w")),h=Number(svg.getAttribute("data-h"));svg.setAttribute("viewBox","0 0 "+w+" "+h);view={x:0,y:0,w:w,h:h}}
var view=null;if(svg){svg.setAttribute("data-w",svg.viewBox.baseVal.width);svg.setAttribute("data-h",svg.viewBox.baseVal.height);svg.removeAttribute("width");svg.removeAttribute("height");fit()}
function apply(){svg.setAttribute("viewBox",view.x+" "+view.y+" "+view.w+" "+view.h)}
function zoom(k,cx,cy){var r=svg.getBoundingClientRect(),px=view.x+(cx==null?.5:(cx-r.left)/r.width)*view.w,py=view.y+(cy==null?.5:(cy-r.top)/r.height)*view.h,fx=cx==null?.5:(cx-r.left)/r.width,fy=cy==null?.5:(cy-r.top)/r.height;view.w*=k;view.h*=k;view.x=px-fx*view.w;view.y=py-fy*view.h;apply()}
document.getElementById("fit").onclick=fit;document.getElementById("zin").onclick=function(){if(svg)zoom(.8)};document.getElementById("zout").onclick=function(){if(svg)zoom(1.25)};
if(svg){svg.addEventListener("wheel",function(e){e.preventDefault();zoom(e.deltaY<0?.85:1/.85,e.clientX,e.clientY)},{passive:false});
var drag=null,moved=false;svg.addEventListener("pointerdown",function(e){drag={x:e.clientX,y:e.clientY,vx:view.x,vy:view.y};moved=false});
svg.addEventListener("pointermove",function(e){if(!drag)return;var r=svg.getBoundingClientRect(),dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(!moved&&Math.abs(dx)+Math.abs(dy)>3){moved=true;try{svg.setPointerCapture(e.pointerId)}catch(x){}}if(!moved)return;view.x=drag.vx-dx/r.width*view.w;view.y=drag.vy-dy/r.height*view.h;apply()});
svg.addEventListener("pointerup",function(){drag=null});
svg.addEventListener("click",function(e){if(moved)return;var g=e.target.closest&&e.target.closest("[data-node-id]");if(g)select(g.getAttribute("data-node-id"));else select(null)});
svg.querySelectorAll("[data-node-id]").forEach(function(g){g.setAttribute("tabindex","0");g.setAttribute("role","button");var n=nodes[g.getAttribute("data-node-id")];if(n)g.setAttribute("aria-label",n.kind+" "+n.name);g.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();select(g.getAttribute("data-node-id"))}})})}
var sel=null;
function select(id){sel=id;if(svg){svg.classList.toggle("sel",!!id);svg.querySelectorAll("[data-node-id].selected").forEach(function(g){g.classList.remove("selected")});svg.querySelectorAll("[data-edge-id].hot").forEach(function(g){g.classList.remove("hot")});
if(id){svg.querySelectorAll("[data-node-id]").forEach(function(g){if(g.getAttribute("data-node-id")===id)g.classList.add("selected")});svg.querySelectorAll("[data-edge-id]").forEach(function(g){var m=(g.getAttribute("data-members")||"").split(" ");if(g.getAttribute("data-source")===id||g.getAttribute("data-target")===id)g.classList.add("hot")})}}
side.textContent="";var n=id&&nodes[id];if(!n){txt("p","Select a node in the graph or from the table.",side);return}
txt("h2",n.name,side);[["kind",n.kind+(n.subkind?" / "+n.subkind:"")],["file",n.file],["lines",n.startLine?n.startLine+(n.endLine&&n.endLine!==n.startLine?"-"+n.endLine:""):""],["signature",n.signature]].forEach(function(kv){if(!kv[1])return;var p=document.createElement("p");p.appendChild(document.createTextNode(kv[0]+": "));txt("code",kv[1],p);side.appendChild(p)});
var L=D.links[id];var p=document.createElement("p");if(L&&L.url&&L.url.indexOf("https://")===0){var a=txt("a","Open source at recorded commit ("+L.state+")",p);a.href=L.url;a.target="_blank";a.rel="noopener noreferrer"}else{p.textContent="Source link: "+(L?L.reason:"not available")}side.appendChild(p);
var rel=D.edges.filter(function(e){return e.source===id||e.target===id}).slice(0,40);if(rel.length){txt("h2","Relations",side);rel.forEach(function(e){var other=e.source===id?e.target:e.source,o=nodes[other];var b=document.createElement("button");b.textContent=(e.source===id?"→ ":"← ")+(o?o.name:other)+" ("+e.kind+")";b.onclick=function(){select(other)};side.appendChild(b);side.appendChild(document.createElement("br"))})}}
document.querySelectorAll("#filters input").forEach(function(c){c.onchange=function(){var k=c.getAttribute("data-kind");if(svg)svg.querySelectorAll('[data-edge-id][data-kind="'+k+'"]').forEach(function(g){g.style.display=c.checked?"":"none"})}});
document.querySelectorAll("button[data-select]").forEach(function(b){b.onclick=function(){select(b.getAttribute("data-select"))}});
select(null)})();`;

async function sha256Base64(text: string): Promise<string> {
  const buf = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  let bin = ""; for (const b of new Uint8Array(buf)) bin += String.fromCharCode(b);
  return btoa(bin);
}
const nameOf = (m: Map<string, PortableNode>, id: string) => esc(m.get(id)?.name ?? id);
const section = (title: string, body: string) => `<section><h2>${esc(title)}</h2>${body}</section>`;

function analysisHtml(s: ExportSnapshot, byId: Map<string, PortableNode>, observationReason: string | undefined): string {
  const a = s.analysis as { static?: Record<string, unknown>; observation?: ObservationSummary; architecture?: Record<string, unknown> };
  const parts: string[] = [];
  const st = a.static as undefined | { startId: string; endId: string; graphDepth: number; reachable: boolean; nodeCount: number; edgeCount: number; branchNodes: string[]; mergeNodes: string[]; cyclicComponents: string[][]; truncated: boolean; representativePaths: Array<{ nodeIds: string[] }>; selectedPathIndex: number | null };
  if (st) {
    parts.push(`<p>From <b>${nameOf(byId, st.startId)}</b> to <b>${nameOf(byId, st.endId)}</b> (graph depth ${st.graphDepth}): ${st.reachable ? "reachable in the static graph" : "not reachable in the static graph"}. ${st.nodeCount} symbols and ${st.edgeCount} relations lie on possible paths; ${st.branchNodes.length} branch points, ${st.mergeNodes.length} merge points, ${st.cyclicComponents.length} cyclic groups.</p>`);
    parts.push(`<div class="notice">Representative paths are a limited sample${st.truncated ? " and the search reached its limit" : ""}; they are not every path.</div>`);
    parts.push(`<ol>${st.representativePaths.map((p, i) => `<li${st.selectedPathIndex === i ? " style=\"font-weight:600\"" : ""}>${p.nodeIds.map((id) => `<button data-select="${esc(id)}">${nameOf(byId, id)}</button>`).join(" → ")}</li>`).join("")}</ol>`);
  }
  if (s.scope.mode === "compare" || s.scope.mode === "runtime") {
    const ob = a.observation;
    const cmp = s.scope.mode === "compare";
    const sampled = ob && ob.status !== "Cancelled" && ob.snapshots > 0 ? ob : undefined;
    if (ob?.status) parts.push(`<p>${esc(ob.status)}${ob.status === "Incomplete" ? ` · ${esc(incompleteObservationReason(observationReason))}` : ""}</p>`);
    parts.push(sampled
      ? `<p>${sampled.snapshots} observed stack sample${sampled.snapshots === 1 ? "" : "s"}. These are observations at moments in time, not a complete execution trace.</p>`
      : `<p>${esc(NO_COMPATIBLE_SAMPLES)}</p>`);
    const metricTable = (title: string, keys: readonly (keyof typeof COMPARISON_METRICS)[]) =>
      `<h3>${esc(title)}</h3><table><tbody>${keys.map(key => {
        const { label, description } = COMPARISON_METRICS[key];
        return `<tr data-metric="${key}"><th scope="row">${esc(label)}</th><td>${sampled?.[key] ?? "—"}</td><td class="meta">${esc(description)}</td></tr>`;
      }).join("")}</tbody></table>`;
    parts.push(metricTable(cmp ? RELATION_COMPARISON : "Observed relations", cmp ? RELATION_METRICS : ["matchesStatic", "runtimeOnly"]));
    parts.push(metricTable(OBSERVATION_UNCERTAINTY, cmp ? UNCERTAINTY_METRICS : ["unresolvedObservations"]));
    if (cmp) parts.push(`<p class="meta">${esc(UNCERTAINTY_NOTE)}</p>`);
  }
  const ar = a.architecture as undefined | { level: string; policy: string; scope: { kind: string; description: string }; units: number; edges: number; relations: number; unitsInCycles: number; sccs: Array<{ units: string[]; edges: number }>; metrics: Array<{ unit: string; fanIn: number; fanOut: number; instability: number | null }>; metricsTruncated: boolean };
  if (ar) {
    parts.push(`<div class="notice">Scope: ${esc(ar.scope.kind)} — ${esc(ar.scope.description)}. These figures describe only this analysed scope, not the whole repository.</div>`);
    parts.push(`<p>Level ${esc(ar.level)}, policy ${esc(ar.policy)}: ${ar.units} units, ${ar.edges} dependencies carrying ${ar.relations} relations; ${ar.unitsInCycles} units in ${ar.sccs.length} dependency cycles.</p>`);
    const top = [...ar.metrics].sort((x, y) => y.fanIn - x.fanIn).slice(0, 15);
    parts.push(`<table><tr><th>Unit</th><th>Fan-in</th><th>Fan-out</th><th>Instability</th></tr>${top.map((m) => `<tr><td><code>${esc(m.unit)}</code></td><td>${m.fanIn}</td><td>${m.fanOut}</td><td>${m.instability === null ? "—" : m.instability.toFixed(2)}</td></tr>`).join("")}</table>`);
  }
  if (!parts.length) parts.push(`<p>Graph Explorer view: ${s.scope.nodes} symbols and ${s.scope.edges} relations from static analysis${s.scope.filter && s.scope.filter !== "all" ? `, relation filter “${esc(s.scope.filter)}”` : ""}${s.presentation.focusedIds.length ? `, ${s.presentation.focusedIds.length} focused element(s)` : ""}.</p>`);
  return parts.join("");
}

export type ReportBuild = { html: string; bytes: number };
/** \`graphSvg\`: the vector SVG (inline, interactive) or \`graphImage\`: an SVG/PNG data URI shown as an image (no node interaction). */
export async function buildReportHtml(s: ExportSnapshot, graph: { svg?: string; imageDataUri?: string; note?: string }, observationReason?: string): Promise<ReportBuild> {
  const byId = new Map(s.graph.nodes.map((n) => [n.id, n]));
  const links: Record<string, { url: string | null; state: string; reason?: string }> = {};
  for (const n of s.graph.nodes) {
    if (n.kind === "external") continue;
    const l = sourceLinkFor(s, n);
    const url = l.url ? safeHttpsUrl(l.url) : null;
    links[n.id] = { url, state: s.provenance.files.find((f) => f.file === n.file)?.state ?? "unavailable", ...(l.reason ? { reason: l.reason } : {}) };
  }
  const display = s.presentation.display;
  const shownKinds = [...new Set((display ? display.edges.map((e) => e.kind) : s.graph.edges.map((e) => e.kind)))].sort();
  const data = { nodes: s.graph.nodes, edges: s.graph.edges, links };
  const dataJson = jsonForHtml(data);
  const jsHash = await sha256Base64(REPORT_JS);
  const graphHtml = graph.svg ? graph.svg : graph.imageDataUri && /^data:image\/(svg\+xml|png);base64,[A-Za-z0-9+/=]+$/.test(graph.imageDataUri) ? `<img alt="Graph snapshot" src="${graph.imageDataUri}">` : `<p style="padding:12px">The graph picture is not included in this report.</p>`;
  const fileRows = s.provenance.files.map((f) => `<tr><td><code>${esc(f.file)}</code></td><td class="state-${esc(f.state)}">${esc(f.state)}</td><td>${esc(f.reason)}</td></tr>`).join("");
  const body = `<header><h1>${esc(s.title)}</h1><div class="meta">${esc(s.scope.mode)} · ${s.scope.nodes} symbols · ${s.scope.edges} relations · level ${esc(s.scope.semanticLevel ?? s.scope.semanticSetting)} · exported ${esc(s.exportedAt)} · Cogic ${esc(s.cogicVersion)}</div>
${s.limitations.map((l) => `<div class="notice">${esc(l)}</div>`).join("")}${graph.note ? `<div class="notice">${esc(graph.note)}</div>` : ""}</header>
<section><h2>Graph</h2><div class="bar"><button id="fit" type="button">Fit</button><button id="zin" type="button" aria-label="Zoom in">+</button><button id="zout" type="button" aria-label="Zoom out">−</button>
<span id="filters">${shownKinds.map((k) => `<label class="chip"><input type="checkbox" checked data-kind="${esc(k)}"> ${esc(k)}</label>`).join("")}</span></div>
<div id="main"><div id="graphwrap">${graphHtml}</div><div id="side"><div id="detail" aria-live="polite"></div></div></div></section>
${section("Analysis", analysisHtml(s, byId, observationReason))}
${section("Source references", `<p>${esc(s.provenance.summary)}</p>${s.provenance.notices.map((n) => `<div class="notice">${esc(n)}</div>`).join("")}${fileRows ? `<table><tr><th>File</th><th>State</th><th>Detail</th></tr>${fileRows}</table>` : ""}`)}
${section("Provenance", s.provenance.included ? `<table><tr><th>Repository</th><th>Commit</th><th>Remote</th><th>Remote status</th></tr>${s.provenance.repos.map((r) => `<tr><td>${esc(r.id)}</td><td><code>${esc(r.commit ?? "—")}</code></td><td>${esc(r.remote ?? "—")}</td><td>${esc(r.remoteStatus)}</td></tr>`).join("")}</table><p class="meta">Analysis time ${esc(s.identity.analysisAt)} · graph depth ${s.identity.graphDepth}</p>` : "<p>Not included.</p>")}
${section("Privacy", `<p>${esc(s.privacy.notice)}</p>`)}
<script type="application/json" id="cogic-data">${dataJson}</script><script>${REPORT_JS}</script>`;
  const csp = `default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'sha256-${jsHash}'; base-uri 'none'; form-action 'none'`;
  const html = `<!doctype html><html lang="en" data-theme="${s.presentation.theme === "light" ? "light" : "dark"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="${esc(csp)}"><meta name="generator" content="Cogic ${esc(s.cogicVersion)}"><title>${esc(s.title)}</title><style>${REPORT_CSS}</style></head><body>${body}</body></html>`;
  return { html, bytes: new TextEncoder().encode(html).length };
}
