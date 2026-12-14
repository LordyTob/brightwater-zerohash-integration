/**
 * Flow 2, funding (deck slide 5). Two ways in, both ending in USD buying power on Kevin's account.
 *
 * AUTH deposit (Fund SDK):
 *   1. Backend: POST /client_auth_token { permissions: ['fwc'], participant_code }   createFundToken
 *      -> token for the Fund SDK, plus a deposit_intent_id
 *   2. The app opens the Fund SDK. AUTH links Kevin's exchange account (MFA), Kevin approves the USDC,
 *      the exchange sends it on-chain and zerohash converts it to USD.
 *   3. Webhook: the funding transaction update, branch on status_reason_code          onFundTransaction
 *      DEPOSIT_PROCESSED: credit Kevin. Others (AMOUNT_BELOW_MINIMUM, ASSET_DEPEGGED, ...): the deposit was
 *      not converted, so tell Kevin and credit nothing.
 *   4. Backend: POST /transfers from Brightwater's float to Kevin, then GET /accounts   creditFromFloat, getBuyingPower
 *
 * Brightwater Cash (no SDK, no conversion):
 *   debit Kevin's cash on Brightwater's own ledger, then POST /transfers and GET /accounts.  cashIn
 */
import { ZerohashError } from './zerohash.js';
import { clobAccountLabel } from './onboarding.js';

export async function createFundToken(ctx, participantCode, referenceId) {
  const { message } = await ctx.zh.post('/client_auth_token', {
    permissions: ['fwc'],
    participant_code: participantCode,
    reference_id: referenceId, // optional, max 50 characters: Brightwater's own id for this deposit
  });
  return { token: message.token, depositIntentId: message.deposit_intent_id ?? null };
}

/**
 * Move USD from Brightwater's float to the customer's account. clientTransferId must be unique per platform
 * for 72 hours, so derive it from what caused the credit: a retry then cannot pay twice.
 */
export async function creditFromFloat(ctx, participantCode, amountUsd, clientTransferId) {
  const { platformCode, floatAccountLabel } = ctx.config;
  const body = {
    from_participant_code: platformCode, from_account_group: platformCode, from_account_label: floatAccountLabel,
    to_participant_code: participantCode, to_account_group: platformCode, to_account_label: clobAccountLabel(participantCode),
    asset: 'USD',
    amount: Number(amountUsd).toFixed(2),
    client_transfer_id: clientTransferId,
  };
  try {
    return (await ctx.zh.post('/transfers', body)).message;
  } catch (err) {
    // A 4xx is a clear answer: don't retry. A timeout or 5xx leaves the outcome unknown,
    // so look the transfer up by its id before sending it again.
    if (err instanceof ZerohashError && err.status < 500) throw err;
    const found = await findTransfer(ctx, clientTransferId);
    if (found) return found;
    return (await ctx.zh.post('/transfers', body)).message;
  }
}

async function findTransfer(ctx, clientTransferId) {
  const res = await ctx.zh.get('/transfers', { client_transfer_id: clientTransferId });
  return res?.message?.[0] ?? null;
}

/** Kevin's USD available to trade, read back from zerohash (zerohash holds the balance, not Brightwater). */
export async function getBuyingPower(ctx, participantCode) {
  const { message } = await ctx.zh.get('/accounts', {
    account_owner: participantCode, account_group: ctx.config.platformCode, asset: 'USD',
  });
  const acct = message.find((a) => a.account_type === 'available' && a.account_label === clobAccountLabel(participantCode));
  return acct ? acct.balance : '0.00';
}

/** Webhook handler for the Account Funding transaction update. */
export async function onFundTransaction(ctx, payload) {
  if (!payload.success || payload.status_reason_code !== 'DEPOSIT_PROCESSED') {
    return { credited: false, reason: payload.status_reason_code }; // tell Kevin; branch on the code, not `reason`
  }
  // Policy as in the demo: credit the full deposit and absorb the conversion fee.
  // To pass the fee on, credit payload.notional instead.
  const amount = payload.quantity;
  await creditFromFloat(ctx, payload.participant_code, amount, `fund-${payload.transaction_id}`);
  return { credited: true, amount, buyingPower: await getBuyingPower(ctx, payload.participant_code) };
}

/**
 * Brightwater Cash top-up. debitCash is Brightwater's own core-banking call: it must succeed before
 * any money moves at zerohash, and be reversed if the transfer is rejected.
 */
export async function cashIn(ctx, { participantCode, amountUsd, requestId, debitCash, reverseDebit }) {
  await debitCash(amountUsd);
  try {
    await creditFromFloat(ctx, participantCode, amountUsd, `cash-${requestId}`);
  } catch (err) {
    // Rejected: give Kevin the cash back. Unknown outcome (5xx after the look-up): keep the debit and
    // reconcile with GET /transfers?client_transfer_id=cash-[requestId] before doing anything else.
    if (err instanceof ZerohashError && err.status < 500) await reverseDebit(amountUsd);
    throw err;
  }
  return { buyingPower: await getBuyingPower(ctx, participantCode) };
}
