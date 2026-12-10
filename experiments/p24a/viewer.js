(function () {
  "use strict";
  var data = JSON.parse(document.getElementById("data").textContent);
  var NS = "http://www.w3.org/2000/svg", svg = document.getElementById("graph");
  document.getElementById("title").textContent = data.metadata.title;
  document.getElementById("scope").textContent = data.graph.nodes.length + " nodes, " + data.graph.edges.length + " relations" + (data.metadata.exampleData ? " - EXAMPLE DATA" : "");
  var limits = document.getElementById("limits"); data.limitations.forEach(function (l) { var p = document.createElement("p"); p.textContent = l; limits.appendChild(p); });
  var byId = {}; data.graph.nodes.forEach(function (n) { byId[n.id] = n; });
  var box = {}; data.presentation.boxes.forEach(function (b) { box[b.id] = b; });
  function el(tag, attrs, parent) { var e = document.createElementNS(NS, tag); for (var k in attrs) e.setAttribute(k, String(attrs[k])); if (parent) parent.appendChild(e); return e; }
  var vp = el("g", {}, svg), gG = el("g", {}, vp), gE = el("g", {}, vp), gN = el("g", {}, vp);
  var minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9, cards = {};
  data.presentation.boxes.forEach(function (b) {
    minX = Math.min(minX, b.x); minY = Math.min(minY, b.y); maxX = Math.max(maxX, b.x + b.w); maxY = Math.max(maxY, b.y + b.h);
    if (b.kind === "folderGroup" || b.kind === "fileGroup") { el("rect", { x: b.x, y: b.y, width: b.w, height: b.h, rx: 6, class: "grp" }, gG); var t = el("text", { x: b.x + 6, y: b.y + 14 }, gG); var n = byId[b.id]; t.textContent = n ? n.name : b.id.replace(/^(folder|file):/, "").split("/").pop(); return; }
    var node = byId[b.id]; var g = el("g", {}, gN); var r = el("rect", { x: b.x, y: b.y, width: b.w, height: b.h, rx: 4, class: "card" }, g);
    var t1 = el("text", { x: b.x + 6, y: b.y + 16 }, g); t1.textContent = node ? node.name : b.id; var t2 = el("text", { x: b.x + 6, y: b.y + 30, class: "sub" }, g); t2.textContent = node ? node.kind : "";
    g.style.pointerEvents = "all"; g.addEventListener("click", function (ev) { ev.stopPropagation(); select(b.id); }); cards[b.id] = r;
  });
  var edges = [];
  data.graph.edges.forEach(function (e) {
    var a = box[e.source], b = box[e.target]; if (!a || !b) return;
    var p = el("line", { x1: a.x + a.w / 2, y1: a.y + a.h / 2, x2: b.x + b.w / 2, y2: b.y + b.h / 2, class: "edge" }, gE); edges.push({ e: e, el: p });
  });
  var sel = null, detail = document.getElementById("detail");
  function select(id) {
    if (sel && cards[sel]) cards[sel].classList.remove("sel"); sel = id; if (cards[id]) cards[id].classList.add("sel");
    edges.forEach(function (x) { x.el.classList.toggle("hot", x.e.source === id || x.e.target === id); });
    var n = byId[id]; detail.textContent = ""; if (!n) return;
    var h = document.createElement("h2"); h.textContent = n.name; h.style.fontSize = "14px"; detail.appendChild(h);
    [["kind", n.kind], ["file", n.file], ["lines", n.range ? (n.range.start.line + 1) + "-" + (n.range.end.line + 1) : ""], ["signature", n.signature]].forEach(function (kv) { if (!kv[1]) return; var p = document.createElement("p"); var c = document.createElement("code"); c.textContent = kv[1]; p.textContent = kv[0] + ": "; p.appendChild(c); detail.appendChild(p); });
    var rel = data.graph.edges.filter(function (e) { return e.source === id || e.target === id; }).slice(0, 30);
    rel.forEach(function (e) { var p = document.createElement("p"); p.textContent = (e.source === id ? "-> " : "<- ") + ((byId[e.source === id ? e.target : e.source] || {}).name || "?") + " (" + e.kind + ")"; detail.appendChild(p); });
    var pv = document.createElement("p"); pv.textContent = "source link: " + (data.provenance.repository.status === "unavailable" ? "unavailable (" + data.provenance.repository.reason + ")" : "see provenance"); detail.appendChild(pv);
  }
  var f = document.getElementById("filters"); var kinds = {}; data.graph.edges.forEach(function (e) { kinds[e.kind] = true; });
  Object.keys(kinds).forEach(function (k) { var l = document.createElement("label"); var c = document.createElement("input"); c.type = "checkbox"; c.checked = true; c.addEventListener("change", function () { edges.forEach(function (x) { if (x.e.kind === k) x.el.style.display = c.checked ? "" : "none"; }); }); l.appendChild(c); l.appendChild(document.createTextNode(" " + k + " ")); f.appendChild(l); });
  var view = { x: minX - 20, y: minY - 20, w: (maxX - minX) + 40, h: (maxY - minY) + 40 };
  function apply() { svg.setAttribute("viewBox", view.x + " " + view.y + " " + view.w + " " + view.h); }
  svg.addEventListener("wheel", function (ev) { ev.preventDefault(); var r = svg.getBoundingClientRect(), k = ev.deltaY < 0 ? 0.85 : 1 / 0.85, px = view.x + (ev.clientX - r.left) / r.width * view.w, py = view.y + (ev.clientY - r.top) / r.height * view.h; view.w *= k; view.h *= k; view.x = px - (ev.clientX - r.left) / r.width * view.w; view.y = py - (ev.clientY - r.top) / r.height * view.h; apply(); }, { passive: false });
  var drag = null; svg.addEventListener("pointerdown", function (ev) { drag = { x: ev.clientX, y: ev.clientY, vx: view.x, vy: view.y }; svg.setPointerCapture(ev.pointerId); });
  svg.addEventListener("pointermove", function (ev) { if (!drag) return; var r = svg.getBoundingClientRect(); view.x = drag.vx - (ev.clientX - drag.x) / r.width * view.w; view.y = drag.vy - (ev.clientY - drag.y) / r.height * view.h; apply(); });
  svg.addEventListener("pointerup", function () { drag = null; });
  apply(); window.__reportReady = performance.now();
})();
