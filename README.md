# Brightwater × zerohash integration demo

An interactive demo of Brightwater Bank launching crypto trading on zerohash. It follows one customer, Kevin, through four flows:

1. **Onboarding.** KYC with the zerohash User Onboarding SDK, then a CLOB account.
2. **Funding.** Depositing USDC from a linked exchange with AUTH and the Fund SDK, or moving cash Brightwater already holds.
3. **Trading.** A limit order on the zerohash central limit order book over FIX 5.0 SP2, against a ten-level book.
4. **Flow of funds.** Reading trades, balances and funding history back over REST.

The customer's phone app is on the left. In the middle, a live sequence diagram shows every API call, webhook and FIX message as it happens. Click any message to see its payload, with a link to the zerohash docs page it comes from. Below are the watchlist, order book, depth chart, blotter and a step-by-step flow reference.

![Trading flow: the phone app, the live trace and a FIX execution report](docs/screenshots/6-filled.png)

## Run it

There is nothing to install. Open `index.html` in a browser:

```bash
git clone https://github.com/LordyTob/brightwater-zerohash-integration.git
cd brightwater-zerohash-integration
open index.html        # Linux: xdg-open index.html · Windows: start index.html
```

If your browser blocks local files, serve the folder instead and open <http://localhost:8080>:

```bash
python3 -m http.server 8080
```

## User guide

- **Play all steps** (top right) runs the whole journey on its own: onboarding, a 2,500 USDC deposit, a limit buy that fills, and the portfolio refresh. It takes about 25 seconds. **Reset** starts over.
- The rail under the header shows the four flows, **Onboarding**, **Funding**, **Trading** and **Flow of funds**, and which one is active. The note below it explains what Brightwater's backend is doing at that point.
- Use the phone like a customer would. Tap *Turn on crypto trading*, submit the sample KYC details, pick *Deposit crypto*, then trade from the *Trade* tab.
- Click any message in the trace to open it in the inspector: request or response body, the FIX message broken down tag by tag, and the SDK call.
- The **Flow reference** section lists each flow as a numbered sequence diagram, and **Copy as Mermaid** exports it.

![Funding: choosing an AUTH connection in the phone app](docs/screenshots/3-connect.png)

## Scenarios to try

Checkboxes under the phone appear on the relevant step, and the phone offers the rest.

- **Manual KYC review.** On the Onboarding step, tick *Send this applicant to manual review* before submitting. The app shows a pending screen and the trace shows `ONBOARDING_PENDING_APPROVAL`.
- **Deposit edge cases and retry.** On the Funding step, enter 0.50 or 300000 USDC, or tick *Simulate a USDC depeg*. The deposit is not converted, the app shows the reason and *Try a different amount* takes you back to retry.
- **Price band.** On the Trading step, enter a limit price more than 60% away from the settlement price. The app blocks it. Tick *Turn off the app's pre-trade checks* to send it anyway and see the CLOB reject it.
- **IOC and FOK.** Change *Time in force* to *Immediate or cancel* or *Fill or kill* and place an order that crosses the spread. FOK fills in full or not at all. IOC keeps what fills and cancels the rest.
- **Cancels.** Place a resting limit order (for example, good till cancelled below the best bid) and press *Cancel* on it. The trace shows `35=F OrderCancelRequest` and a cancelled execution report, and market data shows the order leaving the book.

![Funding from Brightwater Cash, no SDK involved](docs/screenshots/money-flow.png)

![The customer journey in the phone app](docs/screenshots/phone-flow.png)

## About the data

Everything is mock data. Responses are generated in the browser, nothing leaves the page, and keys, tokens, hashes and prices are fake or fixed. Payload shapes, FIX tags and limits follow the public [zerohash documentation](https://docs.zerohash.com). Where the docs do not say, the page's *Assumptions* section says so. Fees and commission are illustrative, not zerohash pricing.

## Backend starter kit and tests

`starter-kit/` holds plain Node.js code for the server side of the same integration: the signed REST client, the four flows, webhook verification and FIX order messages. It has no dependencies and needs Node 20.6 or later. It comes with a local stand-in for zerohash, so no account is needed:

```bash
cd starter-kit
npm test
```

See [starter-kit/README.md](starter-kit/README.md) for the layout and a list of points to confirm with zerohash.

The demo has browser tests in `tests/`, run with Puppeteer and a local Chrome or Chromium. They play the full journey, check the money flows and the phone screens, and fail on any console error:

```bash
npm install
CHROME_PATH=/path/to/chrome npm test     # CHROME_PATH defaults to /usr/bin/google-chrome
```

Screenshots from these runs are written to `.test-out/`.
