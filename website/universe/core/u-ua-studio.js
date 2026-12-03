// Universal Assets Studio — an in-browser, VIRTUAL ledger that follows the real native-asset rules of the V17
// candidate. Nothing here touches a node, a key or the network: wallets, coins and txids are simulated.
// Sources mirrored (sost-core):
//   include/sost/native_assets.h            limits, asset_id = SHA-256(first input txid || vout LE), payloads
//   include/sost/native_assets_validation.h validate_asset_tx (ported 1:1 below: same checks, same order, same codes)
//   src/wallet.cpp                           how the wallet builds GENESIS / TRANSFER / BURN / ISSUE transactions
//   src/sost-cli.cpp                         dust 10,000 stocks per asset output, fee = 700 B x 10 stocks/B = 7,000 stocks
// Not modelled: signatures (the signer must own every input), block assembly, the per-block cap of 16 new assets,
// the activation gate (Universal Assets is OFF on mainnet; this demo behaves as if it were open).

export const RULES = {
  SYMBOL_MAX: 12, NAME_MAX: 32, DECIMALS_MAX: 18, CEILING: 2n ** 62n,
  DUST: 10000n,            // stocks carried by every asset output (SOST-side dust floor used by the wallet)
  FEE: 7000n,              // stocks: the CLI's fee for an asset transaction (calculate_fee(700) at 10 stocks/byte)
  STOCKS_PER_SOST: 100000000n,
};
export const CODES = {   // asset_tx_result_str(), verbatim
  OK: 'OK', NOT_ACTIVE: 'native assets not active at height', BAD_PAYLOAD: 'malformed asset payload',
  GENESIS_DUP: 'duplicate asset genesis', GENESIS_SHAPE: 'bad genesis structure', GENESIS_SUPPLY: 'genesis mint vs cap mismatch',
  UNKNOWN_ASSET: 'unknown asset', NOT_REISSUABLE: 'asset is not reissuable', NO_AUTHORITY: 'issue without issuance authority',
  CAP_EXCEEDED: 'issue exceeds max supply', CONSERVATION: 'asset conservation violated', BURN_SHAPE: 'burn without positive burn output',
  ASSET_SOST_CONFUSION: 'asset/SOST value confusion', OVERFLOW_: 'amount overflow / over ceiling', MIXED_TYPES: 'disallowed type mix for this tx_type',
  MISSING_INPUT: 'asset tx input not confirmed (asset txs need confirmed inputs)', GENESIS_FEE: 'asset genesis fee below the public minimum',
};
const T = { GENESIS: 'ASSET_GENESIS', ISSUE: 'ASSET_ISSUE', TRANSFER: 'ASSET_TRANSFER', BURN: 'ASSET_BURN' };
const O = { SOST: 'OUT_TRANSFER', AMT: 'OUT_ASSET_TRANSFER', AUTH: 'OUT_ASSET_ISSUE_AUTH', BURN: 'OUT_ASSET_BURN', DEF: 'OUT_ASSET_GENESIS_DEF' };

// ---------- helpers ----------
const enc = new TextEncoder();
export const hex = b => Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
async function sha256(bytes) { return new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)); }
function le(v, n) { const o = new Uint8Array(n); let x = BigInt(v); for (let i = 0; i < n; i++) { o[i] = Number(x & 255n); x >>= 8n; } return o; }
function cat(...a) { const n = a.reduce((s, x) => s + x.length, 0), o = new Uint8Array(n); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; }
const unhex = h => Uint8Array.from(h.match(/../g).map(x => parseInt(x, 16)));
export async function assetIdOf(txidHex, vout) { return hex(await sha256(cat(unhex(txidHex), le(vout, 4)))); }
export function serializeDef(d) {   // [ver][symlen][sym][namelen][name][decimals][policy][max_supply LE8][manifest 32]
  const s = enc.encode(d.symbol), n = enc.encode(d.name);
  return cat(Uint8Array.of(1, s.length), s, Uint8Array.of(n.length), n, Uint8Array.of(d.decimals, d.policy), le(d.max, 8), new Uint8Array(32));
}
export const amtPayload = (aid, a) => aid + hex(le(a, 8));
// whole units ("1,250.5") -> base units, exactly; never rounds: too many decimals is an error
export function parseUnits(str, dec) {
  const s = String(str).trim().replace(/[\s,_]/g, '');
  if (!/^\d+(\.\d+)?$/.test(s)) return { err: 'not a number' };
  const [i, f = ''] = s.split('.');
  if (f.length > dec) return { err: dec === 0 ? 'no decimals allowed' : 'more than ' + dec + ' decimals' };
  return { v: BigInt(i) * 10n ** BigInt(dec) + BigInt((f + '0'.repeat(dec)).slice(0, dec) || '0') };
}
export function fmtUnits(v, dec) {
  const neg = v < 0n; let x = neg ? -v : v; const p = 10n ** BigInt(dec), i = x / p, f = x % p;
  const fs = dec ? f.toString().padStart(dec, '0').replace(/0+$/, '') : '';
  return (neg ? '−' : '') + i.toLocaleString('en') + (fs ? '.' + fs : '');
}
export const fmtSost = st => { const i = st / RULES.STOCKS_PER_SOST, f = (st % RULES.STOCKS_PER_SOST).toString().padStart(8, '0'); return i + '.' + f; };

// ---------- the virtual chain ----------
export function createLedger(names) {
  return { height: 0, utxos: new Map(), assets: new Map(), history: [], names, seq: 0 };
}
const key = (txid, vout) => txid + ':' + vout;
async function txidOf(L, tx) {   // simulated txid: SHA-256 over a canonical text form + a sequence number (not the real serialization)
  const s = JSON.stringify([tx.type, tx.inputs.map(i => i.txid + ':' + i.vout), tx.outputs.map(o => [o.type, o.owner, String(o.stocks), o.payload || '']), ++L.seq]);
  return hex(await sha256(enc.encode(s)));
}
export async function fund(L, owner, stocks) {   // a plain SOST coin for each wallet (virtual faucet, before the demo starts)
  const tx = { type: 'COINBASE', inputs: [], outputs: [{ type: O.SOST, owner, stocks }] };
  const txid = await txidOf(L, tx); L.utxos.set(key(txid, 0), { txid, vout: 0, ...tx.outputs[0] });
}
const decAmt = p => ({ aid: p.slice(0, 64), amt: (() => { let v = 0n; for (let i = 7; i >= 0; i--) v = (v << 8n) | BigInt(parseInt(p.substr(64 + i * 2, 2), 16)); return v; })() });

// validate_asset_tx(), ported: same order of checks, same result codes. `aidNew` is what compute_asset_id gives.
export async function validateAssetTx(L, tx) {
  const tt = tx.type; let sostIn = 0n, sostOut = 0n;
  for (const o of tx.outputs) if (o.stocks > 0n) sostOut += o.stocks;
  const inAmt = new Map(), authSpent = new Map(), add = (m, k, v) => m.set(k, (m.get(k) || 0n) + v);
  for (const i of tx.inputs) {
    const u = L.utxos.get(key(i.txid, i.vout)); if (!u) return 'MISSING_INPUT';
    if (u.stocks > 0n) sostIn += u.stocks;
    if (u.type === O.AMT) { const { aid, amt } = decAmt(u.payload); add(inAmt, aid, amt); if (inAmt.get(aid) > RULES.CEILING) return 'OVERFLOW_'; }
    else if (u.type === O.AUTH) authSpent.set(u.payload, (authSpent.get(u.payload) || 0) + 1);
  }
  const outAmt = new Map(), burnAmt = new Map(), authCreated = new Map(); let defCount = 0, gdef = null;
  for (const o of tx.outputs) {
    if (o.type === O.AMT) { const { aid, amt } = decAmt(o.payload); if (amt === 0n || amt > RULES.CEILING) return 'BAD_PAYLOAD'; if (o.stocks < 1n) return 'ASSET_SOST_CONFUSION'; add(outAmt, aid, amt); if (outAmt.get(aid) > RULES.CEILING) return 'OVERFLOW_'; }
    else if (o.type === O.BURN) { const { aid, amt } = decAmt(o.payload); if (amt === 0n || amt > RULES.CEILING) return 'BAD_PAYLOAD'; add(burnAmt, aid, amt); if (burnAmt.get(aid) > RULES.CEILING) return 'OVERFLOW_'; }
    else if (o.type === O.AUTH) { if (o.stocks < 1n) return 'ASSET_SOST_CONFUSION'; authCreated.set(o.payload, (authCreated.get(o.payload) || 0) + 1); }
    else if (o.type === O.DEF) { const d = o.def; if (!d || d.symbol.length > RULES.SYMBOL_MAX || d.name.length > RULES.NAME_MAX || d.decimals > RULES.DECIMALS_MAX || d.max === 0n || d.max > RULES.CEILING) return 'BAD_PAYLOAD'; defCount++; gdef = d; }
  }
  if (tt === T.GENESIS) {
    if (sostIn < sostOut) return 'GENESIS_FEE';   // public mode: inputs must cover outputs (special minimum = 0)
    if (defCount !== 1 || !tx.inputs.length || inAmt.size || authSpent.size || burnAmt.size) return 'GENESIS_SHAPE';
    const id = await assetIdOf(tx.inputs[0].txid, tx.inputs[0].vout);
    if (L.assets.has(id)) return 'GENESIS_DUP';
    for (const k of outAmt.keys()) if (k !== id) return 'GENESIS_SHAPE';
    for (const k of authCreated.keys()) if (k !== id) return 'GENESIS_SHAPE';
    const mint = outAmt.get(id) || 0n;
    if (mint === 0n || mint > gdef.max) return 'GENESIS_SUPPLY';
    if (gdef.policy === 0) { if (mint !== gdef.max) return 'GENESIS_SUPPLY'; if (authCreated.has(id)) return 'GENESIS_SHAPE'; }
    else if (authCreated.get(id) !== 1) return 'GENESIS_SHAPE';
    return 'OK';
  }
  if (tt === T.ISSUE) {
    if (defCount || burnAmt.size) return 'MIXED_TYPES';
    if (outAmt.size !== 1) return 'GENESIS_SHAPE';
    const [id, mint] = [...outAmt][0], st = L.assets.get(id);
    if (!st) return 'UNKNOWN_ASSET';
    if (st.def.policy !== 1) return 'NOT_REISSUABLE';
    if (!(authSpent.get(id) >= 1)) return 'NO_AUTHORITY';
    if (authSpent.size !== 1 || authSpent.get(id) !== 1 || inAmt.size) return 'MIXED_TYPES';
    if ((authCreated.get(id) || 0) > 1) return 'GENESIS_SHAPE';
    for (const k of authCreated.keys()) if (k !== id) return 'MIXED_TYPES';
    const after = st.issued + mint;
    if (after > st.def.max) return 'CAP_EXCEEDED';
    if (after > RULES.CEILING) return 'OVERFLOW_';
    return 'OK';
  }
  if (tt === T.TRANSFER) {
    if (defCount || burnAmt.size || authCreated.size || authSpent.size) return 'MIXED_TYPES';
    if (!inAmt.size) return 'CONSERVATION';
    for (const id of new Set([...inAmt.keys(), ...outAmt.keys()])) if ((inAmt.get(id) || 0n) !== (outAmt.get(id) || 0n)) return 'CONSERVATION';
    return 'OK';
  }
  // BURN
  if (defCount || authCreated.size || authSpent.size) return 'MIXED_TYPES';
  if (burnAmt.size !== 1) return 'BURN_SHAPE';
  let anyBurn = false;
  for (const id of new Set([...inAmt.keys(), ...outAmt.keys(), ...burnAmt.keys()])) {
    const vi = inAmt.get(id) || 0n, vo = outAmt.get(id) || 0n, vb = burnAmt.get(id) || 0n;
    if (vb > 0n) { anyBurn = true; if (!L.assets.has(id)) return 'UNKNOWN_ASSET'; }
    if (vi !== vo + vb) return 'CONSERVATION';
  }
  return anyBurn ? 'OK' : 'BURN_SHAPE';
}
// SOST side (standard machinery): signer owns every input, inputs >= outputs, fee >= relay floor
function sostSide(L, tx, signer) {
  let i = 0n, o = 0n;
  for (const x of tx.inputs) { const u = L.utxos.get(key(x.txid, x.vout)); if (!u) return 'MISSING_INPUT'; if (u.owner !== signer) return 'SIGNATURE'; i += u.stocks; }
  for (const x of tx.outputs) o += x.stocks;
  if (i < o) return 'SOST_VALUE'; return null;
}

// ---------- wallet: coin selection like src/wallet.cpp ----------
export function balances(L, aid) {
  const b = {}; for (const n of L.names) b[n] = { sost: 0n, amt: 0n, auth: false };
  for (const u of L.utxos.values()) { const w = b[u.owner]; if (!w) continue;
    if (u.type === O.SOST) w.sost += u.stocks;
    else if (u.type === O.AMT && aid && u.payload.startsWith(aid)) w.amt += decAmt(u.payload).amt;
    else if (u.type === O.AUTH && u.payload === aid) w.auth = true; }
  return b;
}
function pick(L, owner, pred, need, val) {   // smallest set of owner's coins (largest first) covering `need`
  const c = [...L.utxos.values()].filter(u => u.owner === owner && pred(u)).sort((a, b) => (val(b) > val(a) ? 1 : -1)), s = []; let t = 0n;
  for (const u of c) { if (t >= need) break; s.push(u); t += val(u); } return { s, t };
}
const sostPick = (L, owner, need) => pick(L, owner, u => u.type === O.SOST, need, u => u.stocks);
export class WalletError extends Error {}

export function buildGenesis(L, owner, def, mint) {
  const nOut = def.policy === 1 ? 3n : 2n, need = RULES.FEE + RULES.DUST * nOut, p = sostPick(L, owner, need);
  if (p.t < need) throw new WalletError('insufficient SOST for genesis fee+dust');
  return { type: T.GENESIS, signer: owner, inputs: p.s.map(u => ({ txid: u.txid, vout: u.vout })), pending: { def, mint, change: p.t - need, owner } };
}
async function finishGenesis(tx) {   // outputs embed the asset_id, derived from the first input's outpoint
  const { def, mint, change, owner } = tx.pending, aid = await assetIdOf(tx.inputs[0].txid, tx.inputs[0].vout);
  tx.outputs = [{ type: O.DEF, owner, stocks: RULES.DUST, def, payload: hex(serializeDef(def)) }, { type: O.AMT, owner, stocks: RULES.DUST, payload: amtPayload(aid, mint) }];
  if (def.policy === 1) tx.outputs.push({ type: O.AUTH, owner, stocks: RULES.DUST, payload: aid });
  if (change > 0n) tx.outputs.push({ type: O.SOST, owner, stocks: change });
  tx.aid = aid; return tx;
}
export function buildTransfer(L, aid, from, to, amount, burn) {
  const a = pick(L, from, u => u.type === O.AMT && u.payload.startsWith(aid), amount, u => decAmt(u.payload).amt);
  if (a.t < amount) throw new WalletError('insufficient asset balance');
  const change = a.t - amount, nOut = 1n + (change > 0n ? 1n : 0n), dustIn = a.s.reduce((s, u) => s + u.stocks, 0n);
  let needSost = RULES.FEE + RULES.DUST * nOut - dustIn; const p = needSost > 0n ? sostPick(L, from, needSost) : { s: [], t: 0n };
  if (needSost > 0n && p.t < needSost) throw new WalletError('insufficient SOST for fee+dust');
  const outs = [burn ? { type: O.BURN, owner: from, stocks: RULES.DUST, payload: amtPayload(aid, amount) } : { type: O.AMT, owner: to, stocks: RULES.DUST, payload: amtPayload(aid, amount) }];
  if (change > 0n) outs.push({ type: O.AMT, owner: from, stocks: RULES.DUST, payload: amtPayload(aid, change) });
  const sc = dustIn + p.t - RULES.DUST * nOut - RULES.FEE; if (sc > 0n) outs.push({ type: O.SOST, owner: from, stocks: sc });
  return { type: burn ? T.BURN : T.TRANSFER, signer: from, inputs: [...a.s, ...p.s].map(u => ({ txid: u.txid, vout: u.vout })), outputs: outs };
}
export function buildIssue(L, aid, owner, amount, keepAuth) {
  const auth = [...L.utxos.values()].find(u => u.owner === owner && u.type === O.AUTH && u.payload === aid);
  const nOut = keepAuth ? 2n : 1n, need = RULES.FEE + RULES.DUST * nOut - (auth ? auth.stocks : 0n), p = sostPick(L, owner, need);
  if (p.t < need) throw new WalletError('insufficient SOST for fee+dust');
  const outs = [{ type: O.AMT, owner, stocks: RULES.DUST, payload: amtPayload(aid, amount) }];
  if (keepAuth && auth) outs.push({ type: O.AUTH, owner, stocks: RULES.DUST, payload: aid });
  const sc = p.t + (auth ? auth.stocks : 0n) - RULES.DUST * BigInt(outs.length) - RULES.FEE; if (sc > 0n) outs.push({ type: O.SOST, owner, stocks: sc });
  return { type: T.ISSUE, signer: owner, inputs: [...(auth ? [auth] : []), ...p.s].map(u => ({ txid: u.txid, vout: u.vout })), outputs: outs, noAuth: !auth };
}
// a hand-crafted transfer that claims more units than its inputs hold (what a wallet refuses to build)
export function buildForgedTransfer(L, aid, from, to, amount) {
  const a = pick(L, from, u => u.type === O.AMT && u.payload.startsWith(aid), 1n << 62n, u => decAmt(u.payload).amt), p = sostPick(L, from, RULES.FEE + RULES.DUST);
  return { type: T.TRANSFER, signer: from, inputs: [...a.s, ...p.s].map(u => ({ txid: u.txid, vout: u.vout })), outputs: [{ type: O.AMT, owner: to, stocks: RULES.DUST, payload: amtPayload(aid, amount) }], forged: true };
}

// submit: SOST side + asset validator; on OK the virtual block applies it (spend inputs, create outputs, update the index)
export async function submit(L, tx) {
  if (tx.pending) await finishGenesis(tx);
  const s = sostSide(L, tx, tx.signer), code = s || await validateAssetTx(L, tx), txid = await txidOf(L, tx);
  const rec = { txid, type: tx.type, signer: tx.signer, code, ok: code === 'OK', tx, height: null };
  if (rec.ok) {
    rec.height = ++L.height;
    for (const i of tx.inputs) L.utxos.delete(key(i.txid, i.vout));
    tx.outputs.forEach((o, v) => { if (o.type !== O.DEF && o.type !== O.BURN) L.utxos.set(key(txid, v), { txid, vout: v, ...o }); });   // DEF/BURN outputs are not spendable
    if (tx.type === T.GENESIS) { const mint = decAmt(tx.outputs[1].payload).amt; L.assets.set(tx.aid, { def: tx.outputs[0].def, issued: mint, burned: 0n, genesisTxid: txid }); rec.aid = tx.aid; }
    if (tx.type === T.ISSUE) { const { aid, amt } = decAmt(tx.outputs[0].payload); L.assets.get(aid).issued += amt; }
    if (tx.type === T.BURN) { const { aid, amt } = decAmt(tx.outputs[0].payload); L.assets.get(aid).burned += amt; }
  }
  L.history.push(rec); return rec;
}
export const OUT = O, TX = T;
