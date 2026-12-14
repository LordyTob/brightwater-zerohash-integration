/*
 * main.js: wires buttons (data-act) and inputs to actions, runs Play all steps and Reset,
 * then starts the demo. Loaded last, after core.js, the flows and the UI.
 */

function selectSym(sym) {
  const ins = insOf(sym);
  S.ticket.sym = sym;
  S.ticket.px = bookOf(sym).best(S.ticket.side === '1' ? 'B' : 'S').px;
  S.ticket.qty = defaultQty(ins);
  if (S.screen === 'trade') renderScreen();
  renderTerminal();
}

const ACT = {
  startOnboarding, submitKyc, startDeposit, pickConnection, linkAccount, confirmDeposit, placeOrder, cancelOrder, selectSym,
  openAddFunds, pickCash, closeSheet, confirmCashIn,
  toReview: () => { if (!(S.deposit.amount > 0)) return; S.screen = 'review'; renderScreen(); },
  backToAsset: () => { S.screen = 'asset'; renderScreen(); },
  retryDeposit: () => { S.screen = 'asset'; renderScreen(); },
  side: (v) => { S.ticket.side = v; S.ticket.px = bookOf().best(v === '1' ? 'B' : 'S').px; renderScreen(); },
  selEv: (i) => { S.sel = +i; renderSeq(); renderInspector(); },
  copy: (k) => { navigator.clipboard?.writeText(copyBuf[k] || '').catch(() => {}); },
  refTab: (id) => { S.ref = id; renderRef(); },
  goStep: (i) => {
    i = +i;
    if (S.busy || (i > 0 && !S.done[i - 1])) return;
    S.step = i; S.grp = null;
    if (i === 0) S.screen = S.done[0] ? 'approved' : 'intro';
    if (i === 1) S.screen = 'home';
    renderRail(); renderNote();
    if (i === 2) return enterTrade();
    if (i === 3) return enterPortfolio();
    renderScreen();
  },
};

document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-act]');
  if (!a || a.disabled) return;
  const fn = ACT[a.dataset.act];
  if (fn) fn(a.dataset.arg);
});

document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.dataset.flag) { S.flags[t.dataset.flag] = t.checked; renderTicket(); return; }
  const k = t.dataset.bind; if (!k) return;
  if (k === 'sym') return selectSym(t.value);
  const money = (v) => parseFloat(String(v).replace(/[$,]/g, '')) || 0;
  if (k === 'cashAmt') { S.cashIn.amount = money(t.value); const e = cashErr(); $('cashGo').disabled = !!e || S.busy; $('cashHint').textContent = e; return; }
  if (S.screen === 'trade') { S.ticket[k] = t.value; renderTicket(); }
  else {
    S.deposit[k] = k === 'amount' ? parseFloat(String(t.value).replace(/,/g, '')) || 0 : t.value;
    if ($('depRecv')) $('depRecv').textContent = usd(Math.max(0, S.deposit.amount));
  }
});
document.addEventListener('change', (e) => { if (e.target.dataset.flag) S.flags[e.target.dataset.flag] = e.target.checked; });

$('btnMermaid').onclick = () => { const f = REF.FLOWS.find((x) => x.id === S.ref); navigator.clipboard?.writeText(REF.mermaid(f)).then(() => { $('btnMermaid').textContent = 'Copied'; setTimeout(() => { $('btnMermaid').textContent = 'Copy as Mermaid'; }, 1500); }).catch(() => {}); };

function reset() {
  runId++;
  clearInterval(ticker);
  md.reset(); oe.reset();
  S = freshState();
  books = {};
  INSTRUMENTS.forEach((ins, i) => { books[ins.sym] = new OrderBook(ins, 7 + i * 131); });
  S.ticket.qty = defaultQty(insOf('BTC/USD'));
  renderAll();
}

async function idle() { while (S.busy) await wait(120); }

async function autoplay() {
  if (S.busy) return;
  reset();
  const id = runId;
  S.speed = 0.7;
  try {
    const step = async (fn, pause = 700) => { if (id !== runId) throw CANCEL; await fn(); await idle(); await wait(pause); };
    await step(startOnboarding);
    await step(submitKyc, 1000);
    await step(() => ACT.goStep(1));
    await step(startDeposit);
    await step(() => pickConnection('harbor'));
    await step(linkAccount);
    await step(() => ACT.toReview(), 900);
    await step(confirmDeposit, 1200);
    await step(() => ACT.goStep(2), 1200);
    S.ticket.side = '1'; S.ticket.px = bookOf().best('B').px; renderTicket();
    await step(placeOrder, 1500);
    await step(() => ACT.goStep(3));
  } catch (e) { if (e !== CANCEL) console.error(e); }
  if (id === runId) S.speed = 1;
}

$('btnReset').onclick = reset;
$('btnAuto').onclick = autoplay;
const clock = () => { $('clock').textContent = new Date().toISOString().slice(11, 19) + ' UTC'; };
clock(); setInterval(clock, 1000);
// Re-fit when the window or anything above the top row changes size (web fonts can re-wrap the step note).
addEventListener('resize', fitTop);
let refW = 0;
new ResizeObserver(() => { const w = $('refCards').clientWidth; if (w !== refW) { refW = w; drawRef(); } }).observe($('refCards'));
const fitRo = new ResizeObserver(fitTop);
[document.querySelector('.bar'), $('rail'), $('stepNote')].forEach((el) => fitRo.observe(el));
const ro = new ResizeObserver(() => { renderSeq(); if (S.mdOn) drawDepth(bookOf()); });
ro.observe($('seqWrap'));
reset();
