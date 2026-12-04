/* Treasure Hunt — a coordinate grid game for the whole class. */
(function () {
  'use strict';

  /* ---------- constants ---------- */

  const GX0 = 125, GX1 = 940, GY0 = 60, GY1 = 875;
  const GW = GX1 - GX0;
  const NS = 'http://www.w3.org/2000/svg';
  const INK = '#1B2A41', CARD = '#FFFDF8', XC = '#A9480E', YC = '#1F6F8B', GOLD = '#FFD84D';
  const FONT = 'Lexend, Verdana, sans-serif';

  const TEAM_COLORS = ['#D55E00', '#0072B2', '#009E73', '#E69F00', '#8A5BB0', '#56B4E9'];
  const TEAM_NAMES = ['Red', 'Blue', 'Green', 'Gold', 'Purple', 'Sky'];

  const LEVELS = {
    ten: { N: 10, unit: 1, cols: 6 },
    twenty: { N: 20, unit: 1, cols: 7 },
    halves: { N: 10, unit: 0.5, cols: 6 }
  };
  const CLUES = ['arrows', 'heat', 'steps'];
  const BONUS_LEVELS = ['off', 'some', 'often'];
  const BONUS_RATE = { off: 0, some: 0.2, often: 0.35 };
  const BONUS_TYPES = [
    { key: 'turn', weight: 3 },
    { key: 'point', weight: 3 },
    { key: 'double', weight: 2 },
    { key: 'info', weight: 2 }
  ];
  const BONUS_TEXT = { turn: 'Dig again', point: '+1 point', double: 'Next find ×2', info: 'Map hint, dig again' };
  const PATHS = ['off', 'show', 'draw'];

  const HEAT = [
    { label: 'Hot', color: '#C62828', max: 0.2 },
    { label: 'Warm', color: '#F2A33A', max: 0.4 },
    { label: 'Cold', color: '#1F4E79', max: Infinity }
  ];

  const K_SETTINGS = 'treasureHunt.settings.v1';
  const K_GAME = 'treasureHunt.game.v2';
  const K_PREFS = 'treasureHunt.prefs.v1';

  const reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ---------- small helpers ---------- */

  const $ = (id) => document.getElementById(id);
  const r1 = (n) => Math.round(n * 10) / 10;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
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
  function shuffle(a) {
    for (let k = a.length - 1; k > 0; k--) {
      const m = Math.floor(Math.random() * (k + 1));
      [a[k], a[m]] = [a[m], a[k]];
    }
    return a;
  }

  function rgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [n >> 16, (n >> 8) & 255, n & 255];
  }
  function darken(hex, amt) {
    const c = rgb(hex).map((v) => Math.round(v * (1 - amt)));
    return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
  }
  function luminance(hex) {
    const c = rgb(hex).map((v) => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  /* White or ink, whichever reads better on this color. */
  function textOn(hex) {
    const l = luminance(hex);
    const white = 1.05 / (l + 0.05), ink = (l + 0.05) / (luminance(INK) + 0.05);
    return white >= ink ? '#FFFFFF' : INK;
  }

  /* ---------- state ---------- */

  function defaultSettings() {
    return { map: 'hills', level: 'ten', clue: 'arrows', chests: 1, values: [2, 3, 5], bonus: 'some', teamCount: 4, teamNames: TEAM_NAMES.slice() };
  }

  function cleanValues(v) {
    const d = [2, 3, 5];
    if (!Array.isArray(v) || v.length !== 3) return d;
    return v.map((n, k) => (Number.isInteger(n) && n >= 1 && n <= 20 ? n : d[k]));
  }

  function cleanSettings(s) {
    const d = defaultSettings();
    if (!s || typeof s !== 'object') return d;
    return {
      map: window.TH_MAPS.maps[s.map] ? s.map : d.map,
      level: LEVELS[s.level] ? s.level : d.level,
      clue: CLUES.includes(s.clue) ? s.clue : d.clue,
      chests: [1, 2, 3].includes(s.chests) ? s.chests : d.chests,
      values: cleanValues(s.values),
      bonus: BONUS_LEVELS.includes(s.bonus) ? s.bonus : d.bonus,
      teamCount: Number.isInteger(s.teamCount) && s.teamCount >= 2 && s.teamCount <= 6 ? s.teamCount : d.teamCount,
      teamNames: TEAM_NAMES.map((n, k) => (Array.isArray(s.teamNames) && typeof s.teamNames[k] === 'string' ? s.teamNames[k].slice(0, 14) : n))
    };
  }

  function cleanPrefs(p) {
    p = p && typeof p === 'object' ? p : {};
    let path = p.path;
    if (path === true) path = 'show';
    if (path === false) path = 'off';
    return {
      path: PATHS.includes(path) ? path : 'show',
      sound: p.sound !== false,
      fade: Number.isFinite(p.fade) ? clamp(Math.round(p.fade), 15, 100) : 100
    };
  }

  function validGame(g) {
    try {
      if (!g || !g.settings || !g.round) return null;
      const s = g.settings, r = g.round, n = Array.isArray(s.teams) ? s.teams.length : 0;
      if (!LEVELS[s.level] || !window.TH_MAPS.maps[s.map] || !CLUES.includes(s.clue)) return null;
      if (n < 2 || n > 6) return null;
      if (!Array.isArray(g.scores) || g.scores.length !== n) return null;
      if (!Array.isArray(r.chests) || !r.chests.length || !Array.isArray(r.digs)) return null;
      if (typeof r.turn !== 'number' || r.turn < 0 || r.turn >= n) return null;
      s.values = cleanValues(s.values);
      if (!BONUS_LEVELS.includes(s.bonus)) s.bonus = 'some';
      if (!Array.isArray(g.doubles) || g.doubles.length !== n) g.doubles = g.scores.map(() => false);
      if (r.again === undefined) r.again = null;
      if (r.shade === undefined) r.shade = null;
      r.chests.forEach((c) => { if (!Number.isInteger(c.value)) c.value = 2; });
      return g;
    } catch (e) { return null; }
  }

  let settings = cleanSettings(load(K_SETTINGS));
  const prefs = cleanPrefs(load(K_PREFS));
  let game = validGame(load(K_GAME));
  let history = [];

  const ui = {
    slot: 'x', x: null, y: null, typed: '', busy: false,
    msg: { kind: 'start' }, newDig: -1, revealTimer: 0,
    draw: { stage: 'x', i: null, j: null }
  };

  const level = () => LEVELS[game.settings.level];
  const step = () => GW / level().N;
  const X = (i) => GX0 + i * step();
  const Y = (j) => GY1 - j * step();
  const team = (k) => game.settings.teams[k];
  const drawMode = () => prefs.path === 'draw';

  function fmt(i) {
    const u = level().unit, v = i * u;
    if (u === 1) return String(v);
    const w = Math.floor(v);
    if (v === w) return String(w);
    return w === 0 ? '½' : w + '½';
  }

  function saveGame() { store(K_GAME, game); }
  function savePrefs() { store(K_PREFS, prefs); }
  function saveSettings() { store(K_SETTINGS, settings); }

  function applyFade() { document.documentElement.style.setProperty('--fade', String(prefs.fade / 100)); }

  /* ---------- elements ---------- */

  const setupEl = $('setup'), playEl = $('play');
  const svg = $('map');
  const mapLayer = $('mapLayer'), shadeLayer = $('shadeLayer'), gridLayer = $('gridLayer'), guideLayer = $('guideLayer');
  const pathLayer = $('pathLayer'), marksLayer = $('marksLayer'), labelLayer = $('labelLayer'), fxLayer = $('fxLayer'), hoverLayer = $('hoverLayer');
  const scoresEl = $('scores'), clueEl = $('clue'), turnEl = $('turn'), chestRow = $('chestRow');
  const slotX = $('slotX'), slotY = $('slotY'), padEl = $('pad'), drawHint = $('drawHint');
  const digBtn = $('digBtn'), clearBtn = $('clearBtn'), undoBtn = $('undoBtn'), settingsBtn = $('settingsBtn');
  const sheet = $('sheet'), sheetBackdrop = $('sheetBackdrop'), sheetDone = $('sheetDone');
  const revealBtn = $('revealBtn'), fsBtn = $('fsBtn'), menuBtn = $('menuBtn');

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
      case 'bonus': [880, 1175, 1568].forEach((f, k) => tone(a, f, t + 0.25 + k * 0.07, 0.22, 'sine', 0.1)); break;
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
  function confetti(x, y, colors, count) {
    if (reduceMotion) return;
    for (let k = 0; k < count; k++) {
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

  /* A chest about 2s wide. color fills it in a team color; value writes its points on it. */
  function chestSVG(s, o) {
    o = o || {};
    const q = (n) => r1(n * s);
    const sw = r1(Math.max(2.5, s * 0.1));
    const dash = o.ghost ? ' stroke-dasharray="' + q(0.22) + ' ' + q(0.16) + '"' : '';
    const st = ' stroke="' + INK + '" stroke-width="' + sw + '" stroke-linejoin="round" stroke-linecap="round"' + dash;
    const body = o.color || CARD, lid = o.color ? darken(o.color, 0.18) : CARD;
    let out = '<path d="M' + q(-1) + ',' + q(-0.05) + ' V' + q(-0.38) + ' Q0,' + q(-0.92) + ' ' + q(1) + ',' + q(-0.38) + ' V' + q(-0.05) + ' Z" fill="' + lid + '"' + st + '/>';
    out += '<path d="M' + q(-1) + ',' + q(-0.05) + ' H' + q(1) + ' V' + q(0.8) + ' H' + q(-1) + ' Z" fill="' + body + '"' + st + '/>';
    if (!o.ghost) {
      out += '<path d="M' + q(-0.78) + ',' + q(-0.47) + ' V' + q(0.8) + ' M' + q(0.78) + ',' + q(-0.47) + ' V' + q(0.8) + '" fill="none"' + st + '/>';
      out += '<rect x="' + q(-0.15) + '" y="' + q(-0.2) + '" width="' + q(0.3) + '" height="' + q(0.28) + '" rx="' + q(0.05) + '" fill="' + INK + '"/>';
    }
    if (o.value != null && s >= 17) {
      const tc = o.color ? textOn(o.color) : INK;
      out += '<text x="0" y="' + q(0.62) + '" text-anchor="middle" font-family="' + FONT + '" font-size="' + q(0.6) + '" font-weight="700" fill="' + tc + '">' + o.value + '</text>';
    }
    return out;
  }

  function arrowSVG(dir, rad, color) {
    const v = { right: [1, 0], left: [-1, 0], up: [0, -1], down: [0, 1] }[dir];
    const len = rad * 0.56, hx = v[0] * len, hy = v[1] * len, hl = rad * 0.42;
    const bx = -v[0], by = -v[1], ca = Math.cos(0.65), sa = Math.sin(0.65);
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

  function rangeText(c) { return fmt(c.lo) + '–' + fmt(c.hi); }

  function clueSVG(c, rad) {
    const mode = game.settings.clue, sw = r1(Math.max(2.5, rad * 0.1));
    if (mode === 'heat') return '<circle r="' + r1(rad) + '" fill="' + HEAT[c.heat].color + '" stroke="' + INK + '" stroke-width="' + sw + '"/>';
    if (mode === 'steps') {
      const t = rangeText(c), fs = rad * 0.8;
      const w = Math.max(rad * 2, t.length * fs * 0.58 + rad * 0.7), h = rad * 1.5;
      return '<rect x="' + r1(-w / 2) + '" y="' + r1(-h / 2) + '" width="' + r1(w) + '" height="' + r1(h) + '" rx="' + r1(h / 2) + '" fill="' + CARD + '" stroke="' + INK + '" stroke-width="' + sw + '"/>' +
        '<text y="' + r1(fs * 0.36) + '" text-anchor="middle" font-family="' + FONT + '" font-size="' + r1(fs) + '" font-weight="700" fill="' + INK + '">' + t + '</text>';
    }
    return '<circle r="' + r1(rad) + '" fill="' + CARD + '" stroke="' + INK + '" stroke-width="' + sw + '"/>' + arrowSVG(c.dir, rad, INK);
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
    const fs = N === 20 ? 25 : lv === 'halves' ? 30 : 34;
    let s = '';
    for (let k = 0; k <= N; k++) {
      s += '<text class="tick-label" x="' + r1(X(k)) + '" y="' + (GY1 + fs + 14) + '" font-size="' + fs + '" text-anchor="middle">' + fmt(k) + '</text>';
      if (k > 0) s += '<text class="tick-label" x="' + (GX0 - 16) + '" y="' + r1(Y(k) + fs * 0.36) + '" font-size="' + fs + '" text-anchor="end">' + fmt(k) + '</text>';
    }
    s += '<text class="axis-name ax" x="' + (GX1 + 34) + '" y="' + (GY1 - 22) + '" font-size="40" text-anchor="middle">x</text>';
    s += '<text class="axis-name ay" x="' + (GX0 + 24) + '" y="' + (GY0 - 18) + '" font-size="40" text-anchor="start">y</text>';
    return s;
  }

  function markRadius() { return Math.max(15, Math.min(30, step() * (level().N === 20 ? 0.4 : 0.36))); }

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
    guideLayer.innerHTML = '';
  }

  function renderShade() {
    const z = game.round.shade;
    if (!z) { shadeLayer.innerHTML = ''; return; }
    const pad = step() * 0.42;
    const x0 = X(z.i0) - pad, x1 = X(z.i1) + pad, y0 = Y(z.j1) - pad, y1 = Y(z.j0) + pad;
    shadeLayer.innerHTML = '<rect class="shade" x="' + r1(x0) + '" y="' + r1(y0) + '" width="' + r1(x1 - x0) + '" height="' + r1(y1 - y0) + '" rx="16"/>';
  }

  /* Each team's newest clue stays; older digs shrink to plain holes. */
  function freshDigs() {
    const r = game.round, fresh = new Set(), seen = new Set();
    for (let k = r.digs.length - 1; k >= 0; k--) {
      const d = r.digs[k];
      if (d.result === 'hit' || d.stale || seen.has(d.team)) continue;
      seen.add(d.team);
      fresh.add(k);
    }
    return fresh;
  }

  function markSVG(d, k, rad, latest) {
    let inner;
    if (d.result === 'hit') inner = chestSVG(rad * 1.12, { color: team(d.team).color, value: d.points });
    else if (d.result === 'flip') inner = flipSVG(rad);
    else inner = clueSVG(d.clue, rad);
    const pop = k === ui.newDig ? (d.result === 'hit' ? ' class="mark-chest-pop"' : ' class="mark-pop"') : '';
    return '<g transform="translate(' + r1(X(d.i)) + ',' + r1(Y(d.j)) + ')">' +
      (latest ? '<circle class="ring" r="' + r1(rad + 2) + '"/>' : '') +
      '<g' + pop + '>' + inner + '</g></g>';
  }

  function digLabel(d, rad) {
    const x = X(d.i), y = Y(d.j), fs = level().N === 20 ? 26 : 31;
    const right = x < GX0 + GW * 0.7;
    const above = y - rad - 8 > GY0 + fs;
    const tx = right ? x + rad + 10 : x - rad - 10;
    const ty = above ? y - rad - 8 : y + rad + fs + 4;
    return '<text class="dig-label" x="' + r1(tx) + '" y="' + r1(ty) + '" font-size="' + fs + '" text-anchor="' + (right ? 'start' : 'end') + '">(<tspan fill="' + XC + '">' + fmt(d.i) + '</tspan>, <tspan fill="' + YC + '">' + fmt(d.j) + '</tspan>)</text>';
  }

  function renderMarks(hideLast) {
    const r = game.round, rad = markRadius(), n = r.digs.length, fresh = freshDigs();
    let s = '';
    r.digs.forEach((d, k) => {
      if (hideLast && k === n - 1) return;
      if (d.result === 'hit' || fresh.has(k)) {
        const latest = !hideLast && !r.over && k === n - 1 && d.result !== 'hit';
        s += markSVG(d, k, rad, latest);
      } else {
        s += '<circle class="hole" cx="' + r1(X(d.i)) + '" cy="' + r1(Y(d.j)) + '" r="' + r1(rad * 0.3) + '"/>';
      }
    });
    if (r.revealed) {
      r.chests.forEach((c) => {
        if (!c.found) s += '<g transform="translate(' + r1(X(c.i)) + ',' + r1(Y(c.j)) + ')"><g class="mark-pop">' + chestSVG(rad * 1.12, { ghost: true, value: c.value }) + '</g></g>';
      });
    }
    if (!hideLast && n) s += digLabel(r.digs[n - 1], rad);
    marksLayer.innerHTML = s;
  }

  /* ---------- Show path ---------- */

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

  function staticPath(d) {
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
        const e = Math.max(0, now - t0);
        let cxp = ox, cyp = oy;
        if (tx > 0 && e < tx) {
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

  /* ---------- Draw path: tap x on the x-axis, then up to y ---------- */

  function renderGuides() {
    const r = game.round;
    if (!drawMode() || r.over || ui.busy) { guideLayer.innerHTML = ''; return; }
    const st = step(), dr = ui.draw;
    if (dr.stage === 'x') {
      guideLayer.innerHTML = '<rect id="bandX" class="band-x pulse" x="' + r1(GX0 - st * 0.45) + '" y="' + r1(GY1 - st * 0.42) + '" width="' + r1(GW + st * 0.9) + '" height="' + r1(st * 0.84) + '" rx="' + r1(st * 0.42) + '"/>';
    } else {
      const x = r1(X(dr.i));
      guideLayer.innerHTML = '<rect id="bandY" class="band-y' + (dr.stage === 'y' ? ' pulse' : '') + '" x="' + r1(X(dr.i) - st * 0.42) + '" y="' + r1(GY0 - st * 0.42) + '" width="' + r1(st * 0.84) + '" height="' + r1(GW + st * 0.84) + '" rx="' + r1(st * 0.42) + '"/>' +
        (dr.stage === 'y' ? '<path class="guide-y" d="M' + x + ',' + GY1 + ' V' + GY0 + '"/>' : '');
    }
  }

  function renderTriangle() {
    const dr = ui.draw;
    if (dr.i === null) return;
    const ox = X(0), oy = Y(0), x1 = r1(X(dr.i));
    let s = '';
    if (dr.j !== null) {
      const y1 = r1(Y(dr.j));
      s += '<path class="tri-fill" d="M' + ox + ',' + oy + ' L' + x1 + ',' + oy + ' L' + x1 + ',' + y1 + ' Z"/>';
      s += '<path class="tri-hyp" d="M' + ox + ',' + oy + ' L' + x1 + ',' + y1 + '"/>';
    }
    if (dr.i) s += '<path class="path-x" d="M' + ox + ',' + oy + ' H' + x1 + '"/>';
    if (dr.j) s += '<path class="path-y" d="M' + x1 + ',' + oy + ' V' + r1(Y(dr.j)) + '"/>';
    s += pathLabels({ i: dr.i, j: dr.j === null ? 0 : dr.j });
    pathLayer.innerHTML = s;
  }

  function resetDraw() { ui.draw = { stage: 'x', i: null, j: null }; }

  function flashGuide(id) {
    const el = $(id);
    if (!el) return;
    el.classList.remove('flash');
    void el.getBoundingClientRect();
    el.classList.add('flash');
  }

  function drawTap(p) {
    const N = level().N, dr = ui.draw;
    const nearAxis = p.fj <= 0.75 && p.fj >= -1.8 && p.fi >= -0.5 && p.fi <= N + 0.5;
    const newX = dr.stage === 'x' || (nearAxis && Math.abs(p.fi - dr.i) > 0.5);
    if (newX) {
      if (!nearAxis) { flashGuide('bandX'); sfx('nope'); return; }
      const i = clamp(Math.round(p.fi), 0, N);
      ui.draw = { stage: 'y', i, j: null };
      ui.x = i; ui.y = null; ui.slot = 'y';
    } else {
      if (Math.abs(p.fi - dr.i) > 1.5 || p.fj < -0.6 || p.fj > N + 0.5) { flashGuide('bandY'); sfx('nope'); return; }
      dr.j = clamp(Math.round(p.fj), 0, N);
      dr.stage = 'ready';
      ui.y = dr.j;
    }
    sfx('tick');
    renderTriangle();
    renderGuides();
    renderPanel();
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
    const values = shuffle(s.values.slice());
    return {
      chests: spots.map((p, k) => ({ i: p[0], j: p[1], value: values[k % values.length], found: false, by: null, points: 0 })),
      digs: [], turn, over: false, revealed: false, again: null, shade: null
    };
  }

  function newGame() {
    const teams = [];
    for (let k = 0; k < settings.teamCount; k++) {
      teams.push({ name: (settings.teamNames[k] || '').trim() || TEAM_NAMES[k], color: TEAM_COLORS[k] });
    }
    game = {
      settings: { map: settings.map, level: settings.level, clue: settings.clue, chests: settings.chests, values: settings.values.slice(), bonus: settings.bonus, teams },
      scores: teams.map(() => 0),
      doubles: teams.map(() => false),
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
    renderShade();
    renderMarks();
    renderClue(true);
    renderGuides();
    renderPanel();
  }

  const taken = (i, j) => game.round.digs.some((d) => d.i === i && d.j === j);
  const chestAt = (i, j) => game.round.chests.find((c) => !c.found && c.i === i && c.j === j);

  function nearest(i, j) {
    let best = null, bd = Infinity;
    game.round.chests.forEach((c) => {
      if (c.found) return;
      const dd = Math.abs(c.i - i) + Math.abs(c.j - j) + 0.001 * Math.hypot(c.i - i, c.j - j);
      if (dd < bd) { bd = dd; best = c; }
    });
    return best;
  }

  function clueFor(i, j) {
    const N = level().N, c = nearest(i, j), dx = c.i - i, dy = c.j - j;
    const mode = game.settings.clue;
    if (mode === 'arrows') {
      const ax = Math.abs(dx), ay = Math.abs(dy);
      const across = ax > ay || (ax === ay && Math.random() < 0.5);
      return { dir: across ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'up' : 'down') };
    }
    if (mode === 'steps') {
      const s = Math.abs(dx) + Math.abs(dy), w = N === 20 ? 5 : 3;
      let lo = s - Math.floor(Math.random() * (w + 1));
      lo = clamp(lo, 1, 2 * N - w);
      if (lo > s) lo = s;
      if (lo + w < s) lo = s - w;
      return { lo, hi: lo + w };
    }
    const dist = Math.hypot(dx, dy) / N;
    return { heat: HEAT.findIndex((h) => dist <= h.max) };
  }

  function quarterOf(c) {
    const N = level().N, mid = N / 2;
    const side = (v) => (v < mid ? 0 : v > mid ? 1 : Math.random() < 0.5 ? 0 : 1);
    const si = side(c.i), sj = side(c.j);
    return { i0: si ? mid : 0, i1: si ? N : mid, j0: sj ? mid : 0, j1: sj ? N : mid };
  }

  function rollBonus(who) {
    if (Math.random() >= (BONUS_RATE[game.settings.bonus] || 0)) return null;
    const total = BONUS_TYPES.reduce((a, b) => a + b.weight, 0);
    let pick = Math.random() * total, key = BONUS_TYPES[0].key;
    for (const b of BONUS_TYPES) {
      if (pick < b.weight) { key = b.key; break; }
      pick -= b.weight;
    }
    if (key === 'double' && game.doubles[who]) key = 'point';
    return key;
  }

  function msgFromDig(d) {
    if (d.result === 'hit') return { kind: 'hit', i: d.i, j: d.j, team: d.team, points: d.points, doubled: !!d.doubled };
    if (d.result === 'flip') return { kind: 'flip', i: d.i, j: d.j, team: d.team };
    return { kind: 'miss', i: d.i, j: d.j, clue: d.clue, bonus: d.bonus || null, team: d.team };
  }

  function snapshot() {
    history.push(JSON.stringify({ scores: game.scores, doubles: game.doubles, round: game.round }));
    if (history.length > 80) history.shift();
  }

  function doDig() {
    const r = game.round;
    if (ui.busy || r.over || ui.x === null || ui.y === null) return;
    const i = ui.x, j = ui.y;
    if (taken(i, j)) {
      ui.msg = { kind: 'taken', i, j };
      renderClue(true);
      sfx('nope');
      return;
    }
    snapshot();

    const who = r.turn, n = game.settings.teams.length, extra = r.again !== null;
    const d = { i, j, team: who };
    const c = chestAt(i, j);
    if (c) {
      let pts = c.value;
      if (game.doubles[who]) { pts *= 2; game.doubles[who] = false; d.doubled = true; }
      c.found = true;
      c.by = who;
      c.points = pts;
      game.scores[who] += pts;
      d.result = 'hit';
      d.points = pts;
      r.digs.forEach((o) => { if (o.result !== 'hit') o.stale = true; });
    } else if (!extra && i !== j && chestAt(j, i)) {
      d.result = 'flip';
    } else {
      d.result = 'miss';
      d.clue = clueFor(i, j);
      if (!extra) d.bonus = rollBonus(who);
    }
    r.digs.push(d);

    r.shade = null;
    r.over = r.chests.every((ch) => ch.found);
    if (d.bonus === 'point') game.scores[who] += 1;
    if (d.bonus === 'double') game.doubles[who] = true;
    if (!r.over && (d.result === 'flip' || d.bonus === 'turn' || d.bonus === 'info')) {
      r.again = who;
      if (d.bonus === 'info') r.shade = quarterOf(nearest(i, j));
    } else {
      r.again = null;
      r.turn = (who + 1) % n;
    }
    saveGame();

    const drawn = drawMode();
    clearEntry();
    ui.busy = true;
    renderMarks(true);
    renderGuides();
    renderPanel();

    let run;
    if (prefs.path === 'show') run = walkPath(d);
    else { if (!drawn) pathLayer.innerHTML = ''; run = Promise.resolve(); }
    run.then(() => burst(d)).then(() => {
      ui.busy = false;
      ui.newDig = r.digs.length - 1;
      renderMarks();
      ui.newDig = -1;
      renderShade();
      ui.msg = msgFromDig(d);
      renderClue(true);
      renderGuides();
      renderPanel();
      if (d.result === 'hit') celebrate(d);
      else sfx(d.result === 'flip' ? 'flip' : 'miss');
      if (d.bonus) { sfx('bonus'); bump(who); }
    });
  }

  function bump(k) {
    const chip = scoresEl.children[k];
    if (chip) { chip.classList.remove('is-bump'); void chip.offsetWidth; chip.classList.add('is-bump'); }
  }

  function celebrate(d) {
    sfx('hit');
    const m = svg.getScreenCTM();
    if (m) {
      const p = svg.createSVGPoint();
      p.x = X(d.i); p.y = Y(d.j);
      const q = p.matrixTransform(m);
      confetti(q.x, q.y, [team(d.team).color, GOLD, XC, YC, INK], 90 + d.points * 14);
    }
    bump(d.team);
  }

  function undo() {
    if (ui.busy || !history.length) return;
    const prev = JSON.parse(history.pop());
    game.scores = prev.scores;
    game.doubles = prev.doubles;
    game.round = prev.round;
    const r = game.round;
    ui.msg = r.digs.length ? msgFromDig(r.digs[r.digs.length - 1]) : { kind: 'start' };
    if (r.digs.length && prefs.path === 'show') staticPath(r.digs[r.digs.length - 1]); else pathLayer.innerHTML = '';
    clearEntry();
    disarmReveal();
    saveGame();
    renderShade();
    renderMarks();
    renderClue(true);
    renderGuides();
    renderPanel();
  }

  function reveal() {
    const r = game.round;
    if (ui.busy || r.over) return;
    if (!ui.revealTimer) {
      revealBtn.textContent = 'Tap again to reveal';
      revealBtn.classList.add('is-confirm');
      ui.revealTimer = setTimeout(disarmReveal, 3500);
      return;
    }
    disarmReveal();
    snapshot();
    r.revealed = true;
    r.over = true;
    r.again = null;
    r.shade = null;
    clearEntry();
    saveGame();
    ui.msg = { kind: 'revealed' };
    closeSheet();
    renderShade();
    renderMarks();
    renderClue(true);
    renderGuides();
    renderPanel();
  }

  function disarmReveal() {
    clearTimeout(ui.revealTimer);
    ui.revealTimer = 0;
    revealBtn.textContent = 'Reveal treasure';
    revealBtn.classList.remove('is-confirm');
  }

  /* ---------- entry ---------- */

  function clearEntry() {
    ui.x = null; ui.y = null; ui.slot = 'x'; ui.typed = '';
    resetDraw();
    hidePick();
  }

  function pick(i) {
    if (ui.busy || game.round.over) return;
    if (ui.slot === 'x') { ui.x = i; ui.slot = 'y'; } else { ui.y = i; }
    ui.typed = '';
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

  function toGrid(evt) {
    const m = svg.getScreenCTM();
    if (!m) return null;
    const p = svg.createSVGPoint();
    p.x = evt.clientX; p.y = evt.clientY;
    const q = p.matrixTransform(m.inverse());
    const st = step();
    return { fi: (q.x - GX0) / st, fj: (GY1 - q.y) / st };
  }

  function nearestPoint(p) {
    const N = level().N;
    if (!p || p.fi < -0.5 || p.fj < -0.5 || p.fi > N + 0.5 || p.fj > N + 0.5) return null;
    return { i: clamp(Math.round(p.fi), 0, N), j: clamp(Math.round(p.fj), 0, N) };
  }

  function showGhost(p) {
    const g = $('ghost');
    if (!g) return;
    let at = null;
    if (p && !ui.busy && !game.round.over) {
      if (!drawMode()) at = nearestPoint(p);
      else {
        const N = level().N, dr = ui.draw;
        const nearAxis = p.fj <= 0.75 && p.fj >= -1.8 && p.fi >= -0.5 && p.fi <= N + 0.5;
        if (dr.stage === 'x' || (nearAxis && Math.abs(p.fi - dr.i) > 0.5)) {
          if (nearAxis) at = { i: clamp(Math.round(p.fi), 0, N), j: 0 };
        } else if (Math.abs(p.fi - dr.i) <= 1.5 && p.fj >= -0.6 && p.fj <= N + 0.5) {
          at = { i: dr.i, j: clamp(Math.round(p.fj), 0, N) };
        }
      }
    }
    if (!at) { g.setAttribute('visibility', 'hidden'); return; }
    g.setAttribute('cx', r1(X(at.i)));
    g.setAttribute('cy', r1(Y(at.j)));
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

  svg.addEventListener('pointermove', (e) => showGhost(toGrid(e)));
  svg.addEventListener('pointerleave', () => showGhost(null));
  svg.addEventListener('click', (e) => {
    if (!game || ui.busy || game.round.over) return;
    const g = toGrid(e);
    if (!g) return;
    if (drawMode()) { drawTap(g); showGhost(g); return; }
    const p = nearestPoint(g);
    if (!p) return;
    ui.x = p.i; ui.y = p.j; ui.slot = 'y'; ui.typed = '';
    sfx('tick');
    renderPanel();
    showPick();
  });

  /* ---------- panel ---------- */

  function renderPad() {
    const lv = level();
    padEl.style.setProperty('--cols', lv.cols);
    padEl.classList.toggle('rows-3', Math.ceil((lv.N + 1) / lv.cols) >= 3);
    let s = '';
    for (let i = 0; i <= lv.N; i++) s += '<button type="button" class="pad-btn" data-i="' + i + '">' + fmt(i) + '</button>';
    padEl.innerHTML = s;
  }

  function possessive(name) { return /s$/i.test(name) ? name + '’' : name + '’s'; }

  function renderPanel() {
    const r = game.round, teams = game.settings.teams, over = r.over, draw = drawMode();
    const t = team(r.turn);

    scoresEl.style.setProperty('--cols', teams.length <= 4 ? teams.length : 3);
    scoresEl.innerHTML = teams.map((tm, k) =>
      '<div class="score' + (!over && k === r.turn ? ' is-turn' : '') + '" style="--team:' + tm.color + '">' +
      '<span class="bar"></span><span class="nm">' + esc(tm.name) + '</span>' +
      (game.doubles[k] ? '<span class="x2" title="Next find counts double">×2</span>' : '') +
      '<span class="pts">' + game.scores[k] + '</span></div>'
    ).join('');

    turnEl.style.setProperty('--team', t.color);
    turnEl.innerHTML = over ? '<span class="nm">Round over</span>' : '<span class="dot"></span><span class="nm">' + esc(possessive(t.name)) + ' turn</span>';

    const rad = 24;
    chestRow.innerHTML = r.chests.map((c) => {
      if (c.found) return iconSVG(chestSVG(rad + 6, { color: team(c.by).color, value: c.points }));
      return iconSVG(chestSVG(rad + 6, r.revealed ? { ghost: true, value: c.value } : {}));
    }).join('');

    slotX.textContent = ui.x === null ? 'x' : fmt(ui.x);
    slotY.textContent = ui.y === null ? 'y' : fmt(ui.y);
    slotX.classList.toggle('is-empty', ui.x === null);
    slotY.classList.toggle('is-empty', ui.y === null);
    slotX.classList.toggle('is-active', !over && ui.slot === 'x');
    slotY.classList.toggle('is-active', !over && ui.slot === 'y');
    slotX.disabled = slotY.disabled = over || ui.busy || draw;

    padEl.hidden = draw || over;
    drawHint.hidden = !draw || over;
    if (draw && !over) {
      const st = ui.draw.stage;
      drawHint.innerHTML = '<span>' + (st === 'x' ? 'Tap the <span class="cx">x</span>-axis.' : st === 'y' ? 'Tap up to <span class="cy">y</span>.' : 'Ready to dig.') + '</span>';
    }
    if (!draw) {
      padEl.classList.toggle('for-x', ui.slot === 'x');
      padEl.classList.toggle('for-y', ui.slot === 'y');
      const current = ui.slot === 'x' ? ui.x : ui.y;
      Array.prototype.forEach.call(padEl.children, (b) => {
        b.classList.toggle('is-picked', +b.dataset.i === current);
        b.disabled = over || ui.busy;
      });
    }

    digBtn.style.setProperty('--team', over ? 'var(--ink)' : t.color);
    digBtn.style.setProperty('--team-ink', over ? '#FFFFFF' : textOn(t.color));
    if (over) {
      digBtn.textContent = 'Next round';
      digBtn.disabled = ui.busy;
      clearBtn.disabled = true;
    } else {
      digBtn.textContent = 'Dig';
      digBtn.disabled = ui.busy || ui.x === null || ui.y === null;
      clearBtn.disabled = ui.busy || (ui.x === null && ui.y === null);
    }
    undoBtn.disabled = ui.busy || !history.length;
    revealBtn.disabled = ui.busy || over;
  }

  function coordHTML(i, j) {
    return '(<span class="cx">' + fmt(i) + '</span>, <span class="cy">' + fmt(j) + '</span>)';
  }

  function startVisual() {
    return '<svg viewBox="0 0 100 100" aria-hidden="true">' +
      '<path d="M18,14 V86 M36,14 V86 M54,14 V86 M72,14 V86 M18,86 H90 M18,68 H90 M18,50 H90 M18,32 H90 M18,14 H90" stroke="' + INK + '" stroke-opacity="0.22" stroke-width="2" fill="none"/>' +
      '<path d="M18,86 H90 M18,86 V8" stroke="' + INK + '" stroke-width="3.5" fill="none" stroke-linecap="round"/>' +
      '<path d="M18,86 H72" stroke="' + XC + '" stroke-width="6" stroke-linecap="round" stroke-dasharray="9 6" fill="none"/>' +
      '<path d="M72,86 V32" stroke="' + YC + '" stroke-width="6" stroke-linecap="round" stroke-dasharray="9 6" fill="none"/>' +
      '<circle cx="72" cy="32" r="8" fill="' + GOLD + '" stroke="' + INK + '" stroke-width="3"/></svg>';
  }

  function bonusHTML(key) { return '<span class="bonus"><b>Bonus</b>' + BONUS_TEXT[key] + '</span>'; }

  function renderClue(fresh) {
    const m = ui.msg || { kind: 'start' };
    const mode = game.settings.clue;
    let vis = '', main = '', sub = '', extra = '';
    switch (m.kind) {
      case 'miss': {
        vis = iconSVG(clueSVG(m.clue, mode === 'steps' ? 30 : 44));
        if (mode === 'arrows') main = m.clue.dir.charAt(0).toUpperCase() + m.clue.dir.slice(1) + '.';
        else if (mode === 'heat') main = HEAT[m.clue.heat].label + (m.clue.heat === 0 ? '!' : '.');
        else main = fmt(m.clue.lo) + ' to ' + fmt(m.clue.hi) + ' steps';
        if (m.bonus) extra = bonusHTML(m.bonus);
        break;
      }
      case 'flip':
        vis = iconSVG(flipSVG(44));
        main = 'Flipped!';
        sub = 'Switch <span class="cx">x</span> and <span class="cy">y</span>.';
        break;
      case 'hit':
        vis = iconSVG(chestSVG(40, { color: team(m.team).color, value: m.points }));
        main = 'Treasure!';
        sub = esc(team(m.team).name) + ' +' + m.points + (m.doubled ? ' (×2)' : '');
        break;
      case 'taken':
        vis = '';
        main = 'Already dug.';
        sub = coordHTML(m.i, m.j);
        break;
      case 'revealed':
        vis = iconSVG(chestSVG(38, { ghost: true }));
        main = game.round.chests.filter((c) => !c.found).length > 1 ? 'Here they were.' : 'Here it was.';
        break;
      default:
        vis = startVisual();
        main = 'Say a point.';
    }
    clueEl.innerHTML =
      (vis ? '<div class="clue-visual">' + vis + '</div>' : '') +
      '<div class="clue-text"><div class="clue-main">' + main + '</div>' +
      (sub ? '<div class="clue-sub">' + sub + '</div>' : '') + extra + '</div>';
    if (fresh && !reduceMotion) {
      clueEl.classList.remove('is-fresh');
      void clueEl.offsetWidth;
      clueEl.classList.add('is-fresh');
    }
  }

  /* ---------- settings sheet ---------- */

  let lastFocus = null;
  function openSheet() {
    if (ui.busy) return;
    lastFocus = document.activeElement;
    syncPrefControls();
    sheet.hidden = false;
    sheetBackdrop.hidden = false;
    sheetDone.focus();
  }
  function closeSheet() {
    if (sheet.hidden) return;
    sheet.hidden = true;
    sheetBackdrop.hidden = true;
    disarmReveal();
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  function syncPrefControls() {
    document.querySelectorAll('.seg[data-pref]').forEach((seg) => {
      const key = seg.dataset.pref;
      const val = key === 'sound' ? (prefs.sound ? 'on' : 'off') : prefs[key];
      Array.prototype.forEach.call(seg.children, (b) => b.setAttribute('aria-checked', String(b.dataset.value === val)));
    });
    document.querySelectorAll('input.fade').forEach((el) => { el.value = prefs.fade; el.setAttribute('aria-valuetext', prefs.fade + '%'); });
    fsBtn.textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
  }

  function setPath(v) {
    if (!PATHS.includes(v) || v === prefs.path) return;
    prefs.path = v;
    savePrefs();
    if (!game || playEl.hidden) return;
    clearEntry();
    pathLayer.innerHTML = '';
    renderGuides();
    renderPanel();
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
      if (prefs.path === 'show') staticPath(r.digs[r.digs.length - 1]);
    } else {
      ui.msg = { kind: 'start' };
    }
    renderShade();
    renderMarks();
    renderClue(false);
    renderGuides();
    renderPanel();
    sizeCanvas();
  }

  function showSetup() {
    closeSheet();
    playEl.hidden = true;
    setupEl.hidden = false;
    syncSetup();
  }

  /* ---------- setup ---------- */

  const mapCards = $('mapCards'), teamList = $('teamList'), teamsCount = $('teamsCount');
  const teamsMinus = $('teamsMinus'), teamsPlus = $('teamsPlus'), startBtn = $('startBtn'), resumeBtn = $('resumeBtn');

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
    document.querySelectorAll('.seg[data-setting]').forEach((seg) => {
      const key = seg.dataset.setting;
      Array.prototype.forEach.call(seg.children, (b) => b.setAttribute('aria-checked', String(String(settings[key]) === b.dataset.value)));
    });
    document.querySelectorAll('.value-in').forEach((el) => { el.value = settings.values[+el.dataset.k]; });
    syncPrefControls();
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
      '<button type="button" class="map-card" role="radio" data-map="' + k + '"><span class="thumb">' + window.TH_MAPS.preview(k) + '</span><span class="name">' + window.TH_MAPS.maps[k].name + '</span></button>'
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
        if (seg.dataset.setting) {
          const key = seg.dataset.setting;
          settings[key] = key === 'chests' ? Number(b.dataset.value) : b.dataset.value;
          saveSettings();
          syncSetup();
        } else if (seg.dataset.pref === 'path') {
          setPath(b.dataset.value);
          syncPrefControls();
        } else if (seg.dataset.pref === 'sound') {
          prefs.sound = b.dataset.value === 'on';
          savePrefs();
          syncPrefControls();
          if (prefs.sound) sfx('tick');
        }
      });
    });
    document.querySelectorAll('.value-in').forEach((el) => {
      const k = +el.dataset.k;
      el.addEventListener('input', () => {
        const v = parseInt(el.value, 10);
        if (Number.isInteger(v) && v >= 1 && v <= 20) { settings.values[k] = v; saveSettings(); }
      });
      el.addEventListener('blur', () => { el.value = settings.values[k]; });
    });
    document.querySelectorAll('input.fade').forEach((el) => {
      el.addEventListener('input', () => {
        prefs.fade = clamp(parseInt(el.value, 10) || 100, 15, 100);
        applyFade();
        savePrefs();
        document.querySelectorAll('input.fade').forEach((o) => { if (o !== el) o.value = prefs.fade; });
        el.setAttribute('aria-valuetext', prefs.fade + '%');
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
    if (ui.busy || game.round.over || drawMode()) return;
    ui.slot = el.dataset.slot;
    ui.typed = '';
    renderPanel();
  }));
  digBtn.addEventListener('click', () => { if (game.round.over) nextRound(); else doDig(); });
  clearBtn.addEventListener('click', () => {
    clearEntry();
    if (drawMode()) pathLayer.innerHTML = '';
    renderGuides();
    renderPanel();
  });
  undoBtn.addEventListener('click', undo);
  settingsBtn.addEventListener('click', openSheet);
  sheetDone.addEventListener('click', closeSheet);
  sheetBackdrop.addEventListener('click', closeSheet);
  revealBtn.addEventListener('click', reveal);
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
    if (!sheet.hidden) {
      if (e.key === 'Escape') { e.preventDefault(); closeSheet(); }
      return;
    }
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
      else if (ui.x !== null && !drawMode()) { ui.slot = 'y'; ui.typed = ''; renderPanel(); }
      return;
    }
    if (ui.busy || r.over) return;
    if (drawMode()) {
      if (e.key === 'Escape') { e.preventDefault(); clearEntry(); pathLayer.innerHTML = ''; renderGuides(); renderPanel(); }
      else if (e.key === 'Backspace') {
        e.preventDefault();
        if (ui.draw.stage === 'ready') { ui.draw.stage = 'y'; ui.draw.j = null; ui.y = null; }
        else if (ui.draw.stage === 'y') { clearEntry(); }
        if (ui.draw.i === null) pathLayer.innerHTML = ''; else renderTriangle();
        renderGuides();
        renderPanel();
      }
      return;
    }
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

  applyFade();
  buildSetup();
  syncSetup();
  sizeCanvas();
})();
