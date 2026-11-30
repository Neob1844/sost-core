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
  try { var sv = JSON.parse(ls(SKEY) || 'null'); if (sv) { if (sv.mode === 'demo' || sv.mode === 'live') store.mode = sv.mode; if (sv.level === 'pro') store.level = 'pro'; store.collapsed = !!sv.collapsed; if (/^sost1[0-9a-f]{40}$/.test(sv.watch || '')) store.watch = sv.watch; } } catch (e) {}
  function save() { ls(SKEY, JSON.stringify(store)); }
  function setStore(p) { for (var k in p) store[k] = p[k]; save(); render(); }

  // ------------------------------------------------------------------ DEMO adapter (no network, no keys)
  var DEMO_ADDR = 'sost1demo' + '0'.repeat(31) + 'd3m0';   // deliberately NOT a valid SOST address (contains non-hex)
  var FEE = 0.01;                                         // simulated ordinary network fee (illustrative)
  var GEN_FEE = FEE;                                      // owner 29/30-Nov (option B): a new asset pays only the ordinary network fee
  var CAP = 16;                                           // V17 candidate rule: new assets per block
  function demoNew() {
    return { v: 1, height: 45000, bal: 10000, bond: 0, aucLocked: 0, ops: 0, seq: 0, assetsInBlock: 0,
      jobs: [], provider: null, assets: [], queue: [],
      bridge: { locked: 0, supply: 0, mine: 0, halted: false, forged: 0 },
      reg: [], hist: [], notes: [], series: [[0, 10000]] };
  }
  var D = null;
  function demoLoad() { if (D) return D; try { D = JSON.parse(ls(DKEY) || 'null'); } catch (e) { D = null; } if (!D || D.v !== 1) D = demoNew(); return D; }
  function demoSave() { ls(DKEY, JSON.stringify(D)); }
  function demoReset() { lsDel(DKEY); D = demoNew(); demoSave(); toast(T('DEMO reset: 10,000 virtual SOST.', 'DEMO reiniciada: 10.000 SOST virtuales.'), 'ok'); render(); }
  function r2(x) { return Math.round(x * 1e8) / 1e8; }
  function newBlock(n) { D.height += n || 1; D.assetsInBlock = 0;
    // assets that did not fit in the previous block enter now (16 per block)
    while (D.queue.length && D.assetsInBlock < CAP) { var a = D.queue.shift(); a.h = D.height; a.state = 'confirmed'; D.assetsInBlock++; log('ua', 'ok', T('Asset ' + a.sym + ' confirmed in block #' + num(D.height) + ' (was waiting: the previous block was full).', 'Activo ' + a.sym + ' confirmado en el bloque #' + num(D.height) + ' (esperaba: el bloque anterior estaba lleno).'), 0); } }
  // log(dep, kind ok|bad|warn|info, text, amount) — one history for every department; moves the shared balance
  function log(dep, k, text, amt) {
    D.seq++; D.ops++; if (amt) D.bal = r2(D.bal + amt);
    D.hist.unshift({ id: D.seq, h: D.height, t: Date.now(), dep: dep, k: k, x: text, a: amt || 0, b: D.bal });
    if (D.hist.length > 400) D.hist.length = 400;
    D.series.push([D.seq, D.bal]); if (D.series.length > 200) D.series.shift();
    if (k === 'bad' || k === 'warn') { D.notes.unshift({ id: D.seq, dep: dep, k: k, x: text, read: false }); if (D.notes.length > 50) D.notes.length = 50; }
  }
  function spend(amount, dep, text) {
    if (!(amount > 0)) return true;
    if (D.bal < amount) { log(dep, 'bad', T('Refused: insufficient virtual balance (', 'Rechazado: saldo virtual insuficiente (') + num(D.bal, 2) + ' < ' + num(amount, 2) + ' SOST).', 0); toast(T('Insufficient virtual balance.', 'Saldo virtual insuficiente.'), 'bad'); return false; }
    log(dep, 'info', text, -amount); return true;
  }
  function commit(msg, k) { demoSave(); if (msg) toast(msg, k || 'ok'); render(); }

  // ---- DEMO: Autonomous Useful Compute (customer jobs + provider), following the UCM-2 life cycle
  var JOB_STEPS = ['OPEN', 'DRAWN', 'COMMITTED', 'REVEALED', 'AUDITED', 'SETTLED'];
  var PRICE = { int8: 0.002, wasm: 0.004 };   // simulated SOST per leaf per provider
  function quote(kind, leaves, prov, audit, tip) { var work = PRICE[kind] * leaves * prov, aud = work * audit / 100 * 1.5; return { work: r2(work), audit: r2(aud), tip: r2(tip), total: r2(work + aud + tip + FEE) }; }
  function jobOpen(f) {
    var q = quote(f.kind, f.leaves, f.prov, f.audit, f.tip);
    if (!spend(q.total, 'auc', T('UCM-2 OPEN: job deposit locked (', 'UCM-2 OPEN: depósito del trabajo bloqueado (') + num(f.leaves) + ' ' + T('leaves', 'hojas') + ', ' + f.prov + ' ' + T('providers', 'proveedores') + ', ' + T('audit', 'auditoría') + ' ' + f.audit + ' %).')) return commit();
    D.aucLocked = r2(D.aucLocked + q.total - FEE);
    D.jobs.unshift({ id: D.seq, kind: f.kind, leaves: f.leaves, prov: f.prov, audit: f.audit, scen: f.scen, mode: f.mode, q: q, step: 0, h0: D.height, out: null });
    newBlock(); commit(T('Job opened (simulated).', 'Trabajo abierto (simulado).'));
  }
  function jobStep(id, toEnd) {
    var j = D.jobs.filter(function (x) { return x.id === id; })[0]; if (!j || j.step >= 5 || j.out) return;
    do {
      if (j.scen === 'cancel' && j.step === 0) {   // cancelled before the draw: full refund of the locked deposit
        j.out = 'CANCELLED'; D.aucLocked = r2(D.aucLocked - (j.q.total - FEE)); log('auc', 'warn', T('UCM-2 CANCEL before the draw: deposit refunded in full.', 'UCM-2 CANCEL antes del sorteo: depósito devuelto íntegro.'), r2(j.q.total - FEE)); break; }
      j.step++; newBlock();
      if (j.step === 1) log('auc', 'info', T('Draw: ' + j.prov + ' bonded providers selected by consensus seed.', 'Sorteo: ' + j.prov + ' proveedores con fianza elegidos por la semilla del consenso.'), 0);
      if (j.step === 2) log('auc', 'info', T('Providers committed result hashes (' + j.mode + ').', 'Los proveedores comprometieron los hashes del resultado (' + j.mode + ').'), 0);
      if (j.step === 3) log('auc', j.scen === 'silent' ? 'warn' : 'info', j.scen === 'silent' ? T('One provider did not reveal: counted as a rejection.', 'Un proveedor no reveló: cuenta como rechazo.') : T('All results revealed.', 'Todos los resultados revelados.'), 0);
      if (j.step === 4) log('auc', j.scen === 'fraud' ? 'bad' : 'ok', j.scen === 'fraud' ? T('Audit: a sampled leaf does not match → provider REJECTED, its bond is penalised.', 'Auditoría: una hoja muestreada no coincide → proveedor RECHAZADO, su fianza es penalizada.') : T('Audit: every sampled leaf matches.', 'Auditoría: todas las hojas muestreadas coinciden.'), 0);
      if (j.step === 5) {   // settle: pay honest providers + auditors + keeper tip; refund the rest to the customer
        var bad = j.scen === 'fraud' || j.scen === 'silent' ? 1 : 0, per = j.q.work / j.prov, paid = r2(per * (j.prov - bad) + j.q.audit + j.q.tip), refund = r2(j.q.total - FEE - paid);
        D.aucLocked = r2(D.aucLocked - (j.q.total - FEE)); j.out = bad ? 'SETTLED · PARTIAL' : 'SETTLED';
        log('auc', 'ok', T('SETTLE by a keeper: providers and auditors paid ' + num(paid, 4) + ' SOST; refund to you ' + num(refund, 4) + ' SOST' + (bad ? ' (share of the rejected provider).' : '.'), 'SETTLE por un keeper: proveedores y auditores cobran ' + num(paid, 4) + ' SOST; se te devuelven ' + num(refund, 4) + ' SOST' + (bad ? ' (la parte del proveedor rechazado).' : '.')), refund);
      }
    } while (toEnd && j.step < 5 && !j.out);
    commit();
  }
  function provRegister(mode, bond) {
    if (D.provider) return;
    if (!spend(r2(bond + FEE), 'auc', T('UCM-2 REGISTER as provider (' + mode + '): bond locked.', 'UCM-2 REGISTER como proveedor (' + mode + '): fianza bloqueada.'))) return commit();
    D.bond = bond; D.provider = { mode: mode, earned: 0, jobs: 0, rejected: 0 }; newBlock(); commit(T('Registered as provider (simulated).', 'Registrado como proveedor (simulado).'));
  }
  function provJob(cheat) {
    var p = D.provider; if (!p) return; newBlock(3); p.jobs++;
    if (cheat) { var pen = r2(Math.min(D.bond, D.bond * .5)); D.bond = r2(D.bond - pen); p.rejected++;
      log('auc', 'bad', T('You were drawn and returned a wrong leaf: audit caught it. Bond penalty ' + num(pen, 2) + ' SOST, no pay.', 'Te sortearon y devolviste una hoja errónea: la auditoría lo detectó. Penalización de fianza ' + num(pen, 2) + ' SOST, sin pago.'), 0);
      return commit(T('Fraud caught (simulated).', 'Fraude detectado (simulado).'), 'bad'); }
    var pay = r2(0.002 * 4096 * (p.mode === 'GPU_ONLY' ? 1 : p.mode === 'FULL' ? 1.1 : 1)); p.earned = r2(p.earned + pay);
    log('auc', 'ok', T('Drawn for a 4,096-leaf job, computed on ' + (p.mode === 'CPU_ONLY' ? 'CPU' : p.mode === 'GPU_ONLY' ? 'GPU' : 'GPU + CPU self-check') + ', audit passed. CLAIM ' + num(pay, 4) + ' SOST.', 'Sorteado para un trabajo de 4.096 hojas, calculado en ' + (p.mode === 'CPU_ONLY' ? 'CPU' : p.mode === 'GPU_ONLY' ? 'GPU' : 'GPU + autocomprobación en CPU') + ', auditoría superada. CLAIM ' + num(pay, 4) + ' SOST.'), pay);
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
    if (D.assetsInBlock >= CAP) { a.state = 'waiting'; D.queue.push(a); log('ua', 'warn', T('Block #' + num(D.height) + ' already has 16 new assets: ' + f.sym + ' waits for the next block.', 'El bloque #' + num(D.height) + ' ya tiene 16 activos nuevos: ' + f.sym + ' espera al siguiente bloque.'), 0); }
    else { D.assetsInBlock++; log('ua', 'ok', T('Asset ' + f.sym + ' created: ' + num(f.mint) + ' units' + (f.pol ? ', you hold its issuance authority.' : ', supply fixed for ever.'), 'Activo ' + f.sym + ' creado: ' + num(f.mint) + ' unidades' + (f.pol ? ', tienes su autoridad de emisión.' : ', suministro fijo para siempre.')), 0); }
    D.assets.unshift(a); if (!quiet) commit();
  }
  function fakeId(s) { var h = 2166136261 >>> 0, o = ''; for (var r = 0; r < 8; r++) { for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i) + r; h = Math.imul(h, 16777619) >>> 0; } o += ('0000000' + h.toString(16)).slice(-8); } return o; }
  function assetBy(id) { return D.assets.filter(function (a) { return a.id === id; })[0]; }
  function assetOp(id, op, n) {
    var a = assetBy(id); if (!a) return; n = Math.floor(+n || 0);
    if (a.state !== 'confirmed') { log('ua', 'bad', T(a.sym + ' is not confirmed yet.', a.sym + ' aún no está confirmado.'), 0); return commit(); }
    if (op === 'transfer' || op === 'burn') { if (!(n >= 1 && n <= a.held)) { log('ua', 'bad', T('Refused: ' + op.toUpperCase() + ' of ' + num(n) + ' ' + a.sym + ' exceeds your ' + num(a.held) + ' (asset conservation).', 'Rechazado: ' + op.toUpperCase() + ' de ' + num(n) + ' ' + a.sym + ' supera tus ' + num(a.held) + ' (conservación del activo).'), 0); return commit(T('Refused (see history).', 'Rechazado (ver historial).'), 'bad'); }
      if (!spend(FEE, 'ua', op === 'transfer' ? T('ASSET_TRANSFER ' + num(n) + ' ' + a.sym + ' to another holder.', 'ASSET_TRANSFER ' + num(n) + ' ' + a.sym + ' a otro titular.') : T('ASSET_BURN ' + num(n) + ' ' + a.sym + ': destroyed for good.', 'ASSET_BURN ' + num(n) + ' ' + a.sym + ': destruidos para siempre.'))) return commit();
      a.held -= n; if (op === 'burn') a.issued -= n; }
    if (op === 'issue') { if (!a.auth) { log('ua', 'bad', T('Refused: ' + a.sym + ' is FIXED, nobody can issue more.', 'Rechazado: ' + a.sym + ' es FIXED, nadie puede emitir más.'), 0); return commit(T('Refused (see history).', 'Rechazado (ver historial).'), 'bad'); }
      if (!(n >= 1 && a.issued + n <= a.max)) { log('ua', 'bad', T('Refused: ISSUE above the maximum supply of ' + a.sym + '.', 'Rechazado: ISSUE por encima del suministro máximo de ' + a.sym + '.'), 0); return commit(T('Refused (see history).', 'Rechazado (ver historial).'), 'bad'); }
      if (!spend(FEE, 'ua', T('ASSET_ISSUE ' + num(n) + ' ' + a.sym + ' with your issuance authority.', 'ASSET_ISSUE ' + num(n) + ' ' + a.sym + ' con tu autoridad de emisión.'))) return commit();
      a.held += n; a.issued += n; }
    newBlock(); commit();
  }
  function assetBatch17() { var b = D.height; for (var i = 0; i < 17; i++) assetCreate({ sym: 'BATCH' + (i + 1), name: 'Batch test ' + (i + 1), dec: 0, pol: 0, max: 100, mint: 100 }, true); commit(T('17 assets sent: 16 fit in block #' + num(b) + ', 1 waits.', '17 activos enviados: 16 caben en el bloque #' + num(b) + ', 1 espera.'), 'ok'); }

  // ---- DEMO: Bridge (same rule as the lab branch: HALTED when proven supply > locked; exits never blocked)
  function brDeposit(n) { var B = D.bridge; n = +n;
    if (B.halted) { log('bridge', 'bad', T('Deposit refused: bridge HALTED by a breach proof (deposit cap 0). Your SOST did not move.', 'Depósito rechazado: puente DETENIDO por una prueba de brecha (tope 0). Tu SOST no se movió.'), 0); return commit(T('Bridge halted: deposits refused.', 'Puente detenido: depósitos rechazados.'), 'bad'); }
    if (!(n > 0)) return;
    if (!spend(r2(n + FEE), 'bridge', T('Bridge deposit: ' + num(n, 2) + ' SOST locked in the reserve.', 'Depósito al puente: ' + num(n, 2) + ' SOST bloqueados en la reserva.'))) return commit();
    B.locked = r2(B.locked + n); newBlock(6); B.supply = r2(B.supply + n); B.mine = r2(B.mine + n);
    log('bridge', 'ok', T('Deposit final → proof verified on Ethereum → ' + num(n, 2) + ' wSOST minted to your Ethereum address (gas paid in ETH by you, simulated).', 'Depósito definitivo → prueba verificada en Ethereum → ' + num(n, 2) + ' wSOST acuñados a tu dirección de Ethereum (gas pagado en ETH por ti, simulado).'), 0); commit();
  }
  function brExit(n) { var B = D.bridge; n = +n;
    if (!(n > 0) || n > B.mine) { log('bridge', 'bad', T('Exit refused: you hold ' + num(B.mine, 2) + ' wSOST.', 'Salida rechazada: tienes ' + num(B.mine, 2) + ' wSOST.'), 0); return commit(T('Exit refused (see history).', 'Salida rechazada (ver historial).'), 'bad'); }
    if (n > B.locked) { log('bridge', 'bad', T('Exit waits: the reserve cannot cover it.', 'La salida espera: la reserva no la cubre.'), 0); return commit(); }
    B.mine = r2(B.mine - n); B.supply = r2(B.supply - n); newBlock(4); B.locked = r2(B.locked - n);
    log('bridge', 'ok', T('Burned ' + num(n, 2) + ' wSOST → storage proof checked against finalized Ethereum → ' + num(n, 2) + ' SOST released' + (B.halted ? ' (exits keep working while HALTED).' : '.'), 'Quemados ' + num(n, 2) + ' wSOST → prueba de almacenamiento contra Ethereum finalizado → ' + num(n, 2) + ' SOST liberados' + (B.halted ? ' (las salidas siguen con el puente DETENIDO).' : '.')), r2(n - FEE)); commit();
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
    newBlock(); D.reg.unshift({ id: D.seq, name: name, hash: hx, h: D.height }); commit(T('Registered (simulated).', 'Registrado (simulado).'));
  }

  // ---- DEMO: Wallet
  function wSend(to, n) { n = +n;
    if (!/^sost1[0-9a-f]{40}$/.test(to)) { log('wallet', 'bad', T('Send refused: not a valid SOST address (sost1 + 40 hex).', 'Envío rechazado: dirección SOST no válida (sost1 + 40 hex).'), 0); return commit(T('Invalid address.', 'Dirección no válida.'), 'bad'); }
    if (!(n > 0)) return;
    if (!spend(r2(n + FEE), 'wallet', T('Sent ' + num(n, 4) + ' SOST to ' + to.slice(0, 14) + '… (simulated, nothing leaves this browser).', 'Enviados ' + num(n, 4) + ' SOST a ' + to.slice(0, 14) + '… (simulado, nada sale de este navegador).'))) return commit();
    newBlock(); commit();
  }

  // ------------------------------------------------------------------ LIVE adapter (read-only)
  var LIVE = { doc: null, at: 0, err: null, addr: null, addrErr: null, busy: false };
  var API = '../api/control_room.json';
  function liveFetch(force) {
    if (LIVE.busy || (!force && Date.now() - LIVE.at < 25000)) return;
    LIVE.busy = true;
    fetch(API, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (d) { if (!d || !d.bundle || !d.bundle.info) throw new Error('unexpected document'); LIVE.doc = d; LIVE.err = null; })
      .catch(function (e) { LIVE.err = String(e.message || e); })
      .then(function () { LIVE.busy = false; LIVE.at = Date.now(); if (store.mode === 'live' || ['mining', 'explorer', 'aegis'].indexOf(cur) >= 0) render(); });
  }
  function liveAddr(a) {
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
    return '<ul class="act">' + list.slice(0, n || 12).map(function (e) { return '<li class="' + e.k + '"><i aria-hidden="true">' + ICON[e.k] + '</i><span>' + esc(e.x) + ' <span class="pro mono" style="color:#64748b">· #' + num(e.h) + ' · ' + esc(DEP_NAME[e.dep] ? T(DEP_NAME[e.dep][0], DEP_NAME[e.dep][1]) : e.dep) + '</span></span><span class="w">' + (e.a ? '<span class="amt ' + (e.a > 0 ? 'p' : 'm') + '">' + (e.a > 0 ? '+' : '') + num(e.a, 4) + '</span>' : 'Demo') + '</span></li>'; }).join('') + '</ul>';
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
    settings: '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="2.2" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M3.4 12.6l1.4-1.4M11.2 4.8l1.4-1.4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>'
  };
  var DEPS = [
    ['overview', 'Overview', 'Resumen', '#e5e7eb'], ['auc', 'Useful Compute', 'Useful Compute', '#a78bfa'], ['ua', 'Universal Assets', 'Universal Assets', '#34d399'],
    ['bridge', 'Bridge wSOST', 'Bridge wSOST', '#60a5fa'], ['registry', 'Protocol Registry', 'Protocol Registry', '#ff7ad9'], ['wallet', 'Wallet', 'Cartera', '#fbbf24'],
    ['mining', 'Mining', 'Minería', '#fb923c'], ['explorer', 'Explorer', 'Explorer', '#22d3ee'], ['aegis', 'Security · SOST AEGIS', 'Seguridad · SOST AEGIS', '#f87171'], ['settings', 'Settings', 'Ajustes', '#94a3b8']];
  // real status per department (owner vocabulary); DEMO adds «Simulated»
  var REAL = { auc: ['pending', ['#45,000', '#45.000']], ua: ['disabled', null], bridge: ['dev', null], registry: ['operational', null], wallet: ['operational', null], mining: ['operational', null], explorer: ['operational', null], aegis: ['dev', ['prototype', 'prototipo']] };
  function stat(dep) { var r = REAL[dep]; return r ? st(r[0], r[1]) : ''; }
  function head(dep, en, es, den, des, extra) {
    return '<div class="dh"><div><h2>' + L(en, es) + '</h2><p>' + L(den, des) + '</p></div><span class="sp"></span><div class="acts" style="align-items:center">' + stat(dep) + (store.mode === 'demo' && dep !== 'settings' ? st('sim') : '') + (extra || '') + '</div></div>';
  }

  var R = {};
  R.overview = function () {
    var h = head('overview', 'Overview', 'Resumen', 'Every SOST infrastructure in one place: balances, jobs, mining, bridge, registry, chain and security.', 'Todas las infraestructuras de SOST en un sitio: saldos, trabajos, minería, puente, registro, cadena y seguridad.');
    if (store.mode === 'demo') { var d = demoLoad(), act = d.jobs.filter(function (j) { return !j.out; }).length, svc = (d.provider ? 1 : 0) + (d.jobs.length ? 1 : 0) + (d.assets.length ? 1 : 0) + (d.bridge.mine ? 1 : 0) + (d.reg.length ? 1 : 0);
      h += '<div class="g">' + card(L('Virtual balance', 'Saldo virtual'), sost(d.bal), L('available', 'disponible') + ' · ' + L('locked', 'bloqueado') + ' ' + num(r2(d.aucLocked + d.bond), 2), demoSrc()) +
        card(L('Active services', 'Servicios activos'), num(svc), L('compute, assets, bridge, registry', 'cómputo, activos, puente, registro'), demoSrc()) +
        card(L('Operations', 'Operaciones'), num(d.ops), L('simulated block', 'bloque simulado') + ' #' + num(d.height), demoSrc()) +
        card(L('Pending', 'Pendientes'), num(act + d.queue.length), L('open jobs and queued assets', 'trabajos abiertos y activos en cola'), demoSrc()) + '</div>';
      h += '<div class="g2"><div class="c"><h3>' + L('Activity', 'Actividad') + '<span class="sp"></span><span class="k">' + L('BALANCE · DEMO', 'SALDO · DEMO') + '</span></h3>' + chart(d.series) + '</div>' +
        '<div class="c"><h3>' + L('Notifications', 'Notificaciones') + '<span class="sp"></span>' + (d.notes.some(function (n) { return !n.read; }) ? '<button class="b" type="button" data-do="readall">' + L('Mark read', 'Marcar leídas') + '</button>' : '') + '</h3>' +
        (d.notes.length ? '<ul class="act">' + d.notes.slice(0, 6).map(function (n) { return '<li class="' + n.k + '"><i aria-hidden="true">' + ICON[n.k] + '</i><span' + (n.read ? ' style="color:#7c8799"' : '') + '>' + esc(n.x) + '</span><span class="w">Demo</span></li>'; }).join('') + '</ul>' : '<div class="empty">' + L('No alerts.', 'Sin alertas.') + '</div>') + '</div></div>';
      h += '<div class="c" style="margin-bottom:12px"><h3>' + L('Operations', 'Operaciones') + '</h3><div class="acts">' + ['auc', 'ua', 'bridge', 'registry', 'wallet'].map(function (k) { var dp = DEPS.filter(function (x) { return x[0] === k; })[0]; return '<a class="b" style="--c:' + dp[3] + '" href="#' + k + '">' + IC[k].replace('<svg', '<svg width="16" height="16" style="color:' + dp[3] + '"') + L(dp[1], dp[2]) + '</a>'; }).join('') + '</div></div>';
      h += '<div class="c"><h3>' + L('Recent activity', 'Actividad reciente') + '</h3>' + hist(d.hist, 8) + '</div>';
      return h;
    }
    liveFetch(); var b = B();
    if (!b) return h + '<div class="c">' + liveSrc() + '</div>';
    var i = b.info, s = b.supply, n = b.netsum || {}, ln = n.local_node || {}, j = b.hjack || {}, tgt = (root.SOST_V17 && root.SOST_V17.target) || 45000;
    var tipAge = ln.tip_age_s != null ? ln.tip_age_s : null, enc = (b.peers || []).filter(function (p) { return p.enc_mode === 'encrypted'; }).length;
    h += '<div class="g">' + card(L('Chain height', 'Altura de la cadena'), '#' + num(i.blocks), tipAge != null ? L('last block ' + ago(tipAge) + ' ago', 'último bloque hace ' + ago(tipAge)) : '', liveSrc()) +
      card(L('Supply issued', 'Suministro emitido'), sost(s.total_supply, 0), L('circulating', 'en circulación') + ' ' + num(s.circulating_supply, 0), liveSrc()) +
      card(L('Mempool', 'Mempool'), num(b.mempool ? b.mempool.size : 0) + '<small>tx</small>', L('pending transactions', 'transacciones pendientes'), liveSrc()) +
      card(L('Network', 'Red'), num(i.connections) + '<small>' + T('peers', 'pares') + '</small>', num(enc) + ' ' + L('encrypted', 'cifrados') + ' · ' + esc(ln.status || '—'), liveSrc()) + '</div>';
    h += '<div class="g">' + card(L('Next Jackpot draw', 'Próximo sorteo Jackpot'), '#' + num(j.next_jackpot_height), L('in ' + num(j.blocks_remaining) + ' blocks', 'en ' + num(j.blocks_remaining) + ' bloques'), liveSrc()) +
      card(L('V17 target', 'Objetivo V17'), '#' + num(tgt), L(num(Math.max(0, tgt - i.blocks)) + ' blocks to go · not active', 'faltan ' + num(Math.max(0, tgt - i.blocks)) + ' bloques · no activa'), liveSrc()) +
      card(L('Your watched address', 'Tu dirección vigilada'), store.watch ? (LIVE.addr && LIVE.addr.bal != null ? sost(LIVE.addr.bal, 4) : '…') : '—', store.watch ? esc(store.watch.slice(0, 16)) + '…' : '<a href="#wallet" style="color:#fbbf24">' + L('Add one in Wallet (read-only)', 'Añade una en Cartera (solo lectura)') + '</a>', liveSrc()) +
      card(L('Block time', 'Tiempo de bloque'), num(i.avg_block_time_s) + '<small>s</small>', L('average · difficulty ', 'medio · dificultad ') + num(i.difficulty), liveSrc()) + '</div>';
    h += '<div class="g2"><div class="c"><h3>' + L('Infrastructures', 'Infraestructuras') + '</h3><table class="t"><tbody>' + DEPS.slice(1, 9).map(function (d) { return '<tr><td><a href="#' + d[0] + '" style="color:#fff;text-decoration:none">' + L(d[1], d[2]) + '</a></td><td>' + stat(d[0]) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<div class="c"><h3>' + L('Network events', 'Eventos de red') + '</h3>' + ((b.session && b.session.observed || []).length ? '<ul class="act">' + b.session.observed.slice(-6).reverse().map(function (e) { return '<li class="info"><i aria-hidden="true">•</i><span>' + esc(e.kind) + ' <span class="mono" style="color:#64748b">' + esc(e.detail || '') + '</span></span><span class="w">' + new Date(e.t * 1000).toLocaleTimeString() + '</span></li>'; }).join('') + '</ul>' : '<div class="empty">' + L('No events in this collector session.', 'Sin eventos en esta sesión del colector.') + '</div>') + liveSrc() + '</div></div>';
    if (tipAge != null && tipAge > 3600) h += '<div class="c" style="border-color:#f59e0b88">' + L('Notice: no new block for ' + ago(tipAge) + '. The chain waits for miners; this is shown as observed, not as an error.', 'Aviso: sin bloque nuevo desde hace ' + ago(tipAge) + '. La cadena espera a los mineros; se muestra tal cual, no como error.') + '</div>';
    return h;
  };

  R.auc = function () {
    var h = head('auc', 'Autonomous Useful Compute', 'Autonomous Useful Compute', 'Order verified computation as a customer, or offer CPU / GPU as a provider. Consensus draws, audits and settles.', 'Pide cómputo verificado como cliente u ofrece CPU / GPU como proveedor. El consenso sortea, audita y liquida.', '<a class="b" href="useful-compute.html">' + L('How it works', 'Cómo funciona') + '</a>');
    if (store.mode !== 'demo') return h + liveOnly('auc', 'useful-compute.html', L('The UCM-2 market is implemented in the V17 candidate and will be switched on at block #45,000 if the release is approved. CPU ONLY, GPU ONLY and FULL modes run on a 3-node devnet today.', 'El mercado UCM-2 está implementado en el candidato V17 y se encenderá en el bloque #45.000 si se aprueba la versión. Los modos CPU ONLY, GPU ONLY y FULL funcionan hoy en un devnet de 3 nodos.'));
    var d = demoLoad(), p = d.provider;
    h += '<div class="g">' + card(L('Virtual balance', 'Saldo virtual'), sost(d.bal), '', demoSrc()) + card(L('Locked in jobs', 'Bloqueado en trabajos'), sost(d.aucLocked), '', demoSrc()) + card(L('Provider bond', 'Fianza de proveedor'), sost(d.bond), p ? esc(p.mode) : L('not registered', 'no registrado'), demoSrc()) + card(L('Earned as provider', 'Ganado como proveedor'), sost(p ? p.earned : 0, 4), p ? num(p.jobs) + ' ' + T('jobs', 'trabajos') + ' · ' + num(p.rejected) + ' ' + T('rejected', 'rechazados') : '', demoSrc()) + '</div>';
    h += '<div class="g2"><form class="c" id="fJob" onsubmit="return false"><h3>' + L('Customer · open a job', 'Cliente · abrir un trabajo') + '</h3>' +
      '<div class="row2"><label class="f">' + L('Workload', 'Carga') + '<select name="kind"><option value="int8">int8 matrix (class X, Freivalds)</option><option value="wasm">WASM program (class A)</option></select></label>' +
      '<label class="f">' + L('Leaves', 'Hojas') + '<input name="leaves" type="number" min="16" max="1048576" step="16" value="4096" inputmode="numeric"></label></div>' +
      '<div class="row2"><label class="f">' + L('Providers', 'Proveedores') + '<input name="prov" type="number" min="1" max="7" value="3" inputmode="numeric"></label>' +
      '<label class="f">' + L('Audit %', 'Auditoría %') + '<input name="audit" type="number" min="1" max="50" value="8" inputmode="numeric"></label></div>' +
      '<div class="row2"><label class="f">' + L('Keeper tip (SOST)', 'Propina keeper (SOST)') + '<input name="tip" type="number" min="0" step="0.01" value="0.1" inputmode="decimal"></label>' +
      '<label class="f">' + L('Preferred provider mode', 'Modo de proveedor') + '<select name="mode"><option>CPU_ONLY</option><option>GPU_ONLY</option><option selected>FULL</option></select></label></div>' +
      '<label class="f">' + L('Scenario', 'Escenario') + '<select name="scen"><option value="ok">' + T('Honest providers', 'Proveedores honestos') + '</option><option value="fraud">' + T('One provider cheats (caught by audit)', 'Un proveedor hace trampa (lo detecta la auditoría)') + '</option><option value="silent">' + T('One provider goes silent', 'Un proveedor no responde') + '</option><option value="cancel">' + T('I cancel before the draw', 'Cancelo antes del sorteo') + '</option></select></label>' +
      '<div class="out mono" id="qOut" style="margin:0 0 10px;padding:10px;border:1px solid #ffffff1a;border-radius:10px;background:#000"></div>' +
      '<button class="b pri" style="--c:#a78bfa" type="submit">' + L('Lock deposit and open (UCM-2 OPEN)', 'Bloquear depósito y abrir (UCM-2 OPEN)') + '</button></form>' +
      '<div class="c"><h3>' + L('Provider · offer your machine', 'Proveedor · ofrece tu máquina') + '</h3>' + (p ?
        '<p style="margin:0 0 12px;color:#cbd5e1">' + L('Registered in mode', 'Registrado en modo') + ' <b>' + esc(p.mode) + '</b>. ' + L('Mining threads and GPUs stay reserved and are never used for jobs.', 'Los hilos y GPU de minería quedan reservados y nunca se usan para trabajos.') + '</p><div class="acts"><button class="b pri" style="--c:#a78bfa" type="button" data-do="pjob">' + L('Get drawn for a job', 'Ser sorteado para un trabajo') + '</button><button class="b bad" type="button" data-do="pcheat">' + L('Cheat on a job', 'Hacer trampa en un trabajo') + '</button><button class="b" type="button" data-do="pexit">' + L('Exit and withdraw bond', 'Salir y retirar fianza') + '</button></div>'
        : '<form id="fProv" onsubmit="return false"><label class="f">' + L('Mode', 'Modo') + '<select name="mode"><option>CPU_ONLY</option><option>GPU_ONLY</option><option>FULL</option></select></label><label class="f">' + L('Bond (SOST)', 'Fianza (SOST)') + '<input name="bond" type="number" min="10" step="1" value="100" inputmode="numeric"></label><button class="b pri" style="--c:#a78bfa" type="submit">' + L('Register (UCM-2 REGISTER)', 'Registrarse (UCM-2 REGISTER)') + '</button></form>') +
      '<p class="note">' + L('Prices in DEMO are illustrative. Real prices will come from customers and providers, not from SOST.', 'Los precios en DEMO son ilustrativos. Los reales los pondrán clientes y proveedores, no SOST.') + '</p></div></div>';
    h += '<div class="c" style="margin-bottom:12px"><h3>' + L('Your jobs', 'Tus trabajos') + '</h3>' + (d.jobs.length ? '<div class="tw"><table class="t"><thead><tr><th>#</th><th>' + L('Job', 'Trabajo') + '</th><th>' + L('State', 'Estado') + '</th><th class="n">' + L('Deposit', 'Depósito') + '</th><th></th></tr></thead><tbody>' +
      d.jobs.slice(0, 12).map(function (j) { return '<tr><td class="mono">' + j.id + '</td><td>' + esc(j.kind) + ' · ' + num(j.leaves) + ' · ' + j.prov + 'p · ' + j.audit + '%<div class="pro mono" style="color:#64748b">' + T('scenario', 'escenario') + ' ' + esc(j.scen) + ' · ' + esc(j.mode) + ' · ' + T('opened', 'abierto') + ' #' + num(j.h0) + '</div></td><td>' + (j.out ? esc(j.out) : JOB_STEPS[j.step]) + '</td><td class="n">' + num(j.q.total, 4) + '</td><td>' + (j.out ? '' : '<div class="acts"><button class="b" type="button" data-do="jstep" data-v="' + j.id + '">' + L('Next step', 'Siguiente paso') + '</button><button class="b" type="button" data-do="jend" data-v="' + j.id + '">' + L('Run to the end', 'Hasta el final') + '</button></div>') + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<div class="empty">' + L('No jobs yet.', 'Aún no hay trabajos.') + '</div>') + '</div>';
    return h + '<div class="c"><h3>' + L('History · Useful Compute', 'Historial · Useful Compute') + '</h3>' + hist(d.hist.filter(function (e) { return e.dep === 'auc'; }), 10) + '</div>';
  };

  R.ua = function () {
    var h = head('ua', 'Universal Assets Tokenization', 'Universal Assets Tokenization', 'Native assets: no smart contract per token, no Ethereum, ZERO special creation fees, up to 16 new assets per block.', 'Activos nativos: sin contrato por token, sin Ethereum, CERO comisiones especiales de creación, hasta 16 activos nuevos por bloque.', '<a class="b" href="universal-assets.html">' + L('How it works', 'Cómo funciona') + '</a>');
    if (store.mode !== 'demo') return h + liveOnly('ua', 'universal-assets.html', L('Native asset rules are implemented in the V17 candidate, and public creation stays OFF (Disabled) at activation until the regulatory conditions are met. The DEMO is fully functional.', 'Las reglas de activos nativos están implementadas en el candidato V17, y la creación pública sigue APAGADA (Desactivado) en la activación hasta que se cumplan las condiciones regulatorias. La DEMO es completamente funcional.'));
    var d = demoLoad();
    h += '<div class="g">' + card(L('Virtual balance', 'Saldo virtual'), sost(d.bal), '', demoSrc()) + card(L('Your assets', 'Tus activos'), num(d.assets.length), num(d.queue.length) + ' ' + T('waiting for a block', 'esperando bloque'), demoSrc()) +
      card(L('New assets in this block', 'Activos nuevos en este bloque'), num(d.assetsInBlock) + '<small>/ 16</small>', L('block', 'bloque') + ' #' + num(d.height), demoSrc()) + card(L('Creation fee', 'Comisión de creación'), '0', L('only the transaction fee, tiny on SOST', 'solo la tarifa de transacción, minúscula en SOST'), demoSrc()) + '</div>';
    h += '<div class="g2"><form class="c" id="fAsset" onsubmit="return false"><h3>' + L('Create an asset (ASSET_GENESIS)', 'Crear un activo (ASSET_GENESIS)') + '</h3>' +
      '<div class="row2"><label class="f">' + L('Symbol ≤ 12', 'Símbolo ≤ 12') + '<input name="sym" maxlength="12" value="GREEN"></label><label class="f">' + L('Name ≤ 32', 'Nombre ≤ 32') + '<input name="name" maxlength="32" value="Solar Farm Shares (demo)"></label></div>' +
      '<div class="row2"><label class="f">' + L('Decimals 0–18', 'Decimales 0–18') + '<input name="dec" type="number" min="0" max="18" value="0" inputmode="numeric"></label><label class="f">' + L('Policy', 'Política') + '<select name="pol"><option value="0">FIXED</option><option value="1" selected>CAPPED_REISSUABLE</option></select></label></div>' +
      '<div class="row2"><label class="f">' + L('Maximum supply', 'Suministro máximo') + '<input name="max" type="number" min="1" value="1000000" inputmode="numeric"></label><label class="f">' + L('Initial mint', 'Acuñación inicial') + '<input name="mint" type="number" min="1" value="250000" inputmode="numeric"></label></div>' +
      '<div class="acts"><button class="b pri" style="--c:#34d399" type="submit">' + L('Create (transaction fee only)', 'Crear (solo tarifa de transacción)') + '</button><button class="b" type="button" data-do="batch17">' + L('Stress: 17 assets in one block', 'Estrés: 17 activos en un bloque') + '</button><button class="b" type="button" data-do="mine1">' + L('Next block', 'Siguiente bloque') + '</button></div></form>' +
      '<div class="c"><h3>' + L('Rules applied by every node', 'Reglas que aplica cada nodo') + '</h3><ul class="act">' +
      ['Asset id = SHA-256(genesis txid ‖ vout): unique, no name registry|asset_id = SHA-256(txid de génesis ‖ vout): único, sin registro de nombres', 'Per-asset conservation in every transaction|Conservación de cada activo en cada transacción', 'FIXED never grows; CAPPED grows only with the issuance authority, up to the maximum|FIXED nunca crece; CAPPED solo crece con la autoridad de emisión, hasta el máximo', 'Nobody can freeze, move or confiscate your assets|Nadie puede congelar, mover ni confiscar tus activos', 'SOST supply is never touched|El suministro de SOST nunca cambia'].map(function (x) { var p = x.split('|'); return '<li class="ok"><i aria-hidden="true">✓</i><span>' + L(p[0], p[1]) + '</span><span></span></li>'; }).join('') + '</ul></div></div>';
    h += '<div class="c" style="margin-bottom:12px"><h3>' + L('Your assets', 'Tus activos') + '</h3>' + (d.assets.length ? '<div class="tw"><table class="t"><thead><tr><th>' + L('Asset', 'Activo') + '</th><th>' + L('Policy', 'Política') + '</th><th class="n">' + L('You hold', 'Tienes') + '</th><th class="n">' + L('Issued / max', 'Emitido / máx') + '</th><th>' + L('Operate', 'Operar') + '</th></tr></thead><tbody>' +
      d.assets.slice(0, 20).map(function (a) { return '<tr><td><b>' + esc(a.sym) + '</b> <span style="color:#94a3b8">' + esc(a.name) + '</span>' + (a.state === 'waiting' ? ' ' + st('pending', ['next block', 'siguiente bloque']) : '') + '<div class="pro mono" style="color:#64748b">asset_id ' + esc(a.aid.slice(0, 24)) + '… · #' + num(a.h) + '</div></td><td>' + (a.pol ? 'CAPPED' : 'FIXED') + '</td><td class="n">' + num(a.held) + '</td><td class="n">' + num(a.issued) + ' / ' + num(a.max) + '</td><td><div class="acts"><input aria-label="' + T('Amount', 'Cantidad') + '" data-amt="' + a.id + '" type="number" min="1" value="100" style="width:96px;min-height:36px" inputmode="numeric"><button class="b" type="button" data-do="atr" data-v="' + a.id + '">' + L('Transfer', 'Transferir') + '</button><button class="b" type="button" data-do="aiss" data-v="' + a.id + '">' + L('Issue', 'Emitir') + '</button><button class="b bad" type="button" data-do="abur" data-v="' + a.id + '">' + L('Burn', 'Quemar') + '</button></div></td></tr>'; }).join('') + '</tbody></table></div>' : '<div class="empty">' + L('No assets yet.', 'Aún no hay activos.') + '</div>') + '</div>';
    return h + '<div class="c"><h3>' + L('History · Universal Assets', 'Historial · Universal Assets') + '</h3>' + hist(d.hist.filter(function (e) { return e.dep === 'ua'; }), 10) + '</div>';
  };

  R.bridge = function () {
    var h = head('bridge', 'SOST–wSOST Bridge', 'Puente SOST–wSOST', '1:1 lock and mint, burn and release, verified by proofs on both chains. Automatic breach protection.', 'Bloqueo y acuñación 1:1, quema y liberación, verificados con pruebas en ambas cadenas. Protección automática anti-brecha.', '<a class="b" href="bridge.html">' + L('How it works', 'Cómo funciona') + '</a>');
    if (store.mode !== 'demo') return h + liveOnly('bridge', 'bridge.html', L('The bridge is in development and closed to real funds. wSOST is not trading anywhere: there are no markets, pools or prices. Any "wSOST" offered today is not ours.', 'El puente está en desarrollo y cerrado a fondos reales. wSOST no cotiza en ningún sitio: no hay mercados, pools ni precios. Cualquier «wSOST» ofrecido hoy no es nuestro.'));
    var d = demoLoad(), b = d.bridge, bad = b.supply > b.locked;
    h += '<div class="g">' + card(L('Reserve (SOST locked)', 'Reserva (SOST bloqueado)'), sost(b.locked), '', demoSrc()) + card(L('wSOST supply', 'wSOST en circulación'), num(b.supply, 2) + '<small>wSOST</small>', bad ? '<b style="color:#fda4af">' + T('exceeds the reserve', 'supera la reserva') + '</b>' : '1 : 1', demoSrc()) +
      card(L('Your wSOST', 'Tu wSOST'), num(b.mine, 2) + '<small>wSOST</small>', '', demoSrc()) + card(L('Bridge state', 'Estado del puente'), b.halted ? 'HALTED' : 'OPEN', b.halted ? L('deposits refused · exits work', 'depósitos rechazados · salidas funcionan') : L('simulated', 'simulado'), demoSrc()) + '</div>';
    h += '<div class="g2"><div class="c"><h3>' + L('Deposit and exit', 'Depositar y salir') + '</h3><div class="row2"><label class="f">' + L('Deposit SOST', 'Depositar SOST') + '<input id="bDep" type="number" min="1" step="1" value="500" inputmode="decimal"></label><label class="f">' + L('Exit wSOST', 'Salir con wSOST') + '<input id="bEx" type="number" min="1" step="1" value="200" inputmode="decimal"></label></div>' +
      '<div class="acts"><button class="b pri" style="--c:#60a5fa" type="button" data-do="bdep">' + L('Lock and mint', 'Bloquear y acuñar') + '</button><button class="b" type="button" data-do="bexit">' + L('Burn and release', 'Quemar y liberar') + '</button></div>' +
      '<p class="note">' + L('Ethereum gas is paid in ETH by the user who bridges; the DEMO does not model ETH.', 'El gas de Ethereum lo paga en ETH quien usa el puente; la DEMO no modela ETH.') + '</p></div>' +
      '<div class="c"><h3>' + L('Breach protection scenario', 'Escenario de protección anti-brecha') + '</h3><p style="margin:0 0 12px;color:#cbd5e1">' + L('Simulate an attack that mints wSOST without a deposit, then submit the public proof. The bridge halts by itself; your exits keep working (recovery).', 'Simula un ataque que acuña wSOST sin depósito y luego envía la prueba pública. El puente se detiene solo; tus salidas siguen funcionando (recuperación).') + '</p>' +
      '<div class="acts"><button class="b bad" type="button" data-do="bforge"' + (b.halted ? ' disabled' : '') + '>' + L('Attack: forged mint', 'Ataque: acuñación falsa') + '</button><button class="b" type="button" data-do="bprove">' + L('Submit breach proof', 'Enviar prueba de brecha') + '</button><button class="b" type="button" data-do="breset">' + L('Reset bridge scenario', 'Reiniciar escenario') + '</button></div></div></div>';
    return h + '<div class="c"><h3>' + L('History · Bridge', 'Historial · Bridge') + '</h3>' + hist(d.hist.filter(function (e) { return e.dep === 'bridge'; }), 10) + '</div>';
  };

  R.registry = function () {
    var h = head('registry', 'Protocol Registry', 'Protocol Registry', 'Prove that a document existed at a given time: its SHA-256 is anchored on SOST. The file never leaves your device.', 'Demuestra que un documento existía en una fecha: su SHA-256 se ancla en SOST. El archivo nunca sale de tu dispositivo.');
    if (store.mode !== 'demo') return h + '<div class="c"><h3>' + L('Operational on mainnet', 'Operativo en mainnet') + '</h3><p style="margin:0 0 12px;color:#cbd5e1">' + L('Registrations, verification and certificates run in the Protocol Registry tool, which signs with your own wallet. The Dashboard does not duplicate it.', 'Los registros, la verificación y los certificados se hacen en la herramienta Protocol Registry, que firma con tu propia cartera. El Dashboard no la duplica.') + '</p><div class="acts"><a class="b pri" style="--c:#ff7ad9" href="../protocol-registry.html">' + L('Open Protocol Registry', 'Abrir Protocol Registry') + '</a><button class="b" type="button" data-do="mode" data-v="demo">' + L('Practise in DEMO', 'Practicar en DEMO') + '</button></div></div>';
    var d = demoLoad();
    h += '<div class="g2"><div class="c"><h3>' + L('Register a document', 'Registrar un documento') + '</h3><label class="f">' + L('File (hashed locally)', 'Archivo (hash local)') + '<input type="file" id="rFile"></label><div class="acts"><button class="b pri" style="--c:#ff7ad9" type="button" data-do="rreg">' + L('Hash and register', 'Calcular hash y registrar') + '</button><button class="b" type="button" data-do="rver">' + L('Verify this file', 'Verificar este archivo') + '</button></div><div class="out mono" id="rOut" style="margin-top:10px" aria-live="polite"></div></div>' +
      '<div class="c"><h3>' + L('Your registrations', 'Tus registros') + '</h3>' + (d.reg.length ? '<div class="tw"><table class="t"><tbody>' + d.reg.slice(0, 12).map(function (r) { return '<tr><td>' + esc(r.name) + '<div class="mono" style="color:#64748b">' + esc(r.hash.slice(0, 32)) + '…</div></td><td class="n">#' + num(r.h) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<div class="empty">' + L('No registrations yet.', 'Aún no hay registros.') + '</div>') + '</div></div>';
    return h + '<div class="c"><h3>' + L('History · Registry', 'Historial · Registry') + '</h3>' + hist(d.hist.filter(function (e) { return e.dep === 'registry'; }), 8) + '</div>';
  };

  R.wallet = function () {
    var h = head('wallet', 'Wallet', 'Cartera', 'Balances and history. Real sending and receiving happen in the SOST Wallet (Digital Vault), with keys that never leave your device.', 'Saldos e historial. Los envíos y cobros reales se hacen en la SOST Wallet (Digital Vault), con claves que nunca salen de tu dispositivo.', '<a class="b" href="../sost-wallet.html">' + L('Open the Wallet', 'Abrir la Cartera') + '</a>');
    if (store.mode !== 'demo') {
      var a = LIVE.addr;
      h += '<div class="g2"><form class="c" id="fWatch" onsubmit="return false"><h3>' + L('Watch an address (read-only)', 'Vigilar una dirección (solo lectura)') + '</h3><label class="f">' + L('SOST address', 'Dirección SOST') + '<input name="a" value="' + esc(store.watch) + '" placeholder="sost1…" spellcheck="false" autocomplete="off"></label>' +
        '<div class="acts"><button class="b pri" style="--c:#fbbf24" type="submit">' + L('Look up', 'Consultar') + '</button>' + (store.watch ? '<button class="b" type="button" data-do="unwatch">' + L('Forget', 'Olvidar') + '</button>' : '') + '</div>' +
        (LIVE.addrErr ? '<p class="note" style="color:#fda4af">' + LIVE.addrErr + '</p>' : '') + '<p class="note">' + L('Only the public address is used, through the same public read-only lookup as the Explorer. Never type a private key, seed or password here — the Dashboard never asks for them.', 'Solo se usa la dirección pública, con la misma consulta pública de solo lectura del Explorer. Nunca escribas aquí una clave privada, semilla o contraseña: el Dashboard nunca las pide.') + '</p></form>' +
        '<div class="c"><h3>' + L('Balance', 'Saldo') + '</h3>' + (a ? (a.loading ? '<div class="empty">…</div>' : '<div class="v">' + sost(a.bal, 8) + '</div><div class="s">' + num(a.n) + ' UTXO · ' + num(a.cb) + ' coinbase · ' + L('last activity', 'última actividad') + ' #' + num(a.last) + '</div><div class="acts" style="margin-top:12px"><a class="b" href="' + U.nav.explorerHref(a.a) + '">' + L('History in the Explorer', 'Historial en el Explorer') + '</a></div>' + liveSrc().replace(T('collector snapshot', 'instantánea del colector'), 'getaddressinfo')) : '<div class="empty">' + L('Add an address to see its live balance.', 'Añade una dirección para ver su saldo en vivo.') + '</div>') + '</div></div>';
      return h;
    }
    var d = demoLoad();
    h += '<div class="g">' + card(L('Available', 'Disponible'), sost(d.bal), '', demoSrc()) + card(L('Locked in compute jobs', 'Bloqueado en trabajos'), sost(d.aucLocked), '', demoSrc()) + card(L('Provider bond', 'Fianza de proveedor'), sost(d.bond), '', demoSrc()) + card('wSOST', num(d.bridge.mine, 2) + '<small>wSOST</small>', L('on Ethereum (simulated)', 'en Ethereum (simulado)'), demoSrc()) + '</div>';
    h += '<div class="g2"><form class="c" id="fSend" onsubmit="return false"><h3>' + L('Send (simulated)', 'Enviar (simulado)') + '</h3><label class="f">' + L('To address', 'A la dirección') + '<input name="to" placeholder="sost1 + 40 hex" spellcheck="false" autocomplete="off"></label><label class="f">' + L('Amount (SOST)', 'Importe (SOST)') + '<input name="n" type="number" min="0.00000001" step="any" value="25" inputmode="decimal"></label><button class="b pri" style="--c:#fbbf24" type="submit">' + L('Send', 'Enviar') + '</button></form>' +
      '<div class="c"><h3>' + L('Receive', 'Recibir') + '</h3><p class="mono" style="padding:12px;border:1px dashed #f43f5e88;border-radius:10px;color:#fecdd3">' + DEMO_ADDR + '</p><p class="note">' + L('A DEMO placeholder, deliberately not a valid SOST address, so nobody can send real coins to it.', 'Un marcador DEMO, a propósito no es una dirección SOST válida, para que nadie pueda enviarle monedas reales.') + '</p></div></div>';
    return h + '<div class="c"><h3>' + L('Complete history (every department)', 'Historial completo (todos los departamentos)') + '</h3>' + hist(d.hist, 30) + '</div>';
  };

  R.mining = function () {
    var h = head('mining', 'Mining', 'Minería', 'ConvergenceX Proof-of-Work. Live chain figures; mining runs on your own machine with the official miner.', 'Prueba de trabajo ConvergenceX. Datos de la cadena en vivo; la minería se hace en tu máquina con el minero oficial.', '<a class="b" href="proto-d-launchpad.html">' + L('Start mining', 'Empezar a minar') + '</a>');
    liveFetch(); var b = B();
    if (store.mode === 'demo') h += '<div class="c" style="margin-bottom:12px;border-color:#f43f5e55">' + L('Mining is not simulated in DEMO: the figures below are always the real chain (read-only).', 'La minería no se simula en DEMO: los datos de abajo son siempre la cadena real (solo lectura).') + '</div>';
    if (!b) return h + '<div class="c">' + liveSrc() + '</div>';
    var i = b.info, e = b.eligible || {}, l = b.lottery || {};
    h += '<div class="g">' + card(L('Difficulty', 'Dificultad'), num(i.difficulty), 'cASERT ' + esc(i.casert_profile || ''), liveSrc()) + card(L('Average block time', 'Tiempo medio de bloque'), num(i.avg_block_time_s) + '<small>s</small>', L('target 600 s', 'objetivo 600 s'), liveSrc()) +
      card(L('Active producers (288 blocks)', 'Productores activos (288 bloques)'), num(e.active_288), num(e.producers_since_genesis) + ' ' + T('since genesis', 'desde génesis'), liveSrc()) + card(L('Miner reward next block', 'Recompensa del minero, próximo bloque'), sost((l.miner_amount || 0) / 1e8, 4), 'V16: 50 % ' + T('miner', 'minero') + ' / 50 % DTD', liveSrc()) + '</div>';
    if (e.active_288 != null && e.active_288 < 5) h += '<div class="c" style="border-color:#f59e0b88">' + L('Only ' + e.active_288 + ' producers in the last 288 blocks: block production is concentrated. More independent miners make SOST and Useful Compute safer.', 'Solo ' + e.active_288 + ' productores en los últimos 288 bloques: la producción está concentrada. Más mineros independientes hacen SOST y Useful Compute más seguros.') + '</div>';
    return h + '<div class="acts" style="margin-top:12px"><a class="b" href="../sost-mining-calculator.html">' + L('Mining calculator', 'Calculadora de minería') + '</a><a class="b" href="../sost-miner-troubleshooter.html">' + L('Troubleshooter', 'Solución de problemas') + '</a><a class="b" href="../sost-explorer.html">Mining Observatory</a></div>';
  };

  R.explorer = function () {
    var h = head('explorer', 'Explorer', 'Explorer', 'Look up a block height, a transaction or block hash, or an address. Results open in the SOST Explorer.', 'Busca una altura de bloque, un hash de transacción o bloque, o una dirección. Los resultados se abren en el SOST Explorer.');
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
      h += '<div class="g">' + card(L('Peers encrypted', 'Pares cifrados'), num(enc) + ' / ' + num(p.length), L('P2P transport', 'transporte P2P'), liveSrc()) + card(L('Peers with ban score', 'Pares con puntuación de baneo'), num(ban), '', liveSrc()) + card(L('Rejected block submissions', 'Envíos de bloque rechazados'), num(ms.submitblock_rejected), L('since node start · misbehaviour events ', 'desde el arranque · eventos de mal comportamiento ') + num(ms.misbehavior_events), liveSrc()) + '</div>'; }
    return h + '<p class="note">' + L('The six modules are a prototype in validation, not yet fully operational. Figures above are the real public node (read-only).', 'Los seis módulos son un prototipo en validación, aún no plenamente operativo. Los datos de arriba son del nodo público real (solo lectura).') + '</p>';
  };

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
  function route() { var k = (location.hash || '').slice(1); cur = DEPS.some(function (d) { return d[0] === k; }) ? k : 'overview'; render(); }
  function render() {
    var sh = $('dsh'); if (!sh) return;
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
  }
  function updQuote() { var f = $('fJob'); if (!f) return; var q = quote(f.kind.value, +f.leaves.value || 0, +f.prov.value || 1, +f.audit.value || 0, +f.tip.value || 0);
    $('qOut').textContent = T('work ', 'trabajo ') + num(q.work, 4) + ' + ' + T('audit ', 'auditoría ') + num(q.audit, 4) + ' + tip ' + num(q.tip, 4) + ' + ' + T('fee ', 'comisión ') + FEE + ' = ' + num(q.total, 4) + ' SOST'; }
  function form(f) { var o = {}; [].forEach.call(f.elements, function (e) { if (e.name) o[e.name] = e.value; }); return o; }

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
      if (store.mode !== 'demo') return;   // every remaining action is a DEMO action
      demoLoad();
      if (a === 'dreset') return demoReset();
      if (a === 'readall') { D.notes.forEach(function (n) { n.read = true; }); return commit(); }
      if (a === 'jstep') return jobStep(v2, false); if (a === 'jend') return jobStep(v2, true);
      if (a === 'pjob') return provJob(false); if (a === 'pcheat') return provJob(true); if (a === 'pexit') return provExit();
      if (a === 'batch17') return assetBatch17(); if (a === 'mine1') { newBlock(); return commit(T('New simulated block.', 'Nuevo bloque simulado.')); }
      if (a === 'atr' || a === 'aiss' || a === 'abur') { var inp = document.querySelector('[data-amt="' + v2 + '"]'); return assetOp(v2, { atr: 'transfer', aiss: 'issue', abur: 'burn' }[a], inp && inp.value); }
      if (a === 'bdep') return brDeposit($('bDep').value); if (a === 'bexit') return brExit($('bEx').value);
      if (a === 'bforge') return brForge(); if (a === 'bprove') return brProve(); if (a === 'breset') return brReset();
      if (a === 'rreg' || a === 'rver') { var fl = $('rFile').files[0]; if (!fl) return toast(T('Choose a file first.', 'Elige primero un archivo.'), 'bad');
        if (!crypto.subtle) return toast(T('This browser cannot hash files (needs HTTPS).', 'Este navegador no puede calcular el hash (requiere HTTPS).'), 'bad');
        hashFile(fl).then(function (hx) { if (a === 'rreg') return regAdd(fl.name, hx); var m = D.reg.filter(function (r) { return r.hash === hx; })[0];
          $('rOut').textContent = 'SHA-256 ' + hx + '\n' + (m ? '✓ ' + T('registered at block #', 'registrado en el bloque #') + num(m.h) + ' (DEMO)' : '✗ ' + T('not registered in this DEMO', 'no registrado en esta DEMO')); }); }
    });
    document.addEventListener('submit', function (e) {
      var f = e.target, o = form(f); e.preventDefault();
      if (f.id === 'fWatch') { var a = (o.a || '').trim().toLowerCase(); if (/^sost1[0-9a-f]{40}$/.test(a)) { store.watch = a; save(); } return liveAddr(a); }
      if (f.id === 'fExp') { var q = (o.q || '').trim(); if (!q) return; var c = U.nav.classify(q); if (!c) { $('eOut').textContent = T('Not a height, hash or address.', 'No es una altura, hash ni dirección.'); return; } location.href = U.nav.explorerHref(c.q); return; }
      if (store.mode !== 'demo') return; demoLoad();
      if (f.id === 'fJob') return jobOpen({ kind: o.kind, leaves: Math.max(16, Math.min(1048576, Math.floor(+o.leaves || 16))), prov: Math.max(1, Math.min(7, Math.floor(+o.prov || 1))), audit: Math.max(1, Math.min(50, Math.floor(+o.audit || 1))), tip: Math.max(0, +o.tip || 0), mode: o.mode, scen: o.scen });
      if (f.id === 'fProv') return provRegister(o.mode, Math.max(10, Math.floor(+o.bond || 10)));
      if (f.id === 'fAsset') return assetCreate({ sym: (o.sym || '').trim(), name: (o.name || '').trim(), dec: Math.floor(+o.dec), pol: +o.pol, max: Math.floor(+o.max), mint: Math.floor(+o.mint) });
      if (f.id === 'fSend') return wSend((o.to || '').trim().toLowerCase(), o.n);
    });
    document.addEventListener('input', function (e) { if (e.target.form && e.target.form.id === 'fJob') updQuote(); });
    root.addEventListener('hashchange', function () { route(); var m = $('dmain'); if (m) m.focus({ preventScroll: true }); if (innerWidth < 861) $('dsh').scrollIntoView({ block: 'start' }); });
    document.addEventListener('sost:lang', render);
    document.addEventListener('visibilitychange', function () { if (!document.hidden && store.mode === 'live') liveFetch(); });
    setInterval(function () { if (!document.hidden) { if (store.mode === 'live' || ['mining', 'explorer', 'aegis'].indexOf(cur) >= 0) liveFetch(); } }, 30000);
  }

  U.dash = { boot: function () { V.boot('ecosystem'); wire(); liveFetch(true); if (store.watch) liveAddr(store.watch); route(); }, _demo: function () { return demoLoad(); }, _store: store };
})(window);
