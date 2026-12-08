# PerpGuard Blinks / Solana Actions — status & roadmap

Demo: https://2t2ot.github.io/perpguard-markets/app/index.html#blinks (devnet only)

## What is live today

| Piece | Status | Where |
|---|---|---|
| `actions.json` (Actions spec rules) | ✅ Live | `https://2t2ot.github.io/perpguard-markets/actions.json` (also `app/actions.json`) — maps `/market/*` → `/app/actions/market/*.json` |
| GET action metadata per open market | ✅ Live, static JSON | `app/actions/market/<market-address>.json` — spec-shaped `ActionGetResponse` (`type: "action"`, title, icon, description, label, `links.actions` with `amount` parameter + fixed $5 actions) |
| Icon | ✅ Live | `app/icon.svg` |
| POST transaction endpoint | ❌ Cannot run on static hosting | Transaction is built **in-page** instead (see below) |

Try one: open a market metadata JSON, or go straight to the in-page Blink flow:
`https://2t2ot.github.io/perpguard-markets/app/index.html?blink=1&market=AcoZWnnGFxb8kC2XQFMw4ndWiAYLxn9Dzk4JszQ8qYau&side=yes&amount=5`

## In-page Blink flow (the POST-builder equivalent)

GitHub Pages serves static files only — there is no server to answer an Actions
`POST { account }` with a base64 transaction. So the demo page itself is the
transaction builder: a Blink link (`?blink=1&market=…&side=…&amount=…`) opens
the demo with a pre-filled bet card; confirming runs the exact same guarded
pm-AMM path as manual trading (accrue → fresh quote → guard checks → simulation-
probed slippage floor → wallet sign → confirm). Nothing about the trade changes;
only the entry point does.

## Honest limitations of the static setup

1. **Project-path hosting.** The Actions spec expects `actions.json` at the
   domain root (`https://<domain>/actions.json`). This demo lives under a
   GitHub Pages project path (`2t2ot.github.io/perpguard-markets/`), so
   Blink-aware clients that only probe the domain root will not discover it.
   Wallets/extensions that accept a direct action URL can still use the
   per-market JSON URLs. A custom domain (or a hosted endpoint, below) fixes
   discovery properly.
2. **No POST.** Clients that require the spec POST round-trip (returning a
   serialized transaction for the user's wallet to sign elsewhere) cannot
   complete against static files. The in-page flow covers the demo use case:
   the user lands on the demo and signs there.
3. **Snapshot prices in metadata.** Descriptions carry the snapshot price/pool
   at generation time (labeled with its timestamp); the demo page re-reads
   live state before any trade.

## Hosted-POST roadmap (post-hackathon, ~1 day)

1. Deploy a small serverless endpoint (Cloudflare Worker / Vercel function):
   - `GET /api/actions/market/:addr` → same metadata as the static JSON, with
     live price/pool read from devnet RPC.
   - `POST /api/actions/market/:addr?side=yes&amount=5` with `{ account }` →
     builds the pm-AMM swap transaction (accrue + ATA creates + swap with the
     guard-computed slippage floor), returns `{ transaction: <base64>, message }`.
   - CORS: `Access-Control-Allow-Origin: *`, `Access-Control-Allow-Methods: GET,POST,OPTIONS`,
     `Access-Control-Allow-Headers: Content-Type, Authorization, Content-Encoding, Accept-Encoding`,
     plus `X-Action-Version` / `X-Blockchain-Ids` response headers per spec.
2. Point `actions.json` `apiPath` at the hosted endpoint; serve it from a
   custom domain root so Blink clients discover it.
3. Regenerate metadata on market creation (new open market → new action URL).
4. Mainnet: same endpoints against mainnet RPC + real collateral; guards
   unchanged (800 bps impact cap, slippage floor, TWAP settlement).

## Spec references

- Solana Actions spec: https://solana.com/docs/advanced/actions
- `actions.json` rules format: `{ "rules": [{ "pathPattern": "/market/*", "apiPath": "/app/actions/market/*.json" }] }`
