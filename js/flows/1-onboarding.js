/*
 * Flow 1, onboarding: onboarding token, User Onboarding SDK, KYC, participant webhooks, CLOB account.
 * ev(from, to, kind, label, sub, detail) draws one arrow in the trace (lanes: LANES in core.js);
 * detail holds the inspector text, the request and response, and the doc link.
 */

const startOnboarding = () => flow(async () => {
  ev(0, 2, 'ui', 'Tap "Turn on crypto trading"', '', {
    title: 'Kevin opts in to crypto in the Brightwater app',
    note: 'The app calls Brightwater\'s own backend. API keys never live in the mobile app, so the backend is the only party that talks to zerohash\'s REST API.',
  });
  await wait(600);
  const tok = ZH.onboardingToken(S.customer.email);
  ev(2, 3, 'rest', 'POST /participants/onboarding_token', 'email', {
    title: 'Request a short-lived onboarding token',
    note: 'Signed with Brightwater\'s API key (X-SCX-* headers). For a new user, zerohash identifies the customer by email. Existing participants would use POST /client_auth_token with their participant_code instead.',
    req: tok.req, res: tok.res, docs: ZH.DOCS.onboardingToken,
  });
  await wait(700);
  ev(2, 0, 'rest', 'Return JWT to app', 'short-lived', {
    title: 'Backend hands the JWT to the app',
    note: 'Only the scoped, short-lived token goes to the device.',
    res: JSON.stringify({ zerohash_jwt: tok.token.slice(0, 48) + '…' }, null, 2),
  });
  await wait(600);
  ev(0, 1, 'sdk', 'sdk.openModal(ONBOARDING)', 'zh-web-sdk', {
    title: 'Open the User Onboarding SDK', note: 'zerohash\'s hosted onboarding UI opens inside the Brightwater app, styled to match. Brightwater ships no KYC screens of its own.',
    code: ZH.sdkInit(tok.token, 'ONBOARDING'), docs: ZH.DOCS.onboarding,
  });
  await wait(500);
  ev(1, 0, 'sdk', 'ONBOARDING_APP_LOADED', 'SDK event', { title: 'SDK is visible to the customer', note: 'The SDK posts events back to the app (postMessage), so the app can track progress and close the modal at the end.', docs: ZH.DOCS.onboarding });
  S.screen = 'kyc';
});

const submitKyc = () => flow(async () => {
  S.screen = 'kycWait'; renderScreen();
  ev(1, 3, 'sdk', 'Submit identity data', 'KYC + document', {
    title: 'KYC data goes straight from the SDK to zerohash',
    note: 'Name, date of birth, address, tax ID and the ID document scan are collected by zerohash, the regulated party for the crypto account. Brightwater does not need to store this PII for crypto.',
  });
  await wait(900);
  ev(1, 0, 'sdk', 'ONBOARDING_COMPLETED', 'not the same as approved', { title: 'Customer finished the flow', note: 'This event means Kevin finished the screens. Approval arrives separately by webhook, so the app shows a "reviewing" state until then.', docs: ZH.DOCS.onboarding });
  const code = 'CUS' + Math.random().toString(36).slice(2, 5).toUpperCase();
  S.customer.participant = code;
  await wait(700);
  ev(3, 2, 'hook', 'participant_status: submitted', code, { title: 'Webhook: participant submitted', note: 'Kevin now has their own participant code. Brightwater stores it against their user record; it is the key for every later call.', res: ZH.participantWebhook(code, 'submitted'), docs: ZH.DOCS.participantStatus });
  S.customer.status = 'submitted';
  if (S.flags.manualReview) {
    await wait(500);
    ev(1, 0, 'sdk', 'ONBOARDING_PENDING_APPROVAL', 'manual review', { title: 'Manual compliance review needed', note: 'Some applicants need a human review. The app tells Kevin it may take a little longer; nothing else changes for Brightwater.', docs: ZH.DOCS.onboarding });
    S.screen = 'kycReview'; renderScreen();
    await wait(3200);
  } else await wait(1200);
  ev(3, 2, 'hook', 'participant_status: approved', code, { title: 'Webhook: participant approved', note: 'Kevin can now trade and fund. Brightwater reacts by creating their CLOB account.', res: ZH.participantWebhook(code, 'approved'), docs: ZH.DOCS.participantStatus });
  S.customer.status = 'approved';
  await wait(600);
  const acct = ZH.clobAccount(code);
  ev(2, 3, 'rest', 'POST /clob/accounts', 'prefunded: true', { title: 'Create Kevin\'s CLOB trading account', note: 'One CLOB account per customer. The OMS then sends firms/BRTWTR/accounts/[account label] as FIX tag 1 (Account) on every order, with their participant code in tag 50 (SenderSubID). prefunded: true means zerohash checks orders against the USD in their own account. That is the simpler choice for a PoC; zerohash\'s Account Funding default sweeps converted USD to Brightwater instead (prefunded: false, Brightwater credit-checks), which is a decision for kickoff.', req: acct.req, res: acct.res, docs: ZH.DOCS.clobAccount });
  S.customer.account = acct.account;
  await wait(600);
  ev(2, 0, 'ui', 'Crypto account ready', 'push notification', { title: 'App shows the account is ready', note: 'Onboarding done: one participant, one CLOB account, ready to fund.' });
  S.done[0] = true; S.screen = 'approved';
  renderRail(); renderFunds();
});
