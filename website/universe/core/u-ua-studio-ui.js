// Universal Assets Studio — page glue (universal-assets.html). Ledger + rules live in u-ua-studio.js.
import * as U from './u-ua-studio.js?v=uas20261203a';

const V = window.SOSTU.v17p, t = (en, es) => V.t(en, es), esc = s => V.esc(String(s));
const $ = id => document.getElementById(id);
const NAMES = ['ISSUER', 'A', 'B', 'C'];
const LABEL = { ISSUER: ['Issuer', 'Emisor'], A: ['Holder A', 'Titular A'], B: ['Holder B', 'Titular B'], C: ['Holder C', 'Titular C'] };
const COL = ['#ffffff', '#7dd3fc', '#a7f3d0', '#f0abfc'];
const lab = n => t(...LABEL[n]);
const WHY = {   // plain-language reading of each node rejection code
  CONSERVATION: ['Units would appear from nothing: for every asset, the units going out must equal the units coming in.', 'Aparecerían unidades de la nada: para cada activo, las unidades que salen deben igualar a las que entran.'],
  CAP_EXCEEDED: ['Everything ever issued (burned units included) plus this issue would exceed the maximum supply.', 'Todo lo emitido (incluidas las unidades quemadas) más esta emisión superaría el suministro máximo.'],
  NO_AUTHORITY: ['Only a transaction that spends the asset’s ISSUE_AUTH output can create units, and this wallet does not hold it.', 'Solo una transacción que gasta la salida ISSUE_AUTH del activo puede crear unidades, y esta cartera no la tiene.'],
  NOT_REISSUABLE: ['The asset is FIXED: its whole supply was created at GENESIS and no unit can ever be added.', 'El activo es FIXED: todo su suministro se creó en GENESIS y nunca se puede añadir una unidad.'],
  GENESIS_SUPPLY: ['FIXED must create exactly the maximum at GENESIS; CAPPED_REISSUABLE between one base unit and the maximum.', 'FIXED debe crear exactamente el máximo en GENESIS; CAPPED_REISSUABLE entre una unidad base y el máximo.'],
  GENESIS_SHAPE: ['The creation transaction does not have the required structure.', 'La transacción de creación no tiene la estructura exigida.'],
  BAD_PAYLOAD: ['An amount or a definition field is out of range (amounts must be greater than zero).', 'Una cantidad o un campo de la definición está fuera de rango (las cantidades deben ser mayores que cero).'],
  SIGNATURE: ['The signer does not own an input: the signature would not verify.', 'El firmante no es dueño de una entrada: la firma no se verificaría.'],
};
const DONE = {   // what the chain did, per operation
  ASSET_GENESIS: ['A new asset exists. Its definition is written once and can never change; the units sit in the issuer’s address, and the asset_id comes from the transaction’s first input.', 'Existe un activo nuevo. Su definición se escribe una vez y nunca cambia; las unidades están en la dirección del emisor y el asset_id sale de la primera entrada de la transacción.'],
  ASSET_TRANSFER: ['The sender’s asset outputs were spent and new ones created for the recipient (and change for the sender). Units in = units out.', 'Se gastaron las salidas de activo del remitente y se crearon otras para el destinatario (y el cambio para el remitente). Unidades que entran = unidades que salen.'],
  ASSET_BURN: ['The units went into a burn output that can never be spent. Circulating supply went down for ever; the maximum and the issued total did not change.', 'Las unidades fueron a una salida de quema que nunca se puede gastar. El suministro en circulación bajó para siempre; el máximo y el total emitido no cambian.'],
  ASSET_ISSUE: ['The ISSUE_AUTH output was spent and new units created, within the maximum.', 'Se gastó la salida ISSUE_AUTH y se crearon unidades nuevas, dentro del máximo.'],
};

let L, aid = null, def = null, op = 'TRANSFER', busy = false;
const mode = () => document.body.dataset.uamode === 'adv';

function design() {
  const dec = Math.max(0, Math.min(18, parseInt($('sDec').value || '0', 10) || 0)), mx = BigInt(Math.max(1, parseInt($('sMax').value || '1', 10) || 1));
  return { symbol: $('sSym').value.trim(), name: $('sName').value.trim(), decimals: dec, policy: +$('sPol').value, max: mx * 10n ** BigInt(dec) };
}
async function reset() {
  L = U.createLedger(NAMES); aid = null; def = null;
  for (const n of NAMES) await U.fund(L, n, U.RULES.STOCKS_PER_SOST);   // 1 virtual SOST each, for fees and dust
  ['sSym', 'sName', 'sDec', 'sPol', 'sMax'].forEach(i => { $(i).disabled = false; });
  result(null); draw(); push();
}
function push(opName, to) {   // reflect the ledger on the 3D platform
  const api = window.__ua3d, has3d = !!(api && api.ledger);
  if (!aid) { document.dispatchEvent(new CustomEvent('ua:ledger', { detail: { total: 0 } })); if (has3d) api.ledger(null); return; }
  const st = L.assets.get(aid), b = U.balances(L, aid);
  try {   // share the holders with the Investment section's distribution demo (plain numbers, display only)
    const sc = 10 ** def.decimals, rows = NAMES.map(n => [n, Number(b[n].amt) / sc]);
    document.dispatchEvent(new CustomEvent('ua:ledger', { detail: { symbol: def.symbol, decimals: def.decimals, rows, total: rows.reduce((a, r) => a + r[1], 0) } }));
  } catch (e) { /* display only */ }
  if (!has3d) return;
  api.ledger({ max: st.def.max, issued: st.issued, burned: st.burned, balances: NAMES.map(n => b[n].amt), op: opName, to, label: opName || 'STUDIO' });
}
function fu(v) { return U.fmtUnits(v, def ? def.decimals : 0); }

function draw() {
  if (!L) return;
  const d = def || design(), st = aid ? L.assets.get(aid) : null, adv = mode();
  const pol = d.policy ? 'CAPPED_REISSUABLE' : 'FIXED', b = aid ? U.balances(L, aid) : null;
  const authOwner = b ? NAMES.find(n => b[n].auth) : null;
  const cells = [
    [t('Symbol', 'Símbolo'), esc(d.symbol || '—')], [t('Policy', 'Política'), pol],
    [t('Maximum supply', 'Suministro máximo'), U.fmtUnits(d.max, d.decimals)],
    [t('Issued', 'Emitido'), st ? fu(st.issued) : '0'], [t('Burned', 'Quemado'), st ? fu(st.burned) : '0'],
    [t('In circulation', 'En circulación'), st ? fu(st.issued - st.burned) : '0'],
    [t('Still issuable', 'Aún emitible'), st ? (d.policy && authOwner ? fu(st.def.max - st.issued) : '0 · ' + (d.policy ? t('sealed', 'sellado') : 'FIXED')) : '—'],
    [t('Issuance authority', 'Autoridad de emisión'), !st ? '—' : d.policy ? (authOwner ? lab(authOwner) : t('none (sealed for ever)', 'ninguna (sellado para siempre)')) : t('none (FIXED)', 'ninguna (FIXED)')],
  ];
  let html = cells.map(([k, v]) => `<span>${k}<b>${v}</b></span>`).join('');
  if (st) html += `<span class="wide">asset_id<code>${adv ? aid : aid.slice(0, 24) + '…'}</code></span><span class="wide">${t('Genesis txid', 'Txid de génesis')}<code>${adv ? st.genesisTxid : st.genesisTxid.slice(0, 24) + '…'}</code></span>`;
  if (st && adv) html += `<span class="wide">${t('Base units', 'Unidades base')}<code>max_supply ${st.def.max} · issued ${st.issued} · burned ${st.burned} · 1 ${t('unit', 'unidad')} = 10^${d.decimals}</code></span>`;
  $('uasAsset').innerHTML = html;
  $('uasGen').hidden = !!aid; $('uasMintL').hidden = !d.policy;
  if (!$('uasMint').value || !d.policy) $('uasMint').value = U.fmtUnits(d.policy ? d.max / 2n || 1n : d.max, d.decimals).replace(/,/g, '');
  // holders
  const tot = st ? st.issued - st.burned : 0n;
  $('uasHolders').innerHTML = NAMES.map((n, k) => { const w = b ? b[n] : { amt: 0n, sost: U.RULES.STOCKS_PER_SOST, auth: false };
    const pct = tot > 0n ? Number(w.amt * 10000n / tot) / 100 : 0;
    return `<div class="uas-h"><i style="background:${COL[k]}"></i><span>${lab(n)}${w.auth ? ' 🔑' : ''}</span><b>${b ? fu(w.amt) : '0'} ${esc(d.symbol)}</b>
      <div class="bar"><span style="width:${pct}%;background:${COL[k]}"></span></div>${adv ? `<small>${U.fmtSost(w.sost)} SOST ${t('for fees', 'para comisiones')} · ${pct.toFixed(2)} %</small>` : ''}</div>`; }).join('');
  // operation form
  document.querySelectorAll('#uasOps [data-op]').forEach(x => x.setAttribute('aria-selected', String(x.dataset.op === op)));
  $('uasToL').hidden = op !== 'TRANSFER'; $('uasKeepL').hidden = op !== 'ISSUE';
  $('uasRun').disabled = !aid || busy; document.querySelectorAll('.uas-bad button').forEach(x => { x.disabled = !aid || busy; });
  $('uasHint').textContent = !aid ? t('Create the asset first (GENESIS).', 'Primero crea el activo (GENESIS).')
    : op === 'TRANSFER' ? t('Moves units to another wallet; only the sender signs.', 'Mueve unidades a otra cartera; solo firma el remitente.')
    : op === 'BURN' ? t('Destroys units for ever. The maximum supply does not change.', 'Destruye unidades para siempre. El suministro máximo no cambia.')
    : d.policy ? t('Creates new units; needs the ISSUE_AUTH output (🔑).', 'Crea unidades nuevas; necesita la salida ISSUE_AUTH (🔑).') : t('FIXED asset: try it and see the node refuse it.', 'Activo FIXED: pruébalo y verás que el nodo lo rechaza.');
  // history
  $('uasHist').innerHTML = L.history.length ? L.history.slice().reverse().map(r => {
    const tx = r.tx, outs = adv ? '\n' + tx.outputs.map((o, v) => `  out[${v}] ${o.type.padEnd(22)} ${lab(o.owner).padEnd(10)} ${String(o.stocks).padStart(9)} stocks${o.payload ? ' · ' + o.payload.slice(0, o.type === 'OUT_ASSET_GENESIS_DEF' ? 40 : 80) + (o.type === 'OUT_ASSET_GENESIS_DEF' ? '…' : '') : ''}`).join('\n') : '';
    return `<div class="uas-tx ${r.ok ? '' : 'bad'}"><span>${r.ok ? '#' + r.height : t('rejected', 'rechazada')}</span><b>${r.type}</b><span>${esc(r.summary || '')}</span><em style="color:${r.ok ? '#6ee7b7' : '#fca5a5'}">${r.ok ? 'OK' : r.code}</em>
      ${adv ? `<div class="outs">txid ${r.txid}${r.ok ? '' : ' ' + t('(not in any block)', '(en ningún bloque)')}${outs}</div>` : ''}</div>`; }).join('')
    : `<p class="uas-hint">${t('No transactions yet.', 'Aún no hay transacciones.')}</p>`;
}
function result(r, extra) {
  const el = $('uasRes');
  if (!r) { el.className = 'uas-res'; el.innerHTML = t('Design the asset in the form above, then press GENESIS.', 'Diseña el activo en el formulario de arriba y pulsa GENESIS.'); return; }
  if (r.wallet) { el.className = 'uas-res bad'; el.innerHTML = `✗ <b>${t('The wallet refuses to build it', 'La cartera se niega a construirla')}</b>: <code>${esc(r.wallet)}</code>. ${extra || ''}`; return; }
  el.className = 'uas-res ' + (r.ok ? 'ok' : 'bad');
  el.innerHTML = r.ok ? `✓ <b>${t('Accepted', 'Aceptada')}</b> · ${t('virtual block', 'bloque virtual')} #${r.height} · <code>${r.type}</code><br>${t(...DONE[r.type])}`
    : `✗ <b>${t('Rejected by every node', 'Rechazada por todos los nodos')}</b> · <code>${r.code}: ${esc(U.CODES[r.code] || (r.code === 'SIGNATURE' ? 'input not owned by signer' : r.code))}</code><br>${WHY[r.code] ? t(...WHY[r.code]) : ''} ${extra || ''}`;
}
async function run(build, summary, opName, to) {
  if (busy) return; busy = true; draw();
  try { let tx; try { tx = build(); } catch (e) { if (e instanceof U.WalletError) { result({ wallet: e.message }, summary.walletNote || ''); return; } throw e; }
    const r = await U.submit(L, tx); r.summary = summary.text; if (r.ok && r.aid) aid = r.aid;
    result(r, summary.note || ''); if (r.ok) push(opName, to);
  } finally { busy = false; draw(); }
}
function amount(str) {
  const p = U.parseUnits(str, def.decimals);
  if (p.err) { result({ wallet: t('amount: ', 'cantidad: ') + p.err }, t(`${esc(def.symbol)} has ${def.decimals} decimals: amounts are whole numbers of base units and are never rounded.`, `${esc(def.symbol)} tiene ${def.decimals} decimales: las cantidades son números enteros de unidades base y nunca se redondean.`)); return null; }
  if (p.v === 0n) { result({ wallet: t('amount must be > 0', 'la cantidad debe ser > 0') }); return null; }
  return p.v;
}

async function genesis() {
  const d = design();
  if (!d.symbol) { result({ wallet: t('symbol is required', 'el símbolo es obligatorio') }); return; }
  if (d.max > U.RULES.CEILING) { result({ wallet: t('maximum supply × 10^decimals exceeds 2^62 base units', 'suministro máximo × 10^decimales supera 2^62 unidades base') }); return; }
  let mint = d.max;
  if (d.policy) { const p = U.parseUnits($('uasMint').value, d.decimals); if (p.err || p.v === 0n) { result({ wallet: t('initial units: ', 'unidades iniciales: ') + (p.err || '0') }); return; } mint = p.v; }
  def = d; ['sSym', 'sName', 'sDec', 'sPol', 'sMax'].forEach(i => { $(i).disabled = true; });
  await run(() => U.buildGenesis(L, 'ISSUER', d, mint), { text: `${lab('ISSUER')}: ${fu(mint)} ${d.symbol}`, note: mint > d.max ? '' : '' }, 'GENESIS', 0);
  if (!aid) { def = null; ['sSym', 'sName', 'sDec', 'sPol', 'sMax'].forEach(i => { $(i).disabled = false; }); }
}
async function execute() {
  const from = $('uasFrom').value, to = $('uasTo').value, v = amount($('uasAmt').value); if (v == null) return;
  if (op === 'TRANSFER') {
    if (from === to) { result({ wallet: t('sender and recipient are the same wallet', 'remitente y destinatario son la misma cartera') }); return; }
    await run(() => U.buildTransfer(L, aid, from, to, v), { text: `${lab(from)} → ${lab(to)}: ${fu(v)} ${def.symbol}`,
      walletNote: t('Even a hand-crafted transaction would be rejected: try “Send more than you hold”.', 'Incluso una transacción hecha a mano sería rechazada: prueba «Enviar más de lo que tienes».') }, 'TRANSFER', NAMES.indexOf(to));
  } else if (op === 'BURN') await run(() => U.buildTransfer(L, aid, from, null, v, true), { text: `${lab(from)} ${t('burns', 'quema')} ${fu(v)} ${def.symbol}` }, 'BURN');
  else await run(() => U.buildIssue(L, aid, from, v, $('uasKeep').checked), { text: `${lab(from)} ${t('issues', 'emite')} ${fu(v)} ${def.symbol}${$('uasKeep').checked ? '' : ' · ' + t('authority sealed', 'autoridad sellada')}` }, 'ISSUE', NAMES.indexOf(from));
}
async function bad(kind) {
  const st = L.assets.get(aid), b = U.balances(L, aid);
  if (kind === 'over') { const holder = NAMES.find(n => b[n].amt > 0n) || 'ISSUER', want = b[holder].amt + 10n ** BigInt(def.decimals);
    await run(() => U.buildForgedTransfer(L, aid, holder, holder === 'A' ? 'B' : 'A', want), { text: `${lab(holder)} → ${t('claims', 'declara')} ${fu(want)} ${def.symbol} (${t('holds', 'tiene')} ${fu(b[holder].amt)})`,
      note: t('The wallet would never build this; it was hand-crafted to show that the nodes refuse it anyway.', 'La cartera nunca construiría esto; se ha hecho a mano para mostrar que los nodos lo rechazan igualmente.') }); }
  else if (kind === 'cap') { const who = NAMES.find(n => b[n].auth) || 'ISSUER', want = st.def.max - st.issued + 10n ** BigInt(def.decimals);
    await run(() => U.buildIssue(L, aid, who, want, true), { text: `${lab(who)} ${t('issues', 'emite')} ${fu(want)} ${def.symbol} (${t('room left', 'hueco restante')} ${fu(st.def.max - st.issued)})` }); }
  else if (kind === 'noauth') await run(() => U.buildIssue(L, aid, 'A', 10n ** BigInt(def.decimals), true), { text: `${lab('A')} ${t('issues', 'emite')} 1 ${def.symbol}` });
  else if (kind === 'dec') { const s = '1.' + '5'.repeat(def.decimals + 1); $('uasAmt').value = s; amount(s); }
}

function fillSelects() {
  const o = n => `<option value="${n}">${lab(n)}</option>`;
  const f = $('uasFrom').value || 'ISSUER', to = $('uasTo').value || 'A';
  $('uasFrom').innerHTML = NAMES.map(o).join(''); $('uasTo').innerHTML = NAMES.map(o).join(''); $('uasFrom').value = f; $('uasTo').value = to;
}
function setMode(m) { document.body.dataset.uamode = m; document.querySelectorAll('.uas-mode button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.mode === m))); try { localStorage.setItem('ua-mode', m); } catch (e) {} draw(); }

export async function init() {
  if (!(window.crypto && crypto.subtle)) { $('uasRes').textContent = t('The Studio needs a secure (https) page for SHA-256.', 'El Studio necesita una página segura (https) para SHA-256.'); return; }
  document.querySelectorAll('.uas-mode button').forEach(x => x.addEventListener('click', () => setMode(x.dataset.mode)));
  let m = 'basic'; try { m = localStorage.getItem('ua-mode') || 'basic'; } catch (e) {} setMode(m);
  document.querySelectorAll('#uasOps [data-op]').forEach(x => x.addEventListener('click', () => { op = x.dataset.op; draw(); }));
  $('uasGenesis').addEventListener('click', genesis); $('uasRun').addEventListener('click', execute); $('uasReset').addEventListener('click', reset);
  document.querySelectorAll('.uas-bad button').forEach(x => x.addEventListener('click', () => bad(x.dataset.bad)));
  ['sSym', 'sName', 'sDec', 'sPol', 'sMax'].forEach(i => $(i).addEventListener('input', () => { if (!aid) { $('uasMint').value = ''; draw(); } }));
  document.addEventListener('ua:example', () => reset());
  document.addEventListener('ua:3d', () => push());
  document.addEventListener('sost:lang', () => { fillSelects(); draw(); if (!aid) result(null); });
  fillSelects(); await reset();
}
