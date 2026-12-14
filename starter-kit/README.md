# Brightwater × zerohash: backend starter kit

Plain Node.js code for the server side of the integration the demo shows: the signed REST client, the four flows, webhook checks, and the FIX messages for orders. It has no dependencies and needs Node 20.6 or later.

The demo next door (`../index.html`) shows the integration happening. This kit is the code Brightwater's engineers would start from. Every function maps to an arrow in the demo's trace.

## Run the tests (no zerohash account needed)

```bash
cd starter-kit
npm test
```

The tests start a local stand-in for zerohash's API that checks every request signature and answers in the documented shapes. They then run every flow through the real server: onboarding, both funding routes, webhooks (including duplicates, bad signatures and stale timestamps), the portfolio read, FIX message checksums and the pre-trade checks.

## Run against zerohash CERT

1. Copy `.env.example` to `.env` and fill in the CERT API key, secret and passphrase, the platform code, and the webhook key from zerohash.
2. In `src/server.js`, connect `currentUser` to Brightwater's own sign-in and `bank` to its core banking.
3. Replace `src/store.js` with Brightwater's database.
4. Run `npm start`, and give zerohash `https://<your host>/webhooks/zerohash` as the webhook URL.

## Layout

| File | What it does | Demo flow |
|---|---|---|
| `src/zerohash.js` | Signed REST client: the four `X-SCX-*` headers, HMAC-SHA256 over timestamp + method + route + body | All |
| `src/onboarding.js` | Onboarding token, participant status webhook, CLOB account on approval | 1. Onboarding |
| `src/funding.js` | Fund SDK token (`fwc`), funding webhook, credit from the float with a safe retry, buying power, Brightwater Cash top-up | 2. Funding |
| `src/trading.js` | FIX 5.0 SP2 fields for logon, security list, market data, new order and cancel; message builder; pre-trade checks | 3. Trading |
| `src/portfolio.js` | Trades, balances and funding history over REST | 4. Flow of funds |
| `src/webhooks.js` | Webhook signature check (RSA or HMAC, ±5 minutes) and routing | 1 and 2 |
| `src/server.js` | Brightwater's endpoints for the app, and the webhook receiver | All |
| `src/store.js` | In-memory store to replace with Brightwater's database | All |
| `src/config.js` | Reads settings from the environment | All |
| `test/` | Local zerohash stand-in and the end-to-end test | |

## Design choices worth knowing

- **API keys stay on the server.** The app only gets short-lived SDK tokens from Brightwater's backend.
- **zerohash holds the balances.** Brightwater reads them back (`GET /accounts`) instead of keeping its own copy as the truth.
- **Credits can't pay twice.** Each `POST /transfers` carries a `client_transfer_id` derived from what caused it (`fund-[transaction_id]`, `cash-[request id]`). If the outcome is unknown (a timeout or 5xx), the kit looks the transfer up before sending it again.
- **Webhooks are checked before they're trusted.** The kit verifies the signature over the raw body plus timestamp, refuses anything more than 5 minutes old, ignores repeats by notification id, and answers 200 before doing the work.
- **The approval webhook triggers the CLOB account**, so Kevin can't trade before KYC passes.
- **Orders go over FIX from the OMS**, not through this server. `trading.js` gives the fields; a FIX engine (QuickFIX/J, QuickFIX/n or similar) should run the sessions.

## To confirm with zerohash before going live

These are taken from the public docs as far as they go, and marked where the docs don't say:

1. `GET /accounts` query parameters. The kit uses `account_owner`, `account_group` and `asset`, from the example in the API Authentication guide.
2. `GET /trades` query parameters. The kit uses `participant_code`.
3. How Brightwater learns a new customer's `participant_code` for the email it onboarded, so it can link the two.
4. The ledger labels: `float` for Brightwater's USD, and whether a transfer to the customer's CLOB account label is the right destination.
5. Webhooks: the RSA padding (the kit assumes PKCS#1 v1.5 with SHA-256), the HMAC secret's encoding, and the `x-zh-hook-payload-type` values. The kit routes on the payload's fields, so it doesn't depend on those values.
6. FIX session details: SenderCompID and TargetCompID, credentials, and gateway addresses.
7. Credit policy: the kit credits the full deposit and absorbs the conversion fee, as in the demo. Credit `notional` instead to pass the fee on.

## Not included

Production logging, metrics, rate limiting, retries with backoff for calls other than transfers, a database, and Brightwater's own auth. Those belong to Brightwater's platform.

## Sources

- [API Authentication](https://docs.zerohash.com/docs/authentication)
- [Acquire an onboarding access token](https://docs.zerohash.com/reference/sdk-modules-user-onboarding-acquire-an-onboarding-access-token-copy)
- [Generate a client access token](https://docs.zerohash.com/reference/post_client-auth-token)
- [Create account (CLOB)](https://docs.zerohash.com/reference/post_clob-accounts)
- [Create transfer](https://docs.zerohash.com/reference/post_transfers) and [Get transfers](https://docs.zerohash.com/reference/get_transfers)
- [List funding transactions](https://docs.zerohash.com/reference/get_fund-transactions) and [Funding transaction update](https://docs.zerohash.com/reference/fund-transaction-update)
- [Participant status updates](https://docs.zerohash.com/reference/participant-status-updates)
- [Webhook Security](https://docs.zerohash.com/reference/webhook-security)
- [Login (35=A)](https://docs.zerohash.com/reference/login-35a-1), [FIX Order Entry](https://docs.zerohash.com/reference/fix-order-entry)
