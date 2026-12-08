# PerpGuard guard set — pre-trade & settlement protection

Quotable feature set for the README, demo, and submission. Every guard below is enforced either on-chain (`programs/perpguard/src/lib.rs`) or in the Pyth keeper (`perpguard_pyth_keeper.py`) before a print is allowed to touch settlement. Nothing here is aspirational: the Dec 8 devnet run logged real accept/reject decisions (see `evidence.json` → `guard_log`).

## Ingest guards — a Pyth print must pass all of these to enter the TWAP

| # | Guard | Rule | Why it exists |
|---|---|---|---|
| G1 | Authenticity | Account owner == Pyth receiver program; discriminator == `PriceUpdateV2` | Rejects spoofed/lookalike accounts |
| G2 | Feed identity | `feed_id` in the account == requested feed (SOL/BTC/ETH) | A SOL market can never settle on an ETH print |
| G3 | Verification | Pyth verification level == 1 (Full) | Partly-verified updates never settle markets |
| G4 | Exponent sanity | Exponent ∈ [−18, 0] | Garbage-exponent trap: a non-feed account can carry exponent ~1e9 (CPU-spin / Infinity prices) |
| G5 | Positivity | Price > 0 | Zero/negative prints are data corruption, not prices |
| G6 | Staleness | Age ≤ 180 s (matches on-chain `FEED_MAX_STALE_SECS`); future prints >30 s rejected | Stale-price trading/settlement is impossible; perp entry/exit/liquidation enforce the same bound on-chain |
| G7 | Confidence width | Pyth confidence ≤ 50 bps of price | Wide-confidence prints mean the oracle itself is unsure — skip, retry next tick |
| G8 | Spike rejection | \|print − rolling median of last ≤8 accepted prints\| ≤ 5% | A single manipulated or fat-fingered print is refused at ingest, before TWAP even sees it |

**Live proof (Dec 8):** Pyth's BTC/USD devnet feed was 171,785 s (~47.7 h) stale during our run. The keeper rejected it on G6 every cycle while accepting SOL/USD (age 0–8 s, ~3 bps confidence). The guard log in `evidence.json` is the receipt — a real rejection of a real stale print from an oracle we don't control.

## Settlement guards — on-chain, no keeper discretion

| # | Guard | Rule |
|---|---|---|
| G9 | TWAP sufficiency | Resolution requires ≥3 prints in-window spanning ≥½ the TWAP window (`compute_twap` reverts otherwise). One print — however fresh — can never settle a market. |
| G10 | Permissionless crank | In oracle mode anyone may call `resolve_market`; the TWAP decides. There is no admin override and no trusted resolver key. |
| G11 | Spike resistance | Time-weighted averaging: a $200 last print against a $142.50 market moves settlement to $143.70 (+0.8%), proven in tests and mirrored by the keeper's local TWAP check before cranking. |

## Pre-trade guards — checked before money moves

| # | Guard | Rule | Enforced |
|---|---|---|---|
| P1 | Fresh TWAP required | Perp open/close/liquidate revert unless the newest print is <180 s old and G9 holds | On-chain (`fresh_twap`) |
| P2 | Per-wallet caps | Absolute max bet + max 30% of a side pool once the pool exceeds 4× max bet | On-chain (`place_bet`) |
| P3 | Betting cutoff | Bets revert at/after `close_time` by the on-chain Clock — no last-second sniping window | On-chain |
| P4 | Idempotent bets | Client `bet_id` inside bet PDA seeds: a double-submitted tx reverts instead of double-debiting | On-chain (PDA init) |
| P5 | Solvency / liquidity pre-check | Perp aggregate open notional ≤ vault backing (rent-aware); parimutuel payouts ≤ real pool by construction; empty winning side refunds all stakes | On-chain |
| P6 | Slippage discipline | Perp entry/exit price = TWAP (not spot), so a single print cannot worsen your fill beyond its time-weight; losses clamped to margin | On-chain |
| P7 | Liquidation liveness | Permissionless liquidation at 80% margin loss with a 1% keeper bounty — bad positions cannot linger waiting for an admin | On-chain |
| P8 | Emergency pause | Authority pause blocks new bets/positions; claims and closes stay live (funds never trapped) | On-chain (`set_paused`) |

## One-line version (for slides/submission)

> PerpGuard = Pyth-fed TWAP settlement with guard rails at every step: prints must pass authenticity, staleness, confidence, and spike checks to enter the TWAP; settlement needs ≥3 prints spanning ≥½ the window and can be cranked by anyone; bets are capped, cutoff-enforced, and idempotent; perps trade only on fresh TWAP with vault-backed notionals and permissionless liquidation.

## How this differs from single-print Pyth resolution

Single-print resolution (read Pyth at expiry, settle on that value, resolver = creator key) has exactly one line of defense: the ingest checks. PerpGuard keeps equivalent ingest checks (G1–G7) and adds three more layers: **spike rejection at ingest (G8)**, **time-weighted settlement (G9/G11)**, and **permissionless resolution with no trusted key (G10)** — plus the pre-trade set (P1–P8) that protects flow *before* settlement. Resolution **plus** a trust layer, not resolution alone.
