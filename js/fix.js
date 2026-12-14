/*
 * fix.js — tiny FIX 5.0 SP2 (FIXT.1.1) message builder for display.
 * Computes a real BodyLength (9) and CheckSum (10) so the messages look
 * exactly like what Brightwater's OMS would put on the wire.
 * The demo shows "|" in place of the SOH (\x01) delimiter, as zerohash's docs do.
 */
(function (global) {
  const SOH = '\x01';

  function fixTime(d = new Date()) {
    const p = (n, w = 2) => String(n).padStart(w, '0');
    return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}-` +
      `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}.${p(d.getUTCMilliseconds(), 3)}`;
  }

  class FixSession {
    constructor(name, sender, target) {
      this.name = name;
      this.sender = sender;
      this.target = target;
      this.seqOut = 1; // our outbound sequence
      this.seqIn = 1;  // zerohash's outbound sequence
    }
    reset() { this.seqOut = 1; this.seqIn = 1; }

    /** Build a message. dir = 'out' (Brightwater -> zerohash) or 'in' (zerohash -> Brightwater). */
    build(msgType, fields, dir = 'out') {
      const out = dir === 'out';
      const header = [
        [35, msgType],
        [49, out ? this.sender : this.target],
        [56, out ? this.target : this.sender],
        [34, out ? this.seqOut++ : this.seqIn++],
        [52, fixTime()],
      ];
      const body = header.concat(fields).map(([t, v]) => `${t}=${v}`).join(SOH) + SOH;
      const start = `8=FIXT.1.1${SOH}9=${body.length}${SOH}`;
      let sum = 0;
      const pre = start + body;
      for (let i = 0; i < pre.length; i++) sum += pre.charCodeAt(i);
      const msg = `${pre}10=${String(sum % 256).padStart(3, '0')}${SOH}`;
      return msg.split(SOH).join('|');
    }
  }

  /** Human-readable tag names used in the payload inspector. */
  const TAGS = {
    1: 'Account', 6: 'AvgPx', 8: 'BeginString', 9: 'BodyLength', 10: 'CheckSum', 11: 'ClOrdID',
    12: 'Commission', 13: 'CommType', 14: 'CumQty', 17: 'ExecID', 22: 'SecurityIDSource',
    31: 'LastPx', 32: 'LastQty', 34: 'MsgSeqNum', 35: 'MsgType', 37: 'OrderID', 38: 'OrderQty',
    39: 'OrdStatus', 40: 'OrdType', 41: 'OrigClOrdID', 44: 'Price', 48: 'SecurityID',
    49: 'SenderCompID', 50: 'SenderSubID', 52: 'SendingTime', 54: 'Side', 55: 'Symbol',
    56: 'TargetCompID', 58: 'Text', 59: 'TimeInForce', 60: 'TransactTime', 98: 'EncryptMethod',
    108: 'HeartBtInt', 146: 'NoRelatedSym', 150: 'ExecType', 151: 'LeavesQty', 167: 'SecurityType',
    262: 'MDReqID', 263: 'SubscriptionRequestType', 264: 'MarketDepth', 267: 'NoMDEntryTypes',
    268: 'NoMDEntries', 269: 'MDEntryType', 270: 'MDEntryPx', 271: 'MDEntrySize', 273: 'MDEntryTime',
    278: 'MDEntryID', 279: 'MDUpdateAction', 381: 'GrossTradeAmt', 553: 'Username',
    554: 'Password', 141: 'ResetSeqNumFlag', 320: 'SecurityReqID', 559: 'SecurityListRequestType', 969: 'MinPriceIncrement', 562: 'MinTradeVol', 1306: 'PriceLimitType', 1148: 'LowLimitPrice', 1149: 'HighLimitPrice', 1150: 'TradingReferencePrice', 880: 'TrdMatchID', 1137: 'DefaultApplVerID', 1151: 'SecurityGroup',
  };

  global.FIX = { FixSession, fixTime, TAGS };
})(window);
