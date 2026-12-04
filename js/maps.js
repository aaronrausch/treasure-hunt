/* Treasure Hunt — map art.
   Each map is a line drawing in ink on warm paper, drawn inside a box.
   Positions use u (0 = left, 1 = right) and v (0 = bottom, 1 = top). */
(function () {
  'use strict';

  var INK = '#1B2A41';
  var LAND = '#F2EBD7';
  var LIGHT = '#FCF8EE';
  var WATER = '#D4E6EE';
  var STREAM = '#A9CEDE';
  var ROAD = '#E6D8B6';
  var SAND = '#EADCB3';
  var FIELD = '#EAE1C3';
  var LAMP = '#FFE38A';

  var uid = 0;

  /* ---------- helpers ---------- */

  function r1(n) { return Math.round(n * 10) / 10; }
  function pt(p) { return r1(p[0]) + ',' + r1(p[1]); }

  function mapper(box) {
    return function (u, v) { return [box.x + u * box.w, box.y + (1 - v) * box.h]; };
  }

  function bezierSegs(pts, closed) {
    var n = pts.length, segs = [];
    function get(k) { return closed ? pts[((k % n) + n) % n] : pts[Math.max(0, Math.min(n - 1, k))]; }
    var count = closed ? n : n - 1;
    for (var k = 0; k < count; k++) {
      var p0 = get(k - 1), p1 = get(k), p2 = get(k + 1), p3 = get(k + 2);
      segs.push([
        p1,
        [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6],
        [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6],
        p2
      ]);
    }
    return segs;
  }

  function spline(pts, closed) {
    var d = 'M' + pt(pts[0]);
    bezierSegs(pts, closed).forEach(function (s) {
      d += ' C' + pt(s[1]) + ' ' + pt(s[2]) + ' ' + pt(s[3]);
    });
    return closed ? d + ' Z' : d;
  }

  function sample(pts, closed, per) {
    per = per || 14;
    var out = [];
    bezierSegs(pts, closed).forEach(function (s) {
      for (var i = 0; i < per; i++) {
        var t = i / per, m = 1 - t;
        out.push([
          m * m * m * s[0][0] + 3 * m * m * t * s[1][0] + 3 * m * t * t * s[2][0] + t * t * t * s[3][0],
          m * m * m * s[0][1] + 3 * m * m * t * s[1][1] + 3 * m * t * t * s[2][1] + t * t * t * s[3][1]
        ]);
      }
    });
    return out;
  }

  function inPoly(p, poly) {
    var inside = false;
    for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      var xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
      if (((yi > p[1]) !== (yj > p[1])) && (p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }

  function mapPts(box, pts) {
    var P = mapper(box);
    return pts.map(function (p) { return P(p[0], p[1]); });
  }

  /* Place a symbol. Symbols are drawn about 100 units tall with (0,0) at the bottom middle. */
  function place(body, box, u, v, size, rot) {
    var P = mapper(box), p = P(u, v);
    var k = (size * box.w) / 100;
    return '<g transform="translate(' + pt(p) + ') scale(' + k.toFixed(4) + ')' + (rot ? ' rotate(' + rot + ')' : '') +
      '" stroke-width="' + (box.sw / k).toFixed(3) + '">' + body + '</g>';
  }

  function inkGroup(box, opacity, body) {
    return '<g stroke="' + INK + '" stroke-width="' + box.sw + '" stroke-linecap="round" stroke-linejoin="round" fill="none" opacity="' + opacity + '">' + body + '</g>';
  }

  function stroke(box, pts, color, width, extra) {
    return '<path d="' + spline(mapPts(box, pts), false) + '" fill="none" stroke="' + color + '" stroke-width="' + r1(width * box.w) + '" stroke-linecap="round" stroke-linejoin="round"' + (extra || '') + '/>';
  }

  function field(box, q, rows) {
    var a = mapPts(box, q);
    var s = '<path d="M' + pt(a[0]) + ' L' + pt(a[1]) + ' L' + pt(a[2]) + ' L' + pt(a[3]) + ' Z" fill="' + FIELD + '"/>';
    for (var i = 1; i < rows; i++) {
      var t = i / rows;
      var p1 = [a[0][0] + (a[3][0] - a[0][0]) * t, a[0][1] + (a[3][1] - a[0][1]) * t];
      var p2 = [a[1][0] + (a[2][0] - a[1][0]) * t, a[1][1] + (a[2][1] - a[1][1]) * t];
      s += '<path d="M' + pt(p1) + ' L' + pt(p2) + '"/>';
    }
    return s;
  }

  /* Land with a sand band just inside the shore. */
  function landShape(box, pts, sandWidth) {
    var d = spline(mapPts(box, pts), true);
    var id = 'thc' + (++uid);
    return '<clipPath id="' + id + '"><path d="' + d + '"/></clipPath>' +
      '<path d="' + d + '" fill="' + LAND + '"/>' +
      '<path d="' + d + '" fill="none" stroke="' + SAND + '" stroke-width="' + r1(sandWidth * box.w) + '" clip-path="url(#' + id + ')"/>' +
      '<path d="' + d + '" fill="none" stroke="#FFFFFF" stroke-opacity="0.75" stroke-width="' + r1(0.006 * box.w) + '" stroke-dasharray="' + r1(0.02 * box.w) + ' ' + r1(0.016 * box.w) + '" transform="' + grow(box, pts, 1.035) + '"/>';
  }

  function grow(box, pts, f) {
    var a = mapPts(box, pts), cx = 0, cy = 0;
    a.forEach(function (p) { cx += p[0]; cy += p[1]; });
    cx /= a.length; cy /= a.length;
    return 'translate(' + r1(cx) + ',' + r1(cy) + ') scale(' + f + ') translate(' + r1(-cx) + ',' + r1(-cy) + ')';
  }

  /* ---------- symbols (about 100 units tall, origin at the bottom middle) ---------- */

  function windmill(rot) {
    var s = '<path d="M-13,0 L-8,-56 L8,-56 L13,0 Z" fill="' + LAND + '"/>' +
      '<path d="M-10.5,-55 Q0,-71 10.5,-55 Z" fill="' + LAND + '"/>' +
      '<path d="M-4,0 L-4,-11 Q0,-16 4,-11 L4,0"/>' +
      '<path d="M-2.5,-40 h5 v7 h-5 Z"/>';
    for (var q = 0; q < 4; q++) {
      var a = ((rot + q * 90) * Math.PI) / 180;
      var dx = Math.cos(a), dy = -Math.sin(a), nx = -dy, ny = dx;
      var at = function (r, o) { return [dx * r + nx * o, -60 + dy * r + ny * o]; };
      s += '<path d="M' + pt(at(0, 0)) + ' L' + pt(at(47, 0)) + '"/>';
      s += '<path d="M' + pt(at(10, 0)) + ' L' + pt(at(45, 0)) + ' L' + pt(at(45, 10)) + ' L' + pt(at(10, 10)) + ' Z" fill="' + LIGHT + '"/>';
      s += '<path d="M' + pt(at(10, 5)) + ' L' + pt(at(45, 5)) + '"/>';
      for (var r = 19; r < 45; r += 9) s += '<path d="M' + pt(at(r, 0)) + ' L' + pt(at(r, 10)) + '"/>';
    }
    return s + '<circle cx="0" cy="-60" r="3.4" fill="' + INK + '" stroke="none"/>';
  }

  var INN =
    '<path d="M14,-44 V-58 H21 V-44" fill="' + LAND + '"/>' +
    '<path d="M-30,0 V-36 H30 V0 Z" fill="' + LAND + '"/>' +
    '<path d="M-37,-34 L0,-61 L37,-34 Z" fill="' + LAND + '"/>' +
    '<path d="M-6,0 V-18 H6 V0"/>' +
    '<path d="M-24,-29 h10 v9 h-10 Z M14,-29 h10 v9 h-10 Z" fill="' + LIGHT + '"/>' +
    '<path d="M43,0 V-47 M43,-45 H58 M47,-45 V-39 M56,-45 V-39"/>' +
    '<path d="M45,-39 h13 v10 h-13 Z" fill="' + LIGHT + '"/>';

  var SHEEP =
    '<path d="M-9,-7 V0 M-4,-6 V0 M5,-6 V0 M10,-7 V0"/>' +
    '<path d="M-14,-12 C-17,-20 -9,-25 -4,-21 C-1,-27 7,-26 9,-21 C15,-23 18,-14 13,-9 C12,-4 5,-4 1,-6 C-3,-3 -11,-3 -12,-8 C-16,-8 -17,-11 -14,-12 Z" fill="' + LIGHT + '"/>' +
    '<ellipse cx="15.5" cy="-15" rx="4.6" ry="3.6" fill="' + INK + '" stroke="none"/>';

  var TREE =
    '<path d="M0,0 V-40"/>' +
    '<path d="M-6,-38 C-27,-36 -33,-57 -20,-65 C-26,-84 -5,-96 7,-85 C20,-97 40,-80 29,-65 C39,-52 26,-34 8,-38 Z" fill="' + LAND + '"/>';

  var PINE =
    '<path d="M0,0 V-14"/>' +
    '<path d="M-28,-12 L0,-62 L28,-12 Z" fill="' + LAND + '"/>' +
    '<path d="M-21,-42 L0,-98 L21,-42 Z" fill="' + LAND + '"/>';

  var PALM =
    '<path d="M-3,0 C1,-30 -4,-58 -11,-80 L-5,-81 C3,-58 8,-30 5,0 Z" fill="' + LAND + '"/>' +
    '<path d="M-2,-14 L5,-15 M-2,-28 L5,-30 M-3,-42 L4,-45 M-5,-56 L2,-59 M-7,-68 L-1,-71"/>' +
    '<path d="M-8,-81 Q-26,-96 -46,-82 Q-27,-86 -8,-81 Z" fill="' + LIGHT + '"/>' +
    '<path d="M-8,-81 Q-24,-108 -40,-106 Q-22,-98 -8,-81 Z" fill="' + LIGHT + '"/>' +
    '<path d="M-8,-81 Q0,-110 18,-106 Q0,-99 -8,-81 Z" fill="' + LIGHT + '"/>' +
    '<path d="M-8,-81 Q14,-96 34,-84 Q12,-86 -8,-81 Z" fill="' + LIGHT + '"/>' +
    '<path d="M-8,-81 Q10,-80 24,-62 Q4,-74 -8,-81 Z" fill="' + LIGHT + '"/>' +
    '<path d="M-8,-81 Q-24,-78 -34,-60 Q-20,-74 -8,-81 Z" fill="' + LIGHT + '"/>' +
    '<circle cx="-5" cy="-77" r="3" fill="' + INK + '" stroke="none"/><circle cx="-11" cy="-76" r="3" fill="' + INK + '" stroke="none"/>';

  var SHIP =
    '<path d="M0,-28 V-104"/>' +
    '<path d="M-24,-97 H24 Q27,-83 24,-69 H-24 Q-21,-83 -24,-97 Z" fill="' + LIGHT + '"/>' +
    '<path d="M-31,-65 H31 Q34,-51 31,-37 H-31 Q-28,-51 -31,-65 Z" fill="' + LIGHT + '"/>' +
    '<path d="M0,-104 L15,-100 L0,-96 Z" fill="' + LIGHT + '"/>' +
    '<path d="M-48,-30 H48 L35,-8 H-35 Z" fill="' + LAND + '"/>' +
    '<path d="M-41,-20 H41"/>' +
    '<path d="M-52,1 q8.7,-6 17.3,0 t17.3,0 t17.3,0 t17.3,0 t17.3,0 t17.3,0"/>';

  var WRECK =
    '<g transform="rotate(-14)">' +
    '<path d="M-48,-30 H48 L35,-8 H-35 Z" fill="' + LAND + '"/>' +
    '<path d="M-24,-30 V-10 M-2,-30 V-8 M20,-30 V-9"/>' +
    '<path d="M-6,-30 L-13,-72 M-13,-72 L-3,-80 M-12,-62 L8,-58"/>' +
    '<path d="M24,-30 L37,-46 L44,-37"/>' +
    '</g>';

  var LIGHTHOUSE =
    '<path d="M-16,0 L-10,-66 H10 L16,0 Z" fill="' + LIGHT + '"/>' +
    '<path d="M-14.6,-16 L-13.3,-30 H13.3 L14.6,-16 Z" fill="' + INK + '" fill-opacity="0.55"/>' +
    '<path d="M-12.1,-44 L-11,-56 H11 L12.1,-44 Z" fill="' + INK + '" fill-opacity="0.55"/>' +
    '<path d="M-14,-71 H14 V-66 H-14 Z" fill="' + LAND + '"/>' +
    '<path d="M-8,-85 H8 V-71 H-8 Z" fill="' + LAMP + '"/>' +
    '<path d="M-11,-85 L0,-96 L11,-85 Z" fill="' + LAND + '"/>' +
    '<path d="M-15,-82 L-28,-87 M-15,-75 L-28,-72 M15,-82 L28,-87 M15,-75 L28,-72"/>' +
    '<path d="M-4,0 V-10 Q0,-14 4,-10 V0"/>';

  function diamond(cx, cy, h) {
    return 'M' + (cx - h) + ',' + cy + ' L' + cx + ',' + (cy - h) + ' L' + (cx + h) + ',' + cy + ' L' + cx + ',' + (cy + h) + ' Z';
  }
  var FORT =
    '<path d="M-28,-78 H28 V-22 H-28 Z" fill="' + LAND + '"/>' +
    '<path d="' + diamond(-28, -78, 14) + ' ' + diamond(28, -78, 14) + ' ' + diamond(28, -22, 14) + ' ' + diamond(-28, -22, 14) + '" fill="' + LAND + '"/>' +
    '<path d="M-17,-67 H17 V-33 H-17 Z"/>' +
    '<path d="M0,-50 V-86"/>' +
    '<path d="M0,-86 L15,-81 L0,-76 Z" fill="' + LIGHT + '"/>';

  var HOUSE =
    '<path d="M-16,0 V-24 H16 V0 Z" fill="' + LAND + '"/>' +
    '<path d="M-21,-22 L0,-42 L21,-22 Z" fill="' + LAND + '"/>' +
    '<path d="M-4,0 V-11 H4 V0"/>' +
    '<path d="M7,-18 h6 v6 h-6 Z" fill="' + LIGHT + '"/>';

  var HUT =
    '<path d="M-17,0 V-18 H17 V0 Z" fill="' + LAND + '"/>' +
    '<path d="M-25,-16 L0,-47 L25,-16 Z" fill="' + LAND + '"/>' +
    '<path d="M-13,-22 L-6,-31 M0,-21 L0,-35 M13,-22 L6,-31"/>' +
    '<path d="M-5,0 V-11 H5 V0"/>';

  var MOUNTAIN =
    '<path d="M-70,0 L-18,-84 Q-10,-79 -2,-84 Q6,-79 14,-84 L70,0 Z" fill="' + LAND + '"/>' +
    '<path d="M-18,-84 Q-2,-91 14,-84"/>' +
    '<path d="M-44,-44 Q-34,-40 -27,-47 M6,-62 Q16,-55 28,-58 M-12,-26 Q0,-20 14,-26 M30,-30 Q38,-26 46,-31"/>';

  var CAVE =
    '<path d="M-42,0 Q-44,-34 -12,-43 Q20,-50 40,-24 Q47,-8 43,0 Z" fill="' + LAND + '"/>' +
    '<path d="M-13,0 Q-13,-21 1,-23 Q14,-21 14,0 Z" fill="' + INK + '" fill-opacity="0.75"/>' +
    '<path d="M-30,-14 Q-26,-22 -20,-24 M22,-30 Q28,-26 30,-18"/>';

  var ROCK = '<path d="M-15,0 Q-17,-11 -6,-15 Q4,-19 12,-11 Q17,-5 15,0 Z" fill="' + LAND + '"/>';
  var WAVES = '<path d="M-24,0 q6,-6 12,0 t12,0 t12,0 t12,0"/>';
  var TUFT = '<path d="M-5,0 Q-6,-6 -11,-10 M0,0 Q0,-8 1,-14 M5,0 Q7,-6 12,-9"/>';
  var BRIDGE =
    '<path d="M-26,0 Q0,-20 26,0 L26,-7 Q0,-27 -26,-7 Z" fill="' + LAND + '"/>' +
    '<path d="M-16,-11 V-19 M-5,-14 V-22 M6,-14 V-22 M17,-11 V-18"/>' +
    '<path d="M-26,-13 Q0,-31 26,-13"/>';

  /* ---------- Windmill Hills ---------- */

  var HILLS = {
    stream: [[0.655, 1.04], [0.63, 0.88], [0.69, 0.75], [0.655, 0.61], [0.71, 0.47], [0.81, 0.385], [0.91, 0.25], [1.04, 0.18]],
    road: [[-0.04, 0.2], [0.13, 0.26], [0.29, 0.36], [0.43, 0.49], [0.57, 0.555], [0.68, 0.6], [0.84, 0.675], [1.04, 0.74]],
    ridge1: [[0.0, 0.69], [0.14, 0.775], [0.28, 0.8], [0.41, 0.765], [0.55, 0.68]],
    ridge2: [[0.06, 0.86], [0.18, 0.925], [0.31, 0.945], [0.44, 0.91]]
  };

  function drawHills(box) {
    var s = '<rect x="' + box.x + '" y="' + box.y + '" width="' + box.w + '" height="' + box.h + '" fill="' + LAND + '"/>';
    s += stroke(box, HILLS.stream, STREAM, 0.026);
    s += stroke(box, HILLS.road, ROAD, 0.03);
    var ink = '';
    ink += field(box, [[0.04, 0.37], [0.24, 0.41], [0.22, 0.57], [0.02, 0.53]], 6);
    ink += field(box, [[0.77, 0.84], [0.95, 0.865], [0.94, 0.975], [0.76, 0.955]], 4);
    ink += '<path d="' + spline(mapPts(box, HILLS.road), false) + '" stroke-dasharray="' + r1(0.014 * box.w) + ' ' + r1(0.016 * box.w) + '" stroke-opacity="0.55"/>';
    ink += '<path d="' + spline(mapPts(box, HILLS.ridge1), false) + '"/>';
    ink += '<path d="' + spline(mapPts(box, HILLS.ridge2), false) + '"/>';
    ink += place(BRIDGE, box, 0.661, 0.575, 0.105, -14);
    ink += place(windmill(14), box, 0.15, 0.772, 0.12);
    ink += place(windmill(38), box, 0.28, 0.797, 0.145);
    ink += place(windmill(24), box, 0.41, 0.762, 0.12);
    ink += place(INN, box, 0.355, 0.262, 0.13);
    [[0.6, 0.2], [0.68, 0.135], [0.735, 0.235], [0.555, 0.1]].forEach(function (p) { ink += place(SHEEP, box, p[0], p[1], 0.14); });
    [[0.06, 0.08, 0.07], [0.135, 0.125, 0.06], [0.925, 0.545, 0.07], [0.865, 0.585, 0.06], [0.52, 0.855, 0.065], [0.3, 0.045, 0.055], [0.955, 0.075, 0.06]]
      .forEach(function (t) { ink += place(TREE, box, t[0], t[1], t[2]); });
    [[0.1, 0.24], [0.47, 0.17], [0.9, 0.44], [0.2, 0.63], [0.6, 0.38], [0.36, 0.6], [0.82, 0.77]].forEach(function (p) { ink += place(TUFT, box, p[0], p[1], 0.1); });
    return s + inkGroup(box, 0.74, ink);
  }

  /* ---------- Palm Island ---------- */

  var ISLAND = {
    land: [[0.14, 0.3], [0.1, 0.5], [0.15, 0.72], [0.28, 0.875], [0.46, 0.93], [0.63, 0.895], [0.8, 0.84], [0.92, 0.66], [0.9, 0.44], [0.845, 0.26], [0.68, 0.12], [0.48, 0.075], [0.28, 0.115]],
    lagoon: [[0.62, 0.5], [0.655, 0.6], [0.76, 0.625], [0.805, 0.53], [0.745, 0.44], [0.665, 0.44]],
    trail: [[0.45, 0.405], [0.47, 0.5], [0.5, 0.6], [0.515, 0.7]]
  };

  function drawIsland(box) {
    var s = '<rect x="' + box.x + '" y="' + box.y + '" width="' + box.w + '" height="' + box.h + '" fill="' + WATER + '"/>';
    s += landShape(box, ISLAND.land, 0.07);
    s += '<path d="' + spline(mapPts(box, ISLAND.lagoon), true) + '" fill="' + WATER + '"/>';
    var ink = '';
    ink += '<path d="' + spline(mapPts(box, ISLAND.land), true) + '"/>';
    ink += '<path d="' + spline(mapPts(box, ISLAND.lagoon), true) + '"/>';
    ink += '<path d="' + spline(mapPts(box, ISLAND.trail), false) + '" stroke-dasharray="' + r1(0.004 * box.w) + ' ' + r1(0.016 * box.w) + '" stroke-width="' + (box.sw * 1.5) + '"/>';
    ink += place(MOUNTAIN, box, 0.35, 0.6, 0.2);
    ink += place(CAVE, box, 0.53, 0.735, 0.09);
    ink += place(HUT, box, 0.445, 0.37, 0.12);
    ink += place(WRECK, box, 0.205, 0.17, 0.1);
    [[0.22, 0.34, 0.12], [0.3, 0.215, 0.1], [0.565, 0.165, 0.11], [0.83, 0.33, 0.11], [0.645, 0.775, 0.1], [0.19, 0.565, 0.1], [0.795, 0.705, 0.09]]
      .forEach(function (t) { ink += place(PALM, box, t[0], t[1], t[2]); });
    [[0.05, 0.88, 0.1], [0.94, 0.1, 0.1], [0.965, 0.9, 0.08]].forEach(function (t) { ink += place(ROCK, box, t[0], t[1], t[2]); });
    [[0.06, 0.16], [0.045, 0.64], [0.95, 0.8], [0.965, 0.4], [0.4, 0.03], [0.72, 0.975], [0.2, 0.965], [0.6, 0.03], [0.055, 0.4], [0.97, 0.6]]
      .forEach(function (p) { ink += place(WAVES, box, p[0], p[1], 0.085); });
    return s + inkGroup(box, 0.74, ink);
  }

  /* ---------- Harbor Coast ---------- */

  var COAST = {
    land: [[-0.06, -0.06], [0.8, -0.06], [0.785, 0.1], [0.845, 0.21], [0.75, 0.31], [0.63, 0.355], [0.6, 0.45], [0.655, 0.545], [0.765, 0.6], [0.805, 0.735], [0.725, 0.85], [0.765, 1.06], [-0.06, 1.06]],
    river: [[0.07, 1.04], [0.15, 0.88], [0.29, 0.79], [0.37, 0.655], [0.49, 0.535], [0.625, 0.47]],
    road: [[0.29, 0.2], [0.35, 0.25], [0.43, 0.29], [0.47, 0.3]]
  };

  function drawCoast(box) {
    var s = '<rect x="' + box.x + '" y="' + box.y + '" width="' + box.w + '" height="' + box.h + '" fill="' + WATER + '"/>';
    s += landShape(box, COAST.land, 0.06);
    s += stroke(box, COAST.river, STREAM, 0.024);
    s += stroke(box, COAST.road, ROAD, 0.022);
    var P = mapper(box);
    var ink = '';
    ink += '<path d="' + spline(mapPts(box, COAST.land), true) + '"/>';
    ink += field(box, [[0.25, 0.43], [0.38, 0.455], [0.37, 0.57], [0.24, 0.55]], 5);
    // piers
    [[0.598, 0.405, 0.695, 0.425], [0.612, 0.49, 0.69, 0.51]].forEach(function (d) {
      var a = P(d[0], d[1]), b = P(d[2], d[3]);
      ink += '<path d="M' + pt([a[0], a[1]]) + ' L' + pt([b[0], a[1]]) + ' L' + pt([b[0], b[1]]) + ' L' + pt([a[0], b[1]]) + ' Z" fill="' + LAND + '"/>';
      for (var x = a[0] + 0.014 * box.w; x < b[0]; x += 0.014 * box.w) ink += '<path d="M' + pt([x, a[1]]) + ' L' + pt([x, b[1]]) + '" stroke-opacity="0.6"/>';
    });
    ink += place(FORT, box, 0.27, 0.095, 0.16);
    [[0.385, 0.385, 0.09], [0.44, 0.325, 0.1], [0.505, 0.37, 0.09], [0.535, 0.285, 0.1], [0.465, 0.235, 0.09]]
      .forEach(function (h) { ink += place(HOUSE, box, h[0], h[1], h[2]); });
    ink += place(SHIP, box, 0.715, 0.432, 0.085);
    ink += place(SHIP, box, 0.91, 0.62, 0.11);
    ink += place(SHIP, box, 0.925, 0.135, 0.1);
    ink += place(LIGHTHOUSE, box, 0.735, 0.735, 0.12);
    [[0.08, 0.6, 0.065], [0.14, 0.655, 0.07], [0.07, 0.715, 0.06], [0.2, 0.585, 0.06], [0.13, 0.53, 0.06], [0.24, 0.68, 0.055], [0.03, 0.5, 0.06]]
      .forEach(function (t) { ink += place(PINE, box, t[0], t[1], t[2]); });
    ink += place(ROCK, box, 0.885, 0.775, 0.08);
    [[0.9, 0.4], [0.955, 0.85], [0.875, 0.035], [0.97, 0.29], [0.86, 0.96]].forEach(function (p) { ink += place(WAVES, box, p[0], p[1], 0.08); });
    [[0.1, 0.27], [0.55, 0.12], [0.33, 0.73], [0.6, 0.7], [0.15, 0.4]].forEach(function (p) { ink += place(TUFT, box, p[0], p[1], 0.1); });
    return s + inkGroup(box, 0.74, ink);
  }

  /* ---------- land tests (where treasure may be buried) ---------- */

  var islandPoly = sample(ISLAND.land, true);
  var lagoonPoly = sample(ISLAND.lagoon, true);
  var coastPoly = sample(COAST.land, true);

  function solid(test, u, v) {
    var m = 0.035;
    return test(u, v) && test(u + m, v) && test(u - m, v) && test(u, v + m) && test(u, v - m);
  }

  var MAPS = {
    hills: {
      name: 'Windmill Hills',
      draw: drawHills,
      isLand: function () { return true; }
    },
    island: {
      name: 'Palm Island',
      draw: drawIsland,
      isLand: function (u, v) {
        return solid(function (a, b) {
          return inPoly([a, b], islandPoly) && !inPoly([a, b], lagoonPoly);
        }, u, v);
      }
    },
    coast: {
      name: 'Harbor Coast',
      draw: drawCoast,
      isLand: function (u, v) {
        return solid(function (a, b) { return inPoly([a, b], coastPoly); }, u, v);
      }
    }
  };

  /* A small picture of a map for the setup screen. */
  function preview(key) {
    var size = 300, box = { x: 0, y: 0, w: size, h: size, sw: 2.2 };
    var s = MAPS[key].draw(box);
    var g = '';
    for (var i = 1; i < 10; i++) {
      var c = r1((i * size) / 10);
      g += '<path d="M' + c + ',0 V' + size + ' M0,' + c + ' H' + size + '"/>';
    }
    return '<svg viewBox="0 0 ' + size + ' ' + size + '" aria-hidden="true"><g class="map-art">' + s + '</g>' +
      '<g stroke="' + INK + '" stroke-opacity="0.22" stroke-width="1.2" fill="none">' + g + '</g>' +
      '<rect x="1" y="1" width="' + (size - 2) + '" height="' + (size - 2) + '" fill="none" stroke="' + INK + '" stroke-opacity="0.45" stroke-width="2"/></svg>';
  }

  window.TH_MAPS = {
    order: ['hills', 'island', 'coast'],
    maps: MAPS,
    preview: preview
  };
})();
