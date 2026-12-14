/**
 * Signed REST client for zerohash (docs: API Authentication).
 *
 * Every call except GET /time carries four headers:
 *   X-SCX-API-KEY     the public API key
 *   X-SCX-PASSPHRASE  the passphrase set when the key was created
 *   X-SCX-TIMESTAMP   Unix time in seconds, within 60 seconds of zerohash's clock
 *   X-SCX-SIGNED      base64( HMAC-SHA256( key = base64-decoded secret, timestamp + METHOD + route + body ) )
 * The route includes the query string. A GET signs the body "{}". Sign the exact body string you send.
 */
import { createHmac } from 'node:crypto';

export function sign(apiSecret, timestamp, method, route, body) {
  return createHmac('sha256', Buffer.from(apiSecret, 'base64'))
    .update(timestamp + method + route + body)
    .digest('base64');
}

export class ZerohashError extends Error {
  constructor(status, body, method, route, retryable) {
    super(`zerohash ${method} ${route} returned ${status}`);
    this.status = status;
    this.body = body;
    // 503 with x-zh-allowretry: true is safe to retry. Anything else: check state before retrying.
    this.retryable = retryable;
  }
}

export function createZerohashClient({ baseUrl, apiKey, apiSecret, passphrase, fetchImpl = fetch, now = Date.now }) {
  async function request(method, path, { query, body } = {}) {
    const params = Object.entries(query || {}).filter(([, v]) => v !== undefined && v !== null);
    const route = path + (params.length ? '?' + new URLSearchParams(params) : '');
    const json = method === 'GET' ? '{}' : JSON.stringify(body ?? {});
    const timestamp = String(Math.floor(now() / 1000));
    const res = await fetchImpl(baseUrl + route, {
      method,
      headers: {
        'X-SCX-API-KEY': apiKey,
        'X-SCX-PASSPHRASE': passphrase,
        'X-SCX-TIMESTAMP': timestamp,
        'X-SCX-SIGNED': sign(apiSecret, timestamp, method, route, json),
        ...(method === 'GET' ? {} : { 'Content-Type': 'application/json' }),
      },
      body: method === 'GET' ? undefined : json,
    });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    if (!res.ok) throw new ZerohashError(res.status, data, method, route, res.headers.get('x-zh-allowretry') === 'true');
    return data;
  }
  return {
    get: (path, query) => request('GET', path, { query }),
    post: (path, body) => request('POST', path, { body }),
  };
}
