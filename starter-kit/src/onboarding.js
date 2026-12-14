/**
 * Flow 1, onboarding (deck slide 4).
 *
 *   1. Kevin taps "Turn on crypto trading". The app calls Brightwater's backend.
 *   2. Backend: POST /participants/onboarding_token { email }  ->  short-lived JWT      createOnboardingToken
 *   3. The app opens zerohash's User Onboarding SDK with the JWT. zerohash collects KYC data directly.
 *   4. Webhooks: participant_status goes submitted -> approved (or pending_approval,   onParticipantStatus
 *      rejected). Approval arrives by webhook, not from the SDK.
 *   5. Backend: POST /clob/accounts for the approved participant                       createClobAccount
 *
 * ctx is { zh, store, config }: the REST client, Brightwater's store and the settings.
 */

/** Brightwater picks the label. FIX tag 1 on every order is then firms/[platform]/accounts/[label]. */
export const clobAccountLabel = (participantCode) => `bw-${participantCode.toLowerCase()}`;

export async function createOnboardingToken(ctx, email) {
  const { message } = await ctx.zh.post('/participants/onboarding_token', { email });
  return message.token;
}

export async function createClobAccount(ctx, participantCode) {
  const accountLabel = clobAccountLabel(participantCode);
  // 202 Accepted: zerohash creates the account asynchronously.
  await ctx.zh.post('/clob/accounts', { participant_code: participantCode, prefunded: true, account_label: accountLabel });
  return { accountLabel, fixAccount: `firms/${ctx.config.platformCode}/accounts/${accountLabel}` };
}

/** Webhook handler. Statuses: submitted, pending_approval, approved, rejected, locked, disabled, closed, ... */
export async function onParticipantStatus(ctx, payload) {
  const { participant_code: code, participant_status: status } = payload;
  await ctx.store.setParticipantStatus(code, status);
  if (status === 'approved' && !(await ctx.store.getParticipant(code))?.clobAccount) {
    await ctx.store.setClobAccount(code, await createClobAccount(ctx, code));
  }
  // rejected: payload.reject_reasons says why. Tell the customer; do not open a CLOB account.
}
