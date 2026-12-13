/* TSLA–SPCX split calculator. All math runs in the browser. */
(function () {
  "use strict";

  var DEFAULTS = { PT: 349.15, PS: 140.54, p: 35, r: 2.75, sr: 0.30, dn: 0, dl: 20, h: 60, w0: 50, sd: 40, g: 2.5, k: 35 };

  var PRESETS = [
    { id: "current", label: "Current Market (2.48:1)", note: "Public closing prices as of Dec 11, 2026, with neutral illustrative assumptions.",
      v: {} },
    { id: "high", label: "High Ratio (5:1)", note: "TSLA priced so the ratio is 5:1, with a higher expected exchange ratio and wider uncertainty.",
      v: { PT: 702.70, PS: 140.54, p: 35, r: 3.50, sr: 0.45, dn: -5, dl: 5 } },
    { id: "merger", label: "Merger Likely", note: "A 75% chance of a merger within the horizon, with a tighter range on the exchange ratio.",
      v: { p: 75, r: 2.75, sr: 0.20 } },
    { id: "standalone", label: "Standalone Only", note: "No merger expected; the tilt comes only from the no-merger view, with most of the long-term thesis counted.",
      v: { p: 0, dn: 0, dl: 30, h: 70 } }
  ];

  var IDS = Object.keys(DEFAULTS);
  var FMT = {
    p: function (v) { return v.toFixed(0) + "%"; },
    r: function (v) { return v.toFixed(2) + " : 1"; },
    sr: function (v) { return "\u00B1" + v.toFixed(2); },
    dn: function (v) { return pctSigned(v); },
    dl: function (v) { return pctSigned(v); },
    h: function (v) { return v.toFixed(0) + "%"; },
    w0: function (v) { return v.toFixed(0) + "% TSLA"; },
    sd: function (v) { return v.toFixed(0) + "%"; },
    g: function (v) { return v.toFixed(1); },
    k: function (v) { return v.toFixed(0) + "%"; }
  };

  function $(id) { return document.getElementById(id); }
  function pctSigned(v) { return (v > 0 ? "+" : v < 0 ? "\u2212" : "") + Math.abs(v).toFixed(0) + "%"; }
  function num(v, d) { return (v >= 0 ? "" : "\u2212") + Math.abs(v).toFixed(d); }
  function clamp(x, lo, hi) { return Math.min(hi, Math.max(lo, x)); }

  function readInputs() {
    var s = {};
    IDS.forEach(function (id) {
      var v = parseFloat($(id).value);
      s[id] = isFinite(v) ? v : DEFAULTS[id];
    });
    if (!(s.PT > 0)) s.PT = DEFAULTS.PT;
    if (!(s.PS > 0)) s.PS = DEFAULTS.PS;
    return s;
  }

  // Core model. Percent-type inputs arrive in percent units.
  function model(s, m) {
    var p = s.p / 100, h = s.h / 100, w0 = s.w0 / 100, k = s.k / 100;
    var dn = s.dn / 100, dl = s.dl / 100, sd = s.sd / 100;
    var muM = Math.log(s.r / m);
    var muN = dn + h * dl;
    var mu = p * muM + (1 - p) * muN;
    var varR = Math.pow(s.sr / s.r, 2);
    var vM = p * varR;
    var vN = (1 - p) * sd * sd;
    var vD = p * (1 - p) * Math.pow(muM - muN, 2);
    var s2 = vM + vN + vD;
    var rawTilt = s2 > 0 ? k * mu / (s.g * s2) : 0;
    var w = clamp(w0 + rawTilt, 0, 1);
    return { m: m, muM: muM, muN: muN, mu: mu, varR: varR, vM: vM, vN: vN, vD: vD, s2: s2, sigma: Math.sqrt(s2), rawTilt: rawTilt, w: w, w0: w0 };
  }

  function setPreset(preset) {
    var vals = Object.assign({}, DEFAULTS, preset.v);
    IDS.forEach(function (id) { $(id).value = vals[id]; });
    Array.prototype.forEach.call(document.querySelectorAll("#presets button"), function (b) {
      b.setAttribute("aria-pressed", b.dataset.id === preset.id ? "true" : "false");
    });
    $("preset-note").textContent = preset.note;
    update();
  }

  function clearPresetHighlight() {
    Array.prototype.forEach.call(document.querySelectorAll("#presets button"), function (b) { b.setAttribute("aria-pressed", "false"); });
    $("preset-note").textContent = "Custom inputs.";
  }

  function update() {
    var s = readInputs();
    var m = s.PT / s.PS;
    var o = model(s, m);

    Object.keys(FMT).forEach(function (id) { $(id + "-val").textContent = FMT[id](s[id]); });
    $("m-out").textContent = m.toFixed(2) + " : 1";

    var tPct = o.w * 100;
    $("out-tsla").textContent = tPct.toFixed(1) + "%";
    $("out-spcx").textContent = (100 - tPct).toFixed(1) + "%";
    $("bar-tsla").style.width = tPct + "%";
    $("bar-spcx").style.width = (100 - tPct) + "%";
    $("bar-base").style.left = (o.w0 * 100) + "%";
    $("splitbar").setAttribute("aria-label", "Suggested split: " + tPct.toFixed(1) + "% TSLA, " + (100 - tPct).toFixed(1) + "% SPCX");

    var tiltPts = (o.w - o.w0) * 100;
    $("out-tilt").textContent = (tiltPts > 0.05 ? "+" : tiltPts < -0.05 ? "\u2212" : "") + Math.abs(tiltPts).toFixed(1) + " pts";
    $("out-mu").textContent = num(o.mu * 100, 1) + "%";
    $("out-sigma").textContent = (o.sigma * 100).toFixed(1) + "%";
    $("out-m").textContent = m.toFixed(2) + " : 1";

    var dir = tiltPts > 0.05 ? "toward TSLA" : tiltPts < -0.05 ? "toward SPCX" : "not at all (hold the baseline)";
    var clipped = Math.abs((o.w0 + o.rawTilt) - o.w) > 1e-9 ? " The raw tilt would go past 0% or 100%, so it is clipped." : "";
    $("verdict").textContent = "With these inputs, the blend of the merger and no-merger worlds gives an expected edge of " +
      num(o.mu * 100, 1) + "% in log terms, so the formula leans " + dir + " from a " + (o.w0 * 100).toFixed(0) + "% TSLA baseline." + clipped;

    $("b-mum").textContent = num(o.muM * 100, 2) + "%";
    $("b-mun").textContent = num(o.muN * 100, 2) + "%";
    $("b-mu").textContent = num(o.mu * 100, 2) + "%";
    $("b-var").textContent = o.varR.toFixed(4);
    $("b-vm").textContent = o.vM.toFixed(4);
    $("b-vn").textContent = o.vN.toFixed(4);
    $("b-vd").textContent = o.vD.toFixed(4);
    $("b-s2").textContent = o.s2.toFixed(4);
    $("b-tilt").textContent = num(o.rawTilt * 100, 1) + " pts";
    $("b-w").textContent = tPct.toFixed(1) + "%";

    drawChart(s, m);
    updateRebalance(s, o);
  }

  function drawChart(s, mCur) {
    var svg = $("chart");
    var W = 640, H = 340, L = 52, R = 18, T = 22, B = 44;
    var x0 = 1.5, x1 = 6.0;
    var X = function (m) { return L + (m - x0) / (x1 - x0) * (W - L - R); };
    var Y = function (w) { return T + (1 - w) * (H - T - B); };
    var parts = [];
    for (var g = 0; g <= 100; g += 25) {
      parts.push('<line class="grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(g / 100) + '" y2="' + Y(g / 100) + '"/>');
      parts.push('<text x="' + (L - 8) + '" y="' + (Y(g / 100) + 4) + '" text-anchor="end">' + g + '%</text>');
    }
    for (var t = 1.5; t <= 6.0 + 1e-9; t += 0.5) {
      parts.push('<text x="' + X(t) + '" y="' + (H - B + 18) + '" text-anchor="middle">' + t.toFixed(1) + '</text>');
    }
    parts.push('<line class="axis" x1="' + L + '" x2="' + (W - R) + '" y1="' + (H - B) + '" y2="' + (H - B) + '"/>');
    parts.push('<line class="axis" x1="' + L + '" x2="' + L + '" y1="' + T + '" y2="' + (H - B) + '"/>');
    parts.push('<text x="' + ((L + W - R) / 2) + '" y="' + (H - 6) + '" text-anchor="middle">Market ratio m = TSLA price \u00F7 SPCX price</text>');
    parts.push('<text transform="translate(14 ' + ((T + H - B) / 2) + ') rotate(-90)" text-anchor="middle">Suggested TSLA weight w*</text>');

    parts.push('<line class="base-line" x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(s.w0 / 100) + '" y2="' + Y(s.w0 / 100) + '"/>');

    var d = [];
    for (var i = 0; i <= 180; i++) {
      var m = x0 + (x1 - x0) * i / 180;
      d.push((i ? "L" : "M") + X(m).toFixed(1) + " " + Y(model(s, m).w).toFixed(1));
    }
    parts.push('<path class="curve" d="' + d.join(" ") + '"/>');

    function marker(m, cls, dot, label, dy) {
      if (m < x0 || m > x1) {
        return '<text x="' + (m < x0 ? L + 4 : W - R - 4) + '" y="' + (T + 12 + dy) + '" text-anchor="' + (m < x0 ? "start" : "end") + '">' + label + ' (' + m.toFixed(2) + ') is outside 1.5\u20136.0</text>';
      }
      var w = model(s, m).w;
      var anchor = X(m) > W - 130 ? "end" : "start";
      var lx = anchor === "end" ? X(m) - 6 : X(m) + 6;
      return '<line class="' + cls + '" x1="' + X(m) + '" x2="' + X(m) + '" y1="' + T + '" y2="' + (H - B) + '"/>' +
        '<circle class="' + dot + '" cx="' + X(m) + '" cy="' + Y(w) + '" r="5"/>' +
        '<text x="' + lx + '" y="' + clamp(Y(w) + dy, T + 10, H - B - 4) + '" text-anchor="' + anchor + '">' + label + ' ' + m.toFixed(2) + ' \u2192 ' + (w * 100).toFixed(1) + '%</text>';
    }
    parts.push(marker(5.0, "mk-5", "dot-5", "5:1", 18));
    parts.push(marker(mCur, "mk-cur", "dot-cur", "Current", -10));
    svg.innerHTML = parts.join("");
  }

  function updateRebalance(s, o) {
    var out = $("reb-out");
    var tv = $("reb-t").value.trim(), sv = $("reb-s").value.trim();
    if (tv === "" || sv === "") { out.innerHTML = '<p class="muted">Enter both share counts to see the result.</p>'; return; }
    var nt = parseFloat(tv), ns = parseFloat(sv);
    if (!(nt >= 0) || !(ns >= 0)) { out.innerHTML = '<p class="muted">Enter non-negative share counts.</p>'; return; }
    var vt = nt * s.PT, vs = ns * s.PS, total = vt + vs;
    if (total <= 0) { out.innerHTML = '<p class="muted">Enter at least some shares.</p>'; return; }
    var fmt$ = function (x) { return "$" + x.toLocaleString("en-US", { maximumFractionDigits: 0 }); };
    var fmtN = function (x) { return x.toLocaleString("en-US", { maximumFractionDigits: 2 }); };
    var curW = vt / total;
    var targetT = o.w * total;
    var move = targetT - vt; // positive: buy TSLA with SPCX proceeds; negative: sell TSLA for SPCX
    var html = '<div class="table-wrap"><table><tbody>' +
      '<tr><th scope="row">TSLA value (' + fmtN(nt) + ' \u00D7 $' + s.PT.toFixed(2) + ')</th><td class="num">' + fmt$(vt) + '</td></tr>' +
      '<tr><th scope="row">SPCX value (' + fmtN(ns) + ' \u00D7 $' + s.PS.toFixed(2) + ')</th><td class="num">' + fmt$(vs) + '</td></tr>' +
      '<tr><th scope="row">Combined value</th><td class="num">' + fmt$(total) + '</td></tr>' +
      '<tr><th scope="row">Current split</th><td class="num">' + (curW * 100).toFixed(1) + '% TSLA / ' + ((1 - curW) * 100).toFixed(1) + '% SPCX</td></tr>' +
      '<tr><th scope="row">Suggested split</th><td class="num">' + (o.w * 100).toFixed(1) + '% TSLA / ' + ((1 - o.w) * 100).toFixed(1) + '% SPCX</td></tr>';
    var action;
    if (Math.abs(move) < 0.005) {
      action = "You are already at the suggested split.";
    } else if (move < 0) {
      action = "To reach the suggested split: sell about " + fmtN(-move / s.PT) + " TSLA shares (" + fmt$(-move) + ") and buy about " + fmtN(-move / s.PS) + " SPCX shares.";
    } else {
      action = "To reach the suggested split: sell about " + fmtN(move / s.PS) + " SPCX shares (" + fmt$(move) + ") and buy about " + fmtN(move / s.PT) + " TSLA shares.";
    }
    html += '</tbody></table></div><p style="margin-top:10px">' + action + '</p>' +
      '<p class="muted small">Ignores trading costs, taxes, fractional-share limits and lot sizes. Illustrative only, not investment advice.</p>';
    out.innerHTML = html;
  }

  function init() {
    var box = $("presets");
    PRESETS.forEach(function (p) {
      var b = document.createElement("button");
      b.type = "button"; b.textContent = p.label; b.dataset.id = p.id; b.setAttribute("aria-pressed", "false");
      b.addEventListener("click", function () { setPreset(p); });
      box.appendChild(b);
    });
    IDS.forEach(function (id) {
      $(id).addEventListener("input", function () { clearPresetHighlight(); update(); });
    });
    $("reb-t").addEventListener("input", update);
    $("reb-s").addEventListener("input", update);
    setPreset(PRESETS[0]);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
