/**
 * Brightwater's backend endpoints for crypto, as a plain Node HTTP server with no dependencies.
 * The app only ever talks to these; the zerohash API keys stay on the server.
 *
 *   POST /api/crypto/onboarding-token   Flow 1: JWT for the User Onboarding SDK
 *   POST /api/crypto/fund-token         Flow 2: JWT for the Fund SDK (AUTH deposit)
 *   POST /api/crypto/cash-in            Flow 2: top up from Brightwater Cash   { "amount": "500.00", "requestId": "..." }
 *   GET  /api/crypto/portfolio          Flow 4: balances, trades, funding history
 *   POST /webhooks/zerohash             participant status and funding updates
 * Orders (flow 3) go from the OMS over FIX, not through this server: see trading.js.
 */
import { createServer as httpServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { loadConfig } from './config.js';
import { createZerohashClient } from './zerohash.js';
import { createMemoryStore } from './store.js';
import { createOnboardingToken, onParticipantStatus } from './onboarding.js';
import { createFundToken, cashIn, onFundTransaction } from './funding.js';
import { getPortfolio } from './portfolio.js';
import { verifyWebhook, webhookKind } from './webhooks.js';

const readBody = (req) => new Promise((resolve, reject) => {
  const chunks = [];
  req.on('data', (c) => chunks.push(c)).on('end', () => resolve(Buffer.concat(chunks))).on('error', reject);
});
const send = (res, status, data) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)); };

/**
 * currentUser(req) must return the signed-in Brightwater customer: { userId, email, participantCode }.
 * Take it from Brightwater's own session, never from the request body.
 * bank is Brightwater's core banking: { debitCash(userId, amount), reverseDebit(userId, amount) }.
 */
export function createServer(ctx, { currentUser, bank, onWebhookDone = () => {} }) {
  const routes = {
    'POST /api/crypto/onboarding-token': async (user) => ({ token: await createOnboardingToken(ctx, user.email) }),
    'POST /api/crypto/fund-token': async (user, body) => createFundToken(ctx, user.participantCode, body.referenceId),
    'POST /api/crypto/cash-in': async (user, body) => cashIn(ctx, {
      participantCode: user.participantCode, amountUsd: body.amount, requestId: body.requestId,
      debitCash: (amt) => bank.debitCash(user.userId, amt), reverseDebit: (amt) => bank.reverseDebit(user.userId, amt),
    }),
    'GET /api/crypto/portfolio': async (user) => getPortfolio(ctx, user.participantCode),
  };

  async function webhook(req, res) {
    const raw = await readBody(req);
    const check = verifyWebhook(raw, req.headers, ctx.config.webhooks);
    if (!check.ok) return send(res, 401, { error: check.reason });
    const id = req.headers['x-zh-hook-notification-id'];
    if (id && !(await ctx.store.firstTimeSeen(id))) return send(res, 200, { duplicate: true });
    send(res, 200, { received: true }); // answer first, then work
    const payload = JSON.parse(raw);
    const kind = webhookKind(payload);
    const work = kind === 'participant' ? onParticipantStatus(ctx, payload)
      : kind === 'fund' ? onFundTransaction(ctx, payload)
      : Promise.resolve(console.log('webhook not handled:', req.headers['x-zh-hook-payload-type']));
    work.then((r) => onWebhookDone(null, kind, r), (err) => { console.error('webhook failed', err); onWebhookDone(err, kind); });
  }

  return httpServer(async (req, res) => {
    try {
      const path = new URL(req.url, 'http://x').pathname;
      if (req.method === 'POST' && path === '/webhooks/zerohash') return await webhook(req, res);
      const route = routes[`${req.method} ${path}`];
      if (!route) return send(res, 404, { error: 'not found' });
      const user = await currentUser(req);
      if (!user) return send(res, 401, { error: 'sign in first' });
      const raw = req.method === 'POST' ? await readBody(req) : null;
      return send(res, 200, await route(user, raw && raw.length ? JSON.parse(raw) : {}));
    } catch (err) {
      const rejected = err.status && err.status < 500; // zerohash said no: a clear answer, not a fault
      console.error(rejected ? err.message : err);
      return send(res, rejected ? 422 : 502, { error: err.message });
    }
  });
}

// `npm start`: wire the real config. currentUser and bank are left for Brightwater to connect.
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const config = loadConfig();
  const ctx = { config, zh: createZerohashClient(config.zerohash), store: createMemoryStore() };
  const notWired = (what) => () => { throw new Error(`${what} is not connected yet: see server.js`); };
  createServer(ctx, {
    currentUser: notWired('currentUser (Brightwater session auth)'),
    bank: { debitCash: notWired('bank.debitCash'), reverseDebit: notWired('bank.reverseDebit') },
  }).listen(config.port, () => console.log(`Brightwater crypto backend on :${config.port}`));
}
