# PerpGuard Markets

**Prediction markets that can't be gamed in the last minute — plus perp-lite with keeper liquidation. Built on Solana during the Perps and Prediction Markets hackathon (Dec 1–8, 2026).**

Most hackathon markets resolve from a single price print or an admin's say-so. PerpGuard resolves from an on-chain **TWAP**: a manipulated last-second print moves the settlement price by ~1%, not 40%. Whales can't buy the outcome at the bell (per-wallet caps + on-chain betting cutoff), double-clicks can't double-debit (idempotent bet PDAs), and payouts are solvent by construction (parimutuel pools; perp notionals capped by vault backing).

## What works (devnet, end to end)

**Prediction markets**
- Create oracle-mode markets ("SOL above $145 at close?") or authority-attested markets.
- Bet YES/NO in SOL; pools and implied odds update live.
- Per-wallet caps: absolute max bet + max 30% of a side pool once deep.
- Cancel a bet before close (−2% fee stays in the pool).
- Permissionless TWAP resolution: anyone cranks it, the TWAP decides. Needs ≥3 prints spanning ≥½ the window.
- Parimutuel claims: winners split the actual pool; rounding dust stays in the vault; if nobody backed the winner, everyone is refunded.

**Perp-lite**
- Long/short SOL with 1–3× leverage against a seeded vault.
- Entry/exit at TWAP (feed must be fresh, <180s); losses clamped to margin.
- Permissionless liquidation at 80% margin loss; keeper earns 1% of margin.
- Aggregate open notional capped by vault backing — the vault can always pay.

**Guards (the point of the project)**
| Attack | Guard |
|---|---|
| Oracle spike at settlement | TWAP window + min prints/span; resolution permissionless, no admin override in oracle mode |
| Whale buys outcome at the bell | Per-wallet 30% side cap + Clock-enforced close cutoff |
| Broken access control on claims | Payouts bound by PDA seeds (market+ bettor+ bet_id); only that bettor can claim |
| Double-submit / race | Client bet_id inside PDA seeds: re-init fails instead of double-debiting |
| Insolvency | Parimutuel conservation; perp notional ≤ vault backing; rent-aware vault payouts |
| Stale feed trading | Perp entry/exit/liquidation require feed print <180s old |
| Emergency | Authority pause blocks new bets/positions; claims and closes stay live |

## Deployment

- **Cluster:** Solana devnet
- **Program ID:** `t7PY3LsLQKv3u4appFRVWBCc4gcAQvDjsaUzi6CRA7t` (Solana devnet; explorer: https://explorer.solana.com/address/t7PY3LsLQKv3u4appFRVWBCc4gcAQvDjsaUzi6CRA7t?cluster=devnet)
- **Deploy tx:** `2e6QdLfjbt4PdK6r4wtt9FRU2vXKN1yKX9c7HmjhhJGy9A9rKSEsvcgDtLuWfJdr8jjntsJvRiMEg18x7yygghDZ` (slot 530546694) · **Smoke tests (confirmed):** `init_feed` `4d3kr3oTvn2daEoAkptWkfJQksArPdqBtJY9gnbDeQwjUsespPhE7XdBmHyZnZRrSGMFu8XMfw9G18iHkQM7DD2c`, `push_price` `YpvXJBc5Appp4XU51TEctbxyk8DgBTrjKe1Un52ucr51dGk77oaT5xPcJLpZQxiTQqw71ZC6h6yh4FnMzuGd14G`. Verified live on devnet Dec 8, 2026 (`solana program show`: 343,896 bytes, executable).

## Architecture

One Anchor program (`programs/perpguard/src/lib.rs`, anchor-lang 0.30.1), 12 instructions:

- **Feeds:** `init_feed`, `push_price` — a keeper pushes timestamped price prints into a `PriceFeed` PDA; the program keeps the print history the TWAP is computed from.
- **Prediction markets:** `create_market` (oracle or attested mode), `place_bet` (bet PDA seeded by market + bettor + client `bet_id` → idempotent), `cancel_bet` (2% pool fee), `resolve_market` (permissionless TWAP crank in oracle mode; requires ≥3 prints spanning ≥½ the window), `claim` (parimutuel payout bound to the bet PDA).
- **Perp-lite:** `seed_vault`, `open_perp` (1–3×, TWAP entry, fresh-feed <180s), `close_perp` (TWAP exit, loss clamped to margin), `liquidate` (permissionless at 80% margin loss, 1% keeper bounty).
- **Safety:** `set_paused` (authority pause blocks new bets/positions; claims and closes stay live), `init_stats` (per-wallet caps tracking).

The frontend (`app/index.html`) is a single static file: web3.js via CDN, manual Borsh encoding, Phantom/Solflare on devnet, no build step.

## Run the demo

1. The program is already deployed on devnet (Program ID above; `declare_id!` and `Anchor.toml` match). To redeploy your own copy: Solana Playground (paste `programs/perpguard/src/lib.rs`, Build → Deploy to devnet) or `anchor build && anchor deploy --provider.cluster devnet` after `anchor keys sync`.
2. Serve `app/index.html` (any static host or `python3 -m http.server`), open it, connect Phantom/Solflare on **Devnet**. The Program ID is prefilled.
3. Airdrop devnet SOL → Init feed → Auto-push prices ON (fetches live SOL or uses manual price).
4. Create a prediction market closing in ~3 minutes (TWAP window 120s). Bet YES and NO from the same wallet (caps apply per side).
5. Spike the manual price to $200 and push once — watch TWAP barely move. Wait for close → Resolve (TWAP) → Claim.
6. Perp-lite: create a Perp-lite market, Seed vault 2 SOL, Open long 2×, move the price, Close; then drive price against a position and Liquidate as keeper.

## Tests

```
node tests/sim.test.js
```

25 dependency-free assertions mirroring the on-chain formulas — no chain, no packages, runs in under a second. Expected output ends with `25 passed, 0 failed`. Coverage: parimutuel conservation and rounding, empty-winning-side refunds, per-wallet cap boundaries (40% blocked, 30% exactly allowed, first bet into an empty pool), TWAP spike resistance ($200 last print → TWAP $143.70) and its ≥3-print / ≥½-window-span requirements, perp P&L and margin clamping, liquidation threshold (−40% at 2× liquidates, −39% does not), bet idempotency (double-submit reverts, seeds bind the bettor), and the 2% cancel refund.

## Layout

- `programs/perpguard/src/lib.rs` — Anchor program (feeds, markets, bets, claims, perp positions, liquidation).
- `app/index.html` — single-file frontend (web3.js via CDN, manual Borsh encoding, no build step).
- `tests/sim.test.js` — dependency-free invariant tests.

## Honest limits

- The demo keeper pushes prices; production should feed the same TWAP logic from Pyth/Switchboard and run multiple keepers.
- Perp-lite is pool-backed (vault is counterparty), not an order book; funding rates and partial liquidations are future work.
- Attested-mode markets still trust the market authority; oracle mode is the trustless path.
- Devnet only; no mainnet funds were used.

## Why Solana

Sub-second slots make TWAP windows and liquidation cranks practical at retail size; PDAs give per-bet access control and idempotency for free; fees are low enough for 20-second price pushes and small bets. PerpGuard is the risk-engine layer Phoenix-style venues need: guarded resolution + capped flow + keeper liquidation, reusable by any market frontend.
