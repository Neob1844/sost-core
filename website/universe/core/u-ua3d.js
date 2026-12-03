// Universal Assets — 3D simulation of the asset designed in "Design an asset" (SIMULATED: no transaction, no key,
// no network call besides loading this file and the pinned three.js from this site). Universal Assets is OFF on mainnet.
// The scene follows the form: theme (from the name or the selector), supply (tiles, each = supply / tiles units),
// policy (FIXED = closed seal; CAPPED_REISSUABLE = open ring + ISSUE_AUTH key), validity, and a looping lifecycle
// GENESIS -> TRANSFER -> BURN that mirrors the four steps explained above it.
import * as THREE from '../../vendor/three-0.160.0.module.min.js';

const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const THEMES = { solar: 'Solar farm', gold: 'Gold reserve', property: 'Real estate', wind: 'Wind farm', generic: 'Token units' };
const THEMES_ES = { solar: 'Parque solar', gold: 'Reserva de oro', property: 'Inmobiliario', wind: 'Parque eólico', generic: 'Unidades del token' };

export function guessTheme(name, sym) {
  const s = (name + ' ' + sym).toLowerCase();
  if (/solar|sun|photovolt|\bpv\b|fotovolt/.test(s)) return 'solar';
  if (/wind|e[oó]lic|turbin/.test(s)) return 'wind';
  if (/gold|\boro\b|silver|plata|bullion|metal|lingot/.test(s)) return 'gold';
  if (/estate|property|propert|building|inmueb|apartment|house|casa|vivienda|office|oficina/.test(s)) return 'property';
  return 'generic';
}

export function mount(host, hud) {
  const W = () => host.clientWidth, H = () => host.clientHeight;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(1.75, devicePixelRatio || 1)); renderer.setSize(W(), H());
  renderer.outputColorSpace = THREE.SRGBColorSpace; host.appendChild(renderer.domElement);
  const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0x000000, 26, 60);
  const cam = new THREE.PerspectiveCamera(40, W() / H(), 0.1, 200);
  scene.add(new THREE.HemisphereLight(0xbfeee0, 0x05060a, 0.9));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(8, 14, 6); scene.add(sun);
  const rim = new THREE.PointLight(0x10b981, 30, 40); rim.position.set(-8, 6, -8); scene.add(rim);

  // platform: a block of the chain seen from above, with its 4x4 = 16 asset slots carved in the rim
  const plat = new THREE.Group(); scene.add(plat);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(11, 11.6, 0.8, 64), new THREE.MeshStandardMaterial({ color: 0x07110d, metalness: 0.3, roughness: 0.8 }));
  base.position.y = -0.4; plat.add(base);
  const grid = new THREE.GridHelper(20, 20, 0x10b981, 0x0c3b2c); grid.position.y = 0.01; grid.material.transparent = true; grid.material.opacity = 0.35; plat.add(grid);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x6ee7b7, transparent: true, opacity: 0.7 });
  const edge = new THREE.Mesh(new THREE.TorusGeometry(11.3, 0.05, 8, 128), ringMat); edge.rotation.x = Math.PI / 2; plat.add(edge);

  // emblem above the asset: symbol label + seal (FIXED) or open ring + key (CAPPED_REISSUABLE)
  const emb = new THREE.Group(); emb.position.y = 7.2; scene.add(emb);
  const lblCv = document.createElement('canvas'); lblCv.width = 512; lblCv.height = 128;
  const lblTex = new THREE.CanvasTexture(lblCv); lblTex.colorSpace = THREE.SRGBColorSpace;
  const lbl = new THREE.Sprite(new THREE.SpriteMaterial({ map: lblTex, transparent: true, depthWrite: false, depthTest: false })); lbl.scale.set(6, 1.5, 1); lbl.renderOrder = 10; emb.add(lbl);
  const sealMat = new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x0b6b4c, metalness: 0.6, roughness: 0.3 });
  let seal = null;
  const keyG = new THREE.Group(), keyMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0x6b4f00, metalness: 0.8, roughness: 0.25 });
  keyG.add(new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.1, 10, 24), keyMat));
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, 0.14), keyMat); shaft.position.x = 0.85; keyG.add(shaft);
  const bit = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.3, 0.14), keyMat); bit.position.set(1.25, -0.18, 0); keyG.add(bit);
  keyG.position.set(3.4, -0.2, 0); emb.add(keyG);

  // holders that receive units in TRANSFER
  const holders = [0, 1, 2].map(i => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 1), new THREE.MeshStandardMaterial({ color: [0x7dd3fc, 0xa7f3d0, 0xf0abfc][i], emissive: [0x0c4a6e, 0x065f46, 0x701a75][i], flatShading: true }));
    scene.add(m); return m; });
  const NP = 90, partGeo = new THREE.BufferGeometry(), partPos = new Float32Array(NP * 3);
  partGeo.setAttribute('position', new THREE.BufferAttribute(partPos, 3));
  const parts = new THREE.Points(partGeo, new THREE.PointsMaterial({ color: 0x6ee7b7, size: 0.38, transparent: true, opacity: 0.9, depthWrite: false })); scene.add(parts);
  const partSeed = Array.from({ length: NP }, (_, i) => [Math.random(), i % 3, Math.random()]);

  let tiles = null, tileData = [], blades = null, st = { theme: 'generic', n: 0, ok: true }, built = '';
  const dummy = new THREE.Object3D(), col = new THREE.Color();

  function themeMesh(theme, n) {
    if (theme === 'solar') { const g = new THREE.BoxGeometry(1.0, 0.05, 0.62);
      return new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x1d4ed8, emissiveIntensity: 0.45, metalness: 0.5, roughness: 0.25 }), n); }
    if (theme === 'gold') { const g = new THREE.CylinderGeometry(0.33, 0.45, 0.3, 4, 1); g.rotateY(Math.PI / 4); g.scale(1.6, 1, 0.8);
      return new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0xf5c542, emissive: 0x3d2a00, metalness: 1, roughness: 0.22 }), n); }
    if (theme === 'property') { const g = new THREE.BoxGeometry(0.8, 1, 0.8); g.translate(0, 0.5, 0);
      return new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0x1f2937, emissive: 0x0e3b2e, metalness: 0.2, roughness: 0.6 }), n); }
    if (theme === 'wind') { const g = new THREE.CylinderGeometry(0.06, 0.12, 3, 8); g.translate(0, 1.5, 0);
      return new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.5 }), n); }
    const g = new THREE.CylinderGeometry(0.42, 0.42, 0.12, 28);
    return new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x064e3b, metalness: 0.7, roughness: 0.3 }), n);
  }

  function build(theme, n) {
    if (tiles) { scene.remove(tiles); tiles.geometry.dispose(); tiles.material.dispose(); tiles = null; }
    if (blades) { scene.remove(blades); blades.geometry.dispose(); blades.material.dispose(); blades = null; }
    tiles = themeMesh(theme, n); tiles.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(tiles);
    // golden-angle disc layout inside the platform; order = genesis order
    tileData = []; const R = 9.6, sp = theme === 'wind' ? 2.2 : theme === 'property' ? 1.15 : 1.25;
    for (let i = 0; i < n; i++) { const r = Math.min(R, sp * Math.sqrt(i + 0.5)), a = i * 2.399963;
      tileData.push({ x: r * Math.cos(a), z: r * Math.sin(a), h: 0.6 + ((i * 2654435761) >>> 0) % 100 / 100 * 2.6, ph: (i * 0.37) % 6.28 }); }
    if (theme === 'wind') { const g = new THREE.BoxGeometry(0.08, 1.3, 0.02); g.translate(0, 0.65, 0);
      blades = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0xf8fafc }), n * 3); scene.add(blades); }
  }

  function drawLabel(sym, name, ok) {
    const c = lblCv.getContext('2d'); c.clearRect(0, 0, 512, 128);
    c.fillStyle = ok ? '#6ee7b7' : '#fca5a5'; c.font = '700 64px "Space Grotesk",system-ui,sans-serif'; c.textAlign = 'center'; c.fillText(sym || '?', 256, 66);
    c.fillStyle = '#d1fae5cc'; c.font = '500 26px ui-monospace,monospace'; c.fillText((name || '').slice(0, 32), 256, 108); lblTex.needsUpdate = true;
  }

  function setSeal(capped) {
    if (seal) { emb.remove(seal); seal.geometry.dispose(); }
    seal = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.12, 12, 96, capped ? Math.PI * 1.7 : Math.PI * 2), sealMat);
    seal.rotation.z = capped ? Math.PI * 0.15 : 0; emb.add(seal); keyG.visible = capped;
  }

  // Studio (ledger) mode: the platform shows the virtual ledger instead of the demo loop.
  // tiles = maximum supply; dim = not issued yet, white = issuer, blue/green/pink = holders A/B/C, burned = gone.
  const HCOL = [0xffffff, 0x7dd3fc, 0xa7f3d0, 0xf0abfc];
  let led = null, burst = null;
  function ledger(x) {
    if (!x) { if (led && tiles && led.mc != null) tiles.material.color.setHex(led.mc); led = null; lastPhase = ''; return; }
    const n = tiles ? tiles.count : 0, max = Number(x.max), share = v => Number(v) / max;
    const nIss = x.issued > 0n ? Math.max(1, Math.round(n * share(x.issued))) : 0, nBurn = x.burned > 0n ? Math.max(1, Math.round(n * share(x.burned))) : 0;
    const circ = Math.max(0, nIss - nBurn), bal = x.balances.map(Number), tot = bal.reduce((a, b) => a + b, 0) || 1;
    const q = bal.map(b => circ * b / tot), cnt = q.map(Math.floor); let rest = circ - cnt.reduce((a, b) => a + b, 0);
    q.map((v, k) => [v - Math.floor(v), k]).sort((a, b) => b[0] - a[0]).slice(0, rest).forEach(([, k]) => cnt[k]++);
    const cls = new Int8Array(n).fill(-1); let p = 0;
    cnt.forEach((c, k) => { for (let j = 0; j < c && p < n; j++) cls[p++] = k; });
    for (let j = 0; j < nBurn && p < n; j++) cls[p++] = -2;
    const prev = led, mc = prev && prev.mat === tiles.material ? prev.mc : tiles.material.color.getHex();
    tiles.material.color.setHex(0xf1f5f9);   // neutral base so the holder colours read clearly
    led = { cls, shares: bal.map(b => b / tot), label: x.label, prevCls: prev && prev.cls.length === n ? prev.cls : null, mc, mat: tiles.material };
    if (x.op) burst = { kind: x.op, k: x.to ?? 0, t0: performance.now() / 1000 };
    if (hud) hud(x.label); lastPhase = x.label;
    if (RM) frame(performance.now() / 1000, true);
  }

  // public API: called by the page every time the form changes
  function update(s) {
    st = s; const key = s.theme + ':' + s.n;
    if (key !== built) { build(s.theme, s.n); built = key; }
    drawLabel(s.sym, s.name, s.ok); setSeal(s.capped);
    sealMat.color.set(s.ok ? 0x10b981 : 0x7f1d1d); sealMat.emissive.set(s.ok ? 0x0b6b4c : 0x450a0a); ringMat.color.set(s.ok ? 0x6ee7b7 : 0xfca5a5);
    if (RM) frame(performance.now() / 1000, true);
  }

  // lifecycle: 0-5 s GENESIS (tiles appear in order), 5-11 s TRANSFER (units flow to holders), 11-14 s BURN (a few
  // units turn red and sink), then the loop restarts. Durations are visual only.
  const CYCLE = 14; let t0 = performance.now() / 1000, lastPhase = '';
  let yaw = 0.6, pitch = 0.5, dist = 27, drag = null, autoYaw = true;
  function phaseOf(t) { const u = t % CYCLE; return u < 5 ? ['GENESIS', u / 5] : u < 11 ? ['TRANSFER', (u - 5) / 6] : ['BURN', (u - 11) / 3]; }
  function frame(now, still) {
    const t = still ? 6.5 : now - t0, [ph, f] = phaseOf(t), n = tiles ? tiles.count : 0;
    if (!still && autoYaw && !drag) yaw += 0.0016;
    const dd = dist * Math.max(1, Math.min(1.9, 1.55 / cam.aspect));   // narrow / portrait stages: step back so the whole platform fits
    cam.position.set(dd * Math.cos(pitch) * Math.cos(yaw), dd * Math.sin(pitch), dd * Math.cos(pitch) * Math.sin(yaw)); cam.lookAt(0, 2, 0);
    const shown = ph === 'GENESIS' ? Math.floor(f * n) : n, burnN = Math.max(1, Math.round(n * 0.06));
    const bt = burst ? (now - burst.t0) / 2.2 : 9;
    for (let i = 0; i < n; i++) { const d = tileData[i]; let y = 0, s = 1, burning = false, tint = 0xffffff;
      if (led) { const c = led.cls[i], was = led.prevCls ? led.prevCls[i] : c;
        if (c === -1) { s = 0.32; tint = 0x334155; }                                   // capacity not issued yet
        else if (c === -2) { if (was !== -2 && bt < 1 && !still) { burning = true; y = -bt * 1.4; s = 1 - bt * 0.9; } else s = 0.0001; }
        else { tint = HCOL[c]; if (was === -1 && bt < 1 && !still) s = Math.max(0.32, bt); } }
      else {
      if (i >= shown) s = 0.0001; else if (ph === 'GENESIS' && i > shown - 6) s = Math.max(0.05, (shown - i) / 6);   // newest units grow in
      if (ph === 'BURN' && i >= n - burnN) { burning = true; y = -f * 1.4; s = 1 - f * 0.9; } }
      dummy.position.set(d.x, y, d.z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(s);
      if (st.theme === 'solar') { dummy.position.y = y + 0.55; dummy.rotation.set(-0.5 + 0.15 * Math.sin(t * 0.2), 0.3, 0); }
      else if (st.theme === 'gold') { dummy.position.y = y + 0.15 + (i % 3) * 0.3; }
      else if (st.theme === 'property') { dummy.scale.set(s, s * d.h, s); }
      else if (st.theme === 'generic') { dummy.position.y = y + 0.3 + 0.15 * Math.sin(t * 1.2 + d.ph); dummy.rotation.set(Math.PI / 2, 0, t * 0.6 + d.ph); }
      dummy.updateMatrix(); tiles.setMatrixAt(i, dummy.matrix);
      col.set(burning ? 0xef4444 : tint); tiles.setColorAt(i, col);
      if (blades) for (let b = 0; b < 3; b++) { dummy.position.set(d.x, y + 3 * s, d.z + 0.14); dummy.rotation.set(0, 0, t * 2.2 + d.ph + b * 2.094); dummy.scale.setScalar(s);
        dummy.updateMatrix(); blades.setMatrixAt(i * 3 + b, dummy.matrix); }
    }
    if (tiles) { tiles.instanceMatrix.needsUpdate = true; if (tiles.instanceColor) tiles.instanceColor.needsUpdate = true; }
    if (blades) blades.instanceMatrix.needsUpdate = true;
    holders.forEach((m, k) => { const a = k * 2.094 + t * 0.15; m.position.set(14.5 * Math.cos(a), 2.5 + Math.sin(t + k), 14.5 * Math.sin(a)); m.rotation.y = t;
      m.scale.setScalar(led ? 0.45 + 1.6 * Math.sqrt(led.shares[k + 1] || 0) : 1); });
    if (led) {   // one burst of particles per Studio operation: to a holder (TRANSFER), up from the ground (GENESIS/ISSUE), down (BURN)
      parts.material.color.set(burst && burst.kind === 'BURN' ? 0xef4444 : burst && burst.kind !== 'TRANSFER' ? 0xfacc15 : 0x6ee7b7);
      for (let p = 0; p < NP; p++) { const [r0, , r1] = partSeed[p];
        if (!burst || bt >= 1 || still) { partPos[p * 3 + 1] = -50; continue; }
        const u = Math.min(1, Math.max(0, bt * 1.4 - r0 * 0.4)), sx = Math.cos(r1 * 6.28) * 6 * r0, sz = Math.sin(r1 * 6.28) * 6 * r0;
        if (burst.kind === 'TRANSFER') { const h = burst.k > 0 ? holders[burst.k - 1].position : { x: 0, y: 7, z: 0 };
          partPos[p * 3] = sx + (h.x - sx) * u; partPos[p * 3 + 1] = 1 + (h.y - 1) * u + Math.sin(u * Math.PI) * 3; partPos[p * 3 + 2] = sz + (h.z - sz) * u; }
        else if (burst.kind === 'BURN') { partPos[p * 3] = sx; partPos[p * 3 + 1] = 1.5 - u * 4; partPos[p * 3 + 2] = sz; }
        else { partPos[p * 3] = sx; partPos[p * 3 + 1] = -3 + u * 4.5; partPos[p * 3 + 2] = sz; } }
      partGeo.attributes.position.needsUpdate = true;
      emb.rotation.y = still ? 0 : t * 0.35; keyG.rotation.x = t * 0.8;
      renderer.render(scene, cam); return;
    }
    parts.material.color.set(0x6ee7b7);
    for (let p = 0; p < NP; p++) { const [r0, k, r1] = partSeed[p], h = holders[k].position;
      if (ph !== 'TRANSFER') { partPos[p * 3 + 1] = -50; continue; }
      const u = (f * 2 + r0) % 1, sx = Math.cos(r1 * 6.28) * 6 * r0, sz = Math.sin(r1 * 6.28) * 6 * r0;
      partPos[p * 3] = sx + (h.x - sx) * u; partPos[p * 3 + 1] = 1 + (h.y - 1) * u + Math.sin(u * Math.PI) * 3; partPos[p * 3 + 2] = sz + (h.z - sz) * u; }
    partGeo.attributes.position.needsUpdate = true;
    emb.rotation.y = still ? 0 : t * 0.35; keyG.rotation.x = t * 0.8;
    if (hud && ph !== lastPhase) { lastPhase = ph; hud(ph); }
    renderer.render(scene, cam);
  }

  // orbit by drag (mouse / touch), zoom by wheel; auto-rotation stops once the visitor takes control
  const el = renderer.domElement; el.style.touchAction = 'pan-y'; el.style.cursor = 'grab';
  el.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY, yaw, pitch]; autoYaw = false; el.setPointerCapture(e.pointerId); el.style.cursor = 'grabbing'; });
  el.addEventListener('pointermove', e => { if (!drag) return; yaw = drag[2] + (e.clientX - drag[0]) * 0.008; pitch = Math.max(0.12, Math.min(1.25, drag[3] + (e.clientY - drag[1]) * 0.006)); if (RM) frame(0, true); });
  const up = () => { drag = null; el.style.cursor = 'grab'; }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  el.addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); dist = Math.max(15, Math.min(40, dist + e.deltaY * 0.02)); }, { passive: false });

  let visible = true, raf = 0;
  new IntersectionObserver(es => { visible = es[0].isIntersecting; loop(); }).observe(host);
  document.addEventListener('visibilitychange', loop);
  function loop() { cancelAnimationFrame(raf); if (RM || !visible || document.hidden) return;
    raf = requestAnimationFrame(function tick(now) { frame(now / 1000, false); raf = requestAnimationFrame(tick); }); }
  new ResizeObserver(() => { renderer.setSize(W(), H()); cam.aspect = W() / H(); cam.updateProjectionMatrix(); if (RM) frame(0, true); }).observe(host);
  loop();
  return { update, ledger, themes: THEMES, themesEs: THEMES_ES };
}
