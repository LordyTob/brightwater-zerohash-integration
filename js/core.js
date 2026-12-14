/*
 * core.js: constants, state and helpers shared by the rest of the demo.
 *
 * The demo is plain scripts that share one global scope, loaded by index.html in this order:
 *   js/core.js                  constants, state, helpers, the flow runner, and ev() (one arrow in the trace)
 *   js/flows/1-onboarding.js    each flow is one async function per user action,
 *   js/flows/2-funding.js       with every zerohash call in the order it happens
 *   js/flows/3-trading.js
 *   js/flows/4-flow-of-funds.js
 *   js/ui/phone.js              Kevin's Brightwater app
 *   js/ui/panels.js             flow tabs, trace, inspector, market monitor, balances, FIX feed, flow reference
 *   js/main.js                  wiring, Play all steps, Reset, start-up
 * Plain scripts, not ES modules, so the page still works when opened straight from disk.
 */

const LANES = ['Customer app', 'zerohash SDK', 'Brightwater backend / OMS', 'zerohash', 'AUTH · exchange'];
const STEPS = [
  { t: 'Onboarding', d: 'User Onboarding SDK, KYC, CLOB account', note: '<b>Flow 1, onboarding.</b> Brightwater\'s backend asks zerohash for a short-lived onboarding token, the app opens the User Onboarding SDK, and zerohash runs KYC. Kevin becomes a zerohash participant in their own right (the fully disclosed model) and gets a CLOB trading account.' },
  { t: 'Funding', d: 'AUTH deposit or Brightwater Cash', note: '<b>Flow 2, funding.</b> The Fund SDK with AUTH lets Kevin link an existing Harbor Exchange account and send USDC by picking an account, not an address. zerohash converts it to USD into Brightwater\'s account, and Brightwater credits Kevin. Kevin can also add money straight from Brightwater Cash (a ledger transfer, no SDK).' },
  { t: 'Trading', d: 'CLOB over FIX: 10 USD pairs', note: '<b>Flow 3, trading.</b> Brightwater\'s OMS opens one FIX market data session and one order entry session; together they carry all 10 launch instruments. The book streams as a snapshot plus order-level increments and is shown as 10 price levels a side. A limit order rests in the book, then fills.' },
  { t: 'Flow of funds', d: 'Clearing, balances, history over REST', note: '<b>Flow of funds.</b> Brightwater reads trade clearing status, balances and funding history over REST to show Kevin the portfolio and reconcile its own books. The panel below traces every dollar through five hops: Source, Transfer, Convert, Hold, Trade.' },
];
const CONNECTIONS = [
  { id: 'harbor', name: 'Harbor Exchange', kind: 'Exchange account', color: '#1D4ED8', abbr: 'HX', acct: '••••0377' },
  { id: 'northpeak', name: 'Northpeak Wallet', kind: 'Self-custody wallet', color: '#1C1C1C', abbr: 'NP', acct: '0x91be…04d2' },
  { id: 'tidewell', name: 'Tidewell Exchange', kind: 'Exchange account', color: '#6B7075', abbr: 'TW', acct: '••••4821', soon: true },
  { id: 'larkspur', name: 'Larkspur Wallet', kind: 'Self-custody wallet', color: '#6B7075', abbr: 'LW', acct: '0x7a3f…c19e', soon: true },
];
const DEPOSIT_FEE_BPS = 20;  // illustrative, not zerohash pricing
const COMMISSION = 0.002;    // illustrative 0.20% on CLOB fills
const MIN_DEPOSIT = 1, MAX_DEPOSIT = 250000; // Fund defaults; max is platform-configurable
const RULES = { minNotional: 1, maxNotional: 500000, band: 0.6 }; // trading-on-the-clob
const CANCEL = Symbol('cancel');

const md = new FIX.FixSession('Market data', 'BRTWTR-MD', 'ZERO');
const oe = new FIX.FixSession('Order entry', 'BRTWTR-OE', 'ZERO');

let S, books = {}, ticker, runId = 0;

function freshState() {
  return {
    step: 0, done: [false, false, false, false], screen: 'intro', busy: false, speed: 1,
    flags: { manualReview: false, depeg: false, skipChecks: false },
    customer: { name: 'Kevin Chen', email: 'kevin.chen@example.com', participant: null, status: null, account: null },
    bal: { USD: 0, USDC: 0, hold: 0, pos: {} },
    bank: { brokerage: 16905.12, cash: 1335.05 }, // Brightwater's own ledger, outside zerohash
    deposit: { conn: 'harbor', asset: 'USDC', network: 'Ethereum', amount: 2500, result: null },
    cashIn: { amount: 500 },
    linked: {}, activity: [], last: null, grp: null,
    ticket: { sym: 'BTC/USD', side: '1', px: null, qty: 0.01, tif: '1' },
    orders: [], fills: [], events: [], sel: -1, feed: [],
    flow: new Set(), mdOn: false, oeOn: false, restOn: false, hookOn: false, ref: 'onboarding',
  };
}

const $ = (id) => document.getElementById(id);
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const usd = (n) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const num = (n, dp = 2) => n.toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp });
const conn = () => CONNECTIONS.find((c) => c.id === S.deposit.conn);
const rid = (p) => p + Math.random().toString(36).slice(2, 8).toUpperCase();
const insOf = (sym) => instrument(sym || S.ticket.sym);
const bookOf = (sym) => books[sym || S.ticket.sym];
const fpx = (sym, n) => num(n, insOf(sym).pxDp);                   // display price
const fq = (sym, n) => num(n, Math.min(insOf(sym).qtyDp, 8));      // display quantity
const wpx = (sym, n) => n.toFixed(insOf(sym).pxDp);                 // FIX wire price
const wq = (sym, n) => n.toFixed(insOf(sym).qtyDp);                 // FIX wire quantity
const mdReq = (sym) => 'BWMD-' + insOf(sym).base;
function defaultQty(ins) {
  const q = 1000 / ins.mid;
  const mag = 10 ** (Math.floor(Math.log10(q)) - 1);
  return +(Math.max(ins.qtyStep, Math.round(q / mag) * mag)).toFixed(ins.qtyDp);
}

async function wait(ms) {
  const id = runId;
  await new Promise((r) => setTimeout(r, ms * S.speed));
  if (id !== runId) throw CANCEL;
}

/** Run a flow; ignore cancellations from Reset; keep one flow at a time. */
async function flow(fn) {
  if (S.busy) return;
  const st = S;
  S.busy = true; renderScreen();
  try { await fn(); } catch (e) { if (e !== CANCEL) console.error(e); }
  finally { if (S === st) { S.busy = false; renderScreen(); } }
}

/** Add an arrow to the sequence diagram. */
function ev(from, to, kind, label, sub, detail = {}) {
  S.events.push({ from, to, kind, label, sub, step: S.step, grp: S.grp, ...detail });
  if (kind === 'rest') S.restOn = true;
  if (kind === 'hook') S.hookOn = true;
  renderLights();
  S.sel = S.events.length - 1;
  renderSeq(true); renderInspector();
}
