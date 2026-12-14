/*
 * Flow 2, funding, two ways:
 *   - AUTH deposit: client token (fwc), Fund SDK, link Kevin's exchange account, on-chain transfer,
 *     conversion to USD, fund webhooks, POST /transfers to Kevin's account, GET /accounts.
 *   - Brightwater Cash: debit Brightwater's own ledger, POST /transfers from the float, GET /accounts.
 */

const startDeposit = () => flow(async () => {
  const ref = rid('BW-DEP-');
  S.deposit.ref = ref; S.grp = null;
  ev(0, 2, 'ui', 'Tap "Deposit crypto"', '', { title: 'Kevin starts a deposit', note: 'Again the app goes through Brightwater\'s backend for a token.' });
  await wait(500);
  const tok = ZH.fundToken(S.customer.participant, ref);
  ev(2, 3, 'rest', 'POST /client_auth_token', 'permissions: fwc', { title: 'Request an Account Funding token', note: 'Permission "fwc" opens the Fund SDK for Kevin\'s participant code. AUTH is enabled on top of the same SDK, so there is no separate integration. The response can include a deposit_intent_id.', req: tok.req, res: tok.res, docs: ZH.DOCS.token });
  await wait(600);
  ev(2, 0, 'rest', 'Return JWT to app', '', { title: 'Backend hands the funding JWT to the app', res: JSON.stringify({ zerohash_jwt: tok.token.slice(0, 48) + '…' }, null, 2) });
  await wait(500);
  ev(0, 1, 'sdk', 'sdk.openModal(FUND)', 'with AUTH', { title: 'Open the Fund SDK', note: 'Kevin accepts terms, then picks where their crypto is today. AUTH structures the transfer around accounts instead of raw wallet addresses.', code: ZH.sdkInit(tok.token, 'FUND'), docs: ZH.DOCS.fundSdk });
  S.screen = 'connect';
});

const pickConnection = (id) => flow(async () => {
  if (CONNECTIONS.find((c) => c.id === id)?.soon) return;
  S.deposit.conn = id;
  const c = conn();
  ev(1, 4, 'ext', `Hand off to ${c.name}`, 'sign-in + MFA', { title: `AUTH hands off to ${c.name}'s own sign-in`, note: 'The SDK opens the provider\'s authentication (web page or popup). Credentials go to the provider, never to Brightwater or the app.', docs: ZH.DOCS.authFund });
  S.screen = 'login';
});

const linkAccount = () => flow(async () => {
  S.screen = 'linking'; renderScreen();
  await wait(1100);
  const c = conn();
  ev(4, 1, 'ext', 'MFA passed, account linked', c.acct, { title: `${c.name} account linked`, note: 'Kevin granted permission to link the account. AUTH can now read their available balances and request a transfer Kevin authorises.', res: JSON.stringify({ connection: c.name, account: c.acct, balances: { USDC: '4120.55', USDT: '610.00', ETH: '0.8400' }, _mock_note: 'Illustrative; AUTH internals are not exposed to the platform.' }, null, 2), docs: ZH.DOCS.auth });
  S.linked[c.id] = true;
  S.screen = 'asset';
});

function outcome(amount) {
  if (S.flags.depeg) return { code: 'ASSET_DEPEGGED', ok: false, why: 'The stablecoin is trading away from its peg, so zerohash did not convert it. The USDC sits in Kevin\'s zerohash account unconverted, and can be returned to an address Kevin confirms (never automatically to the source address).' };
  if (amount < MIN_DEPOSIT) return { code: 'AMOUNT_BELOW_MINIMUM', ok: false, why: `Deposits under ${usd(MIN_DEPOSIT)} are not converted. The USDC sits in Kevin's zerohash account unconverted, and can be returned to an address Kevin confirms (never automatically to the source address).` };
  const max = MAX_DEPOSIT;
  if (amount > max) return { code: 'AMOUNT_ABOVE_MAXIMUM', ok: false, why: `Deposits over ${usd(max)} are not converted. The USDC sits in Kevin's zerohash account unconverted, and can be returned to an address Kevin confirms (never automatically to the source address).` };
  return { code: 'DEPOSIT_PROCESSED', ok: true };
}

const confirmDeposit = () => flow(async () => {
  const d = S.deposit, c = conn();
  const qty = d.amount;
  S.screen = 'sending'; renderScreen();
  S.flow.add(0);
  ev(1, 4, 'ext', `Authorise ${num(qty)} ${d.asset}`, `from ${c.name}`, { title: 'Kevin authorises the transfer', note: `AUTH asks ${c.name} to send ${num(qty)} ${d.asset} to Kevin's zerohash deposit address. Kevin picks an account, not an address.`, docs: ZH.DOCS.auth });
  await wait(1000);
  const hash = '0x' + Array.from({ length: 64 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('');
  ev(4, 3, 'ext', 'On-chain transfer confirmed', hash.slice(0, 12) + '…', { title: 'Transfer lands at zerohash', note: 'zerohash watches the chain and waits for confirmations before crediting. Kevin picked an account, not an address or a network.', res: JSON.stringify({ network: d.network, asset: d.asset, amount: qty.toFixed(2), tx_hash: hash, confirmations: 12, to: 'zerohash deposit address for ' + S.customer.participant, _mock_note: 'Illustrative.' }, null, 2) });
  S.flow.add(1); renderFunds();
  await wait(500);
  ev(3, 2, 'hook', 'auth_deposit.status_changed', 'state: confirmed', { title: 'Webhook: AUTH deposit confirmed', note: 'AUTH deposits get their own webhook as well as the standard deposit one, and zerohash recommends listening to both. Its states also cover the unhappy paths Brightwater should handle in the app: 2fa_pending, account_match_pending or account_match_failed (name match), failed and abandoned.', res: ZH.authDepositWebhook({ participant: S.customer.participant, ref: d.ref, qty, asset: d.asset, conn: c.name, hash }), docs: ZH.DOCS.depositStatus });
  await wait(600);
  const o = outcome(qty);
  const fee = (qty * DEPOSIT_FEE_BPS) / 10000;
  const notional = qty - fee;
  const base = { txId: ZH.uuid(), participant: S.customer.participant, ref: d.ref, conn: c.name, asset: d.asset, network: d.network, qty, feeBps: DEPOSIT_FEE_BPS };
  if (o.ok) {
    ev(3, 3, 'rest', `Convert ${d.asset} to USD`, 'into Brightwater\'s account', { title: 'zerohash converts the stablecoin to USD', note: `Option 1, zerohash's default for Account Funding: the converted ${usd(notional)} lands in Brightwater's platform account (account_label general), after an illustrative ${DEPOSIT_FEE_BPS} bps fee that Brightwater pays. Kevin is not charged. Brightwater gets one batched fiat settlement a day (session 9:00 a.m. to 8:59:59 a.m. ET).`, docs: ZH.DOCS.fundOverview });
    S.flow.add(2); renderFunds();
    await wait(700);
    ev(3, 2, 'hook', 'fund-transaction-update', 'DEPOSIT_PROCESSED', { title: 'Webhook: deposit processed', note: 'Brightwater now knows the deposit converted and can credit Kevin. The same record is available later from GET /fund/transactions.', res: ZH.fundWebhook({ ...base, notional, success: true, code: 'DEPOSIT_PROCESSED' }), docs: ZH.DOCS.fundWebhook });
    await wait(400);
    ev(3, 2, 'hook', 'deposit.status_changed', 'state: completed', { title: 'Webhook: deposit completed', note: 'The standard deposit webhook (the Fund guide calls it deposit-status-updates) confirms the deposit itself is complete. Every zerohash webhook carries x-zh-hook-payload-type to say what it is and x-zh-hook-notification-id for idempotency. Brightwater orders events by their timestamp, not arrival order, and reconciles with GET /fund/transactions and GET /accounts if a webhook is ever dropped after retries.', res: ZH.depositStatus({ ...base, hash }), docs: ZH.DOCS.depositStatus });
    await wait(600);
    const tr = ZH.transfer(S.customer.participant, qty, d.ref);
    ev(2, 3, 'rest', 'POST /transfers', `${usd(qty)} to Kevin`, { title: 'Credit Kevin\'s prefunded CLOB account from Brightwater\'s float', note: `Brightwater moves the full ${usd(qty)} from its own float at zerohash to Kevin's trading account (the same account label as their CLOB account), so Kevin sees every dollar sent. Their CLOB account was created with prefunded: true, so zerohash credit-checks their orders against this balance. The transfer itself is a plain ledger transfer: the separate prefunded flag on POST /transfers is a net-settlement setting and is not used here. Option 2 (not shown) would leave the converted USD directly in Kevin's account and take the fee from the customer at conversion; zerohash's Fund overview says it is not recommended for platforms using the Account Funding SDK.`, req: tr.req, res: tr.res, docs: ZH.DOCS.transfers });
    S.bal.USD += qty;
    d.result = { ...base, notional, credited: qty, success: true, code: 'DEPOSIT_PROCESSED', fee };
    logMove('down', 'Deposit', `${num(qty)} USDC from ${c.name}`, qty);
    S.flow.add(3);
    await wait(500);
    ev(1, 0, 'sdk', 'Receipt shown', '', { title: 'SDK shows the receipt and closes', note: 'Amount, status and fees, then control returns to the Brightwater app. Every Account Funding transaction also needs an email receipt: Brightwater can send it, or zerohash can send it as a service.', docs: ZH.DOCS.fundOverview });
    await wait(500);
    const acc = ZH.getAccounts(S.customer.participant, S.bal);
    ev(2, 3, 'rest', 'GET /accounts', 'buying power', { title: 'Read Kevin\'s USD balance', note: 'Brightwater refreshes buying power from zerohash before Kevin trades. With a prefunded CLOB account, this USD is what the CLOB checks their orders against.', req: acc.req, res: acc.res });
    S.done[1] = true;
    S.screen = 'deposited';
  } else {
    ev(3, 2, 'hook', 'fund-transaction-update', o.code, { title: `Webhook: ${o.code}`, note: o.why + ' The customer also gets an email for each outcome.', res: ZH.fundWebhook({ ...base, notional: 0, success: false, code: o.code }), docs: ZH.DOCS.fundWebhook });
    S.bal.USDC += qty;
    d.result = { ...base, notional: 0, success: false, code: o.code, why: o.why };
    S.screen = 'depositFailed';
  }
  renderRail(); renderFunds();
});


/* Money in beyond the AUTH deposit: funding from Brightwater Cash, no SDK. */
const cashErr = () => { const a = S.cashIn.amount; return !(a > 0) ? 'Enter an amount.' : a > S.bank.cash ? `You have ${usd(S.bank.cash)} in Brightwater Cash.` : ''; };
const receipt = (head, title, body, rows, cta) => { S.last = { head, title, body, rows, cta }; S.screen = 'moved'; };
const logMove = (icon, title, sub, amt) => S.activity.unshift({ icon, title, sub, amt });

const openAddFunds = () => { if (S.busy) return; S.grp = null; S.screen = 'addFunds'; renderScreen(); };
const pickCash = () => { if (S.busy) return; S.cashIn.amount = Math.min(500, Math.floor(S.bank.cash)); S.screen = 'cashAmount'; renderScreen(); };
const closeSheet = () => { if (S.busy) return; S.screen = 'home'; renderScreen(); };

const confirmCashIn = () => flow(async () => {
  if (cashErr()) return;
  const amt = S.cashIn.amount, code = S.customer.participant, ref = rid('BW-CASH-');
  S.grp = 'Funding from Brightwater Cash';
  S.screen = 'cashMoving'; renderScreen();
  ev(0, 2, 'ui', 'Tap "Add from Brightwater Cash"', usd(amt), { title: 'Kevin moves bank cash into crypto buying power', note: 'No zerohash SDK is involved: the money is already at Brightwater, so this is the bank\'s own screen and its own ledger. It is the fastest way to fund, with no conversion and no fee.' });
  await wait(600);
  ev(2, 2, 'bank', 'Debit Kevin\'s cash account', 'bank ledger', { title: 'Brightwater debits Kevin\'s cash account', note: `Brightwater takes ${usd(amt)} from Kevin's cash account on its own core banking ledger. zerohash is not part of this step. Brightwater does this first, so it never credits crypto buying power it has not collected.`, res: JSON.stringify({ ledger: 'Brightwater core banking', account: 'Cash ••7718', entry: 'debit', amount: amt.toFixed(2), currency: 'USD', reference: ref, _mock_note: 'Brightwater\'s own system. Illustrative.' }, null, 2) });
  S.bank.cash -= amt;
  await wait(700);
  const tr = ZH.transfer(code, amt, ref);
  ev(2, 3, 'rest', 'POST /transfers', `${usd(amt)} to Kevin`, { title: 'Credit Kevin\'s prefunded CLOB account from Brightwater\'s float', note: `The same call that ends an AUTH deposit: Brightwater moves ${usd(amt)} from its float at zerohash to Kevin's trading account. The float is USD Brightwater has already wired to zerohash, so Kevin is funded at once, and Brightwater tops the float up from its own treasury.`, req: tr.req, res: tr.res, docs: ZH.DOCS.transfers });
  S.bal.USD += amt; S.flow.add(3); renderFunds();
  await wait(600);
  const acc = ZH.getAccounts(code, S.bal);
  ev(2, 3, 'rest', 'GET /accounts', 'buying power', { title: 'Read Kevin\'s USD balance', note: 'Brightwater confirms the new balance at zerohash before showing it.', req: acc.req, res: acc.res });
  await wait(400);
  ev(2, 0, 'ui', 'Buying power updated', '', { title: 'App shows the new buying power', note: 'Two ledgers moved together: Brightwater\'s own (cash down) and zerohash\'s (trading account up).' });
  S.done[1] = true;
  logMove('bank', 'Added from Brightwater Cash', 'Instant, no fee', amt);
  receipt('Funds added', `${usd(amt)} added`, 'Moved from Brightwater Cash. Ready to trade.', [['Buying power', usd(S.bal.USD)], ['Brightwater Cash', usd(S.bank.cash)], ['Fee', 'None']], ['Start trading', 'goStep', 2]);
  S.grp = null;
  renderRail(); renderFunds();
});
