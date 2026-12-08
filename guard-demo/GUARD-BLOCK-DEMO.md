# PerpGuard Guard-Block Demo — three attacks, three on-chain blocks (Solana devnet)

Program: [`t7PY3LsLQKv3u4appFRVWBCc4gcAQvDjsaUzi6CRA7t`](https://explorer.solana.com/address/t7PY3LsLQKv3u4appFRVWBCc4gcAQvDjsaUzi6CRA7t?cluster=devnet) · Cluster: devnet · Run: 2026-12-08 · Full machine-readable evidence: `evidence.json` (46 txs)

**Honest labels:** the attacker is our own devnet wallet (`J3abTtvDYs28rautwzBaNZ5z8WbQrE5QnHy8Ck5TjEE3`) playing attacker, and the spike print was pushed raw through the authority-gated `push_price` to bypass the keeper on purpose — so the demo proves the on-chain TWAP layer holds even if the keeper layer is circumvented. The keeper's own verdict on that same print is logged separately. The judge market and its feed were untouched; all three proofs ran on isolated demo feeds/markets.

## Judge narration (3 sentences)

> Attacker pushes a +40% last print ($82.60 vs fair $59.00) → keeper guard G8 rejects it at ingest (40.25% deviation vs a 5% limit). Even bypassing the keeper entirely, the on-chain TWAP settles at $60.96 — a +3.32% lift instead of +40% — so the market resolves **NO**, unchanged. A single-print venue settles at the spike, $82.60, and the attacker wins.

## Proof 1 — Oracle spike attack (TWAP + keeper G8): BLOCKED, outcome unchanged

Market: "SOL above $70.80? SPIKE-ATTACK DEMO v2 (TWAP)" — strike = 1.20× fair price P = $58.9981. Attacker bet YES (0.05 SOL); honest side bet NO (0.05 SOL). Six keeper-guarded Pyth SOL/USD prints landed over ~90s, then the attacker injected a +40% spike print 7 seconds before close and cranked resolution immediately (permissionless — anyone may crank; the TWAP decides).

| Print (relative) | Price | Type |
|---|---|---|
| +0s | $58.9092 | fair (Pyth SOL/USD, keeper-guarded) |
| +20s | $58.8958 | fair (Pyth SOL/USD, keeper-guarded) |
| +40s | $58.8550 | fair (Pyth SOL/USD, keeper-guarded) |
| +59s | $58.8638 | fair (Pyth SOL/USD, keeper-guarded) |
| +75s | $58.8889 | fair (Pyth SOL/USD, keeper-guarded) |
| +88s | $58.9187 | fair (Pyth SOL/USD, keeper-guarded) |
| +94s | $82.5973 | **SPIKE (+40%)** |

**Layer 1 — keeper G8 (ingest):** rolling median $58.8924; spike deviation **40.25%** vs 5% max → **REJECT**. In production the print never reaches the feed.

**Layer 2 — on-chain TWAP (keeper bypassed):** settlement TWAP **$60.9574** (+3.32% vs fair; the +40% spike was dampened by ~37 points). Strike $70.80 not crossed → outcome **NO**. Single-print counterfactual: last print $82.5973 ≥ strike → **YES** (attacker would have won). Attacker's YES stake paid to the NO side; honest NO claim returned 0.099995 SOL (full 0.1 SOL pool minus tx fee).

### Attempt 1 (kept for honesty)

Attempt 1 used a tighter 1.15P strike ($67.46) and a slower crank. TWAP still cut the +40% spike ($82.1269) to +15.3% ($67.6563) — but early fair prints aged out of the 120s window before resolution, so TWAP crossed the tight strike by $0.20 and the market flipped YES. Lesson recorded in `evidence.json`: TWAP dampening is strong but not magic — print density, crank latency, and strike distance decide the margin. Attempt 2 fixed all three (denser prints, 1.20P strike, immediate crank) and the flip failed cleanly.

## Proof 2 — Whale buys the outcome at the bell: BLOCKED twice

Market with max bet 0.02 SOL and a 30% per-wallet side-share cap, seeded by five 0.02 SOL YES bets (pool 0.10 SOL):

- **Absolute cap:** a 0.03 SOL bet (> max_bet) reverted with `InvalidAmount` (error 6011).
- **Share cap:** a 0.02 SOL bet that would take the wallet to 33.3% of the side pool reverted with `PositionCapExceeded` (error 6012).
- A within-cap 0.008 SOL bet (25.9% share) succeeded — the guard blocks whales, not normal flow.

## Proof 3 — Resolution on stale/thin price history: BLOCKED

A market whose feed held only 2 prints: `resolve_market` reverted with `InsufficientPriceHistory` (error 6020) — TWAP settlement requires ≥3 in-window prints spanning ≥½ the 120s window. Market state stayed open (state 0); no admin override exists in oracle mode. (Same run: keeper guard G6 also rejected the live Pyth BTC/USD print as stale — age 178,544s > 180s — so stale prints never enter a feed in the first place.)

## Transaction table

| # | Step | Result | Tx |
|---|---|---|---|
| 1 | Create spike-v2 market (strike $70.80) | ok | [3GG9De31…](https://explorer.solana.com/tx/3GG9De31eUKUrKZoHUb1uZ3Lzw2U9hBEc8bmNpeYHSDGPQqxZCDb3sks7qG4gyRefETywVXD47xRcFX6TxRhMV43?cluster=devnet) |
| 2 | Attacker bet YES 0.05 SOL | ok | [5Q7BEZvu…](https://explorer.solana.com/tx/5Q7BEZvuQUbPwXDQKxnCe6oRKAe2652pT94YK9saww5BDVx9ZwEws7sF7w8zTdJTfFA8jhfFZEHQEoJdKSNDhLcH?cluster=devnet) |
| 3 | Honest bet NO 0.05 SOL | ok | [32AWgMms…](https://explorer.solana.com/tx/32AWgMmsQJYLq7vYgij9ZMSLQ5AW47B7oAPjNRA6MGzty9eY16vfpjnxe6JTrJGcK2mwYcJWdzfdKR6fAFjgMg8X?cluster=devnet) |
| 4 | **ATTACK: +40% spike print $82.5973** (keeper bypassed) | landed | [4c2Bs8UG…](https://explorer.solana.com/tx/4c2Bs8UGGtTKbQys2puzckpkoCWhmwNgYyaLcZ4KoyZCWuTDcJ33Rn31VJcRQM9rJuUUJMt256jjzQBWbkmuUvHw?cluster=devnet) |
| 5 | Resolve cranked by attacker wallet → TWAP $60.9574, outcome **NO** | ok | [3G6hjSVL…](https://explorer.solana.com/tx/3G6hjSVLJ2mdNnZwAJJCXHBEvKfbarkhrh1PHBtZzojcshV8s4xfFnZPnpevitovMAfpzoSA4xaR1SQ318cU3QrQ?cluster=devnet) |
| 6 | Honest NO claim (0.099995 SOL) | ok | [2g8ZEHX9…](https://explorer.solana.com/tx/2g8ZEHX9Z1aLXBFbcoSYM7rBgDTkFBS89dohJghwc1yYY87e7ZcT6VbjK2hWJ2hwyQeXw4zRNp6KZcU7KX7kLMiB?cluster=devnet) |
| 7 | Whale 0.03 SOL bet > max_bet | **BLOCKED 6011** | [3qFUBC2Y…](https://explorer.solana.com/tx/3qFUBC2YaDr7XfnH3AwU5DkcJdsT4hxdQgid5kLJ8SfeYamvSqV2DNdeK7VaEX5JzK14LmMhuRbErxzogxibRq3Q?cluster=devnet) |
| 8 | Whale bet to 33.3% side share | **BLOCKED 6012** | [5eFc9hBS…](https://explorer.solana.com/tx/5eFc9hBSGsoXLRzyeyFyTuSmWgYA7CLqG7JZQtyrphWjf2CoXmaxq6qcT5R7xA2d4eT3tMPXjNjTcgYxAXQ6xBFd?cluster=devnet) |
| 9 | Resolve with only 2 prints | **BLOCKED 6020** | [2gdjyMz8…](https://explorer.solana.com/tx/2gdjyMz8vHevRPqNmh69b2pKMFGUH1p6TdCKZV2mZdf3tyE6qCGtarUcZJunw2gmdjbEF9LA7ZoEN7fRVv4Gaw6V?cluster=devnet) |
| 10 | Attempt-1 spike print $82.1269 (tight-strike lesson) | landed | [dtcQeFRH…](https://explorer.solana.com/tx/dtcQeFRHSh1vLXXLwho24qcgDv13sXxhgi4bdLrv9NtznMyzm18VYigrnVRtJySDecxTBnooBVnQwSvQYWzKKpL?cluster=devnet) |
| 11 | Attempt-1 resolve → TWAP $67.6563 (flipped tight strike) | ok | [2HPW6wXg…](https://explorer.solana.com/tx/2HPW6wXgjEKLi1dpQVPhyiPQVBvkpLb7cPHAqSr4MPfwNZqDNKSgs8RCqKA1Mv8wnC25AHeoL3vKLXTWx9QrW5zQ?cluster=devnet) |

All 46 transactions (setup, fair prints, bets, claims) are in `evidence.json` with explorer links.

## What this proves / what it doesn't

- **Proves:** on live devnet, (a) a +40% last-second spike is rejected by keeper G8 and, even injected past the keeper, moves TWAP settlement only +3.32% and fails to flip a 1.20P-strike market; (b) whale bets above the absolute and share caps revert on-chain; (c) resolution on insufficient price history reverts on-chain.
- **Doesn't prove:** resistance to a sustained multi-print manipulation across the full window (TWAP raises the cost ~window-length×, it doesn't make it infinite — attempt 1 shows the margin matters), or mainnet economics. Attacker and feed authority were our own wallets; a production feed authority is a separate trust assumption, mitigated by keeper G8 + Pyth sourcing.
