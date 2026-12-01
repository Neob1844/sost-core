/* SpectralKey — Powered by ConvergenceX. Page engine: studio (player, real spectral analysis, 2D/3D/wave/harmonics views),
 * cinematic layers, the isolated 11-step DEMO and the brute-force calculator.
 *
 * ISOLATION: nothing here touches a real wallet, a real key, the network or the SOST node. Every DEMO secret is generated with
 * crypto.getRandomValues, lives only in this tab's memory (never in storage) and is wiped on reset or when leaving.
 * REAL vs SIMULATED (shown on the page): the spectrogram, peaks and frequencies are real FFTs of the audio; PBKDF2, HKDF,
 * AES-256-GCM (WebCrypto) and Shamir 2-of-3 run for real; the memory-hard stretch runs for real but is a DEMO illustration of the
 * ConvergenceX principle, not ConvergenceX. The guardians and the hardware key are simulated inside this page.
 * The research codec (how a composition carries a backup) stays private: the DEMO composer is an illustration. */
(function (root) {
  'use strict';
  var U = root.SOSTU, V = U.v17p, $ = function (i) { return document.getElementById(i); };
  var RM = root.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var MOB = root.matchMedia && matchMedia('(max-width: 700px)').matches;
  var enc = new TextEncoder();
  function L(en, es) { return '<span lang="en">' + en + '</span><span lang="es">' + es + '</span>'; }
  function T(en, es) { return V.t(en, es); }
  function esc(x) { return V.esc(x); }
  function hx(b, n) { var s = ''; for (var i = 0; i < (n ? Math.min(n, b.length) : b.length); i++) s += ('0' + b[i].toString(16)).slice(-2); return s; }
  function rnd(n) { return crypto.getRandomValues(new Uint8Array(n)); }
  function cat() { var n = 0, i, a; for (i = 0; i < arguments.length; i++) n += arguments[i].length; var o = new Uint8Array(n), p = 0; for (i = 0; i < arguments.length; i++) { a = arguments[i]; o.set(a, p); p += a.length; } return o; }
  function wipe(b) { if (b && b.fill) b.fill(0); }
  function fmtT(s) { s = Math.max(0, s || 0); var m = Math.floor(s / 60), x = Math.floor(s % 60); return m + ':' + (x < 10 ? '0' : '') + x; }
  function fmtN(n, d) { return V.num(n, d); }
  var NOTES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  function note(hz) { if (!(hz > 0)) return { name: '—', cents: 0, midi: 0 }; var n = 69 + 12 * Math.log2(hz / 440), r = Math.round(n); return { name: NOTES[(r % 12 + 12) % 12] + (Math.floor(r / 12) - 1), cents: Math.round((n - r) * 100), midi: r }; }
  function mhz(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  var TOASTT = 0;
  function toast(msg, bad) { var t = $('skToast'); if (!t) { t = document.createElement('div'); t.id = 'skToast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.className = 'toast' + (bad ? ' bad' : ''); t.innerHTML = msg; t.hidden = false; clearTimeout(TOASTT); TOASTT = setTimeout(function () { t.hidden = true; }, 4200); }

  // canvases re-created by the DEMO render: a scene loop that ends when its canvas leaves the document (no leaked loops)
  function scene(cv, draw) { var c = cv.getContext('2d'), w = 0, h = 0, vis = true, t0 = performance.now();
    function size() { if (!cv.isConnected) return; var r = cv.getBoundingClientRect(), d = Math.min(root.devicePixelRatio || 1, 2); w = r.width; h = r.height; cv.width = Math.max(1, w * d); cv.height = Math.max(1, h * d); c.setTransform(d, 0, 0, d, 0, 0); }
    size(); if (w) draw(c, w, h, 0); addEventListener('resize', size, { passive: true }); var io = null; if ('IntersectionObserver' in root) { io = new IntersectionObserver(function (e) { vis = e[0].isIntersecting; }); io.observe(cv); }
    (function loop(n) { if (!cv.isConnected) { removeEventListener('resize', size); if (io) io.disconnect(); return; } if (vis && !document.hidden && w) draw(c, w, h, RM ? 4 : (n - t0) / 1000); requestAnimationFrame(loop); })(t0); }
  // ------------------------------------------------------------------ colour map (black → violet → magenta → amber → white)
  var LUT = (function () { var st = [[0, 2, 1, 6], [.2, 34, 8, 74], [.42, 120, 20, 160], [.6, 217, 50, 220], [.76, 255, 96, 120], [.9, 255, 196, 70], [1, 255, 250, 225]], o = new Uint8ClampedArray(256 * 3);
    for (var i = 0; i < 256; i++) { var v = i / 255, k = 0; while (k < st.length - 2 && v > st[k + 1][0]) k++; var a = st[k], b = st[k + 1], f = (v - a[0]) / (b[0] - a[0]);
      for (var c = 0; c < 3; c++) o[i * 3 + c] = a[c + 1] + (b[c + 1] - a[c + 1]) * f; } return o; })();
  function col(v, al) { var i = Math.max(0, Math.min(255, v * 255 | 0)) * 3; return 'rgba(' + LUT[i] + ',' + LUT[i + 1] + ',' + LUT[i + 2] + ',' + (al == null ? 1 : al) + ')'; }

  // ------------------------------------------------------------------ worker
  var WK = null, WID = 0, WCB = {};
  function worker() { if (!WK) { WK = new Worker('core/u-sk-worker.js?v=sk20261201b');
      WK.onmessage = function (e) { var m = e.data, cb = WCB[m.id]; if (!cb) return; if (m.error) { delete WCB[m.id]; cb.rej(new Error(m.error)); } else if (m.done) { delete WCB[m.id]; cb.res(m); } else if (cb.prog) cb.prog(m); };
      WK.onerror = function (e) { Object.keys(WCB).forEach(function (k) { WCB[k].rej(new Error('worker: ' + (e.message || 'failed'))); delete WCB[k]; }); }; }
    return WK; }
  function job(msg, prog, tr) { return new Promise(function (res, rej) { var id = ++WID; msg.id = id; WCB[id] = { res: res, rej: rej, prog: prog }; worker().postMessage(msg, tr || []); }); }

  // ------------------------------------------------------------------ audio
  var AC = null, OUT = null, AN = null, AEL = null, MEN = null, BSN = null, VOL = 0.8;
  function ac() { if (!AC) { var C = root.AudioContext || root.webkitAudioContext; AC = new C(); OUT = AC.createGain(); OUT.gain.value = VOL; AN = AC.createAnalyser(); AN.fftSize = 4096; AN.smoothingTimeConstant = 0.7; OUT.connect(AN); AN.connect(AC.destination); }
    if (AC.state === 'suspended') AC.resume(); return AC; }
  function decodeAt(ab, sr) { var C = root.OfflineAudioContext || root.webkitOfflineAudioContext, oc = new C(1, sr, sr);
    return new Promise(function (res, rej) { var p = oc.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej); }); }
  function mono(buf, maxSec) { var n = Math.min(buf.length, Math.floor((maxSec || 1e9) * buf.sampleRate)), o = new Float32Array(n), ch = buf.numberOfChannels;
    for (var c = 0; c < ch; c++) { var d = buf.getChannelData(c); for (var i = 0; i < n; i++) o[i] += d[i] / ch; } return o; }
  function half(x) { var o = new Float32Array(x.length >> 1); for (var i = 0; i < o.length; i++) o[i] = 0.5 * (x[2 * i] + x[2 * i + 1]); return o; }

  // P: the one player of the page (studio and DEMO share it)
  var P = { kind: null, title: '', buf: null, playing: false, startAt: 0, off: 0, dur: 0, segT: 0, track: null, src: '' };
  P.time = function () { if (P.kind === 'orig') return AEL ? AEL.currentTime : 0; return P.playing && AC ? AC.currentTime - P.startAt + P.off : P.off; };
  P.play = function () {
    if (!P.kind) return; ac();
    if (P.kind === 'orig') { if (!MEN) { MEN = AC.createMediaElementSource(AEL); MEN.connect(OUT); } AEL.play().catch(function () {}); P.playing = true; }
    else { if (BSN) try { BSN.onended = null; BSN.stop(); } catch (e) {} BSN = AC.createBufferSource(); BSN.buffer = P.buf; BSN.connect(OUT);
      if (P.off >= P.dur - 0.05) P.off = 0; P.startAt = AC.currentTime; BSN.start(0, P.off); P.playing = true;
      BSN.onended = function () { if (P.playing && P.time() >= P.dur - 0.1) { P.playing = false; P.off = 0; paintTransport(); } }; }
    paintTransport();
  };
  P.pause = function () { if (P.kind === 'orig') { if (AEL) AEL.pause(); } else if (BSN) { P.off = P.time(); try { BSN.onended = null; BSN.stop(); } catch (e) {} BSN = null; } P.playing = false; paintTransport(); };
  P.seek = function (t) { t = Math.max(0, Math.min(P.dur || 0, t)); if (P.kind === 'orig') { if (AEL) AEL.currentTime = t; } else { var was = P.playing; if (was) P.pause(); P.off = t; if (was) P.play(); } paintTransport(); };
  P.segment = function (t, len) { if (!P.kind) return; clearTimeout(P.segT); P.seek(t); if (!P.playing) P.play(); P.segT = setTimeout(function () { P.pause(); }, (len || 1.4) * 1000); };
  P.stop = function () { clearTimeout(P.segT); if (P.playing) P.pause(); };
  P.unload = function () { P.stop(); if (AEL) { AEL.removeAttribute('src'); AEL.load(); } P.kind = null; P.buf = null; P.dur = 0; P.off = 0; P.title = ''; P.track = null; paintTransport(); };

  // ------------------------------------------------------------------ composition state + analysis
  var A = null;        // analysis of the loaded composition: {samples, sr, frames, rows, db, gmax, peaks, grid, fp, start, env}
  var LOADSEQ = 0;
  function setBusy(msg) { var b = $('skBusy'); if (!b) return; b.hidden = !msg; if (msg) b.innerHTML = msg; var g = $('skGBusy'); if (g) { g.hidden = !msg; if (msg) g.innerHTML = msg; } }
  async function analyse(samples, sr, dur, seq) {
    var gStart = dur >= 60 ? 12 : 0, gSec = Math.min(32, Math.max(8, dur - gStart));
    var keep = samples.slice(0);
    setBusy(L('Computing the real spectrogram (FFT 2048) in your browser…', 'Calculando el espectrograma real (FFT 2048) en tu navegador…'));
    var r = await job({ job: 'spec', samples: samples, sr: sr, fft: 2048, hop: 512, rows: 128, fmin: 40, fmax: 10000, gridCols: 16, gridRows: 10, gridSec: gSec, gridStart: gStart, gridFmin: 60, gridFmax: 8000 },
      function (m) { if (seq === LOADSEQ) setBusy(L('Spectrogram ', 'Espectrograma ') + Math.round(m.progress * 100) + ' %'); }, [samples.buffer]);
    if (seq !== LOADSEQ) return null;
    var g = r.grid, mx = -1e9, i; for (i = 0; i < g.db.length; i++) mx = Math.max(mx, g.db[i]);
    var q = new Uint8Array(g.db.length); for (i = 0; i < q.length; i++) q[i] = Math.max(0, Math.min(15, Math.round((g.db[i] - mx) / 6) + 15));
    var fp = await sha(cat(enc.encode('SK-DEMO-COMP-v1|' + g.cols + 'x' + g.rows + '|'), q));
    // waveform envelope (min/max per 512 samples) for the static wave view
    var E = 512, en = Math.floor(keep.length / E), env = new Float32Array(en * 2);
    for (i = 0; i < en; i++) { var lo = 1, hi = -1; for (var k = 0; k < E; k++) { var v = keep[i * E + k]; if (v < lo) lo = v; if (v > hi) hi = v; } env[2 * i] = lo; env[2 * i + 1] = hi; }
    A = { sr: sr, dur: dur, span: keep.length / sr, frames: r.frames, rows: r.rows, db: r.db, gmax: r.gmax, peaks: r.peaks, peakDb: r.peakDb, hop: r.hop, grid: g, gmaxGrid: mx, fp: fp, env: env, envStep: E / sr, img: null };
    setBusy(''); buildImg(); onComposition(); return A;
  }
  function buildImg() { if (!A) return; var c = document.createElement('canvas'); c.width = A.frames; c.height = A.rows; var x = c.getContext('2d'), im = x.createImageData(A.frames, A.rows), lo = A.gmax - 78;
    for (var f = 0; f < A.frames; f++) for (var r = 0; r < A.rows; r++) { var v = (A.db[f * A.rows + r] - lo) / 78; v = v < 0 ? 0 : v > 1 ? 1 : v; v = Math.pow(v, 1.35); var li = (v * 255 | 0) * 3, p = ((A.rows - 1 - r) * A.frames + f) * 4;
      im.data[p] = LUT[li]; im.data[p + 1] = LUT[li + 1]; im.data[p + 2] = LUT[li + 2]; im.data[p + 3] = 255; }
    x.putImageData(im, 0, 0); A.img = c; }
  async function loadOriginal(t) {
    var seq = ++LOADSEQ; P.unload(); A = null; onComposition();
    var srcs = t.sources || [], pick = null, probe = document.createElement('audio');
    srcs.forEach(function (s) { if (!pick && probe.canPlayType(s.type)) pick = s; }); pick = pick || srcs[srcs.length - 1];
    var url = new URL(pick.src, new URL('audio/manifest.json', location.href)).href;
    if (!AEL) { AEL = new Audio(); AEL.preload = 'auto'; AEL.addEventListener('ended', function () { P.playing = false; paintTransport(); }); AEL.addEventListener('pause', function () { P.playing = false; paintTransport(); }); AEL.addEventListener('play', function () { P.playing = true; paintTransport(); }); AEL.addEventListener('loadedmetadata', function () { if (P.kind === 'orig') { P.dur = AEL.duration || P.dur; paintTransport(); } }); }
    AEL.src = url; P.kind = 'orig'; P.title = t.title; P.track = t.id; P.dur = t.duration_s || 0; P.src = T('SOST Originals', 'SOST Originals'); paintTransport(); paintTracks();
    setBusy(L('Downloading “', 'Descargando «') + esc(t.title) + L('” to analyse it…', '» para analizarla…'));
    try {
      var ab = await (await fetch(url, { cache: 'force-cache' })).arrayBuffer(); if (seq !== LOADSEQ) return;
      setBusy(L('Decoding the audio…', 'Decodificando el audio…'));
      var buf = await decodeAt(ab, 22050); if (seq !== LOADSEQ) return;
      var dur = buf.duration; P.dur = P.dur || dur;
      await analyse(mono(buf, Math.min(dur, 72)), 22050, dur, seq);
    } catch (e) { if (seq === LOADSEQ) { setBusy(''); toast(L('Could not load or decode this track: ', 'No se pudo cargar o decodificar esta pista: ') + esc(e.message || e), true); } }
  }
  async function loadLocal(file) {
    if (!file) return; if (file.size > 80e6) return toast(L('File too large for the browser demo (max 80 MB).', 'Archivo demasiado grande para la demo del navegador (máx. 80 MB).'), true);
    var seq = ++LOADSEQ; P.unload(); A = null; onComposition(); ac();
    setBusy(L('Reading your file locally (it never leaves this device)…', 'Leyendo tu archivo en local (nunca sale de este dispositivo)…'));
    try {
      var ab = await file.arrayBuffer(), ab2 = ab.slice(0);
      var play = await new Promise(function (res, rej) { var p = AC.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej); }); if (seq !== LOADSEQ) return;
      P.kind = 'buf'; P.buf = play; P.dur = play.duration; P.title = file.name.replace(/\.[^.]+$/, '').slice(0, 60); P.src = T('Your local file', 'Tu archivo local'); P.track = null; paintTransport(); paintTracks();
      var buf = await decodeAt(ab2, 22050); if (seq !== LOADSEQ) return;
      await analyse(mono(buf, Math.min(buf.duration, 72)), 22050, buf.duration, seq);
    } catch (e) { if (seq === LOADSEQ) { setBusy(''); P.unload(); toast(L('This file could not be decoded as audio by your browser.', 'Tu navegador no pudo decodificar este archivo como audio.'), true); } }
  }

  // ------------------------------------------------------------------ DEMO composer (illustration; NOT the research codec)
  var GEN = null;   // {seed, notes, key, mode, bpm}
  function prng(seed) { var s = new Uint32Array(seed.buffer.slice(seed.byteOffset, seed.byteOffset + 16)), a = s[0] | 1, b = s[1] | 2, c = s[2] | 4, d = s[3] | 8;
    return function () { var t = b << 9, r = a * 5; r = ((r << 7) | (r >>> 25)) * 9; c ^= a; d ^= b; b ^= c; a ^= d; c ^= t; d = (d << 11) | (d >>> 21); return (r >>> 0) / 4294967296; }; }
  var MODES = [['minor pentatonic', 'pentatónica menor', [0, 3, 5, 7, 10]], ['dorian', 'dórico', [0, 2, 3, 5, 7, 9, 10]], ['aeolian', 'eólico', [0, 2, 3, 5, 7, 8, 10]], ['lydian', 'lidio', [0, 2, 4, 6, 7, 9, 11]]];
  async function compose() {
    var seq = ++LOADSEQ; P.unload(); A = null; onComposition();
    var seed = rnd(32), R = prng(seed), root0 = 45 + Math.floor(R() * 8), M = MODES[Math.floor(R() * MODES.length)], sc = M[2], bpm = 84 + Math.floor(R() * 28);
    var beat = 60 / bpm, DUR = 32, SR = 44100, C = root.OfflineAudioContext || root.webkitOfflineAudioContext, oc = new C(2, SR * DUR, SR), notes = [];
    setBusy(L('Composing a private demo piece from 256 random bits…', 'Componiendo una pieza privada de demostración a partir de 256 bits aleatorios…'));
    var master = oc.createGain(); master.gain.value = 0.55;
    var conv = oc.createConvolver(), ir = oc.createBuffer(2, SR * 2.4, SR);
    for (var ch = 0; ch < 2; ch++) { var d = ir.getChannelData(ch); for (var i = 0; i < d.length; i++) d[i] = (R() * 2 - 1) * Math.pow(1 - i / d.length, 3.2); }
    conv.buffer = ir; var wet = oc.createGain(); wet.gain.value = 0.32; master.connect(oc.destination); master.connect(conv); conv.connect(wet); wet.connect(oc.destination);
    function deg(k) { var o = Math.floor(k / sc.length); return root0 + sc[((k % sc.length) + sc.length) % sc.length] + 12 * o; }
    function voice(type, m, t, len, g, cut, pan, tag) { if (t >= DUR) return; var o = oc.createOscillator(), ga = oc.createGain(), f = oc.createBiquadFilter(), p = oc.createStereoPanner ? oc.createStereoPanner() : null;
      o.type = type; o.frequency.value = mhz(m); f.type = 'lowpass'; f.frequency.value = cut || 6000; ga.gain.setValueAtTime(0, t); ga.gain.linearRampToValueAtTime(g, t + Math.min(0.04 + (tag === 'pad' ? 0.5 : 0), len * 0.4));
      ga.gain.exponentialRampToValueAtTime(0.0008, t + len); o.connect(f); f.connect(ga); if (p) { p.pan.value = pan || 0; ga.connect(p); p.connect(master); } else ga.connect(master); o.start(t); o.stop(t + len + 0.05);
      notes.push({ t: t, len: len, m: m, v: tag }); }
    var prog = [0, 3, 4, 2].map(function (x) { return (x + Math.floor(R() * 2)) % sc.length; }), bar = beat * 4, bars = Math.floor(DUR / bar);
    for (var b = 0; b < bars; b++) { var chd = prog[b % 4], t0 = b * bar;
      [0, 2, 4].forEach(function (k, j) { voice('sawtooth', deg(chd + k) - 12, t0, bar * 1.02, 0.045, 1400, j - 1, 'pad'); voice('sawtooth', deg(chd + k) - 12 + 0.07, t0, bar * 1.02, 0.03, 1200, 1 - j, 'pad'); });
      voice('sine', deg(chd) - 24, t0, bar * 0.95, 0.22, 400, 0, 'bass');
      for (var s = 0; s < 8; s++) voice('triangle', deg(chd + [0, 2, 4, 7][s % 4]) + 12, t0 + s * beat / 2, beat * 0.45, 0.06, 5000, s % 2 ? 0.5 : -0.5, 'arp');
      var mt = t0; while (mt < t0 + bar - 0.01) { var L2 = [0.5, 1, 1, 1.5, 2][Math.floor(R() * 5)] * beat; if (R() > 0.18) voice('sine', deg(chd + Math.floor(R() * 7)) + 24, mt, L2 * 0.95, 0.09, 8000, 0, 'lead'); mt += L2; } }
    try {
      var buf = await oc.startRendering(); if (seq !== LOADSEQ) return;
      GEN = { seed: seed, notes: notes.filter(function (n) { return n.v === 'lead' || n.v === 'bass'; }).sort(function (a, b) { return a.t - b.t; }), key: NOTES[root0 % 12], mode: M, bpm: bpm };
      ac(); P.kind = 'buf'; P.buf = buf; P.dur = buf.duration; P.title = T('Private demo composition', 'Composición privada de demostración') + ' · ' + GEN.key + ' ' + T(M[0], M[1]) + ' · ' + bpm + ' BPM'; P.src = T('Generated in your browser', 'Generada en tu navegador'); P.track = null;
      paintTransport(); paintTracks();
      await analyse(half(mono(buf)), 22050, buf.duration, seq);
    } catch (e) { if (seq === LOADSEQ) { setBusy(''); toast(L('The composer could not render audio in this browser.', 'El compositor no pudo generar audio en este navegador.'), true); } }
  }
  function wav(buf) { var ch = buf.numberOfChannels, n = buf.length, sr = buf.sampleRate, o = new DataView(new ArrayBuffer(44 + n * ch * 2)), p = 0;
    function s(x) { for (var i = 0; i < x.length; i++) o.setUint8(p++, x.charCodeAt(i)); } function u32(x) { o.setUint32(p, x, true); p += 4; } function u16(x) { o.setUint16(p, x, true); p += 2; }
    s('RIFF'); u32(36 + n * ch * 2); s('WAVEfmt '); u32(16); u16(1); u16(ch); u32(sr); u32(sr * ch * 2); u16(ch * 2); u16(16); s('data'); u32(n * ch * 2);
    var cs = []; for (var c = 0; c < ch; c++) cs.push(buf.getChannelData(c));
    for (var i = 0; i < n; i++) for (c = 0; c < ch; c++) { var v = Math.max(-1, Math.min(1, cs[c][i])); o.setInt16(p, v < 0 ? v * 0x8000 : v * 0x7fff, true); p += 2; }
    return new Blob([o.buffer], { type: 'audio/wav' }); }

  // ------------------------------------------------------------------ crypto (WebCrypto standard primitives only)
  function sha(b) { return crypto.subtle.digest('SHA-256', b).then(function (d) { return new Uint8Array(d); }); }
  async function pbkdf2(pw, salt, it) { var k = await crypto.subtle.importKey('raw', pw, 'PBKDF2', false, ['deriveBits']); return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt, iterations: it }, k, 256)); }
  async function hkdf(ikm, salt, info) { var k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveKey']); return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: salt, info: enc.encode(info) }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
  async function aesKey(raw) { return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']); }
  // Shamir secret sharing over GF(256) (AES polynomial 0x11b), threshold 2 of 3
  var GEXP = new Uint8Array(512), GLOG = new Uint8Array(256);
  (function () { var x = 1; for (var i = 0; i < 255; i++) { GEXP[i] = x; GLOG[x] = i; x ^= (x << 1) ^ ((x & 0x80) ? 0x11b : 0); x &= 255; } for (i = 255; i < 512; i++) GEXP[i] = GEXP[i - 255]; })();
  function gmul(a, b) { return a && b ? GEXP[GLOG[a] + GLOG[b]] : 0; }
  function gdiv(a, b) { return a ? GEXP[(GLOG[a] + 255 - GLOG[b]) % 255] : 0; }
  function split2of3(s) { var a1 = rnd(s.length), sh = [1, 2, 3].map(function (x) { var y = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) y[i] = s[i] ^ gmul(a1[i], x); return { x: x, y: y }; }); wipe(a1); return sh; }
  function combine(p, q) { var o = new Uint8Array(p.y.length), lp = gdiv(q.x, p.x ^ q.x), lq = gdiv(p.x, p.x ^ q.x); for (var i = 0; i < o.length; i++) o[i] = gmul(p.y[i], lp) ^ gmul(q.y[i], lq); return o; }

  // ------------------------------------------------------------------ DEMO state (memory only)
  var ITER = 600000, MEMW = MOB ? (4 << 20) : (8 << 20), ROUNDS = 1 << 22;
  var D;
  function demoNew() { return { step: 1, done: {}, sel: [], selU: [], cheat: null, cred: null, wallet: null, K: null, runs: [], lost: false, words: null, saved: false, hwWant: true, msg: null, attack: {}, last: null, view: '2d' }; }
  function demoWipe() { if (!D) return; if (D.cred) { wipe(D.cred.salt); wipe(D.cred.G); wipe(D.cred.hk); (D.cred.shares || []).forEach(function (s) { wipe(s.y); }); } if (D.wallet) { wipe(D.wallet.seed); } D.K = null; }
  D = demoNew();
  // exactly 256 distinct words: 12 words = 96 bits
  var WORDS = ('amber anchor apple arch arrow atlas aurora autumn badge bamboo banner basil beacon bell berry birch blade bloom bolt bramble breeze brick bridge bronze brook cabin cactus camel candle canyon carbon cargo castle cedar chalk channel cherry cinder citrus cliff clover cobalt comet copper coral cosmos cotton crane crater crystal current cypress dawn delta desert dew diamond dune eagle echo eclipse ember emerald engine falcon feather fern ferry fiber field flame flint forest fossil fountain fox frost galaxy garden garnet gate geyser glacier glade globe gold granite grape gravel grove gulf harbor harvest hazel heron hill honey horizon hornet iris island ivory jade jasmine jungle kelp kernel kettle kite lagoon lake lantern lava leaf lemon lilac lily lime linen lotus lunar magnet maple marble marsh meadow mercury mesa meteor mint mirror mist moon moss mountain nebula needle nickel north nova oak oasis ocean olive onyx opal orbit orchid otter oyster palm panther paper pearl pebble pepper petal pine planet plaza plume polar pond poplar prairie prism pulse quartz quill rain raven reef ridge river robin rocket rose ruby saffron sage salmon sand sapphire satin shadow shell sierra silk silver sky slate snow solar spark sphere spice spiral spring spruce star steel stone storm stream summit sun swan tango thistle thunder tide tiger timber topaz torch tulip tundra valley velvet violet vortex walnut wave willow wind winter wolf zenith zephyr acorn alpine apex arctic aspen azure basalt beetle bison canopy cascade cello cinnamon cloud compass cosmic dolphin dragon drift dusk fable fjord flora gazelle glow harp jewel').split(' ');
  if (WORDS.length !== 256) throw new Error('SpectralKey DEMO: word list must have 256 entries');

  // ------------------------------------------------------------------ studio views
  var VIEW = '2d', ROT = { y: -0.6, x: 0.42, auto: true, drag: null }, LIVE = { ring: [], frame: null, td: null };
  function liveFrames() { if (!AN || !P.playing) return null; var n = AN.frequencyBinCount; if (!LIVE.frame || LIVE.frame.length !== n) { LIVE.frame = new Float32Array(n); LIVE.td = new Float32Array(AN.fftSize); }
    AN.getFloatFrequencyData(LIVE.frame); AN.getFloatTimeDomainData(LIVE.td); return LIVE.frame; }
  function logRows(fr, rows, sr) { var o = new Float32Array(rows), binHz = sr / 2 / fr.length; for (var r = 0; r < rows; r++) { var a = Math.floor(40 * Math.pow(250, r / rows) / binHz), b = Math.max(a + 1, Math.floor(40 * Math.pow(250, (r + 1) / rows) / binHz)), m = -200;
      for (var k = a; k < b && k < fr.length; k++) if (fr[k] > m) m = fr[k]; o[r] = Math.max(0, Math.min(1, (m + 100) / 75)); } return o; }
  function frameAt(t) { if (!A) return -1; var f = Math.round(t * A.sr / A.hop); return f >= 0 && f < A.frames ? f : -1; }
  function yOfHz(hz, h, fmin, fmax) { return h - (Math.log(hz / fmin) / Math.log(fmax / fmin)) * h; }
  function draw2d(c, w, h) {
    c.fillStyle = '#020104'; c.fillRect(0, 0, w, h);
    if (!A || !A.img) return placeholder(c, w, h);
    var padL = 44, padB = 22, W2 = w - padL - 6, H2 = h - padB - 6;
    c.imageSmoothingEnabled = true; c.drawImage(A.img, padL, 6, W2, H2);
    c.font = '600 10px ui-monospace,monospace'; c.fillStyle = '#ffffff88'; c.strokeStyle = '#ffffff14'; c.lineWidth = 1;
    [100, 250, 500, 1000, 2000, 4000, 8000].forEach(function (f) { var y = 6 + yOfHz(f, H2, 40, 10000); c.beginPath(); c.moveTo(padL, y); c.lineTo(w - 6, y); c.stroke(); c.fillText(f >= 1000 ? f / 1000 + 'k' : String(f), 6, y + 3); });
    c.fillText('Hz', 6, 14);
    for (var s = 0; s <= A.span; s += A.span > 40 ? 10 : 5) { var x = padL + s / A.span * W2; c.fillText(s + 's', x - 6, h - 6); }
    var g = A.grid, gx0 = padL + g.start / A.span * W2, gx1 = padL + (g.start + g.sec) / A.span * W2, gy0 = 6 + yOfHz(g.fmax, H2, 40, 10000), gy1 = 6 + yOfHz(g.fmin, H2, 40, 10000);
    c.setLineDash([5, 5]); c.strokeStyle = '#22d3eeaa'; c.strokeRect(gx0, gy0, gx1 - gx0, gy1 - gy0); c.setLineDash([]); c.fillStyle = '#67e8f9'; c.fillText(T('DEMO credential window', 'Ventana de credencial DEMO'), gx0 + 4, gy0 + 12);
    var t = P.time(); if (t <= A.span) { var px = padL + t / A.span * W2; c.strokeStyle = '#fff'; c.shadowColor = '#f0abfc'; c.shadowBlur = 12; c.beginPath(); c.moveTo(px, 6); c.lineTo(px, 6 + H2); c.stroke(); c.shadowBlur = 0; }
    if (HOV2) { c.fillStyle = '#000c'; c.fillRect(HOV2.x + 10, HOV2.y - 30, 170, 34); c.fillStyle = '#fff'; c.fillText(HOV2.t.toFixed(2) + ' s · ' + Math.round(HOV2.hz) + ' Hz · ' + note(HOV2.hz).name, HOV2.x + 16, HOV2.y - 10); }
  }
  var HOV2 = null;
  function placeholder(c, w, h, t) { c.fillStyle = '#ffffff66'; c.font = '600 13px ui-monospace,monospace'; c.textAlign = 'center';
    c.fillText(T('Choose a SOST Original, load a local file or compose a private piece', 'Elige un SOST Original, carga un archivo local o compón una pieza privada'), w / 2, h / 2); c.textAlign = 'left'; }
  function proj(x, y, z, w, h) { var cy = Math.cos(ROT.y), sy = Math.sin(ROT.y), cx = Math.cos(ROT.x), sx = Math.sin(ROT.x);
    var x1 = x * cy - z * sy, z1 = x * sy + z * cy, y1 = y * cx + z1 * sx, z2 = -y * sx + z1 * cx, d = 5 / (5 + z2), s = Math.min(w * 0.33, h * 0.62);
    return [w / 2 + x1 * d * s, h * 0.64 - y1 * d * s, z2, d]; }
  function draw3d(c, w, h, t) {
    c.fillStyle = '#020104'; c.fillRect(0, 0, w, h);
    if (ROT.auto && !ROT.drag && !RM) ROT.y = -0.62 + 0.38 * Math.sin(t * 0.25);
    var rows = 56, M = [], live = liveFrames(), label;
    if (live) { LIVE.ring.push(logRows(live, rows, AC.sampleRate)); if (LIVE.ring.length > 64) LIVE.ring.shift(); M = LIVE.ring; label = T('LIVE · real-time FFT of what you hear', 'EN VIVO · FFT en tiempo real de lo que oyes'); }
    else if (A) { var g = A.grid, F = 64; label = T('Credential window · real FFT', 'Ventana de credencial · FFT real');
      for (var i = 0; i < F; i++) { var f = frameAt(g.start + g.sec * i / F); var row = new Float32Array(rows); if (f >= 0) for (var r = 0; r < rows; r++) { var rr = Math.floor(r / rows * A.rows); row[r] = Math.max(0, Math.min(1, (A.db[f * A.rows + rr] - A.gmax + 70) / 70)); } M.push(row); } }
    else { label = T('PROCEDURAL preview · load a composition for real data', 'Vista PROCEDURAL · carga una composición para ver datos reales');
      for (i = 0; i < 48; i++) { row = new Float32Array(rows); for (r = 0; r < rows; r++) row[r] = Math.max(0, 0.5 + 0.5 * Math.sin(r * 0.3 + i * 0.2 + t) * Math.cos(r * 0.07 - t * 0.6)) * Math.exp(-r / 40); M.push(row); } }
    var n = M.length; if (!n) return;
    // floor grid
    c.strokeStyle = '#ffffff10'; c.lineWidth = 1;
    for (var k = 0; k <= 8; k++) { var a = proj(-1 + k / 4, 0, -1, w, h), b = proj(-1 + k / 4, 0, 1, w, h); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); a = proj(-1, 0, -1 + k / 4, w, h); b = proj(1, 0, -1 + k / 4, w, h); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); }
    var order = []; for (i = 0; i < n; i++) { var zc = proj(0, 0, -1 + 2 * i / Math.max(1, n - 1), w, h)[2]; order.push([zc, i]); } order.sort(function (p, q) { return q[0] - p[0]; });
    order.forEach(function (o) { var i = o[1], z = -1 + 2 * i / Math.max(1, n - 1), row = M[i], pts = [], mx = 0;
      for (var r = 0; r < rows; r++) { var v = row[r]; if (v > mx) mx = v; pts.push(proj(-1 + 2 * r / (rows - 1), v * 0.6, z, w, h)); }
      var base0 = proj(-1, 0, z, w, h), base1 = proj(1, 0, z, w, h), fresh = i === n - 1;
      c.beginPath(); c.moveTo(base0[0], base0[1]); pts.forEach(function (p) { c.lineTo(p[0], p[1]); }); c.lineTo(base1[0], base1[1]); c.closePath();
      c.fillStyle = 'rgba(8,3,14,' + (0.55 + 0.4 * (i / n)) + ')'; c.fill();
      c.beginPath(); pts.forEach(function (p, j) { j ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]); });
      c.strokeStyle = col(0.35 + 0.65 * mx, 0.35 + 0.65 * (i / n)); c.lineWidth = fresh ? 2.4 : 1.2; if (fresh) { c.shadowColor = '#f0abfc'; c.shadowBlur = 16; } c.stroke(); c.shadowBlur = 0; });
    // spectral trajectory of the DEMO selection (luminous path)
    var path = (D.step >= 8 ? D.selU : D.sel); if (A && !live && path.length) trajectory(c, w, h, t, path, rows);
    c.font = '600 11px ui-monospace,monospace'; c.fillStyle = '#ffffff88'; c.fillText(label, 12, h - 12);
    c.fillText(T('frequency →', 'frecuencia →'), w - 110, h - 12);
  }
  function cellXYZ(cell) { var g = A.grid; return [-1 + 2 * (cell.r + 0.5) / g.rows, 0.25 + 0.6 * cellLvl(cell), -1 + 2 * (cell.c + 0.5) / g.cols]; }
  function cellLvl(cell) { var g = A.grid, v = g.db[cell.c * g.rows + cell.r]; return Math.max(0, Math.min(1, (v - A.gmaxGrid + 48) / 48)); }
  function trajectory(c, w, h, t, path, rows) {
    var P3 = path.map(function (p) { var q = cellXYZ(p); return proj(q[0], q[1], q[2], w, h); });
    c.lineWidth = 3; c.strokeStyle = '#67e8f9'; c.shadowColor = '#22d3ee'; c.shadowBlur = 18; c.beginPath();
    P3.forEach(function (p, i) { if (!i) c.moveTo(p[0], p[1]); else { var a = P3[i - 1], mx = (a[0] + p[0]) / 2, my = Math.min(a[1], p[1]) - 30; c.quadraticCurveTo(mx, my, p[0], p[1]); } }); c.stroke();
    if (P3.length > 1 && !RM) { var u = (t * 0.35) % 1, seg = Math.min(P3.length - 2, Math.floor(u * (P3.length - 1))), f = u * (P3.length - 1) - seg, a = P3[seg], b = P3[seg + 1], mx = (a[0] + b[0]) / 2, my = Math.min(a[1], b[1]) - 30;
      var x = (1 - f) * (1 - f) * a[0] + 2 * (1 - f) * f * mx + f * f * b[0], y = (1 - f) * (1 - f) * a[1] + 2 * (1 - f) * f * my + f * f * b[1];
      c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, 5, 0, 7); c.fill(); }
    P3.forEach(function (p, i) { c.fillStyle = '#f0abfc'; c.beginPath(); c.arc(p[0], p[1], 7 * p[3] + 2, 0, 7); c.fill(); c.shadowBlur = 0; c.fillStyle = '#05030a'; c.font = '700 10px ui-monospace,monospace'; c.textAlign = 'center'; c.fillText(String(i + 1), p[0], p[1] + 3.5); c.textAlign = 'left'; c.shadowBlur = 18; });
    c.shadowBlur = 0;
  }
  function drawWave(c, w, h, t) {
    c.fillStyle = '#020104'; c.fillRect(0, 0, w, h);
    var live = liveFrames(), mid = h * 0.3;
    if (live) {
      var td = LIVE.td, n = td.length; c.lineWidth = 2; c.strokeStyle = '#67e8f9'; c.shadowColor = '#22d3ee'; c.shadowBlur = 14; c.beginPath();
      for (var i = 0; i < n; i += 4) { var x = i / n * w, y = mid + td[i] * h * 0.24; i ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); c.shadowBlur = 0;
      var rws = logRows(live, 96, AC.sampleRate), cx = w / 2, cy = h * 0.72, R0 = Math.min(w, h) * 0.13;
      for (i = 0; i < 96; i++) { var a = i / 96 * Math.PI * 2 - Math.PI / 2, v = rws[i], L1 = R0 + v * R0 * 1.4; c.strokeStyle = col(0.3 + 0.7 * v); c.lineWidth = 3; c.beginPath(); c.moveTo(cx + Math.cos(a) * R0, cy + Math.sin(a) * R0); c.lineTo(cx + Math.cos(a) * L1, cy + Math.sin(a) * L1); c.stroke(); }
      var bw = w / 96; for (i = 0; i < 96; i++) { var bh = rws[i] * h * 0.22; c.fillStyle = col(0.25 + 0.75 * rws[i], 0.5); c.fillRect(i * bw, h - bh, bw - 1, bh); }
      c.fillStyle = '#ffffff88'; c.font = '600 11px ui-monospace,monospace'; c.fillText(T('LIVE oscilloscope · radial spectrum · real-time FFT', 'Osciloscopio EN VIVO · espectro radial · FFT en tiempo real'), 12, h - 12);
    } else if (A) {
      var e = A.env, m = e.length / 2, cur = P.time();
      for (i = 0; i < w; i++) { var k = Math.floor(i / w * m), lo = e[2 * k], hi = e[2 * k + 1], tt = k * A.envStep; c.fillStyle = tt <= cur ? '#f0abfc' : '#8b5cf6aa'; c.fillRect(i, h / 2 - hi * h * 0.42, 1, Math.max(1, (hi - lo) * h * 0.42)); }
      c.fillStyle = '#ffffff88'; c.font = '600 11px ui-monospace,monospace'; c.fillText(T('Waveform of the analysed window (real samples) · press play for the live oscilloscope', 'Forma de onda de la ventana analizada (muestras reales) · pulsa reproducir para el osciloscopio en vivo'), 12, h - 12);
    } else placeholder(c, w, h);
  }
  function peaksLive() { var fr = LIVE.frame, sr = AC.sampleRate, binHz = sr / 2 / fr.length, top = [];
    for (var i = Math.ceil(60 / binHz); i < fr.length - 1 && i * binHz < 8000; i++) if (fr[i] > fr[i - 1] && fr[i] >= fr[i + 1] && fr[i] > -80) { top.push([i, fr[i]]); }
    top.sort(function (a, b) { return b[1] - a[1]; }); return top.slice(0, 5).map(function (p) { var i = p[0], a = fr[i - 1], b = fr[i], g = fr[i + 1], d = a - 2 * b + g, o = d ? 0.5 * (a - g) / d : 0; return [(i + o) * binHz, b]; }); }
  function drawHarm(c, w, h) {
    c.fillStyle = '#020104'; c.fillRect(0, 0, w, h);
    var pk = null, src; if (liveFrames()) { pk = peaksLive(); src = T('LIVE peaks · real-time FFT', 'Picos EN VIVO · FFT en tiempo real'); }
    else if (A) { var f = frameAt(Math.min(P.time(), A.span - 0.05)); if (f < 0) f = frameAt(A.grid.start + 1); pk = []; for (var i = 0; i < 5; i++) if (A.peaks[f * 5 + i] > 0) pk.push([A.peaks[f * 5 + i], A.peakDb[f * 5 + i]]); src = T('Peaks at the playhead · real FFT with parabolic interpolation', 'Picos en el cursor · FFT real con interpolación parabólica'); }
    if (!pk) return placeholder(c, w, h);
    var fmin = 50, fmax = 8000, X = function (hz) { return 20 + Math.log(hz / fmin) / Math.log(fmax / fmin) * (w - 40); }, base = h - 70;
    // keyboard strip
    for (var m = 31; m <= 108; m++) { var x0 = X(mhz(m - 0.5)), x1 = X(mhz(m + 0.5)), blk = [1, 3, 6, 8, 10].indexOf(m % 12) >= 0; c.fillStyle = blk ? '#1a1024' : '#d8d0e8'; c.fillRect(x0, base + 8, Math.max(1, x1 - x0 - 0.5), blk ? 16 : 26); }
    c.font = '600 10px ui-monospace,monospace'; c.fillStyle = '#ffffff77'; [100, 200, 440, 1000, 2000, 4000].forEach(function (hz) { c.fillText(hz + ' Hz', X(hz) - 12, h - 8); });
    if (!pk.length) return;
    var lowest = pk.slice().sort(function (a, b) { return a[0] - b[0]; })[0][0], top = pk[0][1];
    for (var k = 2; k <= 12; k++) { var hx2 = lowest * k; if (hx2 > fmax) break; c.strokeStyle = '#22d3ee33'; c.setLineDash([3, 4]); c.beginPath(); c.moveTo(X(hx2), 30); c.lineTo(X(hx2), base); c.stroke(); c.setLineDash([]); c.fillStyle = '#67e8f966'; c.fillText(k + '×', X(hx2) - 6, 24); }
    pk.forEach(function (p, j) { var x = X(p[0]), v = Math.max(0.1, Math.min(1, 1 + (p[1] - top) / 40)), y = base - v * (base - 50), n = note(p[0]), harm = Math.abs(p[0] / lowest - Math.round(p[0] / lowest)) < 0.03;
      c.strokeStyle = col(0.4 + 0.6 * v); c.lineWidth = 4; c.shadowColor = harm ? '#22d3ee' : '#d946ef'; c.shadowBlur = 18; c.beginPath(); c.moveTo(x, base); c.lineTo(x, y); c.stroke(); c.shadowBlur = 0;
      c.fillStyle = '#fff'; c.font = '700 12px ui-monospace,monospace'; c.fillText(n.name, x + 6, y + 4); c.font = '500 10px ui-monospace,monospace'; c.fillStyle = '#cbd5e1'; c.fillText(p[0].toFixed(1) + ' Hz ' + (n.cents >= 0 ? '+' : '') + n.cents + '¢', x + 6, y + 18); });
    c.fillStyle = '#ffffff88'; c.font = '600 11px ui-monospace,monospace'; c.fillText(src + ' · ' + T('dashed: harmonic series of the lowest peak', 'discontinuas: serie armónica del pico más grave'), 12, 14);
  }
  function viewLoop() { var cv = $('skView'); if (!cv) return; var c = cv.getContext('2d'), w = 0, h = 0, vis = true;
    function size() { var r = cv.getBoundingClientRect(), d = Math.min(root.devicePixelRatio || 1, 2); w = r.width; h = r.height; cv.width = Math.max(1, w * d); cv.height = Math.max(1, h * d); c.setTransform(d, 0, 0, d, 0, 0); }
    size(); addEventListener('resize', size, { passive: true }); if ('IntersectionObserver' in root) new IntersectionObserver(function (e) { vis = e[0].isIntersecting; }).observe(cv);
    var t0 = performance.now();
    (function loop(n) { if (vis && !document.hidden) { var t = (n - t0) / 1000; if (VIEW === '2d') draw2d(c, w, h); else if (VIEW === '3d') draw3d(c, w, h, t); else if (VIEW === 'wave') drawWave(c, w, h, t); else drawHarm(c, w, h); paintSeek(); }
      requestAnimationFrame(loop); })(t0);
    // interactions: 2D click = seek, hover = readout; 3D drag = rotate
    function rel(e) { var r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    cv.addEventListener('pointerdown', function (e) { var p = rel(e); if (VIEW === '3d') { ROT.drag = { x: p.x, y: p.y, ry: ROT.y, rx: ROT.x }; ROT.auto = false; cv.setPointerCapture(e.pointerId); return; }
      if (VIEW === '2d' && A && P.kind) { var padL = 44, W2 = w - padL - 6, tt = (p.x - padL) / W2 * A.span; if (tt >= 0 && tt <= A.span) { P.seek(tt); if (!P.playing) P.play(); } } });
    cv.addEventListener('pointermove', function (e) { var p = rel(e); if (ROT.drag) { ROT.y = ROT.drag.ry + (p.x - ROT.drag.x) * 0.01; ROT.x = Math.max(0.05, Math.min(1.2, ROT.drag.rx + (p.y - ROT.drag.y) * 0.006)); return; }
      if (VIEW === '2d' && A) { var padL = 44, W2 = w - padL - 6, H2 = h - 28, tt = (p.x - padL) / W2 * A.span, fr = 40 * Math.pow(10000 / 40, 1 - (p.y - 6) / H2); HOV2 = tt >= 0 && tt <= A.span && fr > 40 && fr < 10000 ? { x: Math.min(p.x, w - 190), y: Math.max(40, p.y), t: tt, hz: fr } : null; } });
    cv.addEventListener('pointerup', function () { ROT.drag = null; }); cv.addEventListener('pointerleave', function () { HOV2 = null; });
  }

  // ------------------------------------------------------------------ transport + track list
  function paintTransport() {
    var pb = $('skPlay'); if (!pb) return; pb.disabled = !P.kind;
    pb.innerHTML = P.playing ? '<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>';
    pb.setAttribute('aria-label', P.playing ? T('Pause', 'Pausa') : T('Play', 'Reproducir'));
    var ti = $('skNow'); if (ti) ti.innerHTML = P.kind ? '<b>' + esc(P.title) + '</b><br><span class="dim">' + esc(P.src) + '</span>' : L('Nothing loaded yet', 'Aún no hay nada cargado');
    var dl = $('skWav'); if (dl) dl.hidden = !(P.kind === 'buf' && GEN && P.buf);
  }
  function paintSeek() { var d = P.dur || 0, t = P.time(), f = $('skFill'), k = $('skKnob'), tm = $('skTime'); if (!f) return; var p = d ? Math.min(1, t / d) : 0; f.style.width = p * 100 + '%'; k.style.left = p * 100 + '%'; tm.textContent = fmtT(t) + ' / ' + fmtT(d);
    if (P.kind === 'orig' && AEL && P.playing !== !AEL.paused) { P.playing = !AEL.paused; paintTransport(); } }
  var TRACKS = [];
  function paintTracks() { var box = $('skTracks'); if (!box) return;
    box.innerHTML = TRACKS.map(function (t, i) { var m = /·\s*([^·]+?),\s*(\d+)\s*BPM,\s*([^·]+)$/.exec(t.credit_short || '') || []; return '<button type="button" class="tbtn" data-a="orig" data-v="' + i + '" aria-pressed="' + (P.track === t.id) + '"><i>' + String(i + 1).padStart(2, '0') + '</i><span><b>' + esc(t.title) + '</b><span>' + esc([m[1], m[2] ? m[2] + ' BPM' : '', m[3], t.duration].filter(Boolean).join(' · ')) + '</span></span></button>'; }).join('') ||
      '<p class="dim">' + L('The SOST Originals list could not be loaded.', 'No se pudo cargar la lista de SOST Originals.') + '</p>'; }
  function loadManifest() { return fetch('audio/manifest.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (m) { TRACKS = (m.tracks || []).filter(function (t) { return t.style === 'sost'; }); paintTracks(); }).catch(function () { paintTracks(); }); }

  // ------------------------------------------------------------------ cinematic layers (sticky stage)
  var CINE = { k: 'rand', t0: 0, prev: 'rand' };
  function cineDraw(c, w, h, t) {
    c.fillStyle = 'rgba(2,1,4,.32)'; c.fillRect(0, 0, w, h);
    if (CINE.reset) { CINE.t0 = t; CINE.reset = false; }
    var k = CINE.k, s = Math.min(w, h), cx = w / 2, cy = h / 2, u = Math.min(1, (t - CINE.t0) / 0.9), i, j;
    if (k === 'rand') { var n = 16, cs = s * 0.5 / n; for (i = 0; i < n; i++) for (j = 0; j < n; j++) { var on = ((Math.sin(i * 12.9898 + j * 78.233 + Math.floor(t * 3)) * 43758.5453) % 1 + 1) % 1 > 0.5; c.fillStyle = on ? 'rgba(240,171,252,' + (0.25 + 0.75 * u) + ')' : 'rgba(34,211,238,.08)'; c.fillRect(cx - n * cs / 2 + i * cs + 1, cy - n * cs / 2 + j * cs + 1, cs - 2, cs - 2); }
      cap(c, w, h, '256 bits · crypto.getRandomValues'); }
    else if (k === 'music') { for (j = 0; j < 5; j++) { c.beginPath(); for (i = 0; i <= w; i += 4) { var y = cy + Math.sin(i * (0.01 + j * 0.004) + t * (1 + j * 0.3)) * (s * 0.12) * Math.sin(i / w * Math.PI) * u; i ? c.lineTo(i, y + (j - 2) * 14) : c.moveTo(i, y + (j - 2) * 14); }
        c.strokeStyle = col(0.45 + j * 0.12, 0.7); c.lineWidth = 2; c.stroke(); } cap(c, w, h, T('a private composition', 'una composición privada')); }
    else if (k === 'select') { var C2 = 16, R2 = 10, gw = s * 0.85, gh = gw * 0.6, x0 = cx - gw / 2, y0 = cy - gh / 2; c.strokeStyle = '#ffffff12';
      for (i = 0; i <= C2; i++) { c.beginPath(); c.moveTo(x0 + i * gw / C2, y0); c.lineTo(x0 + i * gw / C2, y0 + gh); c.stroke(); } for (j = 0; j <= R2; j++) { c.beginPath(); c.moveTo(x0, y0 + j * gh / R2); c.lineTo(x0 + gw, y0 + j * gh / R2); c.stroke(); }
      var pts = [[2, 6], [5, 3], [7, 7], [10, 2], [12, 5], [14, 8]], m = Math.max(1, Math.floor(u * pts.length * (0.6 + 0.4 * ((t * 0.3) % 1))));
      c.strokeStyle = '#67e8f9'; c.lineWidth = 3; c.shadowColor = '#22d3ee'; c.shadowBlur = 16; c.beginPath(); pts.slice(0, m).forEach(function (p, q) { var x = x0 + (p[0] + 0.5) * gw / C2, y = y0 + (p[1] + 0.5) * gh / R2; q ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke();
      pts.slice(0, m).forEach(function (p) { c.fillStyle = '#f0abfc'; c.beginPath(); c.arc(x0 + (p[0] + 0.5) * gw / C2, y0 + (p[1] + 0.5) * gh / R2, 6, 0, 7); c.fill(); }); c.shadowBlur = 0; cap(c, w, h, T('ordered points on the spectrogram', 'puntos ordenados en el espectrograma')); }
    else if (k === 'cx') { var MC = 32, MR = 16, cw = w * 0.86 / MC, ch2 = h * 0.6 / MR, ox = w * 0.07, oy = h * 0.18, steps = Math.floor(t * 12);
      for (i = 0; i < MC; i++) for (j = 0; j < MR; j++) { c.fillStyle = 'rgba(139,92,246,' + (0.06 + 0.1 * ((i * 7 + j * 13) % 5) / 5) + ')'; c.fillRect(ox + i * cw + 1, oy + j * ch2 + 1, cw - 2, ch2 - 2); }
      var a = 7; c.lineWidth = 1.5; for (i = 0; i < 26; i++) { var b = (a * 1103515245 + 12345 + steps * 7919 + i * 31) % (MC * MR); var ax = ox + (a % MC + 0.5) * cw, ay = oy + (Math.floor(a / MC) + 0.5) * ch2, bx = ox + (b % MC + 0.5) * cw, by = oy + (Math.floor(b / MC) + 0.5) * ch2;
        c.strokeStyle = 'rgba(34,211,238,' + (0.1 + 0.9 * i / 26) + ')'; c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke(); c.fillStyle = 'rgba(240,171,252,' + (0.3 + 0.7 * i / 26) + ')'; c.fillRect(ox + (b % MC) * cw + 1, oy + Math.floor(b / MC) * ch2 + 1, cw - 2, ch2 - 2); a = b; }
      cap(c, w, h, T('memory + strictly sequential rounds', 'memoria + rondas estrictamente secuenciales')); }
    else if (k === 'guard') { var r = s * 0.3, G = [0, 1, 2].map(function (q) { var a2 = -Math.PI / 2 + q * Math.PI * 2 / 3; return [cx + Math.cos(a2) * r, cy + Math.sin(a2) * r]; });
      c.strokeStyle = '#ffffff22'; c.beginPath(); c.arc(cx, cy, r, 0, 7); c.stroke();
      G.forEach(function (g, q) { var ph = (t * 0.6 + q / 3) % 1, act = q < 2; c.fillStyle = act ? '#34d399' : '#64748b'; c.shadowColor = '#34d399'; c.shadowBlur = act ? 20 : 0; c.beginPath(); c.arc(g[0], g[1], 14, 0, 7); c.fill(); c.shadowBlur = 0;
        if (act) { c.fillStyle = '#a7f3d0'; c.beginPath(); c.arc(g[0] + (cx - g[0]) * ph, g[1] + (cy - g[1]) * ph, 4, 0, 7); c.fill(); } });
      c.fillStyle = '#fff'; c.beginPath(); c.arc(cx, cy, 10 + 3 * Math.sin(t * 3), 0, 7); c.fill(); cap(c, w, h, T('any 2 of 3 guardians · one alone learns nothing', '2 de 3 guardianes · uno solo no aprende nada')); }
    else if (k === 'hw') { var bw2 = s * 0.36; c.strokeStyle = '#fbbf24'; c.lineWidth = 2; c.shadowColor = '#fbbf24'; c.shadowBlur = 20 * (0.5 + 0.5 * Math.sin(t * 2)); c.strokeRect(cx - bw2 / 2, cy - bw2 / 2, bw2, bw2); c.shadowBlur = 0;
      for (i = 0; i < 6; i++) { var p2 = cx - bw2 / 2 + (i + 0.5) * bw2 / 6; [[p2, cy - bw2 / 2, p2, cy - bw2 / 2 - 22], [p2, cy + bw2 / 2, p2, cy + bw2 / 2 + 22], [cx - bw2 / 2, p2 - cx + cy, cx - bw2 / 2 - 22, p2 - cx + cy], [cx + bw2 / 2, p2 - cx + cy, cx + bw2 / 2 + 22, p2 - cx + cy]].forEach(function (l) { c.strokeStyle = 'rgba(251,191,36,' + (0.3 + 0.7 * ((Math.sin(t * 4 + i) + 1) / 2)) + ')'; c.beginPath(); c.moveTo(l[0], l[1]); c.lineTo(l[2], l[3]); c.stroke(); }); }
      cap(c, w, h, T('a key that never leaves its chip', 'una clave que nunca sale de su chip')); }
    else if (k === 'paper') { var ws = ['amber', 'orbit', 'quartz', 'tide', 'nova', 'cedar', 'prism', 'ember', 'delta', 'lotus', 'frost', 'zenith'], m2 = Math.min(12, Math.floor(u * 12 + t % 4)); c.font = '600 ' + Math.round(s * 0.045) + 'px ui-monospace,monospace'; c.textAlign = 'center';
      for (i = 0; i < m2; i++) { c.fillStyle = 'rgba(253,230,138,' + (0.4 + 0.6 * (i / 12)) + ')'; c.fillText((i + 1) + '. ' + ws[i], cx + ((i % 3) - 1) * s * 0.3, cy - s * 0.22 + Math.floor(i / 3) * s * 0.13); } c.textAlign = 'left'; cap(c, w, h, T('independent recovery on paper', 'recuperación independiente en papel')); }
  }
  function cap(c, w, h, txt) { var e = $('skCap'); if (e && e.textContent !== txt) e.textContent = txt; }
  function cineSetup() { var cs = document.querySelectorAll('.cstep'); if (!cs.length) return;
    V.scene($('skCine'), cineDraw);
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { cs.forEach(function (x) { x.classList.toggle('on', x === e.target); }); if (CINE.k !== e.target.dataset.k) { CINE.k = e.target.dataset.k; CINE.reset = true; } } }); }, { rootMargin: '-45% 0px -45% 0px' });
    cs.forEach(function (x) { io.observe(x); }); }

  // ------------------------------------------------------------------ hero (procedural)
  function hero(c, w, h, t) {
    c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
    var cx = w * (w > 900 ? 0.68 : 0.5), cy = h * 0.46, R = Math.min(w, h) * (w > 900 ? 0.3 : 0.36), rings = 7, n = 72, rot = RM ? 0.6 : t * 0.25;
    var g = c.createRadialGradient(cx, cy, 0, cx, cy, R * 2.2); g.addColorStop(0, 'rgba(217,70,239,.22)'); g.addColorStop(0.5, 'rgba(34,211,238,.05)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (var k = 0; k < rings; k++) { var z = (k / (rings - 1) - 0.5) * 1.4;
      for (var i = 0; i < n; i++) { var a = i / n * Math.PI * 2 + rot + k * 0.12, v = 0.5 + 0.5 * Math.sin(i * 0.41 + t * 1.6 + k) * Math.cos(i * 0.13 - t * 0.7 + k * 0.5), L2 = 0.18 + 0.55 * v * v;
        var x3 = Math.cos(a), y3 = Math.sin(a), sc = 1 / (1.9 - z * 0.6), x0 = cx + x3 * R * sc, y0 = cy + (y3 * R * 0.42 + z * R * 0.9) * sc, x1 = cx + x3 * R * (1 + L2) * sc, y1 = cy + (y3 * R * 0.42 * (1 + L2) + z * R * 0.9) * sc;
        c.strokeStyle = col(0.3 + 0.7 * v, (0.25 + 0.6 * v) * (0.4 + 0.6 * (k + 1) / rings)); c.lineWidth = 1.2 + 1.4 * sc; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); } }
    // luminous spectral trajectories
    for (var q = 0; q < 3; q++) { c.beginPath(); for (var s = 0; s <= 80; s++) { var u = s / 80, a2 = u * Math.PI * 4 + t * (0.6 + q * 0.2) + q * 2, rr = R * (0.6 + 0.5 * u), x = cx + Math.cos(a2) * rr, y = cy + Math.sin(a2) * rr * 0.42 + (u - 0.5) * R * 0.9; s ? c.lineTo(x, y) : c.moveTo(x, y); }
      c.strokeStyle = ['rgba(240,171,252,.55)', 'rgba(103,232,249,.5)', 'rgba(253,230,138,.4)'][q]; c.lineWidth = 2; c.shadowColor = c.strokeStyle; c.shadowBlur = 14; c.stroke(); c.shadowBlur = 0; }
  }

  // ------------------------------------------------------------------ DEMO grid canvas (selection)
  var G2 = { hov: null };
  function gridDraw(c, w, h, t) {
    c.fillStyle = '#020104'; c.fillRect(0, 0, w, h);
    if (D.lost) { c.fillStyle = '#fecdd3'; c.font = '600 14px ui-monospace,monospace'; c.textAlign = 'center'; c.fillText(T('The music file is gone: there is nothing to select from.', 'El archivo de música ya no existe: no hay nada sobre lo que seleccionar.'), w / 2, h / 2); c.textAlign = 'left'; return; }
    if (!A) return placeholder(c, w, h);
    var g = A.grid, sel = selFor(), view = D.view;
    if (view === '3d') { var save = VIEW; drawGrid3d(c, w, h, t, sel); return; }
    var cw = w / g.cols, ch = h / g.rows;
    if (A.img) { var f0 = frameAt(g.start), f1 = Math.min(A.frames, Math.round((g.start + g.sec) * A.sr / A.hop)), r0 = Math.floor(Math.log(g.fmin / 40) / Math.log(250) * A.rows), r1 = Math.ceil(Math.log(g.fmax / 40) / Math.log(250) * A.rows);
      if (f0 >= 0 && f1 > f0) c.drawImage(A.img, f0, A.rows - r1, f1 - f0, r1 - r0, 0, 0, w, h); }
    c.strokeStyle = '#ffffff20'; c.lineWidth = 1;
    for (var i = 0; i <= g.cols; i++) { c.beginPath(); c.moveTo(i * cw, 0); c.lineTo(i * cw, h); c.stroke(); }
    for (i = 0; i <= g.rows; i++) { c.beginPath(); c.moveTo(0, i * ch); c.lineTo(w, i * ch); c.stroke(); }
    if (G2.hov && D.step !== 3 && selOpen()) { c.fillStyle = '#ffffff22'; c.fillRect(G2.hov.c * cw, (g.rows - 1 - G2.hov.r) * ch, cw, ch); }
    if (G2.hov) { var hz = g.peakHz[G2.hov.c * g.rows + G2.hov.r], nn = note(hz); c.fillStyle = '#000d'; var bx = Math.min(G2.hov.c * cw + cw, w - 200), by = Math.max(0, (g.rows - 1 - G2.hov.r) * ch - 34); c.fillRect(bx, by, 196, 34);
      c.fillStyle = '#fff'; c.font = '600 11px ui-monospace,monospace'; c.fillText((g.start + G2.hov.c * g.sec / g.cols).toFixed(1) + ' s · ' + (hz ? Math.round(hz) + ' Hz · ' + nn.name + ' ' + (nn.cents >= 0 ? '+' : '') + nn.cents + '¢' : '—'), bx + 6, by + 14);
      c.fillStyle = '#cbd5e1'; c.fillText(T('energy ', 'energía ') + (g.db[G2.hov.c * g.rows + G2.hov.r] - A.gmaxGrid).toFixed(1) + ' dB', bx + 6, by + 28); }
    if (sel.length) { c.strokeStyle = '#67e8f9'; c.lineWidth = 3; c.shadowColor = '#22d3ee'; c.shadowBlur = 16; c.beginPath();
      sel.forEach(function (p, q) { var x = (p.c + 0.5) * cw, y = (g.rows - 1 - p.r + 0.5) * ch; q ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke(); c.shadowBlur = 0;
      sel.forEach(function (p, q) { var x = (p.c + 0.5) * cw, y = (g.rows - 1 - p.r + 0.5) * ch, rr = Math.min(cw, ch) * 0.34; c.fillStyle = '#f0abfc'; c.shadowColor = '#d946ef'; c.shadowBlur = 14; c.beginPath(); c.arc(x, y, rr, 0, 7); c.fill(); c.shadowBlur = 0;
        c.fillStyle = '#12051a'; c.font = '800 ' + Math.max(10, rr) + 'px ui-monospace,monospace'; c.textAlign = 'center'; c.fillText(String(q + 1), x, y + rr * 0.38); c.textAlign = 'left'; }); }
    c.fillStyle = '#ffffffaa'; c.font = '600 10px ui-monospace,monospace'; c.fillText(T('time →', 'tiempo →') + ' ' + g.sec.toFixed(0) + ' s', 6, h - 6); c.fillText(fmtN(g.fmin) + '–' + fmtN(g.fmax) + ' Hz ↑', w - 96, 12);
  }
  function drawGrid3d(c, w, h, t, sel) { var g = A.grid; if (ROT.auto && !RM) ROT.y = -0.62 + 0.38 * Math.sin(t * 0.25);
    var cells = []; for (var cc = 0; cc < g.cols; cc++) for (var r = 0; r < g.rows; r++) { var cell = { c: cc, r: r }, q = cellXYZ(cell), base = proj(q[0], 0, q[2], w, h), top = proj(q[0], q[1] - 0.25 + 0.05, q[2], w, h); cells.push([base[2], base, top, cellLvl(cell)]); }
    cells.sort(function (a, b) { return b[0] - a[0]; });
    cells.forEach(function (x) { c.strokeStyle = col(0.2 + 0.8 * x[3], 0.85); c.lineWidth = Math.max(2, 9 * x[1][3]); c.beginPath(); c.moveTo(x[1][0], x[1][1]); c.lineTo(x[2][0], x[2][1]); c.stroke(); });
    if (sel.length) trajectory(c, w, h, t, sel);
    c.fillStyle = '#ffffff99'; c.font = '600 11px ui-monospace,monospace'; c.fillText(T('3D · height = real band energy · drag to rotate', '3D · altura = energía real de la banda · arrastra para girar'), 10, h - 10); }
  function selFor() { return D.step >= 8 && D.step <= 10 ? D.selU : D.sel; }
  function selOpen() { return (D.step === 4 && !D.cred) || ((D.step === 8 || D.step === 9) && D.wallet && D.wallet.env1 && !D.lost); }
  function gridSetup() { var cv = $('skGrid'); if (!cv) return; scene(cv, gridDraw);
    function cellAt(e) { if (!A) return null; var r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, g = A.grid, c2 = Math.floor(x / r.width * g.cols), rr = g.rows - 1 - Math.floor(y / r.height * g.rows); return c2 >= 0 && c2 < g.cols && rr >= 0 && rr < g.rows ? { c: c2, r: rr } : null; }
    var drag = null;
    cv.addEventListener('pointermove', function (e) { if (D.view === '3d') { if (drag) { ROT.y = drag.ry + (e.clientX - drag.x) * 0.01; ROT.x = Math.max(0.05, Math.min(1.2, drag.rx + (e.clientY - drag.y) * 0.006)); } return; } G2.hov = cellAt(e); });
    cv.addEventListener('pointerleave', function () { G2.hov = null; drag = null; });
    cv.addEventListener('pointerup', function () { drag = null; });
    cv.addEventListener('pointerdown', function (e) { if (D.view === '3d') { drag = { x: e.clientX, y: e.clientY, ry: ROT.y, rx: ROT.x }; ROT.auto = false; return; }
      var p = cellAt(e); if (!p) return; G2.hov = p; var g = A.grid, t0 = g.start + p.c * g.sec / g.cols;
      if (P.kind) P.segment(t0, g.sec / g.cols);
      if (D.step === 3) { D.msg = ['info', L('Cell ', 'Celda ') + (p.c + 1) + '·' + (p.r + 1) + ': ' + Math.round(g.peakHz[p.c * g.rows + p.r]) + ' Hz (' + note(g.peakHz[p.c * g.rows + p.r]).name + ')' + L(' — playing that moment.', ' — reproduciendo ese instante.')]; D.done[3] = true; return render(); }
      if (!selOpen()) { D.msg = ['info', D.step === 4 && D.cred ? L('This credential is already created: reset the DEMO to choose new points.', 'Esta credencial ya está creada: reinicia la DEMO para elegir otros puntos.') : L('Selection is not open in this step.', 'En este paso no se seleccionan puntos.')]; return render(); }
      var s = selFor(); if (s.some(function (q) { return q.c === p.c && q.r === p.r; })) { D.msg = ['bad', L('Each point can be used only once.', 'Cada punto solo puede usarse una vez.')]; return render(); }
      if (s.length >= 8) { D.msg = ['bad', L('Maximum 8 points in this DEMO.', 'Máximo 8 puntos en esta DEMO.')]; return render(); }
      s.push(p); D.msg = null; render(); });
  }

  // ------------------------------------------------------------------ DEMO pipeline
  function selBytes(sel) { var o = new Uint8Array(2 + sel.length * 2); o[0] = 1; o[1] = sel.length; sel.forEach(function (p, i) { o[2 + 2 * i] = p.c; o[3 + 2 * i] = p.r; }); return cat(enc.encode('SK-DEMO-SEL-v1|'), o); }
  var RUN = { on: false, stages: {} };
  function stage(k, st, txt, prog) { RUN.stages[k] = { st: st, txt: txt, prog: prog }; var e = document.querySelector('[data-stg="' + k + '"]'); if (!e) return;
    e.className = 'pst' + (st ? ' ' + st : ''); var s = e.querySelector('small'); if (s && txt != null) s.innerHTML = txt; var b = e.querySelector('.bar'); if (b) b.style.width = (prog == null ? (st === 'done' ? 100 : 0) : prog * 100) + '%'; }
  var CXV = { touch: null, trail: [], phase: '', prog: 0 };
  function cxDraw(c, w, h, t) { c.fillStyle = '#020104'; c.fillRect(0, 0, w, h); var MC = 64, MR = 32, cw = w / MC, ch = h / MR, T2 = CXV.touch, mx = 1, mn = 0, i;
    if (T2) { mn = 1e9; for (i = 0; i < T2.length; i++) { if (T2[i] > mx) mx = T2[i]; if (T2[i] < mn) mn = T2[i]; } if (mx <= mn) mx = mn + 1; }
    for (i = 0; i < MC * MR; i++) { var x = (i % MC) * cw, y = Math.floor(i / MC) * ch, v = T2 ? (T2[i] - mn) / (mx - mn) : 0, filled = CXV.phase === 'fill' ? i / (MC * MR) < CXV.prog : !!CXV.phase;
      c.fillStyle = T2 ? col(0.12 + 0.8 * v * v, 0.35 + 0.6 * v) : filled ? 'rgba(139,92,246,.22)' : 'rgba(255,255,255,.03)'; c.fillRect(x + 0.5, y + 0.5, cw - 1, ch - 1); }
    if (CXV.trail.length > 1) { c.strokeStyle = '#67e8f9'; c.lineWidth = 1.5; c.shadowColor = '#22d3ee'; c.shadowBlur = 10; c.beginPath(); CXV.trail.forEach(function (k, q) { var x = (k % MC + 0.5) * cw, y = (Math.floor(k / MC) + 0.5) * ch; q ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke(); c.shadowBlur = 0; }
    c.fillStyle = '#ffffffbb'; c.font = '600 10.5px ui-monospace,monospace';
    c.fillText(CXV.phase ? (CXV.phase === 'fill' ? T('filling memory ', 'llenando memoria ') : CXV.phase === 'rounds' ? T('sequential rounds ', 'rondas secuenciales ') : T('done ', 'hecho ')) + Math.round(CXV.prog * 100) + ' %' : T('memory map: each cell = 1/2048 of the region; colour = reads during the rounds', 'mapa de memoria: cada celda = 1/2048 de la región; color = lecturas durante las rondas'), 8, h - 8); }
  async function derive(sel, cred, mode) {
    var t = {}, T0 = performance.now(), t1;
    stage('enc', 'on', L('encoding ', 'codificando ') + sel.length + L(' points', ' puntos'));
    var sb = selBytes(sel); t1 = performance.now(); stage('enc', 'done', (D.adv() ? hx(sb, 12) + '…' : sel.length + L(' ordered points', ' puntos ordenados')) + ' · ' + (t1 - T0).toFixed(1) + ' ms');
    stage('fp', 'on', '…'); var m1 = await sha(cat(A.fp, sb)); t.fp = performance.now() - t1; stage('fp', 'done', (D.adv() ? 'SHA-256 = ' + hx(m1, 8) + '…' : L('bound to this composition', 'ligada a esta composición')) + ' · ' + t.fp.toFixed(1) + ' ms');
    stage('pb', 'on', 'PBKDF2-SHA-256 × ' + fmtN(ITER) + '…'); t1 = performance.now(); var p = await pbkdf2(m1, cred.salt, ITER); t.pb = performance.now() - t1; stage('pb', 'done', fmtN(ITER) + L(' iterations · ', ' iteraciones · ') + fmtN(t.pb, 0) + ' ms');
    stage('cx', 'on', L('starting…', 'empezando…'), 0); t1 = performance.now(); CXV.touch = null; CXV.trail = []; CXV.phase = 'fill'; CXV.prog = 0;
    var seed = await sha(cat(enc.encode('SK-DEMO-CX|'), p, cred.salt));
    var r = await job({ job: 'stretch', seed: seed, memWords: MEMW, rounds: ROUNDS }, function (m) { CXV.phase = m.phase; CXV.prog = m.progress; if (m.touch) CXV.touch = m.touch; if (m.trail && m.trail.length) { CXV.trail = CXV.trail.concat(m.trail).slice(-60); }
      stage('cx', 'on', (m.phase === 'fill' ? L('memory fill ', 'llenado de memoria ') : L('sequential rounds ', 'rondas secuenciales ')) + Math.round(m.progress * 100) + ' %', (m.phase === 'fill' ? 0.4 : 0.4 + 0.6 * 0) + (m.phase === 'fill' ? m.progress * 0.4 : m.progress * 0.6)); });
    CXV.phase = 'done'; CXV.prog = 1; CXV.touch = r.touch; t.cx = performance.now() - t1; stage('cx', 'done', fmtN(r.memBytes / 1048576) + ' MiB · ' + fmtN(r.rounds) + L(' rounds · ', ' rondas · ') + fmtN(t.cx, 0) + ' ms');
    stage('gd', 'on', L('asking 2 of 3 guardians…', 'pidiendo a 2 de 3 guardianes…')); t1 = performance.now();
    var av = cred.guardians.filter(function (x) { return x.used < x.max; }); if (av.length < 2) { stage('gd', 'fail', L('guardians locked: too many attempts', 'guardianes bloqueados: demasiados intentos')); throw { lock: true }; }
    var gA = av[0], gB = av[1]; gA.used++; gB.used++; await new Promise(function (rs) { setTimeout(rs, RM ? 0 : 420); });
    var Gk = combine(cred.shares[gA.i], cred.shares[gB.i]); t.gd = performance.now() - t1;
    stage('gd', 'done', gA.name + ' + ' + gB.name + ' · ' + L('attempts ', 'intentos ') + gA.used + '/' + gA.max + (D.adv() ? ' · G = ' + hx(Gk, 6) + '…' : ''));
    if (cred.hk) { stage('hw', 'on', L('touch the virtual key…', 'toca la llave virtual…')); await new Promise(function (rs) { setTimeout(rs, RM ? 0 : 500); }); stage('hw', 'done', L('virtual key touched (simulated)', 'llave virtual tocada (simulado)')); }
    else stage('hw', '', L('not enrolled', 'no registrada'));
    stage('kd', 'on', 'HKDF-SHA-256…'); t1 = performance.now();
    var K = await hkdf(cat(p, r.digest, Gk, cred.hk || new Uint8Array(0)), cred.salt, 'SK-DEMO-WRAP-v1'); t.kd = performance.now() - t1;
    stage('kd', 'done', 'AES-256-GCM ' + L('key (non-extractable)', 'clave (no extraíble)') + ' · ' + t.kd.toFixed(1) + ' ms');
    wipe(p); wipe(m1); wipe(Gk); wipe(seed);
    t.total = performance.now() - T0; D.last = { t: t, mem: r.memBytes, rounds: r.rounds, mode: mode }; D.runs.push(D.last); return K;
  }
  function aad() { return enc.encode('SK-DEMO-v1|' + D.wallet.addr); }
  async function newWallet() { var seed = rnd(32), h = await sha(seed); return { seed: seed, addr: 'sost1demo' + hx(h).slice(0, 31), bal: 1000, locked: false, env1: null, env2: null, fp: hx(h, 6) }; }

  // ------------------------------------------------------------------ DEMO steps (render)
  var STEPS = [[1, 'Choose a composition', 'Elegir una composición'], [2, 'Compose a private piece', 'Componer una pieza privada'], [3, 'Explore the spectrogram', 'Explorar el espectrograma'], [4, 'Select points & frequencies', 'Seleccionar puntos y frecuencias'],
    [5, 'Cryptographic processing', 'Procesamiento criptográfico'], [6, 'Create the musical credential', 'Crear la credencial musical'], [7, 'Lock the virtual wallet', 'Bloquear la cartera virtual'], [8, 'Unlock with your music', 'Desbloquear con tu música'],
    [9, 'Try a wrong selection', 'Probar una selección incorrecta'], [10, 'Lose the file · recover', 'Perder el archivo · recuperar'], [11, 'Security layers', 'Capas de seguridad']];
  D.adv = function () { return document.body.classList.contains('adv'); };
  var LOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="#f0abfc" stroke-width="2" stroke-linecap="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
      UNLOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="#6ee7b7" stroke-width="2" stroke-linecap="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.6-1.7"/></svg>';
  function walletCard() { var W = D.wallet; if (!W) return '<div class="vw"><div class="lk">' + LOCK + '</div><div><b>' + L('Virtual wallet', 'Cartera virtual') + '</b><div class="dim">' + L('Not created yet (step 6).', 'Aún no creada (paso 6).') + '</div></div></div>';
    var unl = !W.locked; return '<div class="vw' + (unl ? ' unl' : '') + '"><div class="lk">' + (unl ? UNLOCK : LOCK) + '</div><div><b>' + L('Virtual wallet', 'Cartera virtual') + ' · ' + (unl ? L('UNLOCKED', 'DESBLOQUEADA') : L('LOCKED', 'BLOQUEADA')) + '</b> <span class="lb demo">DEMO</span>' +
      '<div class="addr">' + esc(W.addr) + ' · ' + L('not a valid SOST address', 'no es una dirección SOST válida') + '</div><div class="dim">' + fmtN(W.bal) + ' ' + L('virtual SOST (no value)', 'SOST virtuales (sin valor)') + (D.adv() ? ' · ' + L('seed fingerprint ', 'huella de la semilla ') + (unl ? W.fp : '••••••') : '') + '</div></div></div>'; }
  function pipeHTML() { var S = [['enc', 'Encode selection', 'Codificar selección'], ['fp', 'Bind to the composition', 'Ligar a la composición'], ['pb', 'PBKDF2 stretching', 'Estiramiento PBKDF2'], ['cx', 'ConvergenceX-style memory stretch', 'Estiramiento de memoria estilo ConvergenceX'], ['gd', 'Guardians 2 of 3', 'Guardianes 2 de 3'], ['hw', 'Hardware key', 'Llave física'], ['kd', 'HKDF → AES-256-GCM key', 'HKDF → clave AES-256-GCM']];
    return '<div class="pipe">' + S.map(function (s) { var r = RUN.stages[s[0]] || {}; return '<div class="' + ('pst' + (r.st ? ' ' + r.st : '')) + '" data-stg="' + s[0] + '"><b>' + L(s[1], s[2]) + '</b><small>' + (r.txt || '—') + '</small><i class="bar" style="width:' + (r.st === 'done' ? 100 : (r.prog || 0) * 100) + '%"></i></div>'; }).join('') + '</div>' +
      '<div class="cxv"><canvas id="skCx" aria-label="' + esc(T('Live memory map of the stretch computation', 'Mapa de memoria en vivo del estiramiento')) + '"></canvas></div>'; }
  function chipsHTML(s) { if (!A || !s.length) return '<div class="chips2"><span class="dim">' + L('No points selected yet.', 'Aún no hay puntos seleccionados.') + '</span></div>';
    var g = A.grid; return '<div class="chips2">' + s.map(function (p, i) { var hz = g.peakHz[p.c * g.rows + p.r], n = note(hz); return '<span class="chip"><b>' + (i + 1) + '</b> ' + (g.start + p.c * g.sec / g.cols).toFixed(0) + 's · ' + (hz ? Math.round(hz) + ' Hz · ' + n.name : '—') + '</span>'; }).join('') + '</div>'; }
  function bitsSel(k) { var N = A ? A.grid.cols * A.grid.rows : 160, b = 0; for (var i = 0; i < k; i++) b += Math.log2(N - i); return b; }
  function gridHTML(showView) { return (showView ? '<div class="drow"><button type="button" class="btn3" data-a="gview" data-v="2d" aria-pressed="' + (D.view === '2d') + '">2D</button><button type="button" class="btn3" data-a="gview" data-v="3d" aria-pressed="' + (D.view === '3d') + '">3D</button></div>' : '') +
    '<div class="grid2"><canvas id="skGrid" aria-label="' + esc(T('Spectrogram grid of the credential window: tap cells to select', 'Rejilla del espectrograma de la ventana de credencial: toca celdas para seleccionar')) + '"></canvas><div class="busy" id="skGBusy" hidden></div></div>'; }
  function msgHTML() { return D.msg ? '<div class="dmsg ' + D.msg[0] + '" role="status">' + D.msg[1] + '</div>' : ''; }
  function stepBody(n) {
    var h = '', W = D.wallet;
    if (n === 1) { h += '<p class="lead">' + L('Pick any of the nine SOST Originals, load a music file from your device (it never leaves it), or let your browser compose a private piece (next step). The analysis is a real FFT of the audio.', 'Elige cualquiera de los nueve SOST Originals, carga un archivo de música de tu dispositivo (nunca sale de él) o deja que tu navegador componga una pieza privada (siguiente paso). El análisis es una FFT real del audio.') + '</p>' +
        '<div class="drow"><button type="button" class="btn3 pri" data-a="go" data-v="studio">' + L('Open the SOST Originals list', 'Abrir la lista de SOST Originals') + '</button><label class="btn3 cy file"><input type="file" accept="audio/*" data-a="file" aria-label="' + esc(T('Load a local music file', 'Cargar un archivo de música local')) + '"><span>' + L('Load a local file', 'Cargar archivo local') + '</span></label><button type="button" class="btn3" data-a="step" data-v="2">' + L('Compose a private piece →', 'Componer una pieza privada →') + '</button></div>' +
        '<div class="drow">' + TRACKS.slice(0, 9).map(function (t, i) { return '<button type="button" class="btn3" data-a="orig" data-v="' + i + '" aria-pressed="' + (P.track === t.id) + '">' + esc(t.title) + '</button>'; }).join('') + '</div>' +
        (A ? '<div class="dmsg ok">' + L('Ready: ', 'Lista: ') + '<b>' + esc(P.title) + '</b> · ' + L('credential window ', 'ventana de credencial ') + A.grid.start + '–' + (A.grid.start + A.grid.sec).toFixed(0) + ' s · ' + A.grid.cols + '×' + A.grid.rows + L(' cells', ' celdas') + '<span class="advonly"> · ' + L('composition fingerprint ', 'huella de la composición ') + hx(A.fp, 8) + '…</span></div>' : '<div class="dmsg info">' + L('No composition analysed yet.', 'Aún no hay composición analizada.') + '</div>'); }
    if (n === 2) { h += '<p class="lead">' + L('Your browser draws 256 random bits and turns them into a short private composition: key, mode, tempo, chords and melody all come from those bits. The same bits always give the same piece; nobody else can guess them.', 'Tu navegador extrae 256 bits aleatorios y los convierte en una breve composición privada: tonalidad, modo, tempo, acordes y melodía salen de esos bits. Los mismos bits dan siempre la misma pieza; nadie más puede adivinarlos.') + '</p>' +
        '<div class="tagrow"><span class="lb real">' + L('real randomness · real synthesis', 'azar real · síntesis real') + '</span><span class="lb sim">' + L('illustration: not the private research codec', 'ilustración: no es el códec privado de investigación') + '</span></div>' +
        '<div class="drow"><button type="button" class="btn3 pri" data-a="compose">' + L('Compose my private piece', 'Componer mi pieza privada') + '</button>' + (GEN && P.kind === 'buf' ? '<button type="button" class="btn3" data-a="play">' + L('Play / pause', 'Reproducir / pausa') + '</button><button type="button" class="btn3 cy" data-a="wav">' + L('Download the file (WAV)', 'Descargar el archivo (WAV)') + '</button>' : '') + '</div>';
      if (GEN && P.kind === 'buf') { h += '<div class="dmsg ok">' + esc(P.title) + '</div><p class="advonly hexbox">seed = ' + hx(GEN.seed) + '</p><p class="dim" style="margin:10px 0 4px">' + L('Real frequencies of the first notes (equal temperament, f = 440 · 2^((n − 69)/12)):', 'Frecuencias reales de las primeras notas (temperamento igual, f = 440 · 2^((n − 69)/12)):') + '</p><div class="chips2">' +
          GEN.notes.slice(0, 12).map(function (x) { return '<span class="chip">' + x.t.toFixed(1) + 's · ' + note(mhz(x.m)).name + ' · <b>' + mhz(x.m).toFixed(2) + ' Hz</b></span>'; }).join('') + '</div>'; }
      h += '<p class="dim">' + L('Optional step: you can also continue with a SOST Original or your own file.', 'Paso opcional: también puedes continuar con un SOST Original o con tu propio archivo.') + '</p>'; }
    if (n === 3) { h += '<p class="lead">' + L('This is the credential window of your composition: 16 time columns × 10 frequency bands (60 Hz – 8 kHz), computed from the real audio. Tap any cell to hear that moment and read its strongest frequency and note. Switch to 3D and drag to rotate.', 'Esta es la ventana de credencial de tu composición: 16 columnas de tiempo × 10 bandas de frecuencia (60 Hz – 8 kHz), calculadas a partir del audio real. Toca cualquier celda para oír ese instante y leer su frecuencia y nota más fuertes. Cambia a 3D y arrastra para girar.') + '</p>' + gridHTML(true); }
    if (n === 4) { h += '<p class="lead">' + L('Tap 4 to 8 cells in an order only you will remember. Order matters: the same cells in another order are a different credential. Each tap plays that instant.', 'Toca de 4 a 8 celdas en un orden que solo tú recuerdes. El orden importa: las mismas celdas en otro orden son otra credencial. Cada toque reproduce ese instante.') + '</p>' + gridHTML(false) + chipsHTML(D.sel) +
        '<div class="drow"><button type="button" class="btn3" data-a="undo"' + (D.sel.length && !D.cred ? '' : ' disabled') + '>' + L('Undo', 'Deshacer') + '</button><button type="button" class="btn3" data-a="clear"' + (D.sel.length && !D.cred ? '' : ' disabled') + '>' + L('Clear', 'Borrar') + '</button><button type="button" class="btn3 pri" data-a="step" data-v="5"' + (D.sel.length >= 4 ? '' : ' disabled') + '>' + L('Continue →', 'Continuar →') + '</button></div>' +
        '<p class="dim">' + L('Upper bound for ', 'Cota superior para ') + D.sel.length + L(' ordered points out of 160 cells: ', ' puntos ordenados de 160 celdas: ') + '<b>' + bitsSel(D.sel.length).toFixed(1) + ' bits</b>. ' + L('People choose far less randomly than this (and an AI ranks likely choices first): that is why the selection is never the only layer.', 'Las personas eligen mucho menos al azar que esto (y una IA prueba antes las elecciones probables): por eso la selección nunca es la única capa.') + '</p>'; }
    if (n === 5) { h += '<p class="lead">' + L('Your selection goes through every layer for real, in your browser: SHA-256 binds it to this exact composition, PBKDF2 and a memory-hard sequential stretch make each guess expensive, two of three guardians release their shares, and HKDF produces a non-extractable AES-256 key.', 'Tu selección pasa de verdad por cada capa, en tu navegador: SHA-256 la liga a esta composición exacta, PBKDF2 y un estiramiento secuencial con memoria encarecen cada intento, dos de tres guardianes liberan sus partes y HKDF produce una clave AES-256 no extraíble.') + '</p>' +
        '<div class="tagrow"><span class="lb real">' + L('real: SHA-256 · PBKDF2 · HKDF · AES-GCM · Shamir', 'real: SHA-256 · PBKDF2 · HKDF · AES-GCM · Shamir') + '</span><span class="lb demo">' + L('real computation, demo design: memory stretch', 'cálculo real, diseño de demo: estiramiento de memoria') + '</span><span class="lb sim">' + L('simulated: guardians and hardware key live in this page', 'simulado: guardianes y llave física viven en esta página') + '</span></div>' +
        (D.cred ? '' : '<label class="chk"><input type="checkbox" data-a="hw"' + (D.hwWant ? ' checked' : '') + '> ' + L('Also require a virtual hardware key (simulated passkey)', 'Exigir también una llave física virtual (passkey simulada)') + '</label>') +
        '<div class="drow"><button type="button" class="btn3 pri" data-a="run"' + (D.sel.length >= 4 && A && !RUN.on && !D.cred ? '' : ' disabled') + '>' + (D.cred ? L('Credential already derived ✓', 'Credencial ya derivada ✓') : RUN.on ? L('Running…', 'En curso…') : L('Run the cryptographic pipeline', 'Ejecutar el proceso criptográfico')) + '</button></div>' + pipeHTML() +
        '<p class="dim advonly">' + L('Parameters: PBKDF2-HMAC-SHA-256 ', 'Parámetros: PBKDF2-HMAC-SHA-256 ') + fmtN(ITER) + L(' iterations, random 16-byte salt; stretch ', ' iteraciones, sal aleatoria de 16 bytes; estiramiento ') + fmtN(MEMW * 4 / 1048576) + ' MiB · ' + fmtN(ROUNDS) + L(' data-dependent rounds (the real ConvergenceX uses 8 GB and 100,000 sequential rounds; the browser cannot); Shamir 2-of-3 over GF(2⁸); HKDF-SHA-256 info "SK-DEMO-WRAP-v1".', ' rondas dependientes de los datos (el ConvergenceX real usa 8 GB y 100.000 rondas secuenciales; el navegador no puede); Shamir 2 de 3 sobre GF(2⁸); HKDF-SHA-256 info "SK-DEMO-WRAP-v1".') + '</p>'; }
    if (n === 6) { h += '<p class="lead">' + L('The credential is created: a brand-new virtual wallet secret (random, never chosen) plus an independent set of 12 recovery words. Write the words down — step 10 needs them.', 'Se crea la credencial: un secreto de cartera virtual completamente nuevo (aleatorio, nunca elegido) y un conjunto independiente de 12 palabras de recuperación. Apunta las palabras: el paso 10 las necesita.') + '</p>';
      if (!D.K && !W) h += '<div class="dmsg info">' + L('Run the processing (step 5) first.', 'Ejecuta primero el procesamiento (paso 5).') + '</div>';
      else { h += '<div class="drow"><button type="button" class="btn3 pri" data-a="mkcred"' + (W ? ' disabled' : '') + '>' + (W ? L('Credential created ✓', 'Credencial creada ✓') : L('Create the credential and the virtual wallet', 'Crear la credencial y la cartera virtual')) + '</button></div>';
        if (D.words) h += '<p class="dim">' + L('DEMO recovery words (96 bits, a demo list — not BIP-39, never use them anywhere else):', 'Palabras de recuperación DEMO (96 bits, una lista de demo — no es BIP-39, no las uses en ningún otro sitio):') + '</p><div class="words">' + D.words.map(function (x) { return '<span>' + x + '</span>'; }).join('') + '</div>' +
          '<label class="chk"><input type="checkbox" data-a="saved"' + (D.saved ? ' checked' : '') + '> ' + L('I have written the recovery words down (demo)', 'He apuntado las palabras de recuperación (demo)') + '</label>'; }
      h += walletCard(); }
    if (n === 7) { h += '<p class="lead">' + L('Lock the virtual wallet: its secret is encrypted with the AES-256-GCM key from your music. Then the key and your selection are erased from memory — only the encrypted envelope remains.', 'Bloquea la cartera virtual: su secreto se cifra con la clave AES-256-GCM salida de tu música. Después la clave y tu selección se borran de la memoria: solo queda el sobre cifrado.') + '</p>' + walletCard();
      if (!W) h += '<div class="dmsg info">' + L('Create the credential first (step 6).', 'Crea primero la credencial (paso 6).') + '</div>';
      else h += '<div class="drow"><button type="button" class="btn3 pri" data-a="lock"' + (W.env1 && W.locked ? ' disabled' : D.K && !RUN.on ? '' : ' disabled') + '>' + (W.env1 && W.locked ? L('Locked ✓', 'Bloqueada ✓') : L('Lock with my musical credential', 'Bloquear con mi credencial musical')) + '</button></div>' +
        (W.env1 ? '<p class="hexbox"><span class="advonly">iv ' + hx(W.env1.iv) + '<br></span>' + L('encrypted envelope ', 'sobre cifrado ') + hx(new Uint8Array(W.env1.ct), D.adv() ? 0 : 24) + (D.adv() ? '' : '…') + '</p>' : '') +
        (W.env1 && !D.saved ? '<div class="dmsg bad">' + L('You have not confirmed that you wrote the recovery words down (step 6).', 'No has confirmado que apuntaste las palabras de recuperación (paso 6).') + '</div>' : ''); }
    if (n === 8) { h += '<p class="lead">' + L('Repeat your selection on the same composition, in the same order. The whole pipeline runs again; only the exact same points re-create the key that opens the envelope.', 'Repite tu selección sobre la misma composición y en el mismo orden. Todo el proceso se ejecuta otra vez; solo los mismos puntos exactos vuelven a crear la clave que abre el sobre.') + '</p>' + walletCard();
      if (!W || !W.env1) h += '<div class="dmsg info">' + L('Lock the wallet first (step 7).', 'Bloquea primero la cartera (paso 7).') + '</div>';
      else if (D.lost) h += '<div class="dmsg bad">' + L('The music file was lost (step 10): the music path cannot open this wallet any more. Use the recovery words.', 'El archivo de música se perdió (paso 10): la vía musical ya no puede abrir esta cartera. Usa las palabras de recuperación.') + '</div>';
      else { h += gridHTML(false) + chipsHTML(D.selU) + '<div class="drow"><button type="button" class="btn3" data-a="undoU"' + (D.selU.length ? '' : ' disabled') + '>' + L('Undo', 'Deshacer') + '</button><button type="button" class="btn3" data-a="clearU"' + (D.selU.length ? '' : ' disabled') + '>' + L('Clear', 'Borrar') + '</button>' +
          '<button type="button" class="btn3 pri" data-a="unlock"' + (D.selU.length >= 4 && !RUN.on && W.locked ? '' : ' disabled') + '>' + (RUN.on ? L('Running…', 'En curso…') : L('Unlock', 'Desbloquear')) + '</button><button type="button" class="btn3" data-a="relock"' + (W.locked ? ' disabled' : '') + '>' + L('Lock again', 'Volver a bloquear') + '</button>' +
          '<button type="button" class="btn3" data-a="cheat">' + L('Forgot? Show the original (demo aid)', '¿Olvidado? Ver la original (ayuda de demo)') + '</button></div>' + guardLine() + pipeHTML(); } }
    if (n === 9) { h += '<p class="lead">' + L('Now try a wrong selection — one point moved by a single cell is enough. The key derived from it is different, AES-GCM authentication fails and nothing is decrypted. Every attempt also costs the guardians one try: after 5 they stop answering.', 'Ahora prueba una selección incorrecta: basta con mover un solo punto una celda. La clave que se deriva es distinta, la autenticación AES-GCM falla y no se descifra nada. Cada intento consume además un intento de los guardianes: tras 5 dejan de responder.') + '</p>' + walletCard();
      if (!W || !W.env1 || D.lost) h += '<div class="dmsg info">' + L('Needs a locked wallet and the music file (steps 7 and 8).', 'Necesita una cartera bloqueada y el archivo de música (pasos 7 y 8).') + '</div>';
      else h += gridHTML(false) + chipsHTML(D.selU) + '<div class="drow"><button type="button" class="btn3 warnb" data-a="wrong"' + (RUN.on ? ' disabled' : '') + '>' + L('Try a near-miss (one point shifted)', 'Probar un casi-acierto (un punto desplazado)') + '</button><button type="button" class="btn3" data-a="unlock"' + (D.selU.length >= 4 && !RUN.on ? '' : ' disabled') + '>' + L('Try my own selection', 'Probar mi propia selección') + '</button><button type="button" class="btn3" data-a="clearU"' + (D.selU.length ? '' : ' disabled') + '>' + L('Clear', 'Borrar') + '</button></div>' + guardLine() + pipeHTML(); }
    if (n === 10) { h += '<p class="lead">' + L('Simulate the worst everyday case: the music file is deleted (or the guardians locked you out). The recovery words are independent of the music: they open a second envelope and restore the same wallet.', 'Simula el peor caso cotidiano: el archivo de música se borra (o los guardianes te bloquearon). Las palabras de recuperación son independientes de la música: abren un segundo sobre y restauran la misma cartera.') + '</p>' + walletCard();
      if (!W || !W.env1) h += '<div class="dmsg info">' + L('Lock the wallet first (step 7).', 'Bloquea primero la cartera (paso 7).') + '</div>';
      else { h += '<div class="drow"><button type="button" class="btn3 warnb" data-a="lose"' + (D.lost ? ' disabled' : '') + '>' + (D.lost ? L('Music file lost ✓', 'Archivo de música perdido ✓') : L('Lose the music file', 'Perder el archivo de música')) + '</button></div>' +
          '<label class="f" for="skWords">' + L('Recovery words (12, separated by spaces)', 'Palabras de recuperación (12, separadas por espacios)') + '</label><textarea id="skWords" autocomplete="off" spellcheck="false" placeholder="amber orbit …"></textarea>' +
          '<div class="drow"><button type="button" class="btn3 pri" data-a="recover"' + (RUN.on ? ' disabled' : '') + '>' + L('Recover the wallet', 'Recuperar la cartera') + '</button><button type="button" class="btn3" data-a="fillw">' + L('Fill from my demo notes', 'Rellenar desde mis notas de demo') + '</button></div>'; } }
    if (n === 11) { h += '<p class="lead">' + L('Each ring is an independent layer of this credential. Switch on what an attacker has managed to get and see which layers still stand. The numbers come from your own run.', 'Cada anillo es una capa independiente de esta credencial. Activa lo que un atacante ha conseguido y mira qué capas siguen en pie. Las cifras salen de tu propia ejecución.') + '</p>' +
        '<div class="shield"><canvas id="skShield" aria-label="' + esc(T('Security layers diagram', 'Diagrama de capas de seguridad')) + '"></canvas></div><div class="att">' +
        [['file', 'Has the music file', 'Tiene el archivo de música', 'copied from your device or cloud', 'copiado de tu dispositivo o tu nube'], ['sel', 'Knows your selection', 'Conoce tu selección', 'watched you or guessed it', 'te observó o la adivinó'], ['g2', 'Controls 2 guardians', 'Controla 2 guardianes', 'collusion or compromise', 'colusión o compromiso'], ['hw', 'Has your hardware key', 'Tiene tu llave física', 'stolen device', 'dispositivo robado'], ['off', 'Tries offline brute force', 'Prueba fuerza bruta sin conexión', 'with a stolen envelope', 'con un sobre robado']].map(function (a) {
          return '<button type="button" data-a="att" data-v="' + a[0] + '" aria-pressed="' + !!D.attack[a[0]] + '">' + L(a[1], a[2]) + '<small>' + L(a[3], a[4]) + '</small></button>'; }).join('') + '</div>' + verdictHTML() + factsHTML(); }
    return h;
  }
  function guardLine() { var c = D.cred; if (!c) return ''; return '<p class="dim">' + L('Guardians (simulated in this page): ', 'Guardianes (simulados en esta página): ') + c.guardians.map(function (g) { return g.name + ' ' + (g.max - g.used) + '/' + g.max; }).join(' · ') + L(' attempts left', ' intentos restantes') + '</p>'; }
  function verdictHTML() { var a = D.attack, hk = D.cred ? !!D.cred.hk : D.hwWant, open = a.file && a.sel && a.g2 && (!hk || a.hw), cls, en, es;
    if (open) { cls = 'bad'; en = 'Every layer this credential uses has fallen: the attacker can open the wallet. Move the funds with the recovery words before they do.'; es = 'Han caído todas las capas que usa esta credencial: el atacante puede abrir la cartera. Mueve los fondos con las palabras de recuperación antes que él.'; }
    else if (a.off && !a.g2) { cls = 'ok'; en = 'Offline brute force does not work: without two guardians each guess must go online and they stop after 5 tries.'; es = 'La fuerza bruta sin conexión no funciona: sin dos guardianes cada intento debe hacerse en línea y ellos paran tras 5 intentos.'; }
    else { var miss = []; if (!a.file) miss.push(L('the music file', 'el archivo de música')); if (!a.sel) miss.push(L('your selection', 'tu selección')); if (!a.g2) miss.push(L('two guardians', 'dos guardianes')); if (hk && !a.hw) miss.push(L('your hardware key', 'tu llave física'));
      cls = miss.length >= 2 ? 'ok' : 'info'; en = es = ''; return '<div class="dmsg ' + cls + '" role="status">' + L('The wallet stays closed. Still missing for the attacker: ', 'La cartera sigue cerrada. Al atacante aún le falta: ') + miss.join(' + ') + '.' + (a.sel && !a.file ? L(' Knowing the points is useless without this exact composition.', ' Conocer los puntos no sirve sin esta composición exacta.') : '') + '</div>'; }
    return '<div class="dmsg ' + cls + '" role="status">' + L(en, es) + '</div>'; }
  function factsHTML() { var l = D.last, c = D.cred; return '<dl class="facts" style="margin-top:12px"><dt>' + L('composition', 'composición') + '</dt><dd>' + (D.lost ? L('lost', 'perdida') : A ? esc(P.title) : '—') + '</dd><dt>' + L('selection', 'selección') + '</dt><dd>' + (c ? c.k + L(' ordered points (not stored)', ' puntos ordenados (no se guardan)') : '—') + '</dd>' +
      '<dt>PBKDF2</dt><dd>' + fmtN(ITER) + L(' iterations', ' iteraciones') + (l ? ' · ' + fmtN(l.t.pb, 0) + ' ms' : '') + '</dd><dt>' + L('memory stretch', 'estiramiento') + '</dt><dd>' + (l ? fmtN(l.mem / 1048576) + ' MiB · ' + fmtN(l.rounds) + L(' rounds · ', ' rondas · ') + fmtN(l.t.cx, 0) + ' ms' : '—') + '</dd>' +
      '<dt>' + L('guardians', 'guardianes') + '</dt><dd>' + (c ? '2/3 · ' + c.guardians.map(function (g) { return g.name + ' ' + g.used + '/' + g.max; }).join(' · ') : '—') + '</dd><dt>' + L('hardware key', 'llave física') + '</dt><dd>' + (c ? (c.hk ? L('enrolled (simulated)', 'registrada (simulada)') : L('not enrolled', 'no registrada')) : '—') + '</dd>' +
      '<dt>' + L('recovery', 'recuperación') + '</dt><dd>' + (D.words ? L('12 words, independent envelope', '12 palabras, sobre independiente') : '—') + '</dd><dt>' + L('one full attempt', 'un intento completo') + '</dt><dd>' + (l ? fmtN(l.t.total, 0) + ' ms ' + L('in this browser', 'en este navegador') : '—') + '</dd></dl>'; }
  function shieldDraw(c, w, h, t) { c.fillStyle = '#020104'; c.fillRect(0, 0, w, h);
    var a = D.attack, hk = D.cred ? !!D.cred.hk : D.hwWant, cx = w > 520 ? w * 0.62 : w / 2, cy = w > 520 ? h / 2 : h * 0.58, R = Math.min(w > 520 ? w * 0.5 : w, h) * (w > 520 ? 0.44 : 0.36);
    var rings = [['file', T('music file', 'archivo de música'), a.file], ['sel', T('spectral selection', 'selección espectral'), a.sel], ['cx', T('stretch (PBKDF2 + memory)', 'estiramiento (PBKDF2 + memoria)'), a.off && a.g2], ['g2', T('guardians 2/3', 'guardianes 2/3'), a.g2]];
    if (hk) rings.push(['hw', T('hardware key', 'llave física'), a.hw]);
    rings.forEach(function (r, i) { var rr = R * (0.32 + 0.68 * (i + 1) / rings.length), br = !!r[2]; c.lineWidth = 7; c.strokeStyle = br ? 'rgba(251,113,133,.85)' : 'rgba(52,211,153,.85)'; c.shadowColor = c.strokeStyle; c.shadowBlur = br ? 4 : 14 + 6 * Math.sin(t * 2 + i);
      if (br) c.setLineDash([10, 12]); c.beginPath(); c.arc(cx, cy, rr, 0, 7); c.stroke(); c.setLineDash([]); c.shadowBlur = 0;
      c.fillStyle = br ? '#fecdd3' : '#a7f3d0'; c.font = '600 11px ui-monospace,monospace'; c.fillText((br ? '✗ ' : '✓ ') + (i + 1) + ' ' + r[1], 10, 18 + i * 16); c.fillStyle = br ? '#fb7185' : '#34d399'; c.fillText(String(i + 1), cx + rr * 0.707 - 3, cy - rr * 0.707 + 4); });
    var W = D.wallet, open = a.file && a.sel && a.g2 && (!hk || a.hw); c.fillStyle = open ? '#fb7185' : '#d946ef'; c.shadowColor = c.fillStyle; c.shadowBlur = 24; c.beginPath(); c.arc(cx, cy, R * 0.16, 0, 7); c.fill(); c.shadowBlur = 0;
    c.fillStyle = '#fff'; c.font = '700 12px ui-monospace,monospace'; c.textAlign = 'center'; c.fillText(open ? T('OPEN', 'ABIERTA') : T('wallet', 'cartera'), cx, cy + 4); c.textAlign = 'left';
    c.fillStyle = '#fde68a'; c.font = '600 11px ui-monospace,monospace'; c.fillText(T('outside every ring: paper recovery words', 'fuera de todos los anillos: palabras de recuperación en papel'), 10, h - 10); }

  // ------------------------------------------------------------------ DEMO render + actions
  function canGo(n) { if (n <= 2 || n === 11) return true; if (n === 3 || n === 4) return !!A && !D.lost; if (n === 5) return D.sel.length >= 4 || !!D.cred; if (n === 6) return !!D.K || !!D.wallet; if (n === 7) return !!D.wallet; return !!(D.wallet && D.wallet.env1); }
  function why(n) { return n <= 4 ? L('Load or compose a composition first (steps 1–2).', 'Carga o compón primero una composición (pasos 1–2).') : n === 5 ? L('Select at least 4 points first (step 4).', 'Selecciona primero al menos 4 puntos (paso 4).') : n === 6 ? L('Run the processing first (step 5).', 'Ejecuta primero el procesamiento (paso 5).') : n === 7 ? L('Create the credential first (step 6).', 'Crea primero la credencial (paso 6).') : L('Lock the wallet first (step 7).', 'Bloquea primero la cartera (paso 7).'); }
  function render() {
    var nav = $('skSteps'), st = $('skStage'); if (!nav || !st) return;
    nav.innerHTML = STEPS.map(function (s) { var cls = D.done[s[0]] ? 'done' : ''; return '<li><button type="button" data-a="step" data-v="' + s[0] + '" class="' + cls + '"' + (D.step === s[0] ? ' aria-current="step"' : '') + '><i>' + (D.done[s[0]] ? '✓' : s[0]) + '</i><span>' + L(s[1], s[2]) + '</span></button></li>'; }).join('');
    var s = STEPS[D.step - 1];
    st.innerHTML = '<div class="tagrow"><span class="lb demo">' + L('DEMO · test values · memory only', 'DEMO · valores de prueba · solo en memoria') + '</span><span class="lb sim">' + L('no real keys · no real funds · no network', 'sin claves reales · sin fondos reales · sin red') + '</span></div>' +
      '<h3>' + s[0] + ' · ' + L(s[1], s[2]) + '</h3>' + stepBody(D.step) + msgHTML() +
      '<div class="dnav"><button type="button" class="btn3" data-a="prev"' + (D.step > 1 ? '' : ' disabled') + '>← ' + L('Back', 'Atrás') + '</button><button type="button" class="btn3 warnb" data-a="reset">' + L('Reset the DEMO', 'Reiniciar la DEMO') + '</button><button type="button" class="btn3 pri" data-a="next"' + (D.step < 11 ? '' : ' disabled') + '>' + L('Next', 'Siguiente') + ' →</button></div>';
    if ($('skGrid')) gridSetup(); if ($('skCx')) scene($('skCx'), cxDraw); if ($('skShield')) scene($('skShield'), shieldDraw);
    if (A === null && LOADSEQ && document.getElementById('skBusy') && !document.getElementById('skBusy').hidden) setBusy(document.getElementById('skBusy').innerHTML);
  }
  function go(n) { n = Math.max(1, Math.min(11, n)); if (!canGo(n)) { D.msg = ['info', why(n)]; return render(); } D.step = n; D.msg = null; if (n === 8 || n === 9) { if (!D.selU) D.selU = []; } render();
    var st = $('skStage'); if (st && st.getBoundingClientRect().top < 0) st.scrollIntoView({ block: 'start', behavior: RM ? 'auto' : 'smooth' }); }
  function onComposition() { if (A) { D.done[1] = true; if (P.kind === 'buf' && GEN) D.done[2] = true; } paintTransport(); render(); }
  async function act(a, v, el) {
    if (a === 'step') return go(+v); if (a === 'next') return go(D.step + 1); if (a === 'prev') return go(D.step - 1);
    if (a === 'reset') { P.stop(); demoWipe(); var keepView = D.view; D = demoNew(); D.view = keepView; D.adv = function () { return document.body.classList.contains('adv'); }; RUN.stages = {}; CXV.touch = null; CXV.phase = ''; if (A) D.done[1] = true; toast(L('DEMO reset: every demo secret was erased from memory.', 'DEMO reiniciada: se borraron de la memoria todos los secretos de demo.')); return render(); }
    if (a === 'go') { var s = $('studio'); if (s) s.scrollIntoView({ behavior: RM ? 'auto' : 'smooth' }); return; }
    if (a === 'orig') { var t = TRACKS[+v]; if (!t) return; if (D.cred && !D.lost) { D.msg = ['info', L('Changing the composition after creating the credential means the music path can no longer open this wallet — exactly like losing the file. Reset the DEMO to start over.', 'Cambiar la composición después de crear la credencial hace que la vía musical ya no pueda abrir esta cartera, igual que perder el archivo. Reinicia la DEMO para empezar de nuevo.')]; render(); }
      return loadOriginal(t); }
    if (a === 'compose') return compose();
    if (a === 'play') { return P.playing ? P.pause() : P.play(); }
    if (a === 'wav') { if (!P.buf) return; var u = URL.createObjectURL(wav(P.buf)), l = document.createElement('a'); l.href = u; l.download = 'spectralkey-demo-composition.wav'; document.body.appendChild(l); l.click(); l.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000); return; }
    if (a === 'gview') { D.view = v; return render(); }
    if (a === 'undo') { D.sel.pop(); return render(); } if (a === 'clear') { D.sel = []; return render(); }
    if (a === 'undoU') { D.selU.pop(); return render(); } if (a === 'clearU') { D.selU = []; return render(); }
    if (a === 'hw') { D.hwWant = !!el.checked; return; }
    if (a === 'saved') { D.saved = !!el.checked; return render(); }
    if (a === 'att') { D.attack[v] = !D.attack[v]; return render(); }
    if (a === 'cheat') { if (!D.cheat) return; D.msg = ['info', L('Original selection (shown only because this is a DEMO; a real system never stores it): ', 'Selección original (se muestra solo porque es una DEMO; un sistema real nunca la guarda): ') + D.cheat.map(function (p, i) { return (i + 1) + '→' + L('col ', 'col ') + (p.c + 1) + ' / ' + L('band ', 'banda ') + (p.r + 1); }).join(', ')]; return render(); }
    if (a === 'fillw') { var ta = $('skWords'); if (ta && D.words) ta.value = D.words.join(' '); return; }
    if (a === 'run') {
      if (RUN.on || D.cred || D.sel.length < 4 || !A) return; RUN.on = true; RUN.stages = {}; render();
      try { var salt = rnd(16), Gk = rnd(32), shares = split2of3(Gk);
        var cred = { salt: salt, G: Gk, shares: shares, hk: D.hwWant ? rnd(32) : null, k: D.sel.length, guardians: [{ i: 0, name: 'Guardian A', used: 0, max: 5 }, { i: 1, name: 'Guardian B', used: 0, max: 5 }, { i: 2, name: 'Guardian C', used: 0, max: 5 }] };
        var K = await derive(D.sel, cred, 'create');
        cred.guardians.forEach(function (g) { g.used = 0; });   // enrolment does not count as an attempt
        D.cred = cred; D.K = K; D.cheat = D.sel.map(function (p) { return { c: p.c, r: p.r }; }); D.done[4] = true; D.done[5] = true;
        D.msg = ['ok', L('Key derived in ', 'Clave derivada en ') + fmtN(D.last.t.total, 0) + L(' ms. Next: create the credential.', ' ms. Siguiente: crear la credencial.')];
      } catch (e) { D.msg = ['bad', L('The pipeline failed: ', 'El proceso falló: ') + esc(e && e.message || 'error')]; }
      RUN.on = false; return render(); }
    if (a === 'mkcred') { if (D.wallet || !D.K) return; D.wallet = await newWallet(); var w = []; var rb = rnd(12); for (var i = 0; i < 12; i++) w.push(WORDS[rb[i]]); wipe(rb); D.words = w; D.done[6] = true;
      D.msg = ['ok', L('Credential and virtual wallet created. Write the 12 words down, then lock the wallet.', 'Credencial y cartera virtual creadas. Apunta las 12 palabras y después bloquea la cartera.')]; return render(); }
    if (a === 'lock') { var W = D.wallet; if (!W || !D.K || RUN.on) return; RUN.on = true; D.msg = ['info', L('Encrypting the wallet secret and the recovery envelope (PBKDF2 × ', 'Cifrando el secreto de la cartera y el sobre de recuperación (PBKDF2 × ') + fmtN(ITER) + ')…']; render();
      try {
      var iv = rnd(12), ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv, additionalData: aad() }, D.K, W.seed);
      var s2 = rnd(16), k2 = await aesKey(await pbkdf2(enc.encode(D.words.join(' ')), s2, ITER)), iv2 = rnd(12), ct2 = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv2, additionalData: aad() }, k2, W.seed);
      W.env1 = { iv: iv, ct: ct }; W.env2 = { iv: iv2, ct: ct2, salt: s2 }; W.locked = true; D.K = null; D.sel = []; D.selU = []; D.done[7] = true;
      D.msg = ['ok', L('Locked. The key and your selection were erased; only the encrypted envelopes remain. Go to step 8 and unlock it with your music.', 'Bloqueada. La clave y tu selección se borraron; solo quedan los sobres cifrados. Ve al paso 8 y desbloquéala con tu música.')];
      } catch (e) { D.msg = ['bad', L('Locking failed: ', 'Falló el bloqueo: ') + esc(e && e.message || 'error')]; }
      RUN.on = false; return render(); }
    if (a === 'relock') { var W2 = D.wallet; if (W2 && W2.env1) { W2.locked = true; D.selU = []; D.msg = ['ok', L('Locked again.', 'Bloqueada de nuevo.')]; } return render(); }
    if (a === 'unlock' || a === 'wrong') { var W3 = D.wallet; if (!W3 || !W3.env1 || RUN.on || D.lost) return;
      if (a === 'wrong') { var base = (D.cheat || []).map(function (p) { return { c: p.c, r: p.r }; }); if (base.length < 4) return; var j = Math.floor(rnd(1)[0] / 256 * base.length), q = base[j]; q.r = q.r > 0 ? q.r - 1 : q.r + 1; D.selU = base; }
      if (D.selU.length < 4) return; RUN.on = true; RUN.stages = {}; render();
      try { var K2 = await derive(D.selU, D.cred, a);
        try { var pt = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: W3.env1.iv, additionalData: aad() }, K2, W3.env1.ct)); var ok = hx(pt) === hx(W3.seed); wipe(pt);
          W3.locked = !ok; D.cred.guardians.forEach(function (g) { g.used = 0; }); D.done[8] = true; D.msg = ['ok', L('Unlocked: the same points re-created the same key and AES-GCM authenticated the envelope. Guardians reset their attempt counters after a success.', 'Desbloqueada: los mismos puntos recrearon la misma clave y AES-GCM autenticó el sobre. Los guardianes reinician sus contadores tras un acierto.')]; }
        catch (e2) { D.done[9] = D.done[9] || D.step === 9 || a === 'wrong'; var left = Math.min.apply(null, D.cred.guardians.map(function (g) { return g.max - g.used; }));
          D.msg = ['bad', L('Refused: AES-GCM authentication failed — a wrong selection produces a different key and nothing is decrypted. ', 'Rechazado: falló la autenticación AES-GCM; una selección incorrecta produce otra clave y no se descifra nada. ') + L('This attempt cost ', 'Este intento costó ') + fmtN(D.last.t.total, 0) + ' ms. ' + L('Guardian attempts left: ', 'Intentos restantes de los guardianes: ') + D.cred.guardians.map(function (g) { return g.name.slice(-1) + ' ' + (g.max - g.used); }).join(' · ') + '.'];
          stage('kd', 'fail', L('wrong key → GCM tag mismatch', 'clave errónea → etiqueta GCM no coincide')); }
      } catch (e) { D.msg = ['bad', e && e.lock ? L('Locked out: the guardians stopped answering after too many attempts. Only the recovery words can open the wallet now (step 10).', 'Bloqueo: los guardianes dejaron de responder tras demasiados intentos. Ahora solo las palabras de recuperación pueden abrir la cartera (paso 10).') : L('Error: ', 'Error: ') + esc(e && e.message || 'error')]; }
      RUN.on = false; var keepStages = RUN.stages; render(); RUN.stages = keepStages; return; }
    if (a === 'lose') { P.unload(); A = null; GEN = null; LOADSEQ++; D.lost = true; D.selU = []; D.done[10] = D.done[10] || false; D.msg = ['bad', L('The music file is gone. The music path can no longer open this wallet: use the recovery words below.', 'El archivo de música ya no existe. La vía musical ya no puede abrir esta cartera: usa las palabras de recuperación de abajo.')]; return render(); }
    if (a === 'recover') { var W4 = D.wallet, ta2 = $('skWords'); if (!W4 || !W4.env2 || RUN.on) return; var words = (ta2 && ta2.value || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
      if (words.length !== 12) { D.msg = ['bad', L('Enter exactly 12 words.', 'Introduce exactamente 12 palabras.')]; return render(); }
      RUN.on = true; D.msg = ['info', L('Deriving the recovery key (PBKDF2 × ', 'Derivando la clave de recuperación (PBKDF2 × ') + fmtN(ITER) + ')…']; render();
      try { var k3 = await aesKey(await pbkdf2(enc.encode(words.join(' ')), W4.env2.salt, ITER)); var pt2 = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: W4.env2.iv, additionalData: aad() }, k3, W4.env2.ct)); var ok2 = hx(pt2) === hx(W4.seed); wipe(pt2);
        W4.locked = !ok2; D.done[10] = true; D.msg = ['ok', L('Recovered with the paper words alone: the same wallet (same fingerprint), without the music, the guardians or the hardware key. In a real wallet you would now set up a new composition.', 'Recuperada solo con las palabras en papel: la misma cartera (misma huella), sin la música, los guardianes ni la llave física. En una cartera real ahora configurarías una composición nueva.')]; }
      catch (e3) { D.msg = ['bad', L('Wrong recovery words: AES-GCM authentication failed, nothing was decrypted.', 'Palabras de recuperación incorrectas: falló la autenticación AES-GCM, no se descifró nada.')]; }
      RUN.on = false; return render(); }
  }
  function wireDemo() {
    var box = $('demo'); if (!box) return;
    box.addEventListener('click', function (e) { var b = e.target.closest('[data-a]'); if (!b || b.disabled || b.matches('input')) return; e.preventDefault(); act(b.dataset.a, b.dataset.v, b); });
    box.addEventListener('change', function (e) { var t = e.target; if (!t.matches('[data-a]')) return; if (t.type === 'file') { var f = t.files && t.files[0]; t.value = ''; if (D.cred && !D.lost) D.msg = ['info', L('A new composition cannot open the wallet locked with the previous one. Reset the DEMO to start over.', 'Una composición nueva no puede abrir la cartera bloqueada con la anterior. Reinicia la DEMO para empezar de nuevo.')]; return loadLocal(f); } act(t.dataset.a, t.value, t); });
    addEventListener('pagehide', function () { demoWipe(); });
    render();
  }

  // ------------------------------------------------------------------ brute-force calculator
  function calc() { var el = $('skCalc'); if (!el) return; var rate = Math.pow(10, +$('skRate').value), k = +$('skK').value;
    $('skRateV').textContent = rate >= 1e9 ? (rate / 1e9).toFixed(0) + ' G' : rate >= 1e6 ? (rate / 1e6).toFixed(0) + ' M' : rate >= 1e3 ? (rate / 1e3).toFixed(0) + ' k' : rate.toFixed(0); $('skKV').textContent = k;
    var sel = 0; for (var i = 0; i < k; i++) sel += Math.log2(160 - i);
    var rows = [[T('8-character password (94 symbols, upper bound)', 'Contraseña de 8 caracteres (94 símbolos, cota superior)'), 8 * Math.log2(94), '#fb7185'],
      [T(k + ' ordered spectral points of 160 (upper bound)', k + ' puntos espectrales ordenados de 160 (cota superior)'), sel, '#fbbf24'],
      [T('12 random words from a 256-word list (this DEMO)', '12 palabras al azar de una lista de 256 (esta DEMO)'), 96, '#a78bfa'],
      [T('256-bit secret generated by the device', 'Secreto de 256 bits generado por el dispositivo'), 256, '#34d399']];
    function yrs(bits) { var s = Math.pow(2, bits - 1) / rate, y = s / 31557600; return y; }
    function fmtY(y) { if (y < 1 / 31557600) return T('instant', 'instantáneo'); if (y < 1 / 365.25 / 24) return Math.max(1, Math.round(y * 31557600)) + ' s'; if (y < 1 / 365.25) return (y * 365.25 * 24).toFixed(1) + ' h'; if (y < 1) return (y * 365.25).toFixed(1) + T(' days', ' días'); if (y < 1e6) return fmtN(y, 0) + T(' years', ' años'); return '10^' + Math.log10(y).toFixed(0) + T(' years', ' años'); }
    el.innerHTML = rows.map(function (r) { var y = yrs(r[1]), wd = Math.max(2, Math.min(100, (Math.log10(Math.max(y, 1e-9)) + 9) / 90 * 100)); return '<div class="r"><div class="t">' + esc(r[0]) + '<span>' + r[1].toFixed(1) + ' bits · ' + fmtY(y) + '</span></div><div class="g"><i style="width:' + wd + '%;background:' + r[2] + '"></i></div></div>'; }).join('') +
      '<p class="dim" style="margin:6px 0 0">' + L('Time to search half of the space offline at the chosen speed. Upper bounds: human choices are far weaker, and an AI tries the likely ones first. With guardians online, an attacker gets ', 'Tiempo para recorrer la mitad del espacio sin conexión a la velocidad elegida. Son cotas superiores: las elecciones humanas son mucho más débiles y una IA prueba antes las probables. Con guardianes en línea, el atacante solo tiene ') + '<b>' + L('5 attempts', '5 intentos') + '</b>' + L(' before lockout, whatever its speed.', ' antes del bloqueo, sea cual sea su velocidad.') + (D.last ? L(' Your own DEMO attempt cost ', ' Tu propio intento en la DEMO costó ') + fmtN(D.last.t.total, 0) + L(' ms of real computation in this browser.', ' ms de cálculo real en este navegador.') : '') + '</p>'; }

  // ------------------------------------------------------------------ boot
  function setMode(m) { document.body.classList.toggle('adv', m === 'adv'); try { localStorage.setItem('sk-mode', m); } catch (e) {} document.querySelectorAll('[data-mode]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.mode === m)); }); render(); }
  function boot() {
    V.boot('ecosystem');
    var m = 'basic'; try { m = localStorage.getItem('sk-mode') === 'adv' ? 'adv' : 'basic'; } catch (e) {} setMode(m);
    document.addEventListener('click', function (e) { var b = e.target.closest('[data-mode]'); if (b) setMode(b.dataset.mode); });
    if ($('skHero')) V.scene($('skHero'), hero);
    viewLoop(); cineSetup(); wireDemo();
    // studio controls
    var vb = $('skViews'); if (vb) vb.addEventListener('click', function (e) { var b = e.target.closest('button[data-view]'); if (!b) return; VIEW = b.dataset.view; vb.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-selected', String(x === b)); }); });
    $('skPlay').addEventListener('click', function () { P.playing ? P.pause() : P.play(); });
    var sk = $('skSeek'); sk.addEventListener('pointerdown', function (e) { if (!P.dur) return; var r = sk.getBoundingClientRect(); P.seek((e.clientX - r.left) / r.width * P.dur); });
    sk.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight') P.seek(P.time() + 5); if (e.key === 'ArrowLeft') P.seek(P.time() - 5); });
    $('skVol').addEventListener('input', function (e) { VOL = +e.target.value; if (OUT) OUT.gain.value = VOL; });
    $('skTracks').addEventListener('click', function (e) { var b = e.target.closest('[data-a="orig"]'); if (b) act('orig', b.dataset.v); });
    $('skFile').addEventListener('change', function (e) { var f = e.target.files && e.target.files[0]; e.target.value = ''; loadLocal(f); });
    $('skGen').addEventListener('click', function () { compose(); });
    $('skWav').addEventListener('click', function () { act('wav'); });
    ['skRate', 'skK'].forEach(function (id) { var x = $(id); if (x) x.addEventListener('input', calc); }); calc();
    document.addEventListener('sost:lang', function () { render(); calc(); paintTransport(); paintTracks(); });
    loadManifest().then(render); paintTransport();
  }
  U.sk = { boot: boot, _D: function () { return D; }, _A: function () { return A; }, _P: P };
})(window);
