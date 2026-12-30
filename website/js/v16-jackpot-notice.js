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
    target: 50000,
    previousTarget: 45000,                 // replaced by #50,000 on 30-Dec-2026 (the #40,000 target was withdrawn on 26-Nov-2026)
    status: 'IN DEVELOPMENT',
    statusLong: 'IN DEVELOPMENT — NOT ACTIVE',
    released: false,                       // no official V17 binaries, tag or checksums exist
    candidate: 'RC30',                     // current V17 candidate (378da69cc, tree dd803fd06): in validation, not frozen, not a release; NO-GO for release until the fix RC30b
    candidateNote: 'a red-team finding is being fixed in RC30b',
    estimate: '25 February 2027',          // #50,000 estimate, computed 30-Dec-2026: public tip #41,805 (api/node_participation.json, 21:02 UTC),
                                           // 8,195 blocks left / ~144.2 blocks per day (observed; genesis-to-tip average 144.1) = 56.8 days -> 25 Feb 2027;
                                           // 23-27 Feb at 150-140 blocks per day. An estimate, not a fixed date: recompute from the public height.
    binariesTarget: '5 February 2027',      // owner 30-Dec-2026; about 20 days before #50,000. Target only: binaries are published after the final candidate passes validation
    mandatory: true,                       // owner 30-Dec-2026: activation moved from #45,000 to #50,000 (validation margin, kRetirements); mandatory, no alternative height
    securityHold: true,                    // no release until the post-quantum / post-AI security review is complete
    allocation: [                          // PROPOSED V17 allocation of the block subsidy
      { pct: 70, key: 'pow', label: 'PoW', long: 'Proof-of-Work miners (+ all fees)' },
      { pct: 5,  key: 'dtd', label: 'DTD', long: 'Deterministic Token Distribution' },
      { pct: 5,  key: 'jackpot', label: 'Jackpot', long: 'Jackpot (equal probability for every eligible miner; resolved by a VDF)' },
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
    // V17 SECURITY INDEX (owner 12-12-2026; replaces the 05-Dec equalizer). One bar per area; each milestone = [text, done,
    // level]. done = 1 ONLY with verifiable evidence. Levels: R research, C code, L lab tests, D devnet, I independent review,
    // P production. Research results are research milestones, never finished features. Single source for the web and the
    // Explorer (both load this file). Updated BY HAND with the evidence (audits/v17-final/REGISTRO_HOJA_DE_RUTA.md).
    // Owner 27-12-2026: element 4 = status level of a completed milestone: X experimental, M implemented, V validated,
    // A externally audited ('' while pending). V ONLY with a VERIFIED_COMPLETE job id (element 5): on the current
    // candidate RC30 (378da69cc, tree dd803fd06), on the previous candidate RC29b (dc6f9acf3) when the text says so, or a
    // component-level lab job. A ONLY if an external party did it. Updated 29-12-2026 (RC30 validations, red team, studies).
    indexUpdated: '2026-12-29',
    progress: [
      { key: "pq", label: "Post-Quantum\nSecurity", short: "PQ", color: "#f472b6", long: "Post-Quantum Security", state: "LAB",
        origin: "Technology adapted to SOST — NIST standard algorithms ML-DSA (FIPS 204) and SLH-DSA (FIPS 205); the policies, profiles and migration are designed for SOST.",
        simple: "Signatures that a future quantum computer cannot forge, for addresses, wallets and blocks.",
        tech: "ML-DSA (FIPS 204) and SLH-DSA (FIPS 205) policies in the V17 candidate; every signature of a profile is mandatory, no downgrade path; migration of existing coins is voluntary.",
        audit: "Internal review; independent audit in progress (findings addressed in code, re-tests pending)", activation: "Not active (V17 candidate)", m: [
        ["Cryptographic inventory of the candidate", 1, "R", "X"],
        ["Public-key exposure measured on the public chain (re-measured every 6 h)", 1, "P", "M"],
        ["NIST test vectors: ML-DSA and SLH-DSA", 1, "L", "M"],
        ["ML-DSA cross-test between two independent implementations", 1, "L", "M"],
        ["SLH-DSA cross-test between two independent implementations", 1, "L", "M"],
        ["Size, CPU, RAM and sync measurements (lab: 34 KB blocks, ~25 blocks/s sync)", 1, "L", "X"],
        ["Post-quantum addresses and transactions, no downgrade path (lab tests passed)", 1, "L", "M"],
        ["Post-quantum wallets: command-line wallet and web wallet signing in a real browser, accepted by a V17 devnet node (7/7)", 1, "D", "M"],
        ["Change to a fresh address by default, classical and post-quantum, recoverable from the backup (lab tests passed)", 1, "L", "M"],
        ["SbPoW: separate block-signing, mining-identity, reward and custody keys (lab tests passed)", 1, "L", "M"],
        ["Voluntary migration of existing coins to post-quantum addresses (lab tests passed)", 1, "L", "M"],
        ["Policy trees: several alternative post-quantum policies behind one address, only the used one revealed (unit tests passed; devnet test queued)", 1, "L", "M"],
        ["Post-quantum k-of-n multisig: up to 15 post-quantum keys, offline co-signing, exactly k signatures per spend; a 2-of-3 spend mined on a devnet, 11 misuse cases refused with their exact reason (devnet 19/0)", 1, "D", "M"],
        ["Four wallet protection profiles: STANDARD ML-DSA-44, ADVANCED ML-DSA-65, ULTRA ML-DSA-87 and HYBRID ULTRA ML-DSA-87 + SLH-DSA-256s", 0, "", ""],
        ["Cryptographic agility for the long term: versioned slots so SHA-384, SHA-512 and future signatures can be added later without a downgrade path or loss of funds", 1, "L", "M"],
        ["Adversarial validation in the lab: 36 consensus-level attacks refused (replay, cross-network, edits after signing, downgrade) and about 735 million fuzzing runs with 0 crashes (lab tests passed)", 1, "L", "M"],
        ["Emergency retirement of a broken signature family studied (design study only, no consensus change): lab 74/0 with devnet and mainnet parameters. The existing retirement table, used as is, cannot protect coins created before a retirement and could lock vaults and multisig coins created after it; recommendation: no change at #45,000 (owner decision pending)", 1, "R", "X"]]
      },
      { key: "pai", label: "Post-AI\nSecurity", short: "AI", color: "#c084fc", long: "Post-AI Security", state: "LAB · PARTLY LIVE",
        origin: "Own SOST technology — Defence design built for SOST on standard primitives (SHA-256, Argon2id).",
        simple: "Defences that stay valid when attackers use AI: secrets no person chooses, costs that AI cannot shortcut, and rules no AI can rewrite.",
        tech: "Device-generated secrets (no human choice to model), memory-hard stretching measured against a real GPU attacker, entropy and nonce-reuse watch, continuous fuzzing, deterministic review of every change.",
        audit: "Internal review only", activation: "Monitors live; wallet features not active", m: [
        ["Secrets are generated by the device, never chosen by a person: assigned words, uniform and checked (lab 8/8)", 1, "L", "M"],
        ["Attacker cost measured on a real GPU: memory-hard stretching at 64 MiB, about 1,100–1,400 guesses per second per GPU", 1, "L", "X"],
        ["Entropy and signature nonce-reuse watch (lab tests passed)", 1, "L", "M"],
        ["Continuous fuzzing (daily campaign; first run 112 million inputs, 0 crashes)", 1, "P", "M"],
        ["SENTRY review of every change (automatic on every push, deterministic)", 1, "P", "M"],
        ["Attacker cost at the real parameters measured on a GPU: 256 MiB, about 160 guesses per second per pass, about 53 per second at 3 passes (bit-exact against the reference implementation)", 1, "L", "X"],
        ["Independent red-team review", 0, "", ""]]
      },
      { key: "aegis", label: "AEGIS\nSACS", short: "AEGIS", color: "#a78bfa", long: "SOST AEGIS & SACS — Dynamic Adaptive Security and chain self-healing", state: "PARTLY LIVE",
        origin: "Own SOST technology — AEGIS and SACS are designed and built for SOST.",
        simple: "Watches the network and the code around the clock and helps the chain recover from splits and attacks — without any power over keys, funds or consensus.",
        tech: "Read-only monitors (WATCH, exposure, vulnerability feeds, second observer), CI gates and secret scanning; SACS rebuilds the chain state deterministically after deep reorganisations and fails closed.",
        audit: "Internal review only", activation: "Monitors live; SACS V3 in validation", m: [
        ["WATCH network monitor (every 5 min, read-only)", 1, "P", "M"],
        ["Quantum-exposure monitor", 1, "P", "M"],
        ["Secret scanning on every GitHub push", 1, "P", "M"],
        ["Full test suite mandatory in CI", 1, "P", "M"],
        ["Health-monitor SSH hardening", 1, "P", "M"],
        ["Daily vulnerability watch (OSV, CISA KEV, NVD)", 1, "P", "M"],
        ["Second independent observer (hourly, outside the lab machine, read-only)", 1, "P", "M"],
        ["Security Control Room (lab tests passed)", 1, "L", "M"],
        ["Coordinated disclosure process (published, with RFC 9116 security.txt)", 1, "P", "M"],
        ["Network partition, flood and 10,000-block deep-reorg recovery tests (lab tests passed)", 1, "L", "M"],
        ["AEGIS module test suite: monitors, canary, control room, vulnerability and release watches, code-review rules (lab 239/239)", 1, "L", "M"],
        ["SACS V3 in the candidate: V3-2 (refuse any reorg deeper than the undo journals, before touching state) in the candidate's mainnet profile from #50,000, not active on mainnet today; V3-1 rebuild tested on devnet only (5/5, flood 4/4, 10,000-block reorg, partition) and inactive on mainnet", 1, "L", "M"],
        ["Independent review", 0, "", ""]]
      },
      { key: "v17", label: "Core\nCX", short: "Core", color: "#38bdf8", long: "SOST Core & ConvergenceX — V17 candidate", state: "VALIDATION",
        origin: "Own SOST technology — The SOST node and the ConvergenceX proof-of-work are SOST’s own code and design; SHA-256 and secp256k1 are standards.",
        simple: "The node software and the proof-of-work that every V17 change must pass through before it can ever be activated.",
        tech: "Regression battery, reproducible builds, replay from genesis against the live network, shadow fork and devnet suites. ConvergenceX Spectral is a research line (no change to mining).",
        audit: "Internal reviews only, no external audit. Red team of candidate RC30 (29 Dec 2026): one HIGH regression in the ML-Root recomputation worker (if starting the worker thread fails once, blocks that need it stay deferred until a restart). RC30 is NO-GO for release; the fix RC30b is in progress with red-to-green tests and independent review", activation: "Not active; mining unchanged (V16)", m: [
        ["Regression battery: 21/21 sections on the previous candidate RC29b (27 Dec 2026); on RC30 (29 Dec) 21 of 22 sections passed and the rollback section, which failed in the test harness, passed after the harness fix (12/12 twice); to be repeated on RC30b", 1, "L", "V", "RC29b tree: job 20261227-093919-audit-comb-0456-r1 VERIFIED_COMPLETE; RC30: job 20261228-164435-rc30-battery-r1 FAILED on the rollback section only (all other sections rc=0) + job 20261229-015926-rc30-rollback-r4 VERIFIED_COMPLETE"],
        ["ConvergenceX Transcript V3: from #50,000 every node re-executes the winning attempt in full instead of checking sampled witnesses (0.5 to 1 s and about 13 MB per block on a laptop CPU; 12 real mainnet blocks re-executed; forged or altered proofs rejected; history before #50,000 unchanged; lab tests passed)", 1, "L", "M"],
        ["Transcript V3 determinism checked on a second CPU architecture (ARM)", 0, "", ""],
        ["Reproducible build", 1, "L", "M"],
        ["Replay of mainnet from genesis to #41,049, identical to the running network, on RC29b (27 Dec) and RC30 (29 Dec); to be repeated on RC30b", 1, "L", "V", "RC29b tree: job 20261227-093919-audit-comb-0456-r1 VERIFIED_COMPLETE (full replay #0..#41,049, V16 vs candidate); RC30: replay section rc=0 in job 20261228-164435-rc30-battery-r1"],
        ["Shadow fork on a real copy of mainnet: 31/31 on an earlier candidate; pending on the current candidate", 0, "", ""],
        ["Devnet end-to-end suite: DTD, Jackpot, post-quantum migration (54/54)", 1, "D", "M"],
        ["Full sync from genesis to the mainnet tip (35,814 blocks, 0 rejections) on an earlier candidate; to be repeated on the final candidate", 1, "L", "M"],
        ["Address index in the node: full history of any address from genesis (sends, receipts, mining and Entropic Rewards, fees, pending), rebuilt from the chain and correct after reorgs; both web wallets and the Explorer read it. LIVE on the public node since 14 Dec (mainnet copy 5/5: index balance = UTXO balance on every checked address; devnet 20/0)", 1, "P", "M"],
        ["ConvergenceX Spectral research: states of 256 to 8,192 bits measured on CPU — larger states are slower, not yet shown to be more ASIC-resistant", 1, "R", "X"],
        ["ConvergenceX Spectral compared with current ConvergenceX", 0, "", ""],
        ["Post-quantum security gate", 0, "", ""],
        ["Consensus freeze", 0, "", ""],
        ["Official release", 0, "", ""],
        ["Activation", 0, "", ""]]
      },
      { key: "stark", label: "STARK ZK\nEngine", short: "STARK", color: "#fb923c", long: "SOST STARK ZK ENGINE and SOST-P2", state: "LAB",
        origin: "Own SOST technology — SOST’s own proof engine and SOST-P2 hash with its own constants, built on the published STARK proof technique.",
        simple: "Our own proof engine: one computer proves a long computation, everybody else checks it in milliseconds. No trusted setup, no elliptic curves.",
        tech: "FRI-based STARK with LogUp, recursion and an aggregation tree; SOST-P2 algebraic hash with own constants; zero-knowledge mode; distributed proving without a trusted coordinator.",
        audit: "Internal review only", activation: "Research track", m: [
        ["SOST-P2 algebraic hash with own constants and invariant-subspace check (lab 21/21)", 1, "L", "M"],
        ["Proof engine with both hashes (lab 49/49)", 1, "L", "M"],
        ["Recursive verifier: the verifier runs inside the proof machine (lab 16/16)", 1, "L", "M"],
        ["Soundness fix found in-house: every column now proven low-degree (lab 26/26)", 1, "L", "M"],
        ["Aggregation tree: one final proof of 265 KB, verified in 12 ms with 8 threads (lab 13/13)", 1, "L", "M"],
        ["Distributed proving across independent computers, no trusted coordinator: final proof byte-identical, 7 attacks rejected (lab 16/16)", 1, "L", "M"],
        ["Zero-knowledge mode (lab 20/20)", 1, "L", "M"],
        ["Security levels 128/192/256 and accumulated recursion analysis, 13 profiles measured", 1, "R", "X"],
        ["SpectralSign: signature made of a STARK proof of key knowledge, intended to be post-quantum (own construction, security conjectured, only 73 bits proven at the C128 setting, not independently reviewed; signatures above the 100 KB transaction limit, so off-chain only); honest signatures verify, forgeries and altered messages rejected (lab 24/24)", 1, "L", "X"],
        ["HYBRID ULTRA: release files signed with SpectralSign on top of ML-DSA-87 + SLH-DSA-256s, any single failure rejects (lab 10/10)", 1, "L", "X"],
        ["SOST-P2W: wider permutation (width 24, 512-bit digest) generated and checked; its constants are now fixed (lab 12/12)", 1, "L", "X"],
        ["E6 challenge field (384 bits) across the whole engine: all 8 test programs pass, including recursion, aggregation and zero-knowledge mode (lab 180/180); not yet a mainnet choice", 1, "L", "X"],
        ["SOST-P2W through the whole engine, recursion and aggregation included (lab 180/180); end-to-end epoch proof with cross-mode rejection (lab 4/4)", 1, "L", "X"],
        ["Low-memory prover: the 306-bit conjectured profile now proves in under 8 GB per step instead of failing at 15 GB, with byte-identical proofs (lab 15/15)", 1, "L", "X"],
        ["Memory levers, byte-identical proofs: E6 and SOST-P2W keys complete in about 6.5 GB (previously failed under 15 GB); in the candidate engine the real devnet epoch proof is reproduced bit for bit with 0.87 GB instead of 6 GB (lab, test-db-beacon 92/0)", 1, "L", "M"],
        ["SHA-256 for the whole recursive structure: cost measured — the recursive verifier uses 9,239 (level 1) and 24,903 (level N) internal hash calls; SHA-256 inside it would mean about 735–840 times more rows and roughly 20–54 hours per proof (estimate from measured parts)", 1, "R", "X"],
        ["Independent review", 0, "", ""],
        ["External audit", 0, "", ""]]
      },
      { key: "vdf", label: "ML-Root\nVDF", short: "VDF", color: "#fbbf24", long: "ML-Root & VDF — Entropic Reward (Jackpot and DTD)", state: "IN CANDIDATE",
        origin: "Own SOST technology — ML-Root is SOST’s own design; the class-group VDF is a published technique adapted to SOST.",
        simple: "Fair, unpredictable selection of the Jackpot and DTD recipients: two independent delays must both be broken to predict a recipient.",
        tech: "Class-group VDF plus an ML-Root sequential, memory-hard delay proven by the SOST STARK ZK ENGINE; the beacon output is SHA-256; selection with equal probability for every eligible miner (one entry per eligible mining unit, whatever its hashrate or blocks; owner decision 15-12-2026, lab tests passed, not active).",
        audit: "Independent audit of the uniform DTD passed; beacon audit in progress (selective-publication finding fixed in code and re-tested on a devnet of the candidate)", activation: "Not active on mainnet today; ON in the V17 candidate from #50,000 (owner decision 20-12)", m: [
        ["VDF implementation", 1, "L", "M"],
        ["VDF tests", 1, "L", "M"],
        ["Included in the V17 candidate", 1, "L", "M"],
        ["DTD also VDF-resolved with uniform selection (lab branch, independent audit passed)", 1, "I", "M"],
        ["Equal probability per eligible miner, one entry per unit (owner decision 15-12): unit suites 12/12, devnet Jackpot 27/27 and DTD with independent audit, full battery 237/237", 1, "L", "M"],
        ["VDF algorithm retirement decided by the escrow's selection height (unit 41/41, devnet Jackpot 25/25 and DTD 11/11)", 1, "D", "M"],
        ["Beacon on the V17 candidate with a real proof from the pinned engine: devnet end-to-end 38/38", 1, "D", "M"],
        ["Hybrid rule: recipient bound to both the VDF and the ML-Root/STARK beacon (devnet 20/20; ON in the V17 candidate from #50,000, owner decision 20-12; not active on mainnet today)", 1, "D", "M"],
        ["ML-Root beacon in the V17 candidate consensus (devnet 20/20; ON in the candidate from #50,000; not active on mainnet today)", 1, "D", "M"],
        ["Production beacon prover: beacons produced and accepted automatically on a V17 devnet (11/11)", 1, "D", "M"],
        ["Broken-verifier safeguard: two conflicting beacons are recorded on chain as proof; epochs then resolve by every node recomputing ML-Root, never by a selectable VDF-only recipient (rule changed after the second audit; re-tested on a devnet of the candidate with a deliberately broken test verifier: claims wait for the challenge end, then use the recomputed value, 17/17)", 1, "D", "M"],
        ["No selectable fallback and no blocked rewards: an epoch without a beacon waits, then every node recomputes ML-Root itself (same recipient an honest beacon gives; devnet of the candidate: epoch recomputed in the background, rewards claimed, a late beacon refused, 38/38)", 1, "D", "M"],
        ["Final ML-Root parameters (reads per step, memory, delay)", 0, "", ""],
        ["Main-size ML-Root epoch measured", 1, "L", "X"],
        ["Activation", 0, "", ""]]
      },
      { key: "uc", label: "Useful\nCompute", short: "UC", color: "#5eead4", long: "SOST Autonomous Useful Compute", state: "LAB",
        origin: "Own SOST technology — Market, verification and settlement rules designed for SOST.",
        simple: "A market where customers pay in SOST for computing work that is checked before it is paid — separate from mining.",
        tech: "Wallet-signed jobs, blind on-chain audits, automatic disputes and slashing; CPU / GPU / hybrid executors.",
        audit: "Internal review only", activation: "Not active; no real payments", m: [
        ["Useful Compute market (lab)", 1, "L", "X"],
        ["Wallet-signed jobs on a 3-node devnet", 1, "D", "M"],
        ["CPU ONLY / GPU ONLY / FULL executor on real hardware", 1, "L", "M"],
        ["Included in the V17 candidate", 1, "L", "M"],
        ["Customers protected when a provider withholds its result: automatic dispute (95/95)", 1, "L", "M"],
        ["Proof that a real catalogue job was computed exactly: a STARK proof that every int8 matrix product is correct, bound to the job's input and to the job (lab 156/0, current version 576/0; independent attack reviews 104/0 and 1,902/0; about 121 bits proven in the random-oracle model; experimental client option outside consensus, no payments)", 1, "L", "X"],
        ["Public testnet", 0, "", ""],
        ["Real commercial payments", 0, "", ""]]
      },
      { key: "bridge", label: "Bridge", short: "Bridge", color: "#60a5fa", long: "SOST–wSOST Autonomous Atomic Bridge", state: "LAB · NO REAL FUNDS",
        origin: "Technology adapted to SOST — Keyless relay designed for SOST, on the standard Ethereum token contracts.",
        simple: "Moves SOST to Ethereum and back 1:1 with no custodian and no key that can mint or move funds.",
        tech: "Mint/burn contracts and a keyless relay checked by consensus; integration closed on mainnet.",
        audit: "Internal reviews; critical reviews still open", activation: "Closed to real funds", m: [
        ["1:1 mint/burn contracts (lab)", 1, "L", "M"],
        ["Keyless relay end-to-end (lab)", 1, "L", "M"],
        ["Contract size and limit checks (lab)", 1, "L", "M"],
        ["Integration into the V17 candidate: keyless, closed on mainnet (candidate tests passed)", 1, "L", "M"],
        ["Contract test suite 227/227, every relay variant (lab)", 1, "L", "M"],
        ["Size margin under the Ethereum contract limit raised from 132 to 669 bytes with typed errors, same checks (lab 227/227)", 1, "L", "M"],
        ["Full end-to-end devnet test of the keyless bridge on the current candidate RC30 (68/68, 29 Dec 2026; also passed on RC29b); deposits stay closed and real funds remain NO-GO", 1, "D", "V", "RC30: job 20261229-023509-vrub-rc30-bridge VERIFIED_COMPLETE (WSOST_KEYLESS_DEVNET_E2E 68/68, ARV ctest, C7-61 green); RC29b: job 20261227-203238-vrub-rc29b-bridge-r2 VERIFIED_COMPLETE"],
        ["Critical reviews closed", 0, "", ""],
        ["Real funds", 0, "", ""]]
      },
      { key: "ua", label: "Universal\nAssets", short: "Assets", color: "#34d399", long: "Universal Assets", state: "ISSUANCE OFF",
        origin: "Own SOST technology — Native asset rules designed for SOST.",
        simple: "Represent real assets on SOST under rules the owner fixes at creation — including how they can be protected if keys are stolen.",
        tech: "Issuance, transfer restrictions, freeze/recovery powers declared at genesis; keyless opening gate. New (lab): owner-configured freeze (none, 24 h to 365 days, custom or indefinite) with an independent recovery set.",
        audit: "Internal review only", activation: "Issuance OFF until regulatory GO", m: [
        ["Issuance, freeze and recovery rules", 1, "L", "V", "RC30: job 20261229-023508-vrub-rc30-rwa VERIFIED_COMPLETE (RWA devnet E2E 46/0); earlier component lab: job 20261227-101409-vrub27-ua-rwa-r2 (46/0, 0456de7dd binaries)"],
        ["Included in the V17 candidate", 1, "L", "M"],
        ["Studio simulator on the web", 1, "P", "X"],
        ["Keyless opening gate: only miner signalling can open it, no administrative keys (devnet 28/28)", 1, "D", "M"],
        ["Owner-configured freeze protection (none, 24 h to 365 days, custom or indefinite) with an independent recovery set (lab 150/150)", 1, "L", "M"],
        ["Post-quantum control and recovery slots for asset actions, including k-of-n post-quantum multisig: slots spent with real post-quantum signatures, also across a reorg (lab 41/41); control and recovery keys proven independent before an asset is created (lab 9/9)", 1, "L", "M"],
        ["Regulatory GO", 0, "", ""],
        ["Public issuance", 0, "", ""]]
      },
      { key: "vault", label: "Digital\nVault", short: "Vault", color: "#f59e0b", long: "Digital Vault", state: "LAB",
        origin: "Technology adapted to SOST — NIST standard signatures (ML-DSA, SLH-DSA) combined by SOST into dual-signature vault profiles.",
        simple: "Long-term custody that survives the failure of one cryptographic family: two independent signatures, both required.",
        tech: "Vault profiles ML-DSA + SLH-DSA at NIST levels 1, 3 and 5; private \"balance at least X\" proofs with the SOST STARK ZK ENGINE (ZK-STARK mode).",
        audit: "Internal review only", activation: "Not active (V17 candidate)", m: [
        ["Two independent signature families, both mandatory, for long-term custody (decided, in the candidate)", 1, "L", "M"],
        ["Vault levels 1, 3 and 5 (ML-DSA + SLH-DSA) in the candidate (unit tests passed)", 1, "L", "M"],
        ["Private \"balance at least X\" proof: 0.77 s to prove, 20 ms to verify (lab)", 1, "L", "M"],
        ["Level-5 vault spend on a devnet: a reward locked to an ML-DSA-87 + SLH-DSA-256s key, signed in a real browser and accepted by a node of the V17 candidate (devnet 7/7)", 1, "D", "M"],
        ["Digital Vault product in the wallet", 0, "", ""],
        ["Independent review", 0, "", ""]]
      },
      { key: "wallet", label: "Wallet\nV17", short: "Wallet", color: "#22d3ee", long: "SOST Wallet V17 — accounts, recovery and migration", state: "LAB · WALLET ONLY",
        origin: "Technology adapted to SOST — Standard wallet techniques (BIP39, BIP32/BIP44, SLIP-0044) with SOST’s own post-quantum accounts and migration.",
        simple: "One wallet for every account: old phrases keep working, new ones are stronger, and moving coins to post-quantum addresses is voluntary.",
        tech: "24-word recovery by default; BIP32/BIP44 accounts with the registered SLIP-0044 coin type 1869902947 for new wallets only; separate, versioned post-quantum derivation; multi-account dashboard; migration assistant. No consensus change.",
        audit: "Internal review only", activation: "Ships with the V17 binaries; old wallets unchanged", m: [
        ["24-word (256-bit) recovery phrase by default in the command-line and web wallets; 12-word wallets restore to the same address (web and command-line cross test 14/0, lab)", 1, "L", "M"],
        ["Recovery-phrase selector at creation (12 or 24 words): both produce valid phrases, the copy check refuses a wrong word, and the accounts match the command-line wallet (browser E2E 8/0, lab)", 1, "L", "M"],
        ["Post-quantum seed backup as 24 words: an account created in the wallet dashboard is restored from its 24 words in the post-quantum wallet page and spent on a V17 devnet (lab)", 1, "L", "M"],
        ["BIP32/BIP44 accounts with the registered SLIP-0044 coin type 1869902947 for new wallets: web and command-line wallets derive the same addresses, official BIP32 vectors and an independent implementation agree; old phrases keep their address (lab 35/0 and 31/0)", 1, "L", "M"],
        ["Post-quantum accounts from the same recovery phrase, separate and versioned derivation: identical keys in the web and command-line wallets for all six profiles up to Vault 5 (lab)", 1, "L", "M"],
        ["Multi-account dashboard: classic, HD, post-quantum and watch-only mining accounts in one view; secrets only in the encrypted account vault, none in the public account list (browser E2E 8/0, lab)", 1, "L", "M"],
        ["Voluntary migration assistant to post-quantum addresses: preview, double confirmation and spend protection showing the real post-quantum destination; the migration was mined on a V17 devnet and the coins arrived exactly (E2E 9/0, lab)", 1, "L", "M"],
        ["Mining payout to a post-quantum address keeping the miner's node participation history and existing funds, without forced migration (unit succession signed by the old and new identity; consensus rule in the V17 candidate from #50,000, not active on mainnet today; V17 devnet 11/11: V16 key to post-quantum at the fork keeps its tickets and 5-block maturity, custody change keeps participation, survives restart, a second successor is rejected)", 1, "D", "M"],
        ["Cross tests of every format between the web and command-line wallets: classic, BIP44 with and without passphrase, post-quantum accounts in six profiles, 24-word backups (31/0, 14/0, 9/0, lab)", 1, "L", "M"],
        ["Independent review", 0, "", ""]]
      },
      { key: "ultra", label: "Hybrid\nUltra", short: "Ultra", color: "#f472b6", long: "SOST Wallet HYBRID ULTRA — 48 words, two independent secrets, two signature families", state: "IN DEVELOPMENT · OPTIONAL",
        origin: "Own SOST technology — SOST’s own two-phrase design; each phrase is standard BIP39 and the two signature families are NIST standards.",
        simple: "For large holdings: two separate 24-word phrases. One creates a lattice key, the other a hash-based key, and every payment needs both signatures. Stealing one phrase is not enough, and breaking one algorithm is not enough.",
        tech: "Phrase A (24 words, 256 bits) derives an ML-DSA-87 key (FIPS 204, lattices); phrase B (24 words, 256 bits) derives an SLH-DSA-SHA2-256s key (FIPS 205, hash-based). The address is a Vault 5 policy that requires BOTH signatures on every spend. 48 words = 512 bits of initial entropy across two secrets: this is a SOST extension, each phrase is a standard BIP39 phrase but the pair is not, and initial entropy is not the same as effective signature security. Wallet-only: Vault 5 is already in the V17 candidate, no new consensus rule.",
        audit: "Not yet reviewed", activation: "Optional mode; ships with the V17 wallet only if validated", m: [
        ["Design: two independent 24-word phrases, one per signature family, versioned format pq-hybrid48-v1, no recovery path that bypasses the dual signature (lab 36/36)", 1, "L", "M"],
        ["Phrase A derives the ML-DSA-87 key and phrase B the SLH-DSA-256s key; the address requires both signatures (Vault 5 policy) (lab: each key depends on one phrase only, 15/15)", 1, "L", "M"],
        ["Web and command-line wallets derive identical keys and address from the two phrases (cross test 15/15)", 1, "L", "M"],
        ["Wallet creation: 12 / 24 / 48 selector, both phrases shown and checked separately, guidance to store them in different places (browser test 5/5: two screens, 2 words of each phrase checked, address equal to the command line, no secret in the public registry)", 1, "L", "M"],
        ["Restore from both phrases; one phrase alone can never spend (devnet: the 48 words restore the same account in the browser; phrase A alone opens an empty account)", 1, "L", "M"],
        ["Spend and voluntary migration tested on a V17 devnet (7/7: funded from an existing account, spent from the browser and the command line with both signatures)", 1, "L", "M"],
        ["SOST STARK ZK ENGINE signature aggregation finished and tested before the fork (reserved slot; active only once it is smaller and fast enough)", 0, "", ""],
        ["SOST SpectralSign PQ finished and tested before the fork, only as an ADDITIONAL layer: it never replaces the standard ML-DSA / SLH-DSA signatures", 0, "", ""],
        ["Independent review", 0, "", ""]]
      },
      { key: "sk", label: "Spectral\nKey", short: "SK", color: "#e879f9", long: "SpectralKey — including SpectralKey MAX 8192", state: "LAB",
        origin: "Own SOST technology — SpectralKey is SOST’s own design; it uses standard ciphers (AES-256-GCM, XChaCha20-Poly1305, Argon2id).",
        simple: "Turns a song and a few words into a strong key: the song hides a long random secret, the words unlock it.",
        tech: "Acoustic codec hiding a random secret; MAX 8192: 32 independent 256-bit compartments, AES-256-GCM + XChaCha20-Poly1305, Argon2id 256 MiB; ZK-STARK membership; post-quantum threshold OPRF (own design). Used only where it proves better.",
        audit: "Internal review only; the PQ OPRF is a new construction needing independent review", activation: "Not in the wallet", m: [
        ["Research prototype", 1, "R", "X"],
        ["Web Studio demo", 1, "P", "X"],
        ["Post-quantum key wrap with ML-KEM-1024 (18/18)", 1, "L", "X"],
        ["Decentralised attempt limiting on a devnet", 1, "D", "X"],
        ["Zero-knowledge proofs (lab tests passed)", 1, "L", "X"],
        ["Zero-knowledge integrated into authentication (lab 18/18, browser 18/18)", 1, "L", "X"],
        ["End-to-end authentication validated on a real V17 devnet node (14/14)", 1, "D", "X"],
        ["Zero-knowledge STARK membership proof, no trusted setup, no elliptic curves (lab 29/29)", 1, "L", "X"],
        ["Native SpectralKey STARK tool: anonymous signal, double-vote detection (14/14)", 1, "L", "X"],
        ["Post-quantum threshold OPRF: browser client in real Chromium matches the reference implementation (2/2)", 1, "L", "X"],
        ["MAX 8192: 8,192-bit secret in 32 independent compartments, same result in Python and in a real browser (13/13, 10/10)", 1, "L", "X"],
        ["Capacity measured: 1,024 bits survive a 3-minute song in WAV, MP3, Opus and AAC (45/45: 9 songs × 5 formats); 2,048 bits are not reliable (25/45)", 1, "L", "X"],
        ["SK-ROOT: an 8,192-bit root secret split into k-of-n sealed shares, any k recover it, fewer reveal nothing (lab 12/12)", 1, "L", "X"],
        ["SpectralKey MAX 8192 kept as an option on compatible media (paper, card, file); a song is not required", 0, "", ""],
        ["Security criteria met (in progress: two medium review findings closed in the lab on 28\u201329 Dec \u2014 epoch-seed agreement in real devnet end-to-end tests, and the distributed key generation; an independent adversarial review is still open)", 0, "", ""],
        ["Wallet integration", 0, "", ""]]
      },
      { key: "ska", label: "SK\nAutonomous", short: "SK-A", color: "#f0abfc", long: "SK-AUTONOMOUS and SK-EASY — unlock in seconds", state: "LAB",
        origin: "Own SOST technology — SK-AUTONOMOUS and SK-EASY are SOST’s own design.",
        simple: "Unlock in seconds with no mining, no server and no custodian — or with optional guardians that cap an attacker at a few dozen tries a day while fewer than t guardians are dishonest (t or more colluding guardians remove the limit).",
        tech: "SK-AUTONOMOUS: song + assigned words + Argon2id, offline. SK-EASY: guardians with one share per epoch and a daily budget, every release in a hash-chained log. Honest limit: if the song is copied, only the words and the memory-hard cost protect you.",
        audit: "Internal review only", activation: "Lab only", m: [
        ["Unlock with the song and the assigned words in under a second, no mining, no guardian, no chip (5/5)", 1, "L", "X"],
        ["Guardians with a daily budget: at most 30 attacker attempts per day only when no guardian is dishonest (tested, 12/12); with one dishonest guardian of n=3, t=2 the bound is 40/day (lab simulation); t or more colluding guardians remove the limit; signed logs reveal it only if anchored", 1, "L", "X"],
        ["Users with the same song and frequencies get independent secrets (8/8)", 1, "L", "X"],
        ["Recovery with nothing external: 24 words and a local tool only (8 tests passed)", 1, "L", "X"],
        ["Real browser timing at full parameters: create 7.8 s, unlock 3.1 s", 1, "L", "X"],
        ["Human recall study of the assigned words", 0, "", ""],
        ["Security criteria met in the lab (design v6.4, after failed reviews of v2 to v5; internal review only, not externally audited)", 1, "L", "V", "Component lab: job 20261227-144448-research-ska-v64-r2 VERIFIED_COMPLETE (99/0, ablation 14/14) + confirmation review-ska64-conf-1227-r1"]]
      },
      { key: "l5", label: "PQ L5\nAggreg.", short: "L5", color: "#fb7185", long: "PQ Level 5 & Signature Aggregation", state: "RESEARCH · LAB",
        origin: "Technology adapted to SOST — NIST level-5 standard signatures; aggregation with SOST’s own STARK engine (under study).",
        simple: "The highest NIST security level without filling blocks: level-5 signatures are large, so we study proving many of them with one small proof.",
        tech: "Level 5 = ML-DSA-87 AND SLH-DSA-256s (37 KB per input, 26 transactions per 1 MB block). Exact hash cost per verification measured; aggregation with the SOST STARK ZK ENGINE under study.",
        audit: "Internal review only", activation: "Optional profile in the candidate; aggregation is research", m: [
        ["Level-5 profile available in the candidate (optional, both signatures mandatory)", 1, "L", "M"],
        ["Block capacity measured for every signature profile", 1, "R", "X"],
        ["Exact hash cost per level-5 verification measured (311 Keccak / 4,033 SHA-256 + 527 SHA-512)", 1, "R", "X"],
        ["Levels 1, 3 and 5 measured: key and signature sizes, signing and verification times (lab 26/26)", 1, "R", "X"],
        ["Level-5 spend on a devnet: single address, policy tree and the web wallet, tampered signature rejected (14/14)", 1, "D", "M"],
        ["Aggregation cost measured with the SOST STARK ZK ENGINE: 2 signatures in one 392 KB proof vs 586 KB separately, verified in 20 ms", 1, "L", "X"],
        ["Aggregation prototype: recursive proof over SpectralSign signatures (only n=2 in the lab; SpectralSign is an own, unreviewed construction), forgeries and wrong keys rejected (lab 10/10)", 1, "L", "X"],
        ["Owner decision (15-12-2026): level 5 optional, selectable by the user in the wallet", 1, "L", "M"]]
      },
      { key: "surv", label: "Survival\nRelease", short: "Surv", color: "#94a3b8", long: "Network Survival & Release Security", state: "LAB",
        origin: "Own SOST technology — Restart rules and release-signing procedure designed for SOST, with NIST standard signatures.",
        simple: "The network restarts by itself after any outage, and every official file can be checked against post-quantum signatures.",
        tech: "Minimum-difficulty restart after long gaps (real consensus code), 90 % node loss on a devnet, local-seed resync, ML-DSA-87 + SLH-DSA release signatures, mirror watch.",
        audit: "Internal review only", activation: "Release signing not yet used for an official release", m: [
        ["Mining restarts at minimum difficulty after any outage, with the real consensus code", 1, "L", "M"],
        ["Survival: 90% of nodes killed, network keeps running and resyncs from local seeds only (devnet 7/7)", 1, "D", "M"],
        ["Post-quantum signed official binaries: ML-DSA-87 + SLH-DSA (lab tests passed)", 1, "L", "M"],
        ["Release mirror watch against the signed manifest (lab tests passed)", 1, "L", "M"],
        ["Selective pause rules per component, no master key: bridge, Useful Compute, Universal Assets, SpectralKey and the STARK verifiers (lab tests passed)", 1, "L", "M"],
        ["First official release signed with the post-quantum keys", 0, "", ""],
        ["Independent review", 0, "", ""]]
      }
    ],
    // V17 EXPANDED SECURITY & ARCHITECTURE INDEX (owner 30-12-2026, mission SOST 2026-2231). Five NEW indicators, kept apart
    // from the 16 above: their totals are shown separately and never added to the Security Index total. group 'consensus' =
    // consensus-security validations; group 'experimental' = experimental or economic demonstrations. Same element format as
    // above. done = 1 ONLY with a VERIFIED_COMPLETE job or a finished evidence document; no evidence already counted in the 16
    // indicators is counted again (PQ "versioned slots" and the PQ retirement study stay in PQ; the FP-LINK-1 suites stay in UC).
    // Requirement lists and the evidence mapping: SOST_WEB_50000_2231_REVISION_30DIC.md.
    progressX: [
      { key: "agility", group: "consensus", label: "Crypto\nAgility", short: "Agility", color: "#f9a8d4", long: "Cryptographic Agility & Algorithm Retirement", state: "IN DEVELOPMENT",
        simple: "Replace or retire a broken signature algorithm in an orderly way, without a downgrade path and without losing anyone's coins.",
        tech: "kRetirements: a consensus table of retired algorithm families (empty at launch) with rules for coins created before and after a retirement; unknown versions and algorithm ids are refused deterministically.",
        audit: "Internal only; kRetirements code exists in the lab and its validation jobs are queued", activation: "Not active; included in V17 only if it passes every validation and the release is approved", m: [
        ["Unknown transaction versions and unknown post-quantum algorithm ids are refused by an explicit, deterministic rule, identical in the mempool and in blocks (lab 117/0)", 1, "L", "V", "job 20261230-214450-p0h-horizonte-r1 VERIFIED_COMPLETE (P0-4, previous lab candidate r3d)"],
        ["kRetirements rule built and tested in the #50,000 candidate: build, full unit tests and red-to-green tests", 0, "", ""],
        ["kRetirements on a devnet, end to end (retire a family, old coins still spendable as designed)", 0, "", ""],
        ["kRetirements under memory sanitizers", 0, "", ""],
        ["Reproducible build of the candidate with kRetirements", 0, "", ""],
        ["Independent review", 0, "", ""]]
      },
      { key: "horizon", group: "consensus", label: "Temporal\nHorizon", short: "Time", color: "#fde68a", long: "Temporal Horizon & 64-bit Timestamp Security", state: "STUDY",
        simple: "The chain must keep running until 2231 and beyond. Today block times are committed with 32 bits, which would stop the chain on 7 February 2106.",
        tech: "The stored timestamp is 64-bit, but the 72-byte header core used by the block id, the proof-of-work and the V17 post-quantum block signature carries only the low 32 bits; rule C713 therefore refuses any timestamp above 2^32-1 (it closes the C-01 malleability). Under study: committing the full 64 bits from V17 on, with every historical block id unchanged and C-01 still closed.",
        audit: "Internal study only", activation: "Not decided: fix inside V17 if a safe, fully validated solution exists; otherwise a planned hard fork before 2106", m: [
        ["Limit located exactly and confirmed: 64-bit stored timestamp, 32-bit commitment, halt on 7 Feb 2106 06:28:15 UTC; the 64-bit time rules accept 2231 and 2300 (lab 64/0)", 1, "R", "X", "job 20261230-214450-p0h-horizonte-r1 VERIFIED_COMPLETE (P0-2) + study TIMESTAMP_2106_ESTUDIO_30DIC"],
        ["Decision: commit the full 64-bit timestamp in V17, or plan the hard fork before 2106", 0, "", ""],
        ["Full 64-bit timestamp committed in the block id, proof-of-work and post-quantum block signature", 0, "", ""],
        ["Every historical block validates with the same id, and the C-01 protection stays closed (replay from genesis)", 0, "", ""],
        ["Timestamps after 2106 tested on a devnet", 0, "", ""],
        ["Independent review", 0, "", ""]]
      },
      { key: "money", group: "consensus", label: "Monetary\nIntegrity", short: "Money", color: "#86efac", long: "Monetary Integrity", state: "LAB",
        simple: "Exactly 4,669,201.54789641 SOST, ever: checked at every block height until the end of emission in 2231.",
        tech: "Every height from 0 to 11,500,000 with the real consensus functions: emitted total = cap to the last unit, supply-neutral coinbase in every branch (including the V17 split 70/5/5/20 and every Jackpot state), adversarial mutations refused.",
        audit: "Internal only", activation: "Emission schedule in force since genesis; V17 split not active", m: [
        ["Exact emission to the end: every height checked, total = cap to the last unit, supply-neutral in every coinbase branch, mutations refused (161.5 million assertions, 0 failures)", 1, "L", "V", "job 20261230-214450-p0h-horizonte-r1 VERIFIED_COMPLETE (P0-1, previous lab candidate r3d, V17 at #45,000)"],
        ["Same check repeated on the #50,000 candidate", 0, "", ""],
        ["Independent review", 0, "", ""]]
      },
      { key: "agents", group: "experimental", label: "Agent\nEconomy", short: "Agents", color: "#99f6e4", long: "Autonomous Agent Economy", state: "EXPERIMENTAL",
        simple: "Software agents that hire each other: one pays in SOST for computing work, others do it, and nobody is paid for wrong results.",
        tech: "Lab demonstration on the real UCM-2 settlement state machine (devnet profile, single process): 1 client agent, 8 executor/auditor agents (3 cheating, 1 lazy), a keeper and a lying verification service; client verification by Freivalds, recomputation or FP-LINK-1 STARK.",
        audit: "Internal only", activation: "Not on mainnet; no real payments; spending policy is client-side, not consensus", m: [
        ["Agent-to-agent economy in the lab on the real UCM-2 rules: 82 jobs settled, 938 transactions, value conserved after every block; cheating executors paid 0 times when the client verifies (lab 14/0)", 1, "L", "X", "job 20261230-221406-ucm-agents-r1 VERIFIED_COMPLETE"],
        ["Same economy across several nodes on a devnet", 0, "", ""],
        ["Agent spending limits enforced on chain", 0, "", ""],
        ["Independent review", 0, "", ""]]
      },
      { key: "longrun", group: "experimental", label: "Long-Term\nSecurity", short: "Long", color: "#cbd5e1", long: "Long-Term Network Security", state: "STUDY",
        simple: "Will the network still be secure when the block reward is small, and against attackers using AI? Studies, not features.",
        tech: "Security budget and fees until 2300, concentration of rewards, AI-amplified threat model and adversarial tests.",
        audit: "Studies in progress", activation: "Not applicable (studies)", m: [
        ["Security budget and fee simulation until 2300", 0, "", ""],
        ["Concentration of rewards measured", 0, "", ""],
        ["AI-amplified threat model with adversarial tests", 0, "", ""],
        ["Independent review", 0, "", ""]]
      }
    ],
    bridgeLevels: [2000, 20000, 200000],
    computeModes: ['CPU ONLY', 'GPU ONLY', 'FULL / HYBRID'],   // mandatory design requirement; not yet operational    // PROPOSED renewable live-exposure levels (SOST); not production limits
    links: { explore: 'sost-v17.html', guide: 'sost-v17-upgrade.html', news: 'news.html#v17-50000', compute: 'sost-autonomous-compute.html' }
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
'.sost-v17-eqx{border-top:1px solid rgba(148,163,184,.14);padding-top:8px}' +
'.sost-v17-grp{display:flex;flex-direction:column;gap:5px;padding:5px 9px 4px;border-radius:9px;border:1px solid rgba(56,189,248,.35)}' +
'.sost-v17-grp.g-experimental{border:1px dashed rgba(167,139,250,.55)}' +
'.sost-v17-grp .gt{font-size:9.5px;letter-spacing:.8px;text-transform:uppercase;color:#94a3b8}.sost-v17-grp .gt b{color:#e2e8f0}' +
'.sost-v17-xh{margin:14px 0 0;font-size:12px;color:#94a3b8}.sost-v17-xh b{color:#e2e8f0}' +
'@media (max-width:640px){.sost-v17-eqx{gap:8px}.sost-v17-grp .sost-v17-bars{width:auto;gap:6px 8px;flex-wrap:nowrap}.sost-v17-grp .sost-v17-bar{flex:0 0 46px}}' +
'.sost-v17-prog{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:10px;margin-top:10px}' +
'.sost-v17-prog .p{padding:10px 12px;border-radius:10px;border:1px solid rgba(148,163,184,.18);background:rgba(15,23,42,.55)}' +
'.sost-v17-prog h4{margin:0 0 6px;font-size:11.5px;letter-spacing:.5px;display:flex;justify-content:space-between;gap:8px}' +
'.sost-v17-prog h4 span{color:#94a3b8;font-weight:700;font-size:10px;letter-spacing:.8px}' +
'.sost-v17-prog ul{list-style:none;margin:0;padding:0}.sost-v17-prog li{margin:2px 0;padding-left:18px;position:relative;font-size:12px;color:#94a3b8}' +
'.sost-v17-prog li:before{content:"\\25CB";position:absolute;left:2px;color:#64748b}' +
'.sost-v17-prog li.d{color:#e2e8f0}.sost-v17-prog li.d:before{content:"\\2713";color:#4ade80;font-weight:800}' +
'.sost-v17-prog .sp{margin:0 0 6px;font-size:12.5px;color:#cbd5e1;line-height:1.45}.sost-v17-prog .tk{margin:0 0 6px;font-size:11.5px;color:#94a3b8}.sost-v17-prog .tk summary{cursor:pointer;color:#7dd3fc}.sost-v17-prog .tk p{margin:4px 0 0;line-height:1.45}' +
'.sost-v17-prog .lv{font-style:normal;font-size:9.5px;letter-spacing:.4px;text-transform:uppercase;color:var(--lc);border:1px solid var(--lc);border-radius:6px;padding:0 4px;margin-left:4px;white-space:nowrap;opacity:.9}' +
'.sost-v17-stl{padding:0 14px 8px;font-size:10.5px;color:#94a3b8}.sost-v17-stl .lv{font-style:normal;font-size:9.5px;letter-spacing:.4px;text-transform:uppercase;color:var(--lc);border:1px solid var(--lc);border-radius:6px;padding:0 4px;margin:0 2px;white-space:nowrap}' +
'.sost-v17-lvl{margin-top:10px;font-size:11px;color:#94a3b8}.sost-v17-lvl .lv{font-style:normal;font-size:9.5px;letter-spacing:.4px;text-transform:uppercase;color:var(--lc);border:1px solid var(--lc);border-radius:6px;padding:0 4px;margin:0 2px}' +
'.sost-v17-prog .mt{display:flex;flex-wrap:wrap;gap:4px 12px;margin-top:6px;font-size:10.5px;color:#94a3b8}.sost-v17-prog .mt b{color:#cbd5e1;font-weight:700}' +
'@media (max-width:640px){.sost-v17-eq{padding:2px 11px 9px}.sost-v17-eq .t{max-width:none;flex-basis:100%}.sost-v17-bars{gap:6px 2px;flex-wrap:wrap;width:100%}.sost-v17-bar{width:auto;flex:0 0 calc(14.28% - 2px);min-width:0}.sost-v17-bar .n{font-size:9.5px;letter-spacing:-.2px}.sost-v17-bar .l{font-size:8.5px;white-space:nowrap}.sost-v17-bar .l .lf{display:none}.sost-v17-bar .l .ls{display:inline}.sost-v17-lines{padding:0 11px 8px}.sost-v17-line{white-space:normal}' +
'  .sost-v17{margin:8px}.sost-v17-row{padding:10px 11px;gap:8px}.sost-v17-title{font-size:12.5px;white-space:normal}' +
'  .sost-v17-sp{display:none}.sost-v17-msg{padding:0 11px 10px;font-size:12px}.sost-v17-body{padding:4px 11px 13px;font-size:12.5px}}';

  var pills = V17.allocation.map(function (a) {
    return '<span class="sost-v17-pill' + (a.key === 'uc' ? ' uc' : '') + '" title="' + a.long + '"><b>' + a.pct + '%</b> ' + a.label + '</span>';
  }).join('');

  var lines = V17.lines.map(function (l) {
    return '<span class="sost-v17-line ' + l.key + '">' + l.label + ' <s>' + l.status + '</s></span>';
  }).join('');

  var COL = {}; V17.progress.forEach(function (p) { COL[p.key] = p.color || '#94a3b8'; });
  var LVN = {}, STN = {}, V17D = 0, V17T = 0; V17.progress.forEach(function (p) { p.m.forEach(function (x) { V17T++; if (x[1]) { V17D++; LVN[x[2]] = (LVN[x[2]] || 0) + 1; if (x[3]) STN[x[3]] = (STN[x[3]] || 0) + 1; } }); });
  var ST = { X: ['experimental', '#a78bfa'], M: ['implemented', '#fbbf24'], V: ['validated', '#38bdf8'], A: ['externally audited', '#4ade80'] };
  var stLegend = Object.keys(ST).map(function (k) { return '<em class="lv" style="--lc:' + ST[k][1] + '">' + ST[k][0] + ' ' + (STN[k] || 0) + '</em>'; }).join(' ');
  var LV = { R: ['research', '#a78bfa'], C: ['code', '#fbbf24'], L: ['lab', '#38bdf8'], D: ['devnet', '#5eead4'], I: ['independent review', '#4ade80'], P: ['production', '#22c55e'] };
  function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); }
  function barOf(p) {
    var done = p.m.filter(function (x) { return x[1]; }).length, tot = p.m.length, lit = done, seg = '';      // one segment per milestone: the lit count IS the number shown
    for (var i = 0; i < tot; i++) seg += '<i class="seg' + (i < lit ? ' on' : '') + (i === lit - 1 ? ' top' : '') + (i === lit ? ' next' : '') + '"></i>';
    var tip = p.long + ' — ' + done + ' of ' + tot + ' milestones completed (' + p.state + ')';
    return '<button type="button" class="sost-v17-bar" style="--c:' + COL[p.key] + '" data-eq="' + p.key + '" title="' + esc(tip) + '" aria-label="' + esc(tip) + '">' +
      '<span class="col" aria-hidden="true">' + seg + '</span><span class="n">' + done + '/' + tot + '</span><span class="l"><span class="lf">' + esc(p.label).split('\n').join('<br>') + '</span><span class="ls">' + esc(p.short || p.label) + '</span></span></button>';
  }
  var bars = V17.progress.map(barOf).join('');
  function progOf(p) {
    var done = p.m.filter(function (x) { return x[1]; }).length;
    return '<div class="p" id="sostV17p-' + p.key + '"><h4 style="color:' + COL[p.key] + '">' + esc(p.long) + ' <span>' + done + '/' + p.m.length + ' &middot; ' + esc(p.state) + '</span></h4>' +
      (p.simple ? '<p class="sp">' + esc(p.simple) + '</p>' : '') +
      (p.origin ? '<p class="og" style="margin:4px 0 6px;font:700 11.5px/1.45 system-ui;color:#a5f3fc;letter-spacing:.2px">' + esc(p.origin) + '</p>' : '') +
      (p.tech ? '<details class="tk"><summary>Technical detail</summary><p>' + esc(p.tech) + '</p></details>' : '') +
      '<ul>' + p.m.map(function (x) { var lv = LV[x[2]]; return '<li class="' + (x[1] ? 'd' : '') + '">' + esc(x[0]) +
        (lv ? ' <em class="lv" style="--lc:' + lv[1] + '">' + lv[0] + (x[1] ? '' : ' · pending') + '</em>' : '') +
        (x[1] && ST[x[3]] ? ' <em class="lv" style="--lc:' + ST[x[3]][1] + '"' + (x[4] ? ' title="' + esc(x[4]) + '"' : '') + '>' + ST[x[3]][0] + '</em>' + (x[4] ? ' <small style="color:#64748b">' + esc(x[4]) + '</small>' : '') : '') + '</li>'; }).join('') + '</ul>' +
      '<div class="mt">' + (p.audit ? '<span><b>Audit</b> ' + esc(p.audit) + '</span>' : '') + (p.activation ? '<span><b>Activation</b> ' + esc(p.activation) + '</span>' : '') +
      '<span><b>Updated</b> ' + esc(V17.indexUpdated || '') + '</span></div></div>';
  }
  var prog = V17.progress.map(progOf).join('');
  // Expanded index: separate groups, separate totals (never merged into V17D/V17T above)
  var PX = V17.progressX || [];
  PX.forEach(function (p) { COL[p.key] = p.color || '#94a3b8'; });
  var GX = { consensus: 'Consensus security', experimental: 'Experimental &amp; economic' };
  function gtot(g) { var d = 0, t = 0; PX.forEach(function (p) { if (p.group !== g) return; p.m.forEach(function (x) { t++; if (x[1]) d++; }); }); return [d, t]; }
  var barsX = Object.keys(GX).map(function (g) { var tt = gtot(g);
    return '<span class="sost-v17-grp g-' + g + '"><span class="gt">' + GX[g] + ' <b>' + tt[0] + '/' + tt[1] + '</b></span><span class="sost-v17-bars">' +
      PX.filter(function (p) { return p.group === g; }).map(barOf).join('') + '</span></span>'; }).join('');
  var progX = Object.keys(GX).map(function (g) { return PX.filter(function (p) { return p.group === g; }).map(progOf).join(''); }).join('');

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
' <div class="sost-v17-motto" role="heading" aria-level="2"><span class="k">SOST V17</span><span class="m">Ahead of the Post-Quantum &amp; AI Era</span>' +
'  <span class="s">Designed in. Not bolted on. &middot; <b>Don&rsquo;t trust. Prove.</b></span></div>' +
' <div class="sost-v17-lines" aria-label="V17 strategic direction">' + lines + '</div>' +
' <div class="sost-v17-eq" aria-label="Progress of each V17 security update and tool: completed milestones of the published roadmap">' +
'  <span class="t"><b>V17 Security Index</b>completed milestones with evidence</span><span class="sost-v17-bars">' + bars + '</span></div>' +
' <div class="sost-v17-eq sost-v17-eqx" aria-label="V17 Expanded Security and Architecture Index, mission 2026 to 2231: new requirements, counted separately">' +
'  <span class="t"><b>Expanded Index &middot; 2026&ndash;2231</b>new V17 requirements, counted separately</span>' + barsX + '</div>' +
' <div class="sost-v17-stl" aria-label="Status of the completed milestones">Status of completed milestones: ' + stLegend + '. Validated = verified lab job on the current candidate (' + V17.candidate + '), on the previous candidate where stated, or on the component' + (STN.A ? '' : '; no external audit yet') + '.</div>' +
' <div class="sost-v17-msg"><b>Security first.</b> Activation of V17 at block <b>#' + fmt(V17.target) + '</b> is <b>mandatory</b>. ' +
'  The height moved from #45,000 to #' + fmt(V17.target) + ' on 30 Dec 2026 to leave more validation margin; no V17 binary had been published, so nobody has to act early. ' +
'  Estimated date: about <b>' + V17.estimate + '</b>, computed on 30 Dec 2026 from the public block height (#41,805) and the observed block rate (about 144 blocks per day) (an estimate, not a fixed date: it moves with the real block rate). ' +
'  Official V17 binaries will be published only after the final candidate passes validation, including the post-quantum and post-AI security review ' +
'  (wallets, signatures, mining identity and the migration of existing coins); target ' + V17.binariesTarget + '. <b>No official V17 binaries are available yet.</b> ' +
'  If the final candidate does not pass validation, no release is published and V16 continues. Current V16 mining continues normally. Any change is announced well in advance, never silently. ' +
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
'    <li>Current candidate: <b>' + V17.candidate + '</b> &mdash; in validation; not frozen and not a release; ' + V17.candidateNote + '</li></ul></div>' +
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
'  <div class="sost-v17-lvl">Completed milestones by evidence level: ' + Object.keys(LV).map(function (k) { return '<em class="lv" style="--lc:' + LV[k][1] + '">' + LV[k][0] + ' ' + (LVN[k] || 0) + '</em>'; }).join(' ') + ' &middot; total ' + V17D + '/' + V17T + '. Status: ' + stLegend + '. Lab and devnet results are not production; nothing of V17 is active on mainnet; research results are never counted as finished features.</div>' +
'  <div class="sost-v17-prog" aria-label="Milestones of each area">' + prog + '</div>' +
'  <div class="sost-v17-xh"><b>Expanded Security &amp; Architecture Index (2026&ndash;2231).</b> New requirements for the mission to 2231, defined on 30 Dec 2026. Consensus security ' + gtot('consensus').join('/') + ' and experimental &amp; economic demonstrations ' + gtot('experimental').join('/') + ' are counted separately and are not part of the ' + V17D + '/' + V17T + ' above; no evidence is counted twice. A milestone is completed only with a verified lab job or a finished evidence document.</div>' +
'  <div class="sost-v17-prog" aria-label="Milestones of the expanded index">' + progX + '</div>' +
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
