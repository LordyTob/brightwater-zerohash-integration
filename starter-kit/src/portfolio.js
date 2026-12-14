/**
 * Flow 4, flow of funds: what Brightwater reads back over REST to show the portfolio and reconcile.
 *   GET /trades             clearing status of Kevin's CLOB fills
 *   GET /accounts           balances (USD and each coin)
 *   GET /fund/transactions  funding history, the same records the webhooks announced
 */
export async function getPortfolio(ctx, participantCode) {
  const [trades, accounts, funding] = await Promise.all([
    ctx.zh.get('/trades', { participant_code: participantCode }),
    ctx.zh.get('/accounts', { account_owner: participantCode, account_group: ctx.config.platformCode }),
    ctx.zh.get('/fund/transactions', { participant_code: participantCode }),
  ]);
  const balances = Object.fromEntries(accounts.message
    .filter((a) => a.account_type === 'available')
    .map((a) => [a.asset, a.balance]));
  return { balances, trades: trades.message, funding: funding.message };
}
