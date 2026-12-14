/*
 * mock-api.js — mocked zerohash requests, responses, SDK calls and webhooks.
 * Shapes follow the public docs at docs.zerohash.com. Where the docs don't show
 * a response body, the mock says so in a `_mock_note` field and the
 * Assumptions section of the page lists it.
 */
(function (global) {
  const CERT = 'https://api.cert.zerohash.com';
  const SDK_URL = 'https://web-sdk.cert.zerohash.com';
  const PLATFORM = 'BRTWTR'; // Brightwater's platform participant code (mock)

  const DOCS = {
    token: 'https://docs.zerohash.com/reference/post_client-auth-token',
    onboarding: 'https://docs.zerohash.com/reference/sdk-modules-user-onboarding',
    fundGuide: 'https://docs.zerohash.com/docs/deposits-1',
    auth: 'https://docs.zerohash.com/docs/auth',
    authFund: 'https://docs.zerohash.com/changelog/auth-fund-your-account-by-linking-an-exchange-account',
    clobAccount: 'https://docs.zerohash.com/reference/post_clob-accounts',
    marketData: 'https://docs.zerohash.com/docs/market-data-clob',
    orderEntry: 'https://docs.zerohash.com/reference/fix-order-entry',
    nos: 'https://docs.zerohash.com/reference/new-order-single',
    execReport: 'https://docs.zerohash.com/reference/execution-report-358',
    clob: 'https://docs.zerohash.com/fix-clob',
    onboardingToken: 'https://docs.zerohash.com/reference/sdk-modules-user-onboarding-acquire-an-onboarding-access-token-copy',
    trading: 'https://docs.zerohash.com/docs/trading-on-the-clob',
    transfers: 'https://docs.zerohash.com/reference/post_transfers',
    fundOverview: 'https://docs.zerohash.com/docs/fund-overview',
    instruments: 'https://docs.zerohash.com/docs/supported-instruments',
    participantStatus: 'https://docs.zerohash.com/reference/participant-status-updates',
    depositStatus: 'https://docs.zerohash.com/reference/deposit-status-updates',
    fundWebhook: 'https://docs.zerohash.com/reference/fund-transaction-update',
    webhooks: 'https://docs.zerohash.com/reference/overview',
    fundSdk: 'https://docs.zerohash.com/reference/fund-sdk',
    faqs: 'https://docs.zerohash.com/docs/faqs',
  };

  const uuid = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
  const b64url = (o) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  const nowIso = () => new Date().toISOString();
  const unix = () => Math.floor(Date.now() / 1000);

  function fakeJwt(claims) {
    const sig = Array.from({ length: 43 }, () => 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_'[Math.floor(Math.random() * 64)]).join('');
    return `${b64url({ alg: 'RS256', typ: 'JWT' })}.${b64url({ iss: 'zerohash-cert', ...claims, exp: unix() + 900 })}.${sig}`;
  }

  /** Signed REST request headers, per the zerohash authentication guide. */
  const signedHeaders = () => ({
    'X-SCX-API-KEY': 'bw_cert_pub_8c1f…',
    'X-SCX-SIGNED': 'q0F3m9…base64 HMAC-SHA256 of timestamp+method+path+body…',
    'X-SCX-TIMESTAMP': String(unix()),
    'X-SCX-PASSPHRASE': '••••••••',
    'Content-Type': 'application/json',
  });

  function httpRequest(method, path, body, query) {
    const qs = query ? '?' + new URLSearchParams(query).toString() : '';
    const head = Object.entries(signedHeaders()).map(([k, v]) => `${k}: ${v}`).join('\n');
    return `${method} ${CERT}${path}${qs}\n${head}` + (body ? `\n\n${JSON.stringify(body, null, 2)}` : '');
  }
  const httpResponse = (status, body) => `HTTP/1.1 ${status}\n\n${JSON.stringify(body, null, 2)}`;

  /** Webhook delivery to Brightwater, with zerohash's documented headers (reference/overview). */
  const hook = (type, body) => `POST https://api.brightwater.example/webhooks/zerohash\nx-zh-hook-payload-type: ${type}\nx-zh-hook-notification-id: ${uuid()}\n\n${JSON.stringify(body, null, 2)}`;

  const API = {
    CERT, SDK_URL, PLATFORM, DOCS, uuid, nowIso,
    /** Brightwater's account label for a customer: used for the CLOB account (FIX tag 1), transfers and balances. */
    accountLabel: (code) => 'bw-' + String(code).toLowerCase(),

    onboardingToken(email) {
      const body = { email };
      const token = fakeJwt({ scope: 'onboarding', email, platform: PLATFORM });
      return { req: httpRequest('POST', '/participants/onboarding_token', body), res: httpResponse('200 OK', { message: { email, token } }), token };
    },

    fundToken(participant, ref) {
      const body = { permissions: ['fwc'], participant_code: participant, reference_id: ref };
      const token = fakeJwt({ permissions: ['fwc'], participant_code: participant, platform: PLATFORM });
      const deposit_intent_id = uuid();
      return {
        req: httpRequest('POST', '/client_auth_token', body),
        res: httpResponse('201 Created', { message: { token, deposit_intent_id } }),
        token,
      };
    },

    sdkInit(token, app) {
      const head = `// Web shown here. In the iOS and Android apps, use zerohash's native SDKs
// (zerohash-ios, zerohash-android): the WebView postMessage integration is deprecated.
import { ZeroHashSDK, AppIdentifier } from "zh-web-sdk";
`;
      return `${head}
const sdk = new ZeroHashSDK({
  zeroHashAppsURL: "${SDK_URL}",
  ${app === 'ONBOARDING' ? 'userOnboardingJWT' : 'fundJWT'}: "${token.slice(0, 38)}…",
});

sdk.openModal({ appIdentifier: AppIdentifier.${app} });`;
    },

    participantWebhook(code, status) {
      return hook('participant.status_changed', { participant_code: code, participant_status: status, timestamp: unix(), _mock_note: 'Fields from the participant status updates reference; payload-type header value illustrative.' });
    },

    clobAccount(code) {
      const label = API.accountLabel(code);
      const body = { participant_code: code, prefunded: true, account_label: label };
      const account = `firms/${PLATFORM}/accounts/${label}`;
      return {
        req: httpRequest('POST', '/clob/accounts', body),
        res: httpResponse('202 Accepted', {
          message: { ...body },
          _mock_note: 'Docs show 202 Accepted without a body schema. FIX tag 1 (Account) is then firms/[platform code]/accounts/[account label], per the CLOB FAQ.',
        }),
        account,
      };
    },

    depositStatus(d) {
      return hook('deposit.status_changed', { deposit_id: uuid(), account_id: `${d.participant}-${d.asset}-AV`, participant_code: d.participant, transaction_hash: d.hash, state: 'completed', state_reason: null, asset: d.asset, amount: d.qty.toFixed(2), source_address: '0x5b2e…a71c', received_address: '0x0c4d…19f3', timestamp: unix() });
    },

    authDepositWebhook(d) {
      return hook('auth_deposit.status_changed', { deposit_id: uuid(), reference_id: d.ref, participant_code: d.participant, platform_code: PLATFORM, amount: d.qty.toFixed(2), symbol: d.asset, state: 'confirmed', connection_id: uuid(), source_type: 'exchange', source_integration: d.conn, transaction_hash: d.hash, account_label: API.accountLabel(d.participant), created_at: nowIso(), updated_at: nowIso(), _mock_note: 'Fields from the deposit status updates reference (AUTH deposits). Values illustrative.' });
    },

    getTrades(code, fills) {
      return {
        req: httpRequest('GET', '/trades', null, { participant_code: code }),
        res: httpResponse('200 OK', { message: fills.map((f) => ({ trade_id: f.tm, symbol: f.sym, side: f.side === '1' ? 'buy' : 'sell', trade_price: String(f.px), trade_quantity: String(f.qty), trade_state: 'accepted', settlement_state: 'settled', participant_code: code })), _mock_note: 'GET /trades is the preferred way to read clearing status (CLOB FAQ). Field names illustrative.' }),
      };
    },

    fundWebhook(d) {
      const payload = {
        platform_code: PLATFORM,
        participant_code: d.participant,
        fund_asset: d.asset,
        source_address: '0x5b2e…a71c',
        deposit_address: '0x0c4d…19f3',
        fund_id: uuid(),
        deposit_timestamp: unix(),
        transaction_id: d.txId,
        reference_id: d.ref,
        account_label: API.accountLabel(d.participant),
        success: d.success,
        status_reason_code: d.code,
        ...(d.success ? {} : { reason: 'See status_reason_code.' }),
        _mock_note: 'Fields from the Account Funding Transaction Updates reference. Branch on status_reason_code, not reason. Payload-type header value illustrative.',
      };
      return hook('fund.transaction_update', payload);
    },

    /** Ledger transfer from Brightwater's float to a customer's account. */
    transfer(code, amount, ref) {
      const f = [PLATFORM, PLATFORM, 'float'], t = [code, PLATFORM, API.accountLabel(code)];
      const body = {
        from_participant_code: f[0], from_account_group: f[1], from_account_label: f[2],
        to_participant_code: t[0], to_account_group: t[1], to_account_label: t[2],
        asset: 'USD', amount: amount.toFixed(2), client_transfer_id: uuid(),
      };
      return {
        req: httpRequest('POST', '/transfers', body),
        res: httpResponse('201 Created', { message: { id: Math.floor(Math.random() * 9e6) + 1e6, created_at: nowIso(), updated_at: nowIso(), status: 'approved', ...body, prefunded: false, movement_id: null, admin_transfer: false, parent_link_id: null, parent_link_id_source: null }, _mock_note: 'Account labels are chosen by Brightwater: float for its own USD, and the customer\'s CLOB account label for the customer. How ledger labels map to the CLOB account is to confirm with zerohash. The optional prefunded flag on transfers is a net-settlement setting and is left off.' }),
      };
    },

    getAccounts(code, bal) {
      const rows = [['USD', bal.USD, 2], ['USDC', bal.USDC, 2]].concat(Object.entries(bal.pos).filter(([, q]) => q > 0).map(([a, q]) => [a, q, 8]));
      const accts = rows.map(([asset, b, dp]) => ({
        asset, account_owner: code, account_type: 'available', account_group: PLATFORM,
        account_label: API.accountLabel(code), balance: b.toFixed(dp), account_id: `${code}-${asset}-AV`, last_update: Date.now(),
      }));
      return {
        req: httpRequest('GET', '/accounts', null, { participant_code: code, account_group: PLATFORM }),
        res: httpResponse('200 OK', { message: accts, page: 1, total_pages: 1 }),
      };
    },

    fundTransactions(code, dep) {
      const rows = dep ? [{
        transaction_id: dep.txId, participant_code: code, reference_id: dep.ref,
        fund_asset: dep.asset, quantity: dep.qty.toFixed(2), notional: dep.notional.toFixed(2),
        success: dep.success, status_reason: dep.code, deposit_fee_bps: dep.feeBps,
      }] : [];
      return {
        req: httpRequest('GET', '/fund/transactions', null, { participant_code: code }),
        res: httpResponse('200 OK', { message: rows }),
      };
    },
  };

  global.ZH = API;
})(window);
