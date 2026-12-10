/* SpectralKey — computation worker (same-origin file: the site CSP allows workers from 'self' only).
 * Two jobs, both REAL computations on the user's own data, nothing leaves the browser:
 *   spec    — short-time Fourier transform (radix-2 FFT, Hann window) of a mono signal: a log-frequency spectrogram for the
 *             2D/3D views, the strongest peaks per frame (harmonics view) and a coarse time × frequency grid for the DEMO.
 *   stretch — the DEMO's memory-hard sequential stretch: fill a memory region, then run strictly sequential rounds whose
 *             every read address depends on the previous round. Same PRINCIPLE as ConvergenceX (memory + sequential
 *             dependency); it is NOT the ConvergenceX algorithm and its mixing function is not a cryptographic primitive.
 *             Its output is only ever combined with PBKDF2 output through HKDF, never used alone.
 */
'use strict';

// ------------------------------------------------------------------ FFT
function makeFFT(n) {
  var lv = Math.round(Math.log2(n)), rev = new Uint32Array(n), cos = new Float32Array(n / 2), sin = new Float32Array(n / 2), i;
  for (i = 0; i < n; i++) { var r = 0, x = i; for (var b = 0; b < lv; b++) { r = (r << 1) | (x & 1); x >>= 1; } rev[i] = r; }
  for (i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = -Math.sin(2 * Math.PI * i / n); }
  return function (re, im) {
    for (var i = 0; i < n; i++) { var j = rev[i]; if (j > i) { var t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (var size = 2; size <= n; size <<= 1) {
      var half = size >> 1, step = n / size;
      for (var s = 0; s < n; s += size) for (var k = 0; k < half; k++) {
        var a = s + k, b2 = a + half, c = cos[k * step], d = sin[k * step];
        var tr = re[b2] * c - im[b2] * d, ti = re[b2] * d + im[b2] * c;
        re[b2] = re[a] - tr; im[b2] = im[a] - ti; re[a] += tr; im[a] += ti;
      }
    }
  };
}

function spec(m) {
  var x = m.samples, sr = m.sr, N = m.fft || 2048, hop = m.hop || 512, rows = m.rows || 128;
  var fmin = m.fmin || 40, fmax = Math.min(m.fmax || 10000, sr / 2 - 1);
  var frames = Math.max(1, Math.floor((x.length - N) / hop) + 1), fft = makeFFT(N), win = new Float32Array(N), i, f;
  for (i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1));
  var binHz = sr / N, bins = N / 2;
  // log-frequency row edges (in bins)
  var edges = new Float32Array(rows + 1);
  for (i = 0; i <= rows; i++) edges[i] = fmin * Math.pow(fmax / fmin, i / rows) / binHz;
  var db = new Float32Array(frames * rows), peaks = new Float32Array(frames * 5), pk = new Float32Array(frames * 5);
  var re = new Float32Array(N), im = new Float32Array(N), mag = new Float32Array(bins), gmax = -1e9;
  var GC = m.gridCols || 16, GR = m.gridRows || 10, gsec = m.gridSec || 32, g0 = m.gridStart || 0;
  var gfmin = m.gridFmin || 60, gfmax = Math.min(m.gridFmax || 8000, sr / 2 - 1);
  var gE = new Float64Array(GC * GR), gN = new Uint32Array(GC * GR), gPk = new Float32Array(GC * GR), gPm = new Float32Array(GC * GR);
  var gEdge = new Float32Array(GR + 1); for (i = 0; i <= GR; i++) gEdge[i] = gfmin * Math.pow(gfmax / gfmin, i / GR) / binHz;
  var lastPost = 0;
  for (f = 0; f < frames; f++) {
    var o = f * hop;
    for (i = 0; i < N; i++) { re[i] = (x[o + i] || 0) * win[i]; im[i] = 0; }
    fft(re, im);
    for (i = 0; i < bins; i++) mag[i] = Math.sqrt(re[i] * re[i] + im[i] * im[i]);
    for (var r = 0; r < rows; r++) {
      var a = Math.floor(edges[r]), b = Math.max(a + 1, Math.ceil(edges[r + 1])), s = 0;
      for (var k = a; k < b && k < bins; k++) s = Math.max(s, mag[k]);
      var v = 20 * Math.log10(s + 1e-9); db[f * rows + r] = v; if (v > gmax) gmax = v;
    }
    // five strongest local maxima above 60 Hz (parabolic interpolation: real frequencies, not bin centres)
    var top = [], kmin = Math.ceil(60 / binHz);
    for (i = Math.max(1, kmin); i < bins - 1; i++) if (mag[i] > mag[i - 1] && mag[i] >= mag[i + 1]) {
      if (top.length < 5 || mag[i] > top[top.length - 1][1]) { top.push([i, mag[i]]); top.sort(function (p, q) { return q[1] - p[1]; }); if (top.length > 5) top.pop(); }
    }
    for (i = 0; i < 5; i++) {
      if (!top[i]) { peaks[f * 5 + i] = 0; pk[f * 5 + i] = 0; continue; }
      var j = top[i][0], al = mag[j - 1], be = mag[j], ga = mag[j + 1], den = al - 2 * be + ga, p = den ? 0.5 * (al - ga) / den : 0;
      peaks[f * 5 + i] = (j + p) * binHz; pk[f * 5 + i] = 20 * Math.log10(be + 1e-9);
    }
    // DEMO grid: time columns of gsec/GC seconds from g0, log bands gfmin..gfmax
    var t = (o + N / 2) / sr - g0;
    if (t >= 0 && t < gsec) {
      var c = Math.min(GC - 1, Math.floor(t / gsec * GC));
      for (var gr = 0; gr < GR; gr++) {
        var ga2 = Math.floor(gEdge[gr]), gb = Math.max(ga2 + 1, Math.ceil(gEdge[gr + 1])), e = 0, bm = 0, bk = ga2;
        for (k = ga2; k < gb && k < bins; k++) { e += mag[k] * mag[k]; if (mag[k] > bm) { bm = mag[k]; bk = k; } }
        var ci = c * GR + gr; gE[ci] += e; gN[ci]++;
        if (bm > gPm[ci]) { gPm[ci] = bm; gPk[ci] = bk * binHz; }
      }
    }
    if (f - lastPost > 200) { lastPost = f; postMessage({ id: m.id, progress: f / frames }); }
  }
  var gdb = new Float32Array(GC * GR);
  for (i = 0; i < GC * GR; i++) gdb[i] = gN[i] ? 10 * Math.log10(gE[i] / gN[i] + 1e-18) : -200;
  postMessage({ id: m.id, done: true, frames: frames, rows: rows, db: db, gmax: gmax, peaks: peaks, peakDb: pk, sr: sr, hop: hop, fft: N, fmin: fmin, fmax: fmax,
    grid: { cols: GC, rows: GR, sec: gsec, start: g0, fmin: gfmin, fmax: gfmax, db: gdb, peakHz: gPk } }, [db.buffer, peaks.buffer, pk.buffer, gdb.buffer, gPk.buffer]);
}

// ------------------------------------------------------------------ Argon2id (RFC 9106) — the single SpectralKey KDF (decided 08-12-2026)
// libsodium 0.7.15 sumo (vendored, npm integrity pinned in js/vendor/SODIUM_PROVENANCE.txt); cross-checked against the system libsodium.
var SODIUM = null;
function argon2id(m) {
  if (!SODIUM) { importScripts('../../js/vendor/libsodium-sumo-0.7.15.js?v=1', '../../js/vendor/libsodium-wrappers-sumo-0.7.15.js?v=1'); SODIUM = self.sodium.ready.then(function () { return self.sodium; }); }
  SODIUM.then(function (s) {
    try {
      postMessage({ id: m.id, phase: 'fill', progress: 0.05, ms: 0 }); var t0 = Date.now();
      var dg = s.crypto_pwhash(32, m.pw, m.salt, m.ops, m.memBytes, s.crypto_pwhash_ALG_ARGON2ID13);
      postMessage({ id: m.id, done: true, digest: dg, ms: Date.now() - t0, memBytes: m.memBytes, rounds: m.ops, kdf: 'argon2id' });
    } catch (e) { postMessage({ id: m.id, error: String(e && e.message || e) }); }
  }, function (e) { postMessage({ id: m.id, error: 'libsodium: ' + e }); });
}

// ------------------------------------------------------------------ memory-hard sequential stretch (legacy demo, no longer in the key path)
function rotl(x, r) { return (x << r) | (x >>> (32 - r)); }
function stretch(m) {
  var seed = new Uint32Array(m.seed.buffer.slice(m.seed.byteOffset, m.seed.byteOffset + 32));
  var W = m.memWords, R = m.rounds, mem = new Uint32Array(W), t0 = Date.now();
  var a = seed[0] ^ 0x9e3779b9, b = seed[1] ^ 0x85ebca6b, c = seed[2] ^ 0xc2b2ae35, d = seed[3] ^ 0x27d4eb2f, i;
  var e = seed[4], f = seed[5], g = seed[6], h = seed[7];
  function mix() { a = (a + b) | 0; d = rotl(d ^ a, 16); c = (c + d) | 0; b = rotl(b ^ c, 12); a = (a + b) | 0; d = rotl(d ^ a, 8); c = (c + d) | 0; b = rotl(b ^ c, 7); }
  // phase 1: fill (each word depends on the previous state)
  var MAPC = 64, MAPR = 32, cells = MAPC * MAPR, touch = new Uint16Array(cells), postEvery = Math.max(1, W >> 6);
  for (i = 0; i < W; i++) {
    mix(); a ^= e; e = rotl(e, 5) ^ i; mem[i] = a ^ c;
    if ((i % postEvery) === 0) postMessage({ id: m.id, phase: 'fill', progress: i / W, ms: Date.now() - t0 });
  }
  var tFill = Date.now() - t0;
  // phase 2: sequential rounds; the read address of round k is a function of the state after round k-1
  var postR = Math.max(1, R >> 7), trail = [];
  for (i = 0; i < R; i++) {
    var j = (a >>> 0) % W;
    b ^= mem[j]; mix(); mem[j] = rotl(c ^ f, 11) ^ i; f = (f + mem[(j + 1) % W]) | 0; g ^= d;
    var cell = Math.floor(j / W * cells); if (touch[cell] < 65535) touch[cell]++;
    if (trail.length < 24 && (i % (postR >> 2 || 1)) === 0) trail.push(cell);
    if ((i % postR) === 0) { postMessage({ id: m.id, phase: 'rounds', progress: i / R, ms: Date.now() - t0, touch: touch.slice(), trail: trail, state: [a >>> 0, b >>> 0, c >>> 0, d >>> 0] }); trail = []; }
  }
  var out = new Uint32Array([a, b, c, d, e, f, g, h, mem[0], mem[W >> 1], mem[W - 1], R, W, 0x534b, 0x4458, 0x31]);
  var ms = Date.now() - t0;
  crypto.subtle.digest('SHA-256', out.buffer).then(function (dg) {
    postMessage({ id: m.id, done: true, digest: new Uint8Array(dg), ms: ms, fillMs: tFill, memBytes: W * 4, rounds: R, touch: touch });
    mem = null;
  });
}

onmessage = function (ev) {
  var m = ev.data;
  try {
    if (m.job === 'spec') spec(m);
    else if (m.job === 'stretch') stretch(m);
    else if (m.job === 'argon2id') argon2id(m);
  } catch (e) { postMessage({ id: m.id, error: String(e && e.message || e) }); }
};
