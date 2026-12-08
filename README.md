# PerpGuard Markets

**Prediction markets that can't be gamed in the last minute: pm-AMM liquidity, TWAP settlement, capped flow, and perp-lite with keeper liquidation — on Solana.**

Built for the Solana **Perps and Prediction Markets** hackathon (Dec 1–8, 2026) · Main track + PREDICT pm-AMM track · **Devnet only — no real funds.**

- **Live demo:** https://2t2ot.github.io/perpguard-markets/app/index.html (Phantom/Solflare on Devnet; Program ID prefilled)
- **PerpGuard program (devnet):** [`t7PY3LsLQKv3u4appFRVWBCc4gcAQvDjsaUzi6CRA7t`](https://explorer.solana.com/address/t7PY3LsLQKv3u4appFRVWBCc4gcAQvDjsaUzi6CRA7t?cluster=devnet)
- **PREDICT pm-AMM program (devnet):** [`GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`](https://explorer.solana.com/address/GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y?cluster=devnet) — via [predict-pm-amm.dev](https://predict-pm-amm.dev/)
- **Demo video:** https://youtu.be/tOGuy6pwhx4
- **Security model:** [`SECURITY.md`](SECURITY.md) (trust boundaries, threat model with residual risks, fail-safe design, disclosure contact) · **Changelog:** [`CHANGELOG.md`](CHANGELOG.md) · **Engineering self-assessment:** [`SCORECARD.md`](SCORECARD.md)

---

## Traction — real on-chain activity on the pm-AMM (devnet)

> Every number below is explorer-verifiable. Devnet assets only (test-USDC / devnet SOL); we label them as such and never present them as mainnet volume.
>
> **Collateral, stated honestly:** the canonical mUSDC faucet hit its daily cap on Dec 8, so pm-AMM markets ran on PerpGuard test-USDC (`3swKRxeF5JGg6ZdiVTMvx4nMQchWuUzGBmqj5TgmcbXR`) on the **same real pm-AMM program** (`GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`) — identical instructions and fee flow; the collateral mint is a per-market parameter. A watcher re-runs the lifecycle with canonical mUSDC the moment the faucet reopens (see `pmamm/TRACTION.md`).

| Metric | Value | Evidence |
|---|---|---|
| Markets created on the pm-AMM | 19 (13 still open & tradeable; judging-window markets J1–J3 open through Dec 15) | [S1 create](https://explorer.solana.com/tx/4mPGruHqW8z8nku6kxGrKhJ3GfKbfcmuW3ixjGFLTiYA4LT13wAmYVthdy6RkGkUr3R39ZthgpRNWLgrGAUzaztZ?cluster=devnet) · [J1 create](https://explorer.solana.com/tx/3dPudJt1iuGxj38SvckPKDMKtuuas4F1hcKoZXr5chWrAYhgt46QV8yB8Ufrxmn7s75PZ1af3jPg3YczhkbnLQmC?cluster=devnet) · [J3 create](https://explorer.solana.com/tx/3hZNp8JW58a2ALd2449dg45QfbCXG5tYkc2a96GGFn1Fv798LrFVCspSwmbzGWeYScsQCpwzhwi2s894BYX1S8tG?cluster=devnet) · all 19 market PDAs + creation txs in `pmamm/TRACTION.md` |
| Trades executed on the pm-AMM | 95 verified swaps (incl. 2 sells) | [swap S1 $25 YES](https://explorer.solana.com/tx/25isQmjbLYCz5axtP6YkzvzuoJjznkJLEVzWfVERz5GBUU1wXge4inytwNyYQKzvmMCbY8jYveNQdQmPivmiHfsK?cluster=devnet) · [sell](https://explorer.solana.com/tx/5dbQtNjmLVJMYMTkhg3Bv763Eie9Y4droqXXfDWJKnQRudnEBrBwQB9x1PEQrqRveLEDXvpNCdENf3bLxSGp3yWt?cluster=devnet) · [swap J3](https://explorer.solana.com/tx/2XUpcN2MPdbbyiTajxhsPULtCwuBwfopLjHCLeZohjhaNMgDrWjEdYwEFVWwwL9A7bEoQpJtYtZw4vKpWWMcbeTs?cluster=devnet) · all 95 verified swaps in the 192-tx table in `pmamm/TRACTION.md` |
| Unique wallets trading | 9 (1 creator + 8 traders; 0 external so far — see below) | creator [`A4mhVUUZ…`](https://explorer.solana.com/address/A4mhVUUZqPecB6LojUk5DygdbckdPDZZHNeDE5XJk6ED?cluster=devnet) · trader1 [`4yY8LQPL…`](https://explorer.solana.com/address/4yY8LQPLbdSEpdwDQY5ktMBaPU7YVo9A6VbGfcShpVr6?cluster=devnet) · all 9 wallets listed in `pmamm/TRACTION.md` |
| Volume (mock USDC, devnet) | 1,440.44 test-USDC | recomputed from confirmed swap txs by `pmamm/metrics.cjs`; representative: [swap](https://explorer.solana.com/tx/25isQmjbLYCz5axtP6YkzvzuoJjznkJLEVzWfVERz5GBUU1wXge4inytwNyYQKzvmMCbY8jYveNQdQmPivmiHfsK?cluster=devnet) · full 192-tx table in `pmamm/TRACTION.md` |
| Fees generated on the pm-AMM | 28.808833 test-USDC total (DAO 14.404416 + PerpGuard creator 14.404417) | measured from pre/post token-balance deltas of the DAO fee account (owner wallet [`4qXyczAr…`](https://explorer.solana.com/address/4qXyczAr5DuBVaHUwmZT5Xt6hgQ6RwqBYcFGtrv8QEph?cluster=devnet); fees land in its test-USDC token account) and the creator account in each swap tx (`pmamm/metrics.cjs`) — the 2% swap fee splitting 50/50, verified to the micro-unit |
| PerpGuard guard-program transactions (feeds, bets, resolutions, claims, perp opens/closes/liquidations) | 46 confirmed txs in the Dec 8 Pyth cycle (evening keeper prints continued after the table) | [perp open](https://explorer.solana.com/tx/qLAgRU5KwYsdJCP1W6GAncikmZSNRU8MKh1WdHVxbmj54i5BtpjRPPoTPHh7tYQsxJL8kAbfbDqaPir6QcsJS3p?cluster=devnet) · [perp close (+26,470 lamports)](https://explorer.solana.com/tx/5pcLnrqqZPKMwt8WowBkJFhTBULYfaqPnGhYiL7TiwNQ21cJ5aLDTzkG39sW41vtbvpG8HFtHe6QYnDzs2PbTyc9?cluster=devnet) · [keeper liquidation (1% bounty = 200,000 lamports)](https://explorer.solana.com/tx/43aGLQGkhK9smhsE5CPt9cdhsxGKo9a5x6dU8hzG3T9XnYYF1e8ofkHVbtX45LUAy1HUi6EBJU4grfek8UxfLXXA?cluster=devnet) · judge market [`GGwecNLE…`](https://explorer.solana.com/address/GGwecNLEJcBdM1zktwfPo9FzkXPdRgJNQ5TguMpFLEcE?cluster=devnet) · full 46-tx table in `pyth-keeper/RUN-LOG.md` |
| pm-AMM markets resolved (TWAP feeder) | 6 — full lifecycles create→trade→resolve→claim | [S1 resolve NO](https://explorer.solana.com/tx/57iTamdvQ98QvsXmNdGyDMBTDMbbpbEfAe5J44L6NFbzXcyhriRZc3nMzHJh77yUmDNuPRyMv8VuZ4YxV3CnKCC5?cluster=devnet) · strikes, samples and TWAPs recomputable in `pmamm/TRACTION.md` |
| Winnings claims paid / LP residual claims | 16 / 6 | [claim winnings](https://explorer.solana.com/tx/4yDDu8fzeEtR62jFbL8UyhZDBWfCXBUCBX7sXWsYYWpkuGarBjrcUgFmg5UBUyHiH4RFZSQcjnEZQuaEy3QWQikx?cluster=devnet) · [claim LP residuals](https://explorer.solana.com/tx/3woaHG58x1zqBT8Aa64kQCtss1K4Ng3YGtB2J3w36CKx7qWJnfpT31jNE3ZxSRMeJQP6SZYRwbTBg9prPJMHTtY1?cluster=devnet) |
| Commitment vaults / group markets / redeemPair | 1 vault (5 commits, launched) · 1 group market (3 legs) · 1 redeemPair | [vault launch](https://explorer.solana.com/tx/4hnfp1uCSrbrjLmjTVCW7XAX8J24yG5fm9ZAv2kxT8nMSeKyFfyoW7JBrm4dPKfGJMkW68PZRdYv8DNEU3h1MRGZ?cluster=devnet) · [redeemPair](https://explorer.solana.com/tx/4ZuoM2EaCASFWR5EqTT2UZ8QhN1pQuoLkrBX32HaBk112NdBqdVuoT2yXC3XZkddjbKPjxKgYtS5VMixVA528gjW?cluster=devnet) |
| External wallets (not ours) | 0 so far — all 192 recorded txs are our 9 test wallets; community invites go live tonight and this row refreshes from `pmamm/metrics.cjs` | external scan in `pmamm/TRACTION.md` (any signer outside our wallet set touching our markets) |
| Pyth TWAP keeper resolutions | 3 oracle markets resolved end-to-end by Pyth TWAP (Markets A/B winners paid 0.16 / 0.14 SOL pools; judge market below) + perp-lite open/close at Pyth TWAP; judge market `GGwecNLEJcBdM1zktwfPo9FzkXPdRgJNQ5TguMpFLEcE` resolved NO at on-chain TWAP $58.9984 after its 18:36 EET close (permissionless crank by a non-authority wallet; winner paid the 0.10 SOL pool) | [Market A resolve](https://explorer.solana.com/tx/5XyYELKfGMsFTH9249GAXVngUUqWkbpf359oytbixNUmiN3HgVtjoZ8Mo3Tozgt5YqNyz5aXa1Ssn1ZySegnEVAR?cluster=devnet) · [Market B resolve](https://explorer.solana.com/tx/4Vpm6VgYYTvJwKuVfHKrDA6hC9BrekKEaCcqWjhGkciM9U9VhLSyG8xLk9cW95LpXMdN7xx9U7dhCr8bZj4JPdPW?cluster=devnet) · [judge-market resolve NO](https://explorer.solana.com/tx/2ssosZeJe3wr95kjogpcxwesNrFqNJSSdxKkJcwPdeFoqF2URo173gaP6moridPzFsYaoDnnLPojDgrGnQ7EwTAH?cluster=devnet) · full 46-tx table in `pyth-keeper/RUN-LOG.md`, evening txs in `pyth-keeper/EVENING-LOG.md` |

**How to verify in 60 seconds:** open the pm-AMM program and PerpGuard program explorer links above, filter to the market PDAs listed in the evidence column, and follow any trade → resolution → claim chain end to end. The spike-resistance claim is reproducible in the test suite (`node tests/sim.test.js`, test: $200 last print vs $142.50 market → TWAP $143.70) and live in the demo (step 5 below).

---

## For judges — verify in 60 seconds

1. **Traction, explorer-verifiable:** the table above — 19 (13 still open & tradeable; judging-window markets J1–J3 open through Dec 15) pm-AMM markets, 95 verified swaps (incl. 2 sells) trades, 9 (1 creator + 8 traders; 0 external so far — see below) unique wallets, 1,440.44 test-USDC volume (mock USDC, devnet), 28.808833 test-USDC total (DAO 14.404416 + PerpGuard creator 14.404417) fees. Markets: [S1 create](https://explorer.solana.com/tx/4mPGruHqW8z8nku6kxGrKhJ3GfKbfcmuW3ixjGFLTiYA4LT13wAmYVthdy6RkGkUr3R39ZthgpRNWLgrGAUzaztZ?cluster=devnet) · [J1 create](https://explorer.solana.com/tx/3dPudJt1iuGxj38SvckPKDMKtuuas4F1hcKoZXr5chWrAYhgt46QV8yB8Ufrxmn7s75PZ1af3jPg3YczhkbnLQmC?cluster=devnet) · [J3 create](https://explorer.solana.com/tx/3hZNp8JW58a2ALd2449dg45QfbCXG5tYkc2a96GGFn1Fv798LrFVCspSwmbzGWeYScsQCpwzhwi2s894BYX1S8tG?cluster=devnet) · all 19 market PDAs + creation txs in `pmamm/TRACTION.md` · Trades: [swap S1 $25 YES](https://explorer.solana.com/tx/25isQmjbLYCz5axtP6YkzvzuoJjznkJLEVzWfVERz5GBUU1wXge4inytwNyYQKzvmMCbY8jYveNQdQmPivmiHfsK?cluster=devnet) · [sell](https://explorer.solana.com/tx/5dbQtNjmLVJMYMTkhg3Bv763Eie9Y4droqXXfDWJKnQRudnEBrBwQB9x1PEQrqRveLEDXvpNCdENf3bLxSGp3yWt?cluster=devnet) · [swap J3](https://explorer.solana.com/tx/2XUpcN2MPdbbyiTajxhsPULtCwuBwfopLjHCLeZohjhaNMgDrWjEdYwEFVWwwL9A7bEoQpJtYtZw4vKpWWMcbeTs?cluster=devnet) · all 95 verified swaps in the 192-tx table in `pmamm/TRACTION.md` · Keeper resolutions: [Market A resolve](https://explorer.solana.com/tx/5XyYELKfGMsFTH9249GAXVngUUqWkbpf359oytbixNUmiN3HgVtjoZ8Mo3Tozgt5YqNyz5aXa1Ssn1ZySegnEVAR?cluster=devnet) · [Market B resolve](https://explorer.solana.com/tx/4Vpm6VgYYTvJwKuVfHKrDA6hC9BrekKEaCcqWjhGkciM9U9VhLSyG8xLk9cW95LpXMdN7xx9U7dhCr8bZj4JPdPW?cluster=devnet) · full 46-tx table in `pyth-keeper/RUN-LOG.md`. Devnet only, labelled as such.
2. **One-click trade:** open the [live demo](https://2t2ot.github.io/perpguard-markets/app/index.html) and hit **Try instantly** — a devnet burner wallet is created and funded in-browser, live metrics and markets load from devnet RPC, and you can place a guarded YES/NO bet (caps, cutoff and idempotency enforced on-chain) in under a minute. Judging-window pm-AMM markets J1–J3 stay open through Dec 15.
3. **Resolution proof:** live on devnet tonight — an attacker pushed a +40% last print ($82.60 vs fair $59.00); the keeper guard rejected it (40.25% deviation vs 5% limit) and even bypassing the keeper, on-chain TWAP settled at $60.96 (+3.32%), outcome unchanged, attacker's bet lost (spike tx `4c2Bs8UG…`, resolve tx `3G6hjSVL…`; full story in `guard-demo/GUARD-BLOCK-DEMO.md`). The same math is unit-verified in the test suite: `node tests/sim.test.js` (25 passed, 0 failed; sim case: $200 last print vs $142.50 market → TWAP $143.70).
4. **Programs:** PerpGuard [`t7PY3LsLQKv3u4appFRVWBCc4gcAQvDjsaUzi6CRA7t`](https://explorer.solana.com/address/t7PY3LsLQKv3u4appFRVWBCc4gcAQvDjsaUzi6CRA7t?cluster=devnet) (deploy tx `2e6QdLfjbt4PdK6r4wtt9FRU2vXKN1yKX9c7HmjhhJGy9A9rKSEsvcgDtLuWfJdr8jjntsJvRiMEg18x7yygghDZ`, slot 530546694) · PREDICT pm-AMM [`GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`](https://explorer.solana.com/address/GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y?cluster=devnet). Video: https://youtu.be/tOGuy6pwhx4

That is the whole pitch in one minute: real trades on the pm-AMM, a settlement you can attack live and watch hold, and every number one click from an explorer page.

---

## Why the pm-AMM — and why it fits guarded retail prediction markets

Outcome tokens don't behave like ordinary assets: a token paying $1 if an event happens gets *more* volatile near 50% and near expiry. The pm-AMM (Moallemi & Robinson, Paradigm, Nov 2024) is derived for exactly that behaviour: under Gaussian score dynamics it is the **uniform AMM** — expected losses to arbitrage (LVR) are a constant fraction of pool value at any price — and the dynamic variant withdraws liquidity as √(T−t) toward expiry, so LP losses stay constant over the market's life instead of accelerating into the close. PREDICT's implementation puts that invariant on Solana as open infrastructure (34 instructions, USDC collateral, on-chain solvency check on every swap).

| | **pm-AMM (PREDICT)** | Order book | LMSR | Constant-product (x·y=k) | Parimutuel |
|---|---|---|---|---|---|
| **Liquidity at cold start** | Quotes from the first trade; seeded pool prices immediately | Empty until market makers show up | Always quotes (subsidised) | Quotes, but thin where it matters | No quote — only a pool ratio |
| **Liquidity shape** | Concentrated near 50%, withdrawn at extremes — where outcome tokens are most volatile | Wherever MMs choose to quote | Spread by cost function; LP loss grows toward expiry | Concentrated at extremes; LPs bleed unevenly and can lose everything at expiry | N/A — no continuous price |
| **LP economics** | Uniform LVR across prices; dynamic variant keeps expected LP loss constant over time and returns liquidity continuously | MMs earn spread but bear inventory/adverse-selection risk and can withdraw | Bounded maker loss, but someone must fund the subsidy; no LP yield | LVR badly matched to outcome-token dynamics; LPs systematically lose | No LPs; bettors fund each other |
| **Trading before expiry** | Yes — buy/sell YES/NO anytime at a live price | Yes, if a counterparty exists | Yes, against the scoring rule | Yes | No exit; locked until settlement |
| **Price discovery** | Continuous, model-calibrated to information arrival | Best when deep; poor when thin | Continuous but subsidy-distorted | Continuous but distorted at extremes | Only final pool odds |
| **Complexity / trust** | Highest math complexity; model fits random-walk-like outcomes (scores, vote margins, price-vs-strike) better than one-off surprises | Matching engine + MM trust/liveness | Simple, well-understood | Simplest | Simplest; solvent by construction |
| **Fit for guarded retail markets** | **Best:** retail users get an instant, always-on price on small markets without waiting for MMs, and LPs get predictable economics worth staying for | Fails the long tail: most retail markets never attract MMs | Works, but the subsidy model doesn't scale to many small markets | LPs leave, liquidity dies | Safe payouts, but no tradable odds — users can't react to news |

**The honest tradeoffs:** the pm-AMM is more complex to implement and audit than LMSR or constant-product, and its optimality assumes Gaussian score dynamics — a good fit for price-vs-strike, sports-score and vote-margin markets, a weaker fit for one-off surprise events. An order book still wins on price discovery *when* professional market makers are present. We chose the pm-AMM because PerpGuard targets the markets order books ignore: small, short-lived, retail prediction markets that need a live price from trade one, sustainable LP economics, and no market-maker dependency — while our guard layer (below) handles the part no AMM curve can: trustworthy settlement and capped, manipulation-resistant flow.

**Division of labour:** the pm-AMM prices the trade. PerpGuard protects the settlement, the flow, and the leveraged side. Neither replaces the other.

---

## Narrative — settlement should be boring

The #1 trust killer in prediction markets is not bad odds. It is the last minute: a manipulated price print at the bell, a whale buying the outcome as the market closes, an admin resolving by hand. Users forgive losing a fair bet; they never forgive losing a rigged settlement — and they don't come back.

PerpGuard is built around one idea: **settlement should be boring.** Oracle markets resolve from an on-chain TWAP (≥3 prints spanning ≥½ the window), so a $200 spike print against a $142.50 market moves settlement only to $143.70 — it nudges the outcome, it cannot decide it. Resolution is permissionless: anyone can crank it, nobody can steer it, and there is no admin override in oracle mode. Per-wallet caps stop a whale from buying the outcome at the bell. Idempotent bet PDAs stop a double-submitted transaction from double-debiting. And the same guard discipline extends to leverage: perp-lite positions settle at TWAP, losses clamp to margin, and anyone can liquidate a dying position for a 1% bounty.

Why now: prediction markets are moving on-chain and retail, where settlement trust is the product. A guard layer that makes resolution manipulation-resistant, flow capped, and liquidation permissionless is the difference between a demo market and a venue people will actually fund.

---

## The real user

PerpGuard is built for two specific people who already trade — and who have both been burned by settlement, not by odds:

- **The prediction-market trader burned by the last print.** She picked the right side, watched the market agree with her for hours, then lost at the bell because one manipulated or stale oracle print landed in the final seconds — or because a whale bought the outcome as the market closed and resolution followed the whale. She doesn't need better odds; she needs to know the result was decided by the event, not by whoever moved last. PerpGuard answers her directly: TWAP settlement over ≥3 prints (a $200 spike moves settlement ~1%, not the outcome), per-wallet caps with an on-chain cutoff, and permissionless resolution with no admin override in oracle mode.
- **The small perp trader liquidated on a manipulated mark.** He runs 2×, sizes sensibly, and gets wiped out because the mark price spiked for one print — a wick that existed on one venue for one second. PerpGuard's perp-lite settles entry, exit, and liquidation at TWAP, requires a feed print fresher than 180s, clamps losses to margin, and lets any keeper liquidate at 80% margin loss for a 1% bounty — so liquidation is a risk rule, not a wick lottery.

Both users share the same demand: **boring settlement.** They will fund a venue whose payouts they can predict from the event itself, and they churn permanently from one whose payouts they have to trust. That is why the guard layer is the product, and why the pm-AMM matters underneath it: these users trade small, short-lived retail markets that order books ignore, so they need a live price from trade one — which is exactly the liquidity the pm-AMM provides.

What "real" means here, honestly: today these users are served on **devnet** with mock assets. The workflow they would use with real money — trade at live odds, watch settlement resist manipulation, claim without asking an admin — is the workflow the demo already runs end to end. Mainnet value waits on the roadmap below (production feeds, audit), and we say so rather than implying otherwise.

---

## Architecture

```
                        ┌─────────────────────────────────────────────┐
   Pyth price feeds ───▶│  Pyth TWAP keeper                            │
   (devnet push feeds)  │  polls Pyth, pushes timestamped prints,     │
                        │  cranks resolution at close                  │
                        └──────────────┬──────────────────────────────┘
                                       │ push_price / resolve
                                       ▼
┌──────────────────┐   trades   ┌─────────────────────────────┐
│  Web frontend    │───────────▶│  PREDICT pm-AMM (devnet)    │
│  (single file,   │            │  GV1FMGHRYBjQLaghE5fnGuYCuC │
│   Phantom/Solflare)           │  outcome-token liquidity,   │
│                  │            │  2% swap fee, solvency      │
└────────┬─────────┘            │  checked on every swap      │
         │ bets / perp          └─────────────────────────────┘
         ▼
┌──────────────────────────────────────────────────────────────┐
│  PerpGuard guard program (Anchor, devnet)                    │
│  t7PY3LsLQKv3u4appFRVWBCc4gcAQvDjsaUzi6CRA7t                │
│                                                              │
│  Feeds & TWAP      init_feed · push_price (print history)    │
│  Guarded markets   create_market · place_bet (idempotent     │
│                    PDA) · cancel_bet · resolve_market        │
│                    (permissionless TWAP crank) · claim       │
│  Perp-lite         seed_vault · open_perp (1–3×) ·           │
│                    close_perp · liquidate (permissionless,   │
│                    80% margin loss, 1% keeper bounty)        │
│  Safety            set_paused · init_stats (per-wallet caps) │
└──────────────────────────────────────────────────────────────┘
```

- **Liquidity layer — PREDICT pm-AMM:** outcome-token trading against the pm-AMM pool (the product calls the pm-AMM's `initializeMarket` (createMarket), `depositLiquidity`, `accrue`, `swap`, `resolveMarket`, `claimWinnings`, `claimLpResiduals`, `redeemPair`, group markets (`initializeGroupMarket` + `attachLegToGroup`), and the full commitment-vault flow (`initializeVault` → `vaultCommit` → `launchVaultMarket` → `claimCommitter`) — every PerpGuard market is a real pm-AMM market, every trade a real pm-AMM swap against pm-AMM LP liquidity, and settlement runs through pm-AMM resolution and claims; pricing, pooling and payout are the pm-AMM's, not reimplemented (see `pmamm/INTEGRATION-NOTES.md`)). Prices reflect live odds; YES+NO always redeem 1:1 for collateral; every swap is solvency-checked on-chain by the pm-AMM.
- **Guard layer — PerpGuard program:** TWAP resolution (≥3 prints, ≥½ window span, permissionless crank, no admin override in oracle mode), per-wallet caps (absolute max bet + 30% side-pool share cap, Clock-enforced cutoff), idempotent bets (client `bet_id` in PDA seeds — a double-submit reverts instead of double-debiting), parimutuel claims bound to the bet PDA (solvent by construction; empty winning side refunds everyone; cancel before close at a 2% pool fee), and perp-lite (1–3×, TWAP entry/exit, fresh-feed <180s, losses clamped to margin, aggregate notional capped by vault backing, permissionless liquidation at 80% margin loss with a 1% keeper bounty).
- **Resolution feed — Pyth TWAP keeper:** a guarded Pyth ingest keeper (`pyth-keeper/perpguard_pyth_keeper.py`) reads Pyth's devnet push `PriceUpdateV2` accounts directly from RPC (no Hermes API key) and pushes only prints that pass eight guards — receiver ownership + discriminator, feed-id match, full verification, exponent ∈ [−18, 0], price > 0, age ≤ 180 s, confidence ≤ 50 bps, ≤5% deviation from the rolling median (G1–G8, full table in `pyth-keeper/GUARDS.md`). Live proof Dec 8: Pyth's BTC/USD devnet feed was ~47.7 hours stale and the keeper rejected it on the staleness guard on every cycle while accepting fresh SOL/USD prints (age ≤28 s, ~3–4 bps confidence). The keeper pushes Pyth prints into the guard program's feed history so resolution is a TWAP over real oracle prints, not a single spot read; perp entry/exit/liquidation require a print fresher than 180s, so stale-price trading is impossible.
- **Frontend:** single static file (`app/index.html`), web3.js via CDN, manual Borsh encoding, Phantom/Solflare on devnet, no build step.

### The guards, attack by attack

| Attack | Guard |
|---|---|
| Oracle spike at settlement | TWAP window + ≥3 prints spanning ≥½ the window; resolution permissionless, no admin override in oracle mode. $200 spike vs $142.50 market → TWAP $143.70 |
| Whale buys outcome at the bell | Per-wallet 30% side-pool cap + absolute max bet + Clock-enforced close cutoff |
| Double-submit / race | Client `bet_id` inside PDA seeds: re-init fails instead of double-debiting |
| Broken access control on claims | Payouts bound by PDA seeds (market + bettor + `bet_id`); only that bettor can claim |
| Insolvency | Parimutuel conservation; perp notional ≤ vault backing; rent-aware vault payouts |
| Stale-feed trading | Perp entry/exit/liquidation require a feed print <180s old |
| Stuck / unliquidated leverage | Permissionless liquidation at 80% margin loss, 1% keeper bounty — anyone can clean up |
| Emergency | Authority pause blocks new bets/positions; claims and closes stay live |

> **Proven on devnet (2026-12-08):** an attacker pushed a +40% last-second spike print ($82.60 vs fair $58.99) at a "SOL above $70.80?" market — keeper guard G8 rejected it at ingest (40.25% deviation vs a 5% limit), and even with the keeper bypassed, on-chain TWAP settled at **$60.96 (+3.32%)** and the outcome stayed **NO**, while a single-print venue would have settled at $82.60 and paid the attacker. Spike tx: [4c2Bs8UG…](https://explorer.solana.com/tx/4c2Bs8UGGtTKbQys2puzckpkoCWhmwNgYyaLcZ4KoyZCWuTDcJ33Rn31VJcRQM9rJuUUJMt256jjzQBWbkmuUvHw?cluster=devnet) · Resolve tx: [3G6hjSVL…](https://explorer.solana.com/tx/3G6hjSVLJ2mdNnZwAJJCXHBEvKfbarkhrh1PHBtZzojcshV8s4xfFnZPnpevitovMAfpzoSA4xaR1SQ318cU3QrQ?cluster=devnet) · Full evidence (46 txs, incl. whale-cap 6011/6012 and stale-resolution 6020 blocks): `guard-demo/GUARD-BLOCK-DEMO.md`.

### What PerpGuard adds on top of a plain pm-AMM + oracle-resolution build

A plain pm-AMM integration gives you tradable odds and a resolution call; PerpGuard adds the layer that decides whether users trust the result. Settlement is a TWAP over ≥3 prints spanning ≥½ the window, so a manipulated last-second print moves the outcome by ~1% instead of deciding it — and anyone can crank that resolution, with no admin override in oracle mode. Flow is capped per wallet (absolute max bet + 30% side-pool share, Clock-enforced cutoff), so a whale cannot buy the outcome at the bell. Bets are idempotent by construction — the client key lives in the PDA seeds, so a retried transaction reverts rather than double-debiting. And the same program extends the guard discipline to leverage: 1–3× perp-lite settled at TWAP with permissionless keeper liquidation at 80% margin loss. The pm-AMM makes the market tradable; PerpGuard makes it trustworthy.

---

## Oracle architecture — Pyth-fed TWAP with guard rails

PerpGuard markets settle from Pyth, but never from a single print:

```
Pyth push feed (devnet PriceUpdateV2)          PerpGuard program (devnet)
  SOL/USD · ETH/USD · BTC/USD                    PriceFeed ring (16 prints)
        │  keeper polls, applies guards G1–G8          │  push_price (accepted prints only)
        └────────────────────────────────────────────► │
                                                         ├─ resolve_market: on-chain TWAP
                                                         │    (≥3 prints, ≥½ window) — anyone cranks
                                                         └─ perp open/close/liquidate: fresh TWAP (<180 s)
```

1. **Ingest guards (keeper, `pyth-keeper/perpguard_pyth_keeper.py`).** Every Pyth print must pass: receiver-program ownership + `PriceUpdateV2` discriminator, feed-id match, full verification (level 1), exponent ∈ [−18, 0], price > 0, age ≤ 180 s (the same bound the program enforces for perp trading), confidence ≤ 50 bps, and ≤5% deviation from the rolling median of accepted prints. A failing print is skipped and logged — never pushed, never guessed. (Full table: `pyth-keeper/GUARDS.md`.)
2. **TWAP settlement (on-chain).** `resolve_market` time-weights the accepted prints over the market's window and reverts unless ≥3 prints span ≥½ the window. A manipulated last-second print moves settlement by ~1% (test: $200 print vs $142.50 market → TWAP $143.70). Resolution is permissionless and there is no admin override in oracle mode.
3. **Pre-trade guards (on-chain).** Per-wallet caps (absolute + 30% side share), Clock-enforced betting cutoff, idempotent bet PDAs, parimutuel solvency, vault-backed perp notionals, 80% permissionless liquidation with a 1% keeper bounty.

Why push accounts instead of Hermes: Hermes requires an API key since the Pyth Core cutover (401 without one). The keeper reads Pyth's sponsored `PriceUpdateV2` push accounts directly from devnet RPC — no key, no off-chain trust, every input auditable on-chain.

**Live guard proof (Dec 8, 2026):** Pyth's BTC/USD devnet feed was ~47.7 hours stale during our run. The keeper rejected it on the staleness guard on every cycle while accepting fresh SOL/USD prints (age ≤28 s, ~3–4 bps confidence). See `pyth-keeper/evidence.json` → `guard_log`.

### Dec 8 Pyth cycle — verified on devnet

46 confirmed txs in the afternoon cycle (full table in `pyth-keeper/RUN-LOG.md`, raw data in `pyth-keeper/evidence.json`; evening prints + judge-market resolution in `pyth-keeper/EVENING-LOG.md`). Highlights:

| Step | Evidence |
|---|---|
| Feed | `Er6jDofrQyp15uGTixXPjJdNXjNDUdMUgZUb4kUVWUsv` — 16 Pyth prints on-chain (SOL $59.65–$60.06, Dec 8 14:23–14:36 UTC) |
| Market A (SOL above $60.00, 4 min) | PDA `6fAP5pWSxTW1ho1vQcbRTuJPj6c9Z7RcbwQL75U2MrpT` — resolved **NO**, on-chain TWAP $59.9887; NO winner claimed the 0.16 SOL pool. Resolve tx `5XyYELKfGMsFTH9249GAXVngUUqWkbpf359oytbixNUmiN3HgVtjoZ8Mo3Tozgt5YqNyz5aXa1Ssn1ZySegnEVAR` |
| Market B (SOL below $60.50, 7 min) | PDA `A4Y2FfgDST3Vp1dcWXrqjtH2rFzohGPZJsB8HVMS9TaZ` — resolved **YES**, TWAP $59.7359; YES winner claimed 0.14 SOL. Resolve tx `4Vpm6VgYYTvJwKuVfHKrDA6hC9BrekKEaCcqWjhGkciM9U9VhLSyG8xLk9cW95LpXMdN7xx9U7dhCr8bZj4JPdPW` |
| Perp-lite (long 2× at Pyth TWAP) | Open tx `qLAgRU5KwYsdJCP1W6GAncikmZSNRU8MKh1WdHVxbmj54i5BtpjRPPoTPHh7tYQsxJL8kAbfbDqaPir6QcsJS3p` (entry TWAP $59.8540), close tx `5pcLnrqqZPKMwt8WowBkJFhTBULYfaqPnGhYiL7TiwNQ21cJ5aLDTzkG39sW41vtbvpG8HFtHe6QYnDzs2PbTyc9` (margin + 26,470 lamports profit) |
| Judge market | PDA `GGwecNLEJcBdM1zktwfPo9FzkXPdRgJNQ5TguMpFLEcE` — SOL above $60.00, closed 18:36 EET Dec 8, real bets both sides. **Resolved NO at on-chain TWAP $58.9984** — resolve tx [`2ssosZeJ…`](https://explorer.solana.com/tx/2ssosZeJe3wr95kjogpcxwesNrFqNJSSdxKkJcwPdeFoqF2URo173gaP6moridPzFsYaoDnnLPojDgrGnQ7EwTAH?cluster=devnet), cranked permissionlessly by a non-authority wallet; NO winner paid the 0.10 SOL pool ([claim tx](https://explorer.solana.com/tx/4NxGQs3ezbEJxY8uk7iHRBgeN6EGJcgewgvjXCs6e2JHJr3tns2uivWmu7hQN5fQ35yQnze6FNxxxg3brzhr8KjD?cluster=devnet)). Evening: 73 guarded prints + resolution + 2 claims = 76 txs in `pyth-keeper/EVENING-LOG.md` |

Resolution was cranked by a non-authority wallet (permissionless proof).

---

## Verified on-chain evidence (devnet)

| Item | Evidence |
|---|---|
| PerpGuard program | [`t7PY3LsLQKv3u4appFRVWBCc4gcAQvDjsaUzi6CRA7t`](https://explorer.solana.com/address/t7PY3LsLQKv3u4appFRVWBCc4gcAQvDjsaUzi6CRA7t?cluster=devnet) — 343,896 bytes, executable, verified live Dec 8, 2026 (`solana program show`) |
| Deploy transaction | [`2e6QdLfjbt4PdK6r4wtt9FRU2vXKN1yKX9c7HmjhhJGy9A9rKSEsvcgDtLuWfJdr8jjntsJvRiMEg18x7yygghDZ`](https://explorer.solana.com/tx/2e6QdLfjbt4PdK6r4wtt9FRU2vXKN1yKX9c7HmjhhJGy9A9rKSEsvcgDtLuWfJdr8jjntsJvRiMEg18x7yygghDZ?cluster=devnet) (slot 530546694) |
| Smoke: `init_feed` | [`4d3kr3oTvn2daEoAkptWkfJQksArPdqBtJY9gnbDeQwjUsespPhE7XdBmHyZnZRrSGMFu8XMfw9G18iHkQM7DD2c`](https://explorer.solana.com/tx/4d3kr3oTvn2daEoAkptWkfJQksArPdqBtJY9gnbDeQwjUsespPhE7XdBmHyZnZRrSGMFu8XMfw9G18iHkQM7DD2c?cluster=devnet) — confirmed |
| Smoke: `push_price` | [`YpvXJBc5Appp4XU51TEctbxyk8DgBTrjKe1Un52ucr51dGk77oaT5xPcJLpZQxiTQqw71ZC6h6yh4FnMzuGd14G`](https://explorer.solana.com/tx/YpvXJBc5Appp4XU51TEctbxyk8DgBTrjKe1Un52ucr51dGk77oaT5xPcJLpZQxiTQqw71ZC6h6yh4FnMzuGd14G?cluster=devnet) — confirmed |
| Fresh smoke, Dec 8: `push_price` | [`39K5QbCH8He9n2VHcnQPVJHXxsRPGuzppT8keBn3atYtvePJe5scdhN51YwijaUGNFqrsNNNijH5Y1Bth5Zu3tQQ`](https://explorer.solana.com/tx/39K5QbCH8He9n2VHcnQPVJHXxsRPGuzppT8keBn3atYtvePJe5scdhN51YwijaUGNFqrsNNNijH5Y1Bth5Zu3tQQ?cluster=devnet) — confirmed |
| pm-AMM markets / trades / resolutions | 19 markets / 95 verified swaps / 6 resolves / 16 winnings claims / 6 LP-residual claims / 1 redeemPair — [create](https://explorer.solana.com/tx/4mPGruHqW8z8nku6kxGrKhJ3GfKbfcmuW3ixjGFLTiYA4LT13wAmYVthdy6RkGkUr3R39ZthgpRNWLgrGAUzaztZ?cluster=devnet) · [swap](https://explorer.solana.com/tx/25isQmjbLYCz5axtP6YkzvzuoJjznkJLEVzWfVERz5GBUU1wXge4inytwNyYQKzvmMCbY8jYveNQdQmPivmiHfsK?cluster=devnet) · [resolve S1](https://explorer.solana.com/tx/57iTamdvQ98QvsXmNdGyDMBTDMbbpbEfAe5J44L6NFbzXcyhriRZc3nMzHJh77yUmDNuPRyMv8VuZ4YxV3CnKCC5?cluster=devnet) · [claim winnings](https://explorer.solana.com/tx/4yDDu8fzeEtR62jFbL8UyhZDBWfCXBUCBX7sXWsYYWpkuGarBjrcUgFmg5UBUyHiH4RFZSQcjnEZQuaEy3QWQikx?cluster=devnet) · [claim LP residuals](https://explorer.solana.com/tx/3woaHG58x1zqBT8Aa64kQCtss1K4Ng3YGtB2J3w36CKx7qWJnfpT31jNE3ZxSRMeJQP6SZYRwbTBg9prPJMHTtY1?cluster=devnet) · [redeemPair](https://explorer.solana.com/tx/4ZuoM2EaCASFWR5EqTT2UZ8QhN1pQuoLkrBX32HaBk112NdBqdVuoT2yXC3XZkddjbKPjxKgYtS5VMixVA528gjW?cluster=devnet) · [vault launch](https://explorer.solana.com/tx/4hnfp1uCSrbrjLmjTVCW7XAX8J24yG5fm9ZAv2kxT8nMSeKyFfyoW7JBrm4dPKfGJMkW68PZRdYv8DNEU3h1MRGZ?cluster=devnet) · all 192 tx signatures in `pmamm/TRACTION.md` |
| Invariant tests | `node tests/sim.test.js` → **25 passed, 0 failed** (dependency-free, mirrors on-chain math) |
| Live demo | https://2t2ot.github.io/perpguard-markets/app/index.html |

---

## Product today — what works end to end

1. **Create** a price market ("SOL above $145 at close?") — oracle mode (TWAP-resolved) or authority-attested mode.
2. **Trade** YES/NO against pm-AMM liquidity at live odds; guard-program bets carry per-wallet caps and idempotent PDAs.
3. **Attack it:** spike the price to $200 in the final seconds — the TWAP readout barely moves ($143.70-style). A spot-settled market just flipped; this one didn't.
4. **Resolve** permissionlessly at close — the Pyth-fed TWAP decides, anyone can crank it.
5. **Claim** parimutuel winnings bound to your bet PDA; empty winning side refunds everyone.
6. **Perp-lite:** seed the vault, open a 2× long, close at TWAP for profit; drive the price against a position and liquidate it as keeper, collecting the 1% bounty.

## Run it yourself

**Tests (no chain, no packages, <1s):**

```bash
node tests/sim.test.js   # expect: 25 passed, 0 failed
```

Coverage: parimutuel conservation and rounding, empty-winning-side refunds, per-wallet cap boundaries (40% blocked, 30% exactly allowed, first bet into an empty pool), TWAP spike resistance ($200 last print → TWAP $143.70) and its ≥3-print / ≥½-window-span requirements, perp P&L and margin clamping, liquidation threshold (−40% at 2× liquidates, −39% does not), bet idempotency (double-submit reverts, seeds bind the bettor), and the 2% cancel refund.

**Demo (devnet):**

1. Open the [live demo](https://2t2ot.github.io/perpguard-markets/app/index.html) (or serve `app/index.html` locally) and connect Phantom/Solflare on **Devnet**. The Program ID is prefilled; the program is already deployed.
2. Airdrop devnet SOL → Init feed → Auto-push prices ON (live SOL price or manual).
3. Create a market closing in ~3 minutes (TWAP window 120s). Bet YES and NO (caps apply per side).
4. Spike the manual price to $200 and push once — watch the TWAP barely move. Wait for close → Resolve (TWAP) → Claim.
5. Perp-lite: create a perp-lite market, seed vault 2 SOL, open long 2×, move the price, close; then drive price against a position and Liquidate as keeper.

**Keeper:** the Pyth TWAP keeper ships in `pyth-keeper/` (stdlib Python, devnet only):

```bash
cd pyth-keeper
python3 perpguard_pyth_keeper.py read     # Pyth prices + guard verdicts (no txs)
python3 perpguard_pyth_keeper.py cycle    # full Pyth -> TWAP -> resolve -> claim cycle
python3 perpguard_pyth_keeper.py daemon 20 6   # keep a feed warm for a live market
python3 perpguard_pyth_keeper.py resolve <MARKET_PDA>   # crank a due market
```

**Redeploy your own copy:** Solana Playground (paste `programs/perpguard/src/lib.rs`, Build → Deploy to devnet) or `anchor build && anchor deploy --provider.cluster devnet` after `anchor keys sync`.

## Engineering quality — architecture, fail-safe design, observability, runbook

### System flow (end to end)

```
 Pyth push feeds (devnet PriceUpdateV2: SOL/USD, ETH/USD, BTC/USD)
        │  keeper polls RPC, applies ingest guards G1–G8
        │  (authenticity · feed-id · full verification · exponent ·
        │   positivity · staleness ≤180s · confidence ≤50bps · spike ≤5%)
        ▼
 Pyth TWAP keeper (pyth-keeper/perpguard_pyth_keeper.py)
        │  accepted prints only ── push_price ──┐   rejected prints:
        │  resolve crank (permissionless) ──────┤   logged, never pushed
        ▼                                       ▼
 ┌──────────────────────────────┐   ┌──────────────────────────────┐
 │ PerpGuard guard program      │   │ PREDICT pm-AMM program       │
 │ t7PY3LsLQKv3u4appFRVWBCc4gcA │   │ GV1FMGHRYBjQLaghE5fnGuYCuCcp │
 │ · TWAP settlement (≥3 prints,│   │ · outcome-token pools, live  │
 │   ≥½ window, anyone cranks)  │   │   odds, 2% swap fee          │
 │ · caps · cutoff · idempotent │   │ · solvency checked per swap  │
 │   bets · parimutuel claims   │   │ · resolve/claim by authority │
 │ · perp-lite + liquidation    │   │   (fed by PerpGuard feeder)  │
 └──────────────┬───────────────┘   └──────────────┬───────────────┘
                │  bets / perp / claims            │  swaps / LP / claims
                ▼                                  ▼
        Demo frontend (app/index.html — devnet only, burner or
        Phantom/Solflare, live metrics from RPC, labeled snapshot
        fallback, attack-proof cards linking explorer txs)
```

### Fail-safe design

PerpGuard's failure mode is **refusal or delay, never silent loss** — guards reduce manipulation risk; they do not eliminate it (full threat model with residual risks: [`SECURITY.md`](SECURITY.md)).

- **Fail-closed on stale oracle:** stale or insufficient price history reverts settlement and perp actions on-chain (`InsufficientPriceHistory` 6020, `StaleFeed`; newest print must be <180 s old). The system would rather leave a market unresolved than settle it on bad data. Live proof: Pyth's BTC/USD devnet feed was ~47.7 h stale on Dec 8 and the keeper rejected it every cycle; a resolve on a 2-print feed reverted on-chain.
- **Kill switch:** `set_paused` (market authority) blocks new bets/positions while claims and closes stay live — new risk stops, funds are never trapped. Stopping the keeper stops prints; settlement waits (fail-closed), stakes stay in the vault.
- **Devnet-only posture:** program, keeper, and demo target devnet with test assets; the UI hardcodes devnet RPC and labels itself "Devnet demo — test SOL only, no real funds." There is no mainnet path in the UI — mainnet would require a deliberate human decision behind an audit gate (roadmap).
- **Read-only / simulation defaults:** keeper `read` mode sends no transactions; transaction paths simulate first so deterministic failures surface without burning fees; demo metrics are read-only RPC reads with a *labeled* snapshot fallback when RPC is unreachable.
- **No seed phrases, ever:** users sign with their own wallet or a disposable in-browser devnet burner. Operational keys are role-scoped at the program level (the keeper's powers are pushing prints to its own feeds and cranking permissionless resolutions; the devnet payer/upgrade-key overlap is a named gap with a pre-mainnet fix) — see `SECURITY.md` §4.

### Security model (summary)

Trustless (program-enforced, no key can override): oracle-mode TWAP settlement math + permissionless crank, per-wallet caps (rate-limiting — the manipulation killer is settlement economics: TWAP time-weighting today; candle-auction close is program v2, in testing tonight and not yet live — "the last moment doesn't matter — because nobody knows it"), Clock cutoff, idempotent bet PDAs, parimutuel solvency, perp fresh-TWAP/margin/liquidation rules. Trusted (named honestly): the feed authority's print content (today our keeper pushing Pyth-sourced prints; TWAP bounds any single print, sustained false prints are the main residual risk), attested-mode market authorities, the devnet program upgrade authority, and the pm-AMM program/its resolving authority on the pm-AMM side. Full model, threat-by-threat mitigations and residual risks, credential handling, and disclosure contact: [`SECURITY.md`](SECURITY.md).

### Observability

- **Structured evidence logs (JSON):** every keeper run writes `pyth-keeper/evidence.json` (tx signatures, Pyth print log, per-print guard verdicts in `guard_log`, market outcomes, payouts); the guard-block run writes `guard-demo/evidence.json` (46 txs); pm-AMM activity is recorded in `pmamm/state.json` (every confirmed action with signature — the source of truth for `pmamm/TRACTION.md`).
- **Run logs:** human-readable summaries with explorer links (`pyth-keeper/RUN-LOG.md`, `pmamm/TRACTION.md`), plus raw keeper logs (`cycle.log`, `resume.log` — including two interrupted attempts, kept honest).
- **Metrics counters (recomputable, not self-reported):** `pmamm/metrics.cjs` recomputes volume, DAO/creator fees (from pre/post token-balance deltas), and the external-wallet scan from on-chain data; an independent QA pass (`qa-verify3.cjs`) re-verified every headline number from raw RPC. The demo's public activity panel counts team vs external wallets live from RPC.
- **Fault-injection status:** keeper hardening runs (structured logs + status file + credential audit) are recorded under `fault-injection/` — see the Testing section below.

### Runbook

**Run the keeper (devnet, stdlib Python):**
```bash
cd pyth-keeper
python3 perpguard_pyth_keeper.py read            # prices + guard verdicts, no txs (safe default)
python3 perpguard_pyth_keeper.py daemon 20 6     # push guarded prints every 20s for 6 min
python3 perpguard_pyth_keeper.py resolve <PDA>   # crank a due market (checks TWAP readiness first)
python3 perpguard_pyth_keeper.py cycle           # full feed→markets→resolve→claim cycle
```
Needs devnet SOL in the payer keypair (see `pyth-keeper/README.md`). The keeper rotates RPC endpoints and confirms by HTTP polling (simulate-first).

**Run the demo:** open the [live demo](https://2t2ot.github.io/perpguard-markets/app/index.html) or serve `app/index.html` locally; connect Phantom/Solflare on **Devnet** or hit **Try instantly** for an in-browser burner. Steps are in "Run it yourself" above.

**Run the tests:** `node tests/sim.test.js` (expect `25 passed, 0 failed`); fault-injection scenarios: see `fault-injection/TESTING.md`.

**Kill switch / emergency stop:** (1) stop the keeper process — prints stop, settlement fails closed, no funds move; (2) per market, the authority calls `set_paused(true)` to block new bets/positions (claims/closes remain live); (3) the demo can be taken offline by unpublishing the static page — on-chain state is unaffected.

**Recovery:** if a keeper run is interrupted mid-cycle, re-run `daemon` to re-warm the feed window, then `resolve <PDA>` once ≥3 prints span ≥½ the window (the keeper checks readiness before cranking; resolution is permissionless, so any wallet can recover a stuck market). If RPC endpoints fail, the keeper rotates endpoints; if all fail, wait — markets remain open and settle when prints resume. Interrupted-run recovery is exercised in `pyth-keeper/resume_cycle.py`.

### Testing

- **Invariant suite:** `node tests/sim.test.js` → **25 passed, 0 failed** (dependency-free, mirrors the on-chain math: parimutuel conservation/rounding, empty-winning-side refunds, cap boundaries — 40% blocked / 30% exactly allowed / first bet into empty pool, TWAP spike resistance — $200 last print → TWAP $143.70, TWAP ≥3-print/≥½-span requirements, perp P&L + margin clamping, liquidation threshold — −40% at 2× liquidates / −39% does not, bet idempotency, 2% cancel refund).
- **Live attack proofs (devnet):** the three guard-block proofs in `guard-demo/GUARD-BLOCK-DEMO.md` (spike, whale, stale-resolution — each with explorer-linked blocked transactions, including the honest first-attempt failure).
- **Fault injection (keeper + program auth paths):** **9/10 harness PASS** against live devnet markets (kill-switch leg re-verified live) — full table in [`fault-injection/TESTING.md`](fault-injection/TESTING.md) (stale ingest a1, stale TWAP a2, RPC outage b, unauthorized resolve/claim/pause c1–c3, concurrent bets d, kill-mid-resolution recovery e, double-submit f, kill switch g; machine-readable `results.json`). Summary of the fault classes covered:

| Fault injected | Expected behaviour | Live Dec 8 evidence |
|---|---|---|
| Stale Pyth print (age >180 s) | Rejected at ingest (G6), logged, never pushed | BTC/USD ~47.7 h stale rejected every cycle (`evidence.json` guard_log) |
| Spike print (+40%) | Rejected at ingest (G8); even if pushed, TWAP bounds settlement | G8 reject at 40.25% deviation; bypassed-keeper TWAP settled +3.32%, outcome unchanged |
| Insufficient price history (<3 prints / <½ span) | `resolve_market` reverts `InsufficientPriceHistory` (6020); market stays open | Blocked resolve tx in `guard-demo/GUARD-BLOCK-DEMO.md` |
| Whale bet (over max / over 30% share) | Reverts 6011 / 6012; within-cap bet succeeds | Both blocked txs + allowed bet in guard-demo |
| RPC endpoint failure | Rotate endpoints, confirm by HTTP polling, simulate-first (no fee burn on deterministic failure) | Keeper RPC rotation + `pmamm/lib.cjs` sendPoll; interrupted runs recovered via `resume_cycle.py` |
| Keeper interruption mid-cycle | Recovery run completes the cycle; no double-settlement (state machine + idempotent PDAs) | `pyth-keeper/resume.log`; 46-tx cycle completed after restart |
| Wide-confidence / malformed print (G3/G4/G7) | Skipped and logged; next tick retries | Guard verdicts in `evidence.json` guard_log (SOL prints accepted at ~3–4 bps) |

- **Tonight's additional suites (all green):** smart-TWAP 39/39 (`pyth-keeper/SMART-TWAP.md` — trimmed TWAP moves tonight's real +40% spike settlement +0.01% vs plain TWAP +3.87%, keeper-side live), SDK 21/21 (`sdk/` — client-side guard pre-flight verified against devnet), Attack Lab harness 32/32 (reproduces the on-chain attack TWAP $60.957378 exactly; the lab is live in the demo with a per-market manipulation-cost metric), program-v2 sim 36/36 incl. a 300-round property sweep (`repo/DESIGN-V2.md` — candle-auction close "the last moment doesn't matter — because nobody knows it", oracle-lag guard, optimistic resolution, Dutch bounty; TESTED-LOCAL: code complete + sim-proven, on-chain E2E pending — SBF build blocked on platform-tools download, live program untouched, deploying post-hackathon unless upgraded tonight), vault-economics sim 24/24.
- **Independent verification:** traction numbers were recomputed from raw devnet RPC by a separate QA pass (signature census + per-swap token-delta fee recomputation, all matching to the micro-unit) rather than taken from our own metrics files.

## Repo layout

- `programs/perpguard/src/lib.rs` — Anchor guard program (feeds, markets, bets, TWAP resolution, claims, perp positions, liquidation; anchor-lang 0.30.1, 13 instructions).
- `app/index.html` — single-file frontend (web3.js via CDN, manual Borsh encoding, no build step).
- `tests/sim.test.js` — 25 dependency-free invariant tests mirroring the on-chain formulas.
- `pmamm/` — PREDICT pm-AMM integration: `guard.cjs` (pre-trade guard layer wrapping every swap), `runner.cjs` (end-to-end traction runner), `metrics.cjs` (volume/fee/external-wallet verification from on-chain deltas), `TRACTION.md` (192-tx explorer-linked evidence table), `INTEGRATION-NOTES.md` (instruction flow + collateral note)
- `pyth-keeper/` — Pyth TWAP keeper: `perpguard_pyth_keeper.py` (read/cycle/daemon/resolve), `GUARDS.md` (guard table G1–G11/P1–P8), `RUN-LOG.md` + `evidence.json` (Dec 8 cycle: 46 txs, guard verdicts)
- `guard-demo/` — live attack proofs: `GUARD-BLOCK-DEMO.md` (spike / whale / stale-resolution blocks, 46-tx evidence)
- `fault-injection/` — keeper fault-injection tests: `TESTING.md` (scenario table + results), `CRED-AUDIT.md` (credential-handling audit), structured logs + status file
- `SECURITY.md` — security model, threat model, fail-safe design, disclosure contact · `CHANGELOG.md` — dated Dec 7–8 entries · `SCORECARD.md` — honest engineering-quality self-assessment

## Why Solana

PerpGuard's guards are only practical because Solana is fast and cheap; each property maps to a specific mechanism in the program:

- **Sub-second slots → short TWAP windows and keeper liquidation at retail size.** A settlement TWAP needs several prints inside a short window (≥3 prints spanning ≥½ the window) without making retail markets feel slow — a three-minute market with a 120-second TWAP window works when blocks land sub-second. The same speed makes permissionless liquidation real: a keeper can observe 80% margin loss and land the liquidation (earning the 1% bounty) before the position bleeds past its margin, instead of racing a 12-second block time.
- **Low fees → 20-second price pushes and small retail bets.** The Pyth TWAP keeper pushes timestamped prints roughly every 20 seconds, and bettors place small bets where a 2% pool fee and per-wallet caps still leave a fair game. On a chain where a price push costs dollars, the keeper would push rarely, TWAPs would be built from stale prints, and small bets would be uneconomic — the guard layer would exist on paper and fail in practice.
- **PDAs → per-bet access control and idempotency natively.** Every bet is a PDA seeded by market + bettor + client `bet_id`: claims are bound to that bettor by construction (no separate ACL to get wrong), and a double-submitted bet re-init fails instead of double-debiting. Per-wallet caps and the Clock-enforced cutoff are enforced in the same account model, so the flow guards are program invariants, not frontend promises.

The pm-AMM's always-on quoting plus Solana's speed is what lets a three-minute retail market exist at all — on a slower or pricier chain, the keeper economics and the TWAP window both break.

## Standalone potential

PerpGuard is a **guard layer**, not a single app: any pm-AMM frontend or market creator can route settlement through TWAP resolution, capped flow, and idempotent bets, and reuse the perp-lite risk engine (margin clamping, vault-capped notional, bounty liquidation). The PREDICT ecosystem's own roadmap lists resolution — oracle adapters, dispute windows, permissionless fallback — as the missing piece on top of the pm-AMM; PerpGuard is that piece, plus the flow guards retail venues need before they can ask users for real money. Production path: mainnet deployment behind an audit, Pyth/Switchboard feeds with multiple independent keepers, funding rates and partial liquidations for perp-lite, and creator tooling for guarded markets.

## Roadmap to mainnet (post-hackathon — roadmap, not done)

> Everything in this section is **planned future work**. None of it is live today; today's product is the devnet build described above. We label it roadmap so judges and users never mistake a plan for a shipped feature.

1. **Production oracle feeds.** Move the TWAP logic from the hackathon Pyth keeper (live on devnet Dec 8, 2026: guarded Pyth ingest (G1–G8), 3 oracle markets resolved end-to-end by TWAP with winners paid (incl. the judge market, resolved NO at TWAP $58.9984), perp-lite opened/closed at Pyth TWAP, judge market live — see the Dec 8 Pyth cycle table above) to production Pyth/Switchboard feeds with multiple independent keepers, staleness/confidence guards, and a multi-oracle fallback — so no single keeper or feed is a settlement dependency.
2. **Third-party audit + hardening.** Full audit of the guard program (TWAP math, cap enforcement, parimutuel conservation, perp margin/liquidation) and the pm-AMM integration surface, public bug-bounty before any value, and invariant-test expansion to fuzzed property tests. No mainnet funds before this gate.
3. **LP program on the pm-AMM.** Seeded liquidity incentives for guarded retail markets (the pm-AMM's uniform-LVR economics are what make LP participation sustainable), with public LP dashboards showing fees (28.808833 test-USDC total (DAO 14.404416 + PerpGuard creator 14.404417) on devnet today) and loss-versus-rebalancing in the open.
4. **Guarded mainnet-beta launch.** Small caps first (per-wallet caps start tight and loosen only with track record), oracle-mode markets only, permissionless resolution from day one, and a public settlement log so every resolution can be replayed from its TWAP prints.
5. **SDK for other frontends.** A TypeScript SDK + IDL so any pm-AMM frontend or market creator can route settlement through PerpGuard's TWAP resolution, capped flow, and idempotent bets without forking the program — the guard layer as shared infrastructure, plus funding rates and partial liquidations for perp-lite.

## Honest limits

- **Devnet only.** All traction numbers are devnet activity with mock USDC / devnet SOL. No mainnet funds were used, and devnet volume is labelled as such everywhere.
- Prices come from Pyth devnet push feeds via a single keeper tonight; production should run multiple keepers (anyone can push to their own feed / crank resolution) with Switchboard failover. The TWAP + guard logic is keeper-agnostic: a bad keeper can withhold prints but cannot move settlement beyond the TWAP's time-weight.
- Devnet Pyth prices are Pyth's devnet prints (SOL ≈ $59.8 on Dec 8) — settlement is devnet-only, as is everything here. No mainnet funds.
- Perp-lite is pool-backed (vault is counterparty), not an order book; funding rates and partial liquidations are future work.
- Attested-mode markets trust their market authority; oracle mode is the trustless path.
- The pm-AMM's model assumptions fit random-walk-like outcomes best; one-off surprise events are a weaker fit, and its implementation complexity is higher than LMSR/CPMM — we accept that tradeoff for sustainable LP economics, and say so.
- No third-party audit yet. The guard math is covered by 25 invariant tests mirroring the on-chain formulas; an audit is required before any mainnet value.
