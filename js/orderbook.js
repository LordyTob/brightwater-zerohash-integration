/*
 * orderbook.js — a market-by-order (MBO) book with price/time priority, as the
 * zerohash CLOB ranks orders (price first, then entry time). One book per instrument.
 * Pure logic, no DOM. Every change is returned as an MD update so the UI can
 * render the matching FIX 35=X incremental refresh.
 */
(function (global) {
  let idSeq = 0;
  const newId = () => (Date.now().toString(36) + (idSeq++).toString(36)).toUpperCase().padStart(13, '1').slice(-13);

  // Seeded random so every reset produces the same opening books.
  function rng(seed) {
    let s = seed;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
  }

  class OrderBook {
    constructor(ins, seed = 7) {
      this.ins = ins;
      this.symbol = ins.sym;
      this.rand = rng(seed);
      this.bids = []; // best (highest) first, then oldest first
      this.asks = []; // best (lowest) first, then oldest first
      this.fair = ins.mid;
      this.seed(ins.mid);
    }

    px(n) { const t = this.ins.tick; return +(Math.round(n / t) * t).toFixed(this.ins.pxDp); }
    pxDown(n) { const t = this.ins.tick; return +(Math.floor(n / t + 1e-9) * t).toFixed(this.ins.pxDp); }
    pxUp(n) { const t = this.ins.tick; return +(Math.ceil(n / t - 1e-9) * t).toFixed(this.ins.pxDp); }
    /** Price step between seeded levels: about 0.9 bp of the price, but never less than one tick. */
    unit() { return Math.max(this.ins.mid * 0.00009, this.ins.tick); }
    qty(n) { const s = this.ins.qtyStep; return +(Math.max(s, Math.floor(n / s) * s)).toFixed(this.ins.qtyDp); }
    r8(n) { return +n.toFixed(this.ins.qtyDp); }

    seed(mid) {
      // Bids round down and asks round up to the tick, so the opening book never crosses,
      // even for low-priced coins where one tick is wider than the usual level spacing.
      const step = this.unit();
      for (let i = 0; i < 15; i++) {
        this.rest({ side: 'B', px: this.pxDown(mid - step * (0.6 + i * (1 + this.rand() * 1.4))), qty: this.size(), owner: 'mkt' }, true);
        this.rest({ side: 'S', px: this.pxUp(mid + step * (0.6 + i * (1 + this.rand() * 1.4))), qty: this.size(), owner: 'mkt' }, true);
      }
    }

    /** Resting size: between about $300 and $45,000 of notional. */
    size() { return this.qty((300 + this.rand() ** 2 * 45000) / this.ins.mid); }

    sideList(side) { return side === 'B' ? this.bids : this.asks; }

    sort() {
      this.bids.sort((a, b) => b.px - a.px || a.ts - b.ts);
      this.asks.sort((a, b) => a.px - b.px || a.ts - b.ts);
    }

    rest(o, silent) {
      const order = { id: newId(), ts: Date.now() + idSeq, ...o };
      this.sideList(o.side).push(order);
      this.sort();
      return silent ? order : { order, update: { action: 0, order: { ...order } } };
    }

    best(side) { return this.sideList(side)[0]; }
    mid() { return (this.bids[0].px + this.asks[0].px) / 2; }

    /** Aggregate MBO into price levels (market by price), 10 a side by default. */
    levels(side, n = 10) {
      const out = [];
      for (const o of this.sideList(side)) {
        const last = out[out.length - 1];
        if (last && last.px === o.px) { last.qty += o.qty; last.mine = last.mine || o.owner === 'me'; last.count++; }
        else if (out.length < n) out.push({ px: o.px, qty: o.qty, mine: o.owner === 'me', count: 1 });
        else break;
      }
      return out;
    }

    consume(list, crosses, qty) {
      const fills = [], updates = [];
      let left = qty;
      while (left > 1e-12 && list.length && crosses(list[0])) {
        const maker = list[0];
        const q = this.r8(Math.min(left, maker.qty));
        maker.qty = this.r8(maker.qty - q);
        left = this.r8(left - q);
        fills.push({ px: maker.px, qty: q, maker: { ...maker } });
        if (maker.qty <= 1e-12) { list.shift(); updates.push({ action: 2, order: { ...maker, qty: 0 } }); }
        else updates.push({ action: 1, order: { ...maker } });
      }
      return { fills, updates, left };
    }

    /** Incoming limit order: match first, then rest the remainder unless IOC (59=3) or FOK (59=4). */
    submit({ side, px, qty, owner, tif }) {
      const opp = side === 'B' ? this.asks : this.bids;
      const crosses = (o) => (side === 'B' ? o.px <= px : o.px >= px);
      // FOK: fill the whole quantity now or nothing at all.
      if (tif === '4' && opp.filter(crosses).reduce((s, o) => s + o.qty, 0) < qty - 1e-12) return { fills: [], updates: [], rested: null, left: qty, killed: true };
      const m = this.consume(opp, crosses, qty);
      let rested = null;
      if (m.left > 1e-12 && tif !== '3' && tif !== '4') {
        const r = this.rest({ side, px, qty: m.left, owner });
        rested = r.order; m.updates.push(r.update);
      }
      return { fills: m.fills, updates: m.updates, rested, left: m.left };
    }

    /** Another participant's marketable order takes `qty` from `side`'s resting orders. */
    take(side, qty) {
      const m = this.consume(this.sideList(side), () => true, qty);
      return { fills: m.fills, updates: m.updates };
    }

    cancel(id) {
      for (const list of [this.bids, this.asks]) {
        const i = list.findIndex((o) => o.id === id);
        if (i >= 0) { const [o] = list.splice(i, 1); return { action: 2, order: { ...o, qty: 0 } }; }
      }
      return null;
    }

    /** Quantity resting ahead of an order on its side (queue position). */
    ahead(id) {
      for (const list of [this.bids, this.asks]) {
        const i = list.findIndex((o) => o.id === id);
        if (i >= 0) return this.r8(list.slice(0, i).reduce((s, o) => s + o.qty, 0));
      }
      return 0;
    }

    /** One tick of other participants' activity: new quotes near a drifting fair value, cancels. */
    tick() {
      const mid = this.ins.mid;
      this.fair += (this.rand() - 0.5) * mid * 0.00006;
      const updates = [];
      if (this.rand() < 0.55 || this.bids.length < 14 || this.asks.length < 14) {
        const side = this.rand() < 0.5 ? 'B' : 'S';
        const gap = this.unit() * (0.44 + this.rand() * 13.3);
        let px = side === 'B' ? this.fair - gap : this.fair + gap;
        px = side === 'B' ? Math.min(px, this.asks[0].px - this.ins.tick) : Math.max(px, this.bids[0].px + this.ins.tick);
        updates.push(this.rest({ side, px: this.px(px), qty: this.size(), owner: 'mkt' }).update);
      } else {
        const side = this.rand() < 0.5 ? 'B' : 'S';
        const list = this.sideList(side).filter((o) => o.owner !== 'me');
        if (list.length > 14) updates.push(this.cancel(list[Math.floor(this.rand() * list.length)].id));
      }
      // Keep 10 price levels a side: where a side shows fewer, add orders just past its deepest level.
      // This matters where one tick is a wide step (AVAX, ADA), so new quotes often share a price.
      for (const side of ['B', 'S']) {
        let lv;
        while ((lv = this.levels(side)).length < 10) {
          const edge = lv[lv.length - 1].px, g = this.unit() * (1 + this.rand());
          updates.push(this.rest({ side, px: side === 'B' ? this.pxDown(edge - g) : this.pxUp(edge + g), qty: this.size(), owner: 'mkt' }).update);
        }
      }
      return updates;
    }
  }

  global.OrderBook = OrderBook;
})(window);
