// SOST V17 — the ONE site-wide status banner and the shared source of V17 facts (27-Nov-2026).
//
// Every page that loads this file gets exactly one banner; pages that want the facts (V17 page, upgrade guide, News,
// Home) read window.SOST_V17 instead of hard-coding them. The file name is kept because ~60 pages already load it.
// History: the V30000 (#30,000) notice lives at sost-v30000-history.html; the withdrawn #40,000 plan is archived in
// News › Historical Network Upgrades (marked SUPERSEDED).
//
// STATUS is changed BY HAND together with an authorised release, never automatically by block height:
//   IN DEVELOPMENT | RELEASE READY | ACTIVATION SCHEDULED | ACTIVE
//
// Placement: inside <div id="sost-v16-notice-mount"></div> when the page has one (Explorer, Wallet),
// otherwise under the page header. Collapsed by default; "Details" opens what is active / in development.

(function () {
  'use strict';
  if (window.__sostV16NoticeInjected) return;
  window.__sostV16NoticeInjected = true;

  var V17 = window.SOST_V17 = Object.freeze({
    target: 45000,
    previousTarget: 40000,                 // withdrawn 26-Nov-2026
    status: 'IN DEVELOPMENT',
    statusLong: 'IN DEVELOPMENT — NOT ACTIVE',
    released: false,                       // no official V17 binaries, tag or checksums exist
    candidate: 'RC17',                     // main V17 candidate (07-Dec-2026): in validation, not frozen, not a release
    altTarget: 50000,                      // owner 05-Dec-2026: #45,000 preferred, #50,000 alternative; security before any date
    securityHold: true,                    // activation on hold until the post-quantum / post-AI security review is complete
    allocation: [                          // PROPOSED V17 allocation of the block subsidy
      { pct: 70, key: 'pow', label: 'PoW', long: 'Proof-of-Work miners (+ all fees)' },
      { pct: 5,  key: 'dtd', label: 'DTD', long: 'Deterministic Token Distribution' },
      { pct: 5,  key: 'jackpot', label: 'Jackpot', long: 'Jackpot (uniform among eligible miners, resolved by a VDF)' },
      { pct: 20, key: 'uc', label: 'Useful Compute', long: 'Useful Compute Vault (consensus balance, no key; spending OFF)' }
    ],
    today: '50% miner / 50% DTD (V16 rules)',
    maxSupply: '4,669,201.54789641',
    maturity: { participant: 1000, other: 5000 },
    lines: [                               // V17 strategic direction (announcement 27-Nov-2026)
      { key: 'uc', label: 'SOST Autonomous Useful Compute', status: 'LAB TESTING' },
      { key: 'aegis', label: 'SOST AEGIS — Dynamic Adaptive Security', status: 'PROTOTYPE IN VALIDATION' },
      { key: 'bridge', label: 'SOST–wSOST Atomic Bridge', status: 'REAL FUNDS: NO-GO' },
      { key: 'pq', label: 'Post-Quantum & Post-AI Security', status: 'TOP PRIORITY · LAB' }
    ],
    // Progress equalizer (owner 05-Dec-2026). Each bar = milestones COMPLETED with verifiable evidence / milestones on the
    // published roadmap. Not a percentage of finished work and not a time estimate. Updated BY HAND with the evidence.
    progress: [
      { key: 'pq', label: 'Post-Quantum\nPost-AI', long: 'Post-Quantum & Post-AI signatures', state: 'LAB', m: [
        ['Cryptographic inventory of the candidate', 1], ['Public-key exposure measured on the public chain (re-measured every 6 h)', 1],
        ['NIST test vectors: ML-DSA and SLH-DSA', 1], ['ML-DSA cross-test between two independent implementations', 1],
        ['SLH-DSA cross-test between two independent implementations', 1], ['Size, CPU, RAM and sync measurements (lab: 34 KB blocks, ~25 blocks/s sync)', 1],
        ['Architecture decision: every signature of a profile is mandatory, two independent families for long-term custody (decided, in the candidate)', 1], ['Post-quantum addresses and transactions, no downgrade path (lab tests passed)', 1],
        ['Post-quantum wallets: command-line wallet and web wallet signing in a real browser, accepted by a V17 devnet node (lab tests passed, 7/7)', 1], ['Change to a fresh address by default, classical and post-quantum, recoverable from the backup (lab tests passed)', 1], ['SbPoW: separate block-signing, mining-identity, reward and custody keys (lab tests passed)', 1],
        ['Voluntary migration of existing coins to post-quantum addresses (lab tests passed)', 1], ['Adversarial validation', 0]] },
      { key: 'aegis', label: 'AEGIS', long: 'SOST AEGIS — Dynamic Adaptive Security', state: 'PARTLY LIVE', m: [
        ['WATCH network monitor (every 5 min, read-only)', 1], ['Quantum-exposure monitor', 1], ['Secret scanning on every GitHub push', 1],
        ['Full test suite mandatory in CI', 1], ['Health-monitor SSH hardening', 1], ['Daily vulnerability watch (OSV, CISA KEV, NVD)', 1],
        ['Second independent observer (hourly, outside the lab machine, read-only)', 1], ['Continuous fuzzing (daily campaign; first run 112 million inputs, 0 crashes)', 1], ['SENTRY review of every change (automatic on every push, deterministic)', 1], ['Security Control Room (lab tests passed)', 1],
        ['Entropy and signature nonce-reuse watch (lab tests passed)', 1], ['Release mirror watch against the signed manifest (lab tests passed)', 1],
        ['Coordinated disclosure process (published, with RFC 9116 security.txt)', 1]] },
      { key: 'v17', label: 'V17 core', long: 'V17 candidate (' + 'RC21' + ')', state: 'VALIDATION', m: [
        ['Regression battery 231/231, also with release switches (RC21)', 1], ['Reproducible build (RC21)', 1], ['Replay from genesis, 35,815 blocks, identical to the running network (RC21)', 1], ['Shadow fork on a real copy of mainnet (RC21, 31/31)', 1], ['Devnet end-to-end suite: DTD, Jackpot, post-quantum migration (RC21, 54/54)', 1],
        ['Post-quantum signed official binaries: ML-DSA-87 + SLH-DSA (lab tests passed)', 1],
        ['Full sync from genesis to the mainnet tip (RC18, 35,814 blocks, 0 rejections)', 1], ['Network partition, flood and 10,000-block deep-reorg recovery tests (lab tests passed)', 1], ['Survival: 90% of nodes killed, network keeps running and resyncs from local seeds only (devnet 7/7)', 1], ['Post-quantum security gate', 0], ['Consensus freeze', 0], ['Official release', 0], ['Activation', 0]] },
      { key: 'stark', label: 'STARK', long: 'SOST STARK Engine and ML-Root (research track)', state: 'LAB', m: [
        ['SOST-P2 algebraic hash with own constants and invariant-subspace check (lab 21/21)', 1], ['Proof engine with both hashes (lab 49/49)', 1],
        ['Recursive verifier: the verifier runs inside the proof machine (lab 16/16)', 1], ['Soundness fix found in-house: every column now proven low-degree (lab 26/26)', 1],
        ['Aggregation tree: one final proof of 265 KB, verified in 12 ms with 8 threads (lab 13/13)', 1], ['Distributed proving across independent computers, no trusted coordinator: separate processes, final proof byte-identical, 7 attacks rejected (lab 16/16)', 1], ['Production beacon prover: beacons produced and accepted automatically on a V17 devnet (11/11)', 1],
        ['Zero-knowledge mode (lab 20/20)', 1], ['ML-Root beacon in the V17 candidate consensus (devnet 20/20, switch OFF)', 1],
        ['Final ML-Root parameters (reads per step, memory, delay)', 0], ['Security levels 128/192/256 and accumulated recursion analysis, 13 profiles measured', 1], ['Independent review', 0], ['External audit', 0]] },
      { key: 'vdf', label: 'Jackpot VDF', long: 'Entropic Reward (Jackpot and DTD) resolved by a VDF', state: 'IN CANDIDATE', m: [
        ['VDF implementation', 1], ['VDF tests', 1], ['Included in the V17 candidate', 1], ['DTD also VDF-resolved and uniform among eligible miners (lab branch, independent audit passed)', 1], ['Hybrid rule: winner bound to both the VDF and the ML-Root/STARK beacon (V17 candidate, devnet 20/20, switch OFF on mainnet)', 1], ['Independent review', 0], ['Activation', 0]] },
      { key: 'uc', label: 'Compute', long: 'SOST Autonomous Useful Compute', state: 'LAB', m: [
        ['Useful Compute market (lab)', 1], ['Wallet-signed jobs on a 3-node devnet', 1], ['CPU ONLY / GPU ONLY / FULL executor on real hardware', 1],
        ['Included in the V17 candidate', 1], ['Customers protected when a provider withholds its result: automatic dispute (lab tests passed, 95/95)', 1], ['Public testnet', 0], ['Real commercial payments', 0]] },
      { key: 'bridge', label: 'Bridge', long: 'SOST–wSOST Atomic Bridge', state: 'LAB · NO REAL FUNDS', m: [
        ['1:1 mint/burn contracts (lab)', 1], ['Keyless relay end-to-end (lab)', 1], ['Contract size and limit checks (lab)', 1],
        ['Integration into the V17 candidate: keyless, closed on mainnet (candidate tests passed)', 1], ['Contract test suite 207/207 (lab)', 1],
        ['Full end-to-end devnet test of the keyless bridge on the V17 candidate (61/61)', 1], ['Critical reviews closed', 0], ['Real funds', 0]] },
      { key: 'ua', label: 'Assets', long: 'Universal Assets', state: 'ISSUANCE OFF', m: [
        ['Issuance, freeze and recovery rules', 1], ['Included in the V17 candidate', 1], ['Studio simulator on the web', 1], ['Keyless opening gate: only miner signalling can open it, no administrative keys (devnet tests passed, 28/28)', 1],
        ['Regulatory GO', 0], ['Public issuance', 0]] },
      { key: 'sk', label: 'SpectralKey', long: 'SpectralKey — Powered by ConvergenceX', state: 'LAB', m: [
        ['Research prototype', 1], ['Web Studio demo', 1], ['Post-quantum key wrap with ML-KEM-1024 (lab tests passed, 18/18)', 1],
        ['Decentralised attempt limiting on a devnet (lab tests passed)', 1], ['Zero-knowledge proofs (lab tests passed)', 1],
        ['Zero-knowledge integrated into authentication (lab 18/18, browser 18/18)', 1], ['End-to-end authentication validated on a real V17 devnet node (14/14)', 1], ['Zero-knowledge STARK membership proof, no trusted setup, no elliptic curves (lab 29/29)', 1], ['Native SpectralKey STARK tool: anonymous signal, double-vote detection (14/14)', 1], ['Security criteria met', 0],
        ['Wallet integration', 0]] }
    ],
    bridgeLevels: [2000, 20000, 200000],
    computeModes: ['CPU ONLY', 'GPU ONLY', 'FULL / HYBRID'],   // mandatory design requirement; not yet operational    // PROPOSED renewable live-exposure levels (SOST); not production limits
    links: { explore: 'sost-v17.html', guide: 'sost-v17-upgrade.html', news: 'news.html#v17-strategic-direction', compute: 'sost-autonomous-compute.html' }
  });

  function fmt(n) { return Number(n).toLocaleString('en-US'); }

  var CSS = '' +
'@font-face{font-family:"SOST V17 Motto";src:url("/fonts/goldman-700-latin.woff2") format("woff2");font-weight:700;font-display:swap}' +
'.sost-v17-motto{text-align:center;padding:14px 14px 12px;margin:4px 0 6px;border-top:1px solid rgba(148,163,184,.14);border-bottom:1px solid rgba(148,163,184,.14);background:radial-gradient(ellipse at center,rgba(251,191,36,.08),transparent 70%)}' +
'.sost-v17-motto .k{display:block;font:700 11px/1 "SOST V17 Motto","Space Grotesk",sans-serif;letter-spacing:.42em;color:#94a3b8;margin-bottom:8px}' +
'.sost-v17-motto .m{display:block;font:700 clamp(24px,4.4vw,50px)/1.08 "SOST V17 Motto","Space Grotesk",sans-serif;letter-spacing:.04em;text-transform:uppercase;' +
'background:linear-gradient(90deg,#fbbf24 0%,#fde68a 18%,#f472b6 38%,#a78bfa 55%,#38bdf8 72%,#34d399 88%,#fbbf24 100%);background-size:220% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;' +
'filter:drop-shadow(0 0 14px rgba(251,191,36,.22));animation:sostV17Motto 9s linear infinite}' +
'.sost-v17-motto .s{display:block;margin-top:8px;font-size:clamp(11px,1.2vw,13.5px);color:#cbd5e1;letter-spacing:.02em}' +
'@keyframes sostV17Motto{0%{background-position:0% 50%}100%{background-position:220% 50%}}' +
'@media (prefers-reduced-motion:reduce){.sost-v17-motto .m{animation:none}}' +
'.sost-v17{max-width:1400px;margin:10px auto;border:1px solid rgba(56,189,248,.38);border-radius:14px;' +
'  background:linear-gradient(135deg,rgba(8,14,30,.97),rgba(10,8,24,.97));color:#e6ecf5;' +
'  font:13px/1.55 Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;box-shadow:0 0 0 1px rgba(139,92,246,.12) inset,0 6px 28px rgba(2,8,23,.45)}' +
'.sost-v17 *{box-sizing:border-box}' +
'.sost-v17-row{display:flex;align-items:center;gap:10px 14px;flex-wrap:wrap;padding:11px 14px}' +
'.sost-v17-sig{flex:0 0 auto;width:30px;height:30px;display:block}' +
'.sost-v17-title{font-weight:800;letter-spacing:.4px;color:#fff;font-size:13.5px;white-space:nowrap}' +
'.sost-v17-title em{font-style:normal;color:#5eead4}' +
'.sost-v17-chip{flex:0 0 auto;padding:3px 10px;border-radius:999px;font-size:10.5px;font-weight:800;letter-spacing:1px;' +
'  border:1px solid #f59e0b;color:#fcd34d;background:rgba(245,158,11,.10);white-space:nowrap}' +
'.sost-v17-chip.active{border-color:#22c55e;color:#4ade80;background:rgba(34,197,94,.10)}' +
'.sost-v17-alloc{display:flex;align-items:center;gap:6px;flex-wrap:wrap}' +
'.sost-v17-alloc .k{font-size:10px;letter-spacing:.8px;color:#94a3b8;text-transform:uppercase;margin-right:2px}' +
'.sost-v17-pill{padding:2px 8px;border-radius:7px;font-size:11.5px;font-weight:700;color:#e2e8f0;background:rgba(148,163,184,.10);' +
'  border:1px solid rgba(148,163,184,.22);white-space:nowrap;font-variant-numeric:tabular-nums}' +
'.sost-v17-pill b{color:#fff}' +
'.sost-v17-pill.uc{border-color:rgba(94,234,212,.45);background:rgba(94,234,212,.08)}' +
'.sost-v17-pill.uc b{color:#5eead4}' +
'.sost-v17-sp{flex:1 1 auto}' +
'.sost-v17-links{display:flex;gap:7px;flex-wrap:wrap}' +
'.sost-v17-links a,.sost-v17-more{display:inline-flex;align-items:center;padding:5px 11px;border-radius:999px;' +
'  border:1px solid rgba(56,189,248,.5);color:#7dd3fc;text-decoration:none;font:700 11.5px/1.2 inherit;background:rgba(56,189,248,.06);cursor:pointer;white-space:nowrap}' +
'.sost-v17-links a:hover,.sost-v17-more:hover{background:rgba(56,189,248,.16)}' +
'.sost-v17-more{border-color:rgba(148,163,184,.4);color:#cbd5e1;background:transparent}' +
'.sost-v17-more i{display:inline-block;font-style:normal;margin-left:4px;transition:transform .15s}' +
'.sost-v17-more[aria-expanded="true"] i{transform:rotate(180deg)}' +
'.sost-v17-links a:focus-visible,.sost-v17-more:focus-visible{outline:2px solid #5eead4;outline-offset:2px}' +
'.sost-v17-msg{padding:0 14px 11px;color:#cbd5e1;font-size:12.5px}' +
'.sost-v17-msg b{color:#fff}' +
'.sost-v17-live{color:#94a3b8;font-variant-numeric:tabular-nums}' +
'.sost-v17-live b{color:#e2e8f0}' +
'.sost-v17-body{padding:4px 16px 16px;border-top:1px solid rgba(148,163,184,.14)}' +
'.sost-v17-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;margin-top:10px}' +
'.sost-v17-box{padding:10px 12px;border-radius:10px;border:1px solid rgba(148,163,184,.18);background:rgba(15,23,42,.55)}' +
'.sost-v17-box h4{margin:0 0 5px;font-size:11px;letter-spacing:1px;text-transform:uppercase}' +
'.sost-v17-box ul{margin:0;padding-left:16px}.sost-v17-box li{margin:2px 0}' +
'.sost-v17-box.on h4{color:#4ade80}.sost-v17-box.dev h4{color:#fcd34d}.sost-v17-box.off h4{color:#f87171}' +
'.sost-v17-lines{display:flex;gap:6px 8px;flex-wrap:wrap;padding:0 14px 9px}' +
'.sost-v17-line{display:inline-flex;align-items:center;gap:6px;padding:3px 9px;border-radius:8px;font-size:11.5px;font-weight:700;color:#e2e8f0;' +
'  border:1px solid rgba(148,163,184,.22);background:rgba(148,163,184,.07);white-space:nowrap}' +
'.sost-v17-line s{text-decoration:none;font-size:9.5px;letter-spacing:.7px;padding:1px 6px;border-radius:999px;border:1px solid currentColor}' +
'.sost-v17-line.uc{border-color:rgba(94,234,212,.4)}.sost-v17-line.uc s{color:#fcd34d}' +
'.sost-v17-line.aegis{border-color:rgba(167,139,250,.45)}.sost-v17-line.aegis s{color:#c4b5fd}' +
'.sost-v17-line.bridge{border-color:rgba(96,165,250,.45)}.sost-v17-line.bridge s{color:#f87171}' +
'.sost-v17-foot{margin-top:10px;font-size:11px;color:#8b95a5}' +
'.sost-v17-line.pq{border-color:rgba(244,114,182,.5)}.sost-v17-line.pq s{color:#f9a8d4}' +
'.sost-v17-eq{display:flex;align-items:flex-end;gap:10px 14px;flex-wrap:wrap;padding:2px 14px 10px}' +
'.sost-v17-eq .t{flex:0 0 auto;align-self:center;font-size:10px;letter-spacing:.8px;color:#94a3b8;text-transform:uppercase;max-width:120px;line-height:1.3}' +
'.sost-v17-eq .t b{display:block;color:#e2e8f0;letter-spacing:.4px}' +
'.sost-v17-bars{display:flex;align-items:flex-end;gap:7px;flex-wrap:wrap}' +
'.sost-v17-bar{display:flex;flex-direction:column;align-items:center;gap:3px;width:52px;cursor:help;background:none;border:0;padding:0;color:inherit;font:inherit}' +
'.sost-v17-bar .col{display:flex;flex-direction:column-reverse;gap:2px;width:20px}' +
'.sost-v17-bar .seg{flex:none;height:4px;border-radius:2px;background:rgba(148,163,184,.13)}' +
'.sost-v17-bar .seg.on{background:var(--c);box-shadow:0 0 6px var(--c)}' +
'.sost-v17-bar .seg.top{animation:sostEq 1.6s ease-in-out infinite alternate}' +
'.sost-v17-bar .seg.next{animation:sostEqN 1.9s ease-in-out infinite alternate}' +
'.sost-v17-bar .n{font-size:10.5px;font-weight:800;color:#e2e8f0;font-variant-numeric:tabular-nums}' +
'.sost-v17-bar .l{font-size:9.5px;color:#94a3b8;text-align:center;line-height:1.15;white-space:nowrap}.sost-v17-bar .l .ls{display:none}.sost-v17-bar .l .lf{display:block;min-height:2.3em}' +
'.sost-v17-bar:focus-visible{outline:2px solid #5eead4;outline-offset:3px;border-radius:6px}' +
'@keyframes sostEq{from{opacity:1}to{opacity:.55}}@keyframes sostEqN{from{background:rgba(148,163,184,.13)}to{background:rgba(148,163,184,.30)}}' +
'@media (prefers-reduced-motion:reduce){.sost-v17-bar .seg.top,.sost-v17-bar .seg.next{animation:none}}' +
'.sost-v17-prog{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:10px;margin-top:10px}' +
'.sost-v17-prog .p{padding:10px 12px;border-radius:10px;border:1px solid rgba(148,163,184,.18);background:rgba(15,23,42,.55)}' +
'.sost-v17-prog h4{margin:0 0 6px;font-size:11.5px;letter-spacing:.5px;display:flex;justify-content:space-between;gap:8px}' +
'.sost-v17-prog h4 span{color:#94a3b8;font-weight:700;font-size:10px;letter-spacing:.8px}' +
'.sost-v17-prog ul{list-style:none;margin:0;padding:0}.sost-v17-prog li{margin:2px 0;padding-left:18px;position:relative;font-size:12px;color:#94a3b8}' +
'.sost-v17-prog li:before{content:"\\25CB";position:absolute;left:2px;color:#64748b}' +
'.sost-v17-prog li.d{color:#e2e8f0}.sost-v17-prog li.d:before{content:"\\2713";color:#4ade80;font-weight:800}' +
'@media (max-width:640px){.sost-v17-eq{padding:2px 11px 9px}.sost-v17-eq .t{max-width:none;flex-basis:100%}.sost-v17-bars{gap:2px;flex-wrap:nowrap;width:100%}.sost-v17-bar{width:auto;flex:1 1 0;min-width:0}.sost-v17-bar .n{font-size:9.5px;letter-spacing:-.2px}.sost-v17-bar .l{font-size:8.5px;white-space:nowrap}.sost-v17-bar .l .lf{display:none}.sost-v17-bar .l .ls{display:inline}.sost-v17-lines{padding:0 11px 8px}.sost-v17-line{white-space:normal}' +
'  .sost-v17{margin:8px}.sost-v17-row{padding:10px 11px;gap:8px}.sost-v17-title{font-size:12.5px;white-space:normal}' +
'  .sost-v17-sp{display:none}.sost-v17-msg{padding:0 11px 10px;font-size:12px}.sost-v17-body{padding:4px 11px 13px;font-size:12.5px}}';

  var pills = V17.allocation.map(function (a) {
    return '<span class="sost-v17-pill' + (a.key === 'uc' ? ' uc' : '') + '" title="' + a.long + '"><b>' + a.pct + '%</b> ' + a.label + '</span>';
  }).join('');

  var lines = V17.lines.map(function (l) {
    return '<span class="sost-v17-line ' + l.key + '">' + l.label + ' <s>' + l.status + '</s></span>';
  }).join('');

  var COL = { pq: '#f472b6', aegis: '#a78bfa', v17: '#38bdf8', vdf: '#fbbf24', uc: '#5eead4', bridge: '#60a5fa', ua: '#34d399', sk: '#e879f9', stark: '#fb923c' };
  function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); }
    var bars = V17.progress.map(function (p) {
    var done = p.m.filter(function (x) { return x[1]; }).length, tot = p.m.length, lit = done, seg = '';      // one segment per milestone: the lit count IS the number shown
    for (var i = 0; i < tot; i++) seg += '<i class="seg' + (i < lit ? ' on' : '') + (i === lit - 1 ? ' top' : '') + (i === lit ? ' next' : '') + '"></i>';
    var tip = p.long + ' — ' + done + ' of ' + tot + ' milestones completed (' + p.state + ')';
    return '<button type="button" class="sost-v17-bar" style="--c:' + COL[p.key] + '" data-eq="' + p.key + '" title="' + esc(tip) + '" aria-label="' + esc(tip) + '">' +
      '<span class="col" aria-hidden="true">' + seg + '</span><span class="n">' + done + '/' + tot + '</span><span class="l"><span class="lf">' + esc(p.label).split('\n').join('<br>') + '</span><span class="ls">' + esc(({pq:'PQ·AI',aegis:'AEGIS',v17:'Core',stark:'STARK',vdf:'VDF',uc:'Compute',bridge:'Bridge',ua:'Assets',sk:'SK'})[p.key] || p.label) + '</span></span></button>';
  }).join('');
  var prog = V17.progress.map(function (p) {
    var done = p.m.filter(function (x) { return x[1]; }).length;
    return '<div class="p" id="sostV17p-' + p.key + '"><h4 style="color:' + COL[p.key] + '">' + esc(p.long) + ' <span>' + done + '/' + p.m.length + ' &middot; ' + esc(p.state) + '</span></h4><ul>' +
      p.m.map(function (x) { return '<li class="' + (x[1] ? 'd' : '') + '">' + esc(x[0]) + '</li>'; }).join('') + '</ul></div>';
  }).join('');

  var HTML = '' +
'<div class="sost-v17" role="region" aria-label="SOST V17 status: target block ' + fmt(V17.target) + ', in development, not active. SOST Autonomous Useful Compute, SOST AEGIS Dynamic Adaptive Security and SOST-wSOST Atomic Bridge">' +
' <div class="sost-v17-row">' +
'  <img class="sost-v17-sig" src="/brand/legacy/sost-legacy-logo-512.png" alt="" width="30" height="30" decoding="async">' +
'  <span class="sost-v17-title">SOST V17 &middot; <em>TARGET BLOCK #' + fmt(V17.target) + '</em></span>' +
'  <span class="sost-v17-chip" data-v17-status>' + V17.statusLong + '</span>' +
'  <span class="sost-v17-alloc" aria-label="Proposed V17 allocation"><span class="k">Proposed V17 allocation</span>' + pills + '</span>' +
'  <span class="sost-v17-sp"></span>' +
'  <span class="sost-v17-links"><a href="' + V17.links.explore + '">Explore V17</a><a href="' + V17.links.guide + '">Operator Upgrade Guide</a>' +
'   <button type="button" class="sost-v17-more" aria-expanded="false" aria-controls="sostV17Body">Details<i>&#9662;</i></button></span>' +
' </div>' +
' <div class="sost-v17-motto" role="heading" aria-level="2"><span class="k">SOST V17</span><span class="m">Ahead of the Quantum &amp; AI Era</span>' +
'  <span class="s">Post-quantum signatures &middot; our own STARK proof engine &middot; keyless rules no AI can rewrite &mdash; designed in, not bolted on</span></div>' +
' <div class="sost-v17-lines" aria-label="V17 strategic direction">' + lines + '</div>' +
' <div class="sost-v17-eq" aria-label="Progress of each V17 security update and tool: completed milestones of the published roadmap">' +
'  <span class="t"><b>Security &amp; V17 progress</b>completed milestones</span><span class="sost-v17-bars">' + bars + '</span></div>' +
' <div class="sost-v17-msg"><b>Security first.</b> Activation of V17 is <b>on hold</b> until the post-quantum and post-AI security review is complete: ' +
'  wallets, signatures, mining identity and the migration of existing coins. Block <b>#' + fmt(V17.target) + '</b> remains the preferred target and <b>#' + fmt(V17.altTarget) + '</b> the alternative &mdash; neither is a mandatory deadline, and any change is announced well in advance, never silently. ' +
'  Current V16 mining continues normally. <b>No official V17 binaries are available yet.</b> ' +
'  <span class="sost-v17-live" data-v17-live></span></div>' +
' <div class="sost-v17-body" id="sostV17Body" hidden>' +
'  <div class="sost-v17-grid">' +
'   <div class="sost-v17-box on"><h4>Active today (V16)</h4><ul>' +
'    <li>Reward split <b>' + V17.today + '</b></li><li>ConvergenceX Proof-of-Work, cASERT difficulty</li>' +
'    <li>Maximum supply <b>' + V17.maxSupply + ' SOST</b> (unchanged by V17)</li><li>Official software: the current V30000 FINAL release</li></ul></div>' +
'   <div class="sost-v17-box dev"><h4>In V17 (not active)</h4><ul>' +
'    <li>70 / 5 / 5 / 20 allocation (proposed)</li><li>Jackpot resolved by a VDF</li>' +
'    <li>Miner coinbase maturity ' + fmt(V17.maturity.participant) + ' / ' + fmt(V17.maturity.other) + ' blocks per UTXO</li>' +
'    <li>P2P, reorg and consensus hardening; multisig</li>' +
'    <li>Mandatory security gates for release-critical tests</li>' +
'    <li>Current candidate: <b>' + V17.candidate + '</b> &mdash; in validation; not frozen and not a release</li></ul></div>' +
'   <div class="sost-v17-box off"><h4>Developed, closed to the public</h4><ul>' +
'    <li>Useful Compute marketplace (lab only)</li><li>Universal Assets (public issuance OFF)</li>' +
'    <li>SOST&harr;wSOST bridge (1:1 mint/burn, no pre-mint, closed to real funds)</li></ul></div>' +
'   <div class="sost-v17-box dev"><h4>SOST Autonomous Useful Compute</h4><ul>' +
'    <li>Three selectable computing modes: <b>' + V17.computeModes.join(' &middot; ') + '</b> for providers and customer job cards</li>' +
'    <li><b>ComputeRank</b> &mdash; Verifiable Reputation System (first independent implementation in the lab; evaluating and adapting components of the GeaSpirit Ranking Score is ongoing R&amp;D); <b>ComputeSbPoW</b> &mdash; Verified Cryptographic Identity System</li>' +
'    <li>Customers pay in SOST for verified work; separate from mining. <b>LAB TESTING</b> &mdash; not operational, no real commercial payments</li></ul></div>' +
'   <div class="sost-v17-box dev"><h4>SOST&ndash;wSOST Atomic Bridge &middot; renewable exposure levels</h4><ul>' +
'    <li>Proposed live-exposure levels <b>' + V17.bridgeLevels.map(fmt).join(' / ') + ' SOST</b>, plus per-operation and time-window limits</li>' +
'    <li>Each increase: multi-key authorisation <b>and</b> a clean operating period; never automatic at a block height (final governance under review)</li>' +
'    <li>No key can mint, move or freeze funds. <b>Real funds: NO-GO.</b> The fork does not open the bridge</li></ul></div>' +
'   <div class="sost-v17-box dev"><h4>Post-Quantum &amp; Post-AI security &middot; top priority</h4><ul>' +
'    <li>Two NIST signature families under evaluation: <b>ML-DSA</b> (lattices) and <b>SLH-DSA</b> (hash-based)</li>' +
'    <li>Both passed cross-tests between two independent implementations (lab)</li>' +
'    <li>Goal: post-quantum wallets, separate mining and custody keys, and a voluntary migration of existing coins &mdash; no reset, no change to the supply, no master key</li>' +
'    <li>Nothing is active on mainnet; lab results are not a security proof</li></ul></div>' +
'   <div class="sost-v17-box dev"><h4>SOST AEGIS &middot; Dynamic Adaptive Security</h4><ul>' +
'    <li><b>Preventive &middot; Adaptive &middot; Continuous &middot; Verifiable</b></li>' +
'    <li>Six subsystems: INTEL, SENTRY, LAB, WATCH, VERIFY, GUARD</li>' +
'    <li>Live today: network monitor, quantum-exposure monitor, secret scanning on every push, daily vulnerability watch; the other modules are prototypes in validation</li>' +
'    <li>No access to keys or funds, no consensus changes; an AI alert can never halt the chain</li></ul></div>' +
'  </div>' +
'  <div class="sost-v17-prog" aria-label="Milestones of each track">' + prog + '</div>' +
'  <div class="sost-v17-foot">Progress bars count completed milestones with verifiable evidence; they are not percentages of finished work and not time estimates. The status changes only with an authorised, published release &mdash; never automatically at a block height. ' +
'   Internal reviews are not independent audits. <a href="' + V17.links.news + '" style="color:#7dd3fc">Read the announcement</a> &middot; ' +
'   <a href="news.html#historical-network-upgrades" style="color:#7dd3fc">Historical upgrades</a></div>' +
' </div>' +
'</div>';

  function live(el) {
    function paint(h) {
      if (!(h > 0)) return;
      var left = V17.target - h;
      el.innerHTML = '&middot; Current height <b>' + fmt(h) + '</b>' + (left > 0 ? ' (' + fmt(left) + ' blocks below #' + fmt(V17.target) + ')' : '');
    }
    function get() {
      try {
        fetch('/api/control_room.json', { cache: 'no-store' }).then(function (r) { return r.json(); })
          .then(function (d) { paint(+d.height); }).catch(function () {});
      } catch (e) {}
    }
    get(); setInterval(get, 120000);
  }

  function inject() {
    if (document.querySelector('.sost-v17')) return;
    if (document.documentElement.hasAttribute('data-no-v17-banner')) return;
    var st = document.createElement('style'); st.id = 'sost-v17-css'; st.textContent = CSS; document.head.appendChild(st);
    var wrap = document.createElement('div'); wrap.innerHTML = HTML; var box = wrap.firstChild;
    var mount = document.getElementById('sost-v16-notice-mount');
    if (mount) mount.appendChild(box);
    else {
      var anchor = document.querySelector('body > .reward-research-update') || document.querySelector('body > nav') ||
                   document.querySelector('.sost-devnote-strip');
      if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(box, anchor.nextSibling);
      else document.body.insertBefore(box, document.body.firstChild);
      box.style.width = 'calc(100% - 32px)'; box.style.marginLeft = 'auto'; box.style.marginRight = 'auto';
    }
    var more = box.querySelector('.sost-v17-more'), body = box.querySelector('.sost-v17-body');
    box.querySelectorAll('.sost-v17-bar').forEach(function (b) {   // a bar opens Details at that track's milestone list
      b.addEventListener('click', function () {
        body.hidden = false; more.setAttribute('aria-expanded', 'true');
        var t = box.querySelector('#sostV17p-' + b.getAttribute('data-eq')); if (t && t.scrollIntoView) t.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      });
    });
    more.addEventListener('click', function () {
      var open = more.getAttribute('aria-expanded') === 'true';
      more.setAttribute('aria-expanded', open ? 'false' : 'true'); body.hidden = open;
    });
    box.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !body.hidden) { body.hidden = true; more.setAttribute('aria-expanded', 'false'); more.focus(); } });
    if (V17.status === 'ACTIVE') box.querySelector('[data-v17-status]').classList.add('active');
    live(box.querySelector('[data-v17-live]'));
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', inject); else inject();
})();
