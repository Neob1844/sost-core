/* Autonomous Useful Compute — cinematic concept animation for the Home section (v2, 30-Nov-2026).
 * Conceptual only: no live data, no job counts, no prices. Starts when the section is near the viewport, pauses when it
 * leaves or the tab is hidden, caps DPR at 2, and draws a single still frame under prefers-reduced-motion.
 * v2: additive light (pre-rendered glow sprites), nebula + parallax camera, comet trails, work-unit shards, provider mesh,
 * verification shockwaves with hash glyphs, SOST coin settlement, hover/tap interrelations, and an OPT-IN synthesized
 * soundtrack (Web Audio, original, no audio files; off until the viewer presses Sound). No dependencies. */
(function () {
  'use strict';
  var root = document.getElementById('auc');
  if (!root || root.__aucInit) return;
  root.__aucInit = true;

  var PH = [
    { k: 'REQUEST', t: 'A company or researcher submits a computational job, its input data and the price it is willing to pay.' },
    { k: 'MATCH',   t: 'The market selects compatible CPU / GPU providers whose capacity and asking price fit the request.' },
    { k: 'EXECUTE', t: 'The job is split into work units and independent computers execute them.' },
    { k: 'VERIFY',  t: 'Results are checked objectively — recomputation, proofs or redundancy — wherever a reliable method exists.' },
    { k: 'SETTLE',  t: 'Verified results return to the customer and SOST payments are released to providers under the contract rules.' }
  ];
  var PDUR = 3000;                                   // ms per phase
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var stage = root.querySelector('.auc-stage'), cv = stage.querySelector('canvas'), ctx = cv.getContext('2d');
  var steps = [].slice.call(root.querySelectorAll('.auc-step'));
  var exK = root.querySelector('[data-auc-k]'), exT = root.querySelector('[data-auc-t]'), play = root.querySelector('.auc-play');

  /* ---------- colours and glow sprites (pre-rendered once: cheap additive light) ---------- */
  var COL = { cy: [94, 234, 212], bl: [96, 165, 250], vi: [167, 139, 250], go: [250, 204, 21], gr: [74, 222, 128], wh: [226, 240, 255] };
  var SPR = {};
  function sprite(c) {
    var s = document.createElement('canvas'), n = 128; s.width = s.height = n;
    var g = s.getContext('2d'), gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    gr.addColorStop(0, 'rgba(' + c + ',1)'); gr.addColorStop(.18, 'rgba(' + c + ',.55)'); gr.addColorStop(.45, 'rgba(' + c + ',.16)');
    gr.addColorStop(1, 'rgba(' + c + ',0)'); g.fillStyle = gr; g.fillRect(0, 0, n, n); return s;
  }
  for (var kc in COL) SPR[kc] = sprite(COL[kc].join(','));
  function rgba(c, a) { return 'rgba(' + COL[c][0] + ',' + COL[c][1] + ',' + COL[c][2] + ',' + a + ')'; }
  function light(x, y, r, c, a) { if (a <= 0) return; ctx.globalAlpha = Math.min(1, a); ctx.drawImage(SPR[c], x - r, y - r, r * 2, r * 2); ctx.globalAlpha = 1; }

  /* ---------- state ---------- */
  var W = 0, H = 0, DPR = 1, stars = [], nebula = null, nodes = [], cust = [];
  var phase = 0, t0 = 0, auto = !reduce, running = false, raf = 0, rot = 0, lastNow = 0, sel = [], ci = 0;
  var cam = { x: 0, y: 0, tx: 0, ty: 0 }, hover = -1, flash = 0, flashC = 'wh', parts = [], rings = [], glyphs = [];
  var NP = 12;
  for (var i = 0; i < NP; i++) nodes.push({ a: i / NP * Math.PI * 2 + (i % 2) * .16, gpu: i % 3 !== 1, lift: ((i * 37) % 7 - 3) * .035,
    cores: [8, 16, 32, 64, 128][i % 5], name: (i % 3 !== 1 ? 'GPU' : 'CPU') + ' provider ' + String.fromCharCode(65 + i) });
  var MESH = [];
  for (i = 0; i < NP; i++) { MESH.push([i, (i + 1) % NP]); if (i % 3 === 0) MESH.push([i, (i + 4) % NP]); }

  function rnd(seed) { var x = Math.sin(seed * 9301 + 49297) * 233280; return x - Math.floor(x); }
  function pickCycle(n) { ci = n % 2; sel = []; var s0 = (n * 5) % NP; for (var j = 0; j < 4; j++) sel.push((s0 + j * 3 + (n % 2)) % NP); }
  var cycle = 0; pickCycle(0);

  function size() {
    var r = stage.getBoundingClientRect(); DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    stars = []; var n = Math.round(W * H / 2000);
    for (var s = 0; s < n; s++) stars.push({ x: rnd(s) * W, y: rnd(s + 99) * H, r: rnd(s + 7) * 1.2 + .2, a: rnd(s + 3) * .55 + .1, d: rnd(s + 5) * .9 + .1 });
    cust = [{ x: W * .1, y: H * .78 }, { x: W * .1, y: H * .22 }];
    buildNebula();
  }
  function buildNebula() {                           // soft coloured clouds, rendered once per size
    nebula = document.createElement('canvas'); nebula.width = Math.round(W * .5); nebula.height = Math.round(H * .5);
    var g = nebula.getContext('2d'), w = nebula.width, h = nebula.height;
    var blobs = [[.22, .3, .42, 'vi', .22], [.8, .7, .45, 'bl', .2], [.5, .5, .5, 'cy', .12], [.85, .2, .3, 'vi', .12], [.15, .8, .35, 'bl', .14]];
    blobs.forEach(function (b) { g.globalAlpha = b[4]; g.drawImage(SPR[b[3]], b[0] * w - b[2] * w, b[1] * h - b[2] * w, b[2] * w * 2, b[2] * w * 2); });
    g.globalAlpha = 1;
  }

  /* ---------- geometry ---------- */
  function orbitR() { return Math.min(W * .40, H * .62); }
  function proj(nd) {
    var R = orbitR(), a = nd.a + rot, tilt = .36;
    var x = Math.cos(a) * R, z = Math.sin(a) * R, y = nd.lift * R;
    var y2 = y * Math.cos(tilt) - z * Math.sin(tilt), z2 = y * Math.sin(tilt) + z * Math.cos(tilt);
    var f = R * 3.2, s = f / (f + z2), px = cam.x * (1 - z2 / (R * 2)) * 18, py = cam.y * (1 - z2 / (R * 2)) * 12;
    return { x: W / 2 + x * s + px, y: H / 2 + y2 * s * .9 + py, s: s, z: z2 };
  }
  function ease(t) { return t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  function clamp(t) { return Math.max(0, Math.min(1, t)); }
  function bez(a, b, t, bend) { var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2 - (bend || 0), u = 1 - t;
    return { x: u * u * a.x + 2 * u * t * mx + t * t * b.x, y: u * u * a.y + 2 * u * t * my + t * t * b.y }; }

  /* ---------- particles ---------- */
  function burst(x, y, n, c, sp, life) {
    if (parts.length > 420) return;
    for (var k = 0; k < n; k++) { var a = Math.random() * Math.PI * 2, v = (Math.random() * .7 + .3) * sp;
      parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: life * (Math.random() * .5 + .6), m: life, c: c, r: Math.random() * 1.6 + .6 }); }
  }
  function ring(x, y, c, max, life) { rings.push({ x: x, y: y, c: c, max: max, l: life, m: life }); }
  function stepFx(dt) {
    for (var k = parts.length - 1; k >= 0; k--) { var p = parts[k]; p.l -= dt; if (p.l <= 0) { parts.splice(k, 1); continue; }
      p.x += p.vx * dt * .06; p.y += p.vy * dt * .06; p.vx *= .985; p.vy *= .985;
      light(p.x, p.y, p.r * 7, p.c, p.l / p.m * .9); }
    for (k = rings.length - 1; k >= 0; k--) { var r = rings[k]; r.l -= dt; if (r.l <= 0) { rings.splice(k, 1); continue; }
      var q = 1 - r.l / r.m; ctx.strokeStyle = rgba(r.c, (1 - q) * .8); ctx.lineWidth = 2.5 * (1 - q) + .5;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.max * ease(q), 0, Math.PI * 2); ctx.stroke(); }
    ctx.font = '600 10px ui-monospace,Menlo,Consolas,monospace';
    for (k = glyphs.length - 1; k >= 0; k--) { var g = glyphs[k]; g.l -= dt; if (g.l <= 0) { glyphs.splice(k, 1); continue; }
      var u = 1 - g.l / g.m, p2 = bez(g.a, g.b, ease(u), 0);
      ctx.fillStyle = rgba(g.c, Math.sin(u * Math.PI) * .9); ctx.fillText(g.s, p2.x + 6, p2.y - 4); }
  }

  /* ---------- drawing ---------- */
  function drawBackdrop(now) {
    ctx.fillStyle = '#02040a'; ctx.fillRect(0, 0, W, H);
    if (nebula) { ctx.globalAlpha = .9; var drift = Math.sin(now / 9000) * 10;
      ctx.drawImage(nebula, -20 + cam.x * -10 + drift, -20 + cam.y * -8, W + 40, H + 40); ctx.globalAlpha = 1; }
    for (var s = 0; s < stars.length; s++) { var st = stars[s];
      var x = st.x + cam.x * st.d * -14, y = st.y + cam.y * st.d * -10;
      ctx.fillStyle = 'rgba(203,213,225,' + st.a * (.7 + .3 * Math.sin(now / 1300 + s)) + ')'; ctx.fillRect(x, y, st.r, st.r); }
  }
  function drawCore(now, pulse, tint) {
    var cx = W / 2 + cam.x * 6, cy = H / 2 + cam.y * 4, R = Math.min(W, H) * .15;
    ctx.globalCompositeOperation = 'lighter';
    light(cx, cy, R * 3.6, tint, .35 + pulse * .55);
    // lens-flare streak
    var fl = .25 + pulse * .6; ctx.save(); ctx.translate(cx, cy); ctx.scale(6, .09); light(0, 0, R * 1.1, tint, fl); ctx.restore();
    ctx.globalCompositeOperation = 'source-over';
    var g = ctx.createRadialGradient(cx - R * .3, cy - R * .35, R * .1, cx, cy, R);
    g.addColorStop(0, 'rgba(34,66,124,1)'); g.addColorStop(.7, 'rgba(12,26,58,1)'); g.addColorStop(1, 'rgba(6,12,30,1)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 1;
    for (var k = 0; k < 4; k++) { var ph = now / 3800 + k * 1.6;
      ctx.strokeStyle = rgba('cy', .16 + .12 * Math.sin(ph));
      ctx.beginPath(); ctx.ellipse(cx, cy, R * .98, R * Math.abs(Math.sin(ph)) * .98 + .5, k * .8, 0, Math.PI * 2); ctx.stroke(); }
    // energy arcs inside the sphere
    ctx.globalCompositeOperation = 'lighter';
    for (k = 0; k < 3; k++) { var a0 = now / (900 + k * 300) + k * 2; ctx.strokeStyle = rgba(tint, .25 + pulse * .5); ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(cx, cy, R * (.55 + k * .14), a0, a0 + 1.1 + pulse); ctx.stroke(); }
    ctx.globalCompositeOperation = 'source-over';
    var lg = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    lg.addColorStop(0, '#5eead4'); lg.addColorStop(.5, '#60a5fa'); lg.addColorStop(1, '#a78bfa');
    ctx.strokeStyle = lg; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
    // rotating dashed outer rings
    ctx.setLineDash([2, 10]); ctx.strokeStyle = rgba('cy', .45); ctx.lineWidth = 1.2;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(now / 5000); ctx.beginPath(); ctx.arc(0, 0, R * 1.32, 0, Math.PI * 2); ctx.stroke();
    ctx.rotate(-now / 2600); ctx.strokeStyle = rgba('vi', .35); ctx.setLineDash([14, 18]); ctx.beginPath(); ctx.arc(0, 0, R * 1.5, 0, Math.PI * 2); ctx.stroke();
    ctx.restore(); ctx.setLineDash([]);
    return { x: cx, y: cy, R: R };
  }
  function drawNode(p, nd, on, prog, now, hot) {
    var r = (nd.gpu ? 9 : 7.5) * p.s * Math.max(.8, Math.min(W, H) / 520);
    ctx.globalCompositeOperation = 'lighter';
    light(p.x, p.y, r * (on ? 5 : 3.4), on ? 'cy' : 'bl', (on ? .7 : .22 * p.s) + (hot ? .5 : 0));
    if (on && prog > 0 && prog < 1) {                     // computing: heat flicker
      light(p.x, p.y, r * (4 + Math.sin(now / 60) * 1.2), 'wh', .18 + .1 * Math.sin(now / 37));
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = on ? 'rgba(8,30,40,1)' : 'rgba(10,18,36,1)';
    ctx.strokeStyle = on || hot ? 'rgba(94,234,212,.95)' : 'rgba(96,165,250,' + (.35 + .25 * p.s) + ')'; ctx.lineWidth = on || hot ? 2 : 1.2;
    ctx.beginPath();
    if (nd.gpu) { if (ctx.roundRect) ctx.roundRect(p.x - r, p.y - r, r * 2, r * 2, r * .35); else ctx.rect(p.x - r, p.y - r, r * 2, r * 2); }
    else ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = on ? '#5eead4' : 'rgba(148,163,184,.6)';
    ctx.beginPath(); ctx.arc(p.x, p.y, r * .32, 0, Math.PI * 2); ctx.fill();
    if (prog > 0) { ctx.strokeStyle = rgba('cy', .9); ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(p.x, p.y, r * 1.75, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2); ctx.stroke();
      if (prog < 1) { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(now / 140); ctx.strokeStyle = rgba('wh', .5); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(0, 0, r * 2.3, 0, .9); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, r * 2.3, Math.PI, Math.PI + .9); ctx.stroke(); ctx.restore(); } }
  }
  function drawCust(c, on, now) {
    var r = Math.max(8, Math.min(W, H) * .018);
    ctx.globalCompositeOperation = 'lighter'; light(c.x, c.y, r * (on ? 5 : 3), 'vi', on ? .75 : .22); ctx.globalCompositeOperation = 'source-over';
    ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(Math.PI / 4 + (on ? now / 900 : 0));
    ctx.fillStyle = 'rgba(20,14,40,1)'; ctx.strokeStyle = on ? 'rgba(196,181,253,.95)' : 'rgba(167,139,250,.45)'; ctx.lineWidth = 1.6;
    ctx.fillRect(-r * .75, -r * .75, r * 1.5, r * 1.5); ctx.strokeRect(-r * .75, -r * .75, r * 1.5, r * 1.5); ctx.restore();
  }
  function comet(a, b, t, c, sz, bend, tail) {          // packet with a fading tail along its path
    t = clamp(t); if (t <= 0 || t >= 1) return null;
    ctx.globalCompositeOperation = 'lighter';
    var n = tail || 9, p = null;
    for (var k = n; k >= 0; k--) { var tt = ease(clamp(t - k * .018)); p = bez(a, b, tt, bend);
      light(p.x, p.y, sz * (k === 0 ? 5 : 3.2 - k * .2), c, k === 0 ? 1 : (1 - k / n) * .45); }
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(p.x, p.y, sz * .55, 0, Math.PI * 2); ctx.fill();
    return p;
  }
  function coin(p, sz, now) {
    ctx.globalCompositeOperation = 'lighter'; light(p.x, p.y, sz * 4, 'go', .8); ctx.globalCompositeOperation = 'source-over';
    var sx = Math.abs(Math.cos(now / 180 + p.x)) * .8 + .2;
    ctx.save(); ctx.translate(p.x, p.y); ctx.scale(sx, 1);
    ctx.fillStyle = '#facc15'; ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, 0, sz, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#7c4a03'; ctx.font = '800 ' + Math.round(sz * 1.3) + 'px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('Σ', 0, .5); ctx.restore(); ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
  }
  function link(a, b, alpha, c, bend, flow, now) {
    ctx.strokeStyle = rgba(c, alpha); ctx.lineWidth = 1; ctx.setLineDash([3, 6]);
    if (flow) ctx.lineDashOffset = -now / 40;
    var m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - (bend || 0) };
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(m.x, m.y, b.x, b.y); ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0;
  }
  var HEX = '0123456789abcdef';
  function hash6() { var s = ''; for (var k = 0; k < 6; k++) s += HEX[Math.random() * 16 | 0]; return s; }

  /* ---------- one frame ---------- */
  var lastPh = -1, evDone = {};
  function once(key) { if (evDone[key]) return false; evDone[key] = true; return true; }
  function frame(now, ph, t, dt) {
    drawBackdrop(now);
    var P = nodes.map(proj), cu = cust[ci], C = { x: W / 2 + cam.x * 6, y: H / 2 + cam.y * 4 };
    var isSel = function (i) { return sel.indexOf(i) >= 0; }, showSel = ph >= 1;
    var R = orbitR();
    ctx.strokeStyle = rgba('bl', .13); ctx.lineWidth = 1; ctx.setLineDash([5, 8]);
    ctx.beginPath(); ctx.ellipse(C.x, C.y, R * .98, R * .33, 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    // provider mesh (interrelations): neighbouring providers share capacity; brighter between selected ones
    for (var m = 0; m < MESH.length; m++) { var e = MESH[m], A = P[e[0]], B = P[e[1]];
      var both = showSel && isSel(e[0]) && isSel(e[1]), hv = hover === e[0] || hover === e[1];
      ctx.strokeStyle = rgba(both ? 'cy' : 'bl', both ? .4 : hv ? .45 : .06 + .04 * Math.min(A.s, B.s)); ctx.lineWidth = both || hv ? 1.2 : .7;
      ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke(); }
    for (var i = 0; i < NP; i++) {
      var a = .07 + .07 * P[i].s;
      if (ph === 1) { var rv = clamp(t * 1.6 - i / NP * .6); a += (isSel(i) ? .6 : .1) * rv; }
      else if (showSel && isSel(i)) a += .45;
      if (hover === i) a = .9;
      link(C, P[i], Math.min(.9, a), 'cy', 0, (showSel && isSel(i)) || hover === i, now);
    }
    for (var c = 0; c < cust.length; c++) link(cust[c], C, c === ci ? .4 : .1, 'vi', -H * .06, c === ci && (ph === 0 || ph === 4), now);
    var order = P.map(function (p, k) { return k; }).sort(function (x, y) { return P[y].z - P[x].z; });
    function nodesPass(front) {
      order.forEach(function (k) {
        if ((P[k].z < 0) !== front) return;
        var on = showSel && isSel(k), prog = 0;
        if (ph === 2 && on) prog = clamp((t - .4) / .55);
        if (ph > 2 && on) prog = 1;
        drawNode(P[k], nodes[k], on, prog, now, hover === k);
      });
    }
    nodesPass(false);
    var pulse = 0, tint = 'bl';
    if (ph === 0) { pulse = t > .8 ? (t - .8) / .2 : 0; tint = 'vi'; }
    if (ph === 1) { pulse = .3 * Math.sin(t * Math.PI); tint = 'cy'; }
    if (ph === 2) { pulse = .2 + .15 * Math.sin(now / 90); tint = 'bl'; }
    if (ph === 3 && t > .55) { pulse = (t - .55) / .45; tint = 'gr'; }
    if (ph === 4) { pulse = 1 - t; tint = 'go'; }
    var core = drawCore(now, pulse, tint);
    if (ph === 3 && t > .55) {
      ctx.strokeStyle = rgba('gr', .95); ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(core.x, core.y, core.R * 1.18, -Math.PI / 2, -Math.PI / 2 + ease((t - .55) / .45) * Math.PI * 2); ctx.stroke();
      if (t > .92) { ctx.strokeStyle = rgba('gr', 1); ctx.lineWidth = 4; ctx.beginPath();     // check mark
        ctx.moveTo(core.x - core.R * .28, core.y + core.R * .55); ctx.lineTo(core.x - core.R * .08, core.y + core.R * .74); ctx.lineTo(core.x + core.R * .3, core.y + core.R * .4); ctx.stroke(); }
    }
    nodesPass(true);
    for (c = 0; c < cust.length; c++) drawCust(cust[c], c === ci && (ph === 0 || ph === 4), now);

    // ---- phase choreography ----
    if (ph === 0) { var hp = comet(cu, C, t / .85, 'vi', 4.6, -H * .06, 12);
      if (t > .84 && once('req' + cycle)) { ring(core.x, core.y, 'vi', core.R * 2.4, 900); burst(core.x, core.y, 26, 'vi', 2.2, 900); flashOn('vi'); sfx('req'); } }
    if (ph === 1) sel.forEach(function (k, j) {
      var tt = (t - .15 - j * .12) / .4;
      if (tt > 0 && tt < 1) comet(C, P[k], tt, 'cy', 2.6, 0, 6);
      if (tt >= 1 && once('m' + cycle + k)) { ring(P[k].x, P[k].y, 'cy', 34, 700); sfx('match', j); }
    });
    if (ph === 2) sel.forEach(function (k, j) {                // work units: shards fly out, then orbit the provider while it computes
      for (var q = 0; q < 3; q++) { var tt = (t - j * .05 - q * .06) / .38;
        if (tt > 0 && tt < 1) comet(C, P[k], tt, 'bl', 2.2, (q - 1) * 30, 5);
        else if (tt >= 1 && t < .95) { var an = now / 260 + q * 2.1 + j, rr = 16 * P[k].s;
          light(P[k].x + Math.cos(an) * rr, P[k].y + Math.sin(an) * rr * .6, 7, 'bl', .9); } }
      if (t > .4 && Math.random() < .25) burst(P[k].x, P[k].y, 1, 'wh', 1.2, 400);
      if (t > .35 && once('x' + cycle + k)) sfx('exec', j);
    });
    if (ph === 3) sel.forEach(function (k, j) {
      var tt = (t - j * .06) / .5; if (tt > 0 && tt < 1) comet(P[k], C, tt, 'cy', 3, 0, 8);
      if (t > .05 + j * .06 && once('h' + cycle + k)) glyphs.push({ a: P[k], b: C, s: hash6(), c: 'gr', l: 1500, m: 1500 });
      if (tt >= 1 && once('v' + cycle + k)) { ring(core.x, core.y, 'gr', core.R * 1.6, 600); }
    });
    if (ph === 3 && t > .93 && once('ok' + cycle)) { ring(core.x, core.y, 'gr', Math.max(W, H) * .6, 1400); burst(core.x, core.y, 40, 'gr', 3, 1100); flashOn('gr'); sfx('verify'); }
    if (ph === 4) {
      sel.forEach(function (k, j) { for (var q = 0; q < 3; q++) { var tt = (t - q * .1 - j * .05) / .55, pp = clamp(tt);
        if (tt > 0 && tt < 1) coin(bez(C, P[k], ease(pp), 0), 4.2 * P[k].s + 1, now);
        if (tt >= 1 && q === 2 && once('c' + cycle + k)) { burst(P[k].x, P[k].y, 14, 'go', 1.8, 800); sfx('coin', j); } } });
      var rp = comet(C, cu, (t - .1) / .7, 'cy', 4.6, H * .06, 12);
      if (t > .8 && once('done' + cycle)) { ring(cu.x, cu.y, 'cy', 60, 900); burst(cu.x, cu.y, 24, 'cy', 2, 900); }
      if (t < .05 && once('s' + cycle)) { flashOn('go'); sfx('settle'); }
    }
    ctx.globalCompositeOperation = 'lighter'; stepFx(dt || 16); ctx.globalCompositeOperation = 'source-over';
    if (flash > 0) { ctx.fillStyle = rgba(flashC, flash * .14); ctx.fillRect(0, 0, W, H); flash = Math.max(0, flash - (dt || 16) / 500); }
    // vignette
    var vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .35, W / 2, H / 2, Math.max(W, H) * .75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.55)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    // hover card (interrelation of the hovered provider)
    if (hover >= 0) { var hpN = P[hover], nd = nodes[hover], on = showSel && isSel(hover);
      var txt1 = nd.name + ' (illustrative)', txt2 = (nd.gpu ? 'GPU' : nd.cores + ' CPU cores') + ' · ' + (on ? 'selected for this job' : 'available');
      ctx.font = '700 11px system-ui'; var w = Math.max(ctx.measureText(txt1).width, ctx.measureText(txt2).width) + 18;
      var bx = Math.min(W - w - 8, hpN.x + 14), by = Math.max(8, hpN.y - 46);
      ctx.fillStyle = 'rgba(6,14,30,.88)'; ctx.strokeStyle = rgba('cy', .6); ctx.lineWidth = 1;
      ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(bx, by, w, 38, 8); else ctx.rect(bx, by, w, 38); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e2e8f0'; ctx.fillText(txt1, bx + 9, by + 16); ctx.fillStyle = on ? '#5eead4' : '#94a3b8'; ctx.font = '600 10.5px system-ui'; ctx.fillText(txt2, bx + 9, by + 30); }
  }
  function flashOn(c) { flash = 1; flashC = c; }

  /* ---------- opt-in soundtrack (Web Audio, original synthesis, off by default) ---------- */
  var SND_KEY = 'sost_auc_sound', snd = { on: false, ctx: null, out: null, wet: null, seqT: 0, step: 0, timer: 0 };
  function sndPref() { try { return localStorage.getItem(SND_KEY) === 'on'; } catch (e) { return false; } }
  function sndSave(v) { try { localStorage.setItem(SND_KEY, v ? 'on' : 'off'); } catch (e) {} }
  function audio() {
    if (snd.ctx) { if (snd.ctx.state === 'suspended') snd.ctx.resume(); return snd.ctx; }
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    var a = new AC(), out = a.createGain(); out.gain.value = .0001; out.connect(a.destination);
    var comp = a.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.connect(out);
    var dry = a.createGain(); dry.gain.value = .8; dry.connect(comp);
    var d1 = a.createDelay(1), fb = a.createGain(), lp = a.createBiquadFilter();       // ping-pong-ish space echo
    d1.delayTime.value = .375; fb.gain.value = .42; lp.type = 'lowpass'; lp.frequency.value = 2600;
    d1.connect(lp); lp.connect(fb); fb.connect(d1); var wetOut = a.createGain(); wetOut.gain.value = .5; lp.connect(wetOut); wetOut.connect(comp);
    snd.ctx = a; snd.out = out; snd.dry = dry; snd.wet = d1; return a;
  }
  function voice(type, f, t, dur, vol, opts) {
    var a = snd.ctx, o = a.createOscillator(), g = a.createGain(), fl = a.createBiquadFilter(); opts = opts || {};
    o.type = type; o.frequency.setValueAtTime(f, t); if (opts.glide) o.frequency.exponentialRampToValueAtTime(opts.glide, t + dur);
    if (opts.detune) o.detune.value = opts.detune;
    fl.type = 'lowpass'; fl.frequency.setValueAtTime(opts.cut || 1800, t); if (opts.sweep) fl.frequency.exponentialRampToValueAtTime(opts.sweep, t + dur * .9); fl.Q.value = opts.q || 6;
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + (opts.att || .01)); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(fl); fl.connect(g); g.connect(snd.dry); if (opts.wet !== false) g.connect(snd.wet);
    o.start(t); o.stop(t + dur + .05);
  }
  var NOTE = function (n) { return 440 * Math.pow(2, (n - 69) / 12); };
  // original arpeggio progression (Am - F - C - G feel, sequencer style); 16th notes at 112 bpm
  var PROG = [[57, 60, 64, 69], [53, 57, 60, 65], [48, 55, 60, 64], [55, 59, 62, 67]], PAT = [0, 2, 1, 3, 2, 1, 3, 2];
  function scheduler() {
    if (!snd.on || !snd.ctx) return;
    var a = snd.ctx, sixteenth = 60 / 112 / 4;
    while (snd.seqT < a.currentTime + .25) {
      var bar = Math.floor(snd.step / 16) % PROG.length, ch = PROG[bar], s = snd.step % 16, t = snd.seqT;
      var n = ch[PAT[s % 8]] + (s >= 8 ? 12 : 0);
      voice('sawtooth', NOTE(n), t, sixteenth * 1.6, .05, { cut: 900 + 700 * Math.sin(snd.step / 23), q: 9, sweep: 500 });
      if (s % 4 === 0) voice('square', NOTE(ch[0] - 24), t, sixteenth * 3.5, .07, { cut: 380, q: 3, wet: false });
      if (s === 0) ch.forEach(function (x, j) { voice('sawtooth', NOTE(x), t, sixteenth * 16, .018, { att: .6, cut: 1400, q: 1, detune: j % 2 ? 9 : -9 }); });
      snd.seqT += sixteenth; snd.step++;
    }
  }
  function sfx(kind, j) {
    if (!snd.on || !snd.ctx) return; var a = snd.ctx, t = a.currentTime + .01; j = j || 0;
    if (kind === 'req') { voice('sawtooth', 110, t, .9, .09, { glide: 880, cut: 400, sweep: 5000, q: 8 }); voice('sine', 55, t + .6, .8, .2, { glide: 40, wet: false }); }
    if (kind === 'match') voice('triangle', NOTE([76, 79, 83, 86][j % 4]), t, .5, .1, { cut: 5000, q: 1 });
    if (kind === 'exec') { for (var k = 0; k < 4; k++) voice('square', NOTE(84 + ((j + k) % 3) * 5), t + k * .07, .06, .03, { cut: 3000, q: 2 }); }
    if (kind === 'verify') { [72, 76, 79, 84].forEach(function (n, k) { voice('triangle', NOTE(n), t + k * .08, 1.4, .08, { cut: 6000, q: 1 }); });
      voice('sine', 65, t, 1.2, .22, { glide: 45, wet: false }); }
    if (kind === 'coin') { voice('square', NOTE(95 + j), t, .09, .04, { cut: 7000, q: 1 }); voice('square', NOTE(100 + j), t + .07, .16, .04, { cut: 7000, q: 1 }); }
    if (kind === 'settle') { voice('sawtooth', 220, t, 1.6, .06, { glide: 440, cut: 600, sweep: 4000, q: 10, att: .3 }); }
  }
  function setSound(on) {
    snd.on = on; sndSave(on); if (sbtn) { sbtn.setAttribute('aria-pressed', on ? 'true' : 'false'); sbtn.textContent = on ? '♫ Sound on' : '♪ Sound'; }
    if (on) { var a = audio(); if (!a) return; snd.out.gain.cancelScheduledValues(a.currentTime);
      snd.out.gain.setTargetAtTime(.55, a.currentTime, .4); snd.seqT = a.currentTime + .1; clearInterval(snd.timer); snd.timer = setInterval(scheduler, 90); }
    else if (snd.ctx) { snd.out.gain.setTargetAtTime(.0001, snd.ctx.currentTime, .15); clearInterval(snd.timer); }
  }
  var sbtn = document.createElement('button');
  sbtn.type = 'button'; sbtn.className = 'auc-sound'; sbtn.setAttribute('aria-pressed', 'false'); sbtn.textContent = '♪ Sound';
  sbtn.title = 'Original synthesized soundtrack (no audio files). Off by default.';
  stage.appendChild(sbtn);
  sbtn.addEventListener('click', function () { setSound(!snd.on); });
  // a remembered preference is restored only after a user gesture (browsers block audio before it)
  if (sndPref()) { sbtn.textContent = '♪ Sound (tap to resume)'; }

  /* ---------- pointer: parallax camera + hover interrelations ---------- */
  function pick(x, y) {
    var best = -1, bd = 28 * 28, P = nodes.map(proj);
    for (var k = 0; k < P.length; k++) { var dx = P[k].x - x, dy = P[k].y - y, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = k; } }
    return best;
  }
  stage.addEventListener('pointermove', function (e) {
    var r = stage.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    cam.tx = (x / r.width - .5) * 2; cam.ty = (y / r.height - .5) * 2; hover = pick(x, y);
    stage.style.cursor = hover >= 0 ? 'pointer' : '';
    if (!running) frame(performance.now(), phase, .72, 16);
  });
  stage.addEventListener('pointerleave', function () { cam.tx = cam.ty = 0; hover = -1; });
  stage.addEventListener('click', function (e) {
    if (e.target === sbtn) return;
    var r = stage.getBoundingClientRect(), k = pick(e.clientX - r.left, e.clientY - r.top);
    if (k >= 0) { hover = k; var P = proj(nodes[k]); ring(P.x, P.y, 'cy', 50, 700); burst(P.x, P.y, 16, 'cy', 1.8, 700); sfx('match', k); }
  });

  /* ---------- control ---------- */
  function setPhase(p, user) {
    phase = p; t0 = performance.now(); evDone = {};
    steps.forEach(function (b, k) { b.setAttribute('aria-pressed', k === p ? 'true' : 'false'); });
    exK.textContent = PH[p].k; exT.textContent = PH[p].t;
    if (user) { auto = false; if (play) { play.hidden = false; play.textContent = '▶ Play cycle'; } }
    if (reduce || !running) frame(performance.now(), phase, .72, 16);
  }
  steps.forEach(function (b, k) { b.addEventListener('click', function () { setPhase(k, true); }); });
  if (play) play.addEventListener('click', function () {
    auto = !auto; play.textContent = auto ? '❚❚ Pause' : '▶ Play cycle';
    if (auto) { t0 = performance.now(); start(); }
  });

  function loop(now) {
    if (!running) return;
    var dt = lastNow ? Math.min(64, now - lastNow) : 16; lastNow = now; rot += dt * .00005;
    cam.x += (cam.tx - cam.x) * Math.min(1, dt / 400); cam.y += (cam.ty - cam.y) * Math.min(1, dt / 400);
    var t = (now - t0) / PDUR;
    if (t >= 1) {
      if (auto) { var np = (phase + 1) % 5; if (np === 0) pickCycle(++cycle); setPhase(np); t = 0; }
      else { t0 = now; t = 0; evDone = {}; }
    }
    frame(now, phase, Math.min(1, t), dt);
    raf = requestAnimationFrame(loop);
  }
  function start() { if (running || reduce) return; running = true; stage.classList.add('live'); lastNow = 0; raf = requestAnimationFrame(loop); }
  function stop() { running = false; cancelAnimationFrame(raf); }

  size(); stage.classList.add('live'); setPhase(0);
  if (reduce) { if (play) play.hidden = true; frame(0, 0, .72, 16); }
  window.addEventListener('resize', function () { size(); if (!running) frame(performance.now(), phase, .72, 16); }, { passive: true });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) { es.forEach(function (e) {
      if (e.isIntersecting && !document.hidden) start(); else { stop(); if (snd.on && snd.ctx) snd.out.gain.setTargetAtTime(.0001, snd.ctx.currentTime, .3); }
      if (e.isIntersecting && snd.on && snd.ctx) snd.out.gain.setTargetAtTime(.55, snd.ctx.currentTime, .4);
    }); }, { rootMargin: '120px 0px' }).observe(stage);
  } else start();
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { stop(); if (snd.ctx) snd.ctx.suspend(); }
    else { if (snd.on && snd.ctx) snd.ctx.resume(); if (stage.getBoundingClientRect().top < innerHeight) start(); }
  });

  /* ---------- journeys (I NEED / I PROVIDE) ---------- */
  var tabs = [].slice.call(root.querySelectorAll('.auc-tab'));
  tabs.forEach(function (tb) {
    tb.addEventListener('click', function () {
      tabs.forEach(function (x) { var on = x === tb; x.setAttribute('aria-selected', on ? 'true' : 'false'); x.tabIndex = on ? 0 : -1;
        document.getElementById(x.getAttribute('aria-controls')).hidden = !on; });
    });
    tb.addEventListener('keydown', function (e) {
      var k = tabs.indexOf(tb), n = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (n) { e.preventDefault(); var nx = tabs[(k + n + tabs.length) % tabs.length]; nx.focus(); nx.click(); }
    });
  });
})();
