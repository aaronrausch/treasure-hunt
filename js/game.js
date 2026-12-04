/* Treasure Hunt — a coordinate grid game for the whole class. */
(function () {
  'use strict';

  /* ---------- constants ---------- */

  const GX0 = 125, GX1 = 940, GY0 = 60, GY1 = 875;
  const GW = GX1 - GX0;
  const NS = 'http://www.w3.org/2000/svg';
  const INK = '#1B2A41', CARD = '#FFFDF8', XC = '#A9480E', YC = '#1F6F8B', GOLD = '#FFD84D', GOLD_DEEP = '#F2C43A';
  const FONT = 'Lexend, Verdana, sans-serif';

  const TEAM_COLORS = ['#D55E00', '#0072B2', '#009E73', '#E69F00', '#8A5BB0', '#56B4E9'];
  const TEAM_NAMES = ['Red', 'Blue', 'Green', 'Gold', 'Purple', 'Sky'];

  const LEVELS = {
    ten: { N: 10, unit: 1, cols: 6 },
    twenty: { N: 20, unit: 1, cols: 7 },
    halves: { N: 10, unit: 0.5, cols: 6 }
  };
  const CLUES = ['arrows', 'heat', 'steps'];

  const HEAT = [
    { label: 'Hot', color: '#C62828', max: 0.15 },
    { label: 'Warm', color: '#F2A33A', max: 0.3 },
    { label: 'Cool', color: '#9DCFEA', max: 0.5 },
    { label: 'Cold', color: '#1F4E79', max: Infinity }
  ];

  const K_SETTINGS = 'treasureHunt.settings.v1';
  const K_GAME = 'treasureHunt.game.v1';
  const K_PREFS = 'treasureHunt.prefs.v1';

  const reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ---------- small helpers ---------- */

  const $ = (id) => document.getElementById(id);
  const r1 = (n) => Math.round(n * 10) / 10;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function load(key) {
    try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : null; } catch (e) { return null; }
  }
  function store(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage may be off */ }
  }
  function svgEl(tag, attrs) {
    const el = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach((k) => el.setAttribute(k, attrs[k]));
    return el;
  }
  function appendSVG(parent, markup) {
    const g = document.createElementNS(NS, 'g');
    g.innerHTML = markup;
    while (g.firstChild) parent.appendChild(g.firstChild);
  }

  /* ---------- state ---------- */

  function defaultSettings() {
    return { map: 'hills', level: 'ten', clue: 'arrows', chests: 1, teamCount: 4, teamNames: TEAM_NAMES.slice() };
  }

  function cleanSettings(s) {
    const d = defaultSettings();
    if (!s || typeof s !== 'object') return d;
    return {
      map: window.TH_MAPS.maps[s.map] ? s.map : d.map,
      level: LEVELS[s.level] ? s.level : d.level,
      clue: CLUES.includes(s.clue) ? s.clue : d.clue,
      chests: [1, 2, 3].includes(s.chests) ? s.chests : d.chests,
      teamCount: Number.isInteger(s.teamCount) && s.teamCount >= 2 && s.teamCount <= 6 ? s.teamCount : d.teamCount,
      teamNames: TEAM_NAMES.map((n, k) => (Array.isArray(s.teamNames) && typeof s.teamNames[k] === 'string' ? s.teamNames[k].slice(0, 14) : n))
    };
  }

  function validGame(g) {
    try {
      if (!g || !g.settings || !g.round) return null;
      const s = g.settings, r = g.round;
      if (!LEVELS[s.level] || !window.TH_MAPS.maps[s.map] || !CLUES.includes(s.clue)) return null;
      if (!Array.isArray(s.teams) || s.teams.length < 2 || s.teams.length > 6) return null;
      if (!Array.isArray(g.scores) || g.scores.length !== s.teams.length) return null;
      if (!Array.isArray(r.chests) || !r.chests.length || !Array.isArray(r.digs)) return null;
      if (typeof r.turn !== 'number' || r.turn < 0 || r.turn >= s.teams.length) return null;
      if (r.bonus === undefined) r.bonus = null;
      return g;
    } catch (e) { return null; }
  }

  let settings = cleanSettings(load(K_SETTINGS));
  const prefs = Object.assign({ path: true, sound: true }, load(K_PREFS) || {});
  let game = validGame(load(K_GAME));
  let history = [];

  const ui = { slot: 'x', x: null, y: null, typed: '', busy: false, msg: { kind: 'start' }, tapped: false, newDig: -1, revealTimer: 0 };

  const level = () => LEVELS[game.settings.level];
  const step = () => GW / level().N;
  const X = (i) => GX0 + i * step();
  const Y = (j) => GY1 - j * step();
  const team = (k) => game.settings.teams[k];

  function fmt(i) {
    const u = level().unit, v = i * u;
    if (u === 1) return String(v);
    const w = Math.floor(v);
    if (v === w) return String(w);
    return w === 0 ? '½' : w + '½';
  }

  function saveGame() { store(K_GAME, game); }

  /* ---------- elements ---------- */

  const setupEl = $('setup'), playEl = $('play');
  const svg = $('map');
  const mapLayer = $('mapLayer'), gridLayer = $('gridLayer'), pathLayer = $('pathLayer'), labelLayer = $('labelLayer');
  const marksLayer = $('marksLayer'), fxLayer = $('fxLayer'), hoverLayer = $('hoverLayer');
  const turnEl = $('turn'), chestRow = $('chestRow'), messageEl = $('message');
  const slotX = $('slotX'), slotY = $('slotY'), padEl = $('pad');
  const digBtn = $('digBtn'), clearBtn = $('clearBtn'), scoresEl = $('scores');
  const undoBtn = $('undoBtn'), revealBtn = $('revealBtn'), pathBtn = $('pathBtn'), soundBtn = $('soundBtn'), fsBtn = $('fsBtn'), menuBtn = $('menuBtn');

  /* ---------- sound ---------- */

  let actx = null;
  function audio() {
    if (!prefs.sound) return null;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      return actx;
    } catch (e) { return null; }
  }
  function tone(a, freq, start, dur, type, vol, glide) {
    const o = a.createOscillator(), g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, start);
    if (glide) o.frequency.exponentialRampToValueAtTime(glide, start + dur);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(vol, start + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    o.connect(g);
    g.connect(a.destination);
    o.start(start);
    o.stop(start + dur + 0.05);
  }
  function noise(a, start, dur, vol) {
    const len = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, len, a.sampleRate), data = buf.getChannelData(0);
    for (let k = 0; k < len; k++) data[k] = (Math.random() * 2 - 1) * (1 - k / len);
    const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    src.buffer = buf;
    f.type = 'lowpass';
    f.frequency.value = 900;
    g.gain.value = vol;
    src.connect(f);
    f.connect(g);
    g.connect(a.destination);
    src.start(start);
  }
  function sfx(name) {
    const a = audio();
    if (!a) return;
    const t = a.currentTime + 0.01;
    switch (name) {
      case 'tick': tone(a, 880, t, 0.06, 'sine', 0.05); break;
      case 'step': tone(a, 620, t, 0.05, 'sine', 0.035); break;
      case 'dig': noise(a, t, 0.22, 0.35); tone(a, 130, t, 0.18, 'sine', 0.22, 70); break;
      case 'miss': tone(a, 392, t, 0.15, 'triangle', 0.14); tone(a, 294, t + 0.11, 0.22, 'triangle', 0.14); break;
      case 'flip': tone(a, 330, t, 0.13, 'square', 0.05, 660); tone(a, 660, t + 0.13, 0.15, 'square', 0.05, 330); break;
      case 'hit':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, k) => tone(a, f, t + k * 0.09, 0.34, 'triangle', 0.18));
        tone(a, 1568, t + 0.42, 0.55, 'sine', 0.09);
        break;
      case 'nope': tone(a, 160, t, 0.16, 'square', 0.05); break;
    }
  }

  /* ---------- confetti ---------- */

  const cv = $('confetti'), cx = cv.getContext('2d');
  let parts = [], raf = 0;
  function sizeCanvas() {
    const dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(window.innerWidth * dpr);
    cv.height = Math.round(window.innerHeight * dpr);
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function confetti(x, y, colors) {
    if (reduceMotion) return;
    for (let k = 0; k < 150; k++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.2, sp = 6 + Math.random() * 12;
      parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 0.3 + Math.random() * 0.14, w: 7 + Math.random() * 7, h: 10 + Math.random() * 9, r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.36, c: colors[k % colors.length], life: 0, max: 95 + Math.random() * 55 });
    }
    if (!raf) raf = requestAnimationFrame(tickConfetti);
  }
  function tickConfetti() {
    cx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    parts = parts.filter((p) => p.life < p.max);
    parts.forEach((p) => {
      p.life += 1;
      p.vx *= 0.985;
      p.vy = p.vy * 0.985 + p.g;
      p.x += p.vx;
      p.y += p.vy;
      p.r += p.vr;
      cx.save();
      cx.globalAlpha = Math.min(1, (p.max - p.life) / 25);
      cx.translate(p.x, p.y);
      cx.rotate(p.r);
      cx.fillStyle = p.c;
      cx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.life * 0.12 + p.r)));
      cx.restore();
    });
    if (parts.length) raf = requestAnimationFrame(tickConfetti);
    else { raf = 0; cx.clearRect(0, 0, window.innerWidth, window.innerHeight); }
  }

  /* ---------- drawings ---------- */

  function chestSVG(s, style) {
    const sw = r1(Math.max(2.5, s * 0.1));
    const ghost = style === 'ghost', empty = style === 'empty';
    const bodyFill = ghost || empty ? CARD : GOLD, lidFill = ghost || empty ? CARD : GOLD_DEEP;
    const dash = ghost ? ' stroke-dasharray="' + r1(s * 0.22) + ' ' + r1(s * 0.16) + '"' : '';
    const stroke = ' stroke="' + INK + '" stroke-width="' + sw + '" stroke-linejoin="round" stroke-linecap="round"' + dash;
    const q = (n) => r1(n * s);
    let out = '<path d="M' + q(-1) + ',' + q(-0.05) + ' V' + q(-0.4) + ' Q0,' + q(-0.95) + ' ' + q(1) + ',' + q(-0.4) + ' V' + q(-0.05) + ' Z" fill="' + lidFill + '"' + stroke + '/>';
    out += '<path d="M' + q(-1) + ',' + q(-0.05) + ' H' + q(1) + ' V' + q(0.8) + ' H' + q(-1) + ' Z" fill="' + bodyFill + '"' + stroke + '/>';
    if (!ghost) {
      out += '<path d="M' + q(-0.6) + ',' + q(-0.57) + ' V' + q(0.8) + ' M' + q(0.6) + ',' + q(-0.57) + ' V' + q(0.8) + '" fill="none"' + stroke + '/>';
      out += '<rect x="' + q(-0.17) + '" y="' + q(-0.2) + '" width="' + q(0.34) + '" height="' + q(0.36) + '" rx="' + q(0.05) + '" fill="' + INK + '"/>';
    }
    return out;
  }

  function arrowSVG(sx, sy, rad, color) {
    let vx = sx, vy = -sy;
    const m = Math.hypot(vx, vy) || 1;
    vx /= m; vy /= m;
    const len = rad * 0.56, hx = vx * len, hy = vy * len, hl = rad * 0.42;
    const bx = -vx, by = -vy, ca = Math.cos(0.65), sa = Math.sin(0.65);
    const h1 = [hx + (bx * ca - by * sa) * hl, hy + (bx * sa + by * ca) * hl];
    const h2 = [hx + (bx * ca + by * sa) * hl, hy + (-bx * sa + by * ca) * hl];
    return '<path d="M' + r1(-hx) + ',' + r1(-hy) + ' L' + r1(hx) + ',' + r1(hy) + ' M' + r1(h1[0]) + ',' + r1(h1[1]) + ' L' + r1(hx) + ',' + r1(hy) + ' L' + r1(h2[0]) + ',' + r1(h2[1]) +
      '" fill="none" stroke="' + color + '" stroke-width="' + r1(Math.max(3.5, rad * 0.17)) + '" stroke-linecap="round" stroke-linejoin="round"/>';
  }

  function flipSVG(rad) {
    const w = rad * 0.5, o = rad * 0.25, h = rad * 0.24, sw = r1(Math.max(3, rad * 0.13));
    const d = 'M' + r1(-w) + ',' + r1(-o) + ' H' + r1(w) + ' M' + r1(w - h) + ',' + r1(-o - h) + ' L' + r1(w) + ',' + r1(-o) + ' L' + r1(w - h) + ',' + r1(-o + h) +
      ' M' + r1(w) + ',' + r1(o) + ' H' + r1(-w) + ' M' + r1(-w + h) + ',' + r1(o - h) + ' L' + r1(-w) + ',' + r1(o) + ' L' + r1(-w + h) + ',' + r1(o + h);
    return '<circle r="' + r1(rad) + '" fill="' + CARD + '" stroke="' + XC + '" stroke-width="' + r1(Math.max(3, rad * 0.13)) + '"/>' +
      '<path d="' + d + '" fill="none" stroke="' + INK + '" stroke-width="' + sw + '" stroke-linecap="round" stroke-linejoin="round"/>';
  }

  function clueSVG(mode, c, rad) {
    if (mode === 'heat') {
      return '<circle r="' + r1(rad) + '" fill="' + HEAT[c.heat].color + '" stroke="' + INK + '" stroke-width="' + r1(Math.max(2.5, rad * 0.1)) + '"/>';
    }
    let s = '<circle r="' + r1(rad) + '" fill="' + CARD + '" stroke="' + INK + '" stroke-width="' + r1(Math.max(2.5, rad * 0.1)) + '"/>';
    if (mode === 'steps') {
      const t = fmt(c.steps);
      const fs = rad * (t.length <= 1 ? 1.15 : t.length === 2 ? 0.92 : 0.7);
      s += '<text y="' + r1(fs * 0.36) + '" text-anchor="middle" font-family="' + FONT + '" font-size="' + r1(fs) + '" font-weight="700" fill="' + INK + '">' + t + '</text>';
    } else {
      s += arrowSVG(c.sx, c.sy, rad, INK);
    }
    return s;
  }

  function hitSVG(d, rad) {
    const col = team(d.team).color;
    return '<circle r="' + r1(rad * 1.32) + '" fill="' + col + '" fill-opacity="0.2" stroke="' + col + '" stroke-width="' + r1(Math.max(4, rad * 0.2)) + '"/>' + chestSVG(rad * 0.98, 'gold');
  }

  function iconSVG(inner, box) {
    const b = box || 50;
    return '<svg viewBox="' + -b + ' ' + -b + ' ' + b * 2 + ' ' + b * 2 + '" aria-hidden="true">' + inner + '</svg>';
  }

  /* ---------- board ---------- */

  function gridSVG() {
    const lv = game.settings.level, N = level().N, st = step();
    let s = '';
    for (let k = 0; k <= N; k++) {
      let cls = 'gl-major';
      if (lv === 'halves' && k % 2) cls = 'gl-minor';
      if (lv === 'twenty') cls = k % 5 === 0 ? 'gl-five' : 'gl-major';
      const x = r1(GX0 + k * st), y = r1(GY1 - k * st);
      s += '<path class="' + cls + '" d="M' + x + ',' + GY0 + ' V' + GY1 + ' M' + GX0 + ',' + y + ' H' + GX1 + '"/>';
    }
    s += '<rect class="map-border" x="' + GX0 + '" y="' + GY0 + '" width="' + GW + '" height="' + GW + '"/>';
    const dr = N === 20 ? 2.6 : 3.6;
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) s += '<circle class="gdot" cx="' + r1(X(i)) + '" cy="' + r1(Y(j)) + '" r="' + dr + '"/>';
    s += '<path class="axis" d="M' + GX0 + ',' + GY1 + ' H' + (GX1 + 30) + ' M' + GX0 + ',' + GY1 + ' V' + (GY0 - 30) + '"/>';
    s += '<path class="axis-head" d="M' + (GX1 + 50) + ',' + GY1 + ' L' + (GX1 + 26) + ',' + (GY1 - 12) + ' L' + (GX1 + 26) + ',' + (GY1 + 12) + ' Z"/>';
    s += '<path class="axis-head" d="M' + GX0 + ',' + (GY0 - 50) + ' L' + (GX0 - 12) + ',' + (GY0 - 26) + ' L' + (GX0 + 12) + ',' + (GY0 - 26) + ' Z"/>';
    return s;
  }

  function labelSVG() {
    const lv = game.settings.level, N = level().N;
    let s = '';
    const fs = N === 20 ? 25 : lv === 'halves' ? 30 : 34;
    for (let k = 0; k <= N; k++) {
      s += '<text class="tick-label" x="' + r1(X(k)) + '" y="' + (GY1 + fs + 14) + '" font-size="' + fs + '" text-anchor="middle">' + fmt(k) + '</text>';
      if (k > 0) s += '<text class="tick-label" x="' + (GX0 - 16) + '" y="' + r1(Y(k) + fs * 0.36) + '" font-size="' + fs + '" text-anchor="end">' + fmt(k) + '</text>';
    }
    s += '<text class="axis-name ax" x="' + (GX1 + 34) + '" y="' + (GY1 - 22) + '" font-size="40" text-anchor="middle">x</text>';
    s += '<text class="axis-name ay" x="' + (GX0 + 24) + '" y="' + (GY0 - 18) + '" font-size="40" text-anchor="start">y</text>';
    return s;
  }

  function renderBoard() {
    const r = $('gridClipRect');
    r.setAttribute('x', GX0); r.setAttribute('y', GY0); r.setAttribute('width', GW); r.setAttribute('height', GW);
    mapLayer.innerHTML = window.TH_MAPS.maps[game.settings.map].draw({ x: GX0, y: GY0, w: GW, h: GW, sw: 2.4 });
    gridLayer.innerHTML = gridSVG();
    labelLayer.innerHTML = labelSVG();
    hoverLayer.innerHTML = '';
    hoverLayer.appendChild(svgEl('circle', { id: 'ghost', class: 'ghost', r: markRadius() + 4, cx: -100, cy: -100, visibility: 'hidden' }));
    hoverLayer.appendChild(svgEl('circle', { id: 'pickRing', class: 'pick', r: markRadius() + 6, cx: -100, cy: -100, stroke: INK, visibility: 'hidden' }));
    pathLayer.innerHTML = '';
  }

  function markRadius() { return Math.max(15, Math.min(30, step() * (level().N === 20 ? 0.4 : 0.36))); }

  function markSVG(d, k, rad, latest) {
    let inner;
    if (d.result === 'hit') inner = hitSVG(d, rad);
    else if (d.result === 'flip') inner = flipSVG(rad);
    else inner = clueSVG(game.settings.clue, d.clue, rad);
    const pop = k === ui.newDig ? (d.result === 'hit' ? ' class="mark-chest-pop"' : ' class="mark-pop"') : '';
    return '<g transform="translate(' + r1(X(d.i)) + ',' + r1(Y(d.j)) + ')"' + (d.stale ? ' class="mark-stale"' : '') + '>' +
      (latest && d.result !== 'hit' ? '<circle class="ring" r="' + r1(rad + 2) + '"/>' : '') +
      '<g' + pop + '>' + inner + '</g></g>';
  }

  function digLabel(d, rad) {
    const x = X(d.i), y = Y(d.j), fs = level().N === 20 ? 26 : 31;
    const right = x < GX0 + GW * 0.7;
    const above = y - rad - 8 > GY0 + fs;
    const tx = right ? x + rad + 8 : x - rad - 8;
    const ty = above ? y - rad - 8 : y + rad + fs + 4;
    return '<text class="dig-label" x="' + r1(tx) + '" y="' + r1(ty) + '" font-size="' + fs + '" text-anchor="' + (right ? 'start' : 'end') + '">(<tspan fill="' + XC + '">' + fmt(d.i) + '</tspan>, <tspan fill="' + YC + '">' + fmt(d.j) + '</tspan>)</text>';
  }

  function renderMarks(hideLast) {
    const r = game.round, rad = markRadius();
    const n = r.digs.length;
    let s = '';
    r.digs.forEach((d, k) => {
      if (hideLast && k === n - 1) return;
      s += markSVG(d, k, rad, !hideLast && !r.over && k === n - 1);
    });
    if (r.revealed) {
      r.chests.forEach((c) => {
        if (!c.found) s += '<g transform="translate(' + r1(X(c.i)) + ',' + r1(Y(c.j)) + ')"><g class="mark-pop">' + chestSVG(rad * 1.05, 'ghost') + '</g></g>';
      });
    }
    if (!hideLast && n) s += digLabel(r.digs[n - 1], rad);
    marksLayer.innerHTML = s;
  }

  /* ---------- path animation ---------- */

  function pathLabels(d) {
    const ox = X(0), oy = Y(0), x1 = X(d.i), y1 = Y(d.j), fs = level().N === 20 ? 28 : 34;
    let s = '';
    if (d.i) s += '<text class="path-label lx" x="' + r1((ox + x1) / 2) + '" y="' + r1(oy - 18) + '" font-size="' + fs + '" text-anchor="middle">' + fmt(d.i) + '</text>';
    if (d.j) {
      const right = x1 < GX0 + GW * 0.85;
      s += '<text class="path-label ly" x="' + r1(right ? x1 + 18 : x1 - 18) + '" y="' + r1((oy + y1) / 2 + fs * 0.36) + '" font-size="' + fs + '" text-anchor="' + (right ? 'start' : 'end') + '">' + fmt(d.j) + '</text>';
    }
    return s;
  }

  function drawStaticPath(d) {
    const ox = X(0), oy = Y(0), x1 = r1(X(d.i)), y1 = r1(Y(d.j));
    let s = '';
    if (d.i) s += '<path class="path-x" d="M' + ox + ',' + oy + ' H' + x1 + '"/>';
    if (d.j) s += '<path class="path-y" d="M' + x1 + ',' + oy + ' V' + y1 + '"/>';
    pathLayer.innerHTML = s + pathLabels(d);
  }

  function walkPath(d) {
    return new Promise((resolve) => {
      const ox = X(0), oy = Y(0), x1 = X(d.i), y1 = Y(d.j), st = step();
      const px = svgEl('path', { class: 'path-x' }), py = svgEl('path', { class: 'path-y' });
      const walker = svgEl('circle', { class: 'walker', r: 13, cx: ox, cy: oy, fill: team(d.team).color });
      pathLayer.innerHTML = '';
      pathLayer.append(px, py, walker);
      const speed = reduceMotion ? 6 : 1.45;
      const tx = d.i ? Math.max(200, (x1 - ox) / speed) : 0;
      const ty = d.j ? Math.max(200, (oy - y1) / speed) : 0;
      const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
      const ticks = level().N <= 10;
      let counted = 0;
      const t0 = performance.now();
      function frame(now) {
        const e = now - t0;
        let cxp = ox, cyp = oy;
        if (e < tx) {
          cxp = ox + (x1 - ox) * ease(e / tx);
          px.setAttribute('d', 'M' + ox + ',' + oy + ' H' + r1(cxp));
        } else {
          cxp = x1;
          if (d.i) px.setAttribute('d', 'M' + ox + ',' + oy + ' H' + r1(x1));
          if (e < tx + ty) {
            cyp = oy + (y1 - oy) * ease((e - tx) / ty);
            py.setAttribute('d', 'M' + r1(x1) + ',' + oy + ' V' + r1(cyp));
          } else {
            cyp = y1;
            if (d.j) py.setAttribute('d', 'M' + r1(x1) + ',' + oy + ' V' + r1(y1));
          }
        }
        walker.setAttribute('cx', r1(cxp));
        walker.setAttribute('cy', r1(cyp));
        const passed = Math.floor((cxp - ox) / st + 0.02) + Math.floor((oy - cyp) / st + 0.02);
        if (ticks && passed > counted) { counted = passed; sfx('step'); }
        if (e < tx + ty) {
          requestAnimationFrame(frame);
        } else {
          walker.remove();
          appendSVG(pathLayer, pathLabels(d));
          resolve();
        }
      }
      requestAnimationFrame(frame);
    });
  }

  function burst(d) {
    sfx('dig');
    return new Promise((resolve) => {
      if (reduceMotion) { resolve(); return; }
      const x = X(d.i), y = Y(d.j), g = svgEl('g', {});
      fxLayer.appendChild(g);
      const bits = [];
      for (let k = 0; k < 12; k++) {
        const c = svgEl('circle', { r: r1(3 + Math.random() * 4), cx: x, cy: y, fill: k % 3 ? '#8C6A3F' : INK });
        g.appendChild(c);
        bits.push({ c, a: (k / 12) * Math.PI * 2 + Math.random() * 0.4, sp: 36 + Math.random() * 40 });
      }
      const t0 = performance.now(), dur = 360;
      function frame(now) {
        const t = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - t, 3);
        bits.forEach((b) => {
          b.c.setAttribute('cx', r1(x + Math.cos(b.a) * b.sp * e));
          b.c.setAttribute('cy', r1(y + Math.sin(b.a) * b.sp * e + 26 * t * t));
          b.c.setAttribute('opacity', r1(1 - t));
        });
        if (t < 1) requestAnimationFrame(frame);
        else { g.remove(); resolve(); }
      }
      requestAnimationFrame(frame);
    });
  }

  /* ---------- rounds and digging ---------- */

  function placeChests(mapKey, N, count, avoid) {
    const map = window.TH_MAPS.maps[mapKey];
    let cands = [];
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) if (map.isLand(i / N, j / N)) cands.push([i, j]);
    if (!cands.length) for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) cands.push([i, j]);
    const fresh = cands.filter((c) => !avoid.some((a) => a[0] === c[0] && a[1] === c[1]));
    const pool = fresh.length >= count * 4 ? fresh : cands;
    const picked = [];
    let gap = Math.round(N * 0.35);
    for (let tries = 1; picked.length < count && tries < 6000; tries++) {
      if (tries % 900 === 0) gap = Math.max(1, gap - 1);
      const c = pool[Math.floor(Math.random() * pool.length)];
      if (picked.some((p) => Math.abs(p[0] - c[0]) + Math.abs(p[1] - c[1]) < gap)) continue;
      if (picked.some((p) => p[0] === c[1] && p[1] === c[0])) continue;
      picked.push(c);
    }
    return picked;
  }

  function newRound(turn, avoid) {
    const s = game.settings;
    const spots = placeChests(s.map, LEVELS[s.level].N, s.chests, avoid || []);
    return { chests: spots.map((p) => ({ i: p[0], j: p[1], found: false, by: null })), digs: [], turn, over: false, revealed: false, bonus: null };
  }

  function newGame() {
    const teams = [];
    for (let k = 0; k < settings.teamCount; k++) {
      teams.push({ name: (settings.teamNames[k] || '').trim() || TEAM_NAMES[k], color: TEAM_COLORS[k] });
    }
    game = {
      settings: { map: settings.map, level: settings.level, clue: settings.clue, chests: settings.chests, teams },
      scores: teams.map(() => 0),
      roundNo: 1,
      round: null
    };
    game.round = newRound(0, []);
    history = [];
    ui.msg = { kind: 'start' };
    saveGame();
  }

  function nextRound() {
    if (ui.busy) return;
    const old = game.round;
    game.roundNo += 1;
    game.round = newRound(old.turn, old.chests.map((c) => [c.i, c.j]));
    history = [];
    ui.msg = { kind: 'start' };
    clearEntry();
    saveGame();
    pathLayer.innerHTML = '';
    renderMarks();
    renderMessage(true);
    renderPanel();
  }

  const taken = (i, j) => game.round.digs.some((d) => d.i === i && d.j === j);
  const chestAt = (i, j) => game.round.chests.find((c) => !c.found && c.i === i && c.j === j);

  function clueFor(i, j) {
    const r = game.round, N = level().N;
    let best = null, bd = Infinity;
    r.chests.forEach((c) => {
      if (c.found) return;
      const dd = Math.abs(c.i - i) + Math.abs(c.j - j) + 0.001 * Math.hypot(c.i - i, c.j - j);
      if (dd < bd) { bd = dd; best = c; }
    });
    const dx = best.i - i, dy = best.j - j;
    if (game.settings.clue === 'arrows') return { sx: Math.sign(dx), sy: Math.sign(dy) };
    if (game.settings.clue === 'steps') return { steps: Math.abs(dx) + Math.abs(dy) };
    const dist = Math.hypot(dx, dy) / N;
    return { heat: HEAT.findIndex((h) => dist <= h.max) };
  }

  function msgFromDig(d) {
    if (d.result === 'hit') return { kind: 'hit', i: d.i, j: d.j, team: d.team, over: game.round.over };
    if (d.result === 'flip') return { kind: 'flip', i: d.i, j: d.j, team: d.team };
    return { kind: 'miss', i: d.i, j: d.j, clue: d.clue };
  }

  function doDig() {
    const r = game.round;
    if (ui.busy || r.over || ui.x === null || ui.y === null) return;
    const i = ui.x, j = ui.y;
    if (taken(i, j)) {
      ui.msg = { kind: 'taken', i, j };
      renderMessage(true);
      sfx('nope');
      return;
    }
    history.push(JSON.stringify({ scores: game.scores, round: r }));
    if (history.length > 80) history.shift();

    const who = r.turn, n = game.settings.teams.length;
    const d = { i, j, team: who };
    const c = chestAt(i, j);
    if (c) {
      c.found = true;
      c.by = who;
      game.scores[who] += 1;
      d.result = 'hit';
      r.digs.forEach((o) => { if (o.result !== 'hit') o.stale = true; });
    } else if (r.bonus === null && i !== j && chestAt(j, i)) {
      d.result = 'flip';
    } else {
      d.result = 'miss';
      d.clue = clueFor(i, j);
    }
    r.digs.push(d);
    if (d.result === 'flip') r.bonus = who;
    else { r.bonus = null; r.turn = (who + 1) % n; }
    r.over = r.chests.every((ch) => ch.found);
    saveGame();

    clearEntry();
    ui.busy = true;
    renderMarks(true);
    renderPanel();

    const run = prefs.path ? walkPath(d) : Promise.resolve(pathLayer.innerHTML = '');
    run.then(() => burst(d)).then(() => {
      ui.busy = false;
      ui.newDig = r.digs.length - 1;
      renderMarks();
      ui.newDig = -1;
      ui.msg = msgFromDig(d);
      renderMessage(true);
      renderPanel();
      if (d.result === 'hit') celebrate(d);
      else sfx(d.result === 'flip' ? 'flip' : 'miss');
    });
  }

  function celebrate(d) {
    sfx('hit');
    const m = svg.getScreenCTM();
    if (m) {
      const p = svg.createSVGPoint();
      p.x = X(d.i); p.y = Y(d.j);
      const q = p.matrixTransform(m);
      confetti(q.x, q.y, [team(d.team).color, GOLD, XC, YC, INK]);
    }
    const chip = scoresEl.children[d.team];
    if (chip) { chip.classList.remove('is-bump'); void chip.offsetWidth; chip.classList.add('is-bump'); }
  }

  function undo() {
    if (ui.busy || !history.length) return;
    const prev = JSON.parse(history.pop());
    game.scores = prev.scores;
    game.round = prev.round;
    const r = game.round;
    ui.msg = r.digs.length ? Object.assign(msgFromDig(r.digs[r.digs.length - 1]), { undone: true }) : { kind: 'start' };
    if (r.digs.length && prefs.path) drawStaticPath(r.digs[r.digs.length - 1]); else pathLayer.innerHTML = '';
    clearEntry();
    disarmReveal();
    saveGame();
    renderMarks();
    renderMessage(true);
    renderPanel();
  }

  function reveal() {
    const r = game.round;
    if (ui.busy || r.over) return;
    if (!ui.revealTimer) {
      revealBtn.textContent = 'Sure?';
      revealBtn.classList.add('is-confirm');
      ui.revealTimer = setTimeout(disarmReveal, 3500);
      return;
    }
    disarmReveal();
    history.push(JSON.stringify({ scores: game.scores, round: r }));
    r.revealed = true;
    r.over = true;
    clearEntry();
    saveGame();
    ui.msg = { kind: 'revealed' };
    renderMarks();
    renderMessage(true);
    renderPanel();
  }

  function disarmReveal() {
    clearTimeout(ui.revealTimer);
    ui.revealTimer = 0;
    revealBtn.textContent = 'Reveal';
    revealBtn.classList.remove('is-confirm');
  }

  /* ---------- entry ---------- */

  function clearEntry() {
    ui.x = null; ui.y = null; ui.slot = 'x'; ui.typed = ''; ui.tapped = false;
    hidePick();
  }

  function pick(i) {
    if (ui.busy || game.round.over) return;
    if (ui.slot === 'x') { ui.x = i; ui.slot = 'y'; } else { ui.y = i; }
    ui.typed = '';
    ui.tapped = false;
    hidePick();
    sfx('tick');
    renderPanel();
  }

  function typeDigit(ch) {
    const lv = level(), maxVal = lv.N * lv.unit;
    let buf = ui.typed + ch, val = parseInt(buf, 10);
    if (val > maxVal) {
      if (ui.slot === 'x' && ui.typed !== '') { ui.slot = 'y'; ui.typed = ''; typeDigit(ch); return; }
      buf = ch; val = parseInt(ch, 10);
      if (val > maxVal) return;
    }
    ui.typed = buf;
    const idx = Math.round(val / lv.unit);
    if (ui.slot === 'x') ui.x = idx; else ui.y = idx;
    ui.tapped = false;
    hidePick();
    renderPanel();
  }

  function addHalf() {
    const lv = level();
    if (lv.unit !== 0.5) return;
    const cur = ui.slot === 'x' ? ui.x : ui.y;
    if (cur === null || cur % 2 === 1 || cur + 1 > lv.N) return;
    if (ui.slot === 'x') { ui.x = cur + 1; ui.slot = 'y'; } else ui.y = cur + 1;
    ui.typed = '';
    renderPanel();
  }

  /* ---------- map pointer ---------- */

  function toIndex(evt) {
    const m = svg.getScreenCTM();
    if (!m) return null;
    const p = svg.createSVGPoint();
    p.x = evt.clientX; p.y = evt.clientY;
    const q = p.matrixTransform(m.inverse());
    const N = level().N, st = step();
    const fi = (q.x - GX0) / st, fj = (GY1 - q.y) / st;
    if (fi < -0.5 || fj < -0.5 || fi > N + 0.5 || fj > N + 0.5) return null;
    return { i: Math.max(0, Math.min(N, Math.round(fi))), j: Math.max(0, Math.min(N, Math.round(fj))) };
  }

  function showGhost(p) {
    const g = $('ghost');
    if (!g) return;
    if (!p || ui.busy || game.round.over) { g.setAttribute('visibility', 'hidden'); return; }
    g.setAttribute('cx', r1(X(p.i)));
    g.setAttribute('cy', r1(Y(p.j)));
    g.setAttribute('visibility', 'visible');
  }

  function showPick() {
    const g = $('pickRing');
    if (!g || ui.x === null || ui.y === null) return;
    g.setAttribute('cx', r1(X(ui.x)));
    g.setAttribute('cy', r1(Y(ui.y)));
    g.setAttribute('visibility', 'visible');
  }

  function hidePick() {
    const g = $('pickRing');
    if (g) g.setAttribute('visibility', 'hidden');
  }

  svg.addEventListener('pointermove', (e) => showGhost(toIndex(e)));
  svg.addEventListener('pointerleave', () => showGhost(null));
  svg.addEventListener('click', (e) => {
    if (ui.busy || game.round.over) return;
    const p = toIndex(e);
    if (!p) return;
    ui.x = p.i; ui.y = p.j; ui.slot = 'y'; ui.typed = ''; ui.tapped = true;
    sfx('tick');
    renderPanel();
    showPick();
  });

  /* ---------- panel ---------- */

  function renderPad() {
    const lv = level();
    padEl.style.setProperty('--cols', lv.cols);
    padEl.classList.toggle('rows-2', Math.ceil((lv.N + 1) / lv.cols) === 2);
    let s = '';
    for (let i = 0; i <= lv.N; i++) s += '<button type="button" class="pad-btn" data-i="' + i + '">' + fmt(i) + '</button>';
    padEl.innerHTML = s;
  }

  function coordHTML(i, j) {
    return '(<span class="cx">' + fmt(i) + '</span>, <span class="cy">' + fmt(j) + '</span>)';
  }

  function possessive(name) { return /s$/i.test(name) ? name + '’' : name + '’s'; }

  function renderPanel() {
    const r = game.round, teams = game.settings.teams, over = r.over;

    const t = team(r.turn);
    turnEl.style.setProperty('--team', t.color);
    turnEl.innerHTML = over ? '<span class="nm">Round over</span>' : '<span class="dot"></span><span class="nm">' + esc(possessive(t.name)) + ' turn</span>';

    chestRow.innerHTML = r.chests.map((c) => {
      let inner;
      if (c.found) inner = '<circle r="45" fill="' + team(c.by).color + '" fill-opacity="0.2" stroke="' + team(c.by).color + '" stroke-width="6"/>' + chestSVG(30, 'gold');
      else inner = chestSVG(38, r.revealed ? 'ghost' : 'empty');
      return iconSVG(inner);
    }).join('');

    slotX.textContent = ui.x === null ? 'x' : fmt(ui.x);
    slotY.textContent = ui.y === null ? 'y' : fmt(ui.y);
    slotX.classList.toggle('is-empty', ui.x === null);
    slotY.classList.toggle('is-empty', ui.y === null);
    slotX.classList.toggle('is-active', !over && ui.slot === 'x');
    slotY.classList.toggle('is-active', !over && ui.slot === 'y');
    slotX.disabled = slotY.disabled = over || ui.busy;

    padEl.classList.toggle('for-x', ui.slot === 'x');
    padEl.classList.toggle('for-y', ui.slot === 'y');
    const current = ui.slot === 'x' ? ui.x : ui.y;
    Array.prototype.forEach.call(padEl.children, (b) => {
      b.classList.toggle('is-picked', +b.dataset.i === current);
      b.disabled = over || ui.busy;
    });

    if (over) {
      digBtn.textContent = 'Next round';
      digBtn.disabled = ui.busy;
      clearBtn.disabled = true;
    } else {
      digBtn.textContent = 'Dig';
      digBtn.disabled = ui.busy || ui.x === null || ui.y === null;
      clearBtn.disabled = ui.busy || (ui.x === null && ui.y === null);
    }

    scoresEl.innerHTML = teams.map((tm, k) =>
      '<div class="score' + (!over && k === r.turn ? ' is-turn' : '') + '" style="--team:' + tm.color + '"><span class="dot"></span><span class="nm">' + esc(tm.name) + '</span><span class="pts">' + game.scores[k] + '</span></div>'
    ).join('');

    undoBtn.disabled = ui.busy || !history.length;
    revealBtn.disabled = ui.busy || over;
    pathBtn.textContent = 'Path: ' + (prefs.path ? 'on' : 'off');
    pathBtn.setAttribute('aria-pressed', String(prefs.path));
    soundBtn.textContent = 'Sound: ' + (prefs.sound ? 'on' : 'off');
    soundBtn.setAttribute('aria-pressed', String(prefs.sound));
  }

  function startVisual() {
    return '<svg viewBox="0 0 100 100" aria-hidden="true">' +
      '<path d="M18,14 V86 M36,14 V86 M54,14 V86 M72,14 V86 M18,86 H90 M18,68 H90 M18,50 H90 M18,32 H90 M18,14 H90" stroke="' + INK + '" stroke-opacity="0.22" stroke-width="2" fill="none"/>' +
      '<path d="M18,86 H90 M18,86 V8" stroke="' + INK + '" stroke-width="3.5" fill="none" stroke-linecap="round"/>' +
      '<path d="M18,86 H72" stroke="' + XC + '" stroke-width="6" stroke-linecap="round" stroke-dasharray="9 6" fill="none"/>' +
      '<path d="M72,86 V32" stroke="' + YC + '" stroke-width="6" stroke-linecap="round" stroke-dasharray="9 6" fill="none"/>' +
      '<circle cx="72" cy="32" r="8" fill="' + GOLD + '" stroke="' + INK + '" stroke-width="3"/></svg>';
  }

  function legendHTML() {
    return '<div class="legend">' + HEAT.map((h) => '<span><i style="background:' + h.color + '"></i>' + h.label + '</span>').join('') + '</div>';
  }

  function renderMessage(fresh) {
    const m = ui.msg || { kind: 'start' };
    const mode = game.settings.clue;
    let vis = '', coord = '', main = '', sub = '', extra = '';
    switch (m.kind) {
      case 'miss': {
        coord = coordHTML(m.i, m.j);
        if (mode === 'arrows') {
          const h = m.clue.sx > 0 ? 'right' : m.clue.sx < 0 ? 'left' : '';
          const v = m.clue.sy > 0 ? 'up' : m.clue.sy < 0 ? 'down' : '';
          vis = iconSVG(clueSVG('arrows', m.clue, 44));
          main = 'Go ' + (h && v ? h + ' and ' + v : h || v) + '.';
          const xs = m.clue.sx > 0 ? 'bigger' : m.clue.sx < 0 ? 'smaller' : 'just right';
          const ys = m.clue.sy > 0 ? 'bigger' : m.clue.sy < 0 ? 'smaller' : 'just right';
          sub = '<span class="cx">x</span> ' + xs + ', <span class="cy">y</span> ' + ys;
        } else if (mode === 'heat') {
          const hh = HEAT[m.clue.heat];
          vis = iconSVG(clueSVG('heat', m.clue, 44));
          main = hh.label + (m.clue.heat === 0 ? '!' : '.');
          extra = legendHTML();
        } else {
          vis = iconSVG(clueSVG('steps', m.clue, 44));
          const n = fmt(m.clue.steps);
          main = n + (n === '1' ? ' step away' : ' steps away');
          sub = 'Count along the grid lines.';
        }
        break;
      }
      case 'flip':
        coord = coordHTML(m.i, m.j);
        vis = iconSVG(flipSVG(44));
        main = 'Flipped!';
        sub = 'Switch <span class="cx">x</span> and <span class="cy">y</span>. One more dig, ' + esc(team(m.team).name) + '!';
        break;
      case 'hit':
        coord = coordHTML(m.i, m.j);
        vis = iconSVG(hitSVG({ team: m.team }, 33));
        main = 'Treasure!';
        sub = esc(team(m.team).name) + ' +1' + (m.over && game.round.chests.length > 1 ? '. All found!' : '');
        break;
      case 'taken':
        coord = coordHTML(m.i, m.j);
        main = 'Already dug.';
        sub = 'Pick a new point.';
        break;
      case 'revealed':
        vis = iconSVG(chestSVG(34, 'ghost'));
        main = game.round.chests.filter((c) => !c.found).length > 1 ? 'Here they were.' : 'Here it was.';
        break;
      default:
        vis = startVisual();
        main = 'Say a point.';
        sub = 'Across <span class="cx">x</span>, then up <span class="cy">y</span>.';
        if (mode === 'heat') extra = legendHTML();
    }
    messageEl.innerHTML =
      (vis ? '<div class="msg-visual">' + vis + '</div>' : '') +
      '<div class="msg-text">' +
      (coord ? '<div class="msg-coord">' + coord + '</div>' : '') +
      '<div class="msg-main">' + main + '</div>' +
      (sub ? '<div class="msg-sub">' + sub + '</div>' : '') +
      extra + '</div>';
    if (fresh && !reduceMotion) {
      messageEl.classList.remove('is-fresh');
      void messageEl.offsetWidth;
      messageEl.classList.add('is-fresh');
    }
  }

  /* ---------- screens ---------- */

  function showPlay() {
    setupEl.hidden = true;
    playEl.hidden = false;
    clearEntry();
    disarmReveal();
    renderBoard();
    renderPad();
    const r = game.round;
    if (r.digs.length) {
      ui.msg = r.revealed ? { kind: 'revealed' } : msgFromDig(r.digs[r.digs.length - 1]);
      if (prefs.path) drawStaticPath(r.digs[r.digs.length - 1]);
    } else {
      ui.msg = { kind: 'start' };
    }
    renderMarks();
    renderMessage(false);
    renderPanel();
    sizeCanvas();
  }

  function showSetup() {
    playEl.hidden = true;
    setupEl.hidden = false;
    syncSetup();
  }

  /* ---------- setup ---------- */

  const mapCards = $('mapCards'), teamList = $('teamList'), teamsCount = $('teamsCount');
  const teamsMinus = $('teamsMinus'), teamsPlus = $('teamsPlus'), startBtn = $('startBtn'), resumeBtn = $('resumeBtn');

  function saveSettings() { store(K_SETTINGS, settings); }

  function renderTeamList() {
    teamList.innerHTML = '';
    for (let k = 0; k < settings.teamCount; k++) {
      const lab = document.createElement('label');
      lab.className = 'team-chip';
      lab.style.setProperty('--team', TEAM_COLORS[k]);
      lab.innerHTML = '<span class="dot"></span><input type="text" maxlength="14" spellcheck="false" autocomplete="off">';
      const inp = lab.querySelector('input');
      inp.value = settings.teamNames[k];
      inp.placeholder = TEAM_NAMES[k];
      inp.setAttribute('aria-label', 'Team ' + (k + 1) + ' name');
      inp.addEventListener('input', () => { settings.teamNames[k] = inp.value; saveSettings(); });
      teamList.appendChild(lab);
    }
  }

  function syncSetup() {
    Array.prototype.forEach.call(mapCards.children, (b) => b.setAttribute('aria-checked', String(b.dataset.map === settings.map)));
    document.querySelectorAll('.seg').forEach((seg) => {
      const key = seg.dataset.setting;
      Array.prototype.forEach.call(seg.children, (b) => b.setAttribute('aria-checked', String(String(settings[key]) === b.dataset.value)));
    });
    teamsCount.textContent = settings.teamCount;
    teamsMinus.disabled = settings.teamCount <= 2;
    teamsPlus.disabled = settings.teamCount >= 6;
    if (teamList.children.length !== settings.teamCount) renderTeamList();
    const live = game && (game.round.digs.length || game.scores.some((n) => n > 0) || game.roundNo > 1);
    resumeBtn.hidden = !live;
    startBtn.textContent = live ? 'New game' : 'Start';
  }

  function buildSetup() {
    mapCards.innerHTML = window.TH_MAPS.order.map((k) =>
      '<button type="button" class="map-card" role="radio" data-map="' + k + '">' + window.TH_MAPS.preview(k) + '<span>' + window.TH_MAPS.maps[k].name + '</span></button>'
    ).join('');
    mapCards.addEventListener('click', (e) => {
      const b = e.target.closest('.map-card');
      if (!b) return;
      settings.map = b.dataset.map;
      saveSettings();
      syncSetup();
    });
    document.querySelectorAll('.seg').forEach((seg) => {
      Array.prototype.forEach.call(seg.children, (b) => b.setAttribute('role', 'radio'));
      seg.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        const key = seg.dataset.setting;
        settings[key] = key === 'chests' ? Number(b.dataset.value) : b.dataset.value;
        saveSettings();
        syncSetup();
      });
    });
    teamsMinus.addEventListener('click', () => { settings.teamCount = Math.max(2, settings.teamCount - 1); saveSettings(); syncSetup(); });
    teamsPlus.addEventListener('click', () => { settings.teamCount = Math.min(6, settings.teamCount + 1); saveSettings(); syncSetup(); });
    startBtn.addEventListener('click', () => { newGame(); showPlay(); });
    resumeBtn.addEventListener('click', () => { if (game) showPlay(); });
    renderTeamList();
  }

  /* ---------- controls ---------- */

  padEl.addEventListener('click', (e) => {
    const b = e.target.closest('.pad-btn');
    if (b) pick(Number(b.dataset.i));
  });
  [slotX, slotY].forEach((el) => el.addEventListener('click', () => {
    if (ui.busy || game.round.over) return;
    ui.slot = el.dataset.slot;
    ui.typed = '';
    renderPanel();
  }));
  digBtn.addEventListener('click', () => { if (game.round.over) nextRound(); else doDig(); });
  clearBtn.addEventListener('click', () => { clearEntry(); renderPanel(); });
  undoBtn.addEventListener('click', undo);
  revealBtn.addEventListener('click', reveal);
  pathBtn.addEventListener('click', () => { prefs.path = !prefs.path; store(K_PREFS, prefs); renderPanel(); });
  soundBtn.addEventListener('click', () => { prefs.sound = !prefs.sound; store(K_PREFS, prefs); renderPanel(); if (prefs.sound) sfx('tick'); });
  menuBtn.addEventListener('click', () => { if (!ui.busy) showSetup(); });
  fsBtn.addEventListener('click', () => {
    const root = document.documentElement;
    if (!document.fullscreenElement) { if (root.requestFullscreen) root.requestFullscreen().catch(() => {}); }
    else if (document.exitFullscreen) document.exitFullscreen();
  });
  document.addEventListener('fullscreenchange', () => {
    fsBtn.textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
    setTimeout(sizeCanvas, 120);
  });
  window.addEventListener('resize', sizeCanvas);

  document.addEventListener('keydown', (e) => {
    if (playEl.hidden || !game) return;
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); undo(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const r = game.round;
    if (e.key === 'Enter') {
      e.preventDefault();
      if (ui.busy) return;
      if (r.over) nextRound();
      else if (ui.x !== null && ui.y !== null) doDig();
      else if (ui.x !== null) { ui.slot = 'y'; ui.typed = ''; renderPanel(); }
      return;
    }
    if (ui.busy || r.over) return;
    if (/^[0-9]$/.test(e.key)) { e.preventDefault(); typeDigit(e.key); return; }
    if (e.key === '.' || e.key === 'h' || e.key === 'H' || e.key === '½') { e.preventDefault(); addHalf(); return; }
    if (e.key === ',' || e.key === 'ArrowRight') {
      e.preventDefault();
      if (ui.slot === 'x' && ui.x !== null) { ui.slot = 'y'; ui.typed = ''; renderPanel(); }
      return;
    }
    if (e.key === 'ArrowLeft') { e.preventDefault(); ui.slot = 'x'; ui.typed = ''; renderPanel(); return; }
    if (e.key === 'Backspace') {
      e.preventDefault();
      if (ui.typed.length > 1) {
        ui.typed = ui.typed.slice(0, -1);
        const idx = Math.round(parseInt(ui.typed, 10) / level().unit);
        if (ui.slot === 'x') ui.x = idx; else ui.y = idx;
      } else if (ui.slot === 'y' && ui.y === null) {
        ui.slot = 'x'; ui.x = null; ui.typed = '';
      } else {
        if (ui.slot === 'x') ui.x = null; else ui.y = null;
        ui.typed = '';
      }
      hidePick();
      renderPanel();
      return;
    }
    if (e.key === 'Escape') { clearEntry(); renderPanel(); }
  });

  /* ---------- start ---------- */

  buildSetup();
  syncSetup();
  sizeCanvas();
})();
