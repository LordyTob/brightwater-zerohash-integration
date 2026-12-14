/*
 * reference.js — the Flow reference: each flow as a numbered sequence diagram, with a step table beside it.
 * Onboarding, Funding and Trading use the deck's sequence-diagram step lists
 * (shared/flows.md, "Full step lists for the deck's sequence diagrams"), with the persona as Kevin.
 * Bank cash and Flow of funds are demo extras in the same format.
 * Step: { from, to, label, sub?, dashed?, what }  (from/to are lane indexes). Note: { note, span: [a, b] }.
 * Solid arrow = request or event; dashed arrow = response.
 */
(function (global) {
  const FLOWS = [
    {
      id: 'onboarding', title: 'Onboarding', deck: 'Deck slide 4',
      lanes: ['Brightwater app', 'zerohash SDK', 'Brightwater backend', 'zerohash API'],
      steps: [
        { from: 0, to: 2, label: 'Kevin taps “Turn on crypto trading”', what: 'The app calls Brightwater’s own backend. API keys never live in the app.' },
        { from: 2, to: 3, label: 'POST /participants/onboarding_token', what: 'Signed with Brightwater’s API key. For a new customer, zerohash identifies Kevin by email.' },
        { from: 3, to: 2, label: '200 · onboarding JWT', dashed: true, what: 'A one-time, short-lived token for the Onboarding SDK.' },
        { from: 2, to: 0, label: 'JWT handed to the app', dashed: true, what: 'Only the scoped token reaches the device.' },
        { from: 0, to: 1, label: 'Open the Onboarding SDK with the JWT', what: 'zerohash’s onboarding screens open inside the app. iOS and Android use zerohash’s native SDKs.' },
        { from: 1, to: 0, label: 'ID + tax done · ONBOARDING_COMPLETED', dashed: true, what: 'SDK event: Kevin finished the screens. Completed is not yet approved. ONBOARDING_PENDING_APPROVAL fires only on a manual review.' },
        { from: 3, to: 2, label: 'webhook participants: approved', what: 'participant_status goes from submitted to approved. Brightwater stores Kevin’s participant_code.' },
        { from: 2, to: 3, label: 'POST /clob/accounts · prefunded: true', what: 'Brightwater opens Kevin’s trading account on the CLOB.' },
        { from: 3, to: 2, label: '202 · account → FIX tag 1', dashed: true, what: 'The account goes in FIX tag 1 on every order, and the participant code in tag 50.' },
      ],
      band: 'Kevin is a zerohash participant with an account in Kevin’s own name. On every order, the account goes in FIX tag 1 and the participant code in tag 50.',
    },
    {
      id: 'funding', title: 'Funding', deck: 'Deck slide 5',
      lanes: ['Brightwater app', 'zerohash SDK + AUTH', 'Kevin’s exchange', 'Brightwater backend', 'zerohash API'],
      steps: [
        { from: 0, to: 3, label: 'Kevin taps “Deposit crypto”', what: 'Again the app goes through Brightwater’s backend for a token.' },
        { from: 3, to: 4, label: 'POST /client_auth_token · fwc', what: 'Permission fwc opens the Fund SDK for Kevin’s participant code. The response can include a deposit_intent_id.' },
        { from: 4, to: 3, label: '201 · funding JWT', dashed: true, what: 'A short-lived token for the Fund SDK.' },
        { from: 3, to: 0, label: 'JWT handed to the app', dashed: true, what: 'Only the scoped token reaches the device.' },
        { from: 0, to: 1, label: 'Open the Funding SDK with the JWT', what: 'fundJWT and AppIdentifier.FUND. AUTH runs inside the same SDK, so there is no separate integration.' },
        { from: 1, to: 2, label: 'AUTH: sign in with MFA, link account, approve USDC', what: 'Kevin picks an account, not an address, and there is no network to choose. $1 to $250,000 per deposit.' },
        { from: 2, to: 4, label: 'USDC sent on-chain, converted to USD', what: 'The exchange sends the USDC to zerohash on-chain. zerohash converts it at the rate shown in the SDK, into Brightwater’s platform account.' },
        { from: 4, to: 3, label: 'fund-transaction-update: DEPOSIT_PROCESSED', what: 'Webhook: the deposit converted. Other codes, such as AMOUNT_BELOW_MINIMUM or ASSET_DEPEGGED, leave the USDC unconverted.' },
        { from: 3, to: 4, label: 'POST /transfers · float → Kevin', what: 'Brightwater credits Kevin’s prefunded account from its float, for the full amount.' },
        { from: 3, to: 4, label: 'GET /accounts · USD balance', what: 'Brightwater reads Kevin’s buying power back from zerohash.' },
        { from: 3, to: 0, label: 'Buying power updated', dashed: true, what: 'Kevin can trade.' },
      ],
      band: 'With AUTH, Kevin’s USDC becomes US dollar buying power in Kevin’s own zerohash account, with no wallet address to copy and no network to choose.',
    },
    {
      id: 'trading', title: 'Trading', deck: 'Deck slide 6',
      lanes: ['Brightwater app', 'Brightwater OMS', 'zerohash market data', 'zerohash order entry'],
      steps: [
        { note: 'Market data session', span: [1, 2] },
        { from: 1, to: 2, label: '35=V 263=1 264=10 55=BTC/USD', what: 'Subscribe once per pair: a snapshot, then live updates, 10 levels a side.' },
        { from: 2, to: 1, label: '35=W snapshot', dashed: true, what: 'Every resting order in the top 10 price levels.' },
        { from: 2, to: 1, label: '35=X updates · 279=0 / 1 / 2', dashed: true, what: 'Order-level changes: new, change, delete.' },
        { from: 1, to: 0, label: 'Book, price and depth chart, 10 levels a side', what: 'The OMS adds the orders up into price levels for the app.' },
        { note: 'Order entry session', span: [1, 3] },
        { from: 0, to: 1, label: 'Kevin places a limit buy, GTC', what: 'The app checks tick, size, the $1 to $500,000 order value and the ±60% band first.' },
        { from: 1, to: 3, label: '35=D 1=account 50=participant 55=BTC/USD 40=2', what: 'Tags 1 and 50 put Kevin’s name on the order.' },
        { from: 3, to: 1, label: '35=8 150=0 · resting on the book', dashed: true, what: 'Price-time priority. Cancel with 35=F.' },
        { from: 3, to: 1, label: '35=8 150=F · filled', dashed: true, what: 'GET /trades is the source of truth for clearing and settlement.' },
      ],
      band: 'Two FIX 5.0 SP2 sessions: market data for steps 1 to 4, order entry for steps 5 to 8. Rules the app follows: $1 to $500,000 per order, BTC tick $0.01, ±60% price band.',
    },
    {
      id: 'cash', title: 'Bank cash', deck: 'Demo extra',
      lanes: ['Brightwater app', 'Brightwater backend', 'Bank ledger', 'zerohash API'],
      steps: [
        { from: 0, to: 1, label: 'Kevin taps “Add funds” · Brightwater Cash', what: 'Brightwater’s own screen. No zerohash SDK.' },
        { from: 1, to: 2, label: 'Debit Kevin’s cash account', what: 'Brightwater collects first, on its own core banking ledger.' },
        { from: 2, to: 1, label: 'Debit posted', dashed: true, what: 'Brightwater never credits buying power it has not collected.' },
        { from: 1, to: 3, label: 'POST /transfers · float → Kevin', what: 'One transfer from Brightwater’s float to Kevin’s prefunded account. No conversion, no fee.' },
        { from: 3, to: 1, label: '201 · transfer approved', dashed: true, what: 'The USD is in Kevin’s account at zerohash.' },
        { from: 1, to: 3, label: 'GET /accounts · USD balance', what: 'Balance read back from zerohash.' },
        { from: 1, to: 0, label: 'Buying power updated', dashed: true, what: 'Two ledgers moved together: Brightwater’s (cash down) and zerohash’s (trading account up).' },
      ],
      band: 'The quickest way to fund: one transfer from the float to Kevin’s account, with no SDK and no conversion. Brightwater keeps its float at zerohash topped up from treasury.',
    },
    {
      id: 'funds', title: 'Flow of funds', deck: 'Demo extra',
      lanes: ['Kevin’s exchange', 'zerohash deposit', 'Brightwater accounts', 'Kevin’s CLOB account', 'Brightwater treasury'],
      steps: [
        { from: 0, to: 1, label: 'Source · Transfer: USDC on-chain', what: 'AUTH moves Kevin’s USDC from the exchange to Kevin’s zerohash deposit address.' },
        { from: 1, to: 2, label: 'Convert: USDC → USD into general', what: 'At the rate shown in the SDK. Brightwater pays the conversion fee, not Kevin.' },
        { from: 2, to: 3, label: 'Hold: POST /transfers · float → Kevin', what: 'The full amount sits in Kevin’s prefunded CLOB account at zerohash.' },
        { from: 3, to: 3, label: 'Trade: 35=D, then 35=8 150=F', what: 'USD buys crypto on the CLOB. The crypto is held for Kevin at zerohash.' },
        { from: 2, to: 4, label: 'Daily fiat settlement of converted USD', dashed: true, what: 'One wire a day to Brightwater (settlement session 9:00 a.m. to 8:59:59 a.m. ET).' },
        { from: 4, to: 2, label: 'Top up the float', what: 'Brightwater keeps its float at zerohash funded from treasury.' },
      ],
      band: 'Brightwater receives the converted USD as one fiat wire a day (settlement session 9:00 a.m. to 8:59:59 a.m. ET), and funds the float that credits Kevin.',
    },
  ];

  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /** Rows for SEQ.draw: steps numbered in order, notes unnumbered. */
  function rows(flow) {
    let n = 0;
    return flow.steps.map((s) => (s.note ? { note: s.note, span: s.span } : { from: s.from, to: s.to, label: s.label, dashed: !!s.dashed, num: ++n }));
  }

  /** The step table beside the diagram. */
  function table(flow) {
    let n = 0;
    const body = flow.steps.map((s) => {
      if (s.note) return `<tr class="sec"><td colspan="3">${esc(s.note)}</td></tr>`;
      const route = s.from === s.to ? flow.lanes[s.from] : `${flow.lanes[s.from]} → ${flow.lanes[s.to]}`;
      return `<tr><td><span class="rn">${++n}</span></td><td><code>${esc(s.label)}</code><small>${esc(route)}${s.dashed ? ' · response' : ''}</small></td><td>${esc(s.what)}</td></tr>`;
    }).join('');
    return `<table class="steps"><thead><tr><th>#</th><th>Message</th><th>What happens</th></tr></thead><tbody>${body}</tbody></table>`;
  }

  /** Mermaid sequenceDiagram source: solid ->> for requests and events, dashed -->> for responses. */
  function mermaid(flow) {
    const id = (i) => 'P' + i;
    const clean = (t) => String(t).replace(/[;#]/g, ',');
    const lines = ['sequenceDiagram', '  autonumber'];
    flow.lanes.forEach((l, i) => lines.push(`  participant ${id(i)} as ${clean(l)}`));
    for (const s of flow.steps) {
      if (s.note) lines.push(`  Note over ${id(s.span[0])},${id(s.span[1])}: ${clean(s.note)}`);
      else lines.push(`  ${id(s.from)}${s.dashed ? '-->>' : '->>'}${id(s.to)}: ${clean(s.label)}`);
    }
    return lines.join('\n');
  }

  global.REF = { FLOWS, rows, table, mermaid };
})(window);
