/* SOST cinematic layer for Home sections (30-Nov-2026). Each section gets its OWN animation tied to its content:
 *   understand -> four card visuals: block clock (600 s), ConvergenceX memory walk, emission curve to the cap, 50/50 split
 *   dtd        -> ring of eligible miners, a hash falls, the modulo picks one deterministically (illustrative)
 *   verify     -> a chain of blocks whose hashes get checked one by one
 *   research   -> interference field (waves of two sources)
 * plus, everywhere: staggered reveal of cards, a pointer-following light on cards, and a light sweep on headings.
 * Conceptual visuals only (no live data). One shared rAF loop, only visible canvases draw, DPR <= 2, paused when the tab is
 * hidden, and prefers-reduced-motion gets one still frame and no reveal motion. No dependencies. */
(function () {
  'use strict';
  if (window.__sostCine) return; window.__sostCine = true;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var C = { cy: '94,234,212', bl: '96,165,250', vi: '167,139,250', go: '250,204,21', gr: '74,222,128', wh: '226,240,255', pk: '244,114,182' };
  function rgba(c, a) { return 'rgba(' + C[c] + ',' + a + ')'; }
  var SPR = {};
  function spr(c) {
    if (SPR[c]) return SPR[c];
    var s = document.createElement('canvas'), n = 64; s.width = s.height = n; var g = s.getContext('2d');
    var gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    gr.addColorStop(0, rgba(c, 1)); gr.addColorStop(.25, rgba(c, .45)); gr.addColorStop(1, rgba(c, 0)); g.fillStyle = gr; g.fillRect(0, 0, n, n);
    return (SPR[c] = s);
  }
  function light(x, c, y, r, col, a) { if (a <= 0) return; x.globalAlpha = Math.min(1, a); x.drawImage(spr(col), c - r, y - r, r * 2, r * 2); x.globalAlpha = 1; }
  function hash32(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function hex(n, len) { var s = ''; for (var i = 0; i < len; i++) { n = Math.imul(n ^ (n >>> 15), 2246822507) >>> 0; s += '0123456789abcdef'[n & 15]; } return s; }

  /* ---------- registry of animated canvases ---------- */
  var items = [], running = false, raf = 0;
  function add(host, cls, draw, opts) {
    var cv = document.createElement('canvas'); cv.className = cls; cv.setAttribute('aria-hidden', 'true');
    if (opts && opts.prepend) host.insertBefore(cv, host.firstChild); else host.appendChild(cv);
    var it = { cv: cv, ctx: cv.getContext('2d'), draw: draw, vis: false, W: 0, H: 0, st: {} };
    function size() { var r = cv.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2);
      it.W = Math.max(1, r.width); it.H = Math.max(1, r.height); cv.width = Math.round(it.W * d); cv.height = Math.round(it.H * d);
      it.ctx.setTransform(d, 0, 0, d, 0, 0); it.st = {}; if (reduce || !running) draw(it, performance.now(), 16); }
    it.size = size; items.push(it);
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { it.vis = es[0].isIntersecting; kick(); }, { rootMargin: '80px 0px' }).observe(cv);
    else it.vis = true;
    requestAnimationFrame(size);
    return it;
  }
  var last = 0;
  function loop(now) {
    var dt = last ? Math.min(64, now - last) : 16; last = now; var any = false;
    for (var i = 0; i < items.length; i++) if (items[i].vis) { any = true; items[i].draw(items[i], now, dt); }
    if (any && !document.hidden) raf = requestAnimationFrame(loop); else { running = false; last = 0; }
  }
  function kick() { if (reduce || running || document.hidden) return; running = true; raf = requestAnimationFrame(loop); }
  document.addEventListener('visibilitychange', kick);
  window.addEventListener('resize', function () { items.forEach(function (it) { it.size(); }); }, { passive: true });

  /* ---------- What SOST is: one visual per card ---------- */
  function clockArt(it, now) {             // a 600 s block clock, compressed to 6 s per block; each block pulses and stacks
    var x = it.ctx, W = it.W, H = it.H, cx = 34, cy = H / 2, R = H * .36, p = (now / 6000) % 1;
    x.clearRect(0, 0, W, H);
    x.strokeStyle = rgba('bl', .18); x.lineWidth = 3; x.beginPath(); x.arc(cx, cy, R, 0, Math.PI * 2); x.stroke();
    x.strokeStyle = rgba('cy', .95); x.beginPath(); x.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2); x.stroke();
    for (var k = 0; k < 12; k++) { var a = k / 12 * Math.PI * 2; x.fillStyle = rgba('wh', .35); x.fillRect(cx + Math.cos(a) * (R + 6) - 1, cy + Math.sin(a) * (R + 6) - 1, 2, 2); }
    var a2 = -Math.PI / 2 + p * Math.PI * 2; light(x, cx + Math.cos(a2) * R, cy + Math.sin(a2) * R, 10, 'cy', .9);
    var n = Math.floor(now / 6000), bw = 14, gap = 5, cols = Math.floor((W - 80) / (bw + gap));
    for (var b = 0; b < cols; b++) {
      var age = cols - 1 - b, fresh = age === 0 ? Math.max(0, 1 - p * 3) : 0;
      x.fillStyle = rgba(age === 0 ? 'cy' : 'bl', age === 0 ? .9 : .5 - age * .03);
      x.fillRect(70 + b * (bw + gap), cy - bw / 2, bw, bw);
      if (fresh) light(x, 70 + b * (bw + gap) + bw / 2, cy, 26, 'cy', fresh);
    }
    x.fillStyle = rgba('wh', .55); x.font = '600 10px ui-monospace,Menlo,monospace'; x.fillText('next block in ' + Math.ceil((1 - p) * 600) + ' s (illustrative)', 70, cy + bw + 12);
  }
  function memArt(it, now, dt) {           // ConvergenceX: a large memory grid; a state-dependent walk lights cells it touches
    var x = it.ctx, W = it.W, H = it.H, s = it.st;
    if (!s.grid) { s.cs = 7; s.cols = Math.floor(W / s.cs); s.rows = Math.floor(H / s.cs); s.grid = new Float32Array(s.cols * s.rows); s.p = 0; s.state = 0x9e3779b9; s.acc = 0; }
    x.clearRect(0, 0, W, H); s.acc += dt;
    while (s.acc > 18) { s.acc -= 18; for (var k = 0; k < 3; k++) {     // each step: the next address depends on the data just read
      s.state = Math.imul(s.state ^ (s.state >>> 13), 1274126177) ^ (s.grid[s.p] * 255 | 0);
      s.p = (s.state >>> 0) % s.grid.length; s.grid[s.p] = 1; } }
    for (var i = 0; i < s.grid.length; i++) {
      var v = s.grid[i]; s.grid[i] = v * .965; var cx = (i % s.cols) * s.cs, cy = ((i / s.cols) | 0) * s.cs;
      x.fillStyle = v > .02 ? rgba(v > .6 ? 'wh' : 'cy', .12 + v * .85) : 'rgba(96,165,250,.07)'; x.fillRect(cx + 1, cy + 1, s.cs - 2, s.cs - 2);
    }
    var px = (s.p % s.cols) * s.cs + s.cs / 2, py = ((s.p / s.cols) | 0) * s.cs + s.cs / 2; light(x, px, py, 18, 'cy', .9);
  }
  function curveArt(it, now) {             // reward decays by e^-1/4 per epoch; supply approaches the cap asymptotically
    var x = it.ctx, W = it.W, H = it.H, pad = 8, E = 16, cap = 1 - Math.exp(-E / 4);
    x.clearRect(0, 0, W, H);
    var yc = pad + 6; x.strokeStyle = rgba('go', .55); x.setLineDash([4, 5]); x.beginPath(); x.moveTo(pad, yc); x.lineTo(W - pad, yc); x.stroke(); x.setLineDash([]);
    x.fillStyle = rgba('go', .8); x.font = '600 9px ui-monospace,Menlo,monospace'; x.fillText('cap', W - pad - 20, yc - 3);
    var p = Math.min(1, ((now / 9000) % 1.25)), Y = function (e) { return H - pad - (H - 2 * pad - 6) * (1 - Math.exp(-e / 4)) / cap; };
    x.strokeStyle = rgba('cy', .9); x.lineWidth = 2; x.beginPath();
    for (var e = 0; e <= E * p; e += .1) { var X = pad + (W - 2 * pad) * e / E; if (e === 0) x.moveTo(X, Y(e)); else x.lineTo(X, Y(e)); } x.stroke();
    for (var k = 0; k < E * p; k++) { var X2 = pad + (W - 2 * pad) * k / E, h = (H - 2 * pad) * .35 * Math.exp(-k / 4);
      x.fillStyle = rgba('vi', .35); x.fillRect(X2 + 1, H - pad - h, (W - 2 * pad) / E - 3, h); }
    var e2 = E * p; light(x, pad + (W - 2 * pad) * e2 / E, Y(e2), 14, 'cy', .9);
  }
  function splitArt(it, now, dt) {         // each block's subsidy splits: half to the miner, half to the DTD entropic selection
    var x = it.ctx, W = it.W, H = it.H, s = it.st; if (!s.p) s.p = [];
    x.clearRect(0, 0, W, H);
    var src = { x: 16, y: H / 2 }, A = { x: W - 24, y: H * .25 }, B = { x: W - 24, y: H * .75 };
    if (Math.random() < dt / 90) s.p.push({ t: 0, to: s.p.length % 2 ? A : B, c: s.p.length % 2 ? 'cy' : 'go', w: Math.random() * 10 - 5 });
    x.strokeStyle = rgba('bl', .18); x.lineWidth = 1;
    [A, B].forEach(function (T) { x.beginPath(); x.moveTo(src.x, src.y); x.bezierCurveTo(W * .5, src.y, W * .5, T.y, T.x, T.y); x.stroke(); });
    for (var i = s.p.length - 1; i >= 0; i--) { var q = s.p[i]; q.t += dt / 1600; if (q.t >= 1) { s.p.splice(i, 1); continue; }
      var u = q.t, v = 1 - u, T = q.to;
      var px = v * v * v * src.x + 3 * v * v * u * W * .5 + 3 * v * u * u * W * .5 + u * u * u * T.x;
      var py = v * v * v * src.y + 3 * v * v * u * src.y + 3 * v * u * u * T.y + u * u * u * T.y + q.w * Math.sin(u * Math.PI);
      light(x, px, py, 7, q.c, .9); }
    light(x, src.x, src.y, 16, 'wh', .7); light(x, A.x, A.y, 14, 'cy', .8); light(x, B.x, B.y, 14, 'go', .8);
    x.font = '600 9px ui-monospace,Menlo,monospace'; x.fillStyle = rgba('cy', .9); x.fillText('miner 50%', A.x - 64, A.y - 8);
    x.fillStyle = rgba('go', .9); x.fillText('DTD 50%', B.x - 50, B.y + 16);
  }

  /* ---------- DTD: deterministic draw ---------- */
  function dtdArt(it, now) {
    var x = it.ctx, W = it.W, H = it.H, s = it.st, N = 18;
    var cyc = 5200, n = Math.floor(now / cyc), t = (now % cyc) / cyc;
    if (s.n !== n) { s.n = n; s.h = hex(hash32('SOST_LOTTERY_V11' + n), 16); s.win = parseInt(s.h.slice(0, 8), 16) % N; }
    x.clearRect(0, 0, W, H);
    var cx = W * .78, cy = H * .5, R = Math.min(W * .17, H * .36);
    if (W < 700) { cx = W / 2; R = Math.min(W * .32, H * .34); }
    for (var i = 0; i < N; i++) {
      var a = i / N * Math.PI * 2 - Math.PI / 2 + now / 30000, px = cx + Math.cos(a) * R, py = cy + Math.sin(a) * R * .9;
      var isW = i === s.win && t > .55, scan = t > .3 && t < .55 && Math.floor((t - .3) / .25 * N * 2) % N === i;
      light(x, px, py, isW ? 40 : scan ? 24 : 16, isW ? 'go' : scan ? 'wh' : 'bl', isW ? 1 : scan ? .85 : .55);
      x.fillStyle = isW ? '#facc15' : rgba('bl', .95); x.beginPath(); x.arc(px, py, isW ? 6 : 3.5, 0, Math.PI * 2); x.fill();
      if (i > 0) { var a0 = (i - 1) / N * Math.PI * 2 - Math.PI / 2 + now / 30000; x.strokeStyle = rgba('bl', .14); x.lineWidth = 1; x.beginPath(); x.moveTo(cx + Math.cos(a0) * R, cy + Math.sin(a0) * R * .9); x.lineTo(px, py); x.stroke(); }
      if (isW) { x.strokeStyle = rgba('go', .9 * (1 - (t - .55) / .45)); x.lineWidth = 2; x.beginPath(); x.arc(px, py, 8 + (t - .55) * 60, 0, Math.PI * 2); x.stroke();
        x.strokeStyle = rgba('go', .5); x.lineWidth = 1; x.beginPath(); x.moveTo(cx, cy); x.lineTo(px, py); x.stroke(); }
    }
    // the hash: characters fall into the centre, then "mod N" resolves
    x.font = '600 13px ui-monospace,Menlo,monospace'; x.textAlign = 'center';
    if (W < 700) { x.textAlign = 'start'; return; }                 // phones: the ring only, no text behind the cards
    var shown = Math.min(16, Math.floor(t / .3 * 16));
    x.fillStyle = rgba('cy', .9); x.fillText(s.h.slice(0, shown), cx, cy - 6);
    if (t > .3) { x.fillStyle = rgba('wh', Math.min(1, (t - .3) * 5) * .8); x.fillText('mod ' + N + (t > .55 ? ' = ' + s.win : ''), cx, cy + 12); }
    x.textAlign = 'start';
    light(x, cx, cy, R * .7, 'vi', .12);
  }

  /* ---------- Verify: a chain of blocks checked one by one ---------- */
  function verifyArt(it, now) {
    var x = it.ctx, W = it.W, H = it.H, n = Math.max(5, Math.floor(W / 120)), bw = Math.min(70, W / n * .55), y = H / 2;
    var t = (now / 7000) % 1, k = Math.floor(t * (n + 2));
    x.clearRect(0, 0, W, H);
    for (var i = 0; i < n; i++) {
      var bx = (i + .5) * W / n, ok = i < k, cur = i === k;
      if (i > 0) { x.strokeStyle = rgba(ok ? 'gr' : 'bl', ok ? .7 : .22); x.lineWidth = ok ? 2 : 1; x.beginPath(); x.moveTo(bx - W / n + bw / 2, y); x.lineTo(bx - bw / 2, y); x.stroke(); }
      if (ok || cur) light(x, bx, y, bw * .9, ok ? 'gr' : 'cy', ok ? .25 : .5);
      x.strokeStyle = rgba(ok ? 'gr' : cur ? 'cy' : 'bl', ok ? .85 : cur ? .95 : .3); x.lineWidth = 1.4;
      x.strokeRect(bx - bw / 2, y - bw * .32, bw, bw * .64);
      x.font = '600 9px ui-monospace,Menlo,monospace'; x.fillStyle = rgba(ok ? 'gr' : 'wh', ok ? .9 : .4);
      x.fillText(hex(hash32('blk' + i), 6), bx - bw / 2 + 5, y - 2);
      if (ok) { x.strokeStyle = rgba('gr', 1); x.lineWidth = 2; x.beginPath(); x.moveTo(bx - 6, y + 9); x.lineTo(bx - 2, y + 13); x.lineTo(bx + 7, y + 5); x.stroke(); }
      if (cur) { var sw = ((now / 300) % 1); x.fillStyle = rgba('cy', .35); x.fillRect(bx - bw / 2, y - bw * .32 + sw * bw * .64, bw, 2); }
    }
  }

  /* ---------- Research: interference of two wave sources ---------- */
  function waveArt(it, now) {
    var x = it.ctx, W = it.W, H = it.H, st = 10, a = { x: W * .3, y: H * .5 }, b = { x: W * .7, y: H * .5 }, k = .055, w = now / 420;
    x.clearRect(0, 0, W, H);
    for (var gx = st / 2; gx < W; gx += st) for (var gy = st / 2; gy < H; gy += st) {
      var d1 = Math.hypot(gx - a.x, gy - a.y), d2 = Math.hypot(gx - b.x, gy - b.y);
      var v = (Math.sin(d1 * k - w) + Math.sin(d2 * k - w)) / 2;
      if (v > .35) { x.fillStyle = rgba(v > .8 ? 'cy' : 'bl', (v - .35) * .5); x.fillRect(gx - 1.2, gy - 1.2, 2.4, 2.4); }
    }
    light(x, a.x, a.y, 30, 'cy', .5); light(x, b.x, b.y, 30, 'vi', .5);
    v17stamp(x, W, H);
  }

  /* ---------- Network status: a pulse line that beats when the public node reports a NEW block (real signal) ---------- */
  var beatAt = -1e9, tipSeen = null;
  function pulseArt(it, now) {
    var x = it.ctx, W = it.W, H = it.H, y0 = H * .55, s = it.st;
    if (!s.buf) { s.buf = new Float32Array(Math.max(2, Math.floor(W / 2))); s.i = 0; s.acc = 0; }
    s.acc += 16; while (s.acc > 22) { s.acc -= 22;
      var since = now - beatAt, v = 0;
      if (since < 900) { var q = since / 900; v = q < .12 ? -q / .12 * .25 : q < .22 ? -.25 + (q - .12) / .1 * 1.25 : q < .34 ? 1 - (q - .22) / .12 * 1.4 : q < .5 ? -.4 + (q - .34) / .16 * .4 : 0; }
      else { var ph = (now % 1600) / 1600; v = ph < .08 ? Math.sin(ph / .08 * Math.PI) * .12 : 0; }      // idle: soft heartbeat
      s.buf[s.i] = v; s.i = (s.i + 1) % s.buf.length; }
    x.clearRect(0, 0, W, H); var n = s.buf.length;
    x.lineWidth = 2; x.strokeStyle = rgba('gr', .85); x.beginPath();
    for (var k = 0; k < n; k++) { var v2 = s.buf[(s.i + k) % n], px = k * 2, py = y0 - v2 * H * .38; if (k === 0) x.moveTo(px, py); else x.lineTo(px, py); }
    x.stroke(); var lv = s.buf[(s.i + n - 1) % n]; light(x, (n - 1) * 2, y0 - lv * H * .38, 18, 'gr', .9);
    if (now - beatAt < 1400) { x.font = '600 11px ui-monospace,Menlo,monospace'; x.fillStyle = rgba('gr', 1 - (now - beatAt) / 1400); x.fillText('new block', W - 90, 16); }
  }

  /* ---------- Technology / Four ideas: particles descend a landscape into a stable basin (convergence) ---------- */
  function basinArt(it, now, dt) {
    var x = it.ctx, W = it.W, H = it.H, s = it.st, bx = W * .78, by = H * .62;
    function f(px, py) { var dx = (px - bx) / W, dy = (py - by) / H; return dx * dx * 3 + dy * dy * 5 + .08 * Math.sin(px * .02) * Math.cos(py * .025); }
    if (!s.p) { s.p = []; for (var k = 0; k < 90; k++) s.p.push({ x: Math.random() * W, y: Math.random() * H, tr: [] }); }
    x.clearRect(0, 0, W, H);
    for (var r = 1; r <= 6; r++) { x.strokeStyle = rgba('vi', .05 + .02 * (6 - r)); x.beginPath(); x.ellipse(bx, by, r * W * .07, r * H * .055, 0, 0, Math.PI * 2); x.stroke(); }
    s.p.forEach(function (q) {
      var e = 2, gx = (f(q.x + e, q.y) - f(q.x - e, q.y)) / (2 * e), gy = (f(q.x, q.y + e) - f(q.x, q.y - e)) / (2 * e);
      q.x -= gx * dt * 9000 / W * W / 600; q.y -= gy * dt * 9000 / H * H / 600;
      q.tr.push(q.x, q.y); if (q.tr.length > 24) q.tr.splice(0, 2);
      if (Math.hypot(q.x - bx, q.y - by) < 6 || Math.random() < .0015) { q.x = Math.random() * W; q.y = Math.random() * H; q.tr = []; }
      x.strokeStyle = rgba('pk', .45); x.lineWidth = 1.2; x.beginPath();
      for (var j = 0; j < q.tr.length; j += 2) { if (j === 0) x.moveTo(q.tr[j], q.tr[j + 1]); else x.lineTo(q.tr[j], q.tr[j + 1]); } x.stroke();
      light(x, q.x, q.y, 9, 'pk', .95); x.fillStyle = rgba('wh', .8); x.fillRect(q.x - 1, q.y - 1, 2, 2);
    });
    light(x, bx, by, 70, 'vi', .5 + .2 * Math.sin(now / 700));
  }
  /* ---------- Blockchain: the chain grows, each new block links to the previous one ---------- */
  function chainArt(it, now) {
    var x = it.ctx, W = it.W, H = it.H, per = 3600, n = Math.floor(now / per), t = (now % per) / per, bw = 54, gap = 34, y = H / 2;
    x.clearRect(0, 0, W, H);
    var slide = Math.min(1, t * 2.2), ease = 1 - Math.pow(1 - slide, 3), off = (1 - ease) * (bw + gap);
    var cols = Math.ceil(W / (bw + gap)) + 1;
    for (var i = 0; i < cols; i++) {
      var bx = W - 40 - bw - i * (bw + gap) + (i === 0 ? off * 0 : 0) - (i > 0 ? 0 : 0) + (1 - ease) * (bw + gap) * (i === 0 ? 1 : 1) - (1 - ease) * (bw + gap);
      bx = W - 40 - bw - i * (bw + gap) + (i === 0 ? (1 - ease) * 120 : 0);
      var newest = i === 0, a = newest ? ease : 1, h = n - i;
      if (i < cols - 1) { x.strokeStyle = rgba('cy', (newest ? ease : 1) * .45); x.lineWidth = 1.5; x.beginPath(); x.moveTo(bx, y); x.lineTo(bx - gap, y); x.stroke(); }
      if (newest) light(x, bx + bw / 2, y, 60, 'cy', (1 - t) * .6);
      x.globalAlpha = a; x.strokeStyle = rgba(newest ? 'cy' : 'bl', newest ? .95 : .45); x.lineWidth = 1.4; x.strokeRect(bx, y - 18, bw, 36);
      x.fillStyle = rgba('wh', newest ? .9 : .45); x.font = '600 10px ui-monospace,Menlo,monospace'; x.fillText(i === 0 ? 'tip' : 'tip-' + i, bx + 6, y - 3);
      x.fillStyle = rgba('cy', newest ? .8 : .35); x.fillText(hex(hash32('b' + h), 6), bx + 6, y + 11); x.globalAlpha = 1;
    }
  }
  /* ---------- Mining: 8 GB in RAM (4 GB dataset + 4 GB scratchpad) with data-dependent reads jumping across it ---------- */
  function ramArt(it, now, dt) {
    var x = it.ctx, W = it.W, H = it.H, s = it.st, cols = 64, rows = 4, pad = 20, cw = (W - 2 * pad) / cols, ch = Math.min(16, (H - 64) / (rows * 2));
    if (!s.heat) { s.heat = new Float32Array(cols * rows * 2); s.state = 7; s.acc = 0; s.last = null; }
    x.clearRect(0, 0, W, H);
    var fill = Math.min(1, (now % 14000) / 4000);
    [['dataset 4 GB', 0, 'bl'], ['scratchpad 4 GB', 1, 'vi']].forEach(function (b) {
      var y0 = 18 + b[1] * (rows * ch + 26); x.fillStyle = rgba(b[2], .8); x.font = '600 10px ui-monospace,Menlo,monospace'; x.fillText(b[0], pad, y0 - 5);
      for (var i = 0; i < cols * rows; i++) { var cx = pad + (i % cols) * cw, cy = y0 + ((i / cols) | 0) * ch, k = b[1] * cols * rows + i, v = s.heat[k];
        var built = i / (cols * rows) < fill; s.heat[k] = v * .95;
        x.fillStyle = v > .05 ? rgba('wh', .2 + v * .8) : rgba(b[2], built ? .22 : .05); x.fillRect(cx + .5, cy + .5, cw - 1, ch - 1); }
    });
    if (fill >= 1) { s.acc += dt; while (s.acc > 40) { s.acc -= 40;
      s.state = Math.imul(s.state ^ (s.state >>> 11), 2654435761) >>> 0; var k = s.state % (cols * rows * 2); s.heat[k] = 1;
      var bb = (k / (cols * rows)) | 0, ii = k % (cols * rows), px = pad + (ii % cols) * cw + cw / 2, py = 18 + bb * (rows * ch + 26) + ((ii / cols) | 0) * ch + ch / 2;
      if (s.last) s.trail = [s.last, [px, py], now]; s.last = [px, py]; } }
    if (s.trail && now - s.trail[2] < 300) { x.strokeStyle = rgba('cy', .6); x.beginPath(); x.moveTo(s.trail[0][0], s.trail[0][1]); x.lineTo(s.trail[1][0], s.trail[1][1]); x.stroke(); light(x, s.trail[1][0], s.trail[1][1], 14, 'cy', .9); }
    if (fill < 1) { x.fillStyle = rgba('wh', .7); x.fillText('building dataset… ' + Math.round(fill * 100) + ' %', W - pad - 160, H - 6); }
    else { x.fillStyle = rgba('cy', .8); x.fillText('memory-hard reads: next address depends on the data just read', pad, H - 6); }
  }

  /* ---------- App & videos: a projector beam with dust and film frames drifting through it ---------- */
  function beamArt(it, now, dt) {
    var x = it.ctx, W = it.W, H = it.H, s = it.st, ox = W * .98, oy = H * .12;
    if (!s.d) { s.d = []; for (var k = 0; k < 70; k++) s.d.push({ x: Math.random(), y: Math.random(), v: .2 + Math.random() }); s.f = 0; }
    x.clearRect(0, 0, W, H);
    var g = x.createLinearGradient(ox, oy, W * .35, H * .7); g.addColorStop(0, 'rgba(226,240,255,.16)'); g.addColorStop(1, 'rgba(226,240,255,0)');
    x.fillStyle = g; x.beginPath(); x.moveTo(ox, oy); x.lineTo(W * .25, H * .2); x.lineTo(W * .45, H * 1.05); x.closePath(); x.fill();
    light(x, ox, oy, 46, 'wh', .55 + .1 * Math.sin(now / 90));
    s.d.forEach(function (q) { q.x -= q.v * dt / 40000; q.y += Math.sin(now / 1500 + q.v * 9) * .0004; if (q.x < .2) { q.x = 1; q.y = Math.random(); }
      var px = q.x * W, py = q.y * H, a = Math.max(0, .5 - Math.abs((py - (oy + (H * .6) * (1 - q.x))) / H));      // brighter inside the beam
      if (a > .05) { x.fillStyle = rgba('wh', a); x.fillRect(px, py, 1.5, 1.5); } });
    s.f = (s.f + dt / 9000) % 1; var fw = 46, fh = 32;
    for (var k = 0; k < 4; k++) { var u = (s.f + k / 4) % 1, fx2 = ox - u * W * .7, fy2 = oy + u * H * .55;
      x.globalAlpha = Math.sin(u * Math.PI) * .5; x.strokeStyle = rgba('go', .8); x.lineWidth = 1; x.strokeRect(fx2 - fw / 2, fy2 - fh / 2, fw, fh);
      for (var h = 0; h < 4; h++) { x.fillStyle = rgba('go', .7); x.fillRect(fx2 - fw / 2 + 4 + h * 11, fy2 - fh / 2 - 5, 5, 3); x.fillRect(fx2 - fw / 2 + 4 + h * 11, fy2 + fh / 2 + 2, 5, 3); }
      x.globalAlpha = 1; }
  }

  /* ---------- Ecosystem / every block: a 288-tick orbit; each tick is a block, a gold flash closes each 288-block cycle ---------- */
  function orbitArt(it, now) {
    var x = it.ctx, W = it.W, H = it.H, cx = W / 2, cy = H * .5, R = Math.min(H * .44, W * .4), N = 288;
    var per = 26000, t = (now % per) / per, k = Math.floor(t * N);
    x.clearRect(0, 0, W, H);
    for (var i = 0; i < N; i++) { var a = i / N * Math.PI * 2 - Math.PI / 2, r0 = R - (i % 24 === 0 ? 7 : 3);
      x.strokeStyle = i <= k ? rgba(i === k ? 'wh' : 'cy', i === k ? 1 : .55) : rgba('bl', .14); x.lineWidth = i % 24 === 0 ? 1.6 : 1;
      x.beginPath(); x.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); x.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); x.stroke(); }
    var ak = k / N * Math.PI * 2 - Math.PI / 2; light(x, cx + Math.cos(ak) * R, cy + Math.sin(ak) * R, 16, 'cy', .9);
    light(x, cx, cy, R * .55, 'go', .1 + .5 * Math.pow(t, 6));                      // the reserve builds up towards the entropic selection
    if (t > .97 || t < .04) { var f = t > .97 ? (t - .97) / .03 : 1 - t / .04; light(x, cx, cy, R * 1.4, 'go', f * .7); }
    x.font = '600 10px ui-monospace,Menlo,monospace'; x.textAlign = 'center'; x.fillStyle = rgba('wh', .55);
    x.fillText('288 blocks', cx, cy - 2); x.fillText('one Jackpot entropic selection', cx, cy + 12); x.fillStyle = rgba('wh', .3); x.fillText('(illustrative)', cx, cy + 26);
    x.textAlign = 'start';
  }

  /* ---------- V17 visuals: always stamped, so nothing proposed can be read as live (V16 visuals carry no stamp) ---------- */
  function v17stamp(x, W, H, extra) {
    var t = 'V17 · PROPOSED · NOT ACTIVE' + (extra ? ' · ' + extra : ''); x.font = '700 10px ui-monospace,Menlo,monospace';
    var w = x.measureText(t).width + 16, X = W - w - 10, Y = 8; x.setLineDash([4, 3]); x.strokeStyle = rgba('vi', .85); x.lineWidth = 1;
    x.strokeRect(X, Y, w, 20); x.setLineDash([]); x.fillStyle = 'rgba(12,8,24,.85)'; x.fillRect(X + 1, Y + 1, w - 2, 18);
    x.fillStyle = rgba('vi', 1); x.fillText(t, X + 8, Y + 14);
  }
  function node(x, X, Y, r, c, label, a) { light(x, X, Y, r * 2.6, c, .35 * (a == null ? 1 : a)); x.strokeStyle = rgba(c, .9); x.lineWidth = 1.5; x.beginPath(); x.arc(X, Y, r, 0, Math.PI * 2); x.stroke();
    if (label) { x.font = '600 10px ui-monospace,Menlo,monospace'; x.textAlign = 'center'; x.fillStyle = rgba('wh', .75); x.fillText(label, X, Y + r + 14); x.textAlign = 'start'; } }
  function lerp(a, b, t) { return a + (b - a) * t; }
  // Useful Compute economics: customer locks Compute Credits -> bonded providers + verifier nodes are paid for verified work, unearned part returns
  function ucEcoArt(it, now) {
    var x = it.ctx, W = it.W, H = it.H, y = H * .58, C = { x: W * .08, y: y }, L = { x: W * .34, y: y }, P = [0, 1, 2].map(function (k) { return { x: W * .66, y: y - 34 + k * 34 }; }), A = { x: W * .9, y: y };
    var per = 6000, t = (now % per) / per; x.clearRect(0, 0, W, H);
    x.strokeStyle = rgba('bl', .2); x.lineWidth = 1; x.beginPath(); x.moveTo(C.x, C.y); x.lineTo(L.x, L.y); P.forEach(function (p) { x.moveTo(L.x, L.y); x.lineTo(p.x, p.y); x.moveTo(p.x, p.y); x.lineTo(A.x, A.y); }); x.stroke();
    node(x, C.x, C.y, 9, 'wh', 'customer'); x.strokeStyle = rgba('go', .9); x.strokeRect(L.x - 12, L.y - 10, 24, 20); x.fillStyle = rgba('wh', .75); x.font = '600 10px ui-monospace,Menlo,monospace'; x.textAlign = 'center'; x.fillText('locked deposit', L.x, L.y + 26); x.textAlign = 'start';
    P.forEach(function (p, k) { node(x, p.x, p.y, 6, 'cy', k === 2 ? 'bonded providers' : null); }); node(x, A.x, A.y, 8, 'gr', 'verifiers');
    if (t < .25) light(x, lerp(C.x, L.x, t / .25), y, 9, 'go', 1);
    else if (t < .5) P.forEach(function (p) { light(x, lerp(L.x, p.x, (t - .25) / .25), lerp(L.y, p.y, (t - .25) / .25), 6, 'cy', .9); });
    else if (t < .7) P.forEach(function (p) { light(x, lerp(p.x, A.x, (t - .5) / .2), lerp(p.y, A.y, (t - .5) / .2), 5, 'wh', .8); });
    else if (t < .85) { var q = (t - .7) / .15; P.forEach(function (p) { light(x, p.x, p.y, 14 * (1 - q) + 6, 'go', .9); }); x.fillStyle = rgba('gr', .9); x.font = '600 11px ui-monospace,Menlo,monospace'; x.fillText('verified → paid', A.x - 120, A.y - 22); }
    else { var q2 = (t - .85) / .15; light(x, lerp(L.x, C.x, q2), y + 16 * Math.sin(q2 * Math.PI), 6, 'go', .7); x.fillStyle = rgba('go', .8); x.font = '600 10px ui-monospace,Menlo,monospace'; x.fillText('unearned part returns', C.x + 14, y + 34); }
    v17stamp(x, W, H, 'testnet');
  }
  // Universal Assets: one asset through its four native operations
  function uaLifeArt(it, now) {
    var x = it.ctx, W = it.W, H = it.H, y = H * .6, st = ['GENESIS', 'ISSUE', 'TRANSFER', 'BURN'], cs = ['go', 'cy', 'bl', 'pk'], per = 8000, t = (now % per) / per;
    x.clearRect(0, 0, W, H); var X = function (k) { return W * (.12 + k * .25); };
    x.strokeStyle = rgba('bl', .25); x.beginPath(); x.moveTo(X(0), y); x.lineTo(X(3), y); x.stroke();
    var pos = t * 3.4, k0 = Math.min(3, Math.floor(pos));
    st.forEach(function (n, k) { var on = k <= k0; node(x, X(k), y, 10, cs[k], null, on ? 1 : .2); x.font = '700 10px ui-monospace,Menlo,monospace'; x.textAlign = 'center'; x.fillStyle = rgba(cs[k], on ? 1 : .35); x.fillText(n, X(k), y + 28); x.textAlign = 'start'; });
    if (pos < 3) { var px = lerp(X(Math.floor(pos)), X(Math.floor(pos) + 1), pos % 1), n = pos < 1 ? 1 : 3; for (var i = 0; i < n; i++) light(x, px - i * 12, y - 22 - i * 3, 8, 'go', .9); }
    else { var q = (pos - 3) / .4; for (var j = 0; j < 14; j++) { var a = j / 14 * Math.PI * 2; light(x, X(3) + Math.cos(a) * q * 40, y - 22 + Math.sin(a) * q * 30, 5, 'pk', 1 - q); } }
    x.fillStyle = rgba('wh', .5); x.font = '600 10px ui-monospace,Menlo,monospace'; x.fillText('SOST supply never touched · check the asset_id, not the symbol', X(0) - 20, H - 8);
    v17stamp(x, W, H, 'activation locked');
  }
  // Bridge: SOST lane and Ethereum lane; deposit -> final -> mint wSOST; burn -> storage proof -> release
  function bridgeArt(it, now) {
    var x = it.ctx, W = it.W, H = it.H, yS = H * .42, yE = H * .8, per = 9000, t = (now % per) / per;
    x.clearRect(0, 0, W, H); x.font = '600 10px ui-monospace,Menlo,monospace';
    [[yS, 'SOST', 'cy'], [yE, 'Ethereum', 'vi']].forEach(function (l) { x.fillStyle = rgba(l[2], .85); x.fillText(l[1], 8, l[0] - 10);
      for (var b = 0; b < 14; b++) { var bx = 80 + b * (W - 100) / 14; x.strokeStyle = rgba(l[2], .3); x.strokeRect(bx, l[0] - 7, 18, 14); } });
    var dX = 80 + 3 * (W - 100) / 14 + 9, mX = 80 + 7 * (W - 100) / 14 + 9, bX = 80 + 9 * (W - 100) / 14 + 9, rX = 80 + 12 * (W - 100) / 14 + 9;
    function lab(s2, X2, Y2, c) { x.fillStyle = rgba(c, .95); x.textAlign = 'center'; x.fillText(s2, X2, Y2); x.textAlign = 'start'; }
    if (t < .2) { light(x, dX, yS, 14, 'go', t / .2); lab('1 deposit', dX, yS + 24, 'go'); }
    else if (t < .4) { var q = (t - .2) / .2; for (var k = 0; k < 6; k++) if (q * 6 > k) light(x, dX + 18 + k * 10, yS - 14, 3, 'gr', 1); lab('final', dX + 40, yS - 22, 'gr'); light(x, dX, yS, 10, 'go', .8); }
    else if (t < .55) { var q2 = (t - .4) / .15; light(x, lerp(dX, mX, q2), lerp(yS, yE, q2), 9, 'go', 1); lab('2 mint wSOST (header proof)', mX, yE + 24, 'vi'); }
    else if (t < .7) { light(x, mX, yE, 12, 'vi', 1); lab('wSOST', mX, yE - 14, 'vi'); }
    else if (t < .85) { var q3 = (t - .7) / .15; light(x, lerp(mX, bX, q3), yE, 10, 'pk', 1 - q3 * .5); lab('3 burn', bX, yE + 24, 'pk'); }
    else { var q4 = (t - .85) / .15; light(x, lerp(bX, rX, q4), lerp(yE, yS, q4), 9, 'cy', 1); lab('4 release (storage proof)', rX, yS + 24, 'cy'); }
    v17stamp(x, W, H, 'no real funds');
  }

  /* ---------- wiring ---------- */
  function sec(id) { return document.getElementById(id); }
  var u = sec('understand');
  if (u) { var boxes = u.querySelectorAll('.g4 > .box'), arts = [clockArt, memArt, curveArt, splitArt];
    for (var i = 0; i < boxes.length && i < 4; i++) { boxes[i].classList.add('cine-has-art'); add(boxes[i], 'cine-card-art', arts[i], { prepend: true }); } }
  var d = sec('dtd'); if (d) { d.classList.add('cine-sec'); add(d, 'cine-sec-art cine-right', dtdArt, { prepend: true }); }
  var v = sec('verify'); if (v) { v.classList.add('cine-sec'); add(v, 'cine-sec-art cine-band', verifyArt, { prepend: true }); }
  var stt = sec('status'); if (stt) { stt.classList.add('cine-sec'); add(stt, 'cine-sec-art cine-band cine-pulse', pulseArt, { prepend: true });
    var tip = document.getElementById('vTip');
    if (tip && 'MutationObserver' in window) new MutationObserver(function () { var t = tip.textContent; if (tipSeen !== null && t !== tipSeen && /\d/.test(t)) beatAt = performance.now(); tipSeen = t; })
      .observe(tip, { childList: true, characterData: true, subtree: true }); }
  var ap = sec('app'); if (ap) { ap.classList.add('cine-sec'); add(ap, 'cine-sec-art', beamArt, { prepend: true }); }
  var cc = sec('concentration'); if (cc) cc.classList.add('cine-measure');
  var r = sec('research'); if (r) { r.classList.add('cine-sec'); add(r, 'cine-sec-art', waveArt, { prepend: true }); }

  function byLabel(id) { var h = document.getElementById(id); return h && h.closest('section'); }
  var sP = byLabel('hP'); if (sP && document.querySelector('.stack')) { sP.classList.add('cine-sec'); add(sP, 'cine-sec-art cine-right', basinArt, { prepend: true }); }
  var sS = byLabel('hS'), stk = document.querySelector('ol.stack');
  if (sS && stk) { var lis = stk.querySelectorAll('li'), li0 = 0;          // a proof climbs the five layers
    if (!reduce) setInterval(function () { if (document.hidden) return; lis.forEach(function (l, k) { l.classList.toggle('cine-on', k === li0); l.classList.toggle('cine-done', k < li0); });
      li0 = (li0 + 1) % (lis.length + 2); }, 900); }
  var sH = document.getElementById('hLat') && byLabel('hHow'); if (sH) { sH.classList.add('cine-sec'); add(sH, 'cine-sec-art cine-band cine-chain', chainArt, { prepend: true }); }
  var sJ = byLabel('hNow'); if (sJ && document.getElementById('vJp')) { sJ.classList.add('cine-sec'); add(sJ, 'cine-sec-art cine-band cine-orbit', orbitArt, { prepend: true }); }
  var sR = byLabel('hReq'); if (sR) { sR.classList.add('cine-sec'); add(sR, 'cine-sec-art cine-band cine-ram', ramArt, { prepend: true }); }

  function v17sec(lab, fn, cls) { var h = document.getElementById(lab), sc = h && h.closest('section'); if (!sc || !document.querySelector('.v17p,body')) return;
    sc.classList.add('cine-sec', 'cine-v17'); add(sc, 'cine-sec-art cine-band ' + cls, fn, { prepend: true }); }
  if (document.getElementById('hEco') && document.getElementById('hModes')) v17sec('hEco', ucEcoArt, 'cine-v17b');
  if (document.getElementById('hLife') && document.getElementById('hFee')) v17sec('hLife', uaLifeArt, 'cine-v17b');
  if (document.getElementById('hHow') && document.getElementById('hSim') && !document.getElementById('hModes')) v17sec('hHow', bridgeArt, 'cine-v17b cine-v17tall');

  // reveal: cards rise in with a stagger when their section enters
  if (!reduce && 'IntersectionObserver' in window) {
    var secs = document.querySelectorAll('section.sec');
    var CARD = '.box,.pillar,.stat,.stack>li,.links>li';
    secs.forEach(function (s) { s.classList.add('cine-reveal'); });
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('cine-in'); io.unobserve(e.target); } }); },
      { rootMargin: '0px 0px -12% 0px' });
    secs.forEach(function (s) { var bx = s.querySelectorAll(CARD); for (var j = 0; j < bx.length; j++) bx[j].style.setProperty('--cine-i', j % 8); io.observe(s); });
  }
  // pointer light on cards
  document.addEventListener('pointermove', function (e) {
    var b = e.target && e.target.closest && e.target.closest('.box,.jr,.pillar'); if (!b) return;
    var rc = b.getBoundingClientRect(); b.style.setProperty('--mx', (e.clientX - rc.left) + 'px'); b.style.setProperty('--my', (e.clientY - rc.top) + 'px');
  }, { passive: true });
})();
