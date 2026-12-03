(function () {
  "use strict";

  var D = window.CROSSWALK;
  var nodes = {};
  D.nodes.forEach(function (n) { nodes[n.id] = n; });

  // Normalise every mapping to spoke (a) -> hub (b).
  var edges = D.mappings.map(function (m) {
    var spoke = m.csf || m.spoke;
    return Object.assign({}, m, { a: spoke, b: m.hub, spokeFw: nodes[spoke].framework });
  });
  var edgeById = {};
  edges.forEach(function (e) { edgeById[e.id] = e; });

  var LEFT = ["csf2", "soc2"];
  var state = { obj: "OBJ-REV", sel: null }; // sel: {type:'node'|'edge', id}

  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fwName(k) { return D.frameworks[k].name; }
  function curObj() { return D.objectives.filter(function (o) { return o.id === state.obj; })[0]; }
  function objNodeSet() { return new Set(curObj().nodes); }
  function objEdges() {
    var s = objNodeSet();
    return edges.filter(function (e) { return s.has(e.a) && s.has(e.b); });
  }
  function statusLabel(k) { return D.statuses[k].label; }
  function badge(k) {
    return '<span class="badge s-' + k + '"><span class="swatch"></span>' + esc(statusLabel(k)) + "</span>";
  }
  function sourceLinks(ids) {
    return ids.map(function (id) {
      var s = D.sources[id];
      return '<a href="' + esc(s.url) + '" target="_blank" rel="noopener" title="' + esc(s.title + " (" + s.access + ")") + '">' + esc(id) + "</a>";
    }).join(", ");
  }
  function nodeLabel(id) { var n = nodes[id]; return n.ref + " " + n.title; }

  // ---------- rail ----------
  function renderRail() {
    $("#objectives").innerHTML = D.objectives.map(function (o) {
      return '<li><button type="button" data-obj="' + o.id + '"' +
        (o.id === state.obj ? ' aria-current="true"' : "") + '><span class="otitle">' + esc(o.title) +
        '</span><span class="oq">' + esc(o.question) + "</span></button></li>";
    }).join("");
  }

  // ---------- header / summary ----------
  function renderHead() {
    var o = curObj();
    $("#obj-title").textContent = o.title;
    $("#obj-question").textContent = o.question;
    var es = objEdges();
    var counts = {};
    es.forEach(function (e) { counts[e.status] = (counts[e.status] || 0) + 1; });
    var parts = Object.keys(counts).map(function (k) { return counts[k] + " " + statusLabel(k).toLowerCase(); });
    $("#trust-summary").textContent = es.length + " links in this view: " + (parts.join(", ") || "none") + ".";
  }

  function renderLegend() {
    $("#legend").innerHTML = Object.keys(D.statuses).map(function (k) {
      return '<span class="s-' + k + '"><span class="swatch"></span>' + esc(D.statuses[k].label) + "</span>";
    }).join("");
  }

  // ---------- board ----------
  function nodeButton(n, linkedCount, ports) {
    var pressed = state.sel && state.sel.type === "node" && state.sel.id === n.id;
    var on = linkedCount > 0;
    return '<button type="button" class="node" data-node="' + esc(n.id) + '" aria-pressed="' + (pressed ? "true" : "false") + '">' +
      (ports.indexOf("l") > -1 ? '<span class="port port-l' + (on ? " on" : "") + '"></span>' : "") +
      '<span class="nid">' + esc(n.ref) + '</span><span class="ntitle">' + esc(n.title) + "</span>" +
      (on ? "" : '<span class="nnone">No link in this objective</span>') +
      (ports.indexOf("r") > -1 ? '<span class="port port-r' + (on ? " on" : "") + '"></span>' : "") +
      "</button>";
  }

  function renderBoard() {
    var o = curObj();
    var set = new Set(o.nodes);
    var es = objEdges();
    var touch = {};
    es.forEach(function (e) { touch[e.a] = (touch[e.a] || 0) + 1; touch[e.b] = (touch[e.b] || 0) + 1; });
    function group(fw, ports, noteText) {
      var list = D.nodes.filter(function (n) { return n.framework === fw && set.has(n.id); });
      var html = '<div class="group"><h3>' + esc(fwName(fw)) + "</h3>";
      if (noteText) html += '<p class="group-note">' + esc(noteText) + "</p>";
      if (!list.length) html += '<p class="empty">No control from this framework is in scope for this objective.</p>';
      list.forEach(function (n) { html += nodeButton(n, touch[n.id] || 0, ports); });
      return html + "</div>";
    }
    $("#board").innerHTML =
      '<svg class="cables" id="cables" role="group" aria-label="Links between controls"></svg>' +
      '<div class="col col-left">' + group("csf2", "r") + group("soc2", "r", "Every SOC 2 link here is analyst-proposed.") + "</div>" +
      '<div class="col col-hub">' + group("nist80053", "lr", "The hub. Other frameworks connect through these controls.") + "</div>" +
      '<div class="col col-right">' + group("iso27001", "l", "IDs and short titles only.") + "</div>";
  }

  function cssEsc(s) { return window.CSS && CSS.escape ? CSS.escape(s) : s.replace(/([:.])/g, "\\$1"); }
  function portCenter(board, nodeId, side) {
    var el = board.querySelector('[data-node="' + cssEsc(nodeId) + '"] .port-' + side);
    if (!el) return null;
    var b = board.getBoundingClientRect();
    var r = el.getBoundingClientRect();
    return { x: r.left - b.left + r.width / 2, y: r.top - b.top + r.height / 2 };
  }

  function drawCables() {
    var svg = $("#cables");
    var board = $("#board");
    if (!svg || getComputedStyle(svg).display === "none") return;
    var br = board.getBoundingClientRect();
    svg.setAttribute("width", br.width);
    svg.setAttribute("height", br.height);
    svg.setAttribute("viewBox", "0 0 " + br.width + " " + br.height);
    var sel = state.sel;
    var html = '<g class="edge-layer">';
    objEdges().forEach(function (e) {
      var from, to;
      if (LEFT.indexOf(e.spokeFw) > -1) { from = portCenter(board, e.a, "r"); to = portCenter(board, e.b, "l"); }
      else { from = portCenter(board, e.b, "r"); to = portCenter(board, e.a, "l"); }
      if (!from || !to) return;
      var c = Math.max(40, (to.x - from.x) / 2);
      var d = "M" + from.x + " " + from.y + " C" + (from.x + c) + " " + from.y + " " + (to.x - c) + " " + to.y + " " + to.x + " " + to.y;
      var cls = "edge s-" + e.status;
      if (sel) {
        var hot = (sel.type === "node" && (e.a === sel.id || e.b === sel.id)) || (sel.type === "edge" && e.id === sel.id);
        cls += hot ? " hot" : " dim";
        if (sel.type === "edge" && e.id === sel.id) cls += " chosen";
      }
      html += '<g class="' + cls + '" data-edge="' + e.id + '"><title>' + esc(nodeLabel(e.a) + " to " + nodeLabel(e.b) + ": " + statusLabel(e.status)) + "</title>" +
        '<path class="hit" d="' + d + '"/><path class="line" d="' + d + '"/></g>';
    });
    svg.innerHTML = html + "</g>";
    // warning marks so status is never colour-only
    svg.querySelectorAll(".edge.s-sources-disagree").forEach(function (g) {
      var p = g.querySelector(".line");
      var pt = p.getPointAtLength(p.getTotalLength() / 2);
      g.insertAdjacentHTML("beforeend", '<g class="warn"><circle cx="' + pt.x + '" cy="' + pt.y + '" r="9"/><text x="' + pt.x + '" y="' + pt.y + '">!</text></g>');
    });
  }

  // ---------- detail ----------
  function derivedFor(id) {
    var n = nodes[id];
    if (n.framework === "nist80053") return {};
    var myHubs = edges.filter(function (e) { return e.a === id; }).map(function (e) { return e.b; });
    var out = {};
    myHubs.forEach(function (h) {
      edges.forEach(function (e) {
        if (e.b === h && e.a !== id && e.spokeFw !== n.framework) {
          out[e.spokeFw] = out[e.spokeFw] || {};
          out[e.spokeFw][e.a] = out[e.spokeFw][e.a] || [];
          if (out[e.spokeFw][e.a].indexOf(h) === -1) out[e.spokeFw][e.a].push(h);
        }
      });
    });
    return out;
  }

  function edgeItem(e, fromId, inObj) {
    var otherId = e.a === fromId ? e.b : e.a;
    var text = e.note || e.rationale || "";
    return "<li><div class=\"lhead\"><button type=\"button\" class=\"link-btn\" data-edge-open=\"" + e.id + "\">" + esc(nodeLabel(otherId)) + "</button>" +
      '<span class="meta">' + esc(fwName(nodes[otherId].framework)) + "</span>" + badge(e.status) +
      '<span class="meta">Sources: ' + sourceLinks(e.sources) + "</span>" +
      (inObj ? "" : '<span class="meta">(outside this objective)</span>') + "</div>" +
      (text ? '<p class="lnote">' + esc(text) + "</p>" : "") + "</li>";
  }

  function renderDetail() {
    var body = $("#detail-body");
    var sel = state.sel;
    if (!sel) {
      body.innerHTML = '<p class="empty">Select a control above to see its links, sources and caveats, or select a cable to inspect one link.</p>';
      return;
    }
    var inSet = objNodeSet();
    if (sel.type === "edge") {
      var e = edgeById[sel.id];
      var st = D.statuses[e.status];
      body.innerHTML =
        "<h3>" + esc(nodeLabel(e.a)) + " and " + esc(nodeLabel(e.b)) + "</h3>" +
        '<p class="meta">' + esc(fwName(nodes[e.a].framework)) + " to " + esc(fwName(nodes[e.b].framework)) + "</p>" +
        "<p>" + badge(e.status) + "</p>" +
        "<p>" + esc(st.meaning) + "</p>" +
        ((e.note || e.rationale) ? "<p>" + esc(e.note || e.rationale) + "</p>" : "") +
        '<p class="meta">Sources: ' + sourceLinks(e.sources) + "</p>" +
        '<p class="caveat">A link says two requirements overlap. It does not say that meeting one meets the other, and published mappings are usually one-directional.</p>';
      return;
    }
    var n = nodes[sel.id];
    var h = "<h3>" + esc(n.ref + " " + n.title) + "</h3>" +
      '<p class="meta">' + esc(fwName(n.framework)) + "</p>";
    if (n.outcome) h += '<blockquote class="outcome">' + esc(n.outcome) + "</blockquote>";
    h += "<p>" + esc(n.plain) + "</p>";
    if (!D.frameworks[n.framework].reproduce_text) {
      h += '<p class="meta">' + esc(D.frameworks[n.framework].license_note) + "</p>";
    }
    var direct = edges.filter(function (e) { return e.a === n.id || e.b === n.id; });
    h += "<h3>Direct links</h3>";
    if (direct.length) {
      h += '<ul class="links">' + direct.map(function (e) {
        return edgeItem(e, n.id, inSet.has(e.a) && inSet.has(e.b));
      }).join("") + "</ul>";
    } else {
      h += '<p class="empty">No direct link in the sources consulted. That is a gap to confirm, not proof that none exists.</p>';
    }
    var dv = derivedFor(n.id);
    var fws = Object.keys(dv);
    if (fws.length) {
      h += "<h3>Related through the 800-53 hub</h3>";
      fws.forEach(function (fw) {
        var ids = Object.keys(dv[fw]).sort(function (x, y) { return dv[fw][y].length - dv[fw][x].length; });
        h += '<p class="meta">' + esc(fwName(fw)) + "</p><div class=\"chips\">" + ids.map(function (id) {
          return '<span class="chip"><b>' + esc(nodes[id].ref) + "</b> via " + esc(dv[fw][id].map(function (x) { return nodes[x].ref; }).join(", ")) + "</span>";
        }).join("") + "</div>";
      });
      h += '<p class="caveat">Derived, not published. Two requirements that touch the same 800-53 control are related, not equivalent.</p>';
    }
    var gaps = D.known_gaps.filter(function (g) { return g.nodes.indexOf(n.id) > -1; });
    if (gaps.length) {
      h += "<h3>Known gaps</h3><ul class=\"plain-list\">" + gaps.map(function (g) { return "<li>" + esc(g.text) + "</li>"; }).join("") + "</ul>";
    }
    body.innerHTML = h;
  }

  function renderDifferences() {
    $("#differences").innerHTML = curObj().differences.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("");
  }

  function objectiveChips() {
    var set = objNodeSet();
    var html = "";
    Object.keys(D.frameworks).forEach(function (fw) {
      var list = D.nodes.filter(function (n) { return n.framework === fw && set.has(n.id); });
      if (!list.length) return;
      html += '<p class="meta">' + esc(fwName(fw)) + '</p><div class="chips">' +
        list.map(function (n) { return '<span class="chip"><b>' + esc(n.ref) + "</b></span>"; }).join("") + "</div>";
    });
    return html;
  }

  function renderEvidence() {
    var o = curObj();
    var ev = D.evidence.filter(function (e) { return e.supports.indexOf(o.id) > -1; });
    var h = "";
    if (!ev.length) h = '<p class="empty">No evidence type is defined for this objective yet.</p>';
    else {
      h += ev.map(function (e) {
        var also = e.supports.filter(function (x) { return x !== o.id; }).map(function (x) {
          return D.objectives.filter(function (ob) { return ob.id === x; })[0].title;
        });
        return '<div class="ev-item"><p>' + esc(e.title) + "</p>" +
          (also.length ? '<p class="meta">Also useful for: ' + esc(also.join("; ")) + "</p>" : "") + "</div>";
      }).join("");
      h += "<h3>Controls this evidence could be offered against</h3>" + objectiveChips();
    }
    h += '<p class="caveat">These evidence types are illustrations written by the author, not requirements from any standard. Reusing one record across frameworks saves effort, but each assessor decides whether it is enough.</p>';
    $("#evidence").innerHTML = h;
  }

  function renderGaps() {
    var o = curObj();
    var set = objNodeSet();
    var items = [];
    Object.keys(D.frameworks).forEach(function (fw) {
      if (!D.nodes.some(function (n) { return n.framework === fw && set.has(n.id); })) {
        items.push(fwName(fw) + " has no control in scope for this objective.");
      }
    });
    D.known_gaps.forEach(function (g) {
      if (g.nodes.some(function (id) { return set.has(id); })) items.push(g.text);
    });
    var disagreements = objEdges().filter(function (e) { return e.status === "sources-disagree"; });
    disagreements.forEach(function (e) {
      items.push(nodeLabel(e.a) + " and " + nodeLabel(e.b) + ": " + (e.note || "sources disagree."));
    });
    $("#gaps").innerHTML = items.length
      ? '<ul class="plain-list">' + items.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>"
      : '<p class="empty">No gaps flagged for this objective. Check the limits at the foot of the page before relying on that.</p>';
  }

  function renderTable() {
    var es = objEdges();
    var head = "<thead><tr><th>From</th><th>To</th><th>Status</th><th>Sources</th></tr></thead>";
    if (!es.length) { $("#table").innerHTML = head + '<tbody><tr><td colspan="4">No links in this objective.</td></tr></tbody>'; return; }
    $("#table").innerHTML = head + "<tbody>" + es.map(function (e) {
      return '<tr data-edge-open="' + e.id + '" tabindex="0"><td>' + esc(nodeLabel(e.a)) + " <span class=\"meta\">(" + esc(fwName(nodes[e.a].framework)) + ")</span></td><td>" +
        esc(nodeLabel(e.b)) + " <span class=\"meta\">(" + esc(fwName(nodes[e.b].framework)) + ")</span></td><td>" + badge(e.status) + "</td><td>" + sourceLinks(e.sources) + "</td></tr>";
    }).join("") + "</tbody>";
  }

  function renderFoot() {
    var h = "<h3>What the status labels mean</h3><ul>" + Object.keys(D.statuses).map(function (k) {
      return "<li><b>" + esc(D.statuses[k].label) + ".</b> " + esc(D.statuses[k].meaning) + "</li>";
    }).join("") + "</ul>";
    h += "<h3>Sources</h3><ul>" + Object.keys(D.sources).map(function (k) {
      var s = D.sources[k];
      return "<li><b>" + k + ".</b> <a href=\"" + esc(s.url) + "\" target=\"_blank\" rel=\"noopener\">" + esc(s.title) + "</a>. " + esc(s.access) + ". Used for: " + esc(s.used_for) + ".</li>";
    }).join("") + "</ul>";
    h += "<h3>Limits</h3><ul>" + D.out_of_scope.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") +
      "<li>A mapping shows overlap. It does not show that meeting one requirement meets another, and published mappings are usually one-directional.</li>" +
      "<li>Licensed standards (ISO, AICPA) appear as IDs and short titles only. Summaries are the author's own words.</li></ul>";
    $("#foot-body").innerHTML = h;
    $("#notice").textContent = D.meta.notice + " Data version " + D.meta.version + ".";
  }

  // ---------- export ----------
  function download(name, text, type) {
    var blob = new Blob([text], { type: type });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function csvCell(v) { return '"' + String(v).replace(/"/g, '""') + '"'; }

  function exportCsv() {
    var o = curObj();
    var rows = [["objective", "from_framework", "from_id", "from_title", "to_framework", "to_id", "to_title", "status", "sources", "note_or_rationale"]];
    objEdges().forEach(function (e) {
      rows.push([o.id, fwName(nodes[e.a].framework), nodes[e.a].ref, nodes[e.a].title, fwName(nodes[e.b].framework), nodes[e.b].ref, nodes[e.b].title,
        e.status, e.sources.join(" "), e.note || e.rationale || ""]);
    });
    download("crosswalk-" + o.id + ".csv", rows.map(function (r) { return r.map(csvCell).join(","); }).join("\n") + "\n", "text/csv");
  }

  function exportMd() {
    var o = curObj();
    var es = objEdges();
    var L = [];
    L.push("# Access control crosswalk: " + o.title, "", "**Question:** " + o.question, "",
      "> Prototype with hand-scoped data (version " + D.meta.version + "). Not audit advice. Read the status column before relying on any link.", "",
      "## Links", "", "| From | To | Status | Sources | Note |", "|---|---|---|---|---|");
    es.forEach(function (e) {
      L.push("| " + nodeLabel(e.a) + " (" + fwName(nodes[e.a].framework) + ") | " + nodeLabel(e.b) + " (" + fwName(nodes[e.b].framework) + ") | " +
        statusLabel(e.status) + " | " + e.sources.join(", ") + " | " + (e.note || e.rationale || "") + " |");
    });
    L.push("", "## Where the frameworks differ", "");
    o.differences.forEach(function (t) { L.push("- " + t); });
    L.push("", "## Evidence that can serve more than one framework", "");
    var ev = D.evidence.filter(function (e) { return e.supports.indexOf(o.id) > -1; });
    if (ev.length) ev.forEach(function (e) { L.push("- " + e.title); }); else L.push("- None defined.");
    L.push("", "_Evidence types are illustrations by the author, not requirements from any standard._", "", "## Known gaps", "");
    var set = objNodeSet();
    var gl = D.known_gaps.filter(function (g) { return g.nodes.some(function (id) { return set.has(id); }); });
    if (gl.length) gl.forEach(function (g) { L.push("- " + g.text); }); else L.push("- None flagged.");
    L.push("", "## Status labels", "");
    Object.keys(D.statuses).forEach(function (k) { L.push("- **" + D.statuses[k].label + ":** " + D.statuses[k].meaning); });
    L.push("", "## Sources", "");
    var used = {};
    es.forEach(function (e) { e.sources.forEach(function (s) { used[s] = true; }); });
    Object.keys(used).forEach(function (k) { L.push("- " + k + ": " + D.sources[k].title + " (" + D.sources[k].url + "). " + D.sources[k].access + "."); });
    download("crosswalk-" + o.id + ".md", L.join("\n") + "\n", "text/markdown");
  }

  // ---------- search ----------
  function search(q) {
    q = q.trim().toLowerCase();
    var box = $("#results");
    if (q.length < 2) { box.innerHTML = ""; return; }
    var hits = D.nodes.filter(function (n) {
      return (n.ref + " " + n.title + " " + n.plain + " " + (n.keywords || "")).toLowerCase().indexOf(q) > -1;
    }).slice(0, 8);
    box.innerHTML = hits.length ? hits.map(function (n) {
      return '<li><button type="button" data-pick="' + esc(n.id) + '"><span class="rid">' + esc(n.ref) + " " + esc(n.title) + '</span><span class="rfw">' + esc(fwName(n.framework)) + "</span></button></li>";
    }).join("") : '<li class="empty" style="padding:8px 4px">No control matches. Try a shorter term or a control ID.</li>';
  }

  function pickNode(id) {
    var cur = curObj();
    if (cur.nodes.indexOf(id) === -1) {
      var o = D.objectives.filter(function (ob) { return ob.nodes.indexOf(id) > -1; })[0];
      if (o) state.obj = o.id;
    }
    state.sel = { type: "node", id: id };
    $("#results").innerHTML = "";
    $("#q").value = "";
    render();
    var el = $('[data-node="' + cssEsc(id) + '"]');
    if (el) el.scrollIntoView({ block: "center", behavior: "auto" });
  }

  // ---------- main ----------
  function render() {
    renderRail(); renderHead(); renderBoard(); renderDetail();
    renderDifferences(); renderEvidence(); renderGaps(); renderTable();
    requestAnimationFrame(drawCables);
  }

  document.addEventListener("click", function (ev) {
    var t = ev.target;
    var ob = t.closest("[data-obj]");
    if (ob) { state.obj = ob.getAttribute("data-obj"); state.sel = null; render(); return; }
    var nd = t.closest(".node");
    if (nd) {
      var id = nd.getAttribute("data-node");
      state.sel = state.sel && state.sel.type === "node" && state.sel.id === id ? null : { type: "node", id: id };
      render(); return;
    }
    var eg = t.closest("[data-edge]");
    if (eg) { state.sel = { type: "edge", id: eg.getAttribute("data-edge") }; render(); return; }
    var eo = t.closest("[data-edge-open]");
    if (eo) { state.sel = { type: "edge", id: eo.getAttribute("data-edge-open") }; render(); $("#detail").scrollIntoView({ behavior: "auto" }); return; }
    var pk = t.closest("[data-pick]");
    if (pk) { pickNode(pk.getAttribute("data-pick")); return; }
  });
  document.addEventListener("keydown", function (ev) {
    if ((ev.key === "Enter" || ev.key === " ") && ev.target.matches && ev.target.matches("tr[data-edge-open]")) {
      ev.preventDefault();
      state.sel = { type: "edge", id: ev.target.getAttribute("data-edge-open") };
      render();
    }
  });
  $("#q").addEventListener("input", function (e) { search(e.target.value); });
  $("#export-md").addEventListener("click", exportMd);
  $("#export-csv").addEventListener("click", exportCsv);
  window.addEventListener("resize", function () { requestAnimationFrame(drawCables); });

  renderLegend();
  renderFoot();
  render();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { requestAnimationFrame(drawCables); });
  window.__crosswalk = { state: state, render: render, edges: edges, objEdges: objEdges, derivedFor: derivedFor };
})();
