// Funding from Brightwater Cash: amount checks, the ledger debit, POST /transfers from the float, and balance checks.
// Also checks that the app offers no withdrawal anywhere.
const puppeteer = require('puppeteer-core');
const path = require('path');
const out = process.argv[2] || '.';
const page = 'file://' + path.resolve(__dirname, '../index.html');
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox', '--allow-file-access-from-files'] });
  const p = await b.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) errs.push('CHECK ' + what); };
  await p.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 2 });
  await p.goto(page, { waitUntil: 'networkidle0' });
  const phone = await p.$('.phone');
  const snap = async (n) => { await new Promise((r) => setTimeout(r, 350)); await phone.screenshot({ path: `${out}/m-${n}.png` }); };
  const until = (f, a) => p.waitForFunction(f, { timeout: 60000 }, a);
  const ready = (sel) => until((s) => { const e = document.querySelector(s); return e && !e.disabled; }, sel);
  const click = async (sel) => { await ready(sel); await p.evaluate((s) => document.querySelector(s).click(), sel); };
  const text = (t) => until((x) => document.querySelector('#screen').innerText.includes(x), t);
  const titles = () => p.evaluate(() => [...document.querySelectorAll('#seq .hit title')].map((e) => e.textContent.trim()));
  const bal = () => p.evaluate(() => document.querySelector('#panelFunds .bal').innerText.replace(/\n+/g, ' | '));
  const typeCash = (v) => p.evaluate((x) => { const i = document.querySelector('#cashAmt'); i.value = x; i.dispatchEvent(new Event('input', { bubbles: true })); }, v);
  const noWithdraw = () => p.evaluate(() => !document.querySelector('[data-act*=ithdraw], [data-arg=withdraw]') && !/withdraw/i.test(document.querySelector('#screen').innerText));

  // Onboard
  await click('[data-act=startOnboarding]'); await click('[data-act=submitKyc]');
  await text("You're approved"); await click('#screen [data-act=goStep][data-arg="1"]');
  await text('Buying power'); await snap('01-home');
  check(await noWithdraw(), 'home screen has no Withdraw button');
  // Add funds: pick Brightwater Cash
  await click('[data-act=openAddFunds]'); await ready('[data-act=pickCash]'); await snap('02-add-funds');
  await click('[data-act=pickCash]'); await ready('#cashGo'); await snap('03-cash-amount');
  // Amount checks: more than the cash balance, then zero, then the default $500
  await typeCash('2000');
  check(await p.evaluate(() => document.querySelector('#cashGo').disabled && document.querySelector('#cashHint').textContent.includes('$1,335.05')), 'over the cash balance is blocked');
  await typeCash('0');
  check(await p.evaluate(() => document.querySelector('#cashGo').disabled), 'zero is blocked');
  await typeCash('500');
  await click('#cashGo'); await text('$500.00 added'); await ready('#screen [data-act=goStep][data-arg="2"]'); await snap('04-cash-added');
  const after = await bal();
  console.log('after cash in:', after);
  check(after.includes('USD available | $500.00'), 'buying power is $500.00');
  check(after.includes('Brightwater Cash (bank ledger) | $835.05'), 'bank cash is $835.05');
  const t = await titles();
  const want = ['Tap "Add from Brightwater Cash"', "Debit Kevin's cash account", 'POST /transfers', 'GET /accounts', 'Buying power updated'];
  check(want.every((w) => t.some((x) => x.includes(w))), 'trace shows debit, POST /transfers, GET /accounts');
  check(!t.some((x) => /withdraw|payment_status_changed|GET \/payments/i.test(x)), 'trace has no withdrawal messages');
  check(await p.evaluate(() => ![...document.querySelectorAll('[data-act=refTab]')].some((e) => /withdraw/i.test(e.textContent))), 'flow reference has no Withdrawal tab');
  // Buy a little BTC at the best ask with the $500, then open the portfolio: still no withdrawal anywhere
  // (The default ticket is about $1,000, more than the $500, so the button stays disabled until the amount changes.)
  await click('#screen [data-act=goStep][data-arg="2"]'); await until(() => document.querySelector('.mladder .s') && document.querySelector('#tPx'));
  await p.evaluate(() => {
    const set = (id, v) => { const i = document.querySelector(id); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); };
    set('#tPx', document.querySelector('.mladder .s span:first-of-type').textContent.replace(/,/g, '')); set('#tQty', '0.005');
  });
  await click('#tGo'); await until(() => [...document.querySelectorAll('.pill')].some((x) => x.textContent === 'Filled'));
  // The order flow stays busy for a moment after the fill, so retry the Flow 4 tab until the portfolio opens.
  for (let i = 0; i < 40 && !(await p.evaluate(() => document.body.innerText.includes('Holdings'))); i++) {
    await p.evaluate(() => document.querySelector('.flow-tab[data-arg="3"]').click()); await new Promise((r) => setTimeout(r, 300));
  }
  await until(() => document.body.innerText.includes('Holdings'));
  check(await noWithdraw(), 'portfolio screen has no Withdraw button');
  check(!/withdraw/i.test(await p.evaluate(() => document.body.innerText)), 'no "withdraw" text anywhere on the page');
  console.log((await titles()).length, 'events');
  await p.screenshot({ path: `${out}/m-full.png` });
  console.log(errs.length ? errs.join('\n') : 'no errors');
  if (errs.length) process.exitCode = 1;
  await b.close();
})();
