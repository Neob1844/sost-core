// ConvergenceX — reproducible mini-model for the Technology page simulator (DEMO).
// Same STRUCTURE as one consensus attempt (src/pow/convergencex.cpp, include/sost/params.h):
//   n = 32 unknowns, a linear system A·x = b, one gradient step per round, 4 scratchpad reads + 1 dataset read
//   per round that mix into 4 coordinates, a state chained round by round, 1,024-round segments committed in a
//   Merkle tree, 6 segments x 2 rounds challenged, and a stability-basin test (k = 4 perturbations, 4 steps,
//   distance may not grow by more than the margin per step and must end <= 7/10 of the start + margin).
// SIMPLIFIED (and said so on the page): floating point instead of integer-only arithmetic, a 32-bit mixing hash
// instead of SHA-256, a 64 K-word scratchpad instead of 4 GB, 1,536 rounds of 96 instead of 100,000 of 1,024.
// Pure functions only: no DOM, so it runs (and is tested) under node as well.

export const REAL = { n: 32, rounds: 100000, segLen: 1024, segments: 98, chalSegs: 6, chalSteps: 2, stbK: 4, stbSteps: 4, cNum: 7, cDen: 10, scratchGB: 4, datasetGB: 4 };
export const N = 32, ROUNDS = 1536, SEG = 96, NSEG = ROUNDS / SEG, CHAL_SEGS = 6, CHAL_STEPS = 2, STB_K = 4, STB_STEPS = 4, SCRATCH = 65536;

export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function mix(h, v) { h = Math.imul(h ^ (v >>> 0), 0x9E3779B1); h ^= h >>> 15; h = Math.imul(h, 0x85EBCA77); h ^= h >>> 13; return h >>> 0; }
const qf = v => (Math.round(v * 65536) | 0);   // quantise a coordinate before hashing it (the demo commits to 16.16 fixed point)
export function hashVec(h, x) { for (let i = 0; i < x.length; ++i) h = mix(h, qf(x[i])); return h; }
const gauss = r => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

// The "block": A = Q·diag(λ)·Qᵀ (symmetric positive definite), b = A·x*, scratchpad words. All from the seed.
export function makeProblem(seed) {
  const r = rng(seed), Q = [];
  for (let i = 0; i < N; ++i) {   // Gram-Schmidt on random vectors -> orthonormal eigenvectors
    const v = new Float64Array(N); for (let j = 0; j < N; ++j) v[j] = gauss(r);
    for (const q of Q) { let d = 0; for (let j = 0; j < N; ++j) d += v[j] * q[j]; for (let j = 0; j < N; ++j) v[j] -= d * q[j]; }
    let s = 0; for (let j = 0; j < N; ++j) s += v[j] * v[j]; s = Math.sqrt(s); for (let j = 0; j < N; ++j) v[j] /= s; Q.push(v);
  }
  const lam = new Float64Array(N); for (let i = 0; i < N; ++i) lam[i] = 0.12 + 2.88 * Math.pow(i / (N - 1), 1.6);
  const A = new Float64Array(N * N);
  for (let k = 0; k < N; ++k) for (let i = 0; i < N; ++i) { const qi = Q[k][i] * lam[k]; for (let j = 0; j < N; ++j) A[i * N + j] += qi * Q[k][j]; }
  const xs = new Float64Array(N); for (let j = 0; j < N; ++j) xs[j] = gauss(r) * 0.6;
  const b = new Float64Array(N); matvec(A, xs, b);
  const scratch = new Int32Array(SCRATCH); for (let i = 0; i < SCRATCH; ++i) scratch[i] = (r() * 4294967296) | 0;
  return { seed: seed >>> 0, A, b, xs, lam, u: Q[0], v: Q[9], lu: lam[0], lv: lam[9], scratch, lr: 0.1 / lam[N - 1], stLr: 0.4 / lam[N - 1], kick: 0.02 };
}
export function matvec(A, x, out) { for (let i = 0; i < N; ++i) { let s = 0; const o = i * N; for (let j = 0; j < N; ++j) s += A[o + j] * x[j]; out[i] = s; } return out; }
export function residualL1(P, x, tmp) { matvec(P.A, x, tmp); let s = 0; for (let i = 0; i < N; ++i) s += Math.abs(tmp[i] - P.b[i]); return s; }

// One attempt (nonce). step() advances one round and reports the memory it touched (for the memory panel).
export function makeAttempt(P, nonce) {
  const r = rng(mix(P.seed, nonce) ^ 0xC0FFEE), x = new Float64Array(N);
  for (let j = 0; j < N; ++j) x[j] = P.xs[j] + gauss(r) * 2.6;
  return { nonce, x, x0: Float64Array.from(x), round: 0, state: mix(mix(P.seed, 0x5EED), nonce), ax: new Float64Array(N), reads: [0, 0, 0, 0], ds: 0,
           seg: [], segState: 0, res: 0, done: false };
}
export function step(P, a) {
  const x = a.x, ax = a.ax, r = ++a.round, s = a.state, w0 = s, w1 = mix(s, 0xA5A5A5A5);
  matvec(P.A, x, ax);
  const i0 = ((w0 ^ Math.imul(r, 0x9E3779B1)) >>> 0) % SCRATCH, i1 = ((w1 ^ Math.imul(r, 0x85EBCA77)) >>> 0) % SCRATCH;
  const i2 = (((w0 + w1) ^ Math.imul(r, 0x27D4EB2D)) >>> 0) % SCRATCH, i3 = (((w0 - w1) ^ Math.imul(r, 0x165667B1)) >>> 0) % SCRATCH;
  const ds = mix(s, 0xD5) % SCRATCH;   // the dataset read (state-dependent index, as from V11)
  let m0 = P.scratch[i0] ^ P.scratch[ds], m1 = P.scratch[i1], m2 = P.scratch[i2], m3 = P.scratch[i3];
  for (let i = 0; i < N; ++i) x[i] -= P.lr * (ax[i] - P.b[i]);   // the gradient step on ‖A·x − b‖²
  const j0 = w0 % N, j1 = w1 % N, j2 = ((w0 ^ w1) >>> 0) % N, j3 = ((w0 + r) >>> 0) % N, k = P.kick / 2147483648;
  x[j0] += m0 * k; x[j1] += m1 * k * 0.7; x[j2] += m2 * k * 0.8; x[j3] += m3 * k * 0.6;   // memory-hard mixing
  let h = mix(s, m0); h = mix(h, m1); h = mix(h, m2); h = mix(h, m3); h = mix(h, qf(x[j0])); h = mix(h, qf(x[j1])); h = mix(h, qf(x[j2])); h = mix(h, qf(x[j3]));
  a.state = mix(h, r);
  a.reads[0] = i0; a.reads[1] = i1; a.reads[2] = i2; a.reads[3] = i3; a.ds = ds;
  if (r % SEG === 0) { a.seg.push(hashVec(mix(a.state, r), x)); }   // segment leaf: state + x at the boundary
  if (r >= ROUNDS) a.done = true;
  return a;
}
// Recompute one round from its witness (state and x before it): what a verifying node does for challenged rounds.
export function replayRound(P, round, stateBefore, xBefore) {
  const a = { x: Float64Array.from(xBefore), ax: new Float64Array(N), round: round - 1, state: stateBefore, reads: [0, 0, 0, 0], ds: 0, seg: [], done: false };
  step(P, a); return { state: a.state, x: a.x };
}
// Stability basin: same rule as verify_stability_basin (k perturbations, steps, per-step margin, 7/10 contraction).
export function stability(P, x, stctx, marginFrac, stLr) {
  const lr = stLr || P.stLr, r = rng(stctx), tmp = new Float64Array(N), out = [];
  let ok = true;
  for (let k = 0; k < STB_K; ++k) {
    const ref = Float64Array.from(x), per = Float64Array.from(x);
    for (let j = 0; j < N; ++j) per[j] += (((r() * 3) | 0) - 1) * 0.5;   // each coordinate moved by -s, 0 or +s (as derive_perturbation)
    const d0 = dist(ref, per), margin = marginFrac * d0, path = [d0]; let dp = d0, pass = true;
    for (let s = 0; s < STB_STEPS; ++s) {
      gstep(P, ref, lr, tmp); gstep(P, per, lr, tmp); const dn = dist(ref, per); path.push(dn);
      if (dn > dp + margin) { pass = false; dp = dn; break; } dp = dn;
    }
    if (dp * REAL.cDen > d0 * REAL.cNum + margin) pass = false;
    ok = ok && pass; out.push({ d0, path, pass, per });
  }
  return { ok, tests: out };
}
function gstep(P, x, lr, tmp) { matvec(P.A, x, tmp); for (let i = 0; i < N; ++i) x[i] -= lr * (tmp[i] - P.b[i]); }
function dist(a, b) { let s = 0; for (let i = 0; i < N; ++i) s += Math.abs(a[i] - b[i]); return s; }

export function merkle(leaves) {   // levels[0] = leaves ... levels[last] = [root]
  const lv = [leaves.slice()]; while (lv[lv.length - 1].length > 1) { const p = lv[lv.length - 1], q = []; for (let i = 0; i < p.length; i += 2) q.push(mix(p[i], p[i + 1 < p.length ? i + 1 : i])); lv.push(q); }
  return lv;
}
// After an attempt: stability, commit, target; and when it wins, the certificate with its challenged rounds.
export function finish(P, a, marginFrac, targetBits) {
  const tmp = new Float64Array(N); a.res = residualL1(P, a.x, tmp);
  const lv = merkle(a.seg), root = lv[lv.length - 1][0];
  const st = stability(P, a.x, mix(root, 0x57AB), marginFrac);
  const commit = mix(hashVec(mix(root, a.state), a.x), a.nonce);
  const target = targetBits >= 32 ? 0 : Math.floor(4294967296 / Math.pow(2, targetBits));
  a.marginFrac = marginFrac; a.root = root; a.levels = lv; a.stab = st; a.commit = commit; a.meets = commit < target; a.win = st.ok && a.meets;
  return a;
}
export function challenges(a) {   // 6 distinct segments x 2 rounds each, derived from the commit (cannot be chosen by the miner)
  const r = rng(mix(a.commit, a.root)), segs = [];
  while (segs.length < CHAL_SEGS) { const s = (r() * NSEG) | 0; if (!segs.includes(s)) segs.push(s); }
  segs.sort((p, q) => p - q);
  return segs.map(s => ({ seg: s, rounds: Array.from({ length: CHAL_STEPS }, () => s * SEG + 1 + ((r() * SEG) | 0)) }));
}
// Re-run the winning attempt keeping the witnesses of its challenged rounds, then verify them as a node would.
export function certify(P, a) {
  const ch = challenges(a), want = new Set(ch.flatMap(c => c.rounds)), wit = new Map();
  const b = makeAttempt(P, a.nonce);
  while (!b.done) { const r1 = b.round + 1; if (want.has(r1)) wit.set(r1, { state: b.state, x: Float64Array.from(b.x) }); step(P, b);
    if (want.has(r1)) Object.assign(wit.get(r1), { stateAfter: b.state, xAfter: Float64Array.from(b.x) }); }
  const checks = []; for (const c of ch) for (const rr of c.rounds) {
    const w = wit.get(rr), rep = replayRound(P, rr, w.state, w.x);
    checks.push({ seg: c.seg, round: rr, ok: rep.state === w.stateAfter && hashVec(0, rep.x) === hashVec(0, w.xAfter) });
  }
  const sameRoot = merkle(b.seg).slice(-1)[0][0] === a.root;
  const stab = stability(P, a.x, mix(a.root, 0x57AB), a.marginFrac ?? 0).ok === a.stab.ok;
  return { challenges: ch, checks, sameRoot, stab, ok: sameRoot && checks.every(c => c.ok) };
}
