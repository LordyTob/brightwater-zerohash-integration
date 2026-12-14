const puppeteer = require('puppeteer-core');
const out = process.argv[2];
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox','--allow-file-access-from-files'] });
  const p = await b.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  await p.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 1 });
  await p.goto('file://' + require('path').resolve(__dirname, '../index.html'), { waitUntil: 'networkidle0' });
  await p.screenshot({ path: out + '/0-start.png' });
  await p.click('#btnAuto');
  const shotAt = async (name, cond) => { await p.waitForFunction(cond, { timeout: 60000 }); await new Promise(r=>setTimeout(r,400)); await p.screenshot({ path: out + '/' + name + '.png' }); };
  await shotAt('1-kyc', () => document.querySelector('#kycName'));
  await shotAt('2-onboarded', () => document.body.innerText.includes("You're approved"));
  await shotAt('3-connect', () => document.body.innerText.includes('Where is your crypto?'));
  await shotAt('4-deposited', () => document.body.innerText.includes('added') && document.querySelector('.okmark'));
  await shotAt('5-trade', () => document.querySelector('.mladder'));
  await shotAt('6-filled', () => [...document.querySelectorAll('.pill')].some(x => x.textContent === 'Filled'));
  await shotAt('7-portfolio', () => document.body.innerText.includes('Portfolio refreshed'));
  const info = await p.evaluate(() => ({
    events: [...document.querySelectorAll('#seq .hit title')].map(e => e.textContent.trim()),
    bids: document.querySelectorAll('.book .b').length, asks: document.querySelectorAll('.book .a').length,
    sw: document.documentElement.scrollWidth,
  }));
  console.log(JSON.stringify(info, null, 1));
  await p.evaluate(() => { const b = [...document.querySelectorAll('#seq .hit')].find(e => e.textContent.includes('NewOrderSingle')); b.dispatchEvent(new MouseEvent('click', {bubbles: true})); });
  await new Promise(r=>setTimeout(r,300));
  const ins = await p.$('#inspector'); await ins.screenshot({ path: out + '/inspector-fix.png' });
  await p.evaluate(() => { const b = [...document.querySelectorAll('#seq .hit')].find(e => e.textContent.includes('fund-transaction-update')); b.dispatchEvent(new MouseEvent('click', {bubbles: true})); });
  await new Promise(r=>setTimeout(r,300));
  await ins.screenshot({ path: out + '/inspector-webhook.png' });
  const refEl = await p.$('.ref'); await refEl.screenshot({ path: out + '/ref-onboarding.png' });
  await p.evaluate(() => document.querySelector('[data-act=refTab][data-arg=funding]').click()); await new Promise(r=>setTimeout(r,300)); await refEl.screenshot({ path: out + '/ref-funding.png' });
  console.log('reference tabs:', await p.evaluate(() => [...document.querySelectorAll('[data-act=refTab]')].map((t) => t.textContent).join(', ')));
  // full-page and phone width
  await p.screenshot({ path: out + '/8-full.png', fullPage: true });
  await p.setViewport({ width: 400, height: 900 });
  await new Promise(r=>setTimeout(r,500));
  console.log('mobile scrollWidth', await p.evaluate(() => document.documentElement.scrollWidth));
  await p.screenshot({ path: out + '/9-mobile.png', fullPage: false });
  console.log(errs.join('\n') || 'no errors');
  if (errs.length) process.exitCode = 1;
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
