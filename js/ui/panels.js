/*
 * Everything around the phone: flow tabs and step note, window fit, session lights, the live trace,
 * the message inspector, the market monitor, balances and flow of funds, the FIX feed and the flow reference.
 */

function renderRail() {
  $('rail').innerHTML = STEPS.map((s, i) => {
    const open = i === 0 || S.done[i - 1];
    const st = S.step === i ? 'ACTIVE' : S.done[i] ? 'DONE' : open ? 'READY' : 'LOCKED';
    const cls = [S.done[i] ? 'done' : '', S.step === i ? 'on' : ''].join(' ');
    return `<button class="flow-tab ${cls}" data-act="goStep" data-arg="${i}" ${open ? '' : 'disabled'} aria-current="${S.step === i ? 'step' : 'false'}"><span class="k">${i + 1}</span><span class="t">${s.t}</span><span class="s">${st}</span><span class="d">${s.d}</span></button>`;
  }).join('');
}
const renderNote = () => { $('stepNote').innerHTML = STEPS[S.step].note; };
/**
 * Size the top row to the window (CSS var --fit). Where the CSS floor makes the trace run past the
 * bottom of the window, pad the end of the trace by that much, so the newest message, scrolled to
 * the end, still sits above the fold. Only when the trace starts on the first screen: in a stacked
 * (narrow) layout the reader scrolls down to it anyway, so it gets no pad.
 */
function fitTop() {
  const w = $('seqWrap'), atEnd = w.scrollTop + w.clientHeight >= w.scrollHeight - 4;
  document.documentElement.style.setProperty('--fit', Math.round(innerHeight - document.querySelector('.grid-a').offsetTop - 24) + 'px');
  const r = w.getBoundingClientRect(), top = r.top + scrollY, below = r.bottom + scrollY - innerHeight;
  const pad = top < innerHeight / 2 ? Math.min(Math.max(0, Math.ceil(below) + 12), Math.round(r.height / 2)) : 0;
  $('seqPad').style.height = pad + 'px';
  if (atEnd) w.scrollTop = w.scrollHeight;
}
function renderLights() {
  const L = [['REST API', S.restOn], ['Webhooks', S.hookOn], ['FIX market data', S.mdOn], ['FIX order entry', S.oeOn]];
  $('lights').innerHTML = L.map(([n, on]) => `<span class="${on ? 'on' : ''}"><i></i>${n}</span>`).join('');
}

/* Live trace */
const DASHED = /^(Return|35=8|35=W|35=X|35=y|ONBOARDING_|Receipt|MFA passed|Portfolio refreshed|Crypto account ready|Buying power updated)/;
function renderSeq(animate) {
  const wrap = $('seqWrap'), svg = $('seq');
  $('seqEmpty').hidden = S.events.length > 0;
  $('evCount').textContent = S.events.length ? `${S.events.length} messages` : '';
  if (!S.events.length) { svg.innerHTML = ''; svg.setAttribute('height', 0); return; }
  const rows = [];
  let last = -1;
  S.events.forEach((e, i) => {
    const key = e.grp || e.step;
    if (key !== last) { rows.push({ note: e.grp || (e.step < 3 ? `Flow ${e.step + 1} · ${STEPS[e.step].t}` : STEPS[e.step].t) }); last = key; }
    rows.push({ from: e.from, to: e.to, label: e.label, sub: e.sub, dashed: e.kind === 'hook' || DASHED.test(e.label), num: i + 1, idx: i });
  });
  SEQ.draw(svg, { lanes: LANES, rows, theme: 'dark', width: wrap.clientWidth - 2, selected: S.sel, rowH: 38 });
  if (animate) requestAnimationFrame(() => { wrap.scrollTop = wrap.scrollHeight; });
}

function fixTable(raw) {
  const parts = raw.split('|').filter(Boolean);
  const rows = parts.slice(0, 60).map((p) => { const [t, ...v] = p.split('='); return `<tr><td>${esc(t)}</td><td>${esc(FIX.TAGS[t] || '')}</td><td>${esc(v.join('='))}</td></tr>`; }).join('');
  const more = parts.length > 60 ? `<tr><td></td><td></td><td>… ${parts.length - 60} more fields</td></tr>` : '';
  return `<div class="scroll"><table class="fixtbl"><tbody>${rows}${more}</tbody></table></div>`;
}

const TIF = { 0: 'Day (cancels 4 p.m. ET)', 1: 'GTC', 3: 'IOC', 4: 'FOK' };
const KIND = { ui: 'APP', sdk: 'SDK', rest: 'REST', hook: 'WEBHOOK', fix: 'FIX', ext: 'AUTH / CHAIN', bank: 'BANK LEDGER' };
let copyBuf = {};
function block(label, text, key) {
  copyBuf[key] = text;
  return `<div class="code-head"><span>${esc(label)}</span><button class="copy" data-act="copy" data-arg="${key}">Copy</button></div><pre>${esc(text)}</pre>`;
}

function renderInspector() {
  const el = $('inspector');
  const e = S.events[S.sel];
  copyBuf = {};
  const head = `<div class="ph"><h2>Message inspector</h2>${e ? `<span class="tag">#${S.sel + 1} of ${S.events.length}</span>` : ''}</div>`;
  if (!e) {
    el.innerHTML = head + `<div class="body"><p class="ins-note">Every numbered arrow is one step of the integration: a REST call signed with Brightwater's API key, an SDK event, a webhook to Brightwater's backend, or a FIX message from its OMS. Select one to see the exact request and response, with a link to the zerohash doc it is based on.</p></div>`;
    return;
  }
  el.innerHTML = head + `<div class="body">
    <div class="meta"><span class="kind">${KIND[e.kind]}</span><span>${LANES[e.from]} → ${LANES[e.to]}</span>${e.docs ? `<a href="${e.docs}" target="_blank" rel="noopener">zerohash docs ↗</a>` : ''}</div>
    <h3>${esc(e.title || e.label)}</h3>
    ${e.note ? `<p class="ins-note">${esc(e.note)}</p>` : ''}
    ${e.code ? block(e.codeLabel || 'SDK call in the app', e.code, 'code') : ''}
    ${e.req ? block('Request', e.req, 'req') : ''}
    ${e.res ? block(e.kind === 'hook' ? 'Webhook delivered to Brightwater' : 'Response', e.res, 'res') : ''}
    ${e.raw ? block('FIX message ("|" shown for SOH)', e.raw, 'raw') + fixTable(e.raw) : ''}</div>`;
}

/* Market monitor (Brightwater desk view) */
function renderTerminal() {
  const off = '<div class="off">Market data session not connected. It starts in Flow 3.</div>';
  const sym = S.ticket.sym, ins = insOf(sym);
  $('bookTag').textContent = `${sym} · 10 levels · MBO → MBP`;
  if (!S.mdOn) { $('watch').innerHTML = `<tbody><tr><td>${off}</td></tr></tbody>`; $('book').innerHTML = off; $('depth').innerHTML = ''; $('stats').innerHTML = ''; renderBlotter(); return; }
  $('watch').innerHTML = `<thead><tr><th>Symbol</th><th class="n">Bid</th><th class="n">Ask</th><th class="n">Spread bp</th><th class="n">vs settle</th></tr></thead><tbody>${INSTRUMENTS.map((i) => {
    const b = bookOf(i.sym), bb = b.best('B').px, ba = b.best('S').px, mid = (bb + ba) / 2, ch = (mid / i.settle - 1) * 100;
    return `<tr class="click ${i.sym === sym ? 'sel' : ''}" data-act="selectSym" data-arg="${i.sym}"><td><b>${i.sym}</b></td><td class="n up">${fpx(i.sym, bb)}</td><td class="n dn">${fpx(i.sym, ba)}</td><td class="n">${num(((ba - bb) / mid) * 1e4, 1)}</td><td class="n ${ch >= 0 ? 'up' : 'dn'}">${ch >= 0 ? '+' : ''}${num(ch, 2)}%</td></tr>`;
  }).join('')}</tbody>`;
  const b = bookOf(sym), bids = b.levels('B'), asks = b.levels('S');
  const maxQ = Math.max(...bids.map((l) => l.qty), ...asks.map((l) => l.qty));
  const row = (l, c) => `<div class="r ${c} ${l.mine ? 'mine' : ''}"><i style="width:${(l.qty / maxQ) * 62}%"></i><span>${l.count}</span><span>${fq(sym, l.qty)}</span><span>${fpx(sym, l.px)}</span></div>`;
  const spread = asks[0].px - bids[0].px;
  $('book').innerHTML = `<div class="book"><div class="r hd"><span>Orders</span><span>Size ${ins.base}</span><span>Price</span></div>${asks.slice().reverse().map((l) => row(l, 'a')).join('')}<div class="sp">Spread ${fpx(sym, spread)} · mid ${fpx(sym, b.mid())}</div>${bids.map((l) => row(l, 'b')).join('')}</div>`;
  drawDepth(b);
  const lo = ins.settle * (1 - RULES.band), hi = ins.settle * (1 + RULES.band);
  $('stats').innerHTML = [['Mid', fpx(sym, b.mid())], ['Spread', fpx(sym, spread)], ['Settlement (13 Dec mark)', fpx(sym, ins.settle)], ['Price band ±60%', `${fpx(sym, lo)} – ${fpx(sym, hi)}`], ['Tick (969)', String(ins.tick)], ['Qty step', `${ins.qtyStep.toFixed(ins.qtyDp)} ${ins.base}`]].map(([k, v]) => `<div>${k}<b>${v}</b></div>`).join('');
  renderBlotter();
}

function drawDepth(b) {
  const s = $('depth'); if (!s) return;
  const W = s.clientWidth || 300, H = s.clientHeight || 210, P = 18;
  const bids = b.bids.slice(0, 20), asks = b.asks.slice(0, 20);
  const lo = bids[bids.length - 1].px, hi = asks[asks.length - 1].px;
  let cb = 0, ca = 0;
  const pb = bids.map((o) => [o.px, (cb += o.qty)]), pa = asks.map((o) => [o.px, (ca += o.qty)]);
  const maxY = Math.max(cb, ca) * 1.08;
  const X = (p) => ((p - lo) / (hi - lo)) * W, Y = (v) => H - P - (v / maxY) * (H - P - 8);
  const path = (pts, dir) => {
    let d = `M${X(pts[0][0])},${H - P}`, prev = 0;
    for (const [p, v] of pts) { d += `L${X(p)},${Y(prev)}L${X(p)},${Y(v)}`; prev = v; }
    return d + `L${dir < 0 ? 0 : W},${Y(prev)}L${dir < 0 ? 0 : W},${H - P}Z`;
  };
  const sym = b.symbol, mx = X(b.mid());
  s.innerHTML = `<line x1="0" x2="${W}" y1="${H - P}" y2="${H - P}" stroke="rgba(133,243,130,.18)"/><path d="${path(pb, -1)}" fill="rgba(133,243,130,.16)" stroke="#85F382" stroke-width="1.4"/><path d="${path(pa, 1)}" fill="rgba(255,107,107,.14)" stroke="#FF6B6B" stroke-width="1.4"/><line x1="${mx}" x2="${mx}" y1="6" y2="${H - P}" stroke="rgba(213,253,211,.35)" stroke-dasharray="3 3"/>
    <text x="4" y="${H - 4}" font-size="11" fill="#8DB197" font-family="JetBrains Mono">${fpx(sym, lo)}</text><text x="${W - 4}" y="${H - 4}" text-anchor="end" font-size="11" fill="#8DB197" font-family="JetBrains Mono">${fpx(sym, hi)}</text>`;
}

function renderBlotter() {
  const el = $('blotter');
  if (!S.orders.length) { el.innerHTML = '<tbody><tr><td class="off">No orders yet. Orders from the app appear here with their FIX status.</td></tr></tbody>'; return; }
  const tm = (d) => d.toISOString().slice(11, 19);
  el.innerHTML = `<thead><tr><th>Time UTC</th><th>Side</th><th>Symbol</th><th class="n">Price</th><th class="n">Qty</th><th class="n">Filled</th><th>Status</th></tr></thead><tbody>${S.orders.map((o) => `<tr><td class="n">${tm(o.ts)}</td><td class="${o.side === '1' ? 'up' : 'dn'}">${o.side === '1' ? 'BUY' : 'SELL'}</td><td>${o.sym}</td><td class="n">${fpx(o.sym, o.px)}</td><td class="n">${fq(o.sym, o.qty)}</td><td class="n">${fq(o.sym, o.cum)}</td><td><span class="st ${o.status}">${o.status.toUpperCase()}</span></td></tr>`).join('')}</tbody>`;
}

function renderFunds() {
  const el = $('panelFunds');
  const r = S.deposit.result, d = S.deposit, c = conn();
  $('fundsTag').textContent = S.customer.participant ? `participant ${S.customer.participant}` : 'not onboarded';
  const bought = S.fills.filter((f) => f.side === '1');
  const tradeTxt = bought.length ? bought.map((f) => insOf(f.sym).base).filter((v, i, a) => a.indexOf(v) === i).map((base) => `${fq(INSTRUMENTS.find((x) => x.base === base).sym, bought.filter((f) => insOf(f.sym).base === base).reduce((s, f) => s + f.qty, 0))} ${base}`).join(', ') : '';
  const hops = [
    ['Source', `USDC in Kevin's ${c.name} account, linked with AUTH`, `${num(d.amount)} USDC`],
    ['Transfer', 'On-chain to their zerohash deposit address; AUTH picks the network', S.flow.has(1) ? 'confirmed' : ''],
    ['Convert', `USDC to USD into Brightwater's platform account, at the rate shown in the SDK; Brightwater pays ${DEPOSIT_FEE_BPS} bps`, r && r.success ? usd(r.notional) : ''],
    ['Hold', 'POST /transfers from Brightwater\'s float to Kevin\'s prefunded CLOB account', r && r.success ? usd(r.credited) : ''],
    ['Trade', 'USD for crypto on the CLOB, held for Kevin at zerohash', tradeTxt],
  ];
  const pos = Object.entries(S.bal.pos).filter(([, q]) => q > 1e-12);
  el.innerHTML = `<div class="bal"><div><small>USD available</small><b>${usd(S.bal.USD - S.bal.hold)}</b></div><div><small>USD on order</small><b>${usd(S.bal.hold)}</b></div><div><small>Unconverted USDC</small><b>${num(S.bal.USDC)}</b></div><div><small>Brightwater Cash (bank ledger)</small><b>${usd(S.bank.cash)}</b></div>${pos.map(([a, q]) => `<div><small>${a}</small><b>${num(q, Math.min(insOf(a + '/USD').qtyDp, 8))}</b></div>`).join('')}</div>
    <p class="who">${r && r.success ? `Brightwater's side: ${usd(r.notional)} converted USD into its platform account (settled to Brightwater daily); ${usd(r.credited)} credited to Kevin from its float, so Brightwater absorbs the ${usd(r.fee)} fee.` : 'Funding model: Option 1, zerohash\'s Account Funding default, with a prefunded CLOB account.'}</p>
    <div class="hops">${hops.map((h, i) => `<div class="hop ${S.flow.has(i) ? 'on' : ''}"><span class="h"><i>${i + 1}</i>${h[0]}</span><small>${h[1]}</small><span class="v">${S.flow.has(i) ? (h[2] || 'done') : '—'}</span></div>`).join('')}</div>
    ${S.activity.length ? `<p class="who"><b>Money movements, newest first.</b> ${S.activity.map((m) => `${esc(m.title)}: ${m.amt > 0 ? '+' : '−'}${usd(Math.abs(m.amt))} (${esc(m.sub)})`).join(' · ')}</p>` : ''}`;
}

function renderFeed() {
  $('panelFeed').innerHTML = S.mdOn
    ? `<div class="feed">${S.feed.map((f) => `<div class="${['add', 'chg', 'del'][f.a]}">${esc(f.raw)}</div>`).join('')}</div>`
    : '<div class="off">The market data session starts in Flow 3, when the OMS subscribes to the 10 launch instruments.</div>';
}

/* Reference diagrams */
function renderRef() {
  $('refTabs').innerHTML = REF.FLOWS.map((f) => `<button role="tab" data-act="refTab" data-arg="${f.id}" aria-selected="${S.ref === f.id}">${esc(f.title)}</button>`).join('');
  const f = REF.FLOWS.find((x) => x.id === S.ref);
  $('refFrom').textContent = f.deck;
  $('refCards').innerHTML = `<div class="ref-body"><div class="ref-dia" id="refDia"><svg id="refSvg" role="img" aria-label="${esc(f.title)} sequence diagram"></svg></div><div class="ref-steps">${REF.table(f)}</div></div><p class="st-band"><b>Result.</b> ${esc(f.band)}</p>`;
  drawRef();
}
/** Draw the reference diagram at its column's width (redrawn when that width changes). */
function drawRef() {
  const f = REF.FLOWS.find((x) => x.id === S.ref), box = $('refDia');
  if (box) SEQ.draw($('refSvg'), { lanes: f.lanes, rows: REF.rows(f), theme: 'light', header: true, width: box.clientWidth, rowH: 40 });
}

function renderAll() {
  $('lanes').innerHTML = LANES.map((n) => `<span>${n}</span>`).join('');
  $('docs').innerHTML = [
    ['User Onboarding SDK', ZH.DOCS.onboarding], ['Acquire an onboarding access token', ZH.DOCS.onboardingToken], ['Generate a client access token', ZH.DOCS.token],
    ['Onboarding SDK + Fund SDK guide', ZH.DOCS.fundGuide], ['Account Funding overview', ZH.DOCS.fundOverview], ['Create transfer', ZH.DOCS.transfers],
    ['AUTH overview', ZH.DOCS.auth], ['AUTH: fund via a linked exchange account', ZH.DOCS.authFund], ['Create account (CLOB)', ZH.DOCS.clobAccount],
    ['Supported instruments', ZH.DOCS.instruments], ['Market Data (CLOB)', ZH.DOCS.marketData], ['Trading on the CLOB', ZH.DOCS.trading], ['CLOB integration FAQ', ZH.DOCS.faqs],
    ['FIX Order Entry', ZH.DOCS.orderEntry], ['New Order Single (35=D)', ZH.DOCS.nos], ['Execution Report (35=8)', ZH.DOCS.execReport],
  ].map(([t, u]) => `<li><a href="${u}" target="_blank" rel="noopener">${t}</a></li>`).join('');
  renderRail(); renderNote(); renderLights(); renderScreen(); renderSeq(); renderInspector(); renderTerminal(); renderFunds(); renderFeed(); renderRef();
}
