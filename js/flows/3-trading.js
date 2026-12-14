/*
 * Flow 3, trading on zerohash's CLOB over FIX 5.0 SP2.
 *   Market data session: 35=A logon, 35=x/35=y security list, 35=V for 10 instruments, 35=W/35=X updates.
 *   Order entry session: 35=A logon, 35=D NewOrderSingle, 35=8 execution reports, 35=F cancel.
 * The app's pre-trade checks (rulesError, fundsError) follow zerohash's CLOB rules. The order books
 * and the other side of each fill are simulated (orderbook.js).
 */

function mdRequest(sym) {
  return md.build('V', [[262, mdReq(sym)], [263, 1], [264, 10], [267, 3], [269, 0], [269, 1], [269, 2], [146, 1], [55, sym], [48, sym], [22, 8], [167, 'FXSPOT']]);
}

function mdSnapshot(sym) {
  const b = bookOf(sym), ins = insOf(sym);
  // 264=10: the snapshot covers the orders in the top 10 price levels a side.
  const within = (side) => { const lv = b.levels(side); const edge = lv[lv.length - 1].px; return b.sideList(side).filter((o) => (side === 'B' ? o.px >= edge : o.px <= edge)); };
  const all = [...within('B'), ...within('S')];
  const fields = [[262, mdReq(sym)], [55, sym], [48, sym], [22, 8], [167, 'FXSPOT'], [1151, ins.base], [268, all.length]];
  for (const o of all) fields.push([269, o.side === 'B' ? 0 : 1], [270, wpx(sym, o.px)], [271, wq(sym, o.qty)], [273, FIX.fixTime(new Date(o.ts)).slice(9)], [278, o.id]);
  return md.build('W', fields, 'in');
}

function mdIncrement(u, sym) {
  const o = u.order;
  return md.build('X', [[262, mdReq(sym)], [268, 1], [279, u.action], [269, o.side === 'B' ? 0 : 1], [278, o.id], [55, sym], [48, sym], [22, 8], [167, 'FXSPOT'], [270, wpx(sym, o.px)], [271, wq(sym, o.qty)], [273, FIX.fixTime().slice(9)]], 'in');
}

function pushFeed(updates, sym) {
  for (const u of updates) if (u) S.feed.unshift({ a: u.action, raw: mdIncrement(u, sym) });
  S.feed.length = Math.min(S.feed.length, 40);
}

function marketTick() {
  const sel = S.ticket.sym;
  pushFeed(bookOf(sel).tick(), sel);
  const other = INSTRUMENTS[Math.floor(Math.random() * INSTRUMENTS.length)].sym;
  if (other !== sel) pushFeed(bookOf(other).tick(), other);
  renderMarket(); renderTerminal(); renderFeed();
}

const enterTrade = () => flow(async () => {
  S.step = 2; S.screen = 'trade'; renderRail(); renderNote(); renderScreen();
  if (S.mdOn) return;
  ev(2, 3, 'fix', '35=A Logon', 'market data session', {
    title: 'OMS logs on to the Market Data Gateway', note: 'One market data session carries every instrument. Brightwater resets sequence numbers daily (141=Y on logon). The connection is TCP over SSL.',
    raw: md.build('A', [[98, 0], [108, 30], [141, 'Y'], [553, 'brightwater-md'], [554, '********'], [1137, 9]]), docs: ZH.DOCS.faqs,
  });
  S.mdOn = true; renderLights();
  await wait(600);
  ev(2, 3, 'fix', '35=A Logon', 'order entry session', {
    title: 'OMS logs on to the Order Gateway', note: 'One order entry session handles orders for all 10 symbols, because the symbol is a field on each order (55/48), not part of the session. Order entry is throttled per session (limit set by zerohash), so confirm the limit before sizing sessions. CancelOnDisconnect applies per session.',
    raw: oe.build('A', [[98, 0], [108, 30], [141, 'Y'], [553, 'brightwater-oe'], [554, '********'], [1137, 9]]), docs: ZH.DOCS.faqs,
  });
  S.oeOn = true; renderLights();
  await wait(600);
  const secReq = md.build('x', [[320, 'BWSEC-0001'], [559, 4]]);
  ev(2, 3, 'fix', '35=x SecurityListRequest', '559=4 all symbols', { raw: secReq, title: 'Ask the CLOB for its instrument list', note: 'Brightwater pulls tick size, minimum size and the daily price band from zerohash at startup instead of hard-coding them.', docs: ZH.DOCS.instruments });
  await wait(600);
  const secRes = md.build('y', [[320, 'BWSEC-0001'], [146, INSTRUMENTS.length]].concat(...INSTRUMENTS.map((i) => [[55, i.sym], [48, i.sym], [969, i.tick], [562, i.qtyStep.toFixed(i.qtyDp)], [1306, 2], [1148, '60.0'], [1149, '60.0'], [1150, wpx(i.sym, i.settle)]])), 'in');
  ev(3, 2, 'fix', '35=y SecurityList', `${INSTRUMENTS.length} launch symbols`, { raw: secRes, title: 'Security list: the rules the app enforces', note: 'Per symbol: MinPriceIncrement 969 (tick), MinTradeVol 562, PriceLimitType 1306=2 (percentage), so Low/HighLimitPrice 1148/1149 = 60.0 mean ±60% around TradingReferencePrice 1150 (the settlement price); the app turns that into a price band. Brightwater filters it to its 10 launch instruments. zerohash\'s settlement prices are not public, so 1150 here is the 13 December mark price.', docs: ZH.DOCS.instruments });
  await wait(600);
  const reqs = INSTRUMENTS.map((i) => mdRequest(i.sym));
  ev(2, 3, 'fix', '35=V MarketDataRequest × 10', '263=1, one per symbol', {
    title: 'Subscribe to all 10 launch instruments', note: 'One 35=V per symbol, each with its own MDReqID (262), all on the same session. 263=1 asks for a snapshot plus live updates; 264=10 asks for 10 price levels a side; 269=0/1/2 asks for bids, offers and trades, so the app has a real last price.',
    code: reqs.join('\n\n'), codeLabel: 'All 10 subscriptions ("|" shown for SOH)', raw: reqs[0], docs: ZH.DOCS.marketData,
  });
  await wait(700);
  const sym = S.ticket.sym;
  ev(3, 2, 'fix', '35=W Snapshot', `${sym}, ${bookOf(sym).bids.length + bookOf(sym).asks.length} orders`, { raw: mdSnapshot(sym), title: `Full order book snapshot for ${sym}`, note: 'One snapshot per subscription. Market by order: every resting order with price, size, entry time (273) and ID (278). Brightwater aggregates these into 10 price levels a side for the app and the desk.', docs: ZH.DOCS.marketData });
  ticker = setInterval(marketTick, 650);
  await wait(500);
  ev(3, 2, 'fix', '35=X Incremental refresh', 'streaming', { title: 'Order-level updates keep every book live', note: 'Each 35=X carries one change: 279=0 new, 1 change, 2 delete (cancelled or filled). Watch them in the FIX market data feed panel.', raw: S.feed[0] ? S.feed[0].raw : mdIncrement({ action: 0, order: bookOf(sym).best('B') }, sym), docs: ZH.DOCS.marketData });
  selectSym(sym);
});

/** Pre-trade checks the app runs before sending, mirroring the CLOB's own rules. */
function rulesError(t) {
  const ins = insOf(t.sym);
  const px = +t.px, qty = +t.qty, n = px * qty;
  const lo = ins.settle * (1 - RULES.band), hi = ins.settle * (1 + RULES.band);
  const off = (v, step) => Math.abs(Math.round(v / step) * step - v) > step * 1e-6;
  if (!(px > 0) || !(qty > 0)) return 'Enter a price and an amount.';
  if (off(px, ins.tick)) return `Price must be in steps of ${ins.tick} (tick size for ${ins.sym}).`;
  if (off(qty, ins.qtyStep)) return `Amount must be in steps of ${ins.qtyStep.toFixed(ins.qtyDp)} ${ins.base}.`;
  if (n < RULES.minNotional) return `Order value ${usd(n)} is under the $1.00 minimum.`;
  if (n > RULES.maxNotional) return `Order value ${usd(n)} is over the $500,000.00 maximum.`;
  if (px < lo || px > hi) return `Price is outside the ±60% band around the last settlement price (${fpx(t.sym, lo)} to ${fpx(t.sym, hi)}).`;
  return null;
}
function fundsError(t) {
  const px = +t.px, qty = +t.qty;
  const need = t.side === '1' ? px * qty * (1 + COMMISSION) : qty;
  const have = t.side === '1' ? S.bal.USD - S.bal.hold : (S.bal.pos[insOf(t.sym).base] || 0);
  return need > have + 1e-9 ? 'Not enough available balance.' : null;
}

function execReport(o, { execType, status, lastPx, lastQty, text, tm }) {
  const f = [[37, o.orderId], [11, o.clOrdId], [17, rid('EX')], [150, execType], [39, status], [1, S.customer.account], [50, S.customer.participant], [48, o.sym], [55, o.sym], [22, 8], [54, o.side], [40, 2], [44, wpx(o.sym, o.px)], [38, wq(o.sym, o.qty)], [59, o.tif]];
  if (lastQty) f.push([31, wpx(o.sym, lastPx)], [32, wq(o.sym, lastQty)], [880, tm]);
  f.push([14, wq(o.sym, o.cum)], [151, wq(o.sym, o.status === 'Canceled' || o.status === 'Rejected' || o.leavesZero ? 0 : o.qty - o.cum)], [6, wpx(o.sym, o.avg || 0)]);
  if (o.commission) f.push([12, o.commission.toFixed(2)], [13, 3]);
  if (text) f.push([58, text]);
  f.push([60, FIX.fixTime()]);
  return oe.build('8', f, 'in');
}

function applyFill(o, fill) {
  const base = insOf(o.sym).base, cost = fill.px * fill.qty;
  o.avg = (o.avg * o.cum + cost) / (o.cum + fill.qty);
  o.cum = +(o.cum + fill.qty).toFixed(insOf(o.sym).qtyDp);
  o.commission = (o.commission || 0) + cost * COMMISSION;
  S.bal.pos[base] = S.bal.pos[base] || 0;
  if (o.side === '1') {
    S.bal.hold = Math.max(0, S.bal.hold - fill.qty * o.px * (1 + COMMISSION));
    S.bal.USD -= cost * (1 + COMMISSION); S.bal.pos[base] += fill.qty;
  } else {
    S.bal.pos[base] -= fill.qty; S.bal.USD += cost * (1 - COMMISSION);
  }
  o.status = o.cum >= o.qty - 1e-12 ? 'Filled' : 'Partial';
  fill.tm = rid('TM');
  S.fills.push({ sym: o.sym, side: o.side, px: fill.px, qty: fill.qty, tm: fill.tm });
}

async function reportFills(o, fills) {
  for (const fl of fills) {
    applyFill(o, fl);
    const full = o.status === 'Filled';
    ev(3, 2, 'fix', `35=8 ${full ? 'Filled' : 'Partial fill'}`, `150=F · ${fq(o.sym, fl.qty)} @ ${fpx(o.sym, fl.px)}`, {
      raw: execReport(o, { execType: 'F', status: full ? 2 : 1, lastPx: fl.px, lastQty: fl.qty, tm: fl.tm }),
      title: `Execution report: ${full ? 'filled' : 'partially filled'}`, note: `LastPx 31 and LastQty 32 give this fill; CumQty 14, LeavesQty 151 and AvgPx 6 give the running total. TrdMatchID 880 is the CLOB's trade ID. Commission 12 (0.20%) is illustrative, not zerohash pricing.${full ? ' GET /trades is the source of truth for clearing and settlement.' : ''}`, docs: ZH.DOCS.execReport,
    });
    S.flow.add(4);
    renderOrders(); renderFunds(); renderTerminal();
    await wait(650);
  }
  if (o.cum > 0 && !S.done[2]) { S.done[2] = true; renderRail(); }
}

const placeOrder = () => flow(async () => {
  const t = { ...S.ticket };
  const px = +t.px, qty = +t.qty, sym = t.sym, book = bookOf(sym);
  if (!(px > 0) || !(qty > 0)) return;
  if (!S.flags.skipChecks && (rulesError(t) || fundsError(t))) return;
  const o = { sym, clOrdId: rid('BW'), orderId: null, side: t.side, px, qty, tif: t.tif, cum: 0, avg: 0, status: 'Pending', bookId: null, ts: new Date() };
  S.orders.unshift(o);
  const verb = t.side === '1' ? 'buy' : 'sell';
  ev(0, 2, 'ui', `Limit ${verb} ${fq(sym, qty)} ${insOf(sym).base}`, `@ ${fpx(sym, px)}`, { title: `Kevin places a limit ${verb} on ${sym}`, note: 'The app sends the order to Brightwater\'s OMS, the same system that routes its equities orders.' });
  await wait(500);
  const nos = oe.build('D', [[50, S.customer.participant], [1, S.customer.account], [11, o.clOrdId], [22, 8], [48, sym], [55, sym], [54, t.side], [40, 2], [44, wpx(sym, px)], [38, wq(sym, qty)], [59, t.tif], [60, FIX.fixTime()]]);
  ev(2, 3, 'fix', '35=D NewOrderSingle', `${sym} ${verb}`, { raw: nos, title: 'New Order Single to the CLOB', note: 'Fully disclosed: SenderSubID 50 is Kevin\'s participant code and Account 1 is their CLOB account (firms/BRTWTR/accounts/[label]), so the order and the resulting position are Kevin\'s. OrdType 40=2 is limit; TimeInForce 59 is ' + TIF[t.tif] + '. The symbol rides on the order, so the same session serves all 10 instruments.', docs: ZH.DOCS.nos });
  await wait(600);
  o.orderId = rid('ZH');
  const err = rulesError(t) || fundsError(t);
  if (err) {
    o.status = 'Rejected';
    ev(3, 2, 'fix', '35=8 Rejected', '150=8', { raw: execReport(o, { execType: 8, status: 8, text: err }), title: 'CLOB rejects the order', note: `${err} The app normally blocks this before sending; with pre-trade checks off, the CLOB rejects it instead. Reject text is illustrative; see zerohash's FIX reject reasons.`, docs: ZH.DOCS.orderEntry });
    renderOrders(); renderTerminal(); return;
  }
  const r = book.submit({ side: t.side === '1' ? 'B' : 'S', px, qty, owner: 'me', tif: t.tif });
  if (r.killed) {
    o.status = 'Canceled';
    ev(3, 2, 'fix', '35=8 Canceled', 'FOK not fillable', { raw: execReport(o, { execType: 4, status: 4, text: 'Fill or kill could not be filled in full' }), title: 'Fill or kill: cancelled', note: 'FOK must execute in its entirety immediately, or it is cancelled with no partial fill.', docs: ZH.DOCS.trading });
    renderOrders(); renderTerminal(); return;
  }
  o.status = 'New';
  if (r.rested) { o.bookId = r.rested.id; if (t.side === '1') S.bal.hold += r.rested.qty * px * (1 + COMMISSION); }
  ev(3, 2, 'fix', '35=8 New', '150=0 accepted', { raw: execReport(o, { execType: 0, status: 0 }), title: 'Execution report: order accepted', note: r.fills.length ? 'Accepted, and the price crosses the spread, so it matches straight away.' : `Accepted and resting in the book with price/time priority. ${fq(sym, book.ahead(o.bookId))} ${insOf(sym).base} is queued ahead of it at this price or better.`, docs: ZH.DOCS.execReport });
  pushFeed(r.updates, sym); renderOrders(); renderMarket(); renderTerminal();
  await wait(600);
  if (r.fills.length) await reportFills(o, r.fills);
  if (t.tif === '3' && r.left > 1e-12) {
    o.status = o.cum > 0 ? 'Partial' : 'Canceled';
    o.leavesZero = true;
    ev(3, 2, 'fix', '35=8 Canceled', 'IOC remainder', { raw: execReport(o, { execType: 4, status: 4 }), title: 'IOC: unfilled remainder cancelled', note: 'Immediate or cancel keeps any fills and cancels the rest.', docs: ZH.DOCS.trading });
    if (o.cum > 0) o.status = 'Filled';
    renderOrders(); renderTerminal();
  }
  if (r.rested) {
    await wait(2600);
    if (o.status === 'Canceled') return;
    ev(3, 3, 'fix', 'Seller arrives at the CLOB', 'another participant', { title: 'Another participant sends a marketable order', note: 'The matching engine fills resting orders best price first, oldest first. Orders queued ahead of Kevin\'s fill first, then Kevin\'s.' });
    const side = o.side === '1' ? 'B' : 'S';
    const ahead = book.ahead(o.bookId);
    const left = o.qty - o.cum;
    const part = book.qty(left * 0.4);
    for (const qtyTake of [ahead + part, left - part]) {
      await wait(700);
      const tk = book.take(side, book.r8(qtyTake));
      pushFeed(tk.updates, sym); renderMarket(); renderTerminal();
      const mine = tk.fills.filter((f) => f.maker.id === o.bookId).map((f) => ({ px: f.px, qty: f.qty }));
      if (mine.length) await reportFills(o, mine);
    }
  }
});

const cancelOrder = (clOrdId) => {
  const o = S.orders.find((x) => x.clOrdId === clOrdId);
  if (!o || !['New', 'Partial'].includes(o.status) || !o.bookId) return;
  const cxl = rid('BWC');
  ev(2, 3, 'fix', '35=F OrderCancelRequest', o.sym, { raw: oe.build('F', [[11, cxl], [41, o.clOrdId], [1, S.customer.account], [50, S.customer.participant], [48, o.sym], [22, 8], [54, o.side], [60, FIX.fixTime()]]), title: 'Cancel the resting order', note: 'OrigClOrdID 41 points at the order to cancel.', docs: ZH.DOCS.orderEntry });
  const u = bookOf(o.sym).cancel(o.bookId);
  if (o.side === '1') S.bal.hold = Math.max(0, S.bal.hold - (o.qty - o.cum) * o.px * (1 + COMMISSION));
  o.status = 'Canceled';
  ev(3, 2, 'fix', '35=8 Canceled', '150=4', { raw: execReport(o, { execType: 4, status: 4 }), title: 'Execution report: cancelled', note: 'The order leaves the book; market data shows a 279=2 delete.', docs: ZH.DOCS.execReport });
  pushFeed([u], o.sym); renderOrders(); renderMarket(); renderTerminal(); renderFunds();
};
