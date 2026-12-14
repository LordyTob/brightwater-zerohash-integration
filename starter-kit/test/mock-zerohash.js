/**
 * A local stand-in for zerohash's REST API, for tests only. It checks every request's signature with its
 * own copy of the documented scheme, records the calls, and answers in the documented shapes.
 */
import { createServer } from 'node:http';
import { createHmac, randomUUID } from 'node:crypto';

export function startMockZerohash({ apiKey, apiSecret, passphrase, platformCode }) {
  const calls = [];
  const balances = new Map();     // participant_code -> USD balance (cents)
  const transfers = [];
  const failNext = {};            // e.g. { 'POST /transfers': { status: 503, butApply: true } }

  const server = createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => (raw += c)).on('end', () => {
      const url = new URL(req.url, 'http://x');
      const key = `${req.method} ${url.pathname}`;
      const reply = (status, body) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };

      // Authentication, written independently of src/zerohash.js
      const ts = req.headers['x-scx-timestamp'];
      const payload = ts + req.method + req.url + (req.method === 'GET' ? '{}' : raw);
      const expected = createHmac('sha256', Buffer.from(apiSecret, 'base64')).update(payload).digest('base64');
      const authOk = req.headers['x-scx-api-key'] === apiKey && req.headers['x-scx-passphrase'] === passphrase
        && Math.abs(Date.now() / 1000 - Number(ts)) <= 60 && req.headers['x-scx-signed'] === expected;
      const body = raw ? JSON.parse(raw) : null;
      calls.push({ key, query: Object.fromEntries(url.searchParams), body, authOk });
      if (!authOk) return reply(403, { error: true, message: 'invalid signature' });

      const fail = failNext[key];
      if (fail) delete failNext[key];

      switch (key) {
        case 'POST /participants/onboarding_token':
          return reply(200, { message: { email: body.email, token: 'jwt.onboarding.' + randomUUID() } });
        case 'POST /client_auth_token':
          return reply(201, { message: { token: 'jwt.fund.' + randomUUID(), deposit_intent_id: randomUUID() } });
        case 'POST /clob/accounts':
          return reply(202, { message: { participant_code: body.participant_code, account_group: platformCode, account_label: body.account_label, prefunded: body.prefunded, account_tier: null, customer_account_urn: '' } });
        case 'POST /transfers': {
          if (fail && !fail.butApply) return reply(fail.status, { errors: ['rejected by mock'] });
          if (transfers.some((t) => t.client_transfer_id === body.client_transfer_id)) return reply(400, { errors: ['unique client_transfer_id'] });
          const t = { id: transfers.length + 1, status: 'approved', ...body, prefunded: false, admin_transfer: false, movement_id: null };
          transfers.push(t);
          balances.set(body.to_participant_code, (balances.get(body.to_participant_code) || 0) + Math.round(Number(body.amount) * 100));
          if (fail) return reply(fail.status, { error: 'mock: applied, then failed' }); // outcome unknown to the caller
          return reply(201, { message: t });
        }
        case 'GET /transfers':
          return reply(200, { message: transfers.filter((t) => t.client_transfer_id === url.searchParams.get('client_transfer_id')), page: 1, total_pages: 1 });
        case 'GET /accounts': {
          const code = url.searchParams.get('account_owner');
          return reply(200, { message: [{ asset: 'USD', account_owner: code, account_type: 'available', account_group: platformCode, account_label: `bw-${code.toLowerCase()}`, balance: ((balances.get(code) || 0) / 100).toFixed(2) }], page: 1, total_pages: 1 });
        }
        case 'GET /trades':
          return reply(200, { message: [] });
        case 'GET /fund/transactions':
          return reply(200, { message: [], page: 1, page_size: 50, total_pages: 1 });
        default:
          return reply(404, { error: 'not in mock' });
      }
    });
  });
  return new Promise((resolve) => server.listen(0, () => resolve({
    url: `http://127.0.0.1:${server.address().port}`, calls, transfers, failNext, close: () => server.close(),
  })));
}
