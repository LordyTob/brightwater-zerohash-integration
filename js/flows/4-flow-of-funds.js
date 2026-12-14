/*
 * Flow 4, flow of funds: Brightwater reads clearing status, balances and funding history over REST
 * (GET /trades, GET /accounts, GET /fund/transactions) to show the portfolio and reconcile.
 */

const enterPortfolio = () => flow(async () => {
  S.step = 3; S.screen = 'portfolio'; renderRail(); renderNote(); renderScreen();
  const tr = ZH.getTrades(S.customer.participant, S.fills);
  ev(2, 3, 'rest', 'GET /trades', 'clearing status', { title: 'Check clearing status of Kevin\'s trades', note: 'zerohash recommends GET /trades as the way to read the current clearing status of any trade. GET /trades is the source of truth for clearing and settlement.', req: tr.req, res: tr.res, docs: ZH.DOCS.faqs });
  await wait(600);
  const a = ZH.getAccounts(S.customer.participant, S.bal);
  ev(2, 3, 'rest', 'GET /accounts', S.customer.participant, { title: 'Read Kevin\'s balances', note: 'Brightwater can always rebuild the app\'s balances from zerohash, which holds the customer\'s assets.', req: a.req, res: a.res });
  await wait(600);
  const f = ZH.fundTransactions(S.customer.participant, S.deposit.result);
  ev(2, 3, 'rest', 'GET /fund/transactions', 'funding history', { title: 'Read funding history', note: 'Each deposit with its asset, quantity, USD notional, fee and outcome, matched to Brightwater\'s own reference_id.', req: f.req, res: f.res, docs: ZH.DOCS.fundGuide });
  await wait(500);
  ev(2, 0, 'ui', 'Portfolio refreshed', '', { title: 'App shows the portfolio', note: 'End of the walkthrough: onboarded, funded from an external exchange, traded on the CLOB, reconciled.' });
  S.done[3] = true; renderRail();
});
