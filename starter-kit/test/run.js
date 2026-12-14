/**
 * End-to-end check of the starter kit against the local mock: `npm test`. No zerohash account needed.
 */
import { generateKeyPairSync, sign as rsaSign, createHmac, randomUUID } from 'node:crypto';
import { startMockZerohash } from './mock-zerohash.js';
import { createZerohashClient } from '../src/zerohash.js';
import { createMemoryStore } from '../src/store.js';
import { createServer } from '../src/server.js';
import { verifyWebhook } from '../src/webhooks.js';
import { buildMessage, newOrderSingleFields, preTradeError, SOH } from '../src/trading.js';

let failures = 0;
const check = (name, ok, extra = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? '  ' + extra : ''}`); if (!ok) failures++; };

const creds = { apiKey: 'test-key', apiSecret: Buffer.from('test-secret-0123456789').toString('base64'), passphrase: 'test-pass', platformCode: 'BRTWTR' };
const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });

const zhMock = await startMockZerohash(creds);
const config = { platformCode: 'BRTWTR', floatAccountLabel: 'float', webhooks: { publicKey, hmacSecret: null } };
const ctx = { config, zh: createZerohashClient({ baseUrl: zhMock.url, ...creds }), store: createMemoryStore() };

const kevin = { userId: 'u-1', email: 'kevin.chen@example.com', participantCode: 'CUS123' };
const bank = { cash: 1335.05, debits: 0, async debitCash(_u, a) { this.cash -= Number(a); this.debits++; }, async reverseDebit(_u, a) { this.cash += Number(a); } };
let webhookDone;
const server = createServer(ctx, { currentUser: async () => kevin, bank, onWebhookDone: (...a) => webhookDone?.(a) });
await new Promise((r) => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}`;

const api = async (method, path, body) => (await fetch(base + path, { method, body: body && JSON.stringify(body) })).json();
const calls = (key) => zhMock.calls.filter((c) => c.key === key);
async function postWebhook(payload, { id = randomUUID(), ts = Date.now(), badSig = false } = {}) {
  const raw = JSON.stringify(payload);
  const sig = rsaSign('sha256', Buffer.from(raw + ts), privateKey).toString('hex');
  const done = new Promise((r) => (webhookDone = r));
  const res = await fetch(base + '/webhooks/zerohash', { method: 'POST', body: raw, headers: {
    'x-zh-hook-notification-id': id, 'x-zh-hook-timestamp': String(ts), 'x-zh-hook-payload-type': 'test',
    'x-zh-hook-rsa-signature': badSig ? sig.replace(/^./, (c) => (c === 'a' ? 'b' : 'a')) : sig,
  } });
  const body = await res.json();
  if (res.status === 200 && body.received) await done;
  return { status: res.status, body };
}

// Flow 1: onboarding
const ob = await api('POST', '/api/crypto/onboarding-token');
check('onboarding token returned', typeof ob.token === 'string');
check('POST /participants/onboarding_token signed and sent the email', calls('POST /participants/onboarding_token')[0]?.authOk && calls('POST /participants/onboarding_token')[0].body.email === kevin.email);
const approvedId = randomUUID();
await postWebhook({ participant_code: 'CUS123', participant_status: 'submitted', timestamp: Date.now() });
check('no CLOB account before approval', calls('POST /clob/accounts').length === 0);
await postWebhook({ participant_code: 'CUS123', participant_status: 'approved', timestamp: Date.now() }, { id: approvedId });
const clob = calls('POST /clob/accounts');
check('approval creates one CLOB account', clob.length === 1 && clob[0].body.account_label === 'bw-cus123' && clob[0].body.prefunded === true);
check('store has the FIX account', (await ctx.store.getParticipant('CUS123')).clobAccount.fixAccount === 'firms/BRTWTR/accounts/bw-cus123');
check('a repeated notification is ignored', (await postWebhook({ participant_code: 'CUS123', participant_status: 'approved' }, { id: approvedId })).body.duplicate === true && calls('POST /clob/accounts').length === 1);
check('a bad signature is refused', (await postWebhook({ participant_code: 'CUS123', participant_status: 'approved' }, { badSig: true })).status === 401);
check('a stale timestamp is refused', (await postWebhook({ participant_code: 'CUS123', participant_status: 'approved' }, { ts: Date.now() - 6 * 60 * 1000 })).status === 401);

// Flow 2: AUTH deposit
const ft = await api('POST', '/api/crypto/fund-token', { referenceId: 'BW-DEP-1' });
const ftCall = calls('POST /client_auth_token')[0];
check('fund token with fwc permission', ft.token && ft.depositIntentId && ftCall.body.permissions[0] === 'fwc' && ftCall.body.participant_code === 'CUS123');
await postWebhook({ participant_code: 'CUS123', platform_code: 'BRTWTR', fund_asset: 'USDC', quantity: '2500.00', notional: '2495.00', transaction_id: 'tx-1', success: false, status_reason_code: 'ASSET_DEPEGGED' });
check('a failed deposit credits nothing', zhMock.transfers.length === 0);
await postWebhook({ participant_code: 'CUS123', platform_code: 'BRTWTR', fund_asset: 'USDC', quantity: '2500.00', notional: '2495.00', transaction_id: 'tx-2', success: true, status_reason_code: 'DEPOSIT_PROCESSED' });
const t1 = zhMock.transfers[0];
check('DEPOSIT_PROCESSED moves 2500.00 from the float to Kevin', t1 && t1.amount === '2500.00' && t1.from_account_label === 'float' && t1.to_account_label === 'bw-cus123' && t1.client_transfer_id === 'fund-tx-2');
check('GET signs {} and reads USD balance', calls('GET /accounts').every((c) => c.authOk) && calls('GET /accounts')[0].query.asset === 'USD');

// Flow 2: Brightwater Cash, where the first POST /transfers times out after zerohash applied it
zhMock.failNext['POST /transfers'] = { status: 503, butApply: true };
const ci = await api('POST', '/api/crypto/cash-in', { amount: '500.00', requestId: 'r-1' });
check('unknown outcome is looked up, not paid twice', ci.buyingPower === '3000.00' && zhMock.transfers.length === 2 && calls('GET /transfers').length === 1, JSON.stringify(ci));
check('cash debited once', bank.debits === 1 && Math.abs(bank.cash - 835.05) < 1e-9);
zhMock.failNext['POST /transfers'] = { status: 400 };
await api('POST', '/api/crypto/cash-in', { amount: '100.00', requestId: 'r-2' });
check('a rejected transfer gives the cash back', Math.abs(bank.cash - 835.05) < 1e-9 && zhMock.transfers.length === 2);

// Flow 4: portfolio
const pf = await api('GET', '/api/crypto/portfolio');
check('portfolio reads trades, balances and funding', pf.balances?.USD === '3000.00' && Array.isArray(pf.trades) && Array.isArray(pf.funding));
check('every REST call was signed correctly', zhMock.calls.every((c) => c.authOk));

// Flow 3: FIX messages and pre-trade checks
const msg = buildMessage({ msgType: 'D', senderCompId: 'BRTWTR-OE', targetCompId: 'ZERO', seqNum: 2, fields: newOrderSingleFields({ participantCode: 'CUS123', fixAccount: 'firms/BRTWTR/accounts/bw-cus123', clOrdId: 'BW-1', symbol: 'BTC/USD', side: '1', price: '48061.83', qty: '0.01000000', tif: '1' }) });
const [, len] = msg.match(/9=(\d+)\x01/);
const bodyStart = msg.indexOf('35=');
const sumAt = msg.lastIndexOf('10=');
const sum = [...Buffer.from(msg.slice(0, sumAt))].reduce((a, b) => a + b, 0) % 256;
check('FIX BodyLength and CheckSum are right', Number(len) === Buffer.byteLength(msg.slice(bodyStart, sumAt)) && msg.slice(sumAt) === `10=${String(sum).padStart(3, '0')}${SOH}`);
check('FIX order carries tag 50 and tag 1', msg.includes(`${SOH}50=CUS123${SOH}`) && msg.includes(`${SOH}1=firms/BRTWTR/accounts/bw-cus123${SOH}`));
const btc = { tick: 0.01, qtyStep: 0.00000001, settle: 48061.83, bandPct: 60 };
check('pre-trade: valid order passes', preTradeError({ price: '48061.83', qty: '0.01' }, btc) === null);
check('pre-trade: off-tick price blocked', /multiple of 0.01/.test(preTradeError({ price: '48061.835', qty: '0.01' }, btc)));
check('pre-trade: under $1 blocked', /Order value/.test(preTradeError({ price: '48061.83', qty: '0.00001' }, btc)));
check('pre-trade: outside the 60% band blocked', /within 60%/.test(preTradeError({ price: '80000.00', qty: '0.01' }, btc)));

// Webhooks signed with HMAC instead of RSA
const ts = String(Date.now()), raw = '{"a":1}';
const hm = createHmac('sha256', 'hook-secret').update(raw + ts).digest('hex');
check('HMAC webhook signature accepted', verifyWebhook(raw, { 'x-zh-hook-timestamp': ts, 'x-zh-hook-signature': hm }, { hmacSecret: 'hook-secret' }).ok);
check('HMAC with the wrong secret refused', !verifyWebhook(raw, { 'x-zh-hook-timestamp': ts, 'x-zh-hook-signature': hm }, { hmacSecret: 'other' }).ok);

server.close(); zhMock.close();
console.log(failures ? `${failures} failed` : 'all passed');
process.exitCode = failures ? 1 : 0;
