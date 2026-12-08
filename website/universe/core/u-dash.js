/* SOST Dashboard — unified operations centre (owner 30-Nov-2026).
 *
 * Architecture
 *   store   : global UI state (mode LIVE|DEMO, level basic|pro, collapsed menu, watched address). Per-viewer convenience only.
 *   LIVE    : read-only adapter. Same-origin collector snapshot (../api/control_room.json) and, on request only, one public
 *             read-only RPC (getaddressinfo through the site's /rpc proxy, as the Explorer does). Never a key, never a signature,
 *             never a write. Anything that is not live on mainnet is shown with its real status and no numbers.
 *   DEMO    : one coherent simulated economy in this browser: a virtual wallet of 10,000 SOST shared by every department.
 *             Every action moves the same balance and the same history. Cannot reach a key, a fund, a node or mainnet:
 *             the DEMO adapter makes no network call at all.
 *   DEPS    : departments (Overview, Useful Compute, Universal Assets, Bridge, Registry, Wallet, Mining, Explorer, AEGIS, Settings)
 *             render from (store, adapter) and never talk to the network themselves.
 * Real operations stay in the existing pages (Wallet / Digital Vault, Protocol Registry, Explorer): the Dashboard links to them and
 * does not duplicate them.
 */
(function (root) {
  'use strict';
  var U = root.SOSTU, V = U.v17p, T = V.t, esc = V.esc, num = V.num, st = V.st;
  function $(i) { return document.getElementById(i); }
  function L(en, es) { return '<span lang="en">' + en + '</span><span lang="es">' + es + '</span>'; }
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }

  // ------------------------------------------------------------------ store
  var SKEY = 'sost-dash-v1', DKEY = 'sost-dash-demo-v1';
  var store = { mode: 'live', level: 'basic', collapsed: false, watch: '' };
  var UATABS = ['tok', 'mkt', 'auc', 'draw', 'fund', 'pass'];
  try { var sv = JSON.parse(ls(SKEY) || 'null'); if (sv) { if (sv.mode === 'demo' || sv.mode === 'live') store.mode = sv.mode; if (sv.level === 'pro') store.level = 'pro'; store.collapsed = !!sv.collapsed; if (sv.aucRole === 'earn') store.aucRole = 'earn'; if (sv.brDir === 'from') store.brDir = 'from'; if (UATABS.indexOf(sv.uaTab) >= 0) store.uaTab = sv.uaTab; if (/^sost1[0-9a-f]{40}$/.test(sv.watch || '')) store.watch = sv.watch; } } catch (e) {}
  function save() { ls(SKEY, JSON.stringify(store)); }
  function setStore(p) { for (var k in p) store[k] = p[k]; save(); render(); }

  // ------------------------------------------------------------------ DEMO adapter (no network, no keys)
  var DEMO_ADDR = 'sost1demo' + '0'.repeat(31) + 'd3m0';   // deliberately NOT a valid SOST address (contains non-hex)
  var FEE = 0.00003;                                      // SOST network fee of a ~300-byte transaction at the 10 stocks/byte relay floor (3,000 stocks)
  var MIN_EXIT = 0.0001;                                  // WSostBridge.MIN_EXIT = 10,000 stocks (SOST dust threshold)
  function fee(n) { return num(n, 5); }
  var GEN_FEE = FEE;                                      // owner 29/30-Nov (option B): a new asset pays only the ordinary network fee
  var CAP = 16;                                           // V17 candidate rule: new assets per block
  function demoNew() {
    return { v: 1, sid: Math.random().toString(36).slice(2), height: 45000, bal: 10000, bond: 0, aucLocked: 0, ops: 0, seq: 0, assetsInBlock: 0,
      jobs: [], provider: null, assets: [], queue: [],
      bridge: { locked: 0, supply: 0, mine: 0, halted: false, forged: 0 },
      reg: [], hist: [], notes: [], series: [[0, 10000]] };
  }
  var D = null, BOOTED = false, CONFLICT = false;
  function demoLoad() { if (D) return D; var raw = ls(DKEY); try { D = JSON.parse(raw || 'null'); } catch (e) { D = null; } if (!D || D.v !== 1) D = demoNew(); migrate();
    // 1-Dec-2026: persist a migrated economy at once. Before, an economy saved without a sid got a NEW random sid on every load,
    // so demoSync() reloaded it before each click and every sid-guarded DEMO action (bridge confirm, saves) was silently refused.
    if (raw) { var now = JSON.stringify(D); if (now !== raw) { try { localStorage.setItem(DKEY, now); } catch (e) {} } }
    return D; }
  // compare-and-set: a save only succeeds on top of the revision this tab loaded; otherwise the other tab's state wins
  function demoSave() {
    var raw = ls(DKEY), o = null; try { o = raw ? JSON.parse(raw) : null; } catch (e) { o = null; }
    // a conflict is ONLY a newer copy written elsewhere (another tab/window, or this page restored from the back/forward cache
    // after another instance saved). An older stored copy means our own previous write failed: writing again is correct.
    // 1-Dec-2026: an economy saved before the multi-tab guard (30-Nov morning) has no sid; it is THIS economy, adopted here.
    // Treating it as "another tab" refused every DEMO action for ever (migrate() gives a fresh random sid on every load).
    if (o && ((o.sid && o.sid !== D.sid) || (o.rev || 0) > (D.rev || 0))) {
      D = null; demoLoad(); CONFLICT = true;
      toast(T('Another tab changed the DEMO at the same moment: your last action was not applied. Please repeat it.', 'Otra pestaña cambió la DEMO en el mismo instante: tu última acción no se aplicó. Repítela.'), 'bad');
      setTimeout(render, 0); return false;
    }
    D.rev = Math.max(D.rev || 0, o && o.sid === D.sid ? o.rev || 0 : 0) + 1;
    try { localStorage.setItem(DKEY, JSON.stringify(D)); } catch (e) {
      D.rev--; toast(T('This browser refused to save the DEMO (storage full or blocked). Your action stays on screen until you reload.', 'El navegador no dejó guardar la DEMO (almacenamiento lleno o bloqueado). Tu acción queda en pantalla hasta que recargues.'), 'bad'); }
    return true;
  }
  // re-read the saved economy before anything can write it (back/forward cache, tab woken up, menu navigation)
  function demoSync() { if (store.mode !== 'demo' || !D) return false; var raw = ls(DKEY); if (!raw || raw === JSON.stringify(D)) return false; D = null; demoLoad(); return true; }
  function demoReset() { BRP = null; BRX = null; clearInterval(BRT); lsDel(DKEY); D = demoNew(); migrate(); demoSave(); toast(T('DEMO reset: 10,000 virtual SOST.', 'DEMO reiniciada: 10.000 SOST virtuales.'), 'ok'); render(); }
  var MAXV = 1e9;   // DEMO ceiling for any price or amount
  function r2(x) { return Math.round(x * 1e8) / 1e8; }
  function newBlock(n) { D.height += n || 1; D.assetsInBlock = 0;
    // assets that did not fit in the previous block enter now (16 per block)
    while (D.queue.length && D.assetsInBlock < CAP) { var a = assetBy(D.queue.shift()); if (!a) continue; a.h = D.height; a.state = 'confirmed'; D.assetsInBlock++; log('ua', 'ok', T('Asset ' + a.sym + ' confirmed in block #' + num(D.height) + ' (was waiting: the previous block was full).', 'Activo ' + a.sym + ' confirmado en el bloque #' + num(D.height) + ' (esperaba: el bloque anterior estaba lleno).'), 0); } }
  // log(dep, kind ok|bad|warn|info, text, amount) — one history for every department; moves the shared balance
  function log(dep, k, text, amt) {
    if (amt && !isFinite(amt)) return;
    D.seq++; D.ops++; if (amt) D.bal = r2(D.bal + amt);
    D.hist.unshift({ id: D.seq, h: D.height, t: Date.now(), dep: dep, k: k, x: text, a: amt || 0, b: D.bal });
    while (D.hist.length > 400) { var old = D.hist.pop(); D.histBase = r2((D.histBase || 0) + (old.a || 0)); }
    D.series.push([D.seq, D.bal]); if (D.series.length > 200) D.series.shift();
    if (k === 'bad' || k === 'warn') { D.notes.unshift({ id: D.seq, dep: dep, k: k, x: text, read: false }); if (D.notes.length > 50) D.notes.length = 50; }
  }
  function spend(amount, dep, text) {
    if (!(amount > 0)) return true;
    if (D.bal < amount) { log(dep, 'bad', T('Refused: insufficient virtual balance (', 'Rechazado: saldo virtual insuficiente (') + num(D.bal, 2) + ' < ' + num(amount, 2) + ' SOST).', 0); toast(T('Insufficient virtual balance.', 'Saldo virtual insuficiente.'), 'bad'); return false; }
    log(dep, 'info', text, -amount); return true;
  }
  function commit(msg, k) { if (!demoSave()) return false; if (msg) toast(msg, k || 'ok'); render(); return true; }

  // ---- DEMO: Autonomous Useful Compute (customer jobs + provider), following the UCM-2 life cycle
  var JOB_STEPS = ['OPEN', 'DRAWN', 'COMMITTED', 'REVEALED', 'AUDITED', 'SETTLED'];
  var PRICE = { int8: 0.002, wasm: 0.004 };   // simulated SOST per leaf per provider
  function quote(kind, leaves, prov, audit, tip) { var work = PRICE[kind] * leaves * prov, aud = work * audit / 100 * 1.5; return { work: r2(work), audit: r2(aud), tip: r2(tip), total: r2(work + aud + tip + FEE) }; }
  function jobOpen(f) {
    var q = quote(f.kind, f.leaves, f.prov, f.audit, f.tip);
    if (!spend(q.total, 'auc', T('UCM-2 OPEN: job deposit locked (', 'UCM-2 OPEN: depósito del trabajo bloqueado (') + num(f.leaves) + ' ' + T('leaves', 'hojas') + ', ' + f.prov + ' ' + T('providers', 'proveedores') + ', ' + T('audit', 'auditoría') + ' ' + f.audit + ' %).')) return commit();
    D.aucLocked = r2(D.aucLocked + q.total - FEE); did('job');
    D.jobs.unshift({ id: D.seq, kind: f.kind, leaves: f.leaves, prov: f.prov, audit: f.audit, scen: f.scen, mode: f.mode, q: q, step: 0, h0: D.height, out: null });
    newBlock(); commit(T('Job opened (simulated).', 'Trabajo abierto (simulado).'));
  }
  function jobStep(id, toEnd) {
    var j = D.jobs.filter(function (x) { return x.id === id; })[0]; if (!j || j.step >= 5 || j.out) return;
    do {
      if (j.scen === 'cancel' && j.step === 0) {   // cancelled before the selection: full refund of the locked deposit
        j.out = 'CANCELLED'; D.aucLocked = r2(D.aucLocked - (j.q.total - FEE)); log('auc', 'warn', T('UCM-2 CANCEL before the selection: deposit refunded in full.', 'UCM-2 CANCEL antes del sorteo: depósito devuelto íntegro.'), r2(j.q.total - FEE)); break; }
      j.step++; newBlock();
      if (j.step === 1) log('auc', 'info', T('Selection: ' + j.prov + ' bonded providers selected by consensus seed.', 'Sorteo: ' + j.prov + ' proveedores con fianza elegidos por la semilla del consenso.'), 0);
      if (j.step === 2) log('auc', 'info', T('Providers committed result hashes (' + j.mode + ').', 'Los proveedores comprometieron los hashes del resultado (' + j.mode + ').'), 0);
      if (j.step === 3) log('auc', j.scen === 'silent' ? 'warn' : 'info', j.scen === 'silent' ? T('One provider did not reveal: counted as a rejection.', 'Un proveedor no reveló: cuenta como rechazo.') : T('All results revealed.', 'Todos los resultados revelados.'), 0);
      if (j.step === 4) log('auc', j.scen === 'fraud' ? 'bad' : 'ok', j.scen === 'fraud' ? T('Audit: a sampled leaf does not match → provider REJECTED, its bond is penalised.', 'Auditoría: una hoja muestreada no coincide → proveedor RECHAZADO, su fianza es penalizada.') : T('Audit: every sampled leaf matches.', 'Auditoría: todas las hojas muestreadas coinciden.'), 0);
      if (j.step === 5) {   // settle: pay honest providers + verifier nodes + keeper tip; refund the rest to the customer
        var bad = j.scen === 'fraud' || j.scen === 'silent' ? 1 : 0, per = j.q.work / j.prov, paid = r2(per * (j.prov - bad) + j.q.audit + j.q.tip), refund = r2(j.q.total - FEE - paid);
        D.aucLocked = r2(D.aucLocked - (j.q.total - FEE)); j.out = bad ? 'SETTLED · PARTIAL' : 'SETTLED';
        log('auc', 'ok', T('SETTLE by a keeper: providers and verification nodes paid ' + num(paid, 4) + ' SOST; refund to you ' + num(refund, 4) + ' SOST' + (bad ? ' (share of the rejected provider).' : '.'), 'SETTLE por un keeper: proveedores y nodos verificadores cobran ' + num(paid, 4) + ' SOST; se te devuelven ' + num(refund, 4) + ' SOST' + (bad ? ' (la parte del proveedor rechazado).' : '.')), refund);
      }
    } while (toEnd && j.step < 5 && !j.out);
    commit();
  }
  function provRegister(mode, bond) {
    if (D.provider) return;
    if (!spend(r2(bond + FEE), 'auc', T('UCM-2 REGISTER as provider (' + mode + '): bond locked.', 'UCM-2 REGISTER como proveedor (' + mode + '): fianza bloqueada.'))) return commit();
    D.bond = bond; D.provider = { mode: mode, earned: 0, jobs: 0, rejected: 0 }; D.provJobs = D.provJobs || 0; newBlock(); commit(T('Registered as provider (simulated).', 'Registrado como proveedor (simulado).'));
  }
  function provJob(cheat) {
    var p = D.provider; if (!p) return; newBlock(3); p.jobs++;
    if (cheat) { var pen = r2(Math.min(D.bond, D.bond * .5)); D.bond = r2(D.bond - pen); p.rejected++;
      log('auc', 'bad', T('You were drawn and returned a wrong leaf: audit caught it. Bond penalty ' + num(pen, 2) + ' SOST, no pay.', 'Te sortearon y devolviste una hoja errónea: la auditoría lo detectó. Penalización de fianza ' + num(pen, 2) + ' SOST, sin pago.'), 0);
      return commit(T('Fraud caught (simulated).', 'Fraude detectado (simulado).'), 'bad'); }
    var pay = r2(0.002 * 4096 * (p.mode === 'GPU_ONLY' ? 1 : p.mode === 'FULL' ? 1.1 : 1)); p.earned = r2(p.earned + pay); D.provEarned = r2((D.provEarned || 0) + pay); did('earn');
    log('auc', 'ok', T('Drawn for a 4,096-leaf job, computed on ' + (p.mode === 'CPU_ONLY' ? 'CPU' : p.mode === 'GPU_ONLY' ? 'GPU' : 'GPU + CPU self-check') + ', audit passed. CLAIM ' + num(pay, 4) + ' SOST.', 'Asignado Entrópicamente para un trabajo de 4.096 hojas, calculado en ' + (p.mode === 'CPU_ONLY' ? 'CPU' : p.mode === 'GPU_ONLY' ? 'GPU' : 'GPU + autocomprobación en CPU') + ', auditoría superada. CLAIM ' + num(pay, 4) + ' SOST.'), pay);
    commit();
  }
  function provExit() { if (!D.provider) return; var b = D.bond; D.bond = 0; D.provider = null; newBlock(); log('auc', 'info', T('UCM-2 EXIT + WITHDRAW: bond returned after the exit delay.', 'UCM-2 EXIT + WITHDRAW: fianza devuelta tras el retardo de salida.'), r2(b - FEE)); commit(); }

  // ---- DEMO: Universal Assets (as if the gate were open; mainnet: disabled)
  function assetCreate(f, quiet) {
    var e = [];
    if (!/^[A-Za-z0-9._-]{1,12}$/.test(f.sym)) e.push(T('symbol: 1–12 letters, digits, . _ -', 'símbolo: 1–12 letras, cifras, . _ -'));
    if (f.name.length > 32) e.push(T('name longer than 32', 'nombre de más de 32'));
    if (!(f.dec >= 0 && f.dec <= 18)) e.push(T('decimals 0–18', 'decimales 0–18'));
    if (!(f.max >= 1) || BigInt(Math.floor(f.max)) * (10n ** BigInt(f.dec || 0)) > 2n ** 62n) e.push(T('maximum supply above 2^62 base units', 'suministro máximo por encima de 2^62 unidades base'));
    if (!(f.mint >= 1 && f.mint <= f.max)) e.push(T('initial mint must be 1..maximum', 'la acuñación inicial debe ser 1..máximo'));
    if (f.pol === 0 && f.mint !== f.max) e.push(T('FIXED: initial mint must equal the maximum', 'FIXED: la acuñación inicial debe ser igual al máximo'));
    if (e.length) { log('ua', 'bad', T('ASSET_GENESIS invalid, refused by consensus: ', 'ASSET_GENESIS inválido, rechazado por el consenso: ') + e.join('; ') + '.', 0); if (!quiet) commit(T('Invalid asset (see history).', 'Activo inválido (ver historial).'), 'bad'); return; }
    if (!spend(GEN_FEE, 'ua', T('ASSET_GENESIS ' + f.sym + ': transaction fee only (no creation fee).', 'ASSET_GENESIS ' + f.sym + ': solo tarifa de transacción (sin comisión de creación).'))) { if (!quiet) commit(); return; }
    var a = { id: D.seq, sym: f.sym, name: f.name, dec: f.dec, pol: f.pol, max: f.max, held: f.mint, issued: f.mint, auth: f.pol === 1, h: D.height, state: 'confirmed', aid: fakeId(f.sym + D.seq) };
    if (D.assetsInBlock >= CAP) { a.state = 'waiting'; D.queue.push(a.id); log('ua', 'warn', T('Block #' + num(D.height) + ' already has 16 new assets: ' + f.sym + ' waits for the next block.', 'El bloque #' + num(D.height) + ' ya tiene 16 activos nuevos: ' + f.sym + ' espera al siguiente bloque.'), 0); }
    else { D.assetsInBlock++; log('ua', 'ok', T('Asset ' + f.sym + ' created: ' + num(f.mint) + ' units' + (f.pol ? ', you hold its issuance authority.' : ', supply fixed for ever.'), 'Activo ' + f.sym + ' creado: ' + num(f.mint) + ' unidades' + (f.pol ? ', tienes su autoridad de emisión.' : ', suministro fijo para siempre.')), 0); }
    D.assets.unshift(a); did('create'); if (!quiet) commit();
  }
  function fakeId(s) { var h = 2166136261 >>> 0, o = ''; for (var r = 0; r < 8; r++) { for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i) + r; h = Math.imul(h, 16777619) >>> 0; } o += ('0000000' + h.toString(16)).slice(-8); } return o; }
  function assetBy(id) { return D.assets.filter(function (a) { return a.id === id; })[0]; }
  function assetOp(id, op, n) {
    var a = assetBy(id); if (!a) return; n = Math.floor(+n || 0);
    if (a.state !== 'confirmed') { log('ua', 'bad', T(a.sym + ' is not confirmed yet.', a.sym + ' aún no está confirmado.'), 0); return commit(); }
    if (op === 'transfer' || op === 'burn') { if (!(n >= 1 && n <= a.held)) { log('ua', 'bad', T('Refused: ' + op.toUpperCase() + ' of ' + num(n) + ' ' + a.sym + ' exceeds your ' + num(a.held) + ' (asset conservation).', 'Rechazado: ' + op.toUpperCase() + ' de ' + num(n) + ' ' + a.sym + ' supera tus ' + num(a.held) + ' (conservación del activo).'), 0); return commit(T('Refused (see history).', 'Rechazado (ver historial).'), 'bad'); }
      if (!spend(FEE, 'ua', op === 'transfer' ? T('ASSET_TRANSFER ' + num(n) + ' ' + a.sym + ' to another holder.', 'ASSET_TRANSFER ' + num(n) + ' ' + a.sym + ' a otro titular.') : T('ASSET_BURN ' + num(n) + ' ' + a.sym + ': destroyed for good.', 'ASSET_BURN ' + num(n) + ' ' + a.sym + ': destruidos para siempre.'))) return commit();
      a.held -= n; if (op === 'burn') a.issued -= n; }
    if (op === 'issue') { if (!a.auth) { log('ua', 'bad', a.foreign ? T('Refused: you are not the issuer of ' + a.sym + '.', 'Rechazado: no eres el emisor de ' + a.sym + '.') : T('Refused: ' + a.sym + ' is FIXED, nobody can issue more.', 'Rechazado: ' + a.sym + ' es FIXED, nadie puede emitir más.'), 0); return commit(T('Refused (see history).', 'Rechazado (ver historial).'), 'bad'); }
      if (!(n >= 1 && a.issued + n <= a.max)) { log('ua', 'bad', T('Refused: ISSUE above the maximum supply of ' + a.sym + '.', 'Rechazado: ISSUE por encima del suministro máximo de ' + a.sym + '.'), 0); return commit(T('Refused (see history).', 'Rechazado (ver historial).'), 'bad'); }
      if (!spend(FEE, 'ua', T('ASSET_ISSUE ' + num(n) + ' ' + a.sym + ' with your issuance authority.', 'ASSET_ISSUE ' + num(n) + ' ' + a.sym + ' con tu autoridad de emisión.'))) return commit();
      a.held += n; a.issued += n; did('issue'); }
    newBlock(); commit();
  }
  function assetBatch17() { var b = D.height; for (var i = 0; i < 17; i++) assetCreate({ sym: 'BATCH' + (i + 1), name: 'Batch test ' + (i + 1), dec: 0, pol: 0, max: 100, mint: 100 }, true); commit(T('17 assets sent: 16 fit in block #' + num(b) + ', 1 waits.', '17 activos enviados: 16 caben en el bloque #' + num(b) + ', 1 espera.'), 'ok'); }

  // ---- DEMO: Bridge (same rule as the lab branch: HALTED when proven supply > locked; exits never blocked)
  function brDeposit(n) { var B = D.bridge; n = +n;
    if (B.halted) { log('bridge', 'bad', T('Deposit refused: bridge HALTED by a breach proof (deposit cap 0). Your SOST did not move.', 'Depósito rechazado: puente DETENIDO por una prueba de brecha (tope 0). Tu SOST no se movió.'), 0); return commit(T('Bridge halted: deposits refused.', 'Puente detenido: depósitos rechazados.'), 'bad'); }
    if (!(n > 0)) return;
    if (!spend(r2(n + FEE), 'bridge', T('Bridge deposit: ' + num(n, 2) + ' SOST locked in the reserve.', 'Depósito al puente: ' + num(n, 2) + ' SOST bloqueados en la reserva.'))) return commit();
    B.locked = r2(B.locked + n); did('wrap'); newBlock(6); B.supply = r2(B.supply + n); B.mine = r2(B.mine + n);
    log('bridge', 'ok', T('Converted ' + num(n, 2) + ' SOST to ' + num(n, 2) + ' wSOST: SOST locked in the reserve, proof verified, wSOST issued on Ethereum (simulated).', 'Convertidos ' + num(n, 2) + ' SOST en ' + num(n, 2) + ' wSOST: SOST bloqueados en la reserva, prueba verificada, wSOST emitidos en Ethereum (simulado).'), 0); return commit();
  }
  function brExit(n) { var B = D.bridge; n = +n;
    if (n > 0 && n < MIN_EXIT) { log('bridge', 'bad', T('Exit refused: the minimum is 0.0001 SOST (10,000 stocks, the SOST dust limit).', 'Salida rechazada: el mínimo es 0,0001 SOST (10.000 stocks, el límite de polvo de SOST).'), 0); return commit(T('Amount too small (see history).', 'Importe demasiado pequeño (ver historial).'), 'bad'); }
    if (!(n > 0) || n > B.mine) { log('bridge', 'bad', T('Exit refused: you hold ' + num(B.mine, 2) + ' wSOST.', 'Salida rechazada: tienes ' + num(B.mine, 2) + ' wSOST.'), 0); return commit(T('Exit refused (see history).', 'Salida rechazada (ver historial).'), 'bad'); }
    if (n > B.locked) { log('bridge', 'bad', T('Exit waits: the reserve cannot cover it.', 'La salida espera: la reserva no la cubre.'), 0); return commit(); }
    B.mine = r2(B.mine - n); B.supply = r2(B.supply - n); did('unwrap'); newBlock(4); B.locked = r2(B.locked - n);
    log('bridge', 'ok', T('Burned ' + num(n, 2) + ' wSOST → storage proof checked against finalized Ethereum → ' + num(n, 2) + ' SOST released' + (B.halted ? ' (exits keep working while HALTED).' : '.'), 'Quemados ' + num(n, 2) + ' wSOST → prueba de almacenamiento contra Ethereum finalizado → ' + num(n, 2) + ' SOST liberados' + (B.halted ? ' (las salidas siguen con el puente DETENIDO).' : '.')), n); return commit();   // exactly 1:1: the SOST release is a fee-less protocol transaction
  }
  function brForge() { var B = D.bridge; if (B.halted) return; B.supply = r2(B.supply + 5000); B.forged = r2(B.forged + 5000); log('bridge', 'bad', T('ATTACK (simulated): 5,000 wSOST minted on Ethereum without any deposit.', 'ATAQUE (simulado): 5.000 wSOST acuñados en Ethereum sin depósito.'), 0); commit(T('Attack simulated: supply now exceeds the reserve.', 'Ataque simulado: la circulación supera la reserva.'), 'bad'); }
  function brProve() { var B = D.bridge;
    if (B.halted) { log('bridge', 'bad', T('Proof refused: bridge already HALTED.', 'Prueba rechazada: el puente ya está DETENIDO.'), 0); return commit(); }
    if (!spend(FEE, 'bridge', T('Breach-proof envelope submitted (anyone may do it).', 'Sobre con prueba de brecha enviado (cualquiera puede hacerlo).'))) return commit();
    if (B.supply > B.locked) { B.halted = true; newBlock(); log('bridge', 'bad', T('Breach proven: totalSupply ' + num(B.supply, 2) + ' > locked ' + num(B.locked, 2) + ' → bridge HALTED for ever. New deposits refused; exits keep working.', 'Brecha demostrada: totalSupply ' + num(B.supply, 2) + ' > bloqueado ' + num(B.locked, 2) + ' → puente DETENIDO para siempre. Depósitos nuevos rechazados; las salidas siguen.'), 0); commit(T('Bridge HALTED by proof.', 'Puente DETENIDO por prueba.'), 'bad'); }
    else { log('bridge', 'ok', T('Proof refused: supply ' + num(B.supply, 2) + ' ≤ locked ' + num(B.locked, 2) + '. No false halt.', 'Prueba rechazada: circulación ' + num(B.supply, 2) + ' ≤ bloqueado ' + num(B.locked, 2) + '. Sin parada falsa.'), 0); commit(); }
  }
  function brReset() { D.bridge = { locked: 0, supply: 0, mine: 0, halted: false, forged: 0 }; log('bridge', 'info', T('Bridge scenario reset (your wSOST and the reserve cleared; SOST balance kept).', 'Escenario del puente reiniciado (tu wSOST y la reserva a cero; saldo SOST intacto).'), 0); commit(); }

  // ---- DEMO: Protocol Registry (hash computed locally; the file never leaves the browser)
  function hashFile(file) { return file.arrayBuffer().then(function (b) { return crypto.subtle.digest('SHA-256', b); }).then(function (d) { return [].map.call(new Uint8Array(d), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }); }
  function regAdd(name, hx) {
    if (D.reg.some(function (r) { return r.hash === hx; })) { log('registry', 'warn', T('Already registered: the same SHA-256 exists (first registration wins).', 'Ya registrado: el mismo SHA-256 existe (gana el primer registro).'), 0); return commit(T('Duplicate document.', 'Documento duplicado.'), 'bad'); }
    if (!spend(FEE, 'registry', T('Registry entry: SHA-256 of «' + name + '» anchored.', 'Registro: SHA-256 de «' + name + '» anclado.'))) return commit();
    newBlock(); D.reg.unshift({ id: D.seq, name: name, hash: hx, h: D.height }); did('reg'); commit(T('Registered (simulated).', 'Registrado (simulado).'));
  }

  // ---- DEMO: Wallet
  function wSend(to, n) { n = +n;
    if (!/^sost1[0-9a-f]{40}$/.test(to)) { log('wallet', 'bad', T('Send refused: not a valid SOST address (sost1 + 40 hex).', 'Envío rechazado: dirección SOST no válida (sost1 + 40 hex).'), 0); return commit(T('Invalid address.', 'Dirección no válida.'), 'bad'); }
    if (!(n > 0)) return;
    if (!spend(r2(n + FEE), 'wallet', T('Sent ' + num(n, 4) + ' SOST to ' + to.slice(0, 14) + '… (simulated, nothing leaves this browser).', 'Enviados ' + num(n, 4) + ' SOST a ' + to.slice(0, 14) + '… (simulado, nada sale de este navegador).'))) return commit();
    newBlock(); commit();
  }


  // ---- DEMO: Universal Assets modalities. On SOST they add NO consensus rule: they compose primitives the candidate already
  //      validates (native assets + OUT_ESCROW_LOCK 0x11 + OUT_HTLC_LOCK 0x12; native_assets_modalities.h). Counterparties,
  //      bidders, participants and projects below are SIMULATED participants of the DEMO economy.
  function migrate() {
    if (!D.done) D.done = {};
    if (!D.mkt) D.mkt = [{ sym: 'AURUM', name: 'Vaulted gold, 1 g per unit (demo)', px: 2.4, avail: 5000 }, { sym: 'SOLAR', name: 'Solar farm revenue share (demo)', px: 0.75, avail: 20000 }, { sym: 'ARTLOT', name: 'Fractional painting (demo)', px: 35, avail: 40 }];
    if (!D.auctions) D.auctions = [{ id: 'L1', lot: 'Vintage watch #12 (demo)', sym: 'WATCH12', n: 1, seller: 'sim', reserve: 80, my: 0, close: D.height + 300, out: null }];
    if (!D.draws) D.draws = [{ id: 'D1', name: 'Community prize entropic selection (demo)', price: 2, others: 37, mine: 0, close: D.height + 200, out: null }];
    if (!D.projects) D.projects = [{ id: 'P1', name: 'Community solar roof (demo)', goal: 3000, raised: 2300, mine: 0, deadline: D.height + 500, out: null }, { id: 'P2', name: 'Open robotics lab (demo)', goal: 8000, raised: 1200, mine: 0, deadline: D.height + 375, out: null }];
    if (!D.passports) D.passports = [];
    if (!D.seen) D.seen = {};
    if (!D.sid) D.sid = Math.random().toString(36).slice(2);
    if (D.histBase == null) D.histBase = r2(D.bal - 10000 - (D.hist || []).reduce(function (t, e) { return t + (e.a || 0); }, 0));
    if (!BOOTED) { BOOTED = true; (D.draws || []).forEach(function (x) { delete x.busy; }); }   // only a page load clears an interrupted draw
    D.queue = (D.queue || []).map(function (q) { return q && typeof q === 'object' ? q.id : q; });
  }
  function did(k) { D.done[k] = true; }
  function refused(en, es) { log('ua', 'bad', T(en, es), 0); return commit(T('Refused (see history).', 'Rechazado (ver historial).'), 'bad'); }
  function heldAsset(sym) { return D.assets.filter(function (a) { return a.foreign && a.sym === sym && a.state === 'confirmed'; })[0]; }
  function receiveAsset(sym, name, n) { var a = heldAsset(sym); if (a) { a.held += n; return a; }
    a = { id: D.seq, sym: sym, name: name, dec: 0, pol: 0, max: null, held: n, issued: null, auth: false, foreign: true, h: D.height, state: 'confirmed', aid: fakeId(sym) }; D.assets.unshift(a); return a; }
  function pr(seed, lo, hi) { return lo + (parseInt(fakeId(seed).slice(0, 6), 16) / 0xffffff) * (hi - lo); }   // deterministic simulated behaviour

  // market: an atomic swap is two HTLC legs sharing one hash; either both legs settle or both refund after the timeout
  function mktBuy(sym, n, fail) {
    var l = D.mkt.filter(function (x) { return x.sym === sym; })[0]; n = Math.floor(+n || 0); if (!l) return;
    if (!(n >= 1 && n <= l.avail)) return refused('Refused: the offer has ' + num(l.avail) + ' ' + sym + ' left.', 'Rechazado: a la oferta le quedan ' + num(l.avail) + ' ' + sym + '.');
    var cost = r2(l.px * n);
    if (!spend(r2(cost + FEE), 'ua', T('Atomic swap: ' + num(cost, 2) + ' SOST locked in an HTLC to buy ' + num(n) + ' ' + sym + '.', 'Intercambio atómico: ' + num(cost, 2) + ' SOST bloqueados en un HTLC para comprar ' + num(n) + ' ' + sym + '.'))) return commit();
    newBlock();
    if (fail) { newBlock(10); log('ua', 'warn', T('The seller never locked the ' + sym + ' leg. After the timeout your HTLC refunded ' + num(cost, 2) + ' SOST: nobody can keep both sides.', 'El vendedor nunca bloqueó la parte de ' + sym + '. Tras el plazo tu HTLC devolvió ' + num(cost, 2) + ' SOST: nadie puede quedarse con ambas partes.'), cost); return commit(T('Swap refunded (simulated).', 'Intercambio devuelto (simulado).'), 'bad'); }
    l.avail -= n; receiveAsset(sym, l.name, n); did('buy');
    log('ua', 'ok', T('Swap complete: the seller revealed the secret to claim your SOST, and the same secret released ' + num(n) + ' ' + sym + ' to you.', 'Intercambio completado: el vendedor reveló el secreto para cobrar tus SOST, y ese mismo secreto te liberó ' + num(n) + ' ' + sym + '.'), 0);
    commit(T('Bought (simulated).', 'Comprado (simulado).'));
  }
  function mktSell(id, n, px, fail) {
    var a = assetBy(+id); n = Math.floor(+n || 0); px = +px;
    if (!a || a.state !== 'confirmed') return refused('Choose a confirmed asset you hold.', 'Elige un activo confirmado que tengas.');
    if (!(n >= 1 && n <= a.held)) return refused('Refused: you hold ' + num(a.held) + ' ' + a.sym + '.', 'Rechazado: tienes ' + num(a.held) + ' ' + a.sym + '.');
    if (!(px > 0 && px * n <= MAXV)) return refused('Set a price above 0 (total at most 1,000,000,000 SOST).', 'Pon un precio mayor que 0 (total como máximo 1.000.000.000 SOST).');
    if (!spend(FEE, 'ua', T('Sell offer: ' + num(n) + ' ' + a.sym + ' locked in an HTLC at ' + num(px, 4) + ' SOST each.', 'Oferta de venta: ' + num(n) + ' ' + a.sym + ' bloqueados en un HTLC a ' + num(px, 4) + ' SOST cada uno.'))) return commit();
    newBlock();
    if (fail) { newBlock(10); log('ua', 'warn', T('No buyer locked SOST before the timeout: your ' + num(n) + ' ' + a.sym + ' came back to you.', 'Ningún comprador bloqueó SOST antes del plazo: tus ' + num(n) + ' ' + a.sym + ' volvieron a ti.'), 0); return commit(T('Offer expired (simulated).', 'Oferta caducada (simulada).'), 'bad'); }
    a.held -= n; did('sell');
    log('ua', 'ok', T('A buyer locked ' + num(px * n, 4) + ' SOST; you revealed the secret and both legs settled.', 'Un comprador bloqueó ' + num(px * n, 4) + ' SOST; revelaste el secreto y ambas partes se liquidaron.'), r2(px * n));
    commit(T('Sold (simulated).', 'Vendido (simulado).'));
  }

  // auctions: the lot sits in escrow; every bid is locked; losing bids are refunded in full at the close
  function aucBy(id) { return D.auctions.filter(function (x) { return x.id === id; })[0]; }
  function aucBid(id, amt) {
    var x = aucBy(id); amt = r2(Math.min(+amt || 0, MAXV)); if (!x || x.out || x.seller !== 'sim') return;
    if (D.height >= x.close) return refused('Bidding has ended: close the auction to settle it.', 'La puja ha terminado: cierra la subasta para liquidarla.');
    if (!(amt >= x.reserve && amt > x.my)) return refused('A bid must reach the reserve (' + num(x.reserve) + ' SOST) and beat your previous bid.', 'La puja debe alcanzar la reserva (' + num(x.reserve) + ' SOST) y superar tu puja anterior.');
    var add = r2(amt - x.my);
    if (!spend(r2(add + FEE), 'ua', T('Auction bid ' + num(amt, 2) + ' SOST on «' + x.lot + '» (locked until the close).', 'Puja de ' + num(amt, 2) + ' SOST por «' + x.lot + '» (bloqueada hasta el cierre).'))) return commit();
    x.my = amt; newBlock(); commit(T('Bid locked (simulated).', 'Puja bloqueada (simulada).'));
  }
  function aucClose(id) {
    var x = aucBy(id); if (!x || x.out) return;
    x.close = Math.min(x.close, D.height);   /* DEMO: "Close" fast-forwards only this item */ newBlock();
    if (x.seller === 'sim') {
      var rival = r2(x.reserve * pr(x.id + D.seq, 1.05, 1.6));
      if (x.my > rival) { x.out = 'WON'; receiveAsset(x.sym, x.lot, x.n); log('ua', 'ok', T('Auction closed: your ' + num(x.my, 2) + ' SOST beat the best rival bid (' + num(rival, 2) + '). The escrow released the lot to you and your bid to the seller.', 'Subasta cerrada: tus ' + num(x.my, 2) + ' SOST superaron la mejor puja rival (' + num(rival, 2) + '). El escrow te entregó el lote y tu puja al vendedor.'), 0); }
      else { x.out = 'LOST'; log('ua', 'info', T('Auction closed: a rival bid ' + num(rival, 2) + ' SOST won. Your ' + num(x.my, 2) + ' SOST bid is refunded in full.', 'Subasta cerrada: ganó una puja rival de ' + num(rival, 2) + ' SOST. Tu puja de ' + num(x.my, 2) + ' SOST se devuelve íntegra.'), x.my); }
    } else {
      var a = assetBy(x.asset), best = r2(x.reserve * pr(x.id + D.seq, 0.8, 1.7));
      if (best >= x.reserve) { x.out = 'SOLD'; log('ua', 'ok', T('Your auction closed: the best bid of ' + num(best, 2) + ' SOST met the reserve. The escrow paid you and delivered ' + num(x.n) + ' ' + x.sym + ' to the winner.', 'Tu subasta cerró: la mejor puja de ' + num(best, 2) + ' SOST alcanzó la reserva. El escrow te pagó y entregó ' + num(x.n) + ' ' + x.sym + ' al ganador.'), best); }
      else { x.out = 'UNSOLD'; if (a) a.held += x.n; log('ua', 'warn', T('Your auction closed below the reserve (best bid ' + num(best, 2) + '): the ' + num(x.n) + ' ' + x.sym + ' returned to you and every bid was refunded.', 'Tu subasta cerró por debajo de la reserva (mejor puja ' + num(best, 2) + '): los ' + num(x.n) + ' ' + x.sym + ' volvieron a ti y se devolvieron todas las pujas.'), 0); }
    }
    did('auction'); commit();
  }
  function aucMine(id, n, reserve) {
    var a = assetBy(+id); n = Math.floor(+n || 0); reserve = r2(+reserve || 0);
    if (!a || a.state !== 'confirmed') return refused('Choose a confirmed asset you hold.', 'Elige un activo confirmado que tengas.');
    if (!(n >= 1 && n <= a.held) || !(reserve > 0 && reserve <= MAXV)) return refused('Units must be 1..' + num(a.held) + ' and the reserve between 0 and 1,000,000,000 SOST.', 'Las unidades deben ser 1..' + num(a.held) + ' y la reserva entre 0 y 1.000.000.000 SOST.');
    if (!spend(FEE, 'ua', T('Auction opened: ' + num(n) + ' ' + a.sym + ' placed in escrow, reserve ' + num(reserve, 2) + ' SOST.', 'Subasta abierta: ' + num(n) + ' ' + a.sym + ' en escrow, reserva ' + num(reserve, 2) + ' SOST.'))) return commit();
    a.held -= n; D.auctions.unshift({ id: 'M' + D.seq, lot: num(n) + ' ' + a.sym, sym: a.sym, asset: a.id, n: n, seller: 'you', reserve: reserve, my: 0, close: D.height + 10, out: null }); newBlock(); commit();
  }

  // draws: winner = be64(SHA-256(entropy ‖ draw_id ‖ count_LE)) mod count over entries sorted by txid — the formula of
  // native_assets_modalities.h, computed here with WebCrypto. Entropy = hash of the committed close block (simulated block here).
  function hexb(u8) { return [].map.call(u8, function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
  function bytes(hex) { var o = new Uint8Array(hex.length / 2); for (var i = 0; i < o.length; i++) o[i] = parseInt(hex.substr(2 * i, 2), 16); return o; }
  function sha(u8) { return crypto.subtle.digest('SHA-256', u8).then(function (b) { return new Uint8Array(b); }); }
  function shaStr(s) { return sha(new TextEncoder().encode(s)); }
  function busy(x) { return x.busy && Date.now() - x.busy < 15000; }
  function drawBy(id) { return D.draws.filter(function (x) { return x.id === id; })[0]; }
  function drawBuy(id, k) {
    var x = drawBy(id); k = Math.floor(+k || 0); if (!x || x.out || busy(x)) return;
    if (D.height >= x.close) return refused('Ticket sales have ended: close the entropic selection to pick the winner.', 'La venta de boletos ha terminado: cierra el reparto entrópico para elegir ganador.');
    if (!(k >= 1 && k <= 50)) return refused('Tickets: 1 to 50 at a time.', 'Boletos: de 1 a 50 cada vez.');
    if (!spend(r2(x.price * k + FEE), 'ua', T(num(k) + ' draw ticket(s) for «' + x.name + '»: ' + num(x.price * k, 2) + ' SOST into the entry pool.', num(k) + ' boleto(s) del reparto entrópico «' + x.name + '»: ' + num(x.price * k, 2) + ' SOST al bote.'))) return commit();
    x.mine += k; newBlock(); commit(T('Tickets bought (simulated).', 'Boletos comprados (simulado).'));
  }
  function drawClose(id) {
    var x = drawBy(id); if (!x || x.out || busy(x) || !crypto.subtle) return;
    if (!x.mine) return refused('Buy at least one ticket first.', 'Compra primero al menos un boleto.');
    x.close = Math.min(x.close, D.height);   /* DEMO: "Close" fast-forwards only this item */ var cnt = x.others + x.mine, ids = [];
    for (var i = 0; i < x.others; i++) ids.push({ t: fakeId('o' + x.id + i), me: false });
    for (var j = 0; j < x.mine; j++) ids.push({ t: fakeId('m' + x.id + j + '/' + D.seq), me: true });
    ids.sort(function (a, b) { return a.t < b.t ? -1 : a.t > b.t ? 1 : 0; });
    x.busy = Date.now(); if (!demoSave()) return; x = drawBy(id); var sid = D.sid;
    Promise.all([shaStr('SOST DEMO block #' + x.close + ' / ' + x.id + ' / ' + cnt), shaStr('draw:' + x.id)]).then(function (h) {
      var buf = new Uint8Array(72); buf.set(h[0], 0); buf.set(h[1], 32); var c = BigInt(cnt); for (var k = 0; k < 8; k++) buf[64 + k] = Number((c >> BigInt(8 * k)) & 255n);
      return sha(buf).then(function (r) { var v = 0n; for (var k2 = 0; k2 < 8; k2++) v = (v << 8n) | BigInt(r[k2]); return { e: hexb(h[0]), d: hexb(h[1]), idx: Number(v % c) }; });
    }).then(function (o) {
      if (D.sid !== sid) return; x = drawBy(id); if (!x || x.out) return;
      x.busy = false; if (x.others + x.mine !== cnt) { demoSave(); return render(); }   // entries changed meanwhile: settle again with the new list
      var win = ids[o.idx], pool = r2(x.price * cnt);
      x.out = { e: o.e, d: o.d, n: cnt, idx: o.idx, me: win.me, t: win.t }; newBlock(); did('draw');
      log('ua', win.me ? 'ok' : 'info', T('Entropic selection closed at block #' + num(x.close) + ': winner index ' + o.idx + ' of ' + cnt + ' — ' + (win.me ? 'YOUR ticket wins the pool of ' + num(pool, 2) + ' SOST.' : 'another participant wins. Anyone can recompute it from the block hash.'), 'Reparto Entrópico cerrado en el bloque #' + num(x.close) + ': índice ganador ' + o.idx + ' de ' + cnt + ' — ' + (win.me ? 'TU boleto gana el bote de ' + num(pool, 2) + ' SOST.' : 'gana otro participante. Cualquiera puede recalcularlo con el hash del bloque.')), win.me ? pool : 0);
      commit(T('Entropic selection closed (simulated).', 'Reparto Entrópico cerrado (simulado).'));
    });
  }
  function drawNew(f) { f = f || {}; var price = r2(Math.min(+f.price || 1, 1e6)), bl = Math.max(2, Math.min(1000, Math.floor(+f.blocks || 30))), name = (f.name || '').trim().slice(0, 40) || T('Community draw', 'Reparto Entrópico comunitario');
    if (!(price > 0)) return refused('Ticket price must be above 0.', 'El precio del boleto debe ser mayor que 0.');
    if (!spend(FEE, 'ua', T('Entropic selection «' + name + '» created: ticket ' + num(price, 2) + ' SOST, closes in ' + bl + ' blocks. Other participants join (simulated).', 'Reparto Entrópico «' + name + '» creado: boleto ' + num(price, 2) + ' SOST, cierra en ' + bl + ' bloques. Se unen otros participantes (simulados).'))) return commit();
    D.draws.unshift({ id: 'D' + D.seq, name: name + ' (demo)', price: price, others: 10 + Math.round(pr('dn' + D.seq, 0, 60)), mine: 0, close: D.height + bl, out: null, own: true }); newBlock(); commit(T('Entropic selection created (simulated).', 'Reparto Entrópico creado (simulado).')); }

  // project funding: contributions sit in escrow; the goal reached by the deadline releases them by milestones, otherwise refund
  function projBy(id) { return D.projects.filter(function (x) { return x.id === id; })[0]; }
  function projFund(id, amt) {
    var x = projBy(id); amt = r2(Math.min(+amt || 0, MAXV)); if (!x || x.out) return;
    if (D.height >= x.deadline) return refused('The deadline has passed: close the project to settle it.', 'La fecha límite ha pasado: cierra el proyecto para liquidarlo.');
    if (!(amt > 0)) return refused('Contribution must be above 0.', 'La aportación debe ser mayor que 0.');
    if (!spend(r2(amt + FEE), 'ua', T('Contribution ' + num(amt, 2) + ' SOST to «' + x.name + '» (escrow until the deadline).', 'Aportación de ' + num(amt, 2) + ' SOST a «' + x.name + '» (escrow hasta la fecha límite).'))) return commit();
    x.mine = r2(x.mine + amt); x.raised = r2(x.raised + amt); did('fund'); newBlock(); commit(T('Contribution in escrow (simulated).', 'Aportación en escrow (simulada).'));
  }
  function projClose(id) {
    var x = projBy(id); if (!x || x.out) return; x.deadline = Math.min(x.deadline, D.height); newBlock();
    if (x.raised >= x.goal) { x.out = 'FUNDED'; log('ua', 'ok', T('«' + x.name + '» reached its goal (' + num(x.raised) + ' / ' + num(x.goal) + '): funds released to the project by milestones. You received ' + num(x.mine) + ' contribution receipts.', '«' + x.name + '» alcanzó su objetivo (' + num(x.raised) + ' / ' + num(x.goal) + '): fondos liberados al proyecto por hitos. Recibiste ' + num(x.mine) + ' recibos de aportación.'), 0); if (x.mine) receiveAsset('RCPT-' + x.id, x.name + ' receipt', Math.round(x.mine)); }
    else { x.out = 'REFUNDED'; log('ua', 'warn', T('«' + x.name + '» missed its goal (' + num(x.raised) + ' / ' + num(x.goal) + ') by the deadline: the escrow refunds every contributor. You get ' + num(x.mine, 2) + ' SOST back.', '«' + x.name + '» no alcanzó su objetivo (' + num(x.raised) + ' / ' + num(x.goal) + ') a tiempo: el escrow devuelve a cada aportante. Recuperas ' + num(x.mine, 2) + ' SOST.'), x.mine); }
    commit();
  }

  // Digital Asset Passport: canonical manifest → SHA-256 fingerprint; stages lit only when true; anchoring = a Registry entry
  var PSTAGES = ['REGISTERED', 'DOCUMENTED', 'CLAIMED', 'VERIFIED', 'ANCHORED'];
  function canon(o) { return '{' + Object.keys(o).sort().map(function (k) { return JSON.stringify(k) + ':' + JSON.stringify(o[k]); }).join(',') + '}'; }
  function passCreate(f) {
    if (!f.name || f.name.length > 64) return refused('Give the asset a name (up to 64 characters).', 'Pon un nombre al activo (hasta 64 caracteres).');
    if (!crypto.subtle) return;
    var m = { v: 2, type: f.type, name: f.name, jurisdiction: f.juris || '', value_declared: f.value || '', right: f.right, evidence: f.ev ? f.ev.split('\n').filter(Boolean) : [], declared_by: 'owner (demo)' };
    shaStr(canon(m)).then(function (h) {
      var st = f.ev ? 3 : 1;   // REGISTERED; DOCUMENTED when evidence exists; CLAIMED when a right is declared
      D.passports.unshift({ id: D.seq + 1, name: f.name, type: f.type, right: f.right, ev: m.evidence.length, hash: hexb(h), st: st, ver: false, h: D.height });
      log('ua', 'ok', T('Digital Asset Passport for «' + f.name + '»: manifest fingerprint ' + hexb(h).slice(0, 16) + '… (computed in your browser).', 'Digital Asset Passport de «' + f.name + '»: huella del manifiesto ' + hexb(h).slice(0, 16) + '… (calculada en tu navegador).'), 0);
      commit();
    });
  }
  function passBy(id) { return D.passports.filter(function (x) { return x.id === id; })[0]; }
  function passVerify(id) { var p = passBy(id); if (!p || p.ver) return; if (!p.ev) return refused('An independent check needs evidence first.', 'Una comprobación independiente necesita antes evidencias.');
    p.ver = true; p.st = Math.max(p.st, 4); log('ua', 'info', T('Independent verifier (simulated) checked the evidence of «' + p.name + '»: claims upgraded from declared to verified.', 'Un verificador independiente (simulado) comprobó las evidencias de «' + p.name + '»: las afirmaciones pasan de declaradas a verificadas.'), 0); commit(); }
  function passAnchor(id) { var p = passBy(id); if (!p || p.st >= 5) return;
    if (D.reg.some(function (r) { return r.hash === p.hash; })) return refused('Already anchored.', 'Ya anclado.');
    if (!spend(FEE, 'registry', T('Passport «' + p.name + '» anchored: its fingerprint is now a Protocol Registry entry.', 'Passport «' + p.name + '» anclado: su huella es ahora un registro de Protocol Registry.'))) return commit();
    newBlock(); D.reg.unshift({ id: D.seq, name: 'Passport · ' + p.name, hash: p.hash, h: D.height }); p.st = 5; did('passport'); commit(T('Passport anchored (simulated).', 'Passport anclado (simulado).')); }

  // ------------------------------------------------------------------ LIVE adapter (read-only)
  var LIVE = { doc: null, at: 0, err: null, addr: null, addrErr: null, busy: false };
  var API = '../api/control_room.json';
  function liveFetch(force) {
    if (store.mode !== 'live') return;   // DEMO never touches the network
    if (LIVE.busy || (!force && Date.now() - LIVE.at < 25000)) return;
    LIVE.busy = true;
    fetch(API, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (d) { if (!d || !d.bundle || !d.bundle.info) throw new Error('unexpected document'); LIVE.doc = d; LIVE.err = null; })
      .catch(function (e) { LIVE.err = String(e.message || e); })
      .then(function () { LIVE.busy = false; LIVE.at = Date.now(); if (store.mode === 'live' || ['mining', 'explorer', 'aegis'].indexOf(cur) >= 0) render(); });
  }
  function liveAddr(a) {
    if (store.mode !== 'live') return;
    if (!/^sost1[0-9a-f]{40}$/.test(a)) { LIVE.addrErr = T('Not a SOST address (sost1 + 40 hex).', 'No es una dirección SOST (sost1 + 40 hex).'); return render(); }
    LIVE.addrErr = null; LIVE.addr = { a: a, loading: true }; render();
    fetch('/rpc', { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getaddressinfo', params: [a] }) })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (j.error || !j.result) throw new Error(j.error && j.error.message || 'no result'); var x = j.result;
        var u = x.utxos || [], mat = 0; u.forEach(function (o) { if (o.coinbase) mat++; });
        LIVE.addr = { a: a, bal: x.balance, n: x.utxo_count, cb: mat, last: u.reduce(function (m, o) { return Math.max(m, o.height || 0); }, 0) }; })
      .catch(function (e) { LIVE.addr = null; LIVE.addrErr = T('Lookup failed: ', 'Consulta fallida: ') + esc(e.message || e); })
      .then(render);
  }
  function B() { return LIVE.doc && LIVE.doc.bundle; }
  function liveSrc() { return LIVE.doc ? '<div class="src live">● LIVE · ' + T('collector snapshot', 'instantánea del colector') + ' · #' + num(LIVE.doc.height) + ' · ' + new Date(LIVE.doc.collected_at * 1000).toLocaleTimeString() + '</div>' : '<div class="src">' + (LIVE.err ? T('Live data unavailable: ', 'Datos en vivo no disponibles: ') + esc(LIVE.err) : T('Loading live data…', 'Cargando datos en vivo…')) + '</div>'; }
  function demoSrc() { return '<div class="src demo">◇ ' + T('SIMULATED · DEMO economy in this browser', 'SIMULADO · economía DEMO en este navegador') + '</div>'; }

  // ------------------------------------------------------------------ UI helpers
  var tt = null;
  function toast(m, k) { var e = document.querySelector('.toast'); if (!e) { e = document.createElement('div'); e.className = 'toast'; e.setAttribute('role', 'status'); document.body.appendChild(e); }
    e.className = 'toast ' + (k || ''); e.textContent = m; e.hidden = false; clearTimeout(tt); tt = setTimeout(function () { e.hidden = true; }, 3600); }
  function card(k, v, s, extra) { return '<div class="c"><div class="k">' + k + '</div><div class="v">' + v + '</div>' + (s ? '<div class="s">' + s + '</div>' : '') + (extra || '') + '</div>'; }
  function sost(x, d) { return num(x, d == null ? 2 : d) + '<small>SOST</small>'; }
  function ago(s) { s = Math.max(0, Math.round(s)); return s < 90 ? s + ' s' : s < 5400 ? Math.round(s / 60) + ' min' : Math.round(s / 3600) + ' h'; }
  function chart(series) {
    if (!series || series.length < 2) return '<div class="empty">' + L('Your activity will draw here.', 'Tu actividad se dibujará aquí.') + '</div>';
    var w = 640, h = 220, p = 26, xs = series.map(function (s) { return s[0]; }), ys = series.map(function (s) { return s[1]; }),
      x0 = Math.min.apply(0, xs), x1 = Math.max.apply(0, xs), y0 = Math.min.apply(0, ys), y1 = Math.max.apply(0, ys); if (y1 - y0 < 1) { y0 -= 1; y1 += 1; }
    var pts = series.map(function (s) { return [p + (s[0] - x0) / Math.max(1, x1 - x0) * (w - 2 * p), h - p - (s[1] - y0) / (y1 - y0) * (h - 2 * p)]; });
    var d = pts.map(function (q, i) { return (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1); }).join(' ');
    var grid = [0, 1, 2, 3].map(function (i) { var y = p + i * (h - 2 * p) / 3, val = y1 - i * (y1 - y0) / 3; return '<line x1="' + p + '" x2="' + (w - p) + '" y1="' + y + '" y2="' + y + '" stroke="#ffffff14"/><text x="' + (w - p) + '" y="' + (y - 4) + '" fill="#64748b" font-size="10" text-anchor="end" font-family="ui-monospace,monospace">' + num(val, 0) + '</text>'; }).join('');
    return '<svg class="chart" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" role="img" aria-label="' + T('Virtual balance after each operation', 'Saldo virtual tras cada operación') + '"><defs><linearGradient id="cg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#a78bfa" stop-opacity=".35"/><stop offset="1" stop-color="#a78bfa" stop-opacity="0"/></linearGradient></defs>' + grid +
      '<path d="' + d + ' L' + pts[pts.length - 1][0].toFixed(1) + ' ' + (h - p) + ' L' + pts[0][0].toFixed(1) + ' ' + (h - p) + 'Z" fill="url(#cg)"/><path d="' + d + '" fill="none" stroke="#c4b5fd" stroke-width="2.2" vector-effect="non-scaling-stroke"/></svg>';
  }
  var ICON = { ok: '✓', bad: '✗', warn: '!', info: '•' };
  function hist(list, n) {
    if (!list.length) return '<div class="empty">' + L('No operations yet. Every department writes here.', 'Aún no hay operaciones. Todos los departamentos escriben aquí.') + '</div>';
    return '<ul class="act">' + list.slice(0, n || 12).map(function (e) { return '<li class="' + e.k + '" data-dep="' + e.dep + '"><i aria-hidden="true">' + ICON[e.k] + '</i><span>' + esc(e.x) + ' <span class="pro mono" style="color:#64748b">· #' + num(e.h) + ' · ' + esc(DEP_NAME[e.dep] ? T(DEP_NAME[e.dep][0], DEP_NAME[e.dep][1]) : e.dep) + '</span></span><span class="w">' + (e.a ? '<span class="amt ' + (e.a > 0 ? 'p' : 'm') + '">' + (e.a > 0 ? '+' : '') + num(e.a, 4) + '</span>' : 'Demo') + '</span></li>'; }).join('') + '</ul>';
  }
  var DEP_NAME = { auc: ['Useful Compute', 'Useful Compute'], ua: ['Universal Assets', 'Universal Assets'], bridge: ['Bridge', 'Bridge'], registry: ['Registry', 'Registry'], wallet: ['Wallet', 'Wallet'] };
  function liveOnly(dep, page, what) {   // LIVE view of something that is not active on mainnet: real status, no numbers, a way to try it
    return '<div class="c"><h3>' + L('On mainnet today', 'En mainnet hoy') + '</h3><p style="margin:0 0 12px;color:#cbd5e1">' + what + '</p>' +
      '<div class="empty">' + L('No live data: this infrastructure is not active on mainnet, so there are no real jobs, assets, deposits, providers or prices to show. Nothing here is invented.', 'Sin datos en vivo: esta infraestructura no está activa en mainnet, así que no hay trabajos, activos, depósitos, proveedores ni precios reales que mostrar. Aquí no se inventa nada.') + '</div>' +
      '<div class="acts" style="margin-top:12px"><button class="b pri" type="button" data-do="mode" data-v="demo">' + L('Try it in DEMO', 'Probar en DEMO') + '</button><a class="b" href="' + page + '">' + L('How it works', 'Cómo funciona') + '</a></div></div>';
  }

  // ------------------------------------------------------------------ departments
  var IC = {
    overview: '<svg viewBox="0 0 16 16"><rect x="1.8" y="1.8" width="5.4" height="5.4" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.4"/><rect x="8.8" y="1.8" width="5.4" height="3.6" rx="1.1" fill="none" stroke="currentColor" stroke-width="1.4"/><rect x="8.8" y="7" width="5.4" height="7.2" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.4"/><rect x="1.8" y="8.8" width="5.4" height="5.4" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>',
    auc: '<svg viewBox="0 0 16 16"><rect x="4" y="4" width="8" height="8" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.4"/><rect x="6.5" y="6.5" width="3" height="3" fill="currentColor"/><path d="M6 1.5v2M10 1.5v2M6 12.5v2M10 12.5v2M1.5 6h2M1.5 10h2M12.5 6h2M12.5 10h2" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>',
    ua: '<svg viewBox="0 0 16 16"><path d="M8 1.6 14 5 8 8.4 2 5z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><path d="M2 8l6 3.4L14 8M2 11l6 3.4 6-3.4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>',
    bridge: '<svg viewBox="0 0 16 16"><path d="M2 5.5h10.5M10 3l2.6 2.5L10 8M14 10.5H3.5M6 8l-2.6 2.5L6 13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    registry: '<svg viewBox="0 0 16 16"><path d="M8 1.5 14 8l-6 6.5L2 8z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><path d="M8 5.2 10.6 8 8 10.8 5.4 8z" fill="currentColor"/></svg>',
    wallet: '<svg viewBox="0 0 16 16"><rect x="1.8" y="3.5" width="12.4" height="9.5" rx="2" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M10.5 8.2h3.7" stroke="currentColor" stroke-width="1.4"/><circle cx="11" cy="8.2" r=".9" fill="currentColor"/></svg>',
    mining: '<svg viewBox="0 0 16 16"><path d="M3 13.5 9.5 7M7.5 3.2c2.4-.9 4.6-.4 6 1-1.6-.6-3.4-.4-4.8.6M8.7 4.8l2.5 2.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
    explorer: '<svg viewBox="0 0 16 16"><circle cx="7" cy="7" r="4.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10.4 10.4 14 14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    aegis: '<svg viewBox="0 0 16 16"><path d="M8 1.5 13.5 3.6v4c0 3.3-2.3 5.9-5.5 6.9-3.2-1-5.5-3.6-5.5-6.9v-4z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><path d="m5.6 8 1.7 1.7 3.2-3.4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
    spectralkey: '<svg viewBox="0 0 16 16"><path d="M1.5 8h1.6M4.2 5v6M6.4 3v10M8.6 5.5v5M10.8 4v8M13 6.5v3" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
    settings: '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="2.2" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M3.4 12.6l1.4-1.4M11.2 4.8l1.4-1.4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>'
  };
  var DEPS = [
    ['overview', 'Overview', 'Resumen', '#e5e7eb'], ['auc', 'Useful Compute', 'Useful Compute', '#a78bfa'], ['ua', 'Universal Assets', 'Universal Assets', '#34d399'],
    ['bridge', 'Bridge wSOST', 'Bridge wSOST', '#60a5fa'], ['registry', 'Protocol Registry', 'Protocol Registry', '#ff7ad9'], ['wallet', 'Wallet', 'Cartera', '#fbbf24'],
    ['mining', 'Mining', 'Minería', '#fb923c'], ['explorer', 'Explorer', 'Explorer', '#22d3ee'], ['aegis', 'Security · SOST AEGIS', 'Seguridad · SOST AEGIS', '#f87171'], ['spectralkey', 'SpectralKey', 'SpectralKey', '#e879f9'], ['settings', 'Settings', 'Ajustes', '#94a3b8']];
  // real status per department (owner vocabulary); DEMO adds «Simulated»
  var REAL = { auc: ['pending', ['#45,000', '#45.000']], ua: ['disabled', null], bridge: ['dev', null], registry: ['operational', null], wallet: ['operational', null], mining: ['operational', null], explorer: ['operational', null], aegis: ['dev', ['prototype', 'prototipo']], spectralkey: ['dev', ['research', 'investigación']] };
  function stat(dep) { var r = REAL[dep]; return r ? st(r[0], r[1]) : ''; }
  function head(dep, en, es, den, des, extra) {
    return '<div class="dh"><div><h2>' + L(en, es) + '</h2><p>' + L(den, des) + '</p></div><span class="sp"></span><div class="acts" style="align-items:center">' + stat(dep) + (store.mode === 'demo' && dep !== 'settings' ? st('sim') : '') + (extra || '') + '<button class="b qs" type="button" data-do="guide" data-v="' + dep + '"><i class="qi" aria-hidden="true">?</i> ' + L('Quick Start Guide', 'Guía rápida') + '</button></div></div>' + (typeof why === 'function' ? why(dep) : '');
  }

  var R = {};
  // ------------------------------------------------------------------ Quick Start Guides (owner 30-Nov): one per department.
  // Content is data (EN + ES) so it can be localised further. tour: [selector, EN, ES] — the selector is highlighted on the
  // real Dashboard; the visitor can click the highlighted control itself or press Next.
  var GUIDE = {
    overview: { demo: true,
      what: ['Your control centre: one screen that sums up everything you do on SOST.', 'Tu centro de control: una pantalla que resume todo lo que haces en SOST.'],
      can: [['See your balance, assets, wSOST, jobs and registrations at a glance', 'Ver de un vistazo tu saldo, activos, wSOST, trabajos y registros'], ['Follow the guided tour of the whole platform', 'Seguir el recorrido guiado de toda la plataforma'], ['Read notifications and recent activity', 'Leer notificaciones y actividad reciente']],
      how: [['LIVE shows real public data from the SOST network, read-only.', 'LIVE muestra datos públicos reales de la red SOST, solo lectura.'], ['DEMO gives you 10,000 practice SOST shared by every department.', 'DEMO te da 10.000 SOST de práctica compartidos por todos los departamentos.']],
      cost: ['Looking costs nothing. DEMO is free and uses no real money.', 'Mirar no cuesta nada. DEMO es gratis y no usa dinero real.'],
      adv: ['Professional mode adds flows by department, block heights and technical identifiers.', 'El modo Profesional añade flujos por departamento, alturas de bloque e identificadores técnicos.'],
      faq: [[['Is DEMO money real?', '¿El dinero DEMO es real?'], ['No. It lives only in this browser and can never reach a real wallet.', 'No. Solo vive en este navegador y nunca puede llegar a una cartera real.']], [['Why do some cards say “not active”?', '¿Por qué algunas tarjetas dicen «no activo»?'], ['Because that technology is not switched on in mainnet yet. We never show invented numbers.', 'Porque esa tecnología aún no está encendida en mainnet. Nunca mostramos cifras inventadas.']]],
      tour: [['#mSeg', 'LIVE shows the real network. DEMO is a safe practice economy. Switch here at any time.', 'LIVE muestra la red real. DEMO es una economía de práctica segura. Cambia aquí cuando quieras.'], ['#lSeg', 'Basic keeps things simple. Professional shows technical details.', 'Básico lo mantiene sencillo. Profesional muestra detalles técnicos.'], ['#dside', 'Each department is one SOST technology. Your balance is the same in all of them.', 'Cada departamento es una tecnología SOST. Tu saldo es el mismo en todos.'], ['#dmain .g', 'Your key figures. In DEMO they change as you use the platform.', 'Tus cifras clave. En DEMO cambian mientras usas la plataforma.'], ['.tour', 'The guided tour: 13 steps that teach you every technology. Each one lights up when you really do it.', 'El recorrido guiado: 13 pasos que te enseñan cada tecnología. Cada uno se ilumina cuando lo haces de verdad.']] },
    auc: { demo: true,
      what: ['A marketplace where people pay for computing and others earn SOST by lending their computer.', 'Un mercado donde unos pagan por computación y otros ganan SOST prestando su ordenador.'],
      can: [['Buy computing power for a job', 'Comprar potencia de cálculo para un trabajo'], ['Earn SOST with your CPU, your GPU or both', 'Ganar SOST con tu CPU, tu GPU o ambas'], ['Follow each job from start to payment', 'Seguir cada trabajo desde el inicio hasta el pago']],
      how: [['You describe the job and lock the price.', 'Describes el trabajo y bloqueas el precio.'], ['The network picks several independent computers at random.', 'La red elige al azar varios ordenadores independientes.'], ['They compute, then part of the result is checked (audit).', 'Calculan y después se comprueba parte del resultado (auditoría).'], ['Honest computers are paid; cheaters lose their deposit and you get their share back.', 'Los honestos cobran; los tramposos pierden su depósito y recuperas su parte.']],
      cost: ['The customer pays the job price set by the market plus a tiny transaction fee. SOST does not subsidise jobs.', 'El cliente paga el precio del trabajo que fija el mercado más una tarifa de transacción minúscula. SOST no subvenciona trabajos.'],
      adv: ['Professional mode shows the UCM-2 life cycle (OPEN → ENTROPIC SELECTION → COMMIT → REVEAL → AUDIT → SETTLE), audit rate, keeper tip and scenarios.', 'El modo Profesional muestra el ciclo UCM-2 (OPEN → ENTROPIC SELECTION → COMMIT → REVEAL → AUDIT → SETTLE), la tasa de auditoría, la propina del keeper y los escenarios.'],
      faq: [[['Does my mining slow down if I provide compute?', '¿Mi minería va más lenta si aporto cómputo?'], ['No. Mining threads and GPUs are reserved and never used for jobs.', 'No. Los hilos y GPU de minería quedan reservados y nunca se usan para trabajos.']], [['What if a computer cheats?', '¿Y si un ordenador hace trampa?'], ['The audit catches wrong results; the cheater loses part of its bond and is not paid.', 'La auditoría detecta resultados erróneos; el tramposo pierde parte de su fianza y no cobra.']], [['Is it live?', '¿Está activo?'], ['Planned for V17 at block #45,000, if approved. Today you can practise in DEMO.', 'Previsto para V17 en el bloque #45.000, si se aprueba. Hoy puedes practicar en DEMO.']]],
      tour: [['[data-rolepick]', 'First choose what you want: buy computing power, or earn with your computer.', 'Primero elige qué quieres: comprar potencia de cálculo o ganar con tu ordenador.'], ['#fJob', 'Describe the job in plain terms: how many tasks and how many computers should do them.', 'Describe el trabajo con palabras sencillas: cuántas tareas y cuántos ordenadores deben hacerlas.'], ['#qOut', 'The price is shown before you pay: work + checking + a tiny fee.', 'El precio se muestra antes de pagar: trabajo + comprobación + una tarifa minúscula.'], ['#fJob button[type=submit]', 'Press here to lock the price and start. In DEMO it is practice money.', 'Pulsa aquí para bloquear el precio y empezar. En DEMO es dinero de práctica.'], ['#jobs', 'Your jobs appear here. Use “Run to the end” to see the whole process.', 'Tus trabajos aparecen aquí. Usa «Hasta el final» para ver todo el proceso.']] },
    ua: { demo: true,
      what: ['Create and trade your own digital assets directly on SOST — no smart contracts, no Ethereum.', 'Crea y negocia tus propios activos digitales directamente en SOST: sin contratos inteligentes ni Ethereum.'],
      can: [['Create an asset (shares, points, certificates…)', 'Crear un activo (participaciones, puntos, certificados…)'], ['Buy and sell assets for SOST', 'Comprar y vender activos por SOST'], ['Run auctions and verifiable draws', 'Hacer subastas y repartos entrópicos verificables'], ['Fund projects', 'Financiar proyectos'], ['Create a Digital Asset Passport', 'Crear un Digital Asset Passport']],
      how: [['Every asset gets a unique id that nobody can copy.', 'Cada activo recibe un id único que nadie puede copiar.'], ['Every node checks that units are never created from nothing.', 'Cada nodo comprueba que nunca se crean unidades de la nada.'], ['Trades are atomic: both sides happen, or neither does.', 'Las operaciones son atómicas: ocurren ambas partes o ninguna.']],
      cost: ['ZERO special creation fees: only the ordinary transaction fee, which is tiny on SOST.', 'CERO comisiones especiales de creación: solo la tarifa de transacción ordinaria, minúscula en SOST.'],
      adv: ['Professional mode shows asset ids, policies (FIXED / CAPPED), HTLC and escrow details, and the entropic selection formula inputs.', 'El modo Profesional muestra ids de activo, políticas (FIXED / CAPPED), detalles de HTLC y escrow, y las entradas de la fórmula del reparto entrópico.'],
      faq: [[['Does creating a token create value?', '¿Crear un token crea valor?'], ['No. A token is worth only what the right behind it is worth, and only if someone wants to buy it.', 'No. Un token vale lo que vale el derecho que representa, y solo si alguien quiere comprarlo.']], [['Can anyone freeze my assets?', '¿Alguien puede congelar mis activos?'], ['No. Nobody can freeze, move or confiscate them.', 'No. Nadie puede congelarlos, moverlos ni confiscarlos.']], [['Is it live?', '¿Está activo?'], ['It is built into V17 but starts disabled on mainnet. DEMO is fully working.', 'Está integrado en V17 pero empieza desactivado en mainnet. La DEMO funciona por completo.']]],
      tour: [['.zf', 'Creating an asset has no special fee: you only pay the ordinary transaction fee.', 'Crear un activo no tiene comisión especial: solo pagas la tarifa de transacción ordinaria.'], ['.tabs2', 'Five ways to use assets: create, trade, auction, draw, fund, plus the Asset Passport.', 'Cinco formas de usar activos: crear, negociar, subastar, asignar entrópicamente, financiar, más el Asset Passport.'], ['.uaex', 'Each tab explains in plain words what you create, who pays and what rights you get.', 'Cada pestaña explica con palabras sencillas qué creas, quién paga y qué derechos obtienes.'], ['#fAsset', 'Give your asset a symbol, a name and how many units exist. Then press Create.', 'Da a tu activo un símbolo, un nombre y cuántas unidades existen. Después pulsa Crear.']] },
    bridge: { demo: true,
      what: ['Move SOST to Ethereum and back. On Ethereum it is called wSOST, always 1 to 1.', 'Lleva SOST a Ethereum y vuelta. En Ethereum se llama wSOST, siempre 1 a 1.'],
      can: [['Convert SOST to wSOST', 'Convertir SOST a wSOST'], ['Convert wSOST back to SOST', 'Convertir wSOST de vuelta a SOST'], ['Follow every transfer step by step', 'Seguir cada transferencia paso a paso']],
      how: [['Your SOST stay safely locked on the SOST blockchain.', 'Tus SOST quedan bloqueados de forma segura en la blockchain SOST.'], ['The same amount of wSOST is issued to you on Ethereum.', 'Se te emite la misma cantidad de wSOST en Ethereum.'], ['To come back, your wSOST are destroyed and your SOST are released.', 'Para volver, tus wSOST se destruyen y tus SOST se liberan.']],
      cost: ['Exactly 1:1, no bridge commission, no percentage. SOST → wSOST: your own deposit transaction (about 0.00003 SOST) plus Ethereum gas to claim (about 403,000 gas, in ETH) and your exact share of publishing the proof. wSOST → SOST: Ethereum gas to burn (about 58,000 gas); the SOST release itself is free and pays you exactly what you burned.', 'Exactamente 1:1, sin comisión del puente ni porcentajes. SOST → wSOST: tu transacción de depósito (unos 0,00003 SOST) más el gas de Ethereum para reclamar (unos 403.000 gas, en ETH) y tu parte exacta de publicar la prueba. wSOST → SOST: gas de Ethereum para quemar (unos 58.000 gas); la liberación en SOST es gratuita y te paga exactamente lo que quemaste.'],
      adv: ['The Advanced Security Lab shows reserves, backing ratio, relay status and the automatic breach protection, and lets you simulate an attack.', 'El Advanced Security Lab muestra reservas, ratio de respaldo, estado del relé y la protección automática anti-brecha, y te deja simular un ataque.'],
      faq: [[['Where can I trade wSOST?', '¿Dónde puedo negociar wSOST?'], ['Nowhere yet. There are no markets or prices today; any “wSOST” offered now is not ours.', 'En ningún sitio aún. Hoy no hay mercados ni precios; cualquier «wSOST» ofrecido ahora no es nuestro.']], [['What if the bridge is attacked?', '¿Y si atacan el puente?'], ['If anyone proves more wSOST exists than SOST locked, the bridge stops new deposits by itself; withdrawals keep working. It cannot create missing reserves.', 'Si alguien demuestra que hay más wSOST que SOST bloqueado, el puente detiene solo los nuevos depósitos; las retiradas siguen. No puede crear reservas que falten.']], [['Is it live?', '¿Está activo?'], ['No. It is in development and closed to real funds.', 'No. Está en desarrollo y cerrado a fondos reales.']]],
      tour: [['.cv-send', 'Type how much you want to send. MAX uses your whole balance.', 'Escribe cuánto quieres enviar. MAX usa todo tu saldo.'], ['[data-do=bflip]', 'This button flips the direction: SOST → wSOST or wSOST → SOST.', 'Este botón invierte la dirección: SOST → wSOST o wSOST → SOST.'], ['.cv-recv', 'You always receive the same amount: 1 to 1.', 'Siempre recibes la misma cantidad: 1 a 1.'], ['.cv-det', 'Fees and estimated time, before you commit to anything.', 'Tarifas y tiempo estimado, antes de comprometerte a nada.'], ['[data-do=bprev]', 'Preview first, then confirm. You will see every step of the transfer.', 'Primero vista previa, luego confirma. Verás cada paso de la transferencia.'], ['.bflow', 'Where your coins are: SOST locked in the bridge, wSOST on Ethereum.', 'Dónde están tus monedas: SOST bloqueados en el puente, wSOST en Ethereum.'], ['details.lab', 'Security experts: the Advanced Security Lab is here.', 'Para expertos en seguridad: el Advanced Security Lab está aquí.']] },
    registry: { demo: true,
      what: ['Prove that a document existed at a certain time, without uploading it anywhere.', 'Demuestra que un documento existía en un momento dado, sin subirlo a ningún sitio.'],
      can: [['Register a document', 'Registrar un documento'], ['Generate its cryptographic fingerprint', 'Generar su huella criptográfica'], ['Verify a document is unchanged', 'Verificar que un documento no ha cambiado'], ['Search a registered record', 'Buscar un registro']],
      how: [['Your browser computes a fingerprint (SHA-256) of the file. The file never leaves your device.', 'Tu navegador calcula una huella (SHA-256) del archivo. El archivo nunca sale de tu dispositivo.'], ['The fingerprint is written on the SOST blockchain with its block time.', 'La huella se escribe en la blockchain SOST con la hora de su bloque.'], ['Change one letter and the fingerprint changes completely.', 'Cambia una letra y la huella cambia por completo.']],
      cost: ['Only the tiny transaction fee.', 'Solo la tarifa de transacción minúscula.'],
      adv: ['The real Protocol Registry tool adds certificates by TXID, capsules and wallet signing.', 'La herramienta real Protocol Registry añade certificados por TXID, cápsulas y firma con cartera.'],
      faq: [[['Is this a legal certification?', '¿Es una certificación jurídica?'], ['No. It proves integrity and existence in time. It does not prove that the content is true or who wrote it.', 'No. Prueba integridad y existencia en el tiempo. No prueba que el contenido sea cierto ni quién lo escribió.']], [['Can someone read my document?', '¿Alguien puede leer mi documento?'], ['No. Only the fingerprint is recorded, and it cannot be turned back into the file.', 'No. Solo se registra la huella, y no puede convertirse de nuevo en el archivo.']]],
      tour: [['#rFile', 'Choose any file. It stays on your device.', 'Elige cualquier archivo. Se queda en tu dispositivo.'], ['[data-do=rfp]', 'Just see its fingerprint, without registering.', 'Solo ver su huella, sin registrar.'], ['[data-do=rreg]', 'Register: the fingerprint is anchored with its time.', 'Registrar: la huella se ancla con su hora.'], ['[data-do=rver]', 'Later, verify the same file: it matches only if nothing changed.', 'Después verifica el mismo archivo: coincide solo si nada cambió.'], ['#rSearch', 'Search your records by name or fingerprint.', 'Busca tus registros por nombre o huella.']] },
    wallet: { demo: false,
      what: ['Your balances and the complete history of everything you do.', 'Tus saldos y el historial completo de todo lo que haces.'],
      can: [['See SOST, wSOST and your assets', 'Ver SOST, wSOST y tus activos'], ['Send and receive (DEMO)', 'Enviar y recibir (DEMO)'], ['Watch a real address read-only (LIVE)', 'Vigilar una dirección real en solo lectura (LIVE)'], ['Search your history', 'Buscar en tu historial']],
      how: [['A SOST address starts with sost1. Anyone can send to it; only the key holder can spend.', 'Una dirección SOST empieza por sost1. Cualquiera puede enviarle; solo quien tiene la clave puede gastar.'], ['Real sending is done in the SOST Wallet, where keys never leave your device.', 'Los envíos reales se hacen en la SOST Wallet, donde las claves nunca salen de tu dispositivo.']],
      cost: ['Each send pays a tiny transaction fee.', 'Cada envío paga una tarifa de transacción minúscula.'],
      adv: ['Professional mode shows block heights and the department of every operation.', 'El modo Profesional muestra alturas de bloque y el departamento de cada operación.'],
      faq: [[['Will the Dashboard ask for my private key?', '¿El Dashboard me pedirá mi clave privada?'], ['Never. Nobody from SOST will ever ask for a key, seed or password.', 'Nunca. Nadie de SOST te pedirá jamás una clave, semilla o contraseña.']]],
      tour: [['#dmain .g', 'Your balances: available, locked in jobs, provider bond and wSOST.', 'Tus saldos: disponible, bloqueado en trabajos, fianza de proveedor y wSOST.'], ['#fSend', 'Send practice SOST to a sost1 address.', 'Envía SOST de práctica a una dirección sost1.'], ['.hf', 'Search and filter every operation of every department.', 'Busca y filtra cada operación de cada departamento.']] },
    mining: { demo: false,
      what: ['How new SOST blocks are produced, with live network figures.', 'Cómo se producen los nuevos bloques SOST, con cifras de red en vivo.'],
      can: [['See difficulty, block time and producers', 'Ver dificultad, tiempo de bloque y productores'], ['Start mining with the official miner', 'Empezar a minar con el minero oficial'], ['Estimate rewards with the calculator', 'Estimar recompensas con la calculadora']],
      how: [['Miners compete with ConvergenceX proof-of-work; one wins each block (about every 10 minutes).', 'Los mineros compiten con la prueba de trabajo ConvergenceX; uno gana cada bloque (unos cada 10 minutos).'], ['Today the block reward is split 50 % miner / 50 % DTD.', 'Hoy la recompensa se reparte 50 % minero / 50 % DTD.']],
      cost: ['Mining is free to join; you pay only your own electricity and hardware.', 'Minar es libre; solo pagas tu propia electricidad y equipo.'],
      adv: ['The Mining Observatory in the Explorer has full statistics.', 'El Mining Observatory del Explorer tiene estadísticas completas.'],
      faq: [[['Is mining simulated in DEMO?', '¿La minería se simula en DEMO?'], ['No. Mining figures are always the real chain.', 'No. Las cifras de minería son siempre la cadena real.']]],
      tour: [['#dmain .g', 'Live figures from the real network.', 'Cifras en vivo de la red real.'], ['#dmain .acts', 'Tools to start mining and estimate rewards.', 'Herramientas para empezar a minar y estimar recompensas.']] },
    explorer: { demo: false,
      what: ['Look up any block, transaction or address on SOST.', 'Consulta cualquier bloque, transacción o dirección de SOST.'],
      can: [['Search by height, hash or address', 'Buscar por altura, hash o dirección'], ['See the latest blocks', 'Ver los últimos bloques'], ['In DEMO, browse your simulated blocks', 'En DEMO, recorrer tus bloques simulados']],
      how: [['Every block and transaction is public and permanent.', 'Cada bloque y transacción es público y permanente.']],
      cost: ['Free.', 'Gratis.'],
      adv: ['The full SOST Explorer has transactions, addresses, the Mining Observatory and charts.', 'El SOST Explorer completo tiene transacciones, direcciones, Mining Observatory y gráficos.'],
      faq: [[['Can I see someone else’s balance?', '¿Puedo ver el saldo de otro?'], ['Yes, if you know the address: balances on a public blockchain are public.', 'Sí, si conoces la dirección: los saldos de una blockchain pública son públicos.']]],
      tour: [['#dmain form, #dmain .hf', 'Type a block number, a hash or an address — or search your DEMO operations.', 'Escribe un número de bloque, un hash o una dirección, o busca tus operaciones DEMO.'], ['#dmain table, #dmain ul.act, #dmain .empty, #dmain .src', 'Results and the latest blocks.', 'Resultados y últimos bloques.']] },
    aegis: { demo: false,
      what: ['SOST AEGIS watches the network for threats. It informs; it never controls your funds.', 'SOST AEGIS vigila la red en busca de amenazas. Informa; nunca controla tus fondos.'],
      can: [['See the security modules and their status', 'Ver los módulos de seguridad y su estado'], ['Check live network health indicators', 'Comprobar indicadores de salud de la red en vivo']],
      how: [['AEGIS runs outside consensus: it cannot change rules, touch keys or stop the chain.', 'AEGIS funciona fuera del consenso: no puede cambiar reglas, tocar claves ni detener la cadena.'], ['Automatic protections inside consensus are fixed, verifiable rules — not AI decisions.', 'Las protecciones automáticas del consenso son reglas fijas y verificables, no decisiones de IA.']],
      cost: ['Free.', 'Gratis.'],
      adv: ['Professional readers can compare encrypted peers, ban scores and rejected submissions over time.', 'Los lectores profesionales pueden comparar pares cifrados, puntuaciones de baneo y envíos rechazados en el tiempo.'],
      faq: [[['Is AEGIS fully operational?', '¿AEGIS está plenamente operativo?'], ['Not yet: its modules are a prototype in validation.', 'Aún no: sus módulos son un prototipo en validación.']]],
      tour: [['#dmain .g', 'The six AEGIS modules and what each one does.', 'Los seis módulos AEGIS y qué hace cada uno.'], ['#dmain .g:nth-of-type(2), #dmain .note', 'Live indicators from the public node, read-only.', 'Indicadores en vivo del nodo público, solo lectura.']] },
    spectralkey: { demo: false,
      what: ['SpectralKey — Powered by ConvergenceX — is SOST research into authenticating and protecting a wallet with your own private music and its real frequencies, combined with standard cryptography and independent layers.', 'SpectralKey —Powered by ConvergenceX— es investigación de SOST para autenticar y proteger una cartera con tu propia música privada y sus frecuencias reales, combinadas con criptografía estándar y capas independientes.'],
      can: [['See what is implemented, experimental and research', 'Ver qué está implementado, qué es experimental y qué es investigación'], ['Run the stolen-file simulator', 'Usar el simulador de fichero robado'], ['Open the 11-step isolated DEMO and the Spectral Studio', 'Abrir la DEMO aislada de 11 pasos y el Estudio Espectral']],
      how: [['The wallet secret is generated by your device; the music and the points you pick on its spectrogram are one layer; a memory-hard stretch, 2-of-3 guardians and a hardware key are the others; paper recovery words are the independent fallback.', 'El secreto de la cartera lo genera tu dispositivo; la música y los puntos que eliges en su espectrograma son una capa; un estiramiento con memoria, guardianes 2 de 3 y una llave física son las otras; las palabras de recuperación en papel son la vía independiente.'], ['The DEMO runs entirely in your browser with test values: nothing is stored or sent.', 'La DEMO funciona entera en tu navegador con valores de prueba: nada se guarda ni se envía.']],
      cost: ['Free; research only, no funds involved.', 'Gratis; solo investigación, sin fondos de por medio.'],
      adv: ['The detailed construction stays private until the security review ends.', 'La construcción detallada sigue siendo privada hasta que termine la revisión de seguridad.'],
      faq: [[['Can I use it for my wallet today?', '¿Puedo usarlo hoy para mi cartera?'], ['No. It is experimental research and must not be used with real keys or funds.', 'No. Es investigación experimental y no debe usarse con claves ni fondos reales.']], [['If someone copies my song, do they get my wallet?', 'Si alguien copia mi canción, ¿se queda con mi cartera?'], ['No: the file is one layer of several; without the selection, two guardians and the hardware key it opens nothing.', 'No: el archivo es una capa entre varias; sin la selección, dos guardianes y la llave física no abre nada.']]],
      tour: [['#dmain .skhero', 'Start here: the DEMO and the Spectral Studio open the full SpectralKey page.', 'Empieza aquí: la DEMO y el Estudio Espectral abren la página completa de SpectralKey.'], ['#dmain .g', 'What is implemented, experimental and research — never mixed.', 'Qué está implementado, qué es experimental y qué es investigación, sin mezclarlo.'], ['#dmain .skx', 'Switch layers on and off to see what a thief with your music file could do.', 'Activa y desactiva capas para ver qué podría hacer un ladrón con tu fichero de música.']] },
    settings: { demo: false,
      what: ['Choose how the Dashboard looks and behaves. Saved only in this browser.', 'Elige cómo se ve y se comporta el Dashboard. Se guarda solo en este navegador.'],
      can: [['Switch LIVE / DEMO', 'Cambiar LIVE / DEMO'], ['Choose Basic or Professional', 'Elegir Básico o Profesional'], ['Change the language', 'Cambiar el idioma'], ['Reset the DEMO economy', 'Reiniciar la economía DEMO']],
      how: [['Preferences are stored in your browser; nothing is sent anywhere.', 'Las preferencias se guardan en tu navegador; no se envía nada.']],
      cost: ['Free.', 'Gratis.'],
      adv: ['Data sources lists exactly where LIVE figures come from.', 'Fuentes de datos indica exactamente de dónde vienen las cifras LIVE.'],
      faq: [[['Does Reset DEMO affect real funds?', '¿Reiniciar DEMO afecta a fondos reales?'], ['No. It only clears the practice economy in this browser.', 'No. Solo borra la economía de práctica de este navegador.']]],
      tour: [['#dmain .g .c', 'Data mode: LIVE or DEMO.', 'Modo de datos: LIVE o DEMO.'], ['[data-do=dreset]', 'Start the DEMO again with 10,000 practice SOST.', 'Empieza la DEMO de nuevo con 10.000 SOST de práctica.']] }
  };
  function gl(p) { return L(p[0], p[1]); }
  function guideHtml(dep) { var g = GUIDE[dep]; if (!g) return '';
    var sec = function (en, es, body) { return '<section><h4>' + L(en, es) + '</h4>' + body + '</section>'; }, ul = function (a) { return '<ul>' + a.map(function (x) { return '<li>' + gl(x) + '</li>'; }).join('') + '</ul>'; };
    return '<div class="qg-bd" data-do="gclose"></div><div class="qg" role="dialog" aria-modal="true" aria-labelledby="qgT"><div class="qg-h"><h3 id="qgT">' + L('Quick Start Guide', 'Guía rápida') + ' · ' + esc(T(DEPS.filter(function (x) { return x[0] === dep; })[0][1], DEPS.filter(function (x) { return x[0] === dep; })[0][2])) + '</h3><button class="b" type="button" data-do="gclose" aria-label="' + esc(T('Close', 'Cerrar')) + '">✕</button></div><div class="qg-b">' +
      sec('What is this?', '¿Qué es esto?', '<p>' + gl(g.what) + '</p>') + sec('What can I do here?', '¿Qué puedo hacer aquí?', ul(g.can)) + sec('How does it work?', '¿Cómo funciona?', '<ol>' + g.how.map(function (x) { return '<li>' + gl(x) + '</li>'; }).join('') + '</ol>') +
      sec('How much does it cost?', '¿Cuánto cuesta?', '<p>' + gl(g.cost) + '</p>') +
      sec('Step-by-step tutorial', 'Tutorial paso a paso', '<p>' + L('An interactive walkthrough highlights each control on the real Dashboard. You can click the highlighted control yourself or press Next.', 'Un recorrido interactivo resalta cada control en el Dashboard real. Puedes pulsar tú el control resaltado o pulsar Siguiente.') + '</p><div class="acts"><button class="b pri" type="button" data-do="tstart" data-v="' + dep + '">▶ ' + L('Start the tutorial', 'Empezar el tutorial') + ' (' + g.tour.length + ' ' + T('steps', 'pasos') + ')</button>' + (g.demo ? '<button class="b" type="button" data-do="gdemo">' + L('Try it in Demo Mode', 'Probarlo en modo DEMO') + '</button>' : '') + '</div>') +
      sec('Advanced features', 'Funciones avanzadas', '<p>' + gl(g.adv) + '</p>') + sec('Frequently asked questions', 'Preguntas frecuentes', g.faq.map(function (q) { return '<details><summary>' + gl(q[0]) + '</summary><p>' + gl(q[1]) + '</p></details>'; }).join('')) + '</div></div>'; }
  var GD = null, GFROM = null, TFROM = null;   // open guide department; elements to give focus back to
  function guideOpen(dep) { if (!GD) GFROM = document.activeElement; GD = dep; var box = $('qgBox'); if (!box) { box = document.createElement('div'); box.id = 'qgBox'; document.body.appendChild(box); } box.innerHTML = guideHtml(dep); box.hidden = false; document.body.classList.add('qg-on'); var c = box.querySelector('.qg-h .b'); if (c) c.focus(); }
  function guideClose() { GD = null; var box = $('qgBox'); if (box) { box.hidden = true; box.innerHTML = ''; } document.body.classList.remove('qg-on'); var q = GFROM && document.contains(GFROM) ? GFROM : document.querySelector('#dmain [data-do="guide"]'); GFROM = null; if (q && !TR) q.focus(); }

  // interactive tutorial: spotlight + card; never blocks the highlighted control
  var TR = null;
  function tourStart(dep) { var g = GUIDE[dep]; TFROM = GFROM; guideClose(); if (g.demo && store.mode !== 'demo') { store.mode = 'demo'; save(); }
    TR = { dep: dep, i: 0 }; if (cur !== dep) { location.hash = '#' + dep; } else render(); setTimeout(tourPaint, 80); }
  function tourEnd() { var dep = TR && TR.dep; TR = null; var o = $('qtOv'); if (o) o.remove(); var q = TFROM && document.contains(TFROM) ? TFROM : document.querySelector('#dmain [data-do="guide"]'); TFROM = null; if (q && dep) q.focus({ preventScroll: true }); }
  function tourPaint(noScroll) {
    var o = $('qtOv'); if (!TR) { if (o) o.remove(); return; }
    var hadF = o && o.contains(document.activeElement) ? document.activeElement.dataset.do : null;
    if (cur !== TR.dep) return tourEnd();
    var g = GUIDE[TR.dep], s = g.tour[TR.i], el = null;
    s[0].split(',').some(function (q) { var e = document.querySelector(q.trim()); if (e && e.offsetParent !== null) { el = e; return true; } return false; });
    if (!o) { o = document.createElement('div'); o.id = 'qtOv'; o.className = 'qt'; document.body.appendChild(o); }
    if (el && !noScroll) { el.scrollIntoView({ block: 'center', behavior: 'instant' in document.documentElement.style ? 'instant' : 'auto' }); }
    var r = el ? el.getBoundingClientRect() : null, pad = 6;
    o.innerHTML = (r ? '<div class="qt-hole" style="left:' + (r.left - pad) + 'px;top:' + (r.top - pad) + 'px;width:' + (r.width + 2 * pad) + 'px;height:' + (r.height + 2 * pad) + 'px"></div>' : '<div class="qt-dim"></div>') +
      '<div class="qt-card" role="dialog" aria-live="polite" aria-label="' + esc(T('Tutorial', 'Tutorial')) + '"><div class="k">' + T('Step', 'Paso') + ' ' + (TR.i + 1) + ' / ' + g.tour.length + '</div><p>' + esc(T(s[1], s[2])) + '</p>' + (el ? '' : '<p class="note">' + T('(This control is not on screen right now.)', '(Este control no está en pantalla ahora.)') + '</p>') +
      '<div class="acts"><button class="b" type="button" data-do="tback"' + (TR.i ? '' : ' disabled') + '>← ' + T('Back', 'Atrás') + '</button><button class="b pri" type="button" data-do="tnext">' + (TR.i === g.tour.length - 1 ? T('Finish', 'Terminar') : T('Next', 'Siguiente') + ' →') + '</button><button class="b" type="button" data-do="trestart">↺ ' + T('Restart', 'Reiniciar') + '</button><button class="b" type="button" data-do="tend" aria-label="' + esc(T('Close tutorial', 'Cerrar tutorial')) + '">✕</button></div></div>';
    var card = o.querySelector('.qt-card'), cw = Math.min(360, innerWidth - 24), ch = card.offsetHeight, top, left;
    if (r) { top = r.bottom + 14; if (top + ch > innerHeight - 8) top = Math.max(8, r.top - ch - 14); left = Math.min(Math.max(12, r.left), innerWidth - cw - 12); } else { top = innerHeight / 2 - ch / 2; left = innerWidth / 2 - cw / 2; }
    card.style.cssText = 'top:' + top + 'px;left:' + left + 'px;width:' + cw + 'px';
    var fz = card.querySelector('[data-do="' + (hadF || 'tnext') + '"]'); if (fz && (!noScroll || hadF) && !fz.disabled) fz.focus({ preventScroll: true }); else if (!noScroll) { var nx = card.querySelector('[data-do="tnext"]'); if (nx) nx.focus({ preventScroll: true }); }
  }

  // ---- contextual help (Basic mode opens it; Professional keeps it folded)
  var WHY = {
    overview: ['Your whole SOST situation on one screen. In DEMO every department spends the same virtual balance, so what you do anywhere shows up here.', 'Toda tu situación SOST en una pantalla. En DEMO todos los departamentos gastan el mismo saldo virtual, así que lo que hagas en cualquier sitio aparece aquí.'],
    auc: ['Customers lock a deposit and describe the work; consensus draws bonded providers at random; they commit, reveal and are audited; a keeper settles. Cheaters lose bond, honest providers are paid by the customer — not by SOST.', 'Los clientes bloquean un depósito y describen el trabajo; el consenso sortea proveedores con fianza; comprometen, revelan y se auditan; un keeper liquida. Los tramposos pierden fianza y a los honestos les paga el cliente, no SOST.'],
    ua: ['Native assets live on SOST itself: no smart contract per token and no Ethereum. Market, auctions, draws and project funding combine escrow and hash-locked (HTLC) outputs that every node already validates.', 'Los activos nativos viven en SOST: sin contrato por token y sin Ethereum. Mercado, subastas, repartos entrópicos y financiación combinan escrow y salidas con bloqueo hash (HTLC) que todos los nodos ya validan.'],
    bridge: ['Lock SOST, receive the same amount of wSOST on Ethereum; burn wSOST, get SOST back. If anyone proves that more wSOST exists than SOST locked, the bridge halts itself; exits keep working.', 'Bloquea SOST y recibe la misma cantidad de wSOST en Ethereum; quema wSOST y recupera SOST. Si alguien demuestra que hay más wSOST que SOST bloqueado, el puente se detiene solo; las salidas siguen funcionando.'],
    registry: ['Only the SHA-256 fingerprint of your file is recorded, never the file. Later anyone can re-hash the same file and see when it was anchored.', 'Solo se registra la huella SHA-256 de tu archivo, nunca el archivo. Después cualquiera puede recalcularla y ver cuándo se ancló.'],
    wallet: ['Balances and every movement of every department. Real sending happens in the SOST Wallet, where your keys never leave your device.', 'Saldos y cada movimiento de todos los departamentos. Los envíos reales se hacen en la SOST Wallet, donde tus claves nunca salen de tu dispositivo.'],
    mining: ['Blocks are produced by ConvergenceX proof-of-work. Mining resources are kept separate from Useful Compute.', 'Los bloques se producen con la prueba de trabajo ConvergenceX. Los recursos de minería se mantienen separados de Useful Compute.'],
    explorer: ['Every block and transaction is public. In DEMO this view lists the simulated blocks your own operations created.', 'Cada bloque y transacción es público. En DEMO esta vista lista los bloques simulados que crearon tus operaciones.'],
    spectralkey: ['Research, not a product. Your private music and the points you choose on its real spectrogram are one layer; a memory-hard stretch inspired by ConvergenceX, two of three guardians and a hardware key are the others, and paper recovery words always bring you back. No layer opens the wallet alone.', 'Investigación, no un producto. Tu música privada y los puntos que eliges en su espectrograma real son una capa; un estiramiento con memoria inspirado en ConvergenceX, dos de tres guardianes y una llave física son las otras, y las palabras de recuperación en papel siempre te devuelven el acceso. Ninguna capa abre la cartera por sí sola.'],
    aegis: ['AEGIS watches, reproduces attacks and verifies, outside consensus. It cannot touch keys or funds, change rules or stop the chain.', 'AEGIS vigila, reproduce ataques y verifica, fuera del consenso. No puede tocar claves ni fondos, cambiar reglas ni detener la cadena.'] };
  function why(dep) { var w = WHY[dep]; return w ? '<details class="why" data-dep="' + dep + '"' + ((WHYO[dep] == null ? store.level === 'basic' : WHYO[dep]) ? ' open' : '') + '><summary>' + L('What is this?', '¿Qué es esto?') + '</summary><p>' + L(w[0], w[1]) + '</p></details>' : ''; }

  // ---- guided tour (DEMO): the full journey across departments; each step lights only when it really happened
  var TOUR = [['recv', 'overview', 'Receive 10,000 virtual SOST', 'Recibir 10.000 SOST virtuales'], ['job', 'auc', 'Order a compute job', 'Contratar un trabajo de cómputo'], ['earn', 'auc', 'Earn SOST providing CPU / GPU', 'Ganar SOST aportando CPU / GPU'],
    ['create', 'ua/tok', 'Create an asset', 'Crear un activo'], ['issue', 'ua/tok', 'Issue more units', 'Emitir más unidades'], ['trade', 'ua/mkt', 'Buy and sell assets for SOST', 'Comprar y vender activos por SOST'], ['auction', 'ua/auc', 'Take part in an auction', 'Participar en una subasta'],
    ['draw', 'ua/draw', 'Run a verifiable draw', 'Hacer un reparto entrópico verificable'], ['fund', 'ua/fund', 'Fund a project', 'Financiar un proyecto'], ['passport', 'ua/pass', 'Create and anchor a Digital Asset Passport', 'Crear y anclar un Digital Asset Passport'],
    ['bridge', 'bridge', 'SOST → wSOST and back', 'SOST → wSOST y vuelta'], ['registry', 'registry', 'Register and verify a document', 'Registrar y verificar un documento'], ['check', 'wallet', 'Check it all in Wallet, Explorer and Overview', 'Comprobarlo todo en Cartera, Explorer y Resumen'], ['sk', 'spectralkey', 'Discover SpectralKey, a future wallet protection', 'Descubrir SpectralKey, una futura protección de la cartera']];
  function tourDone(k) { var d = D.done; return k === 'recv' ? true : k === 'sk' ? !!D.seen.spectralkey : k === 'trade' ? d.buy && d.sell : k === 'bridge' ? d.wrap && d.unwrap : k === 'registry' ? d.reg && d.verify : k === 'check' ? D.seen.wallet && D.seen.explorer && D.seen.overview && D.ops > 0 : !!d[k]; }
  function tour() { var n = TOUR.filter(function (s) { return tourDone(s[0]); }).length;
    return '<div class="c tour" style="margin-bottom:12px"><h3>' + L('Guided tour', 'Recorrido guiado') + '<span class="sp"></span><span class="k">' + n + ' / ' + TOUR.length + '</span></h3><div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="' + TOUR.length + '" aria-valuenow="' + n + '"><i style="width:' + (n / TOUR.length * 100).toFixed(1) + '%"></i></div><ol class="steps2">' +
      TOUR.map(function (s, i) { var ok = tourDone(s[0]); return '<li class="' + (ok ? 'ok' : '') + '"><span class="n" aria-hidden="true">' + (ok ? '✓' : i + 1) + '</span><a href="#' + s[1] + '">' + L(s[2], s[3]) + '</a>' + (ok ? '<span class="sr">' + T('done', 'hecho') + '</span>' : '') + '</li>'; }).join('') + '</ol></div>'; }

  // ---- flows by department (Professional)
  function flows() { var by = {}; D.hist.forEach(function (e) { if (!e.a) return; var o = by[e.dep] = by[e.dep] || [0, 0]; if (e.a > 0) o[0] += e.a; else o[1] -= e.a; });
    var ks = Object.keys(by); if (!ks.length) return '';
    var mx = Math.max.apply(0, ks.map(function (k) { return Math.max(by[k][0], by[k][1]); })) || 1;
    return '<div class="c pro" style="margin-bottom:12px"><h3>' + L('Flows by department', 'Flujos por departamento') + '<span class="sp"></span><span class="k">SOST · DEMO</span></h3><table class="t"><tbody>' + ks.map(function (k) { var c = (DEPS.filter(function (x) { return x[0] === k; })[0] || [0, 0, 0, '#94a3b8'])[3];
      return '<tr><td style="width:24%">' + esc(DEP_NAME[k] ? T(DEP_NAME[k][0], DEP_NAME[k][1]) : k) + '</td><td><div class="fl"><i class="out" style="width:' + (by[k][1] / mx * 100).toFixed(1) + '%;background:' + c + '99"></i></div><div class="fl"><i style="width:' + (by[k][0] / mx * 100).toFixed(1) + '%;background:#22c55e99"></i></div></td><td class="n"><span class="amt m">−' + num(by[k][1], 2) + '</span><br><span class="amt p">+' + num(by[k][0], 2) + '</span></td></tr>'; }).join('') + '</tbody></table></div>'; }

  // ---- searchable history (filter in place, no re-render: keeps focus)
  function histBox(list, n, id) {
    var deps = {}; list.forEach(function (e) { deps[e.dep] = 1; });
    return '<div class="hf" data-hf="' + id + '"><input type="search" data-hq placeholder="' + esc(T('Search operations…', 'Buscar operaciones…')) + '" aria-label="' + esc(T('Search operations', 'Buscar operaciones')) + '"><select data-hd aria-label="' + esc(T('Department', 'Departamento')) + '"><option value="">' + T('All departments', 'Todos los departamentos') + '</option>' + Object.keys(deps).map(function (k) { return '<option value="' + k + '">' + esc(DEP_NAME[k] ? T(DEP_NAME[k][0], DEP_NAME[k][1]) : k) + '</option>'; }).join('') + '</select><span class="k" data-hc></span></div>' + hist(list, n); }
  function histFilter(box) { var q = (box.querySelector('[data-hq]').value || '').toLowerCase(), dp = box.querySelector('[data-hd]').value, lis = box.parentNode.querySelectorAll('ul.act li[data-dep]'), shown = 0;
    lis.forEach(function (li) { var ok = (!dp || li.dataset.dep === dp) && (!q || li.textContent.toLowerCase().indexOf(q) >= 0); li.hidden = !ok; if (ok) shown++; }); box.querySelector('[data-hc]').textContent = shown + ' / ' + lis.length; }

  // ---- visualisations (canvas; one animation loop for whatever canvases are on screen; still frame under reduced motion)
  var VZ = { raf: 0, pts: null };
  function vizStart() { if (VZ.raf || document.hidden) return; var still = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function frame(t) { VZ.raf = 0; var cs = document.querySelectorAll('canvas[data-viz]'); if (!cs.length) return; cs.forEach(function (cv) { vizDraw(cv, still ? 6 : t / 1000); }); if (!still && !document.hidden) VZ.raf = requestAnimationFrame(frame); }
    VZ.raf = requestAnimationFrame(frame); }
  function vizSize(cv) { var r = cv.getBoundingClientRect(), d = Math.min(root.devicePixelRatio || 1, 2), w = Math.round(r.width * d), h = Math.round(r.height * d); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } var c = cv.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); return [c, r.width, r.height]; }
  function vizDraw(cv, t) { var s = vizSize(cv), c = s[0], w = s[1], h = s[2]; c.clearRect(0, 0, w, h); if (cv.dataset.viz === 'sphere') sphere(c, w, h, t); else flow(c, w, h, t, cv.dataset); }
  function sphere(c, w, h, t) {   // the ecosystem as a rotating 3D network: nodes coloured by infrastructure, links to near neighbours
    if (!VZ.pts) { var P = [], n = 84, ga = Math.PI * (3 - Math.sqrt(5)); for (var i = 0; i < n; i++) { var y = 1 - (i / (n - 1)) * 2, r = Math.sqrt(1 - y * y); P.push([Math.cos(ga * i) * r, y, Math.sin(ga * i) * r, DEPS[1 + i % 9][3]]); }
      var E = []; for (var a = 0; a < n; a++) for (var b = a + 1; b < n; b++) { var dx = P[a][0] - P[b][0], dy = P[a][1] - P[b][1], dz = P[a][2] - P[b][2]; if (dx * dx + dy * dy + dz * dz < 0.17) E.push([a, b]); } VZ.pts = [P, E]; }
    var P2 = VZ.pts[0], E2 = VZ.pts[1], ang = t * 0.22, ca = Math.cos(ang), sa = Math.sin(ang), tl = 0.38, ct = Math.cos(tl), st2 = Math.sin(tl), R = Math.min(w * 0.42, h * 0.4), cx = w / 2, cy = h / 2, Q = [];
    P2.forEach(function (p) { var x = p[0] * ca - p[2] * sa, z = p[0] * sa + p[2] * ca, y = p[1] * ct - z * st2, z2 = p[1] * st2 + z * ct, k = 1 / (1.2 - z2 * 0.32); Q.push([cx + x * R * k, cy + y * R * k, z2, p[3]]); });
    c.lineWidth = 1; E2.forEach(function (e) { var A = Q[e[0]], B2 = Q[e[1]], z = (A[2] + B2[2]) / 2; c.strokeStyle = 'rgba(148,163,184,' + (0.05 + (z + 1) * 0.12).toFixed(3) + ')'; c.beginPath(); c.moveTo(A[0], A[1]); c.lineTo(B2[0], B2[1]); c.stroke(); });
    var pulse = (t * 0.6) % 1; Q.slice().sort(function (a, b) { return a[2] - b[2]; }).forEach(function (q, i) { var r = 1.6 + (q[2] + 1) * 1.6; c.globalAlpha = 0.35 + (q[2] + 1) * 0.32; c.fillStyle = q[3]; c.beginPath(); c.arc(q[0], q[1], r, 0, 7); c.fill(); });
    c.globalAlpha = 1; c.strokeStyle = 'rgba(167,139,250,' + (0.5 * (1 - pulse)).toFixed(3) + ')'; c.beginPath(); c.arc(cx, cy, R * (0.3 + pulse * 0.9), 0, 7); c.stroke();
  }
  function flow(c, w, h, t, ds) {   // a compute job: customer → drawn providers → verifier nodes → settlement
    var np = Math.max(1, Math.min(7, +ds.prov || 3)), bad = ds.scen === 'fraud' || ds.scen === 'silent', mode = ds.mode || 'FULL', col = mode === 'CPU_ONLY' ? '#60a5fa' : mode === 'GPU_ONLY' ? '#f472b6' : '#a78bfa';
    var C = [w * 0.1, h / 2], A = [[w * 0.86, h * 0.34], [w * 0.86, h * 0.66]], Pp = []; for (var i = 0; i < np; i++) Pp.push([w * 0.48, h * (0.14 + 0.72 * (np === 1 ? 0.5 : i / (np - 1)))]);
    c.font = '600 11px ui-monospace,monospace'; c.textAlign = 'center';
    Pp.forEach(function (p, i) { var x = bad && i === np - 1; c.strokeStyle = x ? 'rgba(244,63,94,.45)' : 'rgba(255,255,255,.12)'; c.beginPath(); c.moveTo(C[0], C[1]); c.lineTo(p[0], p[1]); c.stroke(); A.forEach(function (a) { c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(a[0], a[1]); c.stroke(); });
      var f = (t * 0.45 + i / np) % 1, q = f < 0.5 ? [C[0] + (p[0] - C[0]) * f * 2, C[1] + (p[1] - C[1]) * f * 2] : [p[0] + (A[i % 2][0] - p[0]) * (f - 0.5) * 2, p[1] + (A[i % 2][1] - p[1]) * (f - 0.5) * 2];
      c.fillStyle = x && f >= 0.5 ? '#f43f5e' : col; c.beginPath(); c.arc(q[0], q[1], 3.2, 0, 7); c.fill();
      c.fillStyle = x ? '#fda4af' : '#cbd5e1'; c.beginPath(); c.arc(p[0], p[1], 9, 0, 7); c.fillStyle = x ? '#4c0519' : '#1e1b4b'; c.fill(); c.strokeStyle = x ? '#f43f5e' : col; c.stroke(); c.fillStyle = x ? '#fda4af' : '#e5e7eb'; c.fillText('P' + (i + 1), p[0], p[1] + 24); });
    [[C, T('customer', 'cliente'), '#fbbf24']].concat(A.map(function (a, i) { return [a, T('verifier node ', 'nodo verificador ') + (i + 1), '#34d399']; })).forEach(function (n) { c.beginPath(); c.arc(n[0][0], n[0][1], 12, 0, 7); c.fillStyle = '#0b0e16'; c.fill(); c.strokeStyle = n[2]; c.lineWidth = 2; c.stroke(); c.lineWidth = 1; c.fillStyle = '#e5e7eb'; c.fillText(n[1], n[0][0], n[0][1] + 28); });
    c.textAlign = 'left'; c.fillStyle = '#94a3b8'; c.fillText(mode + (bad ? ' · ' + T('one provider rejected by audit', 'un proveedor rechazado por auditoría') : ''), 10, 16);
  }
  function viz(kind, label, data) { var a = ''; for (var k in (data || {})) a += ' data-' + k + '="' + esc(data[k]) + '"'; return '<canvas class="viz" data-viz="' + kind + '"' + a + ' role="img" aria-label="' + esc(label) + '"></canvas>'; }

  R.overview = function () {
    var h = head('overview', 'Overview', 'Resumen', 'Every SOST infrastructure in one place: balances, jobs, mining, bridge, registry, chain and security.', 'Todas las infraestructuras de SOST en un sitio: saldos, trabajos, minería, puente, registro, cadena y seguridad.');
    if (store.mode === 'demo') { var d = demoLoad(), act = d.jobs.filter(function (j) { return !j.out; }).length, svc = (d.provider ? 1 : 0) + (d.jobs.length ? 1 : 0) + (d.assets.length ? 1 : 0) + (d.bridge.mine ? 1 : 0) + (d.reg.length ? 1 : 0);
      h += '<div class="g">' + card(L('Virtual balance', 'Saldo virtual'), sost(d.bal), L('available', 'disponible') + ' · ' + L('locked', 'bloqueado') + ' ' + num(r2(d.aucLocked + d.bond), 2), demoSrc()) +
        card(L('Active services', 'Servicios activos'), num(svc), L('compute, assets, bridge, registry', 'cómputo, activos, puente, registro'), demoSrc()) +
        card(L('Operations', 'Operaciones'), num(d.ops), L('simulated block', 'bloque simulado') + ' #' + num(d.height), demoSrc()) +
        card(L('Pending', 'Pendientes'), num(act + d.queue.length), L('open jobs and queued assets', 'trabajos abiertos y activos en cola'), demoSrc()) + '</div>';
      var held = d.assets.filter(function (a) { return a.state === 'confirmed' && a.held > 0; }).length, earned = d.provEarned || 0;
      h += '<div class="g">' + card('wSOST', num(d.bridge.mine, 2) + '<small>wSOST</small>', d.bridge.halted ? L('bridge HALTED · exits work', 'puente DETENIDO · salidas funcionan') : L('on Ethereum (simulated)', 'en Ethereum (simulado)'), demoSrc()) +
        card(L('Native assets', 'Activos nativos'), num(held), num(d.passports.length) + ' ' + T('passports', 'passports'), demoSrc()) +
        card(L('Compute', 'Cómputo'), num(d.jobs.length) + '<small>' + (d.jobs.length === 1 ? T('job', 'trabajo') : T('jobs', 'trabajos')) + '</small>', L('earned as provider', 'ganado como proveedor') + ' ' + num(earned, 4) + ' SOST', demoSrc()) +
        card(L('Registry', 'Registry'), num(d.reg.length), L('documents anchored', 'documentos anclados'), demoSrc()) + '</div>';
      h += '<div class="g2"><div>' + tour() + '</div><div class="c" style="margin-bottom:12px"><h3>' + L('Ecosystem', 'Ecosistema') + '<span class="sp"></span><span class="k">' + L('illustration', 'ilustración') + '</span></h3>' + viz('sphere', T('Rotating 3D network of the SOST infrastructures (illustration)', 'Red 3D giratoria de las infraestructuras SOST (ilustración)')) + '<div class="lgd">' + DEPS.slice(1, 9).map(function (x) { return '<span><i style="background:' + x[3] + '"></i>' + esc(T(x[1], x[2])) + '</span>'; }).join('') + '</div></div></div>' + flows();
      h += '<div class="g2"><div class="c"><h3>' + L('Activity', 'Actividad') + '<span class="sp"></span><span class="k">' + L('BALANCE · DEMO', 'SALDO · DEMO') + '</span></h3>' + chart(d.series) + '</div>' +
        '<div class="c"><h3>' + L('Notifications', 'Notificaciones') + '<span class="sp"></span>' + (d.notes.some(function (n) { return !n.read; }) ? '<button class="b" type="button" data-do="readall">' + L('Mark read', 'Marcar leídas') + '</button>' : '') + '</h3>' +
        (d.notes.length ? '<ul class="act">' + d.notes.slice(0, 6).map(function (n) { return '<li class="' + n.k + '"><i aria-hidden="true">' + ICON[n.k] + '</i><span' + (n.read ? ' style="color:#7c8799"' : '') + '>' + esc(n.x) + '</span><span class="w">Demo</span></li>'; }).join('') + '</ul>' : '<div class="empty">' + L('No alerts.', 'Sin alertas.') + '</div>') + '</div></div>';
      h += '<div class="c" style="margin-bottom:12px"><h3>' + L('Operations', 'Operaciones') + '</h3><div class="acts">' + ['auc', 'ua', 'bridge', 'registry', 'wallet', 'spectralkey'].map(function (k) { var dp = DEPS.filter(function (x) { return x[0] === k; })[0]; return '<a class="b" style="--c:' + dp[3] + '" href="#' + k + '">' + IC[k].replace('<svg', '<svg width="16" height="16" style="color:' + dp[3] + '"') + L(dp[1], dp[2]) + '</a>'; }).join('') + '</div></div>';
      h += '<div class="c"><h3>' + L('Recent activity', 'Actividad reciente') + '</h3>' + hist(d.hist, 8) + '</div>';
      return h;
    }
    liveFetch(); var b = B();
    if (!b) return h + '<div class="c">' + liveSrc() + '</div>';
    var i = b.info, s = b.supply || {}, n = b.netsum || {}, ln = n.local_node || {}, j = b.hjack || {}, tgt = (root.SOST_V17 && root.SOST_V17.target) || 45000;
    var tipAge = ln.tip_age_s != null ? ln.tip_age_s : null, enc = (b.peers || []).filter(function (p) { return p.enc_mode === 'encrypted'; }).length;
    h += '<div class="g">' + card(L('Chain height', 'Altura de la cadena'), '#' + num(i.blocks), tipAge != null ? L('last block ' + ago(tipAge) + ' ago', 'último bloque hace ' + ago(tipAge)) : '', liveSrc()) +
      card(L('Supply issued', 'Suministro emitido'), (s.total_supply != null ? sost(s.total_supply, 0) : '—'), L('circulating', 'en circulación') + ' ' + (s.circulating_supply != null ? num(s.circulating_supply, 0) : '—'), liveSrc()) +
      card(L('Mempool', 'Mempool'), (b.mempool && b.mempool.size != null ? num(b.mempool.size) + '<small>tx</small>' : '—'), L('pending transactions', 'transacciones pendientes'), liveSrc()) +
      card(L('Network', 'Red'), num(i.connections) + '<small>' + T('peers', 'pares') + '</small>', (b.peers ? num(enc) : '—') + ' ' + L('encrypted', 'cifrados') + ' · ' + esc(ln.status || '—'), liveSrc()) + '</div>';
    h += '<div class="g">' + card(L('Next Jackpot entropic selection', 'Próximo reparto entrópico Jackpot'), '#' + num(j.next_jackpot_height), L('in ' + num(j.blocks_remaining) + ' blocks', 'en ' + num(j.blocks_remaining) + ' bloques'), liveSrc()) +
      card(L('V17 target', 'Objetivo V17'), '#' + num(tgt), L(num(Math.max(0, tgt - i.blocks)) + ' blocks to go · not active', 'faltan ' + num(Math.max(0, tgt - i.blocks)) + ' bloques · no activa'), liveSrc()) +
      card(L('Your watched address', 'Tu dirección vigilada'), store.watch ? (LIVE.addr && LIVE.addr.bal != null ? sost(LIVE.addr.bal, 4) : '…') : '—', store.watch ? esc(store.watch.slice(0, 16)) + '…' : '<a href="#wallet" style="color:#fbbf24">' + L('Add one in Wallet (read-only)', 'Añade una en Cartera (solo lectura)') + '</a>', liveSrc()) +
      card(L('Block time', 'Tiempo de bloque'), num(i.avg_block_time_s) + '<small>s</small>', L('average · difficulty ', 'medio · dificultad ') + num(i.difficulty), liveSrc()) + '</div>';
    h += '<div class="g2"><div class="c"><h3>' + L('Infrastructures', 'Infraestructuras') + '</h3><table class="t"><tbody>' + DEPS.slice(1, 10).map(function (d) { return '<tr><td><a href="#' + d[0] + '" style="color:#fff;text-decoration:none">' + L(d[1], d[2]) + '</a></td><td>' + stat(d[0]) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<div class="c"><h3>' + L('Network events', 'Eventos de red') + '</h3>' + ((b.session && b.session.observed || []).length ? '<ul class="act">' + b.session.observed.slice(-6).reverse().map(function (e) { return '<li class="info"><i aria-hidden="true">•</i><span>' + esc(e.kind) + ' <span class="mono" style="color:#64748b">' + esc(e.detail || '') + '</span></span><span class="w">' + new Date(e.t * 1000).toLocaleTimeString() + '</span></li>'; }).join('') + '</ul>' : '<div class="empty">' + L('No events in this collector session.', 'Sin eventos en esta sesión del colector.') + '</div>') + liveSrc() + '</div></div>';
    h += '<div class="c" style="margin-top:12px"><h3>' + L('Ecosystem', 'Ecosistema') + '<span class="sp"></span><span class="k">' + L('illustration, not live data', 'ilustración, no datos en vivo') + '</span></h3>' + viz('sphere', T('Rotating 3D network of the SOST infrastructures (illustration)', 'Red 3D giratoria de las infraestructuras SOST (ilustración)')) + '</div>';
    if (tipAge != null && tipAge > 3600) h += '<div class="c" style="border-color:#f59e0b88">' + L('Notice: no new block for ' + ago(tipAge) + '. The chain waits for miners; this is shown as observed, not as an error.', 'Aviso: sin bloque nuevo desde hace ' + ago(tipAge) + '. La cadena espera a los mineros; se muestra tal cual, no como error.') + '</div>';
    return h;
  };

  R.auc = function () {
    var h = head('auc', 'Autonomous Useful Compute', 'Autonomous Useful Compute', 'Buy verified computing power, or earn SOST with your computer. The network matches, checks and pays — no company in the middle.', 'Compra potencia de cálculo verificada o gana SOST con tu ordenador. La red empareja, comprueba y paga, sin ninguna empresa en medio.', '<a class="b" href="useful-compute.html">' + L('How it works', 'Cómo funciona') + '</a>');
    var demo = store.mode === 'demo', jl = demo ? demoLoad().jobs[0] : null, role = store.aucRole || 'buy';
    h += '<div class="rp" data-rolepick role="tablist" aria-label="' + esc(T('Choose your profile', 'Elige tu perfil')) + '">' +
      '<button type="button" role="tab" data-do="role" data-v="buy" aria-selected="' + (role === 'buy') + '"><span class="rp-i" aria-hidden="true">' + IC.auc + '</span><b>' + L('I want to buy computing power', 'Quiero comprar potencia de cálculo') + '</b><span>' + L('Run a job on many independent computers and pay only for verified results.', 'Ejecuta un trabajo en muchos ordenadores independientes y paga solo por resultados verificados.') + '</span></button>' +
      '<button type="button" role="tab" data-do="role" data-v="earn" aria-selected="' + (role === 'earn') + '"><span class="rp-i" aria-hidden="true">' + IC.wallet + '</span><b>' + L('I want to earn with my computer', 'Quiero ganar con mi ordenador') + '</b><span>' + L('Offer your CPU, your GPU or both, do jobs correctly and get paid in SOST.', 'Ofrece tu CPU, tu GPU o ambas, haz trabajos correctamente y cobra en SOST.') + '</span></button></div>';
    h += '<div class="c" style="margin-bottom:12px"><h3>' + L('How a job flows', 'Cómo fluye un trabajo') + '<span class="sp"></span><span class="k">' + (jl ? L('your latest job · simulated', 'tu último trabajo · simulado') : L('illustration', 'ilustración')) + '</span></h3>' + viz('flow', T('Customer, drawn providers and verification nodes of a compute job', 'Cliente, proveedores sorteados y nodos verificadoresores de un trabajo'), jl ? { prov: jl.prov, scen: jl.scen, mode: jl.mode } : { prov: 3, scen: 'ok', mode: 'FULL' }) +
      '<ol class="plain">' + [['You describe the job and lock its price.', 'Describes el trabajo y bloqueas su precio.'], ['The network picks independent computers at random.', 'La red elige al azar ordenadores independientes.'], ['They compute; part of every result is re-checked.', 'Calculan; parte de cada resultado se vuelve a comprobar.'], ['Honest computers are paid. Cheaters lose their deposit and you get their share back.', 'Los honestos cobran. Los tramposos pierden su depósito y recuperas su parte.']].map(function (s) { return '<li>' + L(s[0], s[1]) + '</li>'; }).join('') + '</ol></div>';
    if (!demo) return h + liveOnly('auc', 'useful-compute.html', L('The UCM-2 market is implemented in the V17 candidate and planned to switch on at block #45,000 if the release is approved. CPU ONLY, GPU ONLY and FULL modes run on a 3-node devnet today.', 'El mercado UCM-2 está implementado en el candidato V17 y previsto para encenderse en el bloque #45.000 si se aprueba la versión. Los modos CPU ONLY, GPU ONLY y FULL funcionan hoy en un devnet de 3 nodos.'));
    var d = demoLoad(), p = d.provider;
    h += '<div class="g">' + card(L('Practice balance', 'Saldo de práctica'), sost(d.bal), '', demoSrc()) + card(L('Paid into running jobs', 'Pagado en trabajos en curso'), sost(d.aucLocked), '', demoSrc()) + card(L('Your provider deposit', 'Tu depósito de proveedor'), sost(d.bond), p ? esc(p.mode) : L('not offering compute', 'no ofreces cómputo'), demoSrc()) + card(L('Earned with your computer', 'Ganado con tu ordenador'), sost(d.provEarned || 0, 4), p ? num(p.jobs) + ' ' + T('jobs', 'trabajos') + ' · ' + num(p.rejected) + ' ' + T('rejected', 'rechazados') : '', demoSrc()) + '</div>';
    if (role === 'buy') {
      h += '<div class="g2"><form class="c" id="fJob" onsubmit="return false"><h3>' + L('Buy computing power', 'Comprar potencia de cálculo') + '</h3>' +
        '<label class="f">' + L('1 · What kind of work?', '1 · ¿Qué tipo de trabajo?') + '<select name="kind"><option value="int8">' + T('Matrix maths (AI-style, fast to verify)', 'Cálculo matricial (tipo IA, rápido de verificar)') + '</option><option value="wasm">' + T('A program you supply (WASM)', 'Un programa que aportas (WASM)') + '</option></select></label>' +
        '<div class="row2"><label class="f">' + L('2 · How many tasks?', '2 · ¿Cuántas tareas?') + '<input name="leaves" type="number" min="16" max="1048576" step="16" value="4096" inputmode="numeric"></label>' +
        '<label class="f">' + L('3 · How many computers do each task?', '3 · ¿Cuántos ordenadores hacen cada tarea?') + '<input name="prov" type="number" min="1" max="7" value="3" inputmode="numeric"></label></div>' +
        '<div class="pro"><div class="row2"><label class="f">' + L('Audit % (share re-checked)', 'Auditoría % (parte recomprobada)') + '<input name="audit" type="number" min="1" max="50" value="8" inputmode="numeric"></label>' +
        '<label class="f">' + L('Keeper tip (SOST)', 'Propina keeper (SOST)') + '<input name="tip" type="number" min="0" step="0.01" value="0.1" inputmode="decimal"></label></div>' +
        '<label class="f">' + L('Provider mode', 'Modo de proveedor') + '<select name="mode"><option>CPU_ONLY</option><option>GPU_ONLY</option><option selected>FULL</option></select></label></div>' +
        '<label class="f">' + L('4 · What happens in this practice run?', '4 · ¿Qué pasa en esta práctica?') + '<select name="scen"><option value="ok">' + T('All computers are honest', 'Todos los ordenadores son honestos') + '</option><option value="fraud">' + T('One computer cheats (the check catches it)', 'Un ordenador hace trampa (la comprobación lo detecta)') + '</option><option value="silent">' + T('One computer never answers', 'Un ordenador nunca responde') + '</option><option value="cancel">' + T('I cancel before it starts', 'Cancelo antes de que empiece') + '</option></select></label>' +
        '<div class="price"><div class="k">' + L('5 · Price before you pay', '5 · Precio antes de pagar') + '</div><div class="out mono" id="qOut"></div><p class="note" id="qEx"></p></div>' +
        '<button class="b pri" style="--c:#a78bfa" type="submit">' + L('Pay and start the job', 'Pagar e iniciar el trabajo') + '</button></form>' +
        '<div class="c"><h3>' + L('Who pays, who earns', 'Quién paga, quién cobra') + '</h3><ul class="lst">' + [['You pay the job price plus a tiny transaction fee. SOST adds no subsidy.', 'Pagas el precio del trabajo más una tarifa de transacción minúscula. SOST no añade subvención.'], ['Honest computers receive the work price; checkers receive the audit part.', 'Los ordenadores honestos reciben el precio del trabajo; los comprobadores, la parte de auditoría.'], ['If a computer cheats or vanishes, its share is refunded to you and it loses part of its deposit.', 'Si un ordenador hace trampa o desaparece, se te devuelve su parte y pierde parte de su depósito.'], ['Cancel before the computers are chosen and you get everything back.', 'Cancela antes de que se elijan los ordenadores y recuperas todo.']].map(function (x) { return '<li>' + L(x[0], x[1]) + '</li>'; }).join('') + '</ul><p class="note pro">UCM-2: OPEN → ENTROPIC SELECTION (bond-weighted, consensus seed) → COMMIT → REVEAL → AUDIT (sampled, Freivalds for int8) → SETTLE / CLAIM. ' + L('Prices in DEMO are illustrative; real prices come from customers and providers.', 'Los precios en DEMO son ilustrativos; los reales los ponen clientes y proveedores.') + '</p></div></div>';
      h += '<div class="c" id="jobs" style="margin-bottom:12px"><h3>' + L('Your jobs', 'Tus trabajos') + '</h3>' + (d.jobs.length ? '<div class="tw"><table class="t"><thead><tr><th class="pro">#</th><th>' + L('Job', 'Trabajo') + '</th><th>' + L('Progress', 'Progreso') + '</th><th class="n">' + L('Paid', 'Pagado') + '</th><th></th></tr></thead><tbody>' +
        d.jobs.slice(0, 12).map(function (j) { return '<tr><td class="mono pro">' + j.id + '</td><td>' + num(j.leaves) + ' ' + T('tasks', 'tareas') + ' × ' + j.prov + ' ' + T('computers', 'ordenadores') + '<div class="pro mono" style="color:#64748b">' + esc(j.kind) + ' · ' + j.audit + '% · ' + esc(j.scen) + ' · ' + esc(j.mode) + ' · #' + num(j.h0) + '</div></td><td>' + (j.out ? esc(j.out) : '<div class="bar" style="max-width:160px"><i style="width:' + (j.step / 5 * 100) + '%"></i></div><span class="s">' + JOB_STEPS[j.step] + '</span>') + '</td><td class="n">' + num(j.q.total, 4) + '</td><td>' + (j.out ? '' : '<div class="acts"><button class="b" type="button" data-do="jstep" data-v="' + j.id + '">' + L('Next step', 'Siguiente paso') + '</button><button class="b" type="button" data-do="jend" data-v="' + j.id + '">' + L('Run to the end', 'Hasta el final') + '</button></div>') + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<div class="empty">' + L('No jobs yet. Fill in the form above to start one.', 'Aún no hay trabajos. Rellena el formulario de arriba para empezar uno.') + '</div>') + '</div>';
    } else {
      var MODES = [['CPU_ONLY', 'CPU ONLY', 'Your processor does jobs; your graphics card is not used.', 'Tu procesador hace trabajos; la tarjeta gráfica no se usa.'], ['GPU_ONLY', 'GPU ONLY', 'Your graphics card does jobs: fastest for matrix maths.', 'Tu tarjeta gráfica hace trabajos: lo más rápido para cálculo matricial.'], ['FULL', 'FULL', 'GPU computes and the CPU double-checks: more jobs, more reliable.', 'La GPU calcula y la CPU comprueba: más trabajos, más fiable.']];
      h += '<div class="g2"><div class="c"><h3>' + L('Earn with your computer', 'Gana con tu ordenador') + '</h3>' + (p ?
        '<p style="margin:0 0 12px;color:#cbd5e1">' + L('You are offering compute in mode', 'Ofreces cómputo en modo') + ' <b>' + esc(p.mode) + '</b>. ' + L('Mining threads and GPUs stay reserved and are never used for jobs.', 'Los hilos y GPU de minería quedan reservados y nunca se usan para trabajos.') + '</p><div class="acts"><button class="b pri" style="--c:#a78bfa" type="button" data-do="pjob">' + L('Get picked for a job', 'Ser elegido para un trabajo') + '</button><button class="b bad" type="button" data-do="pcheat">' + L('Try cheating on a job', 'Intentar hacer trampa') + '</button><button class="b" type="button" data-do="pexit">' + L('Stop and get my deposit back', 'Parar y recuperar mi depósito') + '</button></div>'
        : '<form id="fProv" onsubmit="return false"><fieldset class="modes"><legend class="k">' + L('1 · What will you offer?', '1 · ¿Qué vas a ofrecer?') + '</legend>' + MODES.map(function (m, i) { return '<label class="mode"><input type="radio" name="mode" value="' + m[0] + '"' + (i === 2 ? ' checked' : '') + '><b>' + m[1] + '</b><span>' + L(m[2], m[3]) + '</span></label>'; }).join('') + '</fieldset>' +
          '<label class="f">' + L('2 · Deposit (bond, SOST) — returned when you stop; reduced only if you cheat', '2 · Depósito (fianza, SOST): se devuelve al parar; solo se reduce si haces trampa') + '<input name="bond" type="number" min="10" step="1" value="100" inputmode="numeric"></label><button class="b pri" style="--c:#a78bfa" type="submit">' + L('Start offering compute', 'Empezar a ofrecer cómputo') + '</button></form>') + '</div>' +
        '<div class="c"><h3>' + L('What you can expect', 'Qué puedes esperar') + '</h3><ul class="lst">' + [['Example: a 4,096-task job at 0.002 SOST per task pays you about 8.19 SOST when your result passes the check.', 'Ejemplo: un trabajo de 4.096 tareas a 0,002 SOST por tarea te paga unos 8,19 SOST si tu resultado supera la comprobación.'], ['Jobs are given at random, more often to larger deposits, so nobody can pick their customers.', 'Los trabajos se asignan al azar, más a menudo a depósitos mayores, así que nadie puede elegir a sus clientes.'], ['A wrong result is caught by the check: you are not paid and lose part of your deposit.', 'Un resultado erróneo lo detecta la comprobación: no cobras y pierdes parte de tu depósito.']].map(function (x) { return '<li>' + L(x[0], x[1]) + '</li>'; }).join('') + '</ul>' +
          '<div class="pro"><p class="note"><b>' + L('Disputes', 'Disputas') + '</b> — ' + L('there is no human arbiter: a disputed result is settled by recomputing the audited leaves. A provider whose leaf does not match loses part of its bond and is not paid; the customer gets that share back. In DEMO, try the «fraud» scenario or «Try cheating on a job».', 'no hay árbitro humano: un resultado disputado se resuelve recalculando las hojas auditadas. El proveedor cuya hoja no coincide pierde parte de su fianza y no cobra; el cliente recupera esa parte. En DEMO, prueba el escenario «fraude» o «Intentar hacer trampa».') + '</p><p class="note"><b>ComputeSbPoW</b> — ' + L('your provider identity is a cryptographic key proven on chain with a minimal commitment: no personal data. Status: integration in progress for V17.', 'tu identidad de proveedor es una clave criptográfica probada en cadena con un compromiso mínimo: sin datos personales. Estado: integración en curso para V17.') + '</p><p class="note"><b>ComputeRank</b> — ' + L('reputation from verified jobs. It enters provider selection only if tests prove it creates no monopoly and does not shut out newcomers. Status: under test.', 'reputación por trabajos verificados. Solo entra en la selección si las pruebas demuestran que no crea monopolios ni excluye a los recién llegados. Estado: en pruebas.') + '</p></div></div></div>';
    }
    return h + '<div class="c"><h3>' + L('History · Useful Compute', 'Historial · Useful Compute') + '</h3>' + hist(d.hist.filter(function (e) { return e.dep === 'auc'; }), 10) + '</div>';
  };

  R.ua = function () {
    var h = head('ua', 'Universal Assets Tokenization', 'Universal Assets Tokenization', 'Native assets: no smart contract per token, no Ethereum, ZERO special creation fees, up to 16 new assets per block.', 'Activos nativos: sin contrato por token, sin Ethereum, CERO comisiones especiales de creación, hasta 16 activos nuevos por bloque.', '<a class="b" href="universal-assets.html">' + L('How it works', 'Cómo funciona') + '</a>');
    if (store.mode !== 'demo') return h + liveOnly('ua', 'universal-assets.html', L('Universal Assets is complete in the V17 candidate and ships DISABLED: public creation, market, auctions, draws and project funding stay off on mainnet until the activation conditions are met. The Digital Asset Passport tool works today (off-chain fingerprint, optional anchoring). The DEMO is fully functional.', 'Universal Assets está completo en el candidato V17 y se entrega DESACTIVADO: creación pública, mercado, subastas, repartos entrópicos y financiación siguen apagados en mainnet hasta que se cumplan las condiciones de activación. La herramienta Digital Asset Passport funciona hoy (huella fuera de la cadena, anclaje opcional). La DEMO es completamente funcional.')) +
      '<div class="acts" style="margin-top:12px"><a class="b" href="../sost-universal-assets.html#create">' + L('Open the Digital Asset Passport tool', 'Abrir la herramienta Digital Asset Passport') + '</a></div>';
    var d = demoLoad(), tab = store.uaTab || 'tok', held = d.assets.filter(function (a) { return a.state === 'confirmed' && a.held > 0; });
    h += '<div class="g">' + card(L('Virtual balance', 'Saldo virtual'), sost(d.bal), '', demoSrc()) + card(L('Assets you hold', 'Activos que tienes'), num(held.length), num(d.queue.length) + ' ' + T('waiting for a block', 'esperando bloque'), demoSrc()) +
      card(L('New assets in this block', 'Activos nuevos en este bloque'), num(d.assetsInBlock) + '<small>/ 16</small>', L('block', 'bloque') + ' #' + num(d.height), demoSrc()) + card(L('Creation fee', 'Comisión de creación'), '0', L('only the transaction fee, tiny on SOST', 'solo la tarifa de transacción, minúscula en SOST'), demoSrc()) + '</div>';
    h += '<div class="zf"><b>ZERO SPECIAL CREATION FEES</b><span>' + L('Only ordinary network transaction fees, tiny on SOST.', 'Solo tarifas de transacción ordinarias de la red, minúsculas en SOST.') + '</span><small>' + L('Planned V17 design: the removal of the old 1 SOST creation fee is implemented in a candidate branch and pending final integration and validation in consensus.', 'Diseño previsto de V17: la eliminación de la antigua comisión de creación de 1 SOST está implementada en una rama candidata y pendiente de integración y validación definitiva en el consenso.') + '</small></div>';
    var TABS = [['tok', 'Tokenize', 'Tokenizar'], ['mkt', 'Market', 'Mercado'], ['auc', 'Auctions', 'Subastas'], ['draw', 'Entropic selections', 'Repartos Entrópicos'], ['fund', 'Project Funding', 'Financiación'], ['pass', 'Asset Passport', 'Asset Passport']];
    h += '<div class="tabs2" role="tablist" aria-label="' + esc(T('Universal Assets modalities', 'Modalidades de Universal Assets')) + '">' + TABS.map(function (x) { return '<button type="button" role="tab" data-do="uatab" data-v="' + x[0] + '" aria-selected="' + (x[0] === tab) + '">' + L(x[1], x[2]) + '</button>'; }).join('') + '</div>';
    var EX = { tok: [['an asset: a fixed or capped number of units with your symbol', 'un activo: un número fijo o limitado de unidades con tu símbolo'], ['only from the real right behind it (a share of revenue, a certificate, a membership). A token alone creates no value.', 'solo del derecho real que representa (una parte de ingresos, un certificado, una membresía). Un token por sí solo no crea valor.'], ['you pay the tiny transaction fee', 'pagas la tarifa de transacción minúscula'], ['the miner of the block receives the fee; nobody else charges', 'el minero del bloque recibe la tarifa; nadie más cobra'], ['holders own units they can transfer, sell or burn; only the issuer can issue more (if CAPPED)', 'los titulares tienen unidades que pueden transferir, vender o quemar; solo el emisor puede emitir más (si es CAPPED)']],
      mkt: [['a trade of an asset for SOST', 'un intercambio de un activo por SOST'], ['the price both sides agree', 'el precio que acuerdan ambas partes'], ['the buyer pays SOST, the seller delivers units', 'el comprador paga SOST, el vendedor entrega unidades'], ['the seller receives the SOST; the buyer the units', 'el vendedor recibe los SOST; el comprador las unidades'], ['atomic: both legs settle together or both are refunded after a timeout', 'atómico: ambas partes se liquidan juntas o ambas se devuelven tras un plazo']],
      auc: [['an auction of units held in escrow', 'una subasta de unidades guardadas en escrow'], ['the highest bid at the close, if it reaches the reserve', 'la puja más alta al cierre, si alcanza la reserva'], ['each bidder locks the bid in SOST', 'cada postor bloquea su puja en SOST'], ['the seller receives the winning bid; losers get their SOST back in full', 'el vendedor recibe la puja ganadora; los perdedores recuperan todos sus SOST'], ['the winner receives the units from the escrow', 'el ganador recibe las unidades del escrow']],
      draw: [['a prize draw anyone can verify', 'un reparto entrópico que cualquiera puede verificar'], ['the tickets bought: the pool goes to the winner', 'los boletos comprados: el bote va al ganador'], ['participants pay the ticket price in SOST', 'los participantes pagan el boleto en SOST'], ['the winner receives the pool; the organiser takes nothing in this example', 'el ganador recibe el bote; el organizador no se lleva nada en este ejemplo'], ['the result comes from a future block hash: nobody can choose it, anyone can recompute it', 'el resultado sale del hash de un bloque futuro: nadie puede elegirlo y cualquiera puede recalcularlo']],
      fund: [['a contribution to a project', 'una aportación a un proyecto'], ['the project’s own plan; SOST does not judge projects', 'el plan del propio proyecto; SOST no juzga proyectos'], ['contributors lock SOST in escrow', 'los aportantes bloquean SOST en escrow'], ['the project if the goal is reached by the deadline, by milestones; otherwise contributors are refunded', 'el proyecto si alcanza el objetivo a tiempo, por hitos; si no, se devuelve a los aportantes'], ['contribution receipts; any further right is set by the project, not by SOST', 'recibos de aportación; cualquier otro derecho lo fija el proyecto, no SOST']],
      pass: [['a Digital Asset Passport: a fingerprinted record of an asset and its evidence', 'un Digital Asset Passport: un registro con huella de un activo y sus evidencias'], ['it proves integrity and time, not legal truth or price', 'prueba integridad y fecha, no verdad jurídica ni precio'], ['anchoring pays the tiny transaction fee', 'anclarlo paga la tarifa de transacción minúscula'], ['the miner receives the fee', 'el minero recibe la tarifa'], ['a verifiable fingerprint; legal classification is never decided by SOST', 'una huella verificable; la clasificación jurídica nunca la decide SOST']] }[tab];
    var EXK = [['What you create', 'Qué creas'], ['Where value comes from', 'De dónde viene el valor'], ['Who pays', 'Quién paga'], ['Who receives the funds', 'Quién recibe los fondos'], ['What you get', 'Qué obtienes']];
    h += '<dl class="uaex">' + EX.map(function (x, i) { return '<div><dt>' + L(EXK[i][0], EXK[i][1]) + '</dt><dd>' + L(x[0], x[1]) + '</dd></div>'; }).join('') + '</dl>';
    var opts = held.map(function (a) { return '<option value="' + a.id + '">' + esc(a.sym) + ' · ' + num(a.held) + '</option>'; }).join('');
    var noHeld = '<div class="empty">' + L('You hold no asset yet: create one in Tokenize or buy one in Market.', 'Aún no tienes activos: crea uno en Tokenizar o compra uno en Mercado.') + '</div>';
    if (tab === 'tok') {
      h += '<div class="g2"><form class="c" id="fAsset" onsubmit="return false"><h3>' + L('Create an asset (ASSET_GENESIS)', 'Crear un activo (ASSET_GENESIS)') + '</h3>' +
        '<div class="row2"><label class="f">' + L('Symbol ≤ 12', 'Símbolo ≤ 12') + '<input name="sym" maxlength="12" value="GREEN"></label><label class="f">' + L('Name ≤ 32', 'Nombre ≤ 32') + '<input name="name" maxlength="32" value="Solar Farm Shares (demo)"></label></div>' +
        '<div class="row2"><label class="f">' + L('Decimals 0–18', 'Decimales 0–18') + '<input name="dec" type="number" min="0" max="18" value="0" inputmode="numeric"></label><label class="f">' + L('Policy', 'Política') + '<select name="pol"><option value="0">FIXED</option><option value="1" selected>CAPPED_REISSUABLE</option></select></label></div>' +
        '<div class="row2"><label class="f">' + L('Maximum supply', 'Suministro máximo') + '<input name="max" type="number" min="1" value="1000000" inputmode="numeric"></label><label class="f">' + L('Initial mint', 'Acuñación inicial') + '<input name="mint" type="number" min="1" value="250000" inputmode="numeric"></label></div>' +
        '<div class="acts"><button class="b pri" style="--c:#34d399" type="submit">' + L('Create (transaction fee only)', 'Crear (solo tarifa de transacción)') + '</button><button class="b" type="button" data-do="batch17">' + L('Stress: 17 assets in one block', 'Estrés: 17 activos en un bloque') + '</button><button class="b" type="button" data-do="mine1">' + L('Next block', 'Siguiente bloque') + '</button></div></form>' +
        '<div class="c"><h3>' + L('Rules applied by every node', 'Reglas que aplica cada nodo') + '</h3><ul class="act">' +
        ['Asset id = SHA-256(genesis txid ‖ vout): unique, no name registry|asset_id = SHA-256(txid de génesis ‖ vout): único, sin registro de nombres', 'Per-asset conservation in every transaction|Conservación de cada activo en cada transacción', 'FIXED never grows; CAPPED grows only with the issuance authority, up to the maximum|FIXED nunca crece; CAPPED solo crece con la autoridad de emisión, hasta el máximo', 'Nobody can freeze, move or confiscate your assets|Nadie puede congelar, mover ni confiscar tus activos', 'At most 16 new assets per block, plus the minimum transaction fee and the dust rule: spam stays expensive and chain growth bounded|Como máximo 16 activos nuevos por bloque, más la tarifa mínima de transacción y la regla de polvo: el spam sigue siendo caro y el crecimiento de la cadena acotado', 'SOST supply is never touched|El suministro de SOST nunca cambia'].map(function (x) { var p = x.split('|'); return '<li class="ok"><i aria-hidden="true">✓</i><span>' + L(p[0], p[1]) + '</span><span></span></li>'; }).join('') + '</ul></div></div>';
      h += '<div class="c" style="margin-bottom:12px"><h3>' + L('Your assets', 'Tus activos') + '</h3>' + (d.assets.length ? '<div class="tw"><table class="t"><thead><tr><th>' + L('Asset', 'Activo') + '</th><th>' + L('Policy', 'Política') + '</th><th class="n">' + L('You hold', 'Tienes') + '</th><th class="n">' + L('Issued / max', 'Emitido / máx') + '</th><th>' + L('Operate', 'Operar') + '</th></tr></thead><tbody>' +
        d.assets.slice(0, 30).map(function (a) { return '<tr><td><b>' + esc(a.sym) + '</b> <span style="color:#94a3b8">' + esc(a.name) + '</span>' + (a.state === 'waiting' ? ' ' + st('pending', ['next block', 'siguiente bloque']) : '') + '<div class="pro mono" style="color:#64748b">asset_id ' + esc(a.aid.slice(0, 24)) + '… · #' + num(a.h) + '</div></td><td>' + (a.foreign ? L('acquired', 'adquirido') : a.pol ? 'CAPPED' : 'FIXED') + '</td><td class="n">' + num(a.held) + '</td><td class="n">' + (a.foreign ? '—' : num(a.issued) + ' / ' + num(a.max)) + '</td><td><div class="acts"><input aria-label="' + T('Amount', 'Cantidad') + '" data-amt="' + a.id + '" type="number" min="1" value="100" style="width:96px;min-height:36px" inputmode="numeric"><button class="b" type="button" data-do="atr" data-v="' + a.id + '">' + L('Transfer', 'Transferir') + '</button>' + (a.auth ? '<button class="b" type="button" data-do="aiss" data-v="' + a.id + '">' + L('Issue', 'Emitir') + '</button>' : '') + '<button class="b bad" type="button" data-do="abur" data-v="' + a.id + '">' + L('Burn', 'Quemar') + '</button></div></td></tr>'; }).join('') + '</tbody></table></div>' : '<div class="empty">' + L('No assets yet.', 'Aún no hay activos.') + '</div>') + '</div>';
    }
    if (tab === 'mkt') {
      h += '<div class="g2"><div class="c"><h3>' + L('Buy · offers from other holders', 'Comprar · ofertas de otros titulares') + '</h3><div class="tw"><table class="t"><thead><tr><th>' + L('Asset', 'Activo') + '</th><th class="n">' + L('Price', 'Precio') + '</th><th class="n">' + L('Available', 'Disponible') + '</th><th></th></tr></thead><tbody>' +
        d.mkt.map(function (l) { return '<tr><td><b>' + esc(l.sym) + '</b><div style="color:#94a3b8;font-size:12.5px">' + esc(l.name) + '</div></td><td class="n">' + num(l.px, 4) + ' SOST</td><td class="n">' + num(l.avail) + '</td><td><div class="acts"><input aria-label="' + T('Units', 'Unidades') + '" data-mq="' + l.sym + '" type="number" min="1" value="10" style="width:80px;min-height:36px" inputmode="numeric"><button class="b pri" style="--c:#34d399" type="button" data-do="mbuy" data-v="' + l.sym + '">' + L('Buy', 'Comprar') + '</button><button class="b" type="button" data-do="mbuyf" data-v="' + l.sym + '" title="' + esc(T('The seller disappears: the HTLC refunds you', 'El vendedor desaparece: el HTLC te devuelve')) + '">' + L('Buy · seller fails', 'Comprar · vendedor falla') + '</button></div></td></tr>'; }).join('') + '</tbody></table></div><p class="note">' + L('Offers and counterparties are simulated. Every trade is an atomic swap: both sides settle, or both refund after the timeout.', 'Las ofertas y contrapartes son simuladas. Cada operación es un intercambio atómico: se liquidan ambas partes o ambas se devuelven tras el plazo.') + '</p></div>' +
        '<form class="c" id="fSell" onsubmit="return false"><h3>' + L('Sell for SOST', 'Vender por SOST') + '</h3>' + (opts ? '<label class="f">' + L('Asset', 'Activo') + '<select name="aid">' + opts + '</select></label><div class="row2"><label class="f">' + L('Units', 'Unidades') + '<input name="n" type="number" min="1" value="10" inputmode="numeric"></label><label class="f">' + L('Price per unit (SOST)', 'Precio por unidad (SOST)') + '<input name="px" type="number" min="0.0001" step="any" value="1.5" inputmode="decimal"></label></div><label class="f">' + L('Scenario', 'Escenario') + '<select name="scen"><option value="ok">' + T('A buyer takes it', 'Un comprador la acepta') + '</option><option value="fail">' + T('No buyer before the timeout', 'Ningún comprador antes del plazo') + '</option></select></label><button class="b pri" style="--c:#34d399" type="submit">' + L('Offer (HTLC)', 'Ofrecer (HTLC)') + '</button>' : noHeld) + '</form></div>';
    }
    if (tab === 'auc') {
      h += '<div class="g2"><div class="c"><h3>' + L('Auctions', 'Subastas') + '</h3><div class="tw"><table class="t"><thead><tr><th>' + L('Lot', 'Lote') + '</th><th class="n">' + L('Reserve', 'Reserva') + '</th><th class="n">' + L('Your bid', 'Tu puja') + '</th><th>' + L('State', 'Estado') + '</th><th></th></tr></thead><tbody>' +
        d.auctions.map(function (x) { return '<tr><td><b>' + esc(x.lot) + '</b><div style="color:#94a3b8;font-size:12.5px">' + (x.seller === 'you' ? L('your auction', 'tu subasta') : L('seller: simulated holder', 'vendedor: titular simulado')) + ' · ' + L('closes', 'cierra') + ' #' + num(x.close) + '</div></td><td class="n">' + num(x.reserve, 2) + '</td><td class="n">' + (x.seller === 'you' ? '—' : num(x.my, 2)) + '</td><td>' + (x.out ? esc(x.out) : 'OPEN') + '</td><td>' + (x.out ? '' : '<div class="acts">' + (x.seller === 'sim' ? '<input aria-label="' + T('Bid', 'Puja') + '" data-bq="' + x.id + '" type="number" min="' + x.reserve + '" value="' + Math.max(x.reserve, Math.ceil(x.my + 5)) + '" style="width:90px;min-height:36px" inputmode="decimal"><button class="b pri" style="--c:#34d399" type="button" data-do="abid" data-v="' + x.id + '">' + L('Bid', 'Pujar') + '</button>' : '') + '<button class="b" type="button" data-do="aclose" data-v="' + x.id + '">' + L('Advance to close', 'Avanzar al cierre') + '</button></div>') + '</td></tr>'; }).join('') + '</tbody></table></div><p class="note">' + L('Rival bids are simulated. Bids are locked in escrow; losers are refunded in full at the close.', 'Las pujas rivales son simuladas. Las pujas quedan en escrow; a los perdedores se les devuelve todo al cierre.') + '</p></div>' +
        '<form class="c" id="fAuc" onsubmit="return false"><h3>' + L('Auction one of your assets', 'Subastar uno de tus activos') + '</h3>' + (opts ? '<label class="f">' + L('Asset', 'Activo') + '<select name="aid">' + opts + '</select></label><div class="row2"><label class="f">' + L('Units', 'Unidades') + '<input name="n" type="number" min="1" value="100" inputmode="numeric"></label><label class="f">' + L('Reserve (SOST)', 'Reserva (SOST)') + '<input name="r" type="number" min="0.01" step="any" value="50" inputmode="decimal"></label></div><button class="b pri" style="--c:#34d399" type="submit">' + L('Open auction (escrow)', 'Abrir subasta (escrow)') + '</button>' : noHeld) + '</form></div>';
    }
    if (tab === 'draw') {
      h += '<div class="c" style="margin-bottom:12px"><h3>' + L('Cryptographically verifiable draws', 'Repartos Entrópicos criptográficamente verificables') + '</h3><div class="tw"><table class="t"><thead><tr><th>' + L('Entropic selection', 'Reparto Entrópico') + '</th><th class="n">' + L('Ticket', 'Boleto') + '</th><th class="n">' + L('Entries', 'Participaciones') + '</th><th>' + L('Result', 'Resultado') + '</th><th></th></tr></thead><tbody>' +
        d.draws.map(function (x) { var o = x.out; return '<tr><td><b>' + esc(x.name) + '</b><div style="color:#94a3b8;font-size:12.5px">' + L('closes at block', 'cierra en el bloque') + ' #' + num(x.close) + '</div></td><td class="n">' + num(x.price, 2) + '</td><td class="n">' + num(x.others + x.mine) + ' <span style="color:#94a3b8">(' + L('yours', 'tuyas') + ' ' + num(x.mine) + ')</span></td><td>' + (o ? (o.me ? '<b style="color:#86efac">' + L('You won', 'Has ganado') + '</b>' : L('Another participant won', 'Ganó otro participante')) + '<div class="mono" style="color:#64748b">idx ' + o.idx + ' / ' + o.n + '<span class="pro"> · entropy ' + esc(o.e.slice(0, 16)) + '… · draw_id ' + esc(o.d.slice(0, 12)) + '…</span></div>' : 'OPEN') + '</td><td>' + (o ? '' : '<div class="acts"><input aria-label="' + T('Tickets', 'Boletos') + '" data-dq="' + x.id + '" type="number" min="1" max="50" value="3" style="width:70px;min-height:36px" inputmode="numeric"><button class="b pri" style="--c:#34d399" type="button" data-do="dbuy" data-v="' + x.id + '">' + L('Buy tickets', 'Comprar boletos') + '</button><button class="b" type="button" data-do="dclose" data-v="' + x.id + '">' + L('Close and draw', 'Cerrar y asignar entrópicamente') + '</button></div>') + '</td></tr>'; }).join('') + '</tbody></table></div>' +
        '<form id="fDraw" class="mini" onsubmit="return false"><b>' + L('Create a verifiable draw', 'Crear un reparto entrópico verificable') + '</b><label class="f">' + L('Name', 'Nombre') + '<input name="name" maxlength="40" value="My community draw"></label><label class="f">' + L('Ticket (SOST)', 'Boleto (SOST)') + '<input name="price" type="number" min="0.01" step="any" value="1" inputmode="decimal"></label><label class="f">' + L('Closes in (blocks)', 'Cierra en (bloques)') + '<input name="blocks" type="number" min="2" max="1000" value="30" inputmode="numeric"></label><button class="b pri" style="--c:#34d399" type="submit">' + L('Create draw', 'Crear reparto entrópico') + '</button></form>' +
        '<p class="note mono pro">winner = be64(SHA-256(entropy ‖ draw_id ‖ count_LE)) mod count</p><p class="note">' + L('Entries are ordered by transaction id; the entropy is the hash of a block that did not exist when you entered, so nobody — not even the organiser — can choose the winner, and anyone can recompute it. In DEMO the block hash is simulated; the formula is the real one, computed in your browser.', 'Las participaciones se ordenan por id de transacción; la entropía es el hash de un bloque que no existía cuando participaste, así que nadie —ni el organizador— puede elegir al ganador, y cualquiera puede recalcularlo. En DEMO el hash del bloque es simulado; la fórmula es la real, calculada en tu navegador.') + '</p></div>';
    }
    if (tab === 'fund') {
      h += '<div class="c" style="margin-bottom:12px"><h3>' + L('Project funding', 'Financiación de proyectos') + '</h3><div class="tw"><table class="t"><thead><tr><th>' + L('Project', 'Proyecto') + '</th><th>' + L('Progress', 'Progreso') + '</th><th class="n">' + L('Yours', 'Tuyo') + '</th><th>' + L('State', 'Estado') + '</th><th></th></tr></thead><tbody>' +
        d.projects.map(function (x) { var pc = Math.min(100, x.raised / x.goal * 100); return '<tr><td><b>' + esc(x.name) + '</b><div style="color:#94a3b8;font-size:12.5px">' + L('deadline', 'fecha límite') + ' #' + num(x.deadline) + '</div></td><td style="min-width:150px"><div class="bar"><i style="width:' + pc.toFixed(1) + '%"></i></div><div class="s">' + num(x.raised) + ' / ' + num(x.goal) + ' SOST</div></td><td class="n">' + num(x.mine, 2) + '</td><td>' + (x.out || 'OPEN') + '</td><td>' + (x.out ? '' : '<div class="acts"><input aria-label="' + T('Contribution', 'Aportación') + '" data-pq="' + x.id + '" type="number" min="1" value="100" style="width:90px;min-height:36px" inputmode="decimal"><button class="b pri" style="--c:#34d399" type="button" data-do="pfund" data-v="' + x.id + '">' + L('Contribute', 'Aportar') + '</button><button class="b" type="button" data-do="pclose" data-v="' + x.id + '">' + L('Advance to deadline', 'Avanzar a la fecha límite') + '</button></div>') + '</td></tr>'; }).join('') + '</tbody></table></div><p class="note">' + L('Projects and other contributors are simulated. Rule: the goal reached by the deadline releases the escrow to the project by milestones; otherwise every contributor is refunded.', 'Los proyectos y demás aportantes son simulados. Regla: si se alcanza el objetivo antes de la fecha límite, el escrow se libera al proyecto por hitos; si no, se devuelve a cada aportante.') + '</p></div>';
    }
    if (tab === 'pass') {
      h += '<div class="g2"><form class="c" id="fPass" onsubmit="return false"><h3>' + L('Create a Digital Asset Passport', 'Crear un Digital Asset Passport') + '</h3><div class="row2"><label class="f">' + L('Asset type', 'Tipo de activo') + '<select name="type"><option>real estate</option><option>commodity</option><option>company</option><option>equipment</option><option>intellectual property</option><option>collectible</option><option>other</option></select></label><label class="f">' + L('Right per token', 'Derecho por token') + '<select name="right"><option>certificate</option><option>usage right</option><option>revenue share</option><option>sale proceeds</option><option>ownership-like</option></select></label></div>' +
        '<label class="f">' + L('Asset name', 'Nombre del activo') + '<input name="name" maxlength="64" value="Warehouse unit 4B (demo)"></label><div class="row2"><label class="f">' + L('Jurisdiction', 'Jurisdicción') + '<input name="juris" value="ES"></label><label class="f">' + L('Declared value', 'Valor declarado') + '<input name="value" value="250,000 EUR"></label></div>' +
        '<label class="f">' + L('Evidence (one per line)', 'Evidencias (una por línea)') + '<textarea name="ev" rows="3">land registry extract #2231\nappraisal report 2026-10</textarea></label><button class="b pri" style="--c:#34d399" type="submit">' + L('Generate passport', 'Generar passport') + '</button><p class="note">' + L('SOST proves integrity and existence in time — never that a claim is legally true. The real tool:', 'SOST prueba integridad y existencia en el tiempo, nunca que una afirmación sea legalmente cierta. La herramienta real:') + ' <a href="../sost-universal-assets.html#create" style="color:#34d399">sost-universal-assets.html</a></p></form>' +
        '<div class="c"><h3>' + L('Your passports', 'Tus passports') + '</h3>' + (d.passports.length ? d.passports.map(function (p) { return '<div class="pp"><b>' + esc(p.name) + '</b> <span style="color:#94a3b8">' + esc(p.type) + ' · ' + esc(p.right) + '</span><div class="mono" style="color:#64748b">' + esc(p.hash.slice(0, 32)) + '…</div><ol class="stg">' + PSTAGES.map(function (s, i) { return '<li class="' + (i < p.st ? 'on' : '') + '">' + s + '</li>'; }).join('') + '</ol><div class="acts">' + (p.st < 4 ? '<button class="b" type="button" data-do="pver" data-v="' + p.id + '">' + L('Independent check (simulated)', 'Comprobación independiente (simulada)') + '</button>' : '') + (p.st < 5 ? '<button class="b pri" style="--c:#ff7ad9" type="button" data-do="panc" data-v="' + p.id + '">' + L('Anchor in Registry', 'Anclar en Registry') + '</button>' : '') + '</div></div>'; }).join('') : '<div class="empty">' + L('No passports yet.', 'Aún no hay passports.') + '</div>') + '</div></div>';
    }
    return h + '<div class="c"><h3>' + L('History · Universal Assets', 'Historial · Universal Assets') + '</h3>' + hist(d.hist.filter(function (e) { return e.dep === 'ua'; }), 10) + '</div>';
  };

  // ---- Bridge converter (owner 30-Nov UX order): one bidirectional panel; lock/mint/burn/release explained, not asked for
  var BRA = '500', BRP = null, BRX = null, BRT = 0, LABO = null, WHYO = {};
  var BST = { to: [['Transaction submitted', 'Transacción enviada', 'deposit to the bridge address on SOST', 'depósito a la dirección del puente en SOST'], ['SOST locked', 'SOST bloqueados', 'your SOST become part of the reserve; nobody can spend them', 'tus SOST pasan a la reserva; nadie puede gastarlos'], ['Network confirmations', 'Confirmaciones de red', 'the deposit waits for 6 SOST blocks', 'el depósito espera 6 bloques SOST'], ['Cryptographic proof verified', 'Prueba criptográfica verificada', 'the Ethereum contract checks the SOST proof — no operator signs', 'el contrato de Ethereum comprueba la prueba SOST; ningún operador firma'], ['wSOST issued', 'wSOST emitidos', 'the same amount is minted to your Ethereum address', 'se acuña la misma cantidad en tu dirección de Ethereum'], ['Transfer completed', 'Transferencia completada', 'reserve and wSOST stay equal, 1 : 1', 'reserva y wSOST siguen iguales, 1 : 1']],
             from: [['Transaction submitted', 'Transacción enviada', 'you send wSOST to be redeemed on Ethereum', 'envías wSOST para canjear en Ethereum'], ['wSOST destroyed', 'wSOST destruidos', 'they are burned: they no longer exist', 'se queman: dejan de existir'], ['Ethereum finality', 'Finalidad de Ethereum', 'the burn becomes irreversible on Ethereum', 'la quema se vuelve irreversible en Ethereum'], ['Cryptographic proof verified', 'Prueba criptográfica verificada', 'SOST nodes check a storage proof against finalized Ethereum', 'los nodos SOST comprueban una prueba de almacenamiento contra Ethereum finalizado'], ['SOST released', 'SOST liberados', 'the same amount leaves the reserve to your SOST address', 'la misma cantidad sale de la reserva a tu dirección SOST'], ['Transfer completed', 'Transferencia completada', 'reserve and wSOST stay equal, 1 : 1', 'reserva y wSOST siguen iguales, 1 : 1']] };
  function brAvail(dir) { return dir === 'to' ? D.bal : D.bridge.mine; }
  function brPreview() { var dir = store.brDir || 'to', n = r2(+BRA || 0), av = brAvail(dir);
    if (!(n > 0)) return toast(T('Enter an amount above 0.', 'Introduce un importe mayor que 0.'), 'bad');
    if (dir === 'to' && D.bridge.halted) return toast(T('The bridge is halted: new conversions to wSOST are refused. Converting back to SOST still works.', 'El puente está detenido: se rechazan nuevas conversiones a wSOST. Volver a SOST sigue funcionando.'), 'bad');
    if (n + (dir === 'to' ? FEE : 0) > av + 1e-9) return toast(T('Not enough balance for this amount.', 'Saldo insuficiente para este importe.'), 'bad');
    BRP = { dir: dir, n: n, sid: D.sid }; render(); }
  function brConfirm() { if (!BRP) return; var p = BRP, ok; BRP = null; if (p.sid !== D.sid || p.dir !== (store.brDir || 'to')) return render();
    ok = p.dir === 'to' ? brDeposit(p.n) : brExit(p.n); if (!ok) return;
    BRX = { dir: p.dir, n: p.n, stage: 0 }; clearInterval(BRT);
    var still = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still) { BRX.stage = 5; render(); return; }
    BRT = setInterval(function () { if (!BRX) return clearInterval(BRT); BRX.stage++; if (BRX.stage >= 5) clearInterval(BRT); if (cur === 'bridge') render(); }, 650); render(); }
  function bridgeConverter(d) {
    var dir = store.brDir || 'to', to = dir === 'to', B = d.bridge, av = brAvail(dir), n = +BRA || 0, halted = B.halted && to;
    var tok = function (sym, net) { return '<div class="cv-tok"><b>' + sym + '</b><span>' + net + '</span></div>'; };
    var h = '<div class="cv c"><h3>' + L('Convert', 'Convertir') + '<span class="sp"></span>' + st('sim') + '</h3>' +
      '<div class="cv-box cv-send"><div class="cv-row"><span class="k">' + L('You send', 'Envías') + '</span><span class="cv-bal">' + L('Balance', 'Saldo') + ': ' + num(av, 2) + ' ' + (to ? 'SOST' : 'wSOST') + '</span></div><div class="cv-row"><input id="bAmt" type="number" min="0" step="any" inputmode="decimal" value="' + esc(BRA) + '" aria-label="' + esc(T('Amount to send', 'Importe a enviar')) + '"><button class="b cv-max" type="button" data-do="bmax">MAX</button>' + tok(to ? 'SOST' : 'wSOST', to ? T('SOST network', 'Red SOST') : 'Ethereum') + '</div></div>' +
      '<div class="cv-flip"><button class="b" type="button" data-do="bflip" aria-label="' + esc(T('Swap direction', 'Invertir dirección')) + '" title="' + esc(T('Swap direction', 'Invertir dirección')) + '">⇅</button></div>' +
      '<div class="cv-box cv-recv"><div class="cv-row"><span class="k">' + L('You receive', 'Recibes') + '</span></div><div class="cv-row"><output id="bOut" class="cv-out">' + num(n > 0 ? n : 0, 2) + '</output>' + tok(to ? 'wSOST' : 'SOST', to ? 'Ethereum' : T('SOST network', 'Red SOST')) + '</div></div>' +
      '<dl class="cv-det"><div><dt>' + L('Conversion ratio', 'Ratio de conversión') + '</dt><dd>1 : 1</dd></div><div><dt>' + L('SOST network fee', 'Tarifa de red SOST') + '</dt><dd>' + (to ? '≈ ' + fee(FEE) + ' SOST ' + L('(your deposit transaction)', '(tu transacción de depósito)') : '0 · ' + L('the release is a fee-less protocol transaction', 'la liberación es una transacción de protocolo sin tarifa')) + '</dd></div><div><dt>' + L('Ethereum gas', 'Gas de Ethereum') + '</dt><dd>' + (to ? L('≈ 403,000 gas to claim, paid in ETH, + your exact share of the proof publication (refunded as more users share it)', '≈ 403.000 gas para reclamar, en ETH, + tu parte exacta de la publicación de pruebas (se te devuelve al compartirla más usuarios)') : L('≈ 58,000 gas to burn and request the exit, paid in ETH', '≈ 58.000 gas para quemar y pedir la salida, en ETH')) + '</dd></div><div><dt>' + L('Bridge commission', 'Comisión del puente') + '</dt><dd>0</dd></div>' +
      '<div><dt>' + L('Total cost', 'Coste total') + '</dt><dd id="bTot">' + (to ? num(n, 2) + ' SOST + ' + fee(FEE) + ' SOST + gas' : num(n, 2) + ' wSOST + gas') + '</dd></div><div><dt>' + L('Estimated time', 'Tiempo estimado') + '</dt><dd>' + (to ? L('≈ 6 SOST blocks (about 1 hour) + Ethereum inclusion · estimate', '≈ 6 bloques SOST (aprox. 1 hora) + inclusión en Ethereum · estimación') : L('Ethereum finality (about 15 min) + 1 SOST block · estimate', 'Finalidad de Ethereum (aprox. 15 min) + 1 bloque SOST · estimación')) + '</dd></div></dl>' +
      (halted ? '<p class="note" style="color:#fda4af">' + L('Bridge HALTED by a breach proof: converting to wSOST is refused. Converting wSOST back to SOST keeps working.', 'Puente DETENIDO por una prueba de brecha: se rechaza convertir a wSOST. Convertir wSOST a SOST sigue funcionando.') + '</p>' : '') +
      '<button class="b pri cv-go" style="--c:#60a5fa" type="button" data-do="bprev"' + (halted ? ' disabled' : '') + '>' + L('Preview transfer', 'Vista previa') + '</button></div>';
    if (BRP) h += '<div class="c cv-prev" role="region" aria-label="' + esc(T('Transfer preview', 'Vista previa de la transferencia')) + '"><h3>' + L('Preview', 'Vista previa') + '</h3><p>' + (BRP.dir === 'to' ? L('You send <b>' + num(BRP.n, 2) + ' SOST</b> and receive <b>' + num(BRP.n, 2) + ' wSOST</b> on Ethereum. Your SOST stay locked in the bridge reserve, backing your wSOST.', 'Envías <b>' + num(BRP.n, 2) + ' SOST</b> y recibes <b>' + num(BRP.n, 2) + ' wSOST</b> en Ethereum. Tus SOST quedan bloqueados en la reserva del puente, respaldando tus wSOST.') : L('You send <b>' + num(BRP.n, 2) + ' wSOST</b>; they are destroyed and you receive exactly <b>' + num(BRP.n, 2) + ' SOST</b> back from the reserve. No bridge commission; you pay only Ethereum gas.', 'Envías <b>' + num(BRP.n, 2) + ' wSOST</b>; se destruyen y recibes exactamente <b>' + num(BRP.n, 2) + ' SOST</b> de la reserva. Sin comisión del puente; solo pagas el gas de Ethereum.')) + '</p><div class="acts"><button class="b pri" style="--c:#60a5fa" type="button" data-do="bconf">' + (BRP.dir === 'to' ? L('Confirm · Convert to wSOST', 'Confirmar · Convertir a wSOST') : L('Confirm · Convert to SOST', 'Confirmar · Convertir a SOST')) + '</button><button class="b" type="button" data-do="bcanc">' + L('Cancel', 'Cancelar') + '</button></div></div>';
    if (BRX) { var S = BST[BRX.dir]; h += '<div class="c cv-prog"><h3>' + L('Transfer progress', 'Progreso de la transferencia') + ' · ' + num(BRX.n, 2) + ' ' + (BRX.dir === 'to' ? 'SOST → wSOST' : 'wSOST → SOST') + '<span class="sp"></span><span class="k">' + L('simulated stages', 'etapas simuladas') + '</span></h3><ol class="pst">' +
      S.map(function (s, i) { var cl = i < BRX.stage ? 'done' : i === BRX.stage ? (BRX.stage >= 5 ? 'done' : 'now') : ''; return '<li class="' + cl + '"><span class="n" aria-hidden="true">' + (cl === 'done' ? '✓' : i + 1) + '</span><div><b>' + L(s[0], s[1]) + '</b><span class="pro"> — ' + L(s[2], s[3]) + '</span></div></li>'; }).join('') + '</ol>' +
      (BRX.stage >= 5 ? '<p class="note">' + L('Done. In DEMO every stage is simulated; on mainnet each one is a real check by nodes or by the Ethereum contract.', 'Hecho. En DEMO cada etapa es simulada; en mainnet cada una es una comprobación real de los nodos o del contrato de Ethereum.') + '</p><button class="b" type="button" data-do="bdone">' + L('New transfer', 'Nueva transferencia') + '</button>' : '') + '</div>'; }
    return h;
  }
  function bridgeFlow(d, live) { var B = d ? d.bridge : null, moving = BRX && BRX.stage < 5 ? (BRX.dir === 'to' ? ' mv-r' : ' mv-l') : '';
    var box = function (ic, t, v, s) { return '<div class="bf-n"><div class="bf-ic" aria-hidden="true">' + ic + '</div><b>' + t + '</b><div class="bf-v">' + v + '</div><span>' + s + '</span></div>'; };
    return '<div class="c bflow' + moving + '"><h3>' + L('Where your coins are', 'Dónde están tus monedas') + (live ? '<span class="sp"></span><span class="k">' + L('illustration · not active on mainnet', 'ilustración · no activo en mainnet') + '</span>' : '') + '</h3><div class="bf">' +
      box('<svg viewBox="0 0 24 24" width="22" height="22"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M15 8.5H10.2l3 3.5-3 3.5H15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>', L('SOST blockchain', 'Blockchain SOST'), live ? '—' : num(d.bal, 2) + ' SOST', L('your balance', 'tu saldo')) + '<div class="bf-a" aria-hidden="true"><i></i></div>' +
      box('<svg viewBox="0 0 24 24" width="22" height="22"><rect x="5" y="10.5" width="14" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8 10.5V7.8a4 4 0 0 1 8 0v2.7" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>', L('Bridge reserve', 'Reserva del puente'), live ? '—' : num(B.locked, 2) + ' SOST', L('locked, backing wSOST', 'bloqueados, respaldan wSOST')) + '<div class="bf-a" aria-hidden="true"><i></i></div>' +
      box('<svg viewBox="0 0 24 24" width="22" height="22"><path d="M12 2.5 5.5 12.3 12 16l6.5-3.7z M5.5 13.6 12 21.5l6.5-7.9L12 17.3z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>', 'Ethereum', live ? '—' : num(B.supply, 2) + ' wSOST', live ? L('wSOST in circulation', 'wSOST en circulación') : L('in circulation · yours ', 'en circulación · tuyos ') + num(B.mine, 2)) +
      '</div><p class="note">' + L('Your original SOST never disappear: they stay locked in the reserve, backing the same amount of wSOST on Ethereum.', 'Tus SOST originales nunca desaparecen: quedan bloqueados en la reserva, respaldando la misma cantidad de wSOST en Ethereum.') + '</p></div>'; }
  function bridgeLab(d) { var B = d.bridge, ratio = B.supply > 0 ? B.locked / B.supply : 1, bad = B.supply > B.locked;
    var item = function (en, es, den, des) { return '<li><b>' + L(en, es) + '</b> — ' + L(den, des) + '</li>'; };
    return '<details class="lab c"' + ((LABO == null ? store.level === 'pro' : LABO) ? ' open' : '') + '><summary><b>' + L('Advanced Security Lab', 'Advanced Security Lab') + '</b> <span class="k">' + L('for security-minded users · simulated attacks', 'para usuarios de seguridad · ataques simulados') + '</span></summary>' +
      '<div class="g" style="margin-top:12px">' + card(L('Locked reserve', 'Reserva bloqueada'), sost(B.locked), '', demoSrc()) + card(L('Circulating wSOST', 'wSOST en circulación'), num(B.supply, 2) + '<small>wSOST</small>', '', demoSrc()) +
      card(L('Backing ratio', 'Ratio de respaldo'), (B.supply > 0 ? num(ratio * 100, 1) + ' %' : '—'), bad ? '<b style="color:#fda4af">' + T('UNDER-BACKED', 'SIN RESPALDO SUFICIENTE') + '</b>' : L('fully backed', 'respaldo completo'), demoSrc()) +
      card(L('Bridge state', 'Estado del puente'), B.halted ? 'HALTED' : 'OPEN', L('relay: simulated, online', 'relé: simulado, en línea'), demoSrc()) + '</div>' +
      '<ul class="lst">' + item('Locked reserve', 'Reserva bloqueada', 'SOST held by the bridge on the SOST chain.', 'SOST retenidos por el puente en la cadena SOST.') + item('Circulating wSOST', 'wSOST en circulación', 'every wSOST that exists on Ethereum.', 'todos los wSOST que existen en Ethereum.') + item('Backing ratio', 'Ratio de respaldo', 'reserve ÷ wSOST; healthy is 100 %.', 'reserva ÷ wSOST; lo sano es 100 %.') +
      item('Relay', 'Relé', 'carries proofs between the chains; anyone can run one, and a stalled relay delays transfers but cannot steal them.', 'lleva las pruebas entre cadenas; cualquiera puede operarlo, y un relé parado retrasa transferencias pero no puede robarlas.') + item('Capacity', 'Capacidad', 'how capacity opens with zero governance keys is part of the V17 design still under validation; the DEMO does not model limits.', 'cómo se abre la capacidad sin claves de gobierno forma parte del diseño V17 aún en validación; la DEMO no modela límites.') +
      item('Automatic breach protection', 'Protección automática anti-brecha', 'anyone who proves wSOST > reserve halts new deposits for ever — a fixed consensus rule, no keys, no vote.', 'quien demuestre wSOST > reserva detiene los nuevos depósitos para siempre: una regla fija de consenso, sin claves ni votación.') + item('Legitimate withdrawals', 'Retiradas legítimas', 'keep working while halted, so honest holders can leave.', 'siguen funcionando con el puente detenido, para que los titulares honestos puedan salir.') +
      item('Recovery', 'Recuperación', 'exits drain the reserve in order; no new risk can enter.', 'las salidas vacían la reserva en orden; no puede entrar riesgo nuevo.') + '</ul>' +
      '<p class="warnbox">' + L('Important: if wSOST were ever minted without backing, the reserve could not cover every wSOST. The protection stops the damage from growing; it cannot create missing reserves or guarantee funds that do not exist.', 'Importante: si alguna vez se acuñaran wSOST sin respaldo, la reserva no podría cubrir todos los wSOST. La protección impide que el daño crezca; no puede crear reservas que falten ni garantizar fondos inexistentes.') + '</p>' +
      '<div class="acts"><button class="b bad" type="button" data-do="bforge"' + (B.halted ? ' disabled' : '') + '>' + L('Simulate attack: unbacked wSOST', 'Simular ataque: wSOST sin respaldo') + '</button><button class="b" type="button" data-do="bprove">' + L('Submit breach proof', 'Enviar prueba de brecha') + '</button><button class="b" type="button" data-do="breset">' + L('Reset bridge scenario', 'Reiniciar escenario del puente') + '</button></div></details>'; }
  R.bridge = function () {
    var h = head('bridge', 'SOST–wSOST Bridge', 'Puente SOST–wSOST', 'Move SOST to Ethereum as wSOST and back, always 1 : 1, with automatic breach protection.', 'Lleva SOST a Ethereum como wSOST y vuelta, siempre 1 : 1, con protección automática anti-brecha.', '<a class="b" href="bridge.html">' + L('How it works', 'Cómo funciona') + '</a>');
    if (store.mode !== 'demo') return h + bridgeFlow(null, true) + liveOnly('bridge', 'bridge.html', L('The bridge is in development and closed to real funds. wSOST is not trading anywhere: there are no markets, pools or prices. Any "wSOST" offered today is not ours.', 'El puente está en desarrollo y cerrado a fondos reales. wSOST no cotiza en ningún sitio: no hay mercados, pools ni precios. Cualquier «wSOST» ofrecido hoy no es nuestro.'));
    var d = demoLoad();
    h += bridgeFlow(d, false) + '<div class="g2 bgrid"><div>' + bridgeConverter(d) + '</div><div class="c"><h3>' + L('Your transfers', 'Tus transferencias') + '</h3>' + hist(d.hist.filter(function (e) { return e.dep === 'bridge'; }), 8) + '</div></div>';
    return h + bridgeLab(d);
  };

  R.registry = function () {
    var h = head('registry', 'Protocol Registry', 'Protocol Registry', 'Prove that a document existed at a given time: its SHA-256 is anchored on SOST. The file never leaves your device.', 'Demuestra que un documento existía en una fecha: su SHA-256 se ancla en SOST. El archivo nunca sale de tu dispositivo.');
    if (store.mode !== 'demo') return h + '<div class="c"><h3>' + L('Operational on mainnet', 'Operativo en mainnet') + '</h3><p style="margin:0 0 12px;color:#cbd5e1">' + L('Registrations, verification and certificates run in the Protocol Registry tool, which signs with your own wallet. The Dashboard does not duplicate it.', 'Los registros, la verificación y los certificados se hacen en la herramienta Protocol Registry, que firma con tu propia cartera. El Dashboard no la duplica.') + '</p><div class="acts"><a class="b pri" style="--c:#ff7ad9" href="../protocol-registry.html">' + L('Open Protocol Registry', 'Abrir Protocol Registry') + '</a><button class="b" type="button" data-do="mode" data-v="demo">' + L('Practise in DEMO', 'Practicar en DEMO') + '</button></div></div>';
    var d = demoLoad();
    h += '<div class="g2"><div class="c"><h3>' + L('Register a document', 'Registrar un documento') + '</h3><label class="f">' + L('File (hashed locally)', 'Archivo (hash local)') + '<input type="file" id="rFile"></label><div class="acts"><button class="b" type="button" data-do="rfp">' + L('1 · Show fingerprint', '1 · Ver huella') + '</button><button class="b pri" style="--c:#ff7ad9" type="button" data-do="rreg">' + L('2 · Register', '2 · Registrar') + '</button><button class="b" type="button" data-do="rver">' + L('3 · Verify integrity', '3 · Verificar integridad') + '</button></div><p class="note">' + L('Registering a fingerprint proves the file existed, unchanged, at that time. It is not a legal certification: it does not prove who wrote it or that its content is true.', 'Registrar una huella prueba que el archivo existía, sin cambios, en ese momento. No es una certificación jurídica: no prueba quién lo escribió ni que su contenido sea cierto.') + '</p><div class="out mono" id="rOut" style="margin-top:10px" aria-live="polite"></div></div>' +
      '<div class="c"><h3>' + L('Your registrations', 'Tus registros') + '</h3><input id="rSearch" type="search" placeholder="' + esc(T('4 · Search by name or fingerprint…', '4 · Buscar por nombre o huella…')) + '" aria-label="' + esc(T('Search registered records', 'Buscar registros')) + '" style="margin-bottom:10px">' + (d.reg.length ? '<div class="tw"><table class="t" id="rTab"><tbody>' + d.reg.slice(0, 50).map(function (r) { return '<tr data-q="' + esc((r.name + ' ' + r.hash).toLowerCase()) + '"><td>' + esc(r.name) + '<div class="mono" style="color:#64748b">' + esc(r.hash.slice(0, 32)) + '…<span class="pro">' + esc(r.hash.slice(32)) + '</span></div></td><td class="n">#' + num(r.h) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<div class="empty">' + L('No registrations yet.', 'Aún no hay registros.') + '</div>') + '</div></div>';
    return h + '<div class="c"><h3>' + L('History · Registry', 'Historial · Registry') + '</h3>' + hist(d.hist.filter(function (e) { return e.dep === 'registry'; }), 8) + '</div>';
  };

  function skFuture() { return '<div class="c skf" style="margin-top:12px;border-color:#e879f966"><h3>' + IC.spectralkey.replace('<svg', '<svg width="16" height="16" style="color:#e879f9;margin-right:6px"') + L('Future protection method: SpectralKey', 'Futuro método de protección: SpectralKey') + '<span class="sp"></span>' + st('dev', ['research', 'investigación']) + '</h3>' +
      '<p class="note" style="margin:0 0 10px">' + L('Research for a later wallet version: protect a wallet with your own private music and its real frequencies, a memory-hard stretch inspired by ConvergenceX, guardians, a hardware key and independent paper recovery. It is not in any wallet release and must not be used with real funds.', 'Investigación para una versión futura de la cartera: proteger una cartera con tu propia música privada y sus frecuencias reales, un estiramiento con memoria inspirado en ConvergenceX, guardianes, una llave física y una recuperación independiente en papel. No está en ninguna versión de la cartera y no debe usarse con fondos reales.') + '</p>' +
      '<div class="acts"><a class="b" style="--c:#e879f9" href="#spectralkey">' + L('Open the department', 'Abrir el departamento') + '</a><a class="b" style="--c:#e879f9" href="spectralkey.html#studio">' + L('Create your SpectralKey · 4 steps →', 'Crea tu SpectralKey · 4 pasos →') + '</a></div></div>'; }
  R.wallet = function () {
    var h = head('wallet', 'Wallet', 'Cartera', 'Balances and history. Real sending and receiving happen in the SOST Wallet (Digital Vault), with keys that never leave your device.', 'Saldos e historial. Los envíos y cobros reales se hacen en la SOST Wallet (Digital Vault), con claves que nunca salen de tu dispositivo.', '<a class="b" href="../sost-wallet.html">' + L('Open the Wallet', 'Abrir la Cartera') + '</a>');
    if (store.mode !== 'demo') {
      var a = LIVE.addr;
      h += '<div class="g2"><form class="c" id="fWatch" onsubmit="return false"><h3>' + L('Watch an address (read-only)', 'Vigilar una dirección (solo lectura)') + '</h3><label class="f">' + L('SOST address', 'Dirección SOST') + '<input name="a" value="' + esc(store.watch) + '" placeholder="sost1…" spellcheck="false" autocomplete="off"></label>' +
        '<div class="acts"><button class="b pri" style="--c:#fbbf24" type="submit">' + L('Look up', 'Consultar') + '</button>' + (store.watch ? '<button class="b" type="button" data-do="unwatch">' + L('Forget', 'Olvidar') + '</button>' : '') + '</div>' +
        (LIVE.addrErr ? '<p class="note" style="color:#fda4af">' + LIVE.addrErr + '</p>' : '') + '<p class="note">' + L('Only the public address is used, through the same public read-only lookup as the Explorer. Never type a private key, seed or password here — the Dashboard never asks for them.', 'Solo se usa la dirección pública, con la misma consulta pública de solo lectura del Explorer. Nunca escribas aquí una clave privada, semilla o contraseña: el Dashboard nunca las pide.') + '</p></form>' +
        '<div class="c"><h3>' + L('Balance', 'Saldo') + '</h3>' + (a ? (a.loading ? '<div class="empty">…</div>' : '<div class="v">' + sost(a.bal, 8) + '</div><div class="s">' + num(a.n) + ' UTXO · ' + num(a.cb) + ' coinbase · ' + L('last activity', 'última actividad') + ' #' + num(a.last) + '</div><div class="acts" style="margin-top:12px"><a class="b" href="' + U.nav.explorerHref(a.a) + '">' + L('History in the Explorer', 'Historial en el Explorer') + '</a></div>' + liveSrc().replace(T('collector snapshot', 'instantánea del colector'), 'getaddressinfo')) : '<div class="empty">' + L('Add an address to see its live balance.', 'Añade una dirección para ver su saldo en vivo.') + '</div>') + '</div></div>';
      return h + skFuture();
    }
    var d = demoLoad();
    h += '<div class="g">' + card(L('Available', 'Disponible'), sost(d.bal), '', demoSrc()) + card(L('Locked in compute jobs', 'Bloqueado en trabajos'), sost(d.aucLocked), '', demoSrc()) + card(L('Provider bond', 'Fianza de proveedor'), sost(d.bond), '', demoSrc()) + card('wSOST', num(d.bridge.mine, 2) + '<small>wSOST</small>', L('on Ethereum (simulated)', 'en Ethereum (simulado)'), demoSrc()) + '</div>';
    h += '<div class="g2"><form class="c" id="fSend" onsubmit="return false"><h3>' + L('Send (simulated)', 'Enviar (simulado)') + '</h3><label class="f">' + L('To address', 'A la dirección') + '<input name="to" placeholder="sost1 + 40 hex" spellcheck="false" autocomplete="off"></label><label class="f">' + L('Amount (SOST)', 'Importe (SOST)') + '<input name="n" type="number" min="0.00000001" step="any" value="25" inputmode="decimal"></label><button class="b pri" style="--c:#fbbf24" type="submit">' + L('Send', 'Enviar') + '</button></form>' +
      '<div class="c"><h3>' + L('Receive', 'Recibir') + '</h3><p class="mono" style="padding:12px;border:1px dashed #f43f5e88;border-radius:10px;color:#fecdd3">' + DEMO_ADDR + '</p><p class="note">' + L('A DEMO placeholder, deliberately not a valid SOST address, so nobody can send real coins to it.', 'Un marcador DEMO, a propósito no es una dirección SOST válida, para que nadie pueda enviarle monedas reales.') + '</p></div></div>';
    var hl = d.assets.filter(function (a) { return a.state === 'confirmed' && a.held > 0; });
    h += '<div class="c" style="margin-bottom:12px"><h3>' + L('Holdings', 'Posiciones') + '</h3><div class="tw"><table class="t"><tbody><tr><td><b>SOST</b></td><td class="n">' + num(d.bal, 4) + '</td><td style="color:#94a3b8">' + L('available', 'disponible') + '</td></tr><tr><td><b>wSOST</b></td><td class="n">' + num(d.bridge.mine, 4) + '</td><td style="color:#94a3b8">' + L('on Ethereum (simulated)', 'en Ethereum (simulado)') + '</td></tr>' + hl.map(function (a) { return '<tr><td><b>' + esc(a.sym) + '</b></td><td class="n">' + num(a.held) + '</td><td style="color:#94a3b8">' + esc(a.name) + '</td></tr>'; }).join('') + '</tbody></table></div></div>';
    return h + '<div class="c"><h3>' + L('History (every department · last 400 operations)', 'Historial (todos los departamentos · últimas 400 operaciones)') + '</h3>' + histBox(d.hist, 400, 'wal') + '</div>' + skFuture();
  };

  R.mining = function () {
    var h = head('mining', 'Mining', 'Minería', 'ConvergenceX Proof-of-Work. Live chain figures; mining runs on your own machine with the official miner.', 'Prueba de trabajo ConvergenceX. Datos de la cadena en vivo; la minería se hace en tu máquina con el minero oficial.', '<a class="b" href="proto-d-launchpad.html">' + L('Start mining', 'Empezar a minar') + '</a>');
    liveFetch(); var b = B();
    if (store.mode === 'demo') h += '<div class="c" style="margin-bottom:12px;border-color:#f43f5e55">' + L('Mining is not simulated, and DEMO makes no network request. Figures below (if any) are the last real snapshot loaded in LIVE; switch to LIVE to refresh them.', 'La minería no se simula y DEMO no hace ninguna petición de red. Los datos de abajo (si los hay) son la última instantánea real cargada en LIVE; cambia a LIVE para actualizarlos.') + '</div>';
    if (!b) return h + '<div class="c">' + liveSrc() + '</div>';
    var i = b.info, e = b.eligible || {}, l = b.lottery || {};
    h += '<div class="g">' + card(L('Difficulty', 'Dificultad'), num(i.difficulty), 'cASERT ' + esc(i.casert_profile || ''), liveSrc()) + card(L('Average block time', 'Tiempo medio de bloque'), num(i.avg_block_time_s) + '<small>s</small>', L('target 600 s', 'objetivo 600 s'), liveSrc()) +
      card(L('Active producers (288 blocks)', 'Productores activos (288 bloques)'), num(e.active_288), num(e.producers_since_genesis) + ' ' + T('since genesis', 'desde génesis'), liveSrc()) + card(L('Miner reward next block', 'Recompensa del minero, próximo bloque'), (l.miner_amount != null ? sost(l.miner_amount / 1e8, 4) : '—'), 'V16: 50 % ' + T('miner', 'minero') + ' / 50 % DTD', liveSrc()) + '</div>';
    if (e.active_288 != null && e.active_288 < 5) h += '<div class="c" style="border-color:#f59e0b88">' + L('Only ' + e.active_288 + ' producers in the last 288 blocks: block production is concentrated. More independent miners make SOST and Useful Compute safer.', 'Solo ' + e.active_288 + ' productores en los últimos 288 bloques: la producción está concentrada. Más mineros independientes hacen SOST y Useful Compute más seguros.') + '</div>';
    return h + '<div class="acts" style="margin-top:12px"><a class="b" href="../sost-mining-calculator.html">' + L('Mining calculator', 'Calculadora de minería') + '</a><a class="b" href="../sost-miner-troubleshooter.html">' + L('Troubleshooter', 'Solución de problemas') + '</a><a class="b" href="../sost-explorer.html">Mining Observatory</a></div>';
  };

  R.explorer = function () {
    var h = head('explorer', 'Explorer', 'Explorer', 'Look up a block height, a transaction or block hash, or an address. Results open in the SOST Explorer.', 'Busca una altura de bloque, un hash de transacción o bloque, o una dirección. Los resultados se abren en el SOST Explorer.');
    if (store.mode === 'demo') { var dd = demoLoad(), blocks = {}, order = [];
      dd.hist.forEach(function (e) { if (!blocks[e.h]) { blocks[e.h] = []; order.push(e.h); } blocks[e.h].push(e); });
      h += '<div class="c" style="margin-bottom:12px;border-color:#f43f5e55">' + L('DEMO explorer: the simulated blocks created by your own DEMO operations. The real chain is in LIVE mode.', 'Explorer DEMO: los bloques simulados creados por tus operaciones DEMO. La cadena real está en modo LIVE.') + '</div>';
      h += '<div class="c"><h3>' + L('Simulated blocks', 'Bloques simulados') + '<span class="sp"></span><span class="k">' + num(order.length) + ' ' + T('blocks', 'bloques') + ' · ' + num(dd.hist.length) + ' ' + T('operations', 'operaciones') + '</span></h3>' + histBox(dd.hist, 400, 'exp').replace('<ul class="act">', '<ul class="act blk">') + demoSrc() + '</div>';
      return h; }
    liveFetch(); var b = B();
    h += '<form class="c" id="fExp" onsubmit="return false" style="margin-bottom:12px"><label class="f">' + L('Height, hash or sost1 address', 'Altura, hash o dirección sost1') + '<input name="q" spellcheck="false" autocomplete="off" placeholder="#37400 · 64 hex · sost1…"></label><button class="b pri" style="--c:#22d3ee" type="submit">' + L('Search in the Explorer', 'Buscar en el Explorer') + '</button><p class="note" id="eOut"></p></form>';
    if (b && b.deltaBlocks && b.deltaBlocks.rows) { var rows = b.deltaBlocks.rows.slice(-10).reverse();
      h += '<div class="c"><h3>' + L('Latest blocks', 'Últimos bloques') + '</h3><div class="tw"><table class="t"><thead><tr><th>' + L('Height', 'Altura') + '</th><th>' + L('Time', 'Hora') + '</th><th>' + L('Miner', 'Minero') + '</th><th class="pro">cASERT</th></tr></thead><tbody>' + rows.map(function (r) { return '<tr><td><a style="color:#22d3ee" href="' + U.nav.explorerHref(String(r[0])) + '">#' + num(r[0]) + '</a></td><td>' + new Date(r[1] * 1000).toLocaleString() + '</td><td class="mono">' + esc(String(r[3]).slice(0, 18)) + '…</td><td class="pro mono">' + esc(r[4]) + '</td></tr>'; }).join('') + '</tbody></table></div>' + liveSrc() + '</div>'; }
    else h += '<div class="c">' + liveSrc() + '</div>';
    return h;
  };

  R.aegis = function () {
    var h = head('aegis', 'Security · SOST AEGIS', 'Seguridad · SOST AEGIS', 'Dynamic Adaptive Security: Preventive · Adaptive · Continuous · Verifiable. No access to keys or funds, no consensus changes; an alert can never halt the chain.', 'Seguridad dinámica adaptativa: preventiva · adaptativa · continua · verificable. Sin acceso a claves ni fondos, sin cambios de consenso; una alerta nunca puede detener la cadena.');
    var M = [['INTEL', 'threat intelligence', 'inteligencia de amenazas'], ['SENTRY', 'network and node watch', 'vigilancia de red y nodos'], ['LAB', 'attack reproduction', 'reproducción de ataques'], ['WATCH', 'continuous monitoring', 'monitorización continua'], ['VERIFY', 'independent verification', 'verificación independiente'], ['GUARD', 'protective responses within fixed limits', 'respuestas de protección dentro de límites fijos']];
    h += '<div class="g">' + M.map(function (m) { return '<div class="c"><div class="k">' + m[0] + '</div><div class="s" style="margin:8px 0">' + L(m[1], m[2]) + '</div>' + st('dev', ['prototype', 'prototipo']) + '</div>'; }).join('') + '</div>';
    liveFetch(); var b = B();
    if (b) { var p = b.peers || [], enc = p.filter(function (x) { return x.enc_mode === 'encrypted'; }).length, ban = p.filter(function (x) { return x.ban_score > 0; }).length, ms = b.minerstats && b.minerstats.lifetime || {};
      h += '<div class="g">' + card(L('Peers encrypted', 'Pares cifrados'), (b.peers ? num(enc) + ' / ' + num(p.length) : '—'), L('P2P transport', 'transporte P2P'), liveSrc()) + card(L('Peers with ban score', 'Pares con puntuación de baneo'), (b.peers ? num(ban) : '—'), '', liveSrc()) + card(L('Rejected block submissions', 'Envíos de bloque rechazados'), num(ms.submitblock_rejected), L('since node start · misbehaviour events ', 'desde el arranque · eventos de mal comportamiento ') + num(ms.misbehavior_events), liveSrc()) + '</div>'; }
    return h + '<p class="note">' + L('The six modules are a prototype in validation, not yet fully operational. Figures above are the real public node (read-only).', 'Los seis módulos son un prototipo en validación, aún no plenamente operativo. Los datos de arriba son del nodo público real (solo lectura).') + '</p>';
  };

  R.spectralkey = function () {
    var h = head('spectralkey', 'SpectralKey — Powered by ConvergenceX', 'SpectralKey — Powered by ConvergenceX', 'Advanced Cryptographic Authentication Suite (research). Your Music. Your Frequencies. Your Key. No real keys or funds.', 'Suite avanzada de autenticación criptográfica (investigación). Tu música. Tus frecuencias. Tu llave. Sin claves ni fondos reales.');
    h += '<div class="c skhero" style="margin-bottom:12px;border-color:#e879f988;background:radial-gradient(600px 220px at 85% 0%,#4a0d5a88,transparent 70%),linear-gradient(160deg,#12061a,#05060a)"><h3 style="font-size:20px">' + L('Your Music. Your Frequencies. Your Key.', 'Tu música. Tus frecuencias. Tu llave.') + '</h3>' +
      '<p class="note" style="margin:6px 0 12px">' + L('Beyond conventional passwords: a private composition, points chosen on its real spectrogram, a memory-hard stretch inspired by ConvergenceX, 2-of-3 guardians, a hardware key and independent paper recovery. No layer opens the wallet alone.', 'Más allá de las contraseñas convencionales: una composición privada, puntos elegidos sobre su espectrograma real, un estiramiento con memoria inspirado en ConvergenceX, guardianes 2 de 3, una llave física y una recuperación independiente en papel. Ninguna capa abre la cartera por sí sola.') + '</p>' +
      '<div class="acts"><a class="b pri" style="--c:#e879f9" href="spectralkey.html#studio">' + L('Create your SpectralKey · 4 steps', 'Crea tu SpectralKey · 4 pasos') + '</a><a class="b" style="--c:#e879f9" href="spectralkey.html#demo">' + L('Advanced 11-step laboratory', 'Laboratorio avanzado de 11 pasos') + '</a><a class="b" style="--c:#e879f9" href="spectralkey.html">' + L('Full SpectralKey page', 'Página completa de SpectralKey') + '</a></div></div>';
    var G = [['real', L('Implemented', 'Implementado'), [['Isolated in-browser DEMO (WebCrypto, real FFT)', 'DEMO aislada en el navegador (WebCrypto, FFT real)'], ['ConvergenceX as SOST mainnet proof of work', 'ConvergenceX como prueba de trabajo de la mainnet de SOST']], 'operational'],
             ['lab', L('Experimental · lab', 'Experimental · laboratorio'), [['Musical backup across common audio formats', 'Copia musical a través de formatos de audio habituales'], ['Guardians on a published threshold standard', 'Guardianes sobre un estándar de umbral publicado'], ['Hardware key via WebAuthn (virtual authenticator)', 'Llave física vía WebAuthn (autenticador virtual)'], ['ConvergenceX-derived stretching benchmarks', 'Mediciones del estiramiento derivado de ConvergenceX']], 'dev'],
             ['res', L('Research · future', 'Investigación · futuro'), [['SOST Wallet integration (after security review)', 'Integración en SOST Wallet (tras la revisión de seguridad)'], ['Resistance to AI-assisted guessing', 'Resistencia a la adivinación asistida por IA'], ['Vault delays and guardian rotation (not V17)', 'Retardos de bóveda y rotación de guardianes (no V17)']], 'disabled']];
    h += '<div class="g">' + G.map(function (g) { return '<div class="c"><div class="k">' + g[1] + '</div><ul style="margin:8px 0;padding-left:18px;font-size:13.5px;line-height:1.45;color:#cbd5e1">' + g[2].map(function (x) { return '<li>' + L(x[0], x[1]) + '</li>'; }).join('') + '</ul>' + st(g[3]) + '</div>'; }).join('') + '</div>';
    var S = SKSIM;
    h += '<div class="c skx"><h3>' + L('Stolen-file simulator', 'Simulador de fichero robado') + '</h3><p class="note">' + L('Somebody copied your music file. Which layers stand?', 'Alguien copió tu fichero de música. ¿Qué capas aguantan?') + '</p><div class="seg" role="group">' +
      [['hw', T('Hardware key', 'Llave física')], ['guard', T('Guardians 2/3', 'Guardianes 2/3')], ['g2', T('2 guardians compromised', '2 guardianes comprometidos')]].map(function (o) {
        return '<button type="button" data-do="sktog" data-v="' + o[0] + '" aria-pressed="' + !!S[o[0]] + '">' + o[1] + '</button>'; }).join('') + '</div>';
    var ok = (S.hw || S.guard) && !(S.guard && S.g2 && !S.hw) && !(!S.guard && !S.hw);
    var msg = !S.hw && !S.guard ? L('Music alone: the copied file is the backup — the wallet would be lost.', 'Solo música: el fichero copiado es la copia — la cartera se perdería.')
      : (S.guard && S.g2 && !S.hw) ? L('File + two guardians, no hardware key: the threshold is met. Enrol a hardware key.', 'Fichero + dos guardianes, sin llave física: se alcanza el umbral. Registra una llave física.')
      : L('The file alone opens nothing' + (S.guard ? '; every guess must pass the guardians' : '') + (S.hw ? ' and your hardware key' : '') + '.', 'El fichero solo no abre nada' + (S.guard ? '; cada intento debe pasar por los guardianes' : '') + (S.hw ? ' y por tu llave física' : '') + '.');
    h += '<p style="margin:12px 0 0;font-weight:600;color:' + (ok ? '#6ee7b7' : '#fca5a5') + '">' + msg + '</p></div>';
    return h + '<p class="note">' + L('Illustrative model of the design goals, not a security proof. The detailed construction stays private until the security review ends. ', 'Modelo ilustrativo de los objetivos del diseño, no una prueba de seguridad. La construcción detallada sigue privada hasta que termine la revisión de seguridad. ') + '<a href="spectralkey.html#demo">' + L('Isolated DEMO →', 'DEMO aislada →') + '</a></p>';
  };
  var SKSIM = { hw: true, guard: true, g2: false };

  R.settings = function () {
    var h = head('settings', 'Settings', 'Ajustes', 'Mode, detail level and language. Stored only in this browser.', 'Modo, nivel de detalle e idioma. Solo se guarda en este navegador.');
    h += '<div class="g"><div class="c"><h3>' + L('Data mode', 'Modo de datos') + '</h3>' + seg('mode', [['live', 'LIVE'], ['demo', 'DEMO']], store.mode) + '<p class="note">' + L('LIVE: real public data, read-only. DEMO: a simulated economy; it can never touch real keys, funds or mainnet.', 'LIVE: datos públicos reales, solo lectura. DEMO: una economía simulada; nunca puede tocar claves, fondos reales ni mainnet.') + '</p></div>' +
      '<div class="c"><h3>' + L('Detail level', 'Nivel de detalle') + '</h3>' + seg('level', [['basic', T('Basic', 'Básico')], ['pro', T('Professional', 'Profesional')]], store.level) + '<p class="note">' + L('Professional adds block heights, ids, scenarios and technical columns.', 'Profesional añade alturas de bloque, ids, escenarios y columnas técnicas.') + '</p></div>' +
      '<div class="c"><h3>' + L('Language', 'Idioma') + '</h3>' + seg('lang', [['en', 'English'], ['es', 'Español']], document.body.getAttribute('data-lang')) + '</div>' +
      '<div class="c"><h3>' + L('DEMO economy', 'Economía DEMO') + '</h3><p style="margin:0 0 12px;color:#cbd5e1">' + L('Start again with 10,000 virtual SOST and an empty history.', 'Volver a empezar con 10.000 SOST virtuales y el historial vacío.') + '</p><button class="b bad" type="button" data-do="dreset">' + L('Reset DEMO', 'Reiniciar DEMO') + '</button></div></div>';
    return h + '<div class="c"><h3>' + L('Data sources', 'Fuentes de datos') + '</h3><table class="t"><tbody><tr><td>LIVE</td><td class="mono">../api/control_room.json</td><td>' + L('collector snapshot, same origin, every 30 s', 'instantánea del colector, mismo origen, cada 30 s') + '</td></tr><tr><td>LIVE</td><td class="mono">/rpc getaddressinfo</td><td>' + L('only when you look up an address', 'solo cuando consultas una dirección') + '</td></tr><tr><td>DEMO</td><td class="mono">localStorage</td><td>' + L('this browser only; no network call', 'solo este navegador; sin llamadas de red') + '</td></tr></tbody></table></div>';
  };
  function seg(name, opts, cur) { return '<div class="seg" role="group">' + opts.map(function (o) { return '<button type="button" data-set="' + name + '" data-v="' + o[0] + '" aria-pressed="' + (o[0] === cur) + '">' + o[1] + '</button>'; }).join('') + '</div>'; }

  // ------------------------------------------------------------------ shell
  var cur = 'overview';
  function route() { var k = (location.hash || '').slice(1), sub = k.split('/'); if (sub[0] === 'ua' && sub[1]) { if (UATABS.indexOf(sub[1]) >= 0) store.uaTab = sub[1]; k = 'ua'; } cur = DEPS.some(function (d) { return d[0] === k; }) ? k : 'overview'; render(); }
  function render() {
    var sh = $('dsh'); if (!sh) return;
    var ae = document.activeElement, fk = null; if (ae && $('dmain') && $('dmain').contains(ae) && ae !== $('dmain')) fk = ae.id ? '#' + ae.id : ae.dataset && ae.dataset.do ? '[data-do="' + ae.dataset.do + '"]' + (ae.dataset.v ? '[data-v="' + ae.dataset.v + '"]' : '') : null;
    var demo = store.mode === 'demo';
    sh.classList.toggle('demo', demo); document.body.classList.toggle('pro-on', store.level === 'pro');
    $('dbody').classList.toggle('collapsed', store.collapsed);
    $('mSeg').innerHTML = '<button type="button" class="lv" data-set="mode" data-v="live" aria-pressed="' + !demo + '"><span class="dot" aria-hidden="true"></span>LIVE</button><button type="button" class="dm" data-set="mode" data-v="demo" aria-pressed="' + demo + '"><span class="dot" aria-hidden="true"></span>DEMO</button>';
    $('lSeg').innerHTML = '<button type="button" data-set="level" data-v="basic" aria-pressed="' + (store.level === 'basic') + '">' + T('BASIC', 'BÁSICO') + '</button><button type="button" data-set="level" data-v="pro" aria-pressed="' + (store.level === 'pro') + '">PRO</button>';
    var unread = demo ? demoLoad().notes.filter(function (n) { return !n.read; }).length : 0;
    $('dside').innerHTML = '<div class="cap">' + T('Departments', 'Departamentos') + '</div>' + DEPS.map(function (d) { return '<a href="#' + d[0] + '" style="--c:' + d[3] + '"' + (d[0] === cur ? ' aria-current="page"' : '') + ' title="' + esc(T(d[1], d[2])) + '">' + IC[d[0]] + '<span class="lb">' + esc(T(d[1], d[2])) + '</span>' + (d[0] === 'overview' && unread ? '<span class="nb" aria-label="' + unread + ' ' + T('unread', 'sin leer') + '">' + unread + '</span>' : '') + '</a>'; }).join('') +
      '<button type="button" class="col" data-do="collapse" aria-expanded="' + !store.collapsed + '">' + (store.collapsed ? '»' : '« ' + T('Collapse', 'Plegar')) + '</button>';
    var ca = $('dside').querySelector('[aria-current]'); if (ca && innerWidth < 861 && ca.scrollIntoView) ca.scrollIntoView({ block: 'nearest', inline: 'center' });
    var m = $('dmain'); m.innerHTML = R[cur](); m.setAttribute('aria-labelledby', '');
    var dep = DEPS.filter(function (d) { return d[0] === cur; })[0]; document.title = T(dep[1], dep[2]) + ' · SOST Dashboard';
    if (cur === 'auc' && demo) updQuote();
    if (demo && (cur === 'wallet' || cur === 'explorer' || cur === 'overview' || cur === 'spectralkey') && !D.seen[cur]) { demoSync(); if (!D.seen[cur]) { D.seen[cur] = true; demoSave(); } }
    m.querySelectorAll('.hf').forEach(histFilter); vizStart();
    if (m.dataset.dep !== cur) { m.dataset.dep = cur; m.classList.remove('enter'); void m.offsetWidth; m.classList.add('enter'); }
    if (fk) { try { var fe = m.querySelector(fk); if (fe) fe.focus({ preventScroll: true }); } catch (e) {} }
    if (TR) setTimeout(function () { tourPaint(true); }, 30);
  }
  function updQuote() { var f = $('fJob'); if (!f) return; var q = quote(f.kind.value, +f.leaves.value || 0, +f.prov.value || 1, +f.audit.value || 0, +f.tip.value || 0);
    var ex = $('qEx'); if (ex) ex.textContent = T('In plain words: ' + num(+f.leaves.value || 0) + ' tasks × ' + (+f.prov.value || 1) + ' computers. You pay ' + num(q.total, 2) + ' SOST now; if a computer cheats or vanishes, its share comes back to you.', 'En palabras sencillas: ' + num(+f.leaves.value || 0) + ' tareas × ' + (+f.prov.value || 1) + ' ordenadores. Pagas ' + num(q.total, 2) + ' SOST ahora; si un ordenador hace trampa o desaparece, se te devuelve su parte.');
    $('qOut').textContent = T('work ', 'trabajo ') + num(q.work, 4) + ' + ' + T('audit ', 'auditoría ') + num(q.audit, 4) + ' + tip ' + num(q.tip, 4) + ' + ' + T('fee ', 'comisión ') + FEE + ' = ' + num(q.total, 4) + ' SOST'; }
  function form(f) { var o = {}; [].forEach.call(f.elements, function (e) { if (e.name && !((e.type === 'radio' || e.type === 'checkbox') && !e.checked)) o[e.name] = e.value; }); return o; }

  function wire() {
    document.addEventListener('click', function (e) {
      var s = e.target.closest('[data-set]');
      if (s) { var k = s.dataset.set, v = s.dataset.v;
        if (k === 'lang') { V.setLang(v, true); return render(); }
        var p = {}; p[k] = v; setStore(p);
        if (k === 'mode') toast(v === 'demo' ? T('DEMO: simulated economy, 10,000 virtual SOST. Nothing real can be touched.', 'DEMO: economía simulada, 10.000 SOST virtuales. No se puede tocar nada real.') : T('LIVE: real public data, read-only.', 'LIVE: datos públicos reales, solo lectura.'), v === 'demo' ? 'bad' : 'ok');
        return; }
      var b = e.target.closest('[data-do]'); if (!b) return; var a = b.dataset.do, v2 = +b.dataset.v;
      if (a === 'mode') { setStore({ mode: b.dataset.v }); return; }
      if (a === 'collapse') return setStore({ collapsed: !store.collapsed });
      if (a === 'unwatch') { LIVE.addr = null; return setStore({ watch: '' }); }
      if (a === 'guide') return guideOpen(b.dataset.v); if (a === 'gclose') return guideClose();
      if (a === 'gdemo') { var gd = GD; guideClose(); setStore({ mode: 'demo' }); if (gd) location.hash = '#' + gd; return; }
      if (a === 'tstart') { if (b.dataset.v === 'auc') store.aucRole = 'buy'; return tourStart(b.dataset.v); }
      if (a === 'tnext') { if (TR && TR.i < GUIDE[TR.dep].tour.length - 1) { TR.i++; tourPaint(); } else tourEnd(); return; }
      if (a === 'tback') { if (TR && TR.i > 0) { TR.i--; tourPaint(); } return; } if (a === 'trestart') { if (TR) { TR.i = 0; tourPaint(); } return; } if (a === 'tend') return tourEnd();
      if (a === 'role') { setStore({ aucRole: b.dataset.v }); return; }
      if (a === 'sktog') { SKSIM[b.dataset.v] = !SKSIM[b.dataset.v]; return render(); }
      if (store.mode !== 'demo') return;   // every remaining action is a DEMO action
      demoLoad();
      if (a === 'dreset') return demoReset();
      if (a === 'readall') { D.notes.forEach(function (n) { n.read = true; }); return commit(); }
      if (a === 'jstep') return jobStep(v2, false); if (a === 'jend') return jobStep(v2, true);
      if (a === 'pjob') return provJob(false); if (a === 'pcheat') return provJob(true); if (a === 'pexit') return provExit();
      if (a === 'batch17') return assetBatch17(); if (a === 'mine1') { newBlock(); return commit(T('New simulated block.', 'Nuevo bloque simulado.')); }
      if (a === 'atr' || a === 'aiss' || a === 'abur') { var inp = document.querySelector('[data-amt="' + v2 + '"]'); return assetOp(v2, { atr: 'transfer', aiss: 'issue', abur: 'burn' }[a], inp && inp.value); }
      if (a === 'bdep') return brDeposit($('bDep').value); if (a === 'bexit') return brExit($('bEx').value);
      var sv = b.dataset.v, qv = function (attr) { var i = document.querySelector('[' + attr + '="' + sv + '"]'); return i ? i.value : ''; };
      if (a === 'uatab') { if (UATABS.indexOf(sv) < 0) return; store.uaTab = sv; save(); history.replaceState(null, '', '#ua/' + sv); return render(); }
      if (a === 'mbuy' || a === 'mbuyf') return mktBuy(sv, qv('data-mq'), a === 'mbuyf');
      if (a === 'abid') return aucBid(sv, qv('data-bq')); if (a === 'aclose') return aucClose(sv);
      if (a === 'dbuy') return drawBuy(sv, qv('data-dq')); if (a === 'dclose') return drawClose(sv); if (a === 'dnew') return drawNew();
      if (a === 'pfund') return projFund(sv, qv('data-pq')); if (a === 'pclose') return projClose(sv);
      if (a === 'pver') return passVerify(v2); if (a === 'panc') return passAnchor(v2);
      if (a === 'bflip') { store.brDir = (store.brDir || 'to') === 'to' ? 'from' : 'to'; save(); BRP = null; return render(); }
      if (a === 'bmax') { var av = brAvail(store.brDir || 'to') - ((store.brDir || 'to') === 'to' ? FEE : 0); BRA = String(Math.max(0, Math.floor(av * 100) / 100)); return render(); }
      if (a === 'bprev') return brPreview(); if (a === 'bconf') return brConfirm(); if (a === 'bcanc') { BRP = null; return render(); } if (a === 'bdone') { BRX = null; return render(); }
      if (a === 'rfp') { var ff = $('rFile').files[0]; if (!ff) return toast(T('Choose a file first.', 'Elige primero un archivo.'), 'bad'); if (!crypto.subtle) return; var ro = $('rOut'); return hashFile(ff).then(function (hx) { if (!ro || !document.contains(ro)) return; ro.textContent = 'SHA-256 ' + hx + '\n' + T('Fingerprint only — nothing was registered.', 'Solo la huella: no se registró nada.'); }); }
      if (a === 'bforge') return brForge(); if (a === 'bprove') return brProve(); if (a === 'breset') return brReset();
      if (a === 'rreg' || a === 'rver') { var fl = $('rFile').files[0]; if (!fl) return toast(T('Choose a file first.', 'Elige primero un archivo.'), 'bad');
        if (!crypto.subtle) return toast(T('This browser cannot hash files (needs HTTPS).', 'Este navegador no puede calcular el hash (requiere HTTPS).'), 'bad');
        var sid0 = D && D.sid, ro2 = $('rOut'); hashFile(fl).then(function (hx) { if (store.mode !== 'demo' || !D || D.sid !== sid0) return; if (a === 'rreg') return regAdd(fl.name, hx); var m = D.reg.filter(function (r) { return r.hash === hx; })[0]; if (m) { did('verify'); demoSave(); }
          if (!ro2 || !document.contains(ro2)) return; ro2.textContent = 'SHA-256 ' + hx + '\n' + (m ? '✓ ' + T('registered at block #', 'registrado en el bloque #') + num(m.h) + ' (DEMO)' : '✗ ' + T('not registered in this DEMO', 'no registrado en esta DEMO')); }); }
    });
    function fresh() { demoSync(); }   // the saved economy (also a reset made in another tab) always wins
    document.addEventListener('submit', fresh, true); document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-do]')) fresh(); }, true);
    document.addEventListener('submit', function (e) {
      var f = e.target, o = form(f); e.preventDefault();
      if (f.id === 'fWatch') { var a = (o.a || '').trim().toLowerCase(); if (/^sost1[0-9a-f]{40}$/.test(a)) { store.watch = a; save(); } return liveAddr(a); }
      if (f.id === 'fExp') { var q = (o.q || '').trim(); if (!q) return; var c = U.nav.classify(q); if (!c) { $('eOut').textContent = T('Not a height, hash or address.', 'No es una altura, hash ni dirección.'); return; } location.href = U.nav.explorerHref(c.q); return; }
      if (store.mode !== 'demo') return; demoLoad();
      if (f.id === 'fJob') return jobOpen({ kind: o.kind, leaves: Math.max(16, Math.min(1048576, Math.floor(+o.leaves || 16))), prov: Math.max(1, Math.min(7, Math.floor(+o.prov || 1))), audit: Math.max(1, Math.min(50, Math.floor(+o.audit || 1))), tip: Math.max(0, +o.tip || 0), mode: o.mode, scen: o.scen });
      if (f.id === 'fProv') return provRegister(o.mode, Math.max(10, Math.floor(+o.bond || 10)));
      if (f.id === 'fAsset') return assetCreate({ sym: (o.sym || '').trim(), name: (o.name || '').trim(), dec: Math.floor(+o.dec), pol: +o.pol, max: Math.floor(+o.max), mint: Math.floor(+o.mint) });
      if (f.id === 'fSend') return wSend((o.to || '').trim().toLowerCase(), o.n);
      if (f.id === 'fSell') return mktSell(o.aid, o.n, o.px, o.scen === 'fail');
      if (f.id === 'fAuc') return aucMine(o.aid, o.n, o.r);
      if (f.id === 'fDraw') return drawNew({ name: o.name, price: o.price, blocks: o.blocks });
      if (f.id === 'fPass') return passCreate({ type: o.type, right: o.right, name: (o.name || '').trim(), juris: (o.juris || '').trim(), value: (o.value || '').trim(), ev: (o.ev || '').trim() });
    });
    document.addEventListener('input', function (e) { if (e.target.form && e.target.form.id === 'fJob') updQuote(); var hb = e.target.closest && e.target.closest('.hf'); if (hb) histFilter(hb);
      if (e.target.id === 'bAmt') { BRA = e.target.value; var n = +BRA || 0, to = (store.brDir || 'to') === 'to'; $('bOut').textContent = num(n > 0 ? n : 0, 2); $('bTot').textContent = to ? num(n, 2) + ' SOST + ' + fee(FEE) + ' SOST + gas' : num(n, 2) + ' wSOST + gas'; }
      if (e.target.id === 'rSearch') { var q = e.target.value.toLowerCase(); document.querySelectorAll('#rTab tr').forEach(function (tr) { tr.hidden = q && tr.dataset.q.indexOf(q) < 0; }); } });
    document.addEventListener('toggle', function (e) { var t = e.target; if (!t.matches) return; if (t.matches('details.lab')) LABO = t.open; else if (t.matches('details.why')) WHYO[t.dataset.dep] = t.open; }, true);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { if (GD) guideClose(); else if (TR) tourEnd(); return; }
      if (e.key !== 'Tab') return;
      var box = GD ? document.querySelector('#qgBox .qg') : TR ? document.querySelector('#qtOv .qt-card') : null; if (!box) return;
      var f = [].filter.call(box.querySelectorAll('button,a[href],summary,input,select,textarea,[tabindex]:not([tabindex="-1"])'), function (x) { return !x.disabled && x.offsetParent !== null; });
      if (!f.length) return; var first = f[0], last = f[f.length - 1];
      if (GD && !box.contains(document.activeElement)) { e.preventDefault(); first.focus(); return; }
      if (GD && e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (GD && !e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    addEventListener('scroll', function () { if (TR) tourPaint(true); }, { passive: true }); addEventListener('resize', function () { if (TR) tourPaint(true); });
    document.addEventListener('change', function (e) { var hb = e.target.closest && e.target.closest('.hf'); if (hb) histFilter(hb); });
    root.addEventListener('hashchange', function () { demoSync(); route(); var m = $('dmain'); if (m) m.focus({ preventScroll: true }); if (innerWidth < 861) $('dsh').scrollIntoView({ block: 'start' }); });
    document.addEventListener('sost:lang', render);
    addEventListener('storage', function (e) { if (e.key === DKEY) { D = null; demoLoad(); if (store.mode === 'demo') { render(); toast(T('DEMO updated from another tab.', 'DEMO actualizada desde otra pestaña.'), 'ok'); } } });
    addEventListener('pageshow', function (e) { if (e.persisted && demoSync()) render(); });   // restored from the back/forward cache: storage events were missed
    addEventListener('focus', function () { if (demoSync()) render(); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden) { if (demoSync()) render(); vizStart(); if (store.mode === 'live') liveFetch(); } });
    setInterval(function () { if (!document.hidden && store.mode === 'live') liveFetch(); }, 30000);
  }

  U.dash = { boot: function () { V.boot('ecosystem'); wire(); if (store.mode === 'live') { liveFetch(true); if (store.watch) liveAddr(store.watch); } route(); }, _demo: function () { return demoLoad(); }, _store: store };
})(window);
