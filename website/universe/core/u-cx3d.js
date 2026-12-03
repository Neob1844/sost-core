// ConvergenceX simulator (Technology page) — DEMO on a reproducible mini-model (u-cx-model.js).
// Loaded only when its section scrolls into view; renders only while visible; adaptive quality; reduced motion
// = no automatic animation (Step button only). No network call besides this file, the model and the pinned three.js.
import * as THREE from '../../vendor/three-0.160.0.module.min.js';
import * as M from './u-cx-model.js?v=cx20261203a';

const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const MARGINS = [0, 0.1, 0.2, 0.35, 0.5];             // stability margin (fraction of d0): Hard .. Easy
const MARGIN_NAMES = ['Hard', 'Firm', 'Medium', 'Soft', 'Easy'];
const PH = { DESCENT: '#e879f9', MIX: '#a78bfa', STAB: '#fbbf24', FAIL: '#64748b', MISS: '#94a3b8', WIN: '#ffffff' };
const fmt = n => n >= 1e9 ? (n / 1e9).toFixed(2) + ' G' : n >= 1e6 ? (n / 1e6).toFixed(2) + ' M' : n >= 1e4 ? (n / 1e3).toFixed(1) + ' k' : String(n);
const hex8 = v => (v >>> 0).toString(16).padStart(8, '0');

export function mount(root) {
  const $ = s => root.querySelector(s);
  const stage = $('.cx-stage'), memC = $('.cx-mem'), certEl = $('.cx-cert');
  const small = Math.min(innerWidth, screen.width || innerWidth) < 700 || (navigator.hardwareConcurrency || 4) <= 4;
  let quality = small ? 0 : 1;                       // 0 = light, 1 = full
  let seed = 20261203, P = M.makeProblem(seed);
  const S = { margin: 2, target: 3, speed: RM ? 0 : 6, playing: !RM, nonce: 0, attempts: 0, rounds: 0, reads: 0, stable: 0, finished: 0, wins: 0, verified: 0 };

  // ---------- three.js scene ----------
  const renderer = new THREE.WebGLRenderer({ antialias: !small, alpha: false, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(small ? 1.25 : 1.75, devicePixelRatio || 1));
  renderer.setClearColor(0x000000, 1); renderer.outputColorSpace = THREE.SRGBColorSpace;
  stage.prepend(renderer.domElement);
  const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0x000000, 30, 64);
  const cam = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
  const WORLD = 11, SPAN = 3.4, HMAX = 7;           // plane coordinate ±SPAN -> world ±WORLD; height 0..HMAX
  let LMAX = 1;
  const toW = c => c / SPAN * WORLD;
  const hOf = L => HMAX * Math.log1p(L) / Math.log1p(LMAX);

  // the residual landscape on a 2-D slice through the solution x*: plane spanned by two eigenvectors of A
  let surf = null;
  function buildSurface() {
    if (surf) { scene.remove(surf); surf.geometry.dispose(); }
    const res = quality ? 150 : 80, g = new THREE.PlaneGeometry(2 * WORLD, 2 * WORLD, res, res); g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position, au = new Float64Array(M.N), av = new Float64Array(M.N);
    M.matvec(P.A, P.u, au); M.matvec(P.A, P.v, av);
    LMAX = 0; const Ls = new Float64Array(pos.count);
    for (let i = 0; i < pos.count; ++i) { const s = pos.getX(i) / WORLD * SPAN, t = pos.getZ(i) / WORLD * SPAN; let L = 0;
      for (let k = 0; k < M.N; ++k) L += Math.abs(s * au[k] + t * av[k]); Ls[i] = L; if (L > LMAX) LMAX = L; }
    LMAX *= 1.6;   // headroom: attempts start above the slice (their other 30 dimensions add residual)
    for (let i = 0; i < pos.count; ++i) pos.setY(i, hOf(Ls[i]));
    g.computeVertexNormals();
    const mat = new THREE.ShaderMaterial({
      uniforms: { uH: { value: HMAX }, uT: { value: 0 } }, transparent: true, depthWrite: true, extensions: { derivatives: true },
      vertexShader: 'varying float vH; varying vec3 vN; varying vec2 vXZ; void main(){ vH=position.y; vN=normal; vXZ=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform float uH; uniform float uT; varying float vH; varying vec3 vN; varying vec2 vXZ;
        void main(){ float h=vH/uH; vec3 lo=vec3(1.0,0.96,1.0), mid=vec3(0.91,0.47,0.98), hi=vec3(0.30,0.16,0.62);
          vec3 c = h<0.35 ? mix(lo,mid,h/0.35) : mix(mid,hi,(h-0.35)/0.65);
          float band = fract(h*14.0); float w = fwidth(h*14.0)*1.2; float line = 1.0-smoothstep(0.0,w,min(band,1.0-band));
          float shade = 0.35+0.65*clamp(dot(normalize(vN),normalize(vec3(0.4,1.0,0.3))),0.0,1.0);
          float pulse = 0.5+0.5*sin(uT*1.4-h*18.0);
          float r = length(vXZ)/${(WORLD * 1.02).toFixed(2)}; float edge = 1.0-smoothstep(0.82,1.0,r);
          vec3 col = c*shade*0.55 + line*mix(vec3(0.55,0.36,0.95),vec3(1.0,0.85,1.0),pulse*(1.0-h))*0.9;
          gl_FragColor=vec4(col, (0.92)*edge); }`
    });
    surf = new THREE.Mesh(g, mat); surf.renderOrder = 0; scene.add(surf);
  }
  // the basin: a ring + beam at x* (the exact solution of A·x = b)
  const basin = new THREE.Group(); scene.add(basin);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.035, 8, 64), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.05; basin.add(ring);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 14, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xf5d0fe, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  beam.position.y = 7; basin.add(beam);

  // attempts as points
  const dot = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.85)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const MAXP = 420; let nP = quality ? 260 : 90;
  const pg = new THREE.BufferGeometry(), pPos = new Float32Array(MAXP * 3), pCol = new Float32Array(MAXP * 3);
  pg.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pg.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  const pts = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.6, map: dot, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(pts);
  // the followed attempt: trail + its 4 stability perturbations
  const TR = M.ROUNDS + 1, tg = new THREE.BufferGeometry(), tPos = new Float32Array(TR * 3);
  tg.setAttribute('position', new THREE.BufferAttribute(tPos, 3)); tg.setDrawRange(0, 0);
  const trail = new THREE.Line(tg, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 })); scene.add(trail);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff })); scene.add(head);
  const halo = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.42, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, side: THREE.DoubleSide })); scene.add(halo);
  const sg = new THREE.BufferGeometry(), sPos = new Float32Array(M.STB_K * 2 * (M.STB_STEPS + 1) * 3); sg.setAttribute('position', new THREE.BufferAttribute(sPos, 3)); sg.setDrawRange(0, 0);
  const stabLines = new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.95 })); scene.add(stabLines);

  const tmp = new Float64Array(M.N);
  function project(x) {   // 32-D state -> world: (x−x*)·u, (x−x*)·v, height = log residual of the full state
    let s = 0, t = 0; for (let k = 0; k < M.N; ++k) { const d = x[k] - P.xs[k]; s += d * P.u[k]; t += d * P.v[k]; }
    const L = M.residualL1(P, x, tmp); return [toW(Math.max(-SPAN * 1.1, Math.min(SPAN * 1.1, s))), hOf(L) + 0.12, toW(Math.max(-SPAN * 1.1, Math.min(SPAN * 1.1, t))), L];
  }

  // ---------- attempts ----------
  let A = [], F = null, fStab = null, fStabT = 0, cert = null, certT = 0;
  const marginFrac = () => MARGINS[S.margin];
  function spawn(i, delay) { const a = M.makeAttempt(P, S.nonce++); a.delay = delay || 0; a.phase = 'DESCENT'; a.endT = 0; A[i] = a; S.attempts++; return a; }
  function reset(newSeed) {
    if (newSeed != null) { seed = newSeed >>> 0; P = M.makeProblem(seed); buildSurface(); }
    Object.assign(S, { nonce: 0, attempts: 0, rounds: 0, reads: 0, stable: 0, finished: 0, wins: 0, verified: 0 });
    A = []; for (let i = 0; i < nP; ++i) spawn(i, (i * 700 / nP) | 0);
    follow(0); cert = null; renderCert(); hud(true);
    $('.cx-seed').textContent = '0x' + hex8(seed);
  }
  function follow(i) { F = A[i]; F.fi = i; fStab = null; tg.setDrawRange(0, 0); sg.setDrawRange(0, 0); F.trailN = 0; }

  function advance(rounds) {
    for (let i = 0; i < nP; ++i) {
      let a = A[i]; if (!a) a = spawn(i);
      if (a.delay > 0) { a.delay -= rounds; continue; }
      if (a.done) { if ((a.endT -= 1) <= 0 && a !== F) spawn(i); continue; }
      for (let k = 0; k < rounds && !a.done; ++k) {
        M.step(P, a); S.rounds++; S.reads += 5;
        if (a === F) { const p = project(a.x); const n = Math.min(TR - 1, a.trailN++); tPos.set([p[0], p[1], p[2]], n * 3); flashMem(a); }
      }
      a.phase = a.round < 400 ? 'DESCENT' : 'MIX';
      if (a.done) {
        M.finish(P, a, marginFrac(), S.target); S.finished++; if (a.stab.ok) S.stable++;
        a.phase = a.win ? 'WIN' : a.stab.ok ? 'MISS' : 'FAIL'; a.endT = a.win ? 160 : 40;
        if (a.win) { S.wins++; if (!cert || certT <= 0 || a === F) startCert(a); }
        if (a === F) { fStab = a.stab; fStabT = 0; }
      }
    }
    if (F && F.done && F.endT <= -90 && !(cert && cert.a === F && certT > 0)) { spawn(F.fi); follow(F.fi); }
    tg.setDrawRange(0, F ? Math.min(TR, F.trailN) : 0); tg.attributes.position.needsUpdate = true;
  }

  // ---------- certificate (when an attempt wins: stable AND commit below the target) ----------
  function startCert(a) {
    const c = M.certify(P, a); cert = { a, c, t0: performance.now() }; certT = 9; if (c.ok) S.verified++; renderCert();
  }
  function renderCert() {
    if (!cert) { certEl.innerHTML = '<p class="cx-wait">Waiting for a winning attempt: stable basin <b>and</b> commitment below the target.</p>'; certEl.classList.remove('on'); return; }
    const { a, c } = cert, ch = new Set(c.challenges.map(x => x.seg));
    const segs = a.seg.map((h, i) => `<i class="${ch.has(i) ? 'ch' : ''}" title="segment ${i + 1}: ${hex8(h)}"></i>`).join('');
    const rounds = c.checks.map(k => `<span class="${k.ok ? 'ok' : 'bad'}">r${k.round}</span>`).join('');
    certEl.innerHTML = `<div class="cx-c-head"><b>Certificate</b> nonce ${a.nonce} · commit <code>${hex8(a.commit)}</code> &lt; target 2<sup>32−${S.target}</sup></div>
      <div class="cx-segs" aria-label="${M.NSEG} segment leaves, ${M.CHAL_SEGS} challenged">${segs}</div>
      <div class="cx-root">Merkle root <code>${hex8(a.root)}</code> over ${M.NSEG} segments of ${M.SEG} rounds (consensus: ${M.REAL.segments} of ${M.REAL.segLen.toLocaleString('en')})</div>
      <div class="cx-nodes">${[1, 2, 3].map(n => `<div class="cx-node" style="--d:${n * 0.45}s"><b>Node ${n}</b><small>re-executes ${c.checks.length} challenged rounds · checks the root · re-runs the basin test</small><em class="${c.ok ? 'ok' : 'bad'}">${c.ok ? 'VALID' : 'REJECTED'}</em></div>`).join('')}</div>
      <div class="cx-rounds">${rounds}</div>
      <p class="cx-ratio">The miner ran <b>${M.ROUNDS.toLocaleString('en')}</b> rounds and every memory read; each node replays <b>${c.checks.length}</b> rounds from their witnesses (in consensus ${M.REAL.chalSegs * M.REAL.chalSteps} of ${M.REAL.rounds.toLocaleString('en')}, no dataset needed).</p>`;
    certEl.classList.remove('on'); void certEl.offsetWidth; certEl.classList.add('on');
  }

  // ---------- memory panel: the followed attempt's scratchpad and dataset reads ----------
  const mg = memC.getContext('2d'), MC = 64, MR = 16, heat = new Float32Array(MC * MR), dsHeat = new Float32Array(MC);
  function flashMem(a) { for (const r of a.reads) heat[((r / M.SCRATCH) * MC * MR) | 0] = 1; dsHeat[((a.ds / M.SCRATCH) * MC) | 0] = 1; }
  function drawMem() {
    const w = memC.width = memC.clientWidth * (devicePixelRatio || 1), h = memC.height = memC.clientHeight * (devicePixelRatio || 1);
    const cw = w / MC, chh = (h * 0.78) / MR; mg.clearRect(0, 0, w, h);
    for (let i = 0; i < MC * MR; ++i) { const v = heat[i]; mg.fillStyle = v > 0.02 ? `rgba(${167 + 88 * v | 0},${139 - 30 * v | 0},250,${0.18 + 0.82 * v})` : 'rgba(139,92,246,.10)';
      mg.fillRect((i % MC) * cw + 0.5, ((i / MC) | 0) * chh + 0.5, cw - 1, chh - 1); heat[i] *= 0.9; }
    const y = h * 0.84, hh = h * 0.16; for (let i = 0; i < MC; ++i) { const v = dsHeat[i]; mg.fillStyle = v > 0.02 ? `rgba(251,191,36,${0.2 + 0.8 * v})` : 'rgba(251,191,36,.10)'; mg.fillRect(i * cw + 0.5, y, cw - 1, hh); dsHeat[i] *= 0.9; }
  }

  // ---------- HUD ----------
  let hudT = 0;
  function hud(force) {
    if (!force && (hudT += 1) % 6) return;
    const set = (k, v) => { const e = root.querySelector('[data-k="' + k + '"]'); if (e) e.textContent = v; };
    set('att', fmt(S.attempts)); set('rounds', fmt(S.rounds)); set('reads', fmt(S.reads));
    set('stable', S.finished ? Math.round(100 * S.stable / S.finished) + ' %' : '—'); set('wins', S.wins); set('ver', S.verified);
    if (F) { set('fn', F.nonce); set('fr', F.round.toLocaleString('en') + ' / ' + M.ROUNDS.toLocaleString('en')); set('fres', F.done ? F.res.toFixed(3) : project(F.x)[3].toFixed(3));
      const ph = F.done ? (F.win ? 'CERTIFICATE' : F.stab.ok ? 'STABLE · commit above target' : 'UNSTABLE · discarded') : F.round < 400 ? 'GRADIENT DESCENT' : 'MEMORY-HARD MIXING';
      const pe = root.querySelector('[data-k="fph"]'); pe.textContent = ph; pe.style.color = F.done ? PH[F.phase] : PH[F.round < 400 ? 'DESCENT' : 'MIX'];
      set('fst', fStab ? fStab.tests.map(t => (t.pass ? '✓ ' : '✗ ') + t.path.map(d => d.toFixed(1)).join('→')).join('   ') : 'runs after the last round'); }
  }

  // ---------- frame ----------
  const col = new THREE.Color();
  function paint(t) {
    for (let i = 0; i < MAXP; ++i) {
      const a = i < nP ? A[i] : null;
      if (!a || a.delay > 0) { pPos[i * 3 + 1] = -99; continue; }
      const p = project(a.x); pPos.set([p[0], p[1], p[2]], i * 3);
      col.set(a.done ? PH[a.phase] : (a.round < 400 ? PH.DESCENT : PH.MIX)); const k = a.done && !a.win ? 0.45 : 1; pCol.set([col.r * k, col.g * k, col.b * k], i * 3);
    }
    pg.attributes.position.needsUpdate = true; pg.attributes.color.needsUpdate = true;
    if (F) { const p = project(F.x); head.position.set(p[0], p[1], p[2]); halo.position.set(p[0], p[1] + 0.02, p[2]); halo.lookAt(cam.position);
      head.material.color.set(F.done ? PH[F.phase] : '#ffffff'); halo.scale.setScalar(1 + 0.15 * Math.sin(t * 4)); }
    // stability test of the followed attempt: 4 perturbed copies pulled back (or not) over 4 steps
    if (fStab && F) {
      fStabT = Math.min(1, fStabT + 0.012); const steps = Math.floor(fStabT * (M.STB_STEPS + 0.999)); let n = 0;
      const base = project(F.x);
      for (let o = 0; o < sPos.length; o += 3) sPos.set([base[0], base[1], base[2]], o);
      for (const tst of fStab.tests) { const d0 = tst.path[0];
        for (let s = 0; s <= Math.min(steps, tst.path.length - 1); ++s) { const r = toW(0.35 * tst.path[s] / d0) * 0.55, ang = n * 1.7;
          sPos.set([base[0], base[1], base[2], base[0] + Math.cos(ang + s * 0.2) * r, base[1] + 0.05, base[2] + Math.sin(ang + s * 0.2) * r], (n * (M.STB_STEPS + 1) + s) * 6); }
        n++; }
      sg.setDrawRange(0, M.STB_K * (M.STB_STEPS + 1) * 2); sg.attributes.position.needsUpdate = true;
      stabLines.material.color.set(fStab.ok ? '#fbbf24' : '#64748b');
    } else sg.setDrawRange(0, 0);
    beam.material.opacity = certT > 0 ? Math.min(0.85, certT / 3) : 0; ring.material.opacity = 0.5 + 0.3 * Math.sin(t * 2);
    if (surf) surf.material.uniforms.uT.value = t;
  }

  // camera: slow orbit, drag to rotate (horizontal only on touch so the page still scrolls), wheel to zoom
  let yaw = 0.75, pitch = 0.62, dist = 30, drag = null, auto = !RM;
  const cv = renderer.domElement; cv.style.touchAction = 'pan-y';
  cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, yaw, pitch, touch: e.pointerType === 'touch' }; auto = false; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => { if (!drag) return; yaw = drag.yaw - (e.clientX - drag.x) * 0.006; if (!drag.touch) pitch = Math.max(0.15, Math.min(1.35, drag.pitch + (e.clientY - drag.y) * 0.004)); if (!RM || !S.playing) draw(); });
  cv.addEventListener('pointerup', () => { drag = null; });
  cv.addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey) return; /* zoom only with pinch or ctrl+wheel: a plain wheel keeps scrolling the page */ e.preventDefault(); dist = Math.max(16, Math.min(48, dist + e.deltaY * 0.02)); if (!S.playing) draw(); }, { passive: false });
  function placeCam() { cam.position.set(Math.cos(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist, Math.sin(yaw) * Math.cos(pitch) * dist); cam.lookAt(0, 1.6, 0); }
  function resize() { const w = stage.clientWidth, h = stage.clientHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  new ResizeObserver(resize).observe(stage);

  let tLast = performance.now(), visible = true, raf = 0, slow = 0, fast = 0, T = 0;
  function draw() { placeCam(); paint(T); renderer.render(scene, cam); drawMem(); hud(); }
  function frame(now) {
    raf = 0; const dt = Math.min(0.05, (now - tLast) / 1000); tLast = now;
    if (S.playing) { T += dt; if (auto) yaw += dt * 0.05; advance(S.speed); if (certT > 0) certT -= dt; }
    draw();
    // adaptive quality: drop the attempt count and resolution if frames are slow; restore when they are fast
    if (dt > 0.034) { slow++; fast = 0; } else if (dt < 0.02) { fast++; slow = 0; }
    if (slow > 40 && nP > 60) { nP = Math.max(60, (nP * 0.7) | 0); slow = 0; if (quality) { quality = 0; buildSurface(); renderer.setPixelRatio(1); resize(); } }
    if (fast > 300 && nP < (small ? 140 : 320)) { for (let i = nP; i < nP + 20; ++i) spawn(i, (Math.random() * 200) | 0); nP += 20; fast = 0; }
    if (S.playing && visible && !document.hidden) raf = requestAnimationFrame(frame);
  }
  function loop() { if (!raf && S.playing && visible && !document.hidden) { tLast = performance.now(); raf = requestAnimationFrame(frame); } }
  new IntersectionObserver(es => { visible = es[0].isIntersecting; loop(); }, { rootMargin: '80px' }).observe(stage);
  document.addEventListener('visibilitychange', loop);

  // ---------- controls ----------
  const q = s => root.querySelector(s);
  const mIn = q('#cxMargin'), tIn = q('#cxTarget'), spIn = q('#cxSpeed'), play = q('#cxPlay');
  const syncLabels = () => { q('[data-k="mname"]').textContent = MARGIN_NAMES[S.margin] + ' · margin ' + MARGINS[S.margin].toFixed(2) + '·d₀';
    q('[data-k="tname"]').textContent = '1 in ' + (2 ** S.target); q('[data-k="sname"]').textContent = S.speed + ' rounds / frame'; };
  mIn.value = S.margin; tIn.value = S.target; spIn.value = S.speed || 6;
  mIn.addEventListener('input', () => { S.margin = +mIn.value; S.finished = S.stable = 0; syncLabels(); hud(true); });
  tIn.addEventListener('input', () => { S.target = +tIn.value; syncLabels(); });
  spIn.addEventListener('input', () => { S.speed = +spIn.value; syncLabels(); });
  play.addEventListener('click', () => { S.playing = !S.playing; if (S.playing && !S.speed) S.speed = +spIn.value || 6; play.textContent = S.playing ? 'Pause' : 'Play'; play.setAttribute('aria-pressed', String(!S.playing)); loop(); syncLabels(); });
  q('#cxStep').addEventListener('click', () => { advance(64); if (certT > 0) certT -= 0.5; T += 0.1; draw(); hud(true); });
  q('#cxNext').addEventListener('click', () => { const i = (F.fi + 1 + ((Math.random() * (nP - 1)) | 0)) % nP; follow(i); hud(true); if (!S.playing) draw(); });
  q('#cxSeed').addEventListener('click', () => { reset((Math.random() * 4294967296) >>> 0); if (!S.playing) draw(); });
  q('#cxReset').addEventListener('click', () => { reset(seed); if (!S.playing) draw(); });
  play.textContent = S.playing ? 'Pause' : 'Play';
  syncLabels();

  for (const o of [pts, trail, head, halo, stabLines, ring, beam]) o.renderOrder = 2;   // overlays after the (transparent) landscape
  buildSurface(); reset(); resize(); draw(); loop();
  root.classList.add('ready');
}
