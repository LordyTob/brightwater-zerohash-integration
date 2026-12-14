/*
 * Kevin's Brightwater app (the phone): icons, main screens (MAIN), bottom sheets (SHEETS), renderScreen,
 * the trade screen's ladder, ticket and orders, and the Scenarios box under the phone.
 * Each screen is a function of the state S that returns HTML. Buttons carry data-act, wired in main.js.
 * The app's UI is neutral Brightwater styling; zerohash only appears inside its own SDK sheets.
 */

const IC = {
  bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>',
  bank: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10 12 4l9 6"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/></svg>',
  cash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/></svg>',
  coins: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="9" r="6"/><path d="M18.1 10.4A6 6 0 1 1 10.4 18.1"/></svg>',
  down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v14M6 12l6 6 6-6"/></svg>',
  up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20V6M6 12l6-6 6 6"/></svg>',
  swap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
  tick: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
  chev: '<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
  chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 6-6"/></svg>',
  pie: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12A9 9 0 1 1 12 3v9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
};
const COINS = {
  BTC: ['Bitcoin', '#F7931A', '₿'], ETH: ['Ethereum', '#627EEA', 'Ξ'], SOL: ['Solana', '#9945FF', 'S'], XRP: ['XRP', '#23292F', 'X'],
  DOGE: ['Dogecoin', '#C2A633', 'Ð'], LTC: ['Litecoin', '#345D9D', 'Ł'], AVAX: ['Avalanche', '#E84142', 'A'], LINK: ['Chainlink', '#2A5ADA', 'L'],
  ADA: ['Cardano', '#0033AD', '₳'], BCH: ['Bitcoin Cash', '#8DC351', 'B'], USDC: ['USD Coin', '#2775CA', '$'],
};
const coin = (b) => { const c = COINS[b] || [b, '#6B7075', b[0]]; return `<span class="coin" style="background:${c[1]}" aria-hidden="true">${c[2]}</span>`; };
const coinName = (b) => (COINS[b] || [b])[0];
const dis = () => (S.busy ? 'disabled' : '');
const TABS = [['home', 'Home', IC.home], ['trade', 'Trade', IC.chart], ['portfolio', 'Portfolio', IC.pie], ['activity', 'Activity', IC.clock]];
const tabbar = (on) => `<nav class="tabbar" aria-label="App tabs">${TABS.map(([k, l, i]) => `<span class="${k === on ? 'on' : ''}">${i}${l}</span>`).join('')}</nav>`;
const header = (small, title) => `<div class="ahead"><div><small>${small}</small><h1>${title}</h1></div><div class="ic"><span class="icon-btn" aria-hidden="true">${IC.bell}</span><span class="avatar">KC</span></div></div>`;
const sheetHead = (small, title, lead = '') => `<div class="sheet-head">${lead}<div class="grow"><small>${small}</small><h2>${title}</h2></div><span class="icon-btn" aria-hidden="true">${IC.close}</span></div>`;
const statusView = (mark, title, body, extra = '') => `<div class="status-view">${mark}${extra}<h2>${title}</h2><p>${body}</p></div>`;
const okMark = `<div class="okmark check">${IC.check}</div>`;
const spin = '<div class="spinner" role="status" aria-label="Loading"></div>';
const markets = (n) => INSTRUMENTS.slice(0, n).map((i) => {
  const m = bookOf(i.sym).mid(), ch = (m / i.settle - 1) * 100;
  return `<div class="acct-row">${coin(i.base)}<div class="grow"><b>${coinName(i.base)}</b><small>${i.base}</small></div><div class="amt">$${fpx(i.sym, m)}<small class="${ch >= 0 ? 'up' : 'dn'}">${ch >= 0 ? '+' : ''}${ch.toFixed(2)}%</small></div></div>`;
}).join('');

/* Main screens: [tab, html]. Sheets: [screen underneath, html]. */
const MAIN = {
  intro: () => ['home', `${header('Good morning', 'Kevin')}
    <div class="surface"><div class="label">Total balance</div><div class="big">${usd(S.bank.brokerage + S.bank.cash)}</div>
      <div class="acct-row"><span class="sq">${IC.bank}</span><div class="grow"><b>Brokerage</b><small>Individual ••2041</small></div><div class="amt">${usd(S.bank.brokerage)}</div></div>
      <div class="acct-row"><span class="sq">${IC.cash}</span><div class="grow"><b>Cash</b><small>Checking ••7718</small></div><div class="amt">${usd(S.bank.cash)}</div></div>
      <div class="acct-row"><span class="sq">${IC.coins}</span><div class="grow"><b>Crypto</b><small>Not set up</small></div><div class="amt"><span class="pill">New</span></div></div></div>
    <div class="promo"><div class="promo-top"><span class="tagline">NEW · CRYPTO TRADING</span><div class="coins">${coin('BTC')}${coin('ETH')}${coin('SOL')}</div></div>
      <h2>Crypto, right next to your stocks</h2><p>Real limit orders on a live order book.</p>
      <button class="cta light" data-act="startOnboarding" ${dis()}>Turn on crypto trading</button></div>
    <p class="fine">Takes about 3 minutes. Identity checks by our crypto partner, zerohash.</p>`],
  approved: () => ['home', `${header('Crypto', 'Account ready')}
    <div class="surface">${statusView(okMark, 'You\'re approved', 'Your crypto account is open. Add funds to start trading.')}</div>
    <div class="surface" style="gap:0"><div class="rowx"><span>Participant code</span><span class="mono">${esc(S.customer.participant)}</span></div><div class="rowx"><span>Trading account</span><span class="mono">${esc(String(S.customer.account).split('/').pop())}</span></div><div class="rowx"><span>Status</span><span><span class="pill ok">Approved</span></span></div></div>
    <button class="cta" data-act="goStep" data-arg="1" ${dis()}>Continue to funding</button>`],
  home: () => ['home', `${header('Crypto', 'Kevin Chen')}
    <div class="surface"><div class="label">Buying power</div><div class="big">${usd(S.bal.USD)}</div>
      <div class="btn-row"><button class="cta" data-act="openAddFunds" ${dis()}>Add funds</button><button class="cta ghost2" data-act="goStep" data-arg="2" ${S.done[1] ? dis() : 'disabled'}>Trade</button></div></div>
    <div class="surface"><div class="acct-row"><span class="sq">${IC.cash}</span><div class="grow"><b>Brightwater Cash</b><small>Checking ••7718</small></div><div class="amt">${usd(S.bank.cash)}</div></div></div>
    <div class="surface"><div class="cardhead"><span>Markets</span><span>Indicative</span></div>${markets(4)}</div>`],
  moved: () => { const m = S.last; return ['home', `${header('Crypto', m.head)}
    <div class="surface">${statusView(okMark, esc(m.title), esc(m.body))}</div>
    <div class="surface" style="gap:0">${m.rows.map(([k, v]) => `<div class="rowx"><span>${k}</span><span>${esc(v)}</span></div>`).join('')}</div>
    <button class="cta" data-act="${m.cta[1]}" ${m.cta[2] != null ? `data-arg="${m.cta[2]}"` : ''} ${dis()}>${m.cta[0]}</button>`]; },
  deposited: () => { const r = S.deposit.result; return ['home', `${header('Crypto', 'Funds added')}
    <div class="surface">${statusView(okMark, `${usd(r.credited)} added`, `${num(r.qty)} ${esc(r.asset)} from ${esc(r.conn)}, converted to dollars.`)}</div>
    <div class="surface" style="gap:0"><div class="rowx"><span>Buying power</span><span>${usd(S.bal.USD)}</span></div><div class="rowx"><span>Conversion fee</span><span>Paid by Brightwater</span></div><div class="rowx"><span>Status</span><span><span class="pill ok">Completed</span></span></div></div>
    <button class="cta" data-act="goStep" data-arg="2" ${dis()}>Start trading</button>`]; },
  trade: () => { const t = S.ticket, ins = insOf(t.sym); return ['trade', `
    <div class="asset-head">${coin(ins.base)}<div class="grow"><b>${coinName(ins.base)}</b><small class="label">${ins.sym}</small></div>
      <select id="tSym" data-bind="sym" aria-label="Instrument">${INSTRUMENTS.map((i) => `<option ${i.sym === t.sym ? 'selected' : ''}>${i.sym}</option>`).join('')}</select></div>
    <div class="price-line"><span class="big" id="tMid">${S.mdOn ? '$' + fpx(t.sym, bookOf(t.sym).mid()) : '—'}</span><small class="label">mid price</small></div>
    <div class="surface"><div class="cardhead"><span>Order book</span><span>Top 10 levels · live</span></div><div id="mkt"></div></div>
    <div class="surface">
      <div class="seg2" role="group" aria-label="Side"><button class="buy" data-act="side" data-arg="1" aria-pressed="${t.side === '1'}">Buy</button><button class="sell" data-act="side" data-arg="2" aria-pressed="${t.side === '2'}">Sell</button></div>
      <div class="two"><label class="field">Limit price (USD)<input id="tPx" data-bind="px" inputmode="decimal" value="${t.px == null ? '' : typeof t.px === 'number' ? t.px.toFixed(ins.pxDp) : esc(t.px)}"></label><label class="field">Amount (${ins.base})<input id="tQty" data-bind="qty" inputmode="decimal" value="${esc(t.qty)}"></label></div>
      <label class="field">Time in force<select id="tTif" data-bind="tif"><option value="1" ${t.tif === '1' ? 'selected' : ''}>Good till cancelled</option><option value="0" ${t.tif === '0' ? 'selected' : ''}>Day</option><option value="3" ${t.tif === '3' ? 'selected' : ''}>Immediate or cancel</option><option value="4" ${t.tif === '4' ? 'selected' : ''}>Fill or kill</option></select></label>
      <div class="rowx" style="padding:0;border:0"><span>Available</span><span id="tAvail"></span></div>
      <button class="cta" id="tGo" data-act="placeOrder" ${dis()}></button>
      <p class="hint" id="tHint"></p></div>
    <div class="surface" id="ordersCard" ${S.orders.length ? '' : 'hidden'}><div class="cardhead"><span>Your orders</span><span>${S.orders.length} today</span></div><div id="myOrders"></div></div>`]; },
  portfolio: () => { const r = S.deposit.result; const pos = Object.entries(S.bal.pos).filter(([, q]) => q > 1e-12); const val = pos.reduce((s, [a, q]) => s + q * bookOf(a + '/USD').mid(), 0); return ['portfolio', `${header('Crypto', 'Portfolio')}
    <div class="surface"><div class="label">Crypto portfolio</div><div class="big">${usd(val + S.bal.USD)}</div><small class="label">Valued at order book mid prices</small></div>
    <div class="surface"><div class="cardhead"><span>Holdings</span><span>${pos.length + 1} assets</span></div>
      ${pos.map(([a, q]) => `<div class="acct-row">${coin(a)}<div class="grow"><b>${coinName(a)}</b><small>${fq(a + '/USD', q)} ${a}</small></div><div class="amt">${usd(q * bookOf(a + '/USD').mid())}</div></div>`).join('')}
      <div class="acct-row"><span class="sq">${IC.cash}</span><div class="grow"><b>Cash</b><small>Buying power</small></div><div class="amt">${usd(S.bal.USD)}</div></div>
      ${S.bal.USDC ? `<div class="acct-row">${coin('USDC')}<div class="grow"><b>USD Coin</b><small>Not converted</small></div><div class="amt">${num(S.bal.USDC)}</div></div>` : ''}</div>
    <div class="surface"><div class="cardhead"><span>Activity</span><span>Today</span></div>
      ${S.orders.filter((o) => o.cum > 0).map((o) => `<div class="acct-row"><span class="sq">${IC.swap}</span><div class="grow"><b>${o.side === '1' ? 'Bought' : 'Sold'} ${insOf(o.sym).base}</b><small>${fq(o.sym, o.cum)} @ $${fpx(o.sym, o.avg)}</small></div><div class="amt">${o.side === '1' ? '−' : '+'}${usd(o.cum * o.avg)}</div></div>`).join('')}
      ${S.activity.map((m) => `<div class="acct-row"><span class="sq">${IC[m.icon]}</span><div class="grow"><b>${esc(m.title)}</b><small>${esc(m.sub)}</small></div><div class="amt ${m.amt > 0 ? 'up' : ''}">${m.amt > 0 ? '+' : '−'}${usd(Math.abs(m.amt))}</div></div>`).join('')}</div>
    <button class="cta" data-act="goStep" data-arg="2" ${dis()}>Trade again</button>`]; },
};

const SHEETS = {
  kyc: () => ['intro', `${sheetHead('Step 1 of 2', 'Verify your identity')}
    <label class="field">Legal name<input id="kycName" value="${esc(S.customer.name)}"></label>
    <div class="two"><label class="field">Date of birth<input value="04/17/1991"></label><label class="field">SSN<input value="•••-••-6789"></label></div>
    <label class="field">Home address<input value="2210 Lakeview Ave, Chicago, IL"></label>
    <div class="rowx"><span>ID document</span><span class="up">Driver's licence ✓</span></div>
    <button class="cta" data-act="submitKyc" ${dis()}>Agree and submit</button>
    <p class="fine">Sample customer. zerohash collects these details; Brightwater does not store them.</p>`],
  kycWait: () => ['intro', statusView(spin, 'Checking your details', 'This usually takes a few seconds.')],
  kycReview: () => ['intro', statusView(spin, 'A specialist is taking a look', 'We\'ll notify you as soon as it\'s done.', '<span class="pill warn">Manual review</span>')],
  connect: () => ['home', `${sheetHead('Deposit', 'Where is your crypto?')}
    ${CONNECTIONS.map((c) => `<button class="conn" data-act="pickConnection" data-arg="${c.id}" ${c.soon ? 'disabled aria-disabled="true"' : dis()}><span class="logo" style="background:${c.color}">${c.abbr}</span><span class="grow"><b>${c.name}</b><small>${c.kind}${c.soon ? ' · At launch' : S.linked[c.id] ? ' · Linked' : ''}</small></span>${c.soon ? '' : IC.chev}</button>`).join('')}
    <p class="fine">Connect the account directly, with no wallet address to copy. Names are fictional.</p>`],
  login: () => { const c = conn(); return ['home', `${sheetHead('Hosted by ' + c.name, 'Sign in to ' + c.name.split(' ')[0], `<span class="logo" style="background:${c.color}">${c.abbr}</span>`)}
    <label class="field">Email<input value="${esc(S.customer.email)}"></label>
    <div class="two"><label class="field">Password<input type="password" value="demopassword"></label><label class="field">2FA code<input inputmode="numeric" value="482 913"></label></div>
    <div class="perm"><div>${IC.tick}View your balances</div><div>${IC.tick}Request transfers you approve each time</div></div>
    <button class="cta" data-act="linkAccount" ${dis()}>Authorize and link</button>`]; },
  linking: () => ['home', statusView(spin, `Linking ${esc(conn().name)}`, 'Checking two-factor and permissions.')],
  asset: () => { const d = S.deposit; return ['home', `${sheetHead('From ' + conn().name, 'How much USDC?', coin('USDC'))}
    <div class="amount-in"><input id="depAmt" data-bind="amount" inputmode="decimal" aria-label="Amount in USDC" value="${d.amount}"><span class="unit">USDC · 4,120.55 available</span></div>
    <div><div class="rowx"><span>Network</span><span>Chosen automatically</span></div><div class="rowx"><span>Rate</span><span>1 USDC = $1.00</span></div><div class="rowx total"><span>You receive (est.)</span><span id="depRecv">${usd(Math.max(0, d.amount))}</span></div></div>
    <button class="cta" data-act="toReview" ${dis()}>Review</button>
    <p class="fine">$1 to $250,000 per deposit. Try 0.50 or 300000 to see other outcomes.</p>`]; },
  review: () => { const d = S.deposit, c = conn(); return ['home', `${sheetHead('Deposit', 'Review and confirm')}
    <div><div class="rowx"><span>From</span><span>${c.name} ${c.acct}</span></div><div class="rowx"><span>Send</span><span>${num(d.amount)} ${d.asset}</span></div>
    <div class="rowx"><span>Rate</span><span>1 ${d.asset} = $1.00</span></div><div class="rowx"><span>Conversion fee</span><span>Paid by Brightwater</span></div>
    <div class="rowx total"><span>You receive</span><span>${usd(d.amount)}</span></div></div>
    <button class="cta" data-act="confirmDeposit" ${dis()}>Confirm deposit</button>
    <button class="cta ghost2" data-act="backToAsset" ${dis()}>Edit amount</button>`]; },
  sending: () => ['home', statusView(spin, 'Deposit on its way', 'Waiting for blockchain confirmations.')],
  /* Brightwater's own sheets (third item 'bw'): no zerohash SDK involved. */
  addFunds: () => ['home', `${sheetHead('Add funds', 'Where from?')}
    <button class="conn" data-act="pickCash" ${S.bank.cash > 0 ? dis() : 'disabled'}><span class="sq">${IC.bank}</span><span class="grow"><b>Brightwater Cash</b><small>${usd(S.bank.cash)} available · no fee</small></span>${IC.chev}</button>
    <button class="conn" data-act="startDeposit" ${dis()}>${coin('USDC')}<span class="grow"><b>Deposit crypto</b><small>USDC from an exchange or wallet</small></span>${IC.chev}</button>
    <button class="cta ghost2" data-act="closeSheet" ${dis()}>Cancel</button>`, 'bw'],
  cashAmount: () => ['home', `${sheetHead('From Brightwater Cash', 'How much?', `<span class="sq">${IC.bank}</span>`)}
    <div class="amount-in"><input id="cashAmt" data-bind="cashAmt" inputmode="decimal" aria-label="Amount in US dollars" value="${S.cashIn.amount}"><span class="unit">USD · ${usd(S.bank.cash)} available</span></div>
    <div><div class="rowx"><span>Arrives</span><span>Instantly</span></div><div class="rowx"><span>Fee</span><span>None</span></div></div>
    <button class="cta" id="cashGo" data-act="confirmCashIn" ${cashErr() ? 'disabled' : dis()}>Add to buying power</button>
    <p class="hint" id="cashHint" style="text-align:center;color:#B42318">${cashErr()}</p>`, 'bw'],
  cashMoving: () => ['home', statusView(spin, 'Moving your money', 'From Brightwater Cash to your crypto buying power.'), 'bw'],
  depositFailed: () => { const r = S.deposit.result; return ['home', `${statusView('<div class="warnmark">!</div>', 'We couldn\'t convert this deposit', esc(r.why), `<span class="pill bad">${r.code}</span>`)}
    <button class="cta" data-act="retryDeposit" ${dis()}>Try a different amount</button>`]; },
};

let lastScreen = null;
function renderScreen() {
  const keep = document.activeElement && document.activeElement.id;
  const prev = $('screen').querySelector('.app-scroll');
  const top = prev && lastScreen === S.screen ? prev.scrollTop : 0;
  let html;
  if (SHEETS[S.screen]) {
    const [under, body, brand] = SHEETS[S.screen]();
    const [tab, base] = MAIN[under]();
    const foot = brand === 'bw' ? '' : `<div class="secured">${IC.lock}Secured by <b>zerohash</b></div>`;
    html = `<div class="app-scroll" aria-hidden="true">${base}</div>${tabbar(tab)}<div class="sheet-screen"><div class="sheet" role="dialog" aria-label="${brand === 'bw' ? 'Brightwater' : 'zerohash'}">
      <div class="grabber"></div>${body}${foot}</div></div>`;
  } else {
    const [tab, body] = (MAIN[S.screen] || MAIN.intro)();
    html = `<div class="app-scroll">${body}</div>${tabbar(tab)}`;
  }
  $('screen').innerHTML = html;
  lastScreen = S.screen;
  if (S.screen === 'trade') { renderMarket(); renderTicket(); renderOrders(); }
  if (top) $('screen').querySelector('.app-scroll').scrollTop = top;
  if (keep && $(keep) && $('screen').contains($(keep))) $(keep).focus();
  renderScenario();
}

/** Phone: compact 10-level ladder for the selected instrument. */
function renderMarket() {
  const el = $('mkt'); if (!el || !S.mdOn) return;
  const sym = S.ticket.sym, b = bookOf(sym);
  const bids = b.levels('B'), asks = b.levels('S');
  const maxQ = Math.max(...bids.map((l) => l.qty), ...asks.map((l) => l.qty));
  const lv = (l, cls) => `<div class="lv ${cls} ${l.mine ? 'mine' : ''}"><i style="width:${(l.qty / maxQ) * 100}%"></i><span>${fpx(sym, l.px)}</span><span>${num(l.qty, Math.min(insOf(sym).qtyDp, 4))}</span></div>`;
  $('tMid').textContent = '$' + fpx(sym, b.mid());
  el.innerHTML = `<div class="mladder"><div><div class="hd"><span>Bid</span><span>Size</span></div>${bids.map((l) => lv(l, 'b')).join('')}</div><div><div class="hd"><span>Ask</span><span>Size</span></div>${asks.map((l) => lv(l, 's')).join('')}</div></div>`;
  renderTicket();
}

function renderTicket() {
  const go = $('tGo'); if (!go) return;
  const t = S.ticket, ins = insOf(t.sym), b = bookOf(t.sym), px = +t.px, qty = +t.qty;
  const buy = t.side === '1';
  const avail = buy ? S.bal.USD - S.bal.hold : (S.bal.pos[ins.base] || 0);
  $('tAvail').textContent = buy ? usd(avail) : `${fq(t.sym, avail)} ${ins.base}`;
  go.textContent = `Place limit ${buy ? 'buy' : 'sell'}${px > 0 && qty > 0 ? ' · ' + usd(px * qty) : ''}`;
  go.className = 'cta ' + (buy ? 'buy' : 'sell');
  const err = rulesError(t) || fundsError(t);
  go.disabled = S.busy || !S.mdOn || (err && !S.flags.skipChecks);
  const bb = b.best('B').px, ba = b.best('S').px;
  const crosses = buy ? px >= ba : px <= bb;
  const h = $('tHint');
  h.style.color = err ? '#B42318' : '';
  h.textContent = !S.mdOn ? 'Connecting to market data…' : err ? err + (S.flags.skipChecks ? ' Checks are off, so the CLOB will reject it.' : '') : crosses ? `Crosses the spread: fills now against resting ${buy ? 'sells' : 'buys'}.` : `Rests in the book. Best ${buy ? 'bid' : 'ask'} ${fpx(t.sym, buy ? bb : ba)}; ${fpx(t.sym, buy ? ba : bb)} or better fills now.`;
}

let lastOrderCount = 0;
function renderOrders() {
  const el = $('myOrders'); if (!el) return;
  const card = $('ordersCard');
  if (card) { card.hidden = !S.orders.length; card.querySelector('.cardhead span:last-child').textContent = `${S.orders.length} today`; }
  el.innerHTML = S.orders.slice(0, 3).map((o) => {
    const pct = (o.cum / o.qty) * 100;
    const live = ['New', 'Partial'].includes(o.status) && o.bookId;
    const tone = o.status === 'Rejected' || o.status === 'Canceled' ? 'bad' : o.status === 'Filled' ? 'ok' : 'warn';
    const base = insOf(o.sym).base;
    return `<div class="my-order"><div class="acct-row" style="padding:0">${coin(base)}<div class="grow"><b>${o.side === '1' ? 'Buy' : 'Sell'} ${fq(o.sym, o.qty)} ${base}</b><small>Limit $${fpx(o.sym, o.px)}${o.cum ? ' · avg $' + fpx(o.sym, o.avg) : ''}</small></div><span class="pill ${tone}">${o.status}</span></div>
      <div class="bar2"><i style="width:${pct}%"></i></div>
      <div class="hint" style="display:flex;justify-content:space-between;gap:8px;align-items:center"><span>Filled ${fq(o.sym, o.cum)} of ${fq(o.sym, o.qty)}</span>${live ? `<button class="mini" data-act="cancelOrder" data-arg="${o.clOrdId}">Cancel</button>` : ''}</div></div>`;
  }).join('');
  if (S.orders.length !== lastOrderCount) {
    lastOrderCount = S.orders.length;
    const sc = el.closest('.app-scroll');
    if (sc) sc.scrollTop = sc.scrollHeight;
  }
}

function renderScenario() {
  const el = $('scenario');
  const items = [];
  if (S.step === 0) items.push(['manualReview', 'Send this applicant to manual review']);
  if (S.step === 1) items.push(['depeg', 'Simulate a USDC depeg (deposit not converted)']);
  if (S.step === 2) items.push(['skipChecks', 'Turn off the app\'s pre-trade checks (let the CLOB reject)']);
  const ins = insOf();
  const lo = ins.settle * (1 - RULES.band), hi = ins.settle * (1 + RULES.band);
  const rules = S.step === 2 ? `<h3>CLOB rules enforced for ${ins.sym}</h3><ul>
    <li>10 price levels a side, aggregated from the MBO feed (264=10)</li>
    <li>Tick ${ins.tick}; amount in steps of ${ins.qtyStep.toFixed(ins.qtyDp)} ${ins.base}</li>
    <li>Order value $1.00 to $500,000.00</li>
    <li>±60% of settlement ${fpx(ins.sym, ins.settle)} (13 Dec mark): ${fpx(ins.sym, lo)} to ${fpx(ins.sym, hi)}. Outside: new orders rejected, resting orders cancelled</li>
    <li>Price/time priority; raising size or changing price loses queue place</li>
    <li>Day cancels 4 p.m. ET; FOK never partially fills; IOC cancels the rest</li></ul>` : '';
  el.innerHTML = (items.length ? `<h3>Scenarios</h3>${items.map(([k, l]) => `<label><input type="checkbox" id="sc-${k}" data-flag="${k}" ${S.flags[k] ? 'checked' : ''}>${l}</label>`).join('')}` : '') + rules;
}
