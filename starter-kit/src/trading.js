/**
 * Flow 3, trading on zerohash's CLOB over FIX 5.0 SP2 (deck slide 6).
 *
 * Brightwater's OMS keeps two sessions open (TCP over TLS):
 *   Market data:  35=A logon, 35=x security list request -> 35=y (tick, size step, price band per symbol),
 *                 35=V per symbol (snapshot + updates, 10 levels) -> 35=W snapshot, 35=X updates
 *   Order entry:  35=A logon, 35=D new order -> 35=8 execution reports (New, Partial fill, Filled, Rejected),
 *                 35=F cancel
 *
 * Run the sessions on a FIX engine (QuickFIX/J, QuickFIX/n or similar): it handles sequence numbers,
 * heartbeats, resends and reconnects. This file gives the fields zerohash expects in each message, a
 * builder for tests and logs, and the pre-trade checks the app runs before sending an order.
 * Session ids, credentials and the gateway addresses come from zerohash during setup.
 */
export const SOH = '\x01';

export function fixTime(d = new Date()) {
  return d.toISOString().replace(/-/g, '').replace('T', '-').replace('Z', '');
}

/** Build one FIXT.1.1 message with the right BodyLength (9) and CheckSum (10). */
export function buildMessage({ msgType, senderCompId, targetCompId, seqNum, fields, sendingTime = fixTime() }) {
  const body = [[35, msgType], [49, senderCompId], [56, targetCompId], [34, seqNum], [52, sendingTime], ...fields]
    .map(([tag, value]) => `${tag}=${value}${SOH}`).join('');
  const head = `8=FIXT.1.1${SOH}9=${Buffer.byteLength(body)}${SOH}`;
  const sum = [...Buffer.from(head + body)].reduce((a, b) => a + b, 0) % 256;
  return `${head}${body}10=${String(sum).padStart(3, '0')}${SOH}`;
}

/** 35=A. EncryptMethod 0, heartbeat 30 s, reset sequence numbers (daily), FIX50SP2 (1137=9). */
export const logonFields = ({ heartbeatSecs = 30, resetSeqNum = true, credentials = [] } = {}) => [
  [98, 0], [108, heartbeatSecs], ...(resetSeqNum ? [[141, 'Y']] : []), ...credentials, [1137, 9],
];

/** 35=x: ask for every symbol's trading rules at start-up rather than hard-coding them. */
export const securityListRequestFields = (reqId) => [[320, reqId], [559, 4]];

/** 35=V: snapshot plus updates, 10 price levels, bids/offers/trades, for one symbol. */
export const marketDataRequestFields = (mdReqId, symbol) => [
  [262, mdReqId], [263, 1], [264, 10], [267, 3], [269, 0], [269, 1], [269, 2],
  [146, 1], [55, symbol], [48, symbol], [22, 8], [167, 'FXSPOT'],
];

/**
 * 35=D, limit order for one customer. Fully disclosed: SenderSubID (50) is the customer's participant code
 * and Account (1) is their CLOB account, firms/[platform]/accounts/[label].
 * side: '1' buy, '2' sell. tif (59): '0' Day, '1' GTC, '3' IOC, '4' FOK.
 */
export const newOrderSingleFields = ({ participantCode, fixAccount, clOrdId, symbol, side, price, qty, tif = '1' }) => [
  [50, participantCode], [1, fixAccount], [11, clOrdId], [22, 8], [48, symbol], [55, symbol],
  [54, side], [40, 2], [44, price], [38, qty], [59, tif], [60, fixTime()],
];

/** 35=F: cancel a resting order. */
export const cancelFields = ({ participantCode, fixAccount, clOrdId, origClOrdId, symbol, side }) => [
  [11, clOrdId], [41, origClOrdId], [1, fixAccount], [50, participantCode], [48, symbol], [22, 8], [54, side], [60, fixTime()],
];

/**
 * Checks the app runs before sending, mirroring the CLOB's rules, so Kevin sees a clear message
 * instead of a reject. rules comes from the 35=y security list: tick (969), minimum size step (562)
 * and the price band around the settlement price (1148/1149 around 1150).
 * Prices and sizes are strings, as they go on the wire.
 */
export function preTradeError({ price, qty }, rules, { minNotional = 1, maxNotional = 500000 } = {}) {
  const px = Number(price), q = Number(qty);
  if (!(px > 0) || !(q > 0)) return 'Enter a price and an amount.';
  const offStep = (v, step) => Math.abs(Math.round(v / step) * step - v) > step * 1e-6;
  if (offStep(px, rules.tick)) return `Price must be a multiple of ${rules.tick}.`;
  if (offStep(q, rules.qtyStep)) return `Amount must be a multiple of ${rules.qtyStep}.`;
  const notional = px * q;
  if (notional < minNotional || notional > maxNotional) return `Order value must be $${minNotional} to $${maxNotional.toLocaleString('en-US')}.`;
  const lo = rules.settle * (1 - rules.bandPct / 100), hi = rules.settle * (1 + rules.bandPct / 100);
  if (px < lo || px > hi) return `Price must be within ${rules.bandPct}% of the settlement price.`;
  return null;
}
