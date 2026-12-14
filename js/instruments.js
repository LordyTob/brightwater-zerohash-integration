/*
 * instruments.js — launch instruments (shared list: /mnt/project-files/shared/instruments.md).
 * Tick size and quantity precision come from docs.zerohash.com/docs/supported-instruments.
 * Prices: CoinDesk's USD price for each coin on 13 December 2026 (about 15:50 UTC), hard-coded.
 * The order books open around this mark price and then move randomly; there is no live feed.
 */
(function (global) {
  const LIST = [
    { sym: 'BTC/USD', base: 'BTC', tick: 0.01, qtyStep: 0.00000001, mid: 48061.83 },
    { sym: 'ETH/USD', base: 'ETH', tick: 0.01, qtyStep: 0.00000001, mid: 1484.78 },
    { sym: 'SOL/USD', base: 'SOL', tick: 0.01, qtyStep: 0.00000001, mid: 57.68 },
    { sym: 'XRP/USD', base: 'XRP', tick: 0.0001, qtyStep: 0.000001, mid: 0.7852 },
    { sym: 'DOGE/USD', base: 'DOGE', tick: 0.00001, qtyStep: 0.1, mid: 0.04819 },
    { sym: 'LTC/USD', base: 'LTC', tick: 0.01, qtyStep: 0.00000001, mid: 39.76 },
    { sym: 'AVAX/USD', base: 'AVAX', tick: 0.01, qtyStep: 0.00000001, mid: 5.83 },
    { sym: 'LINK/USD', base: 'LINK', tick: 0.001, qtyStep: 0.01, mid: 7.25 },
    { sym: 'ADA/USD', base: 'ADA', tick: 0.0001, qtyStep: 0.000001, mid: 0.1243 },
    { sym: 'BCH/USD', base: 'BCH', tick: 0.01, qtyStep: 0.00000001, mid: 187.05 },
  ];

  const decimals = (step) => {
    const s = step.toFixed(10).replace(/0+$/, '');
    const i = s.indexOf('.');
    return i < 0 ? 0 : s.length - i - 1;
  };

  for (const ins of LIST) {
    ins.pxDp = decimals(ins.tick);
    ins.qtyDp = decimals(ins.qtyStep);
    // Settlement price (zerohash uses the daily 4 p.m. ET VWAP) for the ±60% price band.
    // zerohash's settlement prices aren't public, so the demo uses the same mark price.
    ins.settle = +ins.mid.toFixed(ins.pxDp);
  }

  global.INSTRUMENTS = LIST;
  global.instrument = (sym) => LIST.find((i) => i.sym === sym);
})(window);
